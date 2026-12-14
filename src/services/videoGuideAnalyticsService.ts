/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { increment, limit, orderBy } from 'firebase/firestore';
import { auth, collection, db, doc, getDocs, query, setDoc } from '../firebase';
import { handleFirestoreError, OperationType } from '../firestoreErrorHandler';
import type { ShopProfile, User } from '../types/pos';
import type { VideoGuideItem } from './videoGuideService';

export const VIDEO_GUIDE_ANALYTICS_COLLECTION = 'video_guide_analytics';
const LOCAL_ANALYTICS_CACHE_KEY = 'taj_vg_analytics_cache_v1';
const LOCAL_PENDING_DELTAS_KEY = 'taj_vg_analytics_pending_v1';
const LOCAL_DEVICE_VIEWER_KEY = 'taj_vg_device_viewer_id_v1';
const MAX_FETCH_RECORDS = 1000;

export interface VideoGuideAnalyticsRecord {
  id: string;
  video_id: string;
  youtube_id: string;
  viewer_key: string;
  viewer_name: string;
  viewer_role: string;
  shop_id: string;
  shop_name: string;
  clicks: number;
  watches: number;
  last_clicked_at?: string;
  last_watched_at?: string;
  updated_at: string;
}

export interface VideoGuidePerVideoRealStats {
  videoId: string;
  totalClicks: number;
  totalWatches: number;
  uniqueUsersClicked: number;
  uniqueUsersWatched: number;
  lastClickedAt: string | null;
  lastWatchedAt: string | null;
}

export interface VideoGuideAggregatedAnalytics {
  byVideoId: Record<string, VideoGuidePerVideoRealStats>;
  totalClicks: number;
  totalWatches: number;
  uniqueUsersClicked: number;
  uniqueUsersWatched: number;
  fetchedAt: string;
}

interface PendingVideoDelta {
  docId: string;
  videoId: string;
  youtubeId: string;
  viewerKey: string;
  viewerName: string;
  viewerRole: string;
  shopId: string;
  shopName: string;
  clicksDelta: number;
  watchesDelta: number;
  lastClickedAt?: string;
  lastWatchedAt?: string;
  updatedAt: string;
}

const recentClickGuard = new Map<string, number>();

function sanitizeKeySegment(raw: string, maxLen = 48): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._@-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return cleaned || 'anon';
}

function getOrCreateDeviceViewerId(): string {
  try {
    const existing = localStorage.getItem(LOCAL_DEVICE_VIEWER_KEY);
    if (existing && /^[a-zA-Z0-9._@-]{4,48}$/.test(existing)) {
      return existing;
    }
    const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(LOCAL_DEVICE_VIEWER_KEY, created);
    return created;
  } catch {
    return `dev_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function buildVideoViewerIdentity(
  currentUser: User | null | undefined,
  currentShop: ShopProfile | null | undefined
): {
  viewerKey: string;
  viewerName: string;
  viewerRole: string;
  shopId: string;
  shopName: string;
} {
  const shopId = sanitizeKeySegment(currentShop?.id || currentUser?.shopId || 'public', 48);
  const shopName = String(currentShop?.shop_name || 'Public Shop').trim().slice(0, 120) || 'Public Shop';

  if (currentUser) {
    const rawUserId =
      currentUser.email ||
      (currentUser.username ? `${shopId}_${currentUser.username}` : '') ||
      getOrCreateDeviceViewerId();
    const viewerKey = sanitizeKeySegment(rawUserId, 56);
    const viewerName =
      String(currentUser.name || currentUser.username || currentUser.email || 'User')
        .trim()
        .slice(0, 100) || 'User';
    const rawRole = String(currentUser.role || 'staff').trim().toLowerCase();
    // Never write escalated role names into analytics records
    const viewerRole =
      rawRole === 'super_admin'
        ? 'admin'
        : ['admin', 'manager', 'cashier', 'salesman', 'staff'].includes(rawRole)
        ? rawRole
        : 'staff';

    return { viewerKey, viewerName, viewerRole, shopId, shopName };
  }

  const devId = getOrCreateDeviceViewerId();
  return {
    viewerKey: sanitizeKeySegment(devId, 56),
    viewerName: 'Guest Visitor',
    viewerRole: 'guest',
    shopId,
    shopName
  };
}

function buildAnalyticsDocId(videoId: string, viewerKey: string): string {
  const safeVideo = sanitizeKeySegment(videoId, 52);
  const safeViewer = sanitizeKeySegment(viewerKey, 56);
  return `${safeVideo}__${safeViewer}`.slice(0, 120);
}

function readLocalRecordsMap(): Record<string, VideoGuideAnalyticsRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_ANALYTICS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, VideoGuideAnalyticsRecord>) : {};
  } catch {
    return {};
  }
}

function writeLocalRecordsMap(map: Record<string, VideoGuideAnalyticsRecord>): void {
  try {
    localStorage.setItem(LOCAL_ANALYTICS_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

function readPendingDeltas(): Record<string, PendingVideoDelta> {
  try {
    const raw = localStorage.getItem(LOCAL_PENDING_DELTAS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PendingVideoDelta>) : {};
  } catch {
    return {};
  }
}

function writePendingDeltas(map: Record<string, PendingVideoDelta>): void {
  try {
    localStorage.setItem(LOCAL_PENDING_DELTAS_KEY, JSON.stringify(map));
  } catch {}
}

function queuePendingDelta(delta: PendingVideoDelta): void {
  const pending = readPendingDeltas();
  const existing = pending[delta.docId];
  if (existing) {
    pending[delta.docId] = {
      ...delta,
      clicksDelta: Math.min(5, existing.clicksDelta + delta.clicksDelta),
      watchesDelta: Math.min(5, existing.watchesDelta + delta.watchesDelta),
      lastClickedAt: delta.lastClickedAt || existing.lastClickedAt,
      lastWatchedAt: delta.lastWatchedAt || existing.lastWatchedAt
    };
  } else {
    pending[delta.docId] = delta;
  }
  writePendingDeltas(pending);
}

function updateLocalAnalyticsMirror(delta: PendingVideoDelta): void {
  const cache = readLocalRecordsMap();
  const prev = cache[delta.docId];
  cache[delta.docId] = {
    id: delta.docId,
    video_id: delta.videoId,
    youtube_id: delta.youtubeId,
    viewer_key: delta.viewerKey,
    viewer_name: delta.viewerName,
    viewer_role: delta.viewerRole,
    shop_id: delta.shopId,
    shop_name: delta.shopName,
    clicks: Math.max(0, (prev?.clicks || 0) + delta.clicksDelta),
    watches: Math.max(0, (prev?.watches || 0) + delta.watchesDelta),
    ...(delta.lastClickedAt || prev?.last_clicked_at
      ? { last_clicked_at: delta.lastClickedAt || prev?.last_clicked_at }
      : {}),
    ...(delta.lastWatchedAt || prev?.last_watched_at
      ? { last_watched_at: delta.lastWatchedAt || prev?.last_watched_at }
      : {}),
    updated_at: delta.updatedAt
  };
  writeLocalRecordsMap(cache);
}

async function writeVideoAnalyticsDeltaToCloud(delta: PendingVideoDelta): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  const ref = doc(db, VIDEO_GUIDE_ANALYTICS_COLLECTION, delta.docId);
  try {
    const payload: Record<string, unknown> = {
      id: delta.docId,
      video_id: delta.videoId.slice(0, 128),
      youtube_id: delta.youtubeId.slice(0, 32),
      viewer_key: delta.viewerKey.slice(0, 96),
      viewer_name: delta.viewerName.slice(0, 120),
      viewer_role: delta.viewerRole.slice(0, 40),
      shop_id: delta.shopId.slice(0, 128),
      shop_name: delta.shopName.slice(0, 200),
      clicks: increment(delta.clicksDelta),
      watches: increment(delta.watchesDelta),
      updated_at: delta.updatedAt
    };
    if (delta.lastClickedAt) {
      payload.last_clicked_at = delta.lastClickedAt;
    }
    if (delta.lastWatchedAt) {
      payload.last_watched_at = delta.lastWatchedAt;
    }
    await setDoc(ref, payload, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${VIDEO_GUIDE_ANALYTICS_COLLECTION}/${delta.docId}`);
    return false;
  }
}

export async function flushPendingVideoGuideAnalytics(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const pending = readPendingDeltas();
  const keys = Object.keys(pending);
  if (keys.length === 0) return;

  for (const key of keys) {
    const item = pending[key];
    if (!item) continue;
    const ok = await writeVideoAnalyticsDeltaToCloud(item);
    if (ok) {
      const latest = readPendingDeltas();
      delete latest[key];
      writePendingDeltas(latest);
    }
  }
}

export async function recordVideoGuideClick(
  video: Pick<VideoGuideItem, 'id' | 'youtubeId'>,
  currentUser: User | null | undefined,
  currentShop: ShopProfile | null | undefined
): Promise<void> {
  if (!video?.id || !video?.youtubeId) return;

  const identity = buildVideoViewerIdentity(currentUser, currentShop);
  const docId = buildAnalyticsDocId(video.id, identity.viewerKey);

  // Guard against accidental double-clicks within 1.5s
  const nowMs = Date.now();
  const prevMs = recentClickGuard.get(docId) || 0;
  if (nowMs - prevMs < 1500) return;
  recentClickGuard.set(docId, nowMs);

  const nowIso = new Date().toISOString();
  const delta: PendingVideoDelta = {
    docId,
    videoId: video.id,
    youtubeId: video.youtubeId,
    viewerKey: identity.viewerKey,
    viewerName: identity.viewerName,
    viewerRole: identity.viewerRole,
    shopId: identity.shopId,
    shopName: identity.shopName,
    clicksDelta: 1,
    watchesDelta: 0,
    lastClickedAt: nowIso,
    updatedAt: nowIso
  };

  updateLocalAnalyticsMirror(delta);
  const synced = await writeVideoAnalyticsDeltaToCloud(delta);
  if (!synced) {
    queuePendingDelta(delta);
  } else {
    void flushPendingVideoGuideAnalytics();
  }
}

export async function recordVideoGuideWatch(
  video: Pick<VideoGuideItem, 'id' | 'youtubeId'>,
  currentUser: User | null | undefined,
  currentShop: ShopProfile | null | undefined
): Promise<void> {
  if (!video?.id || !video?.youtubeId) return;

  const identity = buildVideoViewerIdentity(currentUser, currentShop);
  const docId = buildAnalyticsDocId(video.id, identity.viewerKey);
  const nowIso = new Date().toISOString();

  const delta: PendingVideoDelta = {
    docId,
    videoId: video.id,
    youtubeId: video.youtubeId,
    viewerKey: identity.viewerKey,
    viewerName: identity.viewerName,
    viewerRole: identity.viewerRole,
    shopId: identity.shopId,
    shopName: identity.shopName,
    clicksDelta: 0,
    watchesDelta: 1,
    lastWatchedAt: nowIso,
    updatedAt: nowIso
  };

  updateLocalAnalyticsMirror(delta);
  const synced = await writeVideoAnalyticsDeltaToCloud(delta);
  if (!synced) {
    queuePendingDelta(delta);
  } else {
    void flushPendingVideoGuideAnalytics();
  }
}

export function aggregateVideoAnalyticsRecords(
  records: VideoGuideAnalyticsRecord[]
): VideoGuideAggregatedAnalytics {
  const byVideoId: Record<string, VideoGuidePerVideoRealStats> = {};
  const perVideoClickUsers = new Map<string, Set<string>>();
  const perVideoWatchUsers = new Map<string, Set<string>>();
  const globalClickUsers = new Set<string>();
  const globalWatchUsers = new Set<string>();

  let totalClicks = 0;
  let totalWatches = 0;

  for (const rec of records) {
    if (!rec || !rec.video_id) continue;
    const vid = rec.video_id;
    const clicks = Math.max(0, Number(rec.clicks) || 0);
    const watches = Math.max(0, Number(rec.watches) || 0);

    if (!byVideoId[vid]) {
      byVideoId[vid] = {
        videoId: vid,
        totalClicks: 0,
        totalWatches: 0,
        uniqueUsersClicked: 0,
        uniqueUsersWatched: 0,
        lastClickedAt: null,
        lastWatchedAt: null
      };
    }
    if (!perVideoClickUsers.has(vid)) perVideoClickUsers.set(vid, new Set());
    if (!perVideoWatchUsers.has(vid)) perVideoWatchUsers.set(vid, new Set());

    const stats = byVideoId[vid];
    stats.totalClicks += clicks;
    stats.totalWatches += watches;
    totalClicks += clicks;
    totalWatches += watches;

    if (clicks > 0 && rec.viewer_key) {
      perVideoClickUsers.get(vid)!.add(rec.viewer_key);
      globalClickUsers.add(rec.viewer_key);
    }
    if (watches > 0 && rec.viewer_key) {
      perVideoWatchUsers.get(vid)!.add(rec.viewer_key);
      globalWatchUsers.add(rec.viewer_key);
    }

    if (rec.last_clicked_at && (!stats.lastClickedAt || rec.last_clicked_at > stats.lastClickedAt)) {
      stats.lastClickedAt = rec.last_clicked_at;
    }
    if (rec.last_watched_at && (!stats.lastWatchedAt || rec.last_watched_at > stats.lastWatchedAt)) {
      stats.lastWatchedAt = rec.last_watched_at;
    }
  }

  Object.keys(byVideoId).forEach(vid => {
    byVideoId[vid].uniqueUsersClicked = perVideoClickUsers.get(vid)?.size || 0;
    byVideoId[vid].uniqueUsersWatched = perVideoWatchUsers.get(vid)?.size || 0;
  });

  return {
    byVideoId,
    totalClicks,
    totalWatches,
    uniqueUsersClicked: globalClickUsers.size,
    uniqueUsersWatched: globalWatchUsers.size,
    fetchedAt: new Date().toISOString()
  };
}

export function getCachedVideoGuideAnalyticsSummary(): VideoGuideAggregatedAnalytics {
  const localMap = readLocalRecordsMap();
  return aggregateVideoAnalyticsRecords(Object.values(localMap));
}

/**
 * Fetches real click & watch analytics strictly for verified Super Admin.
 * Returns cached local summary seamlessly if offline or pending Master Auth verification.
 */
export async function fetchAllVideoGuideAnalyticsForSuperAdmin(): Promise<VideoGuideAggregatedAnalytics> {
  const localMap = readLocalRecordsMap();
  const mergedMap: Record<string, VideoGuideAnalyticsRecord> = { ...localMap };

  if (
    typeof navigator !== 'undefined' &&
    !navigator.onLine
  ) {
    return aggregateVideoAnalyticsRecords(Object.values(mergedMap));
  }

  // Ensure auth user is present before querying Super-Admin-only collection
  if (!auth.currentUser) {
    return aggregateVideoAnalyticsRecords(Object.values(mergedMap));
  }

  try {
    await flushPendingVideoGuideAnalytics();
    const q = query(
      collection(db, VIDEO_GUIDE_ANALYTICS_COLLECTION),
      orderBy('updated_at', 'desc'),
      limit(MAX_FETCH_RECORDS)
    );
    const snap = await getDocs(q);
    snap.forEach(docSnap => {
      const data = docSnap.data() as Partial<VideoGuideAnalyticsRecord>;
      if (!data || !data.video_id || !data.viewer_key) return;
      const id = String(data.id || docSnap.id);
      const localExisting = mergedMap[id];
      const cloudRecord: VideoGuideAnalyticsRecord = {
        id,
        video_id: String(data.video_id),
        youtube_id: String(data.youtube_id || ''),
        viewer_key: String(data.viewer_key),
        viewer_name: String(data.viewer_name || 'User'),
        viewer_role: String(data.viewer_role || 'staff'),
        shop_id: String(data.shop_id || ''),
        shop_name: String(data.shop_name || 'Shop'),
        clicks: Math.max(Number(data.clicks) || 0, localExisting?.clicks || 0),
        watches: Math.max(Number(data.watches) || 0, localExisting?.watches || 0),
        ...(data.last_clicked_at ? { last_clicked_at: String(data.last_clicked_at) } : {}),
        ...(data.last_watched_at ? { last_watched_at: String(data.last_watched_at) } : {}),
        updated_at: String(data.updated_at || new Date().toISOString())
      };
      mergedMap[id] = cloudRecord;
    });
    writeLocalRecordsMap(mergedMap);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, VIDEO_GUIDE_ANALYTICS_COLLECTION);
  }

  return aggregateVideoAnalyticsRecords(Object.values(mergedMap));
}
