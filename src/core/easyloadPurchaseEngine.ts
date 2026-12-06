/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DailyTransaction, EasyloadRecord } from '../types/pos';

export type EasyloadNetwork = 'jazz' | 'telenor' | 'zong' | 'ufone';

export const EASYLOAD_NETWORKS: readonly EasyloadNetwork[] = [
  'jazz',
  'telenor',
  'zong',
  'ufone'
] as const;

export const EASYLOAD_COMMISSION_PERCENT = 2.4;
export const DEFAULT_SHOP_CASH_COMMISSION_PERCENT = 8;

export type CommissionRateKey = EasyloadNetwork | 'shopCash';

export interface EasyloadCommissionRates {
  shopCash: number;
  jazz: number;
  telenor: number;
  zong: number;
  ufone: number;
}

export type EasyloadCommissionApplyMode = 'single_date' | 'from_date_onward' | 'all_dates';

export interface EasyloadCommissionConfig {
  /** Default rates used before any effectiveFrom date, or set globally across all dates */
  defaultRates: EasyloadCommissionRates;
  /** Timeline of rate changes effective FROM date (YYYY-MM-DD) onward until a later effectiveFrom date */
  effectiveFrom: Record<string, EasyloadCommissionRates>;
  /** Single-date overrides affecting ONLY that exact YYYY-MM-DD */
  singleDateOverrides: Record<string, EasyloadCommissionRates>;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_EASYLOAD_RATES: EasyloadCommissionRates = {
  shopCash: DEFAULT_SHOP_CASH_COMMISSION_PERCENT,
  jazz: EASYLOAD_COMMISSION_PERCENT,
  telenor: EASYLOAD_COMMISSION_PERCENT,
  zong: EASYLOAD_COMMISSION_PERCENT,
  ufone: EASYLOAD_COMMISSION_PERCENT
};

export interface EasyloadPurchaseMeta {
  network: EasyloadNetwork;
  paidAmount: number;
  commissionPercent: number;
  commissionEarned: number;
  simBalanceAdded: number;
  note?: string;
}

export interface EasyloadPurchaseReportEntry {
  id: string;
  date: string;
  network: EasyloadNetwork;
  paidAmount: number;
  simBalanceReceived: number;
  commissionPercent: number;
  commissionEarned: number;
  note: string;
  createdBy: string;
  createdAt?: string;
  source: 'shop_cash' | 'ledger_only';
}

export interface EasyloadPurchaseDateSummary {
  date: string;
  jazz: number;
  telenor: number;
  zong: number;
  ufone: number;
  totalPaid: number;
  totalReceived: number;
  totalCommission: number;
  count: number;
}

export interface EasyloadNetworkTotal {
  paid: number;
  received: number;
  commission: number;
  count: number;
}

export interface EasyloadPurchaseReportResult {
  entries: EasyloadPurchaseReportEntry[];
  dateSummaries: EasyloadPurchaseDateSummary[];
  networkTotals: Record<EasyloadNetwork, EasyloadNetworkTotal>;
  grandTotals: {
    totalPaid: number;
    totalReceived: number;
    totalCommission: number;
    totalEntries: number;
    activeDays: number;
    effectiveCommissionPercent: number;
    rateSummaryLabel: string;
    hasMixedRates: boolean;
  };
}

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function sanitizeRatePercent(value: unknown, fallback = EASYLOAD_COMMISSION_PERCENT): number {
  const num = typeof value === 'string' ? Number.parseFloat(value) : Number(value);
  if (!Number.isFinite(num) || num < 0) return round2(fallback);
  return round2(Math.min(100, num));
}

export function sanitizeCommissionRates(
  raw: Partial<Record<CommissionRateKey, unknown>> | null | undefined,
  fallback: EasyloadCommissionRates = DEFAULT_EASYLOAD_RATES
): EasyloadCommissionRates {
  return {
    shopCash: sanitizeRatePercent(
      raw?.shopCash,
      Number.isFinite(fallback.shopCash) ? fallback.shopCash : DEFAULT_SHOP_CASH_COMMISSION_PERCENT
    ),
    jazz: sanitizeRatePercent(raw?.jazz, fallback.jazz),
    telenor: sanitizeRatePercent(raw?.telenor, fallback.telenor),
    zong: sanitizeRatePercent(raw?.zong, fallback.zong),
    ufone: sanitizeRatePercent(raw?.ufone, fallback.ufone)
  };
}

export function createDefaultEasyloadCommissionConfig(): EasyloadCommissionConfig {
  return {
    defaultRates: { ...DEFAULT_EASYLOAD_RATES },
    effectiveFrom: {},
    singleDateOverrides: {}
  };
}

export function normalizeEasyloadCommissionConfig(raw: unknown): EasyloadCommissionConfig {
  const base = createDefaultEasyloadCommissionConfig();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, any>;

  base.defaultRates = sanitizeCommissionRates(obj.defaultRates, DEFAULT_EASYLOAD_RATES);

  if (obj.effectiveFrom && typeof obj.effectiveFrom === 'object') {
    for (const [dateKey, rates] of Object.entries(obj.effectiveFrom)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && rates && typeof rates === 'object') {
        base.effectiveFrom[dateKey] = sanitizeCommissionRates(rates as any, base.defaultRates);
      }
    }
  }

  if (obj.singleDateOverrides && typeof obj.singleDateOverrides === 'object') {
    for (const [dateKey, rates] of Object.entries(obj.singleDateOverrides)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && rates && typeof rates === 'object') {
        base.singleDateOverrides[dateKey] = sanitizeCommissionRates(rates as any, base.defaultRates);
      }
    }
  }

  if (typeof obj.updatedAt === 'string') base.updatedAt = obj.updatedAt;
  if (typeof obj.updatedBy === 'string') base.updatedBy = obj.updatedBy;
  return base;
}

/**
 * Resolves the active 4-network EasyLoad commission % for any given date (YYYY-MM-DD):
 * 1. Exact single-date override for `dateStr`, if present.
 * 2. Latest `effectiveFrom` entry where `effectiveDate <= dateStr` (carries forward until changed).
 * 3. `defaultRates` (2.4% by default, or updated globally via "All Dates").
 */
export function resolveCommissionRatesForDate(
  config: EasyloadCommissionConfig | null | undefined,
  dateStr: string
): EasyloadCommissionRates {
  if (!config) return { ...DEFAULT_EASYLOAD_RATES };
  const safeDefaults = sanitizeCommissionRates(config.defaultRates, DEFAULT_EASYLOAD_RATES);

  if (dateStr && config.singleDateOverrides && config.singleDateOverrides[dateStr]) {
    return sanitizeCommissionRates(config.singleDateOverrides[dateStr], safeDefaults);
  }

  if (dateStr && config.effectiveFrom) {
    const matchingDates = Object.keys(config.effectiveFrom)
      .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= dateStr)
      .sort((a, b) => b.localeCompare(a));
    if (matchingDates.length > 0) {
      return sanitizeCommissionRates(config.effectiveFrom[matchingDates[0]], safeDefaults);
    }
  }

  return safeDefaults;
}

export function resolveCommissionRateForDate(
  config: EasyloadCommissionConfig | null | undefined,
  dateStr: string,
  network: EasyloadNetwork
): number {
  const rates = resolveCommissionRatesForDate(config, dateStr);
  return sanitizeRatePercent(rates[network], EASYLOAD_COMMISSION_PERCENT);
}

export function resolveShopCashCommissionForDate(
  config: EasyloadCommissionConfig | null | undefined,
  dateStr: string
): number {
  const rates = resolveCommissionRatesForDate(config, dateStr);
  return sanitizeRatePercent(rates.shopCash, DEFAULT_SHOP_CASH_COMMISSION_PERCENT);
}

/**
 * Applies a commission rate update cleanly according to scope:
 * - 'single_date': Changes ONLY `dateStr` (does not affect past or future dates).
 * - 'from_date_onward': Changes from `dateStr` onward until changed later (past dates `< dateStr` stay unchanged).
 * - 'all_dates': Sets global baseline for ALL dates (past, present, and future).
 */
export function applyCommissionConfigChange(
  prevConfig: EasyloadCommissionConfig | null | undefined,
  params: {
    dateStr: string;
    rates: Partial<Record<CommissionRateKey, unknown>>;
    mode: EasyloadCommissionApplyMode;
    updatedBy?: string;
    nowIso?: string;
  }
): EasyloadCommissionConfig {
  const current = normalizeEasyloadCommissionConfig(prevConfig);
  const { dateStr, mode, updatedBy, nowIso } = params;
  const fallbackForDate = resolveCommissionRatesForDate(current, dateStr);
  const nextRates = sanitizeCommissionRates(params.rates, fallbackForDate);

  const nextConfig: EasyloadCommissionConfig = {
    defaultRates: { ...current.defaultRates },
    effectiveFrom: { ...current.effectiveFrom },
    singleDateOverrides: { ...current.singleDateOverrides },
    updatedAt: nowIso || new Date().toISOString(),
    updatedBy: updatedBy || current.updatedBy || 'Admin'
  };

  if (mode === 'all_dates') {
    nextConfig.defaultRates = nextRates;
    nextConfig.effectiveFrom = {};
    nextConfig.singleDateOverrides = {};
  } else if (mode === 'single_date') {
    nextConfig.singleDateOverrides[dateStr] = nextRates;
  } else {
    nextConfig.effectiveFrom[dateStr] = nextRates;
    delete nextConfig.singleDateOverrides[dateStr];
  }

  return nextConfig;
}

export function isValidEasyloadNetwork(value: unknown): value is EasyloadNetwork {
  if (typeof value !== 'string') return false;
  const lower = value.toLowerCase();
  return lower === 'jazz' || lower === 'telenor' || lower === 'zong' || lower === 'ufone';
}

export function calculateEasyloadPurchaseBreakdown(
  paidAmount: number,
  commissionPercent = EASYLOAD_COMMISSION_PERCENT
): {
  paidAmount: number;
  commissionPercent: number;
  commissionEarned: number;
  simBalanceAdded: number;
} {
  const safePaid = Math.max(0, round2(Number(paidAmount) || 0));
  const safePercent = sanitizeRatePercent(commissionPercent, EASYLOAD_COMMISSION_PERCENT);
  const commissionEarned = round2(safePaid * (safePercent / 100));
  const simBalanceAdded = round2(safePaid + commissionEarned);
  return {
    paidAmount: safePaid,
    commissionPercent: safePercent,
    commissionEarned,
    simBalanceAdded
  };
}

export function formatEasyloadPurchaseDescription(
  network: EasyloadNetwork,
  paidAmount: number,
  simBalanceAdded: number,
  note?: string
): string {
  const cleanNote = (note || '').trim();
  return `Easyload Purchase (${network.toUpperCase()}) - Paid: Rs. ${paidAmount.toLocaleString()} | Received: Rs. ${simBalanceAdded.toLocaleString()}${
    cleanNote ? ` (${cleanNote})` : ''
  }`;
}

function parseLocalizedNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim();
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Extracts EasyLoad purchase details from either:
 * 1) Structured `extra_fields.easyload_purchase` metadata (new entries), OR
 * 2) Legacy Shop Cash description text:
 *    "Easyload Purchase (JAZZ) - Paid: Rs. 10,000 | Received: Rs. 10,240 (optional note)"
 *
 * Returns null if the transaction is not an EasyLoad purchase entry.
 */
export function parseEasyloadPurchaseFromTransaction(tx: {
  type?: string;
  amount?: number;
  description?: string;
  note?: string;
  extra_fields?: Record<string, any>;
}): EasyloadPurchaseMeta | null {
  if (!tx) return null;

  // 1. Structured metadata (preferred, exact)
  const meta = tx.extra_fields?.easyload_purchase;
  if (meta && isValidEasyloadNetwork(meta.network)) {
    const network = meta.network.toLowerCase() as EasyloadNetwork;
    const paidAmount = round2(Number(meta.paidAmount ?? tx.amount) || 0);
    const commissionPercent =
      Number.isFinite(Number(meta.commissionPercent)) && Number(meta.commissionPercent) >= 0
        ? sanitizeRatePercent(meta.commissionPercent, EASYLOAD_COMMISSION_PERCENT)
        : EASYLOAD_COMMISSION_PERCENT;
    const fallbackCalc = calculateEasyloadPurchaseBreakdown(paidAmount, commissionPercent);
    const simBalanceAdded =
      Number.isFinite(Number(meta.simBalanceAdded)) && Number(meta.simBalanceAdded) > 0
        ? round2(Number(meta.simBalanceAdded))
        : fallbackCalc.simBalanceAdded;
    const commissionEarned =
      Number.isFinite(Number(meta.commissionEarned)) && Number(meta.commissionEarned) >= 0
        ? round2(Number(meta.commissionEarned))
        : Math.max(0, round2(simBalanceAdded - paidAmount));

    return {
      network,
      paidAmount,
      commissionPercent,
      commissionEarned,
      simBalanceAdded,
      note: typeof meta.note === 'string' ? meta.note : undefined
    };
  }

  // Only treat cash-out entries as purchases for text-based legacy detection
  if (tx.type && tx.type !== 'out') return null;

  const text = String(tx.description ?? tx.note ?? '').trim();
  if (!text) return null;

  // 2. Full legacy description match
  const fullMatch = text.match(
    /Easyload\s+Purchase\s*\((JAZZ|TELENOR|ZONG|UFONE)\)\s*-\s*Paid:\s*Rs\.?\s*([\d,]+(?:\.\d+)?)\s*\|\s*Received:\s*Rs\.?\s*([\d,]+(?:\.\d+)?)(?:\s*\((.+)\))?/i
  );
  if (fullMatch) {
    const network = fullMatch[1].toLowerCase() as EasyloadNetwork;
    const parsedPaid = parseLocalizedNumber(fullMatch[2]);
    const parsedReceived = parseLocalizedNumber(fullMatch[3]);
    const paidAmount = parsedPaid > 0 ? round2(parsedPaid) : round2(Number(tx.amount) || 0);
    const simBalanceAdded =
      parsedReceived > 0
        ? round2(parsedReceived)
        : calculateEasyloadPurchaseBreakdown(paidAmount).simBalanceAdded;
    const commissionEarned = Math.max(0, round2(simBalanceAdded - paidAmount));
    const derivedPercent =
      paidAmount > 0 ? round2((commissionEarned / paidAmount) * 100) : EASYLOAD_COMMISSION_PERCENT;
    const note = fullMatch[4]?.trim() || undefined;
    return {
      network,
      paidAmount,
      commissionPercent: derivedPercent,
      commissionEarned,
      simBalanceAdded,
      note
    };
  }

  // 3. Relaxed fallback if description was manually edited but still starts with "Easyload Purchase (NETWORK)"
  const relaxedMatch = text.match(/Easyload\s+Purchase\s*\((JAZZ|TELENOR|ZONG|UFONE)\)/i);
  if (relaxedMatch) {
    const network = relaxedMatch[1].toLowerCase() as EasyloadNetwork;
    const paidAmount = round2(Number(tx.amount) || 0);
    const calc = calculateEasyloadPurchaseBreakdown(paidAmount);
    return {
      network,
      paidAmount: calc.paidAmount,
      commissionPercent: calc.commissionPercent,
      commissionEarned: calc.commissionEarned,
      simBalanceAdded: calc.simBalanceAdded
    };
  }

  return null;
}

export function createEmptyEasyloadRecord(dateStr: string): EasyloadRecord {
  return {
    date_recorded: dateStr,
    jazz_opening: 0,
    jazz_purchase: 0,
    jazz_closing: 0,
    telenor_opening: 0,
    telenor_purchase: 0,
    telenor_closing: 0,
    zong_opening: 0,
    zong_purchase: 0,
    zong_closing: 0,
    ufone_opening: 0,
    ufone_purchase: 0,
    ufone_closing: 0,
    total_commission_earned: 0
  };
}

export function getPurchaseKeyForNetwork(
  network: EasyloadNetwork
): 'jazz_purchase' | 'telenor_purchase' | 'zong_purchase' | 'ufone_purchase' {
  return `${network}_purchase`;
}

/**
 * Pure immutable state transition for adding (+delta) or reversing (-delta)
 * an EasyLoad Purchase on a given date's EasyloadRecord.
 * Clamps safely at 0 and eliminates floating-point precision dust.
 */
export function applyEasyloadPurchaseDelta(
  records: Record<string, EasyloadRecord>,
  dateStr: string,
  network: EasyloadNetwork,
  simBalanceDelta: number,
  commissionDelta: number
): {
  nextRecords: Record<string, EasyloadRecord>;
  updatedRecord: EasyloadRecord;
} {
  const existing = records[dateStr] || createEmptyEasyloadRecord(dateStr);
  const purchaseKey = getPurchaseKeyForNetwork(network);

  const prevPurchase = Number(existing[purchaseKey]) || 0;
  const prevComm = Number(existing.total_commission_earned) || 0;

  const nextPurchase = Math.max(0, round2(prevPurchase + simBalanceDelta));
  const nextComm = Math.max(0, round2(prevComm + commissionDelta));

  const updatedRecord: EasyloadRecord = {
    ...existing,
    date_recorded: dateStr,
    [purchaseKey]: nextPurchase,
    total_commission_earned: nextComm
  };

  return {
    nextRecords: {
      ...records,
      [dateStr]: updatedRecord
    },
    updatedRecord
  };
}

/**
 * Builds the complete EasyLoad Purchase Report by combining:
 * 1) Every individual EasyLoad Purchase entry from Daily Shop Cash (`dailyTransactions`), AND
 * 2) Reconciled ledger-only entries from `easyloadRecords` if any historical purchase exists
 *    without a corresponding Shop Cash entry (so total reported purchases never miss a rupee).
 */
export function buildEasyloadPurchaseReport(options: {
  dailyTransactions: DailyTransaction[];
  easyloadRecords: Record<string, EasyloadRecord>;
  commissionConfig?: EasyloadCommissionConfig | null;
  fromDate?: string;
  toDate?: string;
  networkFilter?: 'all' | EasyloadNetwork;
  searchQuery?: string;
}): EasyloadPurchaseReportResult {
  const {
    dailyTransactions,
    easyloadRecords,
    commissionConfig,
    fromDate,
    toDate,
    networkFilter = 'all',
    searchQuery = ''
  } = options;

  const rawEntries: EasyloadPurchaseReportEntry[] = [];
  // Track sum of shop-cash received per (date + network) to reconcile ledger-only historical records
  const shopCashSumByDateNet: Record<string, number> = {};

  for (const tx of dailyTransactions || []) {
    if (!tx || (tx as any).deleted === true || (tx as any).is_deleted === true) continue;
    const parsed = parseEasyloadPurchaseFromTransaction(tx);
    if (!parsed) continue;

    const date = tx.transaction_date || '';
    const key = `${date}__${parsed.network}`;
    shopCashSumByDateNet[key] = round2((shopCashSumByDateNet[key] || 0) + parsed.simBalanceAdded);

    rawEntries.push({
      id: tx.id,
      date,
      network: parsed.network,
      paidAmount: parsed.paidAmount,
      simBalanceReceived: parsed.simBalanceAdded,
      commissionPercent: parsed.commissionPercent,
      commissionEarned: parsed.commissionEarned,
      note: parsed.note || '',
      createdBy: tx.created_by_name || tx.created_by || 'Staff',
      createdAt: tx.created_at,
      source: 'shop_cash'
    });
  }

  // Reconcile any historical/manual purchases saved directly in easyloadRecords without a Shop Cash tx
  for (const [dateKey, rec] of Object.entries(easyloadRecords || {})) {
    if (!rec) continue;
    const date = rec.date_recorded || dateKey;
    for (const net of EASYLOAD_NETWORKS) {
      const ledgerReceived = round2(Number(rec[getPurchaseKeyForNetwork(net)]) || 0);
      const fromCash = round2(shopCashSumByDateNet[`${date}__${net}`] || 0);
      const diff = round2(ledgerReceived - fromCash);
      if (diff > 1) {
        const activeRate = resolveCommissionRateForDate(commissionConfig, date, net);
        const estimatedPaid = round2(diff / (1 + activeRate / 100));
        const estimatedComm = Math.max(0, round2(diff - estimatedPaid));
        rawEntries.push({
          id: `ledger-${date}-${net}`,
          date,
          network: net,
          paidAmount: estimatedPaid,
          simBalanceReceived: diff,
          commissionPercent: activeRate,
          commissionEarned: estimatedComm,
          note: 'Direct / Historical Ledger Entry',
          createdBy: 'Ledger',
          source: 'ledger_only'
        });
      }
    }
  }

  const cleanSearch = searchQuery.trim().toLowerCase();

  const filteredEntries = rawEntries
    .filter(entry => {
      if (fromDate && entry.date < fromDate) return false;
      if (toDate && entry.date > toDate) return false;
      if (networkFilter !== 'all' && entry.network !== networkFilter) return false;
      if (cleanSearch) {
        const hay = `${entry.date} ${entry.network} ${entry.note} ${entry.createdBy} ${entry.paidAmount} ${entry.simBalanceReceived}`.toLowerCase();
        if (!hay.includes(cleanSearch)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

  const networkTotals: Record<EasyloadNetwork, EasyloadNetworkTotal> = {
    jazz: { paid: 0, received: 0, commission: 0, count: 0 },
    telenor: { paid: 0, received: 0, commission: 0, count: 0 },
    zong: { paid: 0, received: 0, commission: 0, count: 0 },
    ufone: { paid: 0, received: 0, commission: 0, count: 0 }
  };

  const dateMap = new Map<string, EasyloadPurchaseDateSummary>();

  let totalPaid = 0;
  let totalReceived = 0;
  let totalCommission = 0;

  for (const e of filteredEntries) {
    totalPaid = round2(totalPaid + e.paidAmount);
    totalReceived = round2(totalReceived + e.simBalanceReceived);
    totalCommission = round2(totalCommission + e.commissionEarned);

    const nt = networkTotals[e.network];
    nt.paid = round2(nt.paid + e.paidAmount);
    nt.received = round2(nt.received + e.simBalanceReceived);
    nt.commission = round2(nt.commission + e.commissionEarned);
    nt.count += 1;

    let ds = dateMap.get(e.date);
    if (!ds) {
      ds = {
        date: e.date,
        jazz: 0,
        telenor: 0,
        zong: 0,
        ufone: 0,
        totalPaid: 0,
        totalReceived: 0,
        totalCommission: 0,
        count: 0
      };
      dateMap.set(e.date, ds);
    }
    ds[e.network] = round2(ds[e.network] + e.simBalanceReceived);
    ds.totalPaid = round2(ds.totalPaid + e.paidAmount);
    ds.totalReceived = round2(ds.totalReceived + e.simBalanceReceived);
    ds.totalCommission = round2(ds.totalCommission + e.commissionEarned);
    ds.count += 1;
  }

  const dateSummaries = Array.from(dateMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  const distinctPercents = Array.from(
    new Set(filteredEntries.map(e => sanitizeRatePercent(e.commissionPercent)))
  ).sort((a, b) => a - b);
  const effectiveCommissionPercent =
    totalPaid > 0 ? round2((totalCommission / totalPaid) * 100) : EASYLOAD_COMMISSION_PERCENT;
  const hasMixedRates = distinctPercents.length > 1;
  const rateSummaryLabel =
    distinctPercents.length === 0
      ? `${EASYLOAD_COMMISSION_PERCENT}%`
      : distinctPercents.length === 1
      ? `${distinctPercents[0]}%`
      : `${distinctPercents[0]}%–${distinctPercents[distinctPercents.length - 1]}%`;

  return {
    entries: filteredEntries,
    dateSummaries,
    networkTotals,
    grandTotals: {
      totalPaid,
      totalReceived,
      totalCommission,
      totalEntries: filteredEntries.length,
      activeDays: dateSummaries.length,
      effectiveCommissionPercent,
      rateSummaryLabel,
      hasMixedRates
    }
  };
}

export function buildEasyloadPurchaseCsv(entries: EasyloadPurchaseReportEntry[]): string {
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'Date',
    'Network',
    'Commission (%)',
    'Cash Paid (Rs)',
    'SIM Balance Received (Rs)',
    'Commission Earned (Rs)',
    'Note',
    'Recorded By',
    'Source'
  ];

  const lines = [
    headers.join(','),
    ...entries.map(e =>
      [
        escapeCsv(e.date),
        escapeCsv(e.network.toUpperCase()),
        escapeCsv(`${e.commissionPercent}%`),
        escapeCsv(e.paidAmount),
        escapeCsv(e.simBalanceReceived),
        escapeCsv(e.commissionEarned),
        escapeCsv(e.note || '-'),
        escapeCsv(e.createdBy),
        escapeCsv(e.source === 'shop_cash' ? 'Shop Cash' : 'Ledger')
      ].join(',')
    )
  ];

  return lines.join('\n');
}

/**
 * Recalculates saved EasyLoad purchase transactions & EasyLoad ledger totals
 * for the targeted dates whenever Admin updates Set Commissions.
 * Cash paid (`tx.amount`) is preserved; only `simBalanceAdded` and `commissionEarned` adjust.
 */
export function recalculateEasyloadTransactionsForCommissionChange(params: {
  dailyTransactions: DailyTransaction[];
  easyloadRecords: Record<string, EasyloadRecord>;
  nextConfig: EasyloadCommissionConfig;
  mode: EasyloadCommissionApplyMode;
  targetDate: string;
}): {
  nextDailyTransactions: DailyTransaction[];
  updatedDailyTransactions: DailyTransaction[];
  nextEasyloadRecords: Record<string, EasyloadRecord>;
  updatedRecordDates: string[];
} {
  const { dailyTransactions, easyloadRecords, nextConfig, mode, targetDate } = params;
  const updatedDailyTransactions: DailyTransaction[] = [];
  let nextRecords = { ...(easyloadRecords || {}) };
  const updatedDateSet = new Set<string>();

  const nextDailyTransactions = (dailyTransactions || []).map(tx => {
    if (!tx || (tx as any).deleted === true || (tx as any).is_deleted === true) return tx;
    const txDate = tx.transaction_date || '';
    const inScope =
      mode === 'all_dates' ||
      (mode === 'single_date' && txDate === targetDate) ||
      (mode === 'from_date_onward' && txDate >= targetDate);

    if (!inScope) return tx;

    const meta = parseEasyloadPurchaseFromTransaction(tx);
    if (!meta) return tx;

    const targetRate = resolveCommissionRateForDate(nextConfig, txDate, meta.network);
    if (Math.abs(targetRate - meta.commissionPercent) <= 0.0001) return tx;

    const newBreakdown = calculateEasyloadPurchaseBreakdown(meta.paidAmount, targetRate);
    const simDelta = round2(newBreakdown.simBalanceAdded - meta.simBalanceAdded);
    const commDelta = round2(newBreakdown.commissionEarned - meta.commissionEarned);

    const updatedTx: DailyTransaction = {
      ...tx,
      description: formatEasyloadPurchaseDescription(
        meta.network,
        newBreakdown.paidAmount,
        newBreakdown.simBalanceAdded,
        meta.note
      ),
      extra_fields: {
        ...(tx.extra_fields || {}),
        easyload_purchase: {
          network: meta.network,
          paidAmount: newBreakdown.paidAmount,
          commissionPercent: newBreakdown.commissionPercent,
          commissionEarned: newBreakdown.commissionEarned,
          simBalanceAdded: newBreakdown.simBalanceAdded,
          ...(meta.note ? { note: meta.note } : {})
        }
      }
    };
    updatedDailyTransactions.push(updatedTx);

    const deltaRes = applyEasyloadPurchaseDelta(
      nextRecords,
      txDate,
      meta.network,
      simDelta,
      commDelta
    );
    nextRecords = deltaRes.nextRecords;
    updatedDateSet.add(txDate);
    return updatedTx;
  });

  return {
    nextDailyTransactions,
    updatedDailyTransactions,
    nextEasyloadRecords: nextRecords,
    updatedRecordDates: Array.from(updatedDateSet)
  };
}
