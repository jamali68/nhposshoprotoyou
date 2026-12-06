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
  };
}

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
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
  const commissionEarned = round2(safePaid * (commissionPercent / 100));
  const simBalanceAdded = round2(safePaid + commissionEarned);
  return {
    paidAmount: safePaid,
    commissionPercent,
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
    const commissionPercent = Number(meta.commissionPercent) || EASYLOAD_COMMISSION_PERCENT;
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
    const note = fullMatch[4]?.trim() || undefined;
    return {
      network,
      paidAmount,
      commissionPercent: EASYLOAD_COMMISSION_PERCENT,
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
  fromDate?: string;
  toDate?: string;
  networkFilter?: 'all' | EasyloadNetwork;
  searchQuery?: string;
}): EasyloadPurchaseReportResult {
  const {
    dailyTransactions,
    easyloadRecords,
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
        const estimatedPaid = round2(diff / (1 + EASYLOAD_COMMISSION_PERCENT / 100));
        const estimatedComm = Math.max(0, round2(diff - estimatedPaid));
        rawEntries.push({
          id: `ledger-${date}-${net}`,
          date,
          network: net,
          paidAmount: estimatedPaid,
          simBalanceReceived: diff,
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

  return {
    entries: filteredEntries,
    dateSummaries,
    networkTotals,
    grandTotals: {
      totalPaid,
      totalReceived,
      totalCommission,
      totalEntries: filteredEntries.length,
      activeDays: dateSummaries.length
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
