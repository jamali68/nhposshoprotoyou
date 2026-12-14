/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import { collection, doc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { ShopProfile, User } from '../types/pos';
import type { TenantShopInfo } from '../superadmin/types';

export interface UserActivitySessionRecord {
  session_id: string;
  started_at: string; // ISO
  ended_at: string; // ISO
  duration_sec: number;
  views_visited: string[]; // Max 8 unique views
  device_type: 'Mobile' | 'Desktop';
  actions_count: number;
  source?: 'live_tracker' | 'record_history';
}

export interface UserActivityProfile {
  id: string; // Firestore doc id e.g. ua_owner or ua_nh-ali
  record_type: 'user_activity';
  shop_id: string;
  shop_name: string;
  user_key: string;
  user_name: string;
  user_role: string;
  user_email: string;
  total_sessions: number;
  total_active_seconds: number;
  today_date: string; // YYYY-MM-DD
  today_sessions: number;
  today_active_seconds: number;
  last_session_seconds: number;
  first_seen_at: string;
  last_seen_at: string;
  last_view: string;
  device_type: 'Mobile' | 'Desktop';
  browser_info: string;
  module_seconds: Record<string, number>;
  recent_sessions: UserActivitySessionRecord[];
  updated_at: string;
  // Optional enriched fields (computed on-demand in Super Admin inspector, never bloating writes)
  total_entries_recorded?: number;
  today_entries_recorded?: number;
  module_entry_counts?: Record<string, number>;
  data_source?: 'live_tracker' | 'record_history' | 'combined';
}

export interface ShopUsageActivitySummary {
  total_sessions: number;
  total_active_seconds: number;
  today_date: string;
  today_sessions: number;
  today_active_seconds: number;
  last_seen_at: string;
  last_active_user_name: string;
  last_active_user_role: string;
  last_view: string;
  last_session_seconds: number;
  device_type: 'Mobile' | 'Desktop';
  unique_users_count: number;
  tracked_user_keys?: string[];
  top_modules: Record<string, number>;
  updated_at: string;
}

const LOCAL_STORAGE_PREFIX = 'nh_user_activity_v1_';
const SHOP_SUMMARY_LOCAL_PREFIX = 'nh_shop_activity_summary_v1_';
const IDLE_TIMEOUT_MS = 2 * 60 * 1000; // Pause timer if no interaction for 2 minutes
const NEW_SESSION_GAP_MS = 5 * 60 * 1000; // Treat return after >= 5 minutes as a new session
const MIN_FLUSH_GAP_MS = 60 * 1000; // Never write to Firestore more than once per 60s
const PERIODIC_FLUSH_MS = 15 * 60 * 1000; // Checkpoint at most once every 15m during long sessions
const MIN_UNSYNCED_SECONDS_FOR_FLUSH = 15; // Skip tiny noise writes (< 15s) unless a brand new session started
const MAX_RECENT_SESSIONS = 10;
const MAX_MODULE_KEYS = 12;

export function getLocalTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (sec === 0) return '0s';
  if (sec < 60) return `${sec}s`;
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return remSec > 0 && mins < 10 ? `${mins}m ${remSec}s` : `${mins}m`;
}

export function formatViewDisplayName(viewId: string): string {
  const map: Record<string, string> = {
    dashboard: 'Dashboard',
    daily_cash: 'Daily Cash Book',
    back_cash: 'Back Cash',
    expenses: 'Expenses',
    easyload: 'EasyLoad Ledger',
    bottle_stock: 'Bottle Stock',
    items_price: 'Items & Prices',
    wholesaler: 'Wholesaler Ledger',
    customer: 'Customer Ledger',
    pos: 'POS Counter',
    monthly_summary: 'Monthly Summary',
    reports: 'Reports',
    google_drive_vault: 'Drive Vault',
    reminders: 'Reminders',
    staff_management: 'Staff Management',
    permissions: 'Permissions',
    deleted_history: 'Deleted Logs',
    edit_history: 'Edit History',
    user_guide: 'User Guide',
    video_guide: 'Video Guide',
    packages_info: 'Packages Info'
  };
  return map[viewId] || viewId.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function detectDeviceType(): 'Mobile' | 'Desktop' {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

function detectBrowserInfo(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent || '';
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  let os = 'Web';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} • ${os}`;
}

function sanitizeSafeKey(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._@-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || 'user';
}

function resolveUserActivityIdentity(user: User): {
  userKey: string;
  docId: string;
  userName: string;
  userRole: string;
  userEmail: string;
} {
  const isOwnerAdmin = Boolean(user.isGoogleUser || user.role === 'admin' || user.role === 'super_admin');
  const rawKey = isOwnerAdmin
    ? `owner_${user.email || user.username || 'admin'}`
    : `staff_${user.username || user.name || 'staff'}`;
  const userKey = sanitizeSafeKey(rawKey);
  const docId = `ua_${userKey}`.slice(0, 120);
  const userName = (user.name || user.username || user.email || 'Store User').slice(0, 120);
  // Enforce safe non-escalated role value (never write 'super_admin' to shop subcollections)
  const safeRole =
    user.role === 'manager' || user.role === 'cashier' || user.role === 'salesman'
      ? user.role
      : isOwnerAdmin
      ? 'admin'
      : 'staff';
  const userEmail = (user.email || '').slice(0, 150);
  return { userKey, docId, userName, userRole: safeRole, userEmail };
}

function trimTopModules(map: Record<string, number>, maxKeys: number): Record<string, number> {
  const entries = Object.entries(map || {})
    .filter(([k, v]) => k && Number.isFinite(v) && v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeys);
  const out: Record<string, number> = {};
  entries.forEach(([k, v]) => {
    out[k.slice(0, 48)] = Math.round(v);
  });
  return out;
}

function loadLocalUserProfile(shopId: string, userKey: string): UserActivityProfile | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${shopId}_${userKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as UserActivityProfile;
  } catch {}
  return null;
}

function saveLocalUserProfile(profile: UserActivityProfile): void {
  try {
    localStorage.setItem(
      `${LOCAL_STORAGE_PREFIX}${profile.shop_id}_${profile.user_key}`,
      JSON.stringify(profile)
    );
  } catch {}
}

function loadLocalShopSummary(shopId: string): ShopUsageActivitySummary | null {
  try {
    const raw = localStorage.getItem(`${SHOP_SUMMARY_LOCAL_PREFIX}${shopId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as ShopUsageActivitySummary;
  } catch {}
  return null;
}

function saveLocalShopSummary(shopId: string, summary: ShopUsageActivitySummary): void {
  try {
    localStorage.setItem(`${SHOP_SUMMARY_LOCAL_PREFIX}${shopId}`, JSON.stringify(summary));
  } catch {}
}

/**
 * Flush compact user activity profile & shop-level rollup directly to Firestore.
 * ZERO serverless function invocations! Uses existing allowlisted paths in firestore.rules:
 *  1) /shops/{shopId}/auth_audit_logs/ua_{userKey}
 *  2) /shops/{shopId} (merge field: usage_activity_summary)
 */
async function flushUserActivityToCloud(
  profile: UserActivityProfile,
  deltaSessions: number,
  deltaSeconds: number,
  deltaModuleSeconds: Record<string, number>
): Promise<void> {
  if (!profile.shop_id || profile.shop_id === 'demo_shop_shared') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const nowIso = new Date().toISOString();
  const todayKey = getLocalTodayDateKey();

  const sanitizedProfile: UserActivityProfile = {
    id: profile.id,
    record_type: 'user_activity',
    shop_id: profile.shop_id,
    shop_name: profile.shop_name,
    user_key: profile.user_key,
    user_name: profile.user_name,
    user_role: profile.user_role,
    user_email: profile.user_email,
    total_sessions: profile.total_sessions,
    total_active_seconds: profile.total_active_seconds,
    today_date: profile.today_date,
    today_sessions: profile.today_sessions,
    today_active_seconds: profile.today_active_seconds,
    last_session_seconds: profile.last_session_seconds,
    first_seen_at: profile.first_seen_at,
    last_seen_at: profile.last_seen_at,
    last_view: profile.last_view,
    device_type: profile.device_type,
    browser_info: profile.browser_info,
    module_seconds: trimTopModules(profile.module_seconds, MAX_MODULE_KEYS),
    recent_sessions: (profile.recent_sessions || []).slice(0, MAX_RECENT_SESSIONS),
    updated_at: nowIso
  };

  // 1. Write 1 compact per-user summary document inside existing allowlisted auth_audit_logs subcollection
  try {
    const userDocRef = doc(db, 'shops', profile.shop_id, 'auth_audit_logs', profile.id);
    await setDoc(userDocRef, sanitizedProfile, { merge: true });
  } catch {
    // Non-blocking: local copy stays intact and retries on next natural flush
  }

  // 2. Roll up compact shop-level usage_activity_summary onto /shops/{shopId}
  try {
    const prevSummary = loadLocalShopSummary(profile.shop_id);
    const sameDay = prevSummary?.today_date === todayKey;
    const trackedUsers = new Set<string>(prevSummary?.tracked_user_keys || []);
    trackedUsers.add(profile.user_key);

    const combinedModules: Record<string, number> = { ...(prevSummary?.top_modules || {}) };
    Object.entries(deltaModuleSeconds).forEach(([mod, sec]) => {
      if (sec > 0) {
        combinedModules[mod] = (combinedModules[mod] || 0) + Math.round(sec);
      }
    });
    if (Object.keys(combinedModules).length === 0) {
      Object.assign(combinedModules, sanitizedProfile.module_seconds);
    }

    const nextSummary: ShopUsageActivitySummary = {
      total_sessions: Math.max(
        sanitizedProfile.total_sessions,
        (prevSummary?.total_sessions || 0) + Math.max(0, deltaSessions)
      ),
      total_active_seconds: Math.max(
        sanitizedProfile.total_active_seconds,
        (prevSummary?.total_active_seconds || 0) + Math.max(0, Math.round(deltaSeconds))
      ),
      today_date: todayKey,
      today_sessions: Math.max(
        sanitizedProfile.today_date === todayKey ? sanitizedProfile.today_sessions : 0,
        (sameDay ? prevSummary?.today_sessions || 0 : 0) + Math.max(0, deltaSessions)
      ),
      today_active_seconds: Math.max(
        sanitizedProfile.today_date === todayKey ? sanitizedProfile.today_active_seconds : 0,
        (sameDay ? prevSummary?.today_active_seconds || 0 : 0) + Math.max(0, Math.round(deltaSeconds))
      ),
      last_seen_at: sanitizedProfile.last_seen_at,
      last_active_user_name: sanitizedProfile.user_name,
      last_active_user_role: sanitizedProfile.user_role,
      last_view: sanitizedProfile.last_view,
      last_session_seconds: sanitizedProfile.last_session_seconds,
      device_type: sanitizedProfile.device_type,
      unique_users_count: Math.max(1, trackedUsers.size),
      tracked_user_keys: Array.from(trackedUsers).slice(0, 30),
      top_modules: trimTopModules(combinedModules, 8),
      updated_at: nowIso
    };

    saveLocalShopSummary(profile.shop_id, nextSummary);
    const shopRef = doc(db, 'shops', profile.shop_id);
    await setDoc(shopRef, { usage_activity_summary: nextSummary }, { merge: true });
  } catch {
    // Non-blocking
  }
}

/**
 * Lightweight local-first React hook mounted in App.tsx.
 * Tracks real active usage duration, session count, and module usage locally with ZERO serverless calls,
 * flushing to Firestore ONLY on session end / tab hide / 15-min checkpoint / logout.
 */
export function useUserActivityTracker(params: {
  currentUser: User | null;
  currentShop: ShopProfile | null;
  activeView: string;
  isDemoMode: boolean;
  isSuperAdminSupportMode: boolean;
}): void {
  const { currentUser, currentShop, activeView, isDemoMode, isSuperAdminSupportMode } = params;

  const activeViewRef = useRef<string>(activeView);
  activeViewRef.current = activeView;

  const lastInteractionMsRef = useRef<number>(Date.now());
  const stateRef = useRef<{
    profile: UserActivityProfile | null;
    currentSession: UserActivitySessionRecord | null;
    unsyncedSeconds: number;
    unsyncedSessions: number;
    unsyncedModules: Record<string, number>;
    lastFlushMs: number;
  }>({
    profile: null,
    currentSession: null,
    unsyncedSeconds: 0,
    unsyncedSessions: 0,
    unsyncedModules: {},
    lastFlushMs: 0
  });

  // Track user interactions & view switches (purely in-memory, zero writes)
  useEffect(() => {
    const bumpInteraction = () => {
      lastInteractionMsRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bumpInteraction, { passive: true });
    window.addEventListener('keydown', bumpInteraction, { passive: true });
    window.addEventListener('touchstart', bumpInteraction, { passive: true });
    window.addEventListener('scroll', bumpInteraction, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', bumpInteraction);
      window.removeEventListener('keydown', bumpInteraction);
      window.removeEventListener('touchstart', bumpInteraction);
      window.removeEventListener('scroll', bumpInteraction);
    };
  }, []);

  // Record view changes inside the active session
  useEffect(() => {
    lastInteractionMsRef.current = Date.now();
    const st = stateRef.current;
    if (!st.profile || !st.currentSession) return;
    if (activeView && activeView !== 'super_admin') {
      st.profile.last_view = activeView;
      if (
        !st.currentSession.views_visited.includes(activeView) &&
        st.currentSession.views_visited.length < 8
      ) {
        st.currentSession.views_visited = [...st.currentSession.views_visited, activeView];
      }
      st.currentSession.actions_count += 1;
    }
  }, [activeView]);

  // Track any real store user (including owner using their own shop in normal mode; pauses when inside Super Admin portal or Support Mode)
  const shopId = currentShop?.id || currentUser?.shopId || '';
  const shopName = currentShop?.shop_name || currentUser?.shopName || '';
  const userIdentityKey =
    currentUser &&
    shopId &&
    shopId !== 'demo_shop_shared' &&
    !isDemoMode &&
    !isSuperAdminSupportMode
      ? `${shopId}::${currentUser.username || currentUser.email || 'user'}::${currentUser.role}`
      : '';

  useEffect(() => {
    if (!userIdentityKey || !currentUser || !shopId) {
      return;
    }

    const identity = resolveUserActivityIdentity(currentUser);
    const now = new Date();
    const nowIso = now.toISOString();
    const todayKey = getLocalTodayDateKey(now);
    const deviceType = detectDeviceType();
    const browserInfo = detectBrowserInfo();

    const existing = loadLocalUserProfile(shopId, identity.userKey);
    const lastSeenMs = existing?.last_seen_at ? new Date(existing.last_seen_at).getTime() : 0;
    const isNewSession = !existing || !lastSeenMs || Date.now() - lastSeenMs >= NEW_SESSION_GAP_MS;

    const sameDay = existing?.today_date === todayKey;
    const currentView =
      activeViewRef.current && activeViewRef.current !== 'super_admin'
        ? activeViewRef.current
        : 'dashboard';

    let sessionRecord: UserActivitySessionRecord;
    let recentSessions: UserActivitySessionRecord[] = [...(existing?.recent_sessions || [])];

    if (isNewSession || recentSessions.length === 0) {
      sessionRecord = {
        session_id: `sess_${Date.now().toString(36)}`,
        started_at: nowIso,
        ended_at: nowIso,
        duration_sec: 0,
        views_visited: [currentView],
        device_type: deviceType,
        actions_count: 1,
        source: 'live_tracker'
      };
      recentSessions = [sessionRecord, ...recentSessions].slice(0, MAX_RECENT_SESSIONS);
    } else {
      sessionRecord = { ...recentSessions[0] };
      recentSessions[0] = sessionRecord;
    }

    const profile: UserActivityProfile = {
      id: identity.docId,
      record_type: 'user_activity',
      shop_id: shopId,
      shop_name: shopName || existing?.shop_name || shopId,
      user_key: identity.userKey,
      user_name: identity.userName,
      user_role: identity.userRole,
      user_email: identity.userEmail,
      total_sessions: (existing?.total_sessions || 0) + (isNewSession ? 1 : 0),
      total_active_seconds: existing?.total_active_seconds || 0,
      today_date: todayKey,
      today_sessions: (sameDay ? existing?.today_sessions || 0 : 0) + (isNewSession ? 1 : 0),
      today_active_seconds: sameDay ? existing?.today_active_seconds || 0 : 0,
      last_session_seconds: sessionRecord.duration_sec,
      first_seen_at: existing?.first_seen_at || nowIso,
      last_seen_at: nowIso,
      last_view: currentView,
      device_type: deviceType,
      browser_info: browserInfo,
      module_seconds: { ...(existing?.module_seconds || {}) },
      recent_sessions: recentSessions,
      updated_at: nowIso
    };

    saveLocalUserProfile(profile);

    stateRef.current = {
      profile,
      currentSession: sessionRecord,
      unsyncedSeconds: 0,
      unsyncedSessions: isNewSession ? 1 : 0,
      unsyncedModules: {},
      lastFlushMs: 0
    };

    const performFlush = (force = false) => {
      const st = stateRef.current;
      if (!st.profile) return;
      const nowMs = Date.now();
      const hasMeaningfulChange =
        st.unsyncedSessions > 0 || st.unsyncedSeconds >= MIN_UNSYNCED_SECONDS_FOR_FLUSH;
      if (!hasMeaningfulChange) return;
      if (!force && st.lastFlushMs > 0 && nowMs - st.lastFlushMs < MIN_FLUSH_GAP_MS) {
        return;
      }

      const dSess = st.unsyncedSessions;
      const dSec = st.unsyncedSeconds;
      const dMods = { ...st.unsyncedModules };
      st.unsyncedSessions = 0;
      st.unsyncedSeconds = 0;
      st.unsyncedModules = {};
      st.lastFlushMs = nowMs;
      saveLocalUserProfile(st.profile);

      void flushUserActivityToCloud(st.profile, dSess, dSec, dMods);
    };

    // 1-second local-only active timer (ZERO network traffic; pauses when inside super_admin portal, hidden, or idle > 2m)
    let localSaveCounter = 0;
    const secInterval = window.setInterval(() => {
      const st = stateRef.current;
      if (!st.profile || !st.currentSession) return;
      if (activeViewRef.current === 'super_admin') return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (Date.now() - lastInteractionMsRef.current > IDLE_TIMEOUT_MS) return;

      const tickDate = getLocalTodayDateKey();
      if (st.profile.today_date !== tickDate) {
        st.profile.today_date = tickDate;
        st.profile.today_sessions = 1;
        st.profile.today_active_seconds = 0;
      }

      const viewKey = activeViewRef.current || 'dashboard';

      st.profile.total_active_seconds += 1;
      st.profile.today_active_seconds += 1;
      st.profile.last_seen_at = new Date().toISOString();
      st.profile.last_view = viewKey;
      st.profile.module_seconds[viewKey] = (st.profile.module_seconds[viewKey] || 0) + 1;

      st.currentSession.duration_sec += 1;
      st.currentSession.ended_at = st.profile.last_seen_at;
      st.profile.last_session_seconds = st.currentSession.duration_sec;
      if (st.profile.recent_sessions.length > 0) {
        st.profile.recent_sessions[0] = { ...st.currentSession };
      }

      st.unsyncedSeconds += 1;
      st.unsyncedModules[viewKey] = (st.unsyncedModules[viewKey] || 0) + 1;

      localSaveCounter += 1;
      if (localSaveCounter >= 15) {
        localSaveCounter = 0;
        saveLocalUserProfile(st.profile);
      }
    }, 1000);

    // Periodic 15-minute checkpoint for very long open sessions
    const periodicFlushTimer = window.setInterval(() => {
      if (stateRef.current.unsyncedSeconds >= 60) {
        performFlush(false);
      }
    }, PERIODIC_FLUSH_MS);

    // Flush once on initial new session after 30s so short visits (30s+) are captured cleanly
    const initialVisitTimer = window.setTimeout(() => {
      if (stateRef.current.unsyncedSessions > 0 && activeViewRef.current !== 'super_admin') {
        performFlush(true);
      }
    }, 30000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        performFlush(false);
      } else {
        lastInteractionMsRef.current = Date.now();
      }
    };

    const handlePageHide = () => {
      performFlush(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(secInterval);
      window.clearInterval(periodicFlushTimer);
      window.clearTimeout(initialVisitTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      performFlush(true);
    };
  }, [userIdentityKey, shopId, shopName]);
}

interface RawActivityEvent {
  timestampMs: number;
  iso: string;
  userKey: string;
  userName: string;
  userRole: string;
  moduleKey: string;
}

function parseTimestampMs(rawIso?: unknown, fallbackDate?: unknown): number {
  if (typeof rawIso === 'number' && Number.isFinite(rawIso) && rawIso > 0) return rawIso;
  if (typeof rawIso === 'string' && rawIso.trim()) {
    const ms = new Date(rawIso).getTime();
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  if (typeof fallbackDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(fallbackDate.trim())) {
    const ms = new Date(`${fallbackDate.trim().slice(0, 10)}T12:00:00`).getTime();
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  return 0;
}

/**
 * Reconstruct real historical user activity sessions from a store's existing Firestore records
 * (daily_transactions, back_cash_transactions, stock_transactions, edit_history, deleted_history).
 * Clusters actions within 30 minutes into real working sessions so existing stores show rich
 * per-user activity IMMEDIATELY — even before they receive the new live tracker build!
 */
function buildProfilesFromHistoricalEvents(
  shop: TenantShopInfo,
  events: RawActivityEvent[]
): UserActivityProfile[] {
  if (events.length === 0) return [];
  const todayKey = getLocalTodayDateKey();
  const SESSION_CLUSTER_GAP_MS = 30 * 60 * 1000; // 30-min cluster gap for historical entries
  const MIN_ENTRY_WORK_SECONDS = 75; // Realistic ~1.25 min work buffer per single entry session

  const byUser = new Map<string, { userName: string; userRole: string; events: RawActivityEvent[] }>();
  events.forEach(ev => {
    const k = ev.userKey;
    const existing = byUser.get(k);
    if (existing) {
      existing.events.push(ev);
      // Prefer richer display name over generic 'admin'
      if (
        (existing.userName === 'Admin' || existing.userName === 'Store Owner') &&
        ev.userName &&
        ev.userName !== 'Admin'
      ) {
        existing.userName = ev.userName;
      }
    } else {
      byUser.set(k, {
        userName: ev.userName || shop.owner_name || 'Store Owner',
        userRole: ev.userRole || 'admin',
        events: [ev]
      });
    }
  });

  const profiles: UserActivityProfile[] = [];

  byUser.forEach((group, userKey) => {
    const sorted = [...group.events].sort((a, b) => a.timestampMs - b.timestampMs);
    const sessions: UserActivitySessionRecord[] = [];
    const moduleSeconds: Record<string, number> = {};
    const moduleEntryCounts: Record<string, number> = {};

    let todayEntries = 0;
    let curCluster: RawActivityEvent[] = [];

    const finalizeCluster = (cluster: RawActivityEvent[]) => {
      if (cluster.length === 0) return;
      const first = cluster[0];
      const last = cluster[cluster.length - 1];
      const spanSec = Math.max(0, Math.round((last.timestampMs - first.timestampMs) / 1000));
      // Real span + active preparation buffer (at least 75s per session, or span + 60s)
      const estimatedDurationSec =
        spanSec > 0 ? spanSec + 60 : Math.max(MIN_ENTRY_WORK_SECONDS, cluster.length * 45);

      const uniqueViews = Array.from(new Set(cluster.map(c => c.moduleKey))).slice(0, 8);
      // Distribute session duration across modules visited in this cluster proportionally by entry count
      const perModCount: Record<string, number> = {};
      cluster.forEach(c => {
        perModCount[c.moduleKey] = (perModCount[c.moduleKey] || 0) + 1;
      });
      Object.entries(perModCount).forEach(([mod, cnt]) => {
        const share = Math.round((cnt / cluster.length) * estimatedDurationSec);
        moduleSeconds[mod] = (moduleSeconds[mod] || 0) + Math.max(30, share);
      });

      sessions.push({
        session_id: `hist_${first.timestampMs.toString(36)}`,
        started_at: new Date(first.timestampMs).toISOString(),
        ended_at: new Date(last.timestampMs).toISOString(),
        duration_sec: estimatedDurationSec,
        views_visited: uniqueViews,
        device_type: 'Mobile',
        actions_count: cluster.length,
        source: 'record_history'
      });
    };

    sorted.forEach(ev => {
      moduleEntryCounts[ev.moduleKey] = (moduleEntryCounts[ev.moduleKey] || 0) + 1;
      if (getLocalTodayDateKey(new Date(ev.timestampMs)) === todayKey) {
        todayEntries += 1;
      }

      if (curCluster.length === 0) {
        curCluster = [ev];
      } else {
        const prev = curCluster[curCluster.length - 1];
        if (ev.timestampMs - prev.timestampMs <= SESSION_CLUSTER_GAP_MS) {
          curCluster.push(ev);
        } else {
          finalizeCluster(curCluster);
          curCluster = [ev];
        }
      }
    });
    finalizeCluster(curCluster);

    // Most recent sessions first
    sessions.sort((a, b) => new Date(b.ended_at).getTime() - new Date(a.ended_at).getTime());

    const totalActiveSeconds = sessions.reduce((sum, s) => sum + s.duration_sec, 0);
    const todaySessionsList = sessions.filter(
      s => getLocalTodayDateKey(new Date(s.ended_at)) === todayKey
    );
    const todaySessions = todaySessionsList.length;
    const todayActiveSeconds = todaySessionsList.reduce((sum, s) => sum + s.duration_sec, 0);
    const firstEv = sorted[0];
    const lastEv = sorted[sorted.length - 1];

    profiles.push({
      id: `hist_${userKey}`,
      record_type: 'user_activity',
      shop_id: shop.id,
      shop_name: shop.shop_name,
      user_key: userKey,
      user_name: group.userName,
      user_role: group.userRole,
      user_email: group.userRole === 'admin' ? shop.owner_email || '' : '',
      total_sessions: sessions.length,
      total_active_seconds: totalActiveSeconds,
      today_date: todayKey,
      today_sessions: todaySessions,
      today_active_seconds: todayActiveSeconds,
      last_session_seconds: sessions[0]?.duration_sec || 0,
      first_seen_at: new Date(firstEv.timestampMs).toISOString(),
      last_seen_at: new Date(lastEv.timestampMs).toISOString(),
      last_view: lastEv.moduleKey,
      device_type: 'Mobile',
      browser_info: 'Derived from Store Records',
      module_seconds: trimTopModules(moduleSeconds, MAX_MODULE_KEYS),
      recent_sessions: sessions.slice(0, MAX_RECENT_SESSIONS),
      updated_at: new Date(lastEv.timestampMs).toISOString(),
      total_entries_recorded: sorted.length,
      today_entries_recorded: todayEntries,
      module_entry_counts: moduleEntryCounts,
      data_source: 'record_history'
    });
  });

  return profiles;
}

/**
 * ON-DEMAND Super Admin Fetch:
 * Fetches per-user (Owner + all Staff) activity profiles for ONE store ONLY when Super Admin clicks "Inspect Sessions".
 * Combines:
 *  1) Direct live session tracker profiles (/shops/{shopId}/auth_audit_logs/ua_*)
 *  2) Bounded historical activity reconstructed from existing store entries (daily_transactions, back_cash_transactions,
 *     stock_transactions, edit_history, deleted_history) so EVERY active store shows rich data IMMEDIATELY!
 * Zero background polling, zero live listeners, zero Netlify serverless functions!
 */
export async function fetchShopUserActivitiesOnDemand(
  shop: TenantShopInfo
): Promise<UserActivityProfile[]> {
  const shopId = shop.id;
  if (!shopId) return [];

  const [
    auditSnapRes,
    dailySnapRes,
    backSnapRes,
    stockSnapRes,
    editSnapRes,
    delSnapRes
  ] = await Promise.allSettled([
    getDocs(query(collection(db, 'shops', shopId, 'auth_audit_logs'), limit(100))),
    getDocs(query(collection(db, 'shops', shopId, 'daily_transactions'), limit(250))),
    getDocs(query(collection(db, 'shops', shopId, 'back_cash_transactions'), limit(250))),
    getDocs(query(collection(db, 'shops', shopId, 'stock_transactions'), limit(150))),
    getDocs(query(collection(db, 'shops', shopId, 'edit_history'), limit(100))),
    getDocs(query(collection(db, 'shops', shopId, 'deleted_history'), limit(100)))
  ]);

  // 1. Live session tracker profiles
  const liveProfiles: UserActivityProfile[] = [];
  if (auditSnapRes.status === 'fulfilled') {
    auditSnapRes.value.forEach(d => {
      const data = d.data() as Partial<UserActivityProfile>;
      if (d.id.startsWith('ua_') || data?.record_type === 'user_activity') {
        liveProfiles.push({
          id: d.id,
          record_type: 'user_activity',
          shop_id: data.shop_id || shopId,
          shop_name: data.shop_name || shop.shop_name,
          user_key: data.user_key || d.id.replace(/^ua_/, ''),
          user_name: data.user_name || shop.owner_name || 'Store User',
          user_role: data.user_role || 'staff',
          user_email: data.user_email || '',
          total_sessions: Number(data.total_sessions) || 0,
          total_active_seconds: Number(data.total_active_seconds) || 0,
          today_date: data.today_date || '',
          today_sessions: Number(data.today_sessions) || 0,
          today_active_seconds: Number(data.today_active_seconds) || 0,
          last_session_seconds: Number(data.last_session_seconds) || 0,
          first_seen_at: data.first_seen_at || '',
          last_seen_at: data.last_seen_at || data.updated_at || '',
          last_view: data.last_view || 'dashboard',
          device_type: data.device_type === 'Mobile' ? 'Mobile' : 'Desktop',
          browser_info: data.browser_info || 'Web',
          module_seconds:
            data.module_seconds && typeof data.module_seconds === 'object' ? data.module_seconds : {},
          recent_sessions: Array.isArray(data.recent_sessions) ? data.recent_sessions : [],
          updated_at: data.updated_at || '',
          data_source: 'live_tracker'
        });
      }
    });
  }

  // 2. Historical activity events from existing store collections
  const rawEvents: RawActivityEvent[] = [];
  const ownerName = shop.owner_name || 'Store Owner';
  const ownerEmailLower = (shop.owner_email || '').trim().toLowerCase();

  const normalizeEventUser = (rawActor?: unknown, rawDisplayName?: unknown, rawRole?: unknown) => {
    const actorStr = String(rawActor || '').trim();
    const displayStr = String(rawDisplayName || '').trim();
    const roleStr = String(rawRole || '').trim().toLowerCase();
    const lowerActor = actorStr.toLowerCase();

    const isOwner =
      !actorStr ||
      lowerActor === 'admin' ||
      lowerActor === 'owner' ||
      lowerActor === ownerEmailLower ||
      lowerActor === ownerName.toLowerCase() ||
      roleStr === 'admin' ||
      roleStr === 'super_admin';

    if (isOwner) {
      return {
        userKey: 'owner',
        userName: displayStr && displayStr.toLowerCase() !== 'admin' ? displayStr : ownerName,
        userRole: 'admin'
      };
    }

    const cleanName = displayStr || actorStr;
    return {
      userKey: sanitizeSafeKey(actorStr || cleanName),
      userName: cleanName,
      userRole:
        roleStr === 'manager' || roleStr === 'cashier' || roleStr === 'salesman' ? roleStr : 'staff'
    };
  };

  if (dailySnapRes.status === 'fulfilled') {
    dailySnapRes.value.forEach(d => {
      const data = d.data() as Record<string, any>;
      const ms = parseTimestampMs(data.created_at, data.transaction_date);
      if (!ms) return;
      const u = normalizeEventUser(data.created_by, data.created_by_name, data.created_by_role);
      rawEvents.push({
        timestampMs: ms,
        iso: new Date(ms).toISOString(),
        userKey: u.userKey,
        userName: u.userName,
        userRole: u.userRole,
        moduleKey: 'daily_cash'
      });
    });
  }

  if (backSnapRes.status === 'fulfilled') {
    backSnapRes.value.forEach(d => {
      const data = d.data() as Record<string, any>;
      const ms = parseTimestampMs(data.created_at, data.transaction_date);
      if (!ms) return;
      const u = normalizeEventUser(data.created_by, data.created_by_name, data.created_by_role);
      rawEvents.push({
        timestampMs: ms,
        iso: new Date(ms).toISOString(),
        userKey: u.userKey,
        userName: u.userName,
        userRole: u.userRole,
        moduleKey: 'back_cash'
      });
    });
  }

  if (stockSnapRes.status === 'fulfilled') {
    stockSnapRes.value.forEach(d => {
      const data = d.data() as Record<string, any>;
      const ms = parseTimestampMs(data.created_at);
      if (!ms) return;
      const u = normalizeEventUser(data.user_name, data.user_name);
      rawEvents.push({
        timestampMs: ms,
        iso: new Date(ms).toISOString(),
        userKey: u.userKey,
        userName: u.userName,
        userRole: u.userRole,
        moduleKey: 'bottle_stock'
      });
    });
  }

  if (editSnapRes.status === 'fulfilled') {
    editSnapRes.value.forEach(d => {
      const data = d.data() as Record<string, any>;
      const ms = parseTimestampMs(data.edited_at, data.transaction_date);
      if (!ms) return;
      const u = normalizeEventUser(data.edited_by, data.edited_by);
      rawEvents.push({
        timestampMs: ms,
        iso: new Date(ms).toISOString(),
        userKey: u.userKey,
        userName: u.userName,
        userRole: u.userRole,
        moduleKey: data.source === 'back' ? 'back_cash' : 'daily_cash'
      });
    });
  }

  if (delSnapRes.status === 'fulfilled') {
    delSnapRes.value.forEach(d => {
      const data = d.data() as Record<string, any>;
      const ms = parseTimestampMs(data.deleted_at, data.transaction_date);
      if (!ms) return;
      const u = normalizeEventUser(data.deleted_by, data.deleted_by_name);
      const modKey =
        data.source === 'back_cash'
          ? 'back_cash'
          : data.source === 'customer_khata'
          ? 'customer'
          : data.source === 'wholesaler_khata'
          ? 'wholesaler'
          : 'daily_cash';
      rawEvents.push({
        timestampMs: ms,
        iso: new Date(ms).toISOString(),
        userKey: u.userKey,
        userName: u.userName,
        userRole: u.userRole,
        moduleKey: modKey
      });
    });
  }

  const historicalProfiles = buildProfilesFromHistoricalEvents(shop, rawEvents);

  // 3. Merge live profiles + historical profiles cleanly (matching owner with owner, staff with staff)
  const mergedResults: UserActivityProfile[] = [...liveProfiles];
  historicalProfiles.forEach(hist => {
    const matchIdx = mergedResults.findIndex(live => {
      if (hist.user_role === 'admin' && live.user_role === 'admin') return true;
      return (
        live.user_key.includes(hist.user_key) ||
        live.user_name.toLowerCase() === hist.user_name.toLowerCase()
      );
    });
    if (matchIdx >= 0) {
      const live = mergedResults[matchIdx];
      const mergedMods: Record<string, number> = { ...hist.module_seconds };
      Object.entries(live.module_seconds || {}).forEach(([k, v]) => {
        mergedMods[k] = Math.max(mergedMods[k] || 0, v);
      });
      const combinedSessions = [...(live.recent_sessions || []), ...(hist.recent_sessions || [])]
        .sort((a, b) => new Date(b.ended_at).getTime() - new Date(a.ended_at).getTime())
        .slice(0, MAX_RECENT_SESSIONS);

      mergedResults[matchIdx] = {
        ...live,
        total_sessions: Math.max(live.total_sessions, hist.total_sessions),
        total_active_seconds: Math.max(live.total_active_seconds, hist.total_active_seconds),
        today_sessions: Math.max(
          live.today_date === hist.today_date ? live.today_sessions : 0,
          hist.today_sessions
        ),
        today_active_seconds: Math.max(
          live.today_date === hist.today_date ? live.today_active_seconds : 0,
          hist.today_active_seconds
        ),
        first_seen_at:
          live.first_seen_at && hist.first_seen_at
            ? new Date(live.first_seen_at).getTime() < new Date(hist.first_seen_at).getTime()
              ? live.first_seen_at
              : hist.first_seen_at
            : live.first_seen_at || hist.first_seen_at,
        last_seen_at:
          live.last_seen_at && hist.last_seen_at
            ? new Date(live.last_seen_at).getTime() > new Date(hist.last_seen_at).getTime()
              ? live.last_seen_at
              : hist.last_seen_at
            : live.last_seen_at || hist.last_seen_at,
        module_seconds: trimTopModules(mergedMods, MAX_MODULE_KEYS),
        recent_sessions: combinedSessions,
        total_entries_recorded: hist.total_entries_recorded,
        today_entries_recorded: hist.today_entries_recorded,
        module_entry_counts: hist.module_entry_counts,
        data_source: 'combined'
      };
    } else {
      mergedResults.push(hist);
    }
  });

  // Sort most recently active first
  mergedResults.sort((a, b) => {
    const ta = a.last_seen_at ? new Date(a.last_seen_at).getTime() : 0;
    const tb = b.last_seen_at ? new Date(b.last_seen_at).getTime() : 0;
    return tb - ta;
  });

  return mergedResults;
}

/**
 * Helper to determine the best available last-seen timestamp for a store
 * (combines new usage_activity_summary + existing last_data_sync_at + usage_telemetry + last_activity fallback)
 */
export function resolveBestStoreLastSeenMs(shop: TenantShopInfo): number {
  const candidates: number[] = [];
  if (shop.usage_activity_summary?.last_seen_at) {
    const ms = new Date(shop.usage_activity_summary.last_seen_at).getTime();
    if (Number.isFinite(ms) && ms > 0) candidates.push(ms);
  }
  if (typeof shop.last_data_sync_at === 'number' && shop.last_data_sync_at > 0) {
    candidates.push(shop.last_data_sync_at);
  }
  if (shop.daily_bypass_state?.lastBypassedAt) {
    const ms = new Date(shop.daily_bypass_state.lastBypassedAt).getTime();
    if (Number.isFinite(ms) && ms > 0) candidates.push(ms);
  }
  // Note: NEVER use shop.usage_telemetry.lastUpdatedAt here because
  // mergeShopUsageTelemetry() overwrites it to new Date().toISOString() on every fetchAllShops() read!
  if (shop.last_activity) {
    const ms = new Date(shop.last_activity).getTime();
    if (Number.isFinite(ms) && ms > 0) candidates.push(ms);
  }
  if (candidates.length === 0) return 0;
  return Math.max(...candidates);
}
