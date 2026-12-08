/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Pure, provider-independent business logic for Super Admin's
 * 90-Day Permanent Delete Archive ("Delete Entries").
 *
 * Designed so Netlify / Firebase / localStorage providers share
 * identical validation, sanitization, 90-day retention math, filtering,
 * summary aggregation, and CSV export rules.
 */

export const PERMANENT_DELETE_RETENTION_DAYS = 90;
export const PERMANENT_DELETE_RETENTION_MS =
  PERMANENT_DELETE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type PermanentDeleteSource =
  | 'shop_cash'
  | 'back_cash'
  | 'wholesaler_khata'
  | 'customer_khata'
  | 'bottle_item'
  | 'staff_account'
  | 'reminder'
  | 'other';

export interface PermanentDeleteArchiveEntry {
  id: string;
  shop_id: string;
  shop_name: string;
  owner_name: string;
  owner_email: string;
  original_id: string;
  deleted_log_id: string;
  source: PermanentDeleteSource;
  type: string;
  amount: number;
  note: string;
  transaction_date: string;
  party_type: 'customer' | 'wholesaler' | 'none';
  bill_id: string;
  originally_deleted_by: string;
  originally_deleted_at: string;
  permanently_deleted_by: string;
  permanently_deleted_by_role: string;
  permanently_deleted_at: string;
  permanently_deleted_at_ms: number;
  expires_at: string;
  expires_at_ms: number;
  retention_days: number;
  extra_summary: string;
}

export interface BuildPermanentDeleteEntryInput {
  shopId: string;
  shopName?: string;
  ownerName?: string;
  ownerEmail?: string;
  originalId: string;
  deletedLogId?: string;
  source: PermanentDeleteSource | string;
  type: string;
  amount?: number;
  note?: string;
  transactionDate?: string;
  partyType?: 'customer' | 'wholesaler' | 'none';
  billId?: string;
  originallyDeletedBy?: string;
  originallyDeletedAt?: string;
  permanentlyDeletedBy?: string;
  permanentlyDeletedByRole?: string;
  extraFields?: Record<string, unknown> | null;
  nowMs?: number;
}

export interface PermanentDeleteFilterOptions {
  search?: string;
  shopId?: string; // 'ALL' or specific shop_id
  source?: string; // 'ALL' or PermanentDeleteSource
  windowDays?: 'all' | 'today' | '7d' | '30d';
  nowMs?: number;
}

export interface PermanentDeleteArchiveSummary {
  totalCount: number;
  uniqueShopsCount: number;
  totalAmount: number;
  expiringSoonCount: number; // <= 7 days remaining
  bySource: Record<string, number>;
}

const VALID_SOURCES: ReadonlySet<PermanentDeleteSource> = new Set<PermanentDeleteSource>([
  'shop_cash',
  'back_cash',
  'wholesaler_khata',
  'customer_khata',
  'bottle_item',
  'staff_account',
  'reminder',
  'other'
]);

const SENSITIVE_KEYS_PATTERN = /password|secret|token|cipher|salt|hash|apikey|api_key/i;

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const raw = typeof value === 'string' ? value : value == null ? '' : String(value);
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function sanitizeSafeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._@-]/g, '_').slice(0, 120);
  return cleaned || `pdel_${Date.now()}`;
}

export function normalizeArchiveSource(raw: unknown): PermanentDeleteSource {
  const val = String(raw || '').trim().toLowerCase() as PermanentDeleteSource;
  if (VALID_SOURCES.has(val)) return val;
  return 'other';
}

function sanitizeExtraObject(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return undefined;
  if (depth > 3) return '[nested]';
  if (typeof value === 'string') return value.slice(0, 400);
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map(item => sanitizeExtraObject(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>).slice(0, 30);
    for (const key of keys) {
      if (SENSITIVE_KEYS_PATTERN.test(key)) continue;
      const cleaned = sanitizeExtraObject((value as Record<string, unknown>)[key], depth + 1);
      if (cleaned !== undefined) {
        out[key] = cleaned;
      }
    }
    return out;
  }
  return undefined;
}

export function serializeSanitizedExtraSummary(
  extraFields?: Record<string, unknown> | null
): string {
  if (!extraFields || typeof extraFields !== 'object') return '';
  try {
    const clean = sanitizeExtraObject(extraFields);
    if (!clean || (typeof clean === 'object' && Object.keys(clean as Record<string, unknown>).length === 0)) {
      return '';
    }
    const json = JSON.stringify(clean);
    return json.length > 3800 ? `${json.slice(0, 3797)}...` : json;
  } catch {
    return '';
  }
}

export function buildPermanentDeleteArchiveEntry(
  input: BuildPermanentDeleteEntryInput
): PermanentDeleteArchiveEntry {
  const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + PERMANENT_DELETE_RETENTION_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const safeShopId = sanitizeSafeId(clampString(input.shopId, 120, 'unknown_shop'));
  const entryId = sanitizeSafeId(`pdel_${nowMs}_${randomSuffix}`);

  const rawAmount = Number(input.amount ?? 0);
  const safeAmount = Number.isFinite(rawAmount) ? rawAmount : 0;

  const partyType: 'customer' | 'wholesaler' | 'none' =
    input.partyType === 'customer' || input.partyType === 'wholesaler' ? input.partyType : 'none';

  return {
    id: entryId,
    shop_id: safeShopId,
    shop_name: clampString(input.shopName, 200, 'Unknown Shop'),
    owner_name: clampString(input.ownerName, 160, ''),
    owner_email: clampString(input.ownerEmail, 160, ''),
    original_id: clampString(input.originalId, 128, entryId),
    deleted_log_id: clampString(input.deletedLogId, 128, ''),
    source: normalizeArchiveSource(input.source),
    type: clampString(input.type, 80, 'entry'),
    amount: safeAmount,
    note: clampString(input.note, 2000, 'No Description'),
    transaction_date: clampString(input.transactionDate, 32, nowIso.slice(0, 10)),
    party_type: partyType,
    bill_id: clampString(input.billId, 128, ''),
    originally_deleted_by: clampString(input.originallyDeletedBy, 160, ''),
    originally_deleted_at: clampString(input.originallyDeletedAt, 64, ''),
    permanently_deleted_by: clampString(input.permanentlyDeletedBy, 160, 'unknown'),
    permanently_deleted_by_role: clampString(input.permanentlyDeletedByRole, 40, 'user'),
    permanently_deleted_at: nowIso,
    permanently_deleted_at_ms: nowMs,
    expires_at: expiresAtIso,
    expires_at_ms: expiresAtMs,
    retention_days: PERMANENT_DELETE_RETENTION_DAYS,
    extra_summary: serializeSanitizedExtraSummary(input.extraFields)
  };
}

export function normalizeArchiveEntryRecord(
  raw: Record<string, unknown>,
  fallbackId?: string
): PermanentDeleteArchiveEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeSafeId(clampString(raw.id || fallbackId, 128, ''));
  const shopId = clampString(raw.shop_id, 128, '');
  if (!id || !shopId) return null;

  const parsedDeletedMs =
    typeof raw.permanently_deleted_at_ms === 'number' && Number.isFinite(raw.permanently_deleted_at_ms)
      ? raw.permanently_deleted_at_ms
      : typeof raw.permanently_deleted_at === 'string' && !Number.isNaN(Date.parse(raw.permanently_deleted_at))
      ? Date.parse(raw.permanently_deleted_at)
      : Date.now();

  const parsedExpiresMs =
    typeof raw.expires_at_ms === 'number' && Number.isFinite(raw.expires_at_ms)
      ? raw.expires_at_ms
      : parsedDeletedMs + PERMANENT_DELETE_RETENTION_MS;

  const amountNum = Number(raw.amount ?? 0);

  return {
    id,
    shop_id: shopId,
    shop_name: clampString(raw.shop_name, 200, 'Unknown Shop'),
    owner_name: clampString(raw.owner_name, 160, ''),
    owner_email: clampString(raw.owner_email, 160, ''),
    original_id: clampString(raw.original_id, 128, id),
    deleted_log_id: clampString(raw.deleted_log_id, 128, ''),
    source: normalizeArchiveSource(raw.source),
    type: clampString(raw.type, 80, 'entry'),
    amount: Number.isFinite(amountNum) ? amountNum : 0,
    note: clampString(raw.note, 2000, 'No Description'),
    transaction_date: clampString(raw.transaction_date, 32, ''),
    party_type:
      raw.party_type === 'customer' || raw.party_type === 'wholesaler' ? raw.party_type : 'none',
    bill_id: clampString(raw.bill_id, 128, ''),
    originally_deleted_by: clampString(raw.originally_deleted_by, 160, ''),
    originally_deleted_at: clampString(raw.originally_deleted_at, 64, ''),
    permanently_deleted_by: clampString(raw.permanently_deleted_by, 160, 'unknown'),
    permanently_deleted_by_role: clampString(raw.permanently_deleted_by_role, 40, 'user'),
    permanently_deleted_at: clampString(
      raw.permanently_deleted_at,
      64,
      new Date(parsedDeletedMs).toISOString()
    ),
    permanently_deleted_at_ms: parsedDeletedMs,
    expires_at: clampString(raw.expires_at, 64, new Date(parsedExpiresMs).toISOString()),
    expires_at_ms: parsedExpiresMs,
    retention_days:
      typeof raw.retention_days === 'number' && raw.retention_days > 0
        ? Math.min(365, Math.round(raw.retention_days))
        : PERMANENT_DELETE_RETENTION_DAYS,
    extra_summary: clampString(raw.extra_summary, 3800, '')
  };
}

export function isArchiveEntryExpired(
  entry: Pick<PermanentDeleteArchiveEntry, 'expires_at_ms' | 'permanently_deleted_at_ms'>,
  nowMs: number = Date.now()
): boolean {
  const expiry =
    typeof entry.expires_at_ms === 'number' && Number.isFinite(entry.expires_at_ms)
      ? entry.expires_at_ms
      : entry.permanently_deleted_at_ms + PERMANENT_DELETE_RETENTION_MS;
  return expiry <= nowMs;
}

export function getRemainingRetentionDays(
  entry: Pick<PermanentDeleteArchiveEntry, 'expires_at_ms' | 'permanently_deleted_at_ms'>,
  nowMs: number = Date.now()
): number {
  const expiry =
    typeof entry.expires_at_ms === 'number' && Number.isFinite(entry.expires_at_ms)
      ? entry.expires_at_ms
      : entry.permanently_deleted_at_ms + PERMANENT_DELETE_RETENTION_MS;
  const remainingMs = expiry - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.min(PERMANENT_DELETE_RETENTION_DAYS, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export function partitionActiveAndExpiredEntries(
  entries: PermanentDeleteArchiveEntry[],
  nowMs: number = Date.now()
): { active: PermanentDeleteArchiveEntry[]; expired: PermanentDeleteArchiveEntry[] } {
  const active: PermanentDeleteArchiveEntry[] = [];
  const expired: PermanentDeleteArchiveEntry[] = [];
  for (const entry of entries) {
    if (isArchiveEntryExpired(entry, nowMs)) {
      expired.push(entry);
    } else {
      active.push(entry);
    }
  }
  active.sort((a, b) => b.permanently_deleted_at_ms - a.permanently_deleted_at_ms);
  return { active, expired };
}

export function filterAndSortArchiveEntries(
  entries: PermanentDeleteArchiveEntry[],
  filters: PermanentDeleteFilterOptions
): PermanentDeleteArchiveEntry[] {
  const nowMs = filters.nowMs ?? Date.now();
  const q = (filters.search || '').trim().toLowerCase();
  const shopFilter = filters.shopId && filters.shopId !== 'ALL' ? filters.shopId : '';
  const sourceFilter = filters.source && filters.source !== 'ALL' ? filters.source : '';
  const windowDays = filters.windowDays || 'all';

  let cutoffMs = 0;
  if (windowDays === 'today') {
    const d = new Date(nowMs);
    d.setHours(0, 0, 0, 0);
    cutoffMs = d.getTime();
  } else if (windowDays === '7d') {
    cutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  } else if (windowDays === '30d') {
    cutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  }

  return entries
    .filter(item => {
      if (isArchiveEntryExpired(item, nowMs)) return false;
      if (shopFilter && item.shop_id !== shopFilter) return false;
      if (sourceFilter && item.source !== sourceFilter) return false;
      if (cutoffMs > 0 && item.permanently_deleted_at_ms < cutoffMs) return false;
      if (q) {
        const haystack = [
          item.shop_name,
          item.owner_name,
          item.owner_email,
          item.shop_id,
          item.note,
          item.type,
          item.source,
          item.transaction_date,
          item.originally_deleted_by,
          item.permanently_deleted_by,
          item.original_id,
          item.bill_id,
          String(item.amount)
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.permanently_deleted_at_ms - a.permanently_deleted_at_ms);
}

export function computeArchiveSummary(
  entries: PermanentDeleteArchiveEntry[],
  nowMs: number = Date.now()
): PermanentDeleteArchiveSummary {
  const shopIds = new Set<string>();
  const bySource: Record<string, number> = {};
  let activeCount = 0;
  let totalAmount = 0;
  let expiringSoonCount = 0;

  for (const item of entries) {
    if (isArchiveEntryExpired(item, nowMs)) continue;
    activeCount += 1;
    shopIds.add(item.shop_id);
    totalAmount += Number.isFinite(item.amount) ? item.amount : 0;
    bySource[item.source] = (bySource[item.source] || 0) + 1;
    if (getRemainingRetentionDays(item, nowMs) <= 7) {
      expiringSoonCount += 1;
    }
  }

  return {
    totalCount: activeCount,
    uniqueShopsCount: shopIds.size,
    totalAmount,
    expiringSoonCount,
    bySource
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportArchiveEntriesToCsv(entries: PermanentDeleteArchiveEntry[]): string {
  const headers = [
    'Archive ID',
    'Shop Name',
    'Owner Name',
    'Owner Email',
    'Shop ID',
    'Source',
    'Entry Type',
    'Amount (Rs.)',
    'Description / Note',
    'Original Date',
    'Originally Deleted By',
    'Permanently Deleted By',
    'Role',
    'Permanently Deleted At',
    'Expires At (90 Days)',
    'Days Left',
    'Original ID'
  ];

  const nowMs = Date.now();
  const rows = entries.map(item => [
    item.id,
    item.shop_name,
    item.owner_name,
    item.owner_email,
    item.shop_id,
    item.source,
    item.type,
    item.amount,
    item.note,
    item.transaction_date,
    item.originally_deleted_by,
    item.permanently_deleted_by,
    item.permanently_deleted_by_role,
    item.permanently_deleted_at,
    item.expires_at,
    getRemainingRetentionDays(item, nowMs),
    item.original_id
  ]);

  return [headers, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\n');
}
