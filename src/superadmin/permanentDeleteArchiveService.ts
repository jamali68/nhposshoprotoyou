/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { limit, orderBy } from 'firebase/firestore';
import { auth, collection, db, deleteDoc, doc, getDocs, query, setDoc } from '../firebase';
import {
  BuildPermanentDeleteEntryInput,
  PermanentDeleteArchiveEntry,
  buildPermanentDeleteArchiveEntry,
  normalizeArchiveEntryRecord,
  partitionActiveAndExpiredEntries
} from '../core/permanentDeleteArchiveCore';

export const SUPER_ADMIN_DELETED_ENTRIES_COLLECTION = 'super_admin_deleted_entries';
export const SA_DELETED_ENTRIES_UPDATED_EVENT = 'nh_sa_deleted_entries_updated';

const LOCAL_ARCHIVE_CACHE_KEY = 'nh_pos_sa_perm_delete_archive_v1';
const LOCAL_PENDING_QUEUE_KEY = 'nh_pos_sa_perm_delete_pending_v1';
const LOCAL_ARCHIVE_COUNT_KEY = 'nh_pos_sa_perm_delete_count_v1';
const MAX_LOCAL_CACHE_ENTRIES = 500;
const MAX_CLOUD_FETCH_LIMIT = 500;
const MAX_EXPIRED_CLEANUP_PER_LOAD = 25;

let isFlushingQueue = false;
let onlineListenerAttached = false;

function readJsonArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {}
}

function emitArchiveUpdated(count?: number): void {
  if (typeof count === 'number' && Number.isFinite(count)) {
    try {
      localStorage.setItem(LOCAL_ARCHIVE_COUNT_KEY, String(Math.max(0, Math.round(count))));
    } catch {}
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SA_DELETED_ENTRIES_UPDATED_EVENT, {
        detail: { count: typeof count === 'number' ? count : getCachedDeletedEntriesCount() }
      })
    );
  }
}

function mergeDedupeAndPrune(
  primary: PermanentDeleteArchiveEntry[],
  secondary: PermanentDeleteArchiveEntry[] = []
): { active: PermanentDeleteArchiveEntry[]; expired: PermanentDeleteArchiveEntry[] } {
  const byId = new Map<string, PermanentDeleteArchiveEntry>();
  for (const item of [...secondary, ...primary]) {
    if (item && item.id) {
      byId.set(item.id, item);
    }
  }
  return partitionActiveAndExpiredEntries(Array.from(byId.values()));
}

export function getCachedSuperAdminDeletedEntries(): PermanentDeleteArchiveEntry[] {
  const cachedRaw = readJsonArray<Record<string, unknown>>(LOCAL_ARCHIVE_CACHE_KEY);
  const pendingRaw = readJsonArray<Record<string, unknown>>(LOCAL_PENDING_QUEUE_KEY);
  const parsedCached = cachedRaw
    .map(r => normalizeArchiveEntryRecord(r))
    .filter((x): x is PermanentDeleteArchiveEntry => x !== null);
  const parsedPending = pendingRaw
    .map(r => normalizeArchiveEntryRecord(r))
    .filter((x): x is PermanentDeleteArchiveEntry => x !== null);
  const { active } = mergeDedupeAndPrune(parsedCached, parsedPending);
  return active.slice(0, MAX_LOCAL_CACHE_ENTRIES);
}

export function getCachedDeletedEntriesCount(): number {
  try {
    const stored = localStorage.getItem(LOCAL_ARCHIVE_COUNT_KEY);
    if (stored !== null) {
      const parsed = Number(stored);
      if (Number.isFinite(parsed) && parsed >= 0) {
        const localCount = getCachedSuperAdminDeletedEntries().length;
        return Math.max(parsed, localCount);
      }
    }
  } catch {}
  return getCachedSuperAdminDeletedEntries().length;
}

export function getPendingArchiveQueueCount(): number {
  return readJsonArray<Record<string, unknown>>(LOCAL_PENDING_QUEUE_KEY).length;
}

function ensureOnlineFlushListener(): void {
  if (onlineListenerAttached || typeof window === 'undefined') return;
  onlineListenerAttached = true;
  window.addEventListener('online', () => {
    void flushPendingPermanentDeleteArchives();
  });
}

async function writeArchiveEntryToCloud(entry: PermanentDeleteArchiveEntry): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    await setDoc(
      doc(db, SUPER_ADMIN_DELETED_ENTRIES_COLLECTION, entry.id),
      { ...entry },
      { merge: false }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Flush any locally queued permanent deletes that occurred while offline.
 */
export async function flushPendingPermanentDeleteArchives(): Promise<number> {
  ensureOnlineFlushListener();
  if (isFlushingQueue) return 0;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;

  const pendingRaw = readJsonArray<Record<string, unknown>>(LOCAL_PENDING_QUEUE_KEY);
  if (pendingRaw.length === 0) return 0;

  isFlushingQueue = true;
  let flushedCount = 0;
  try {
    const parsedPending = pendingRaw
      .map(r => normalizeArchiveEntryRecord(r))
      .filter((x): x is PermanentDeleteArchiveEntry => x !== null);
    const { active } = partitionActiveAndExpiredEntries(parsedPending);

    const remaining: PermanentDeleteArchiveEntry[] = [];
    for (const item of active) {
      const ok = await writeArchiveEntryToCloud(item);
      if (ok) {
        flushedCount += 1;
      } else {
        remaining.push(item);
      }
    }
    writeJsonArray(LOCAL_PENDING_QUEUE_KEY, remaining);
    if (flushedCount > 0) {
      emitArchiveUpdated();
    }
  } finally {
    isFlushingQueue = false;
  }
  return flushedCount;
}

/**
 * Capture a permanently deleted entry into Super Admin's 90-day archive.
 * Runs offline-first: immediately persisted locally & pushed to Firestore
 * (or auto-flushed when back online).
 */
export function archivePermanentDeleteEntry(
  input: BuildPermanentDeleteEntryInput
): PermanentDeleteArchiveEntry | null {
  if (!input.shopId || input.shopId === 'demo_shop_shared') {
    return null;
  }

  ensureOnlineFlushListener();
  const entry = buildPermanentDeleteArchiveEntry(input);

  // 1. Add to local archive cache & pending queue immediately (offline-safe)
  const currentCached = getCachedSuperAdminDeletedEntries();
  const { active: updatedCache } = mergeDedupeAndPrune([entry], currentCached);
  const trimmedCache = updatedCache.slice(0, MAX_LOCAL_CACHE_ENTRIES);
  writeJsonArray(LOCAL_ARCHIVE_CACHE_KEY, trimmedCache);

  const currentPending = readJsonArray<Record<string, unknown>>(LOCAL_PENDING_QUEUE_KEY)
    .map(r => normalizeArchiveEntryRecord(r))
    .filter((x): x is PermanentDeleteArchiveEntry => x !== null);
  const { active: updatedPending } = mergeDedupeAndPrune([entry], currentPending);
  writeJsonArray(LOCAL_PENDING_QUEUE_KEY, updatedPending.slice(0, 200));

  emitArchiveUpdated(trimmedCache.length);

  // 2. Push to Firestore immediately (non-blocking)
  void writeArchiveEntryToCloud(entry).then(ok => {
    if (!ok) return;
    const stillPending = readJsonArray<Record<string, unknown>>(LOCAL_PENDING_QUEUE_KEY)
      .map(r => normalizeArchiveEntryRecord(r))
      .filter((x): x is PermanentDeleteArchiveEntry => x !== null && x.id !== entry.id);
    writeJsonArray(LOCAL_PENDING_QUEUE_KEY, stillPending);
  });

  return entry;
}

export interface FetchDeletedEntriesResult {
  entries: PermanentDeleteArchiveEntry[];
  source: 'cloud' | 'cache';
  expiredCleanedCount: number;
  pendingLocalCount: number;
  error?: string;
  needsMasterGoogleAuth?: boolean;
}

/**
 * Super Admin ONLY: Fetch 90-day permanently deleted entries from Firestore
 * (bounded to 500 docs), merge any pending local entries, and auto-prune entries > 90 days.
 */
export async function fetchSuperAdminDeletedEntries(): Promise<FetchDeletedEntriesResult> {
  ensureOnlineFlushListener();

  // Attempt to flush any locally queued permanent deletes first
  await flushPendingPermanentDeleteArchives();

  const localPending = readJsonArray<Record<string, unknown>>(LOCAL_PENDING_QUEUE_KEY)
    .map(r => normalizeArchiveEntryRecord(r))
    .filter((x): x is PermanentDeleteArchiveEntry => x !== null);
  const localCache = getCachedSuperAdminDeletedEntries();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitArchiveUpdated(localCache.length);
    return {
      entries: localCache,
      source: 'cache',
      expiredCleanedCount: 0,
      pendingLocalCount: localPending.length,
      error: 'Offline mode — showing locally cached entries.'
    };
  }

  try {
    let snap;
    try {
      const qOrdered = query(
        collection(db, SUPER_ADMIN_DELETED_ENTRIES_COLLECTION),
        orderBy('permanently_deleted_at_ms', 'desc'),
        limit(MAX_CLOUD_FETCH_LIMIT)
      );
      snap = await getDocs(qOrdered);
    } catch {
      const qFallback = query(
        collection(db, SUPER_ADMIN_DELETED_ENTRIES_COLLECTION),
        limit(MAX_CLOUD_FETCH_LIMIT)
      );
      snap = await getDocs(qFallback);
    }

    const cloudEntries: PermanentDeleteArchiveEntry[] = [];
    snap.forEach(docSnap => {
      const normalized = normalizeArchiveEntryRecord(
        docSnap.data() as Record<string, unknown>,
        docSnap.id
      );
      if (normalized) {
        cloudEntries.push(normalized);
      }
    });

    const { active, expired } = mergeDedupeAndPrune(cloudEntries, localPending);
    const trimmedActive = active.slice(0, MAX_LOCAL_CACHE_ENTRIES);
    writeJsonArray(LOCAL_ARCHIVE_CACHE_KEY, trimmedActive);
    emitArchiveUpdated(trimmedActive.length);

    // Auto-clean expired (> 90 days) documents from Firestore (quota-safe batch cap)
    let expiredCleanedCount = 0;
    if (expired.length > 0 && auth.currentUser?.email) {
      const toClean = expired.slice(0, MAX_EXPIRED_CLEANUP_PER_LOAD);
      for (const expItem of toClean) {
        try {
          await deleteDoc(doc(db, SUPER_ADMIN_DELETED_ENTRIES_COLLECTION, expItem.id));
          expiredCleanedCount += 1;
        } catch {
          break;
        }
      }
    }

    return {
      entries: trimmedActive,
      source: 'cloud',
      expiredCleanedCount,
      pendingLocalCount: localPending.length
    };
  } catch (err: any) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '');
    const isPermDenied =
      code.includes('permission-denied') || msg.toLowerCase().includes('permission');

    emitArchiveUpdated(localCache.length);
    return {
      entries: localCache,
      source: 'cache',
      expiredCleanedCount: 0,
      pendingLocalCount: localPending.length,
      needsMasterGoogleAuth: isPermDenied,
      error: isPermDenied
        ? 'Cloud archive read requires Master Google Auth verification.'
        : 'Could not reach Cloud archive — showing cached records.'
    };
  }
}

/**
 * Super Admin ONLY: Manually remove a single archived record before 90 days.
 */
export async function purgeSuperAdminDeletedEntry(entryId: string): Promise<boolean> {
  if (!entryId) return false;
  const cached = getCachedSuperAdminDeletedEntries().filter(e => e.id !== entryId);
  writeJsonArray(LOCAL_ARCHIVE_CACHE_KEY, cached);

  const pending = readJsonArray<Record<string, unknown>>(LOCAL_PENDING_QUEUE_KEY)
    .map(r => normalizeArchiveEntryRecord(r))
    .filter((x): x is PermanentDeleteArchiveEntry => x !== null && x.id !== entryId);
  writeJsonArray(LOCAL_PENDING_QUEUE_KEY, pending);

  emitArchiveUpdated(cached.length);

  try {
    await deleteDoc(doc(db, SUPER_ADMIN_DELETED_ENTRIES_COLLECTION, entryId));
    return true;
  } catch {
    return false;
  }
}
