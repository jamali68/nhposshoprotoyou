/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure Offline-First Multi-Module Reporting Engine (Zero extra Firestore reads).
 * Implements all 13 Roadmap Reports (1.1 - 1.13) + CSV formula-injection safe exporters.
 */

import type {
  BackCashTransaction,
  BottleItem,
  CustomerBill,
  DailyTransaction,
  DeletedHistoryRecord,
  EasyloadRecord,
  EditHistoryRecord,
  ShopReminder,
  StaffAccount,
  StockTransaction,
  WholesalerBill
} from '../types/pos';
import {
  EASYLOAD_NETWORKS,
  EasyloadCommissionConfig,
  resolveCommissionRatesForDate,
  round2
} from './easyloadPurchaseEngine';
import type { DriveReceiptRecord } from '../services/googleDriveVaultService';

// Shared CSV Escaping with Formula Injection Neutralization
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: unknown[][], summaryRows?: unknown[][]): string {
  const lines: string[] = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(r.map(escapeCsvCell).join(','));
  }
  if (summaryRows && summaryRows.length > 0) {
    lines.push('');
    for (const s of summaryRows) {
      lines.push(s.map(escapeCsvCell).join(','));
    }
  }
  return lines.join('\n');
}

function inDateRange(dateStr: string | undefined, fromDate?: string, toDate?: string): boolean {
  const d = (dateStr || '').slice(0, 10);
  if (!d) return !fromDate && !toDate;
  if (fromDate && d < fromDate) return false;
  if (toDate && d > toDate) return false;
  return true;
}

function matchesSearch(parts: Array<string | number | undefined | null>, query: string): boolean {
  const q = (query || '').trim().toLowerCase();
  if (!q) return true;
  return parts
    .filter(p => p !== undefined && p !== null)
    .join(' ')
    .toLowerCase()
    .includes(q);
}

// ============================================================================
// 1.1 DAILY CASH BOOK (ROZNAMCHA) REPORT
// ============================================================================
export interface DailyCashBookDateRow {
  date: string;
  opening: number;
  cashIn: number;
  customerRecovery: number;
  wholesalerPayment: number;
  expensesAndOut: number;
  shiftClosing: number;
  netCashFlow: number;
  count: number;
}

export interface DailyCashBookReportResult {
  entries: DailyTransaction[];
  dateRows: DailyCashBookDateRow[];
  totals: {
    opening: number;
    cashIn: number;
    customerRecovery: number;
    wholesalerPayment: number;
    expensesAndOut: number;
    shiftClosing: number;
    netCashFlow: number;
    count: number;
  };
}

export function buildDailyCashBookReport(input: {
  dailyTransactions: DailyTransaction[];
  fromDate?: string;
  toDate?: string;
  txTypeFilter?: string;
  searchQuery?: string;
}): DailyCashBookReportResult {
  const entries = (input.dailyTransactions || [])
    .filter(tx => inDateRange(tx.transaction_date, input.fromDate, input.toDate))
    .filter(tx => {
      const f = input.txTypeFilter;
      if (!f || f === 'all') return true;
      if (f === 'payment') {
        return tx.type === 'payment' || tx.party_type === 'customer' || tx.party_type === 'wholesaler';
      }
      if (f === 'in') {
        return tx.type === 'in' && tx.party_type !== 'customer';
      }
      if (f === 'out') {
        return tx.type === 'out' && tx.party_type !== 'wholesaler';
      }
      return tx.type === f;
    })
    .filter(tx =>
      matchesSearch(
        [tx.transaction_date, tx.type, tx.description, tx.created_by_name, tx.created_by, tx.amount, tx.party_type],
        input.searchQuery || ''
      )
    )
    .sort((a, b) => (b.transaction_date || '').localeCompare(a.transaction_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));

  const dateMap = new Map<string, DailyCashBookDateRow>();
  const totals = {
    opening: 0,
    cashIn: 0,
    customerRecovery: 0,
    wholesalerPayment: 0,
    expensesAndOut: 0,
    shiftClosing: 0,
    netCashFlow: 0,
    count: entries.length
  };

  for (const tx of entries) {
    const d = tx.transaction_date || 'Unknown';
    let row = dateMap.get(d);
    if (!row) {
      row = {
        date: d,
        opening: 0,
        cashIn: 0,
        customerRecovery: 0,
        wholesalerPayment: 0,
        expensesAndOut: 0,
        shiftClosing: 0,
        netCashFlow: 0,
        count: 0
      };
      dateMap.set(d, row);
    }
    const amt = Number(tx.amount || 0);
    row.count += 1;
    if (tx.type === 'opening') {
      row.opening += amt;
      totals.opening += amt;
    } else if ((tx.type === 'in' || tx.type === 'payment') && tx.party_type === 'customer') {
      row.customerRecovery += amt;
      totals.customerRecovery += amt;
    } else if (tx.type === 'in') {
      row.cashIn += amt;
      totals.cashIn += amt;
    } else if ((tx.type === 'out' || tx.type === 'payment') && tx.party_type === 'wholesaler') {
      row.wholesalerPayment += amt;
      totals.wholesalerPayment += amt;
    } else if (tx.type === 'out') {
      row.expensesAndOut += amt;
      totals.expensesAndOut += amt;
    } else if (tx.type === 'shift_closing') {
      row.shiftClosing += amt;
      totals.shiftClosing += amt;
    }
  }

  const dateRows = Array.from(dateMap.values())
    .map(r => ({
      ...r,
      netCashFlow: r.cashIn + r.customerRecovery - (r.expensesAndOut + r.wholesalerPayment)
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  totals.netCashFlow = totals.cashIn + totals.customerRecovery - (totals.expensesAndOut + totals.wholesalerPayment);
  return { entries, dateRows, totals };
}

export function buildDailyCashBookCsv(res: DailyCashBookReportResult): string {
  return toCsv(
    ['Date', 'Type', 'Party Type', 'Description', 'Amount (Rs.)', 'By'],
    res.entries.map(e => [e.transaction_date, e.type, e.party_type || 'none', e.description, e.amount, e.created_by_name || e.created_by]),
    [
      ['SUMMARY TOTALS', 'Opening', 'Cash In', 'Customer Recovery', 'Wholesaler Paid', 'Cash Out / Expenses', 'Shift Closing', 'Net Flow'],
      ['Totals', res.totals.opening, res.totals.cashIn, res.totals.customerRecovery, res.totals.wholesalerPayment, res.totals.expensesAndOut, res.totals.shiftClosing, res.totals.netCashFlow]
    ]
  );
}

// ============================================================================
// 1.2 BACK CASH & JAZZCASH / WALLET REPORT
// ============================================================================
export interface BackCashWalletDateRow {
  date: string;
  receiving: number;
  outAndSending: number;
  commission: number;
  transferFromShop: number;
  transferToShop: number;
  closing: number;
  closingMinus: number;
  netWalletFlow: number;
  count: number;
}

export interface BackCashWalletReportResult {
  entries: BackCashTransaction[];
  dateRows: BackCashWalletDateRow[];
  totals: {
    receiving: number;
    outAndSending: number;
    commission: number;
    transferFromShop: number;
    transferToShop: number;
    closing: number;
    closingMinus: number;
    netClosing: number;
    count: number;
  };
}

export function buildBackCashWalletReport(input: {
  backCashTransactions: BackCashTransaction[];
  fromDate?: string;
  toDate?: string;
  typeFilter?: string;
  searchQuery?: string;
}): BackCashWalletReportResult {
  const entries = (input.backCashTransactions || [])
    .filter(tx => inDateRange(tx.transaction_date, input.fromDate, input.toDate))
    .filter(tx => (!input.typeFilter || input.typeFilter === 'all' ? true : tx.type === input.typeFilter))
    .filter(tx =>
      matchesSearch(
        [tx.transaction_date, tx.type, tx.note, tx.created_by_name, tx.created_by, tx.amount],
        input.searchQuery || ''
      )
    )
    .sort((a, b) => (b.transaction_date || '').localeCompare(a.transaction_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));

  const dateMap = new Map<string, BackCashWalletDateRow>();
  const totals = {
    receiving: 0,
    outAndSending: 0,
    commission: 0,
    transferFromShop: 0,
    transferToShop: 0,
    closing: 0,
    closingMinus: 0,
    netClosing: 0,
    count: entries.length
  };

  for (const tx of entries) {
    const d = tx.transaction_date || 'Unknown';
    let row = dateMap.get(d);
    if (!row) {
      row = {
        date: d,
        receiving: 0,
        outAndSending: 0,
        commission: 0,
        transferFromShop: 0,
        transferToShop: 0,
        closing: 0,
        closingMinus: 0,
        netWalletFlow: 0,
        count: 0
      };
      dateMap.set(d, row);
    }
    const amt = Number(tx.amount || 0);
    row.count += 1;
    if (tx.type === 'receiving') {
      row.receiving += amt;
      totals.receiving += amt;
    } else if (tx.type === 'out') {
      row.outAndSending += amt;
      totals.outAndSending += amt;
    } else if (tx.type === 'commission') {
      row.commission += amt;
      totals.commission += amt;
    } else if (tx.type === 'transfer_from_shop') {
      row.transferFromShop += amt;
      totals.transferFromShop += amt;
    } else if (tx.type === 'transfer_to_shop') {
      row.transferToShop += amt;
      totals.transferToShop += amt;
    } else if (tx.type === 'closing') {
      row.closing += amt;
      totals.closing += amt;
    } else if (tx.type === 'closing_minus') {
      row.closingMinus += amt;
      totals.closingMinus += amt;
    }
  }

  const dateRows = Array.from(dateMap.values())
    .map(r => ({
      ...r,
      netWalletFlow: r.receiving + r.commission + r.transferFromShop - (r.outAndSending + r.transferToShop)
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  totals.netClosing = Math.max(0, totals.closing - totals.closingMinus);
  return { entries, dateRows, totals };
}

export function buildBackCashWalletCsv(res: BackCashWalletReportResult): string {
  return toCsv(
    ['Date', 'Type', 'Note / Details', 'Amount (Rs.)', 'User', 'Role'],
    res.entries.map(e => [e.transaction_date, e.type, e.note, e.amount, e.created_by_name || e.created_by, e.created_by_role || 'user']),
    [
      ['SUMMARY', 'Receiving', 'Out/Sending', 'Commission', 'From Shop', 'To Shop', 'Closing', 'Closing Minus'],
      ['Totals', res.totals.receiving, res.totals.outAndSending, res.totals.commission, res.totals.transferFromShop, res.totals.transferToShop, res.totals.closing, res.totals.closingMinus]
    ]
  );
}

// ============================================================================
// 1.3 EASYLOAD DAILY SALE & COMMISSION REPORT
// ============================================================================
export interface EasyloadSaleDateRow {
  date: string;
  jazzSale: number;
  telenorSale: number;
  zongSale: number;
  ufoneSale: number;
  totalSale: number;
  totalPurchase: number;
  totalCommission: number;
  jazzDetails: { open: number; purchase: number; close: number; sale: number; comm: number };
  telenorDetails: { open: number; purchase: number; close: number; sale: number; comm: number };
  zongDetails: { open: number; purchase: number; close: number; sale: number; comm: number };
  ufoneDetails: { open: number; purchase: number; close: number; sale: number; comm: number };
}

export interface EasyloadDailySaleReportResult {
  rows: EasyloadSaleDateRow[];
  networkTotals: Record<'jazz' | 'telenor' | 'zong' | 'ufone', { open: number; purchase: number; close: number; sale: number; commission: number }>;
  totals: {
    totalSale: number;
    totalPurchase: number;
    totalCommission: number;
    activeDays: number;
  };
}

function calcNetSale(open: number, purch: number, close: number): number {
  if (close <= 0) return 0;
  return Math.max(0, open + purch - close);
}

export function buildEasyloadDailySaleReport(input: {
  easyloadRecords: Record<string, EasyloadRecord>;
  commissionConfig: EasyloadCommissionConfig;
  fromDate?: string;
  toDate?: string;
  networkFilter?: 'all' | 'jazz' | 'telenor' | 'zong' | 'ufone';
  searchQuery?: string;
}): EasyloadDailySaleReportResult {
  const networkTotals: EasyloadDailySaleReportResult['networkTotals'] = {
    jazz: { open: 0, purchase: 0, close: 0, sale: 0, commission: 0 },
    telenor: { open: 0, purchase: 0, close: 0, sale: 0, commission: 0 },
    zong: { open: 0, purchase: 0, close: 0, sale: 0, commission: 0 },
    ufone: { open: 0, purchase: 0, close: 0, sale: 0, commission: 0 }
  };

  const rows: EasyloadSaleDateRow[] = [];
  for (const [dateKey, rec] of Object.entries(input.easyloadRecords || {})) {
    const date = rec.date_recorded || dateKey;
    if (!inDateRange(date, input.fromDate, input.toDate)) continue;
    const rates = resolveCommissionRatesForDate(input.commissionConfig, date);

    const jSale = calcNetSale(rec.jazz_opening || 0, rec.jazz_purchase || 0, rec.jazz_closing || 0);
    const tSale = calcNetSale(rec.telenor_opening || 0, rec.telenor_purchase || 0, rec.telenor_closing || 0);
    const zSale = calcNetSale(rec.zong_opening || 0, rec.zong_purchase || 0, rec.zong_closing || 0);
    const uSale = calcNetSale(rec.ufone_opening || 0, rec.ufone_purchase || 0, rec.ufone_closing || 0);

    const jComm = round2((jSale * rates.jazz) / 100);
    const tComm = round2((tSale * rates.telenor) / 100);
    const zComm = round2((zSale * rates.zong) / 100);
    const uComm = round2((uSale * rates.ufone) / 100);

    const row: EasyloadSaleDateRow = {
      date,
      jazzSale: jSale,
      telenorSale: tSale,
      zongSale: zSale,
      ufoneSale: uSale,
      totalSale:
        input.networkFilter && input.networkFilter !== 'all'
          ? input.networkFilter === 'jazz'
            ? jSale
            : input.networkFilter === 'telenor'
            ? tSale
            : input.networkFilter === 'zong'
            ? zSale
            : uSale
          : jSale + tSale + zSale + uSale,
      totalPurchase:
        input.networkFilter && input.networkFilter !== 'all'
          ? input.networkFilter === 'jazz'
            ? rec.jazz_purchase || 0
            : input.networkFilter === 'telenor'
            ? rec.telenor_purchase || 0
            : input.networkFilter === 'zong'
            ? rec.zong_purchase || 0
            : rec.ufone_purchase || 0
          : (rec.jazz_purchase || 0) +
            (rec.telenor_purchase || 0) +
            (rec.zong_purchase || 0) +
            (rec.ufone_purchase || 0),
      totalCommission:
        input.networkFilter && input.networkFilter !== 'all'
          ? input.networkFilter === 'jazz'
            ? jComm
            : input.networkFilter === 'telenor'
            ? tComm
            : input.networkFilter === 'zong'
            ? zComm
            : uComm
          : round2(jComm + tComm + zComm + uComm),
      jazzDetails: { open: rec.jazz_opening || 0, purchase: rec.jazz_purchase || 0, close: rec.jazz_closing || 0, sale: jSale, comm: jComm },
      telenorDetails: { open: rec.telenor_opening || 0, purchase: rec.telenor_purchase || 0, close: rec.telenor_closing || 0, sale: tSale, comm: tComm },
      zongDetails: { open: rec.zong_opening || 0, purchase: rec.zong_purchase || 0, close: rec.zong_closing || 0, sale: zSale, comm: zComm },
      ufoneDetails: { open: rec.ufone_opening || 0, purchase: rec.ufone_purchase || 0, close: rec.ufone_closing || 0, sale: uSale, comm: uComm }
    };

    if (!matchesSearch([date, row.totalSale, row.totalPurchase, row.totalCommission], input.searchQuery || '')) {
      continue;
    }

    rows.push(row);

    for (const net of EASYLOAD_NETWORKS) {
      const det =
        net === 'jazz'
          ? row.jazzDetails
          : net === 'telenor'
          ? row.telenorDetails
          : net === 'zong'
          ? row.zongDetails
          : row.ufoneDetails;
      networkTotals[net].open += det.open;
      networkTotals[net].purchase += det.purchase;
      networkTotals[net].close += det.close;
      networkTotals[net].sale += det.sale;
      networkTotals[net].commission = round2(networkTotals[net].commission + det.comm);
    }
  }

  rows.sort((a, b) => b.date.localeCompare(a.date));

  return {
    rows,
    networkTotals,
    totals: {
      totalSale: rows.reduce((s, r) => s + r.totalSale, 0),
      totalPurchase: rows.reduce((s, r) => s + r.totalPurchase, 0),
      totalCommission: round2(rows.reduce((s, r) => s + r.totalCommission, 0)),
      activeDays: rows.length
    }
  };
}

export function buildEasyloadDailySaleCsv(res: EasyloadDailySaleReportResult): string {
  return toCsv(
    ['Date', 'Jazz Sale', 'Telenor Sale', 'Zong Sale', 'Ufone Sale', 'Total Load Sale', 'Total Purchase', 'Commission Earned (Rs.)'],
    res.rows.map(r => [r.date, r.jazzSale, r.telenorSale, r.zongSale, r.ufoneSale, r.totalSale, r.totalPurchase, r.totalCommission]),
    [['TOTALS', res.networkTotals.jazz.sale, res.networkTotals.telenor.sale, res.networkTotals.zong.sale, res.networkTotals.ufone.sale, res.totals.totalSale, res.totals.totalPurchase, res.totals.totalCommission]]
  );
}

// ============================================================================
// 1.4 CUSTOMER UDHAR KHATA (RECEIVABLES) REPORT
// ============================================================================
export interface CustomerKhataReportResult {
  bills: Array<CustomerBill & { computedReceived: number }>;
  recoveryHistory: DailyTransaction[];
  totals: {
    totalBillsCount: number;
    pendingCount: number;
    paidCount: number;
    totalBilled: number;
    totalReceived: number;
    totalRemaining: number;
    recoveryInPeriod: number;
  };
}

export function buildCustomerKhataReport(input: {
  customers: CustomerBill[];
  dailyTransactions: DailyTransaction[];
  statusFilter?: 'all' | 'pending' | 'paid';
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): CustomerKhataReportResult {
  const bills = (input.customers || [])
    .filter(c => (!input.statusFilter || input.statusFilter === 'all' ? true : c.status === input.statusFilter))
    .filter(c => inDateRange(c.created_date, input.fromDate, input.toDate))
    .filter(c =>
      matchesSearch(
        [c.customer_name, c.phone_number, c.invoice_number, c.address, c.status, c.created_date, c.remaining_balance],
        input.searchQuery || ''
      )
    )
    .map(c => {
      const total = Math.max(0, Number(c.total_bill || 0));
      const rem = Math.max(0, Number(c.remaining_balance || 0));
      const computedReceived =
        typeof c.total_received === 'number' ? Math.max(0, c.total_received) : Math.max(0, total - rem);
      return { ...c, computedReceived };
    })
    .sort((a, b) => b.remaining_balance - a.remaining_balance || (b.created_date || '').localeCompare(a.created_date || ''));

  const recoveryHistory = (input.dailyTransactions || [])
    .filter(tx => tx.party_type === 'customer')
    .filter(tx => inDateRange(tx.transaction_date, input.fromDate, input.toDate))
    .filter(tx => matchesSearch([tx.description, tx.created_by_name, tx.transaction_date, tx.amount], input.searchQuery || ''))
    .sort((a, b) => (b.transaction_date || '').localeCompare(a.transaction_date || ''));

  const totals = {
    totalBillsCount: bills.length,
    pendingCount: bills.filter(b => b.status === 'pending' && b.remaining_balance > 0).length,
    paidCount: bills.filter(b => b.status === 'paid' || b.remaining_balance <= 0).length,
    totalBilled: bills.reduce((s, b) => s + Number(b.total_bill || 0), 0),
    totalReceived: bills.reduce((s, b) => s + b.computedReceived, 0),
    totalRemaining: bills.reduce((s, b) => s + Number(b.remaining_balance || 0), 0),
    recoveryInPeriod: recoveryHistory
      .filter(tx => tx.type === 'in' || tx.type === 'payment')
      .reduce((s, tx) => s + Number(tx.amount || 0), 0)
  };

  return { bills, recoveryHistory, totals };
}

export function buildCustomerKhataCsv(res: CustomerKhataReportResult): string {
  return toCsv(
    ['Customer Name', 'Phone', 'Invoice #', 'Created Date', 'Status', 'Total Bill (Rs.)', 'Received (Rs.)', 'Remaining Udhar (Rs.)'],
    res.bills.map(b => [b.customer_name, b.phone_number || '', b.invoice_number || '', b.created_date, b.status, b.total_bill, b.computedReceived, b.remaining_balance]),
    [['TOTALS', `${res.totals.totalBillsCount} bills`, `${res.totals.pendingCount} pending`, '', '', res.totals.totalBilled, res.totals.totalReceived, res.totals.totalRemaining]]
  );
}

// ============================================================================
// 1.5 WHOLESALER & DEALER PAYABLES REPORT
// ============================================================================
export interface WholesalerPayablesReportResult {
  bills: Array<WholesalerBill & { computedPaid: number }>;
  paymentHistory: DailyTransaction[];
  totals: {
    totalBillsCount: number;
    pendingCount: number;
    paidCount: number;
    totalBilled: number;
    totalPaid: number;
    totalRemaining: number;
    paidInPeriod: number;
  };
}

export function buildWholesalerPayablesReport(input: {
  wholesalers: WholesalerBill[];
  dailyTransactions: DailyTransaction[];
  statusFilter?: 'all' | 'pending' | 'paid';
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): WholesalerPayablesReportResult {
  const bills = (input.wholesalers || [])
    .filter(w => (!input.statusFilter || input.statusFilter === 'all' ? true : w.status === input.statusFilter))
    .filter(w => inDateRange(w.created_date, input.fromDate, input.toDate))
    .filter(w =>
      matchesSearch(
        [w.customer_name, w.agency_dealer_number, w.supplier_number, w.invoice_number, w.status, w.created_date, w.remaining_balance],
        input.searchQuery || ''
      )
    )
    .map(w => {
      const total = Math.max(0, Number(w.total_bill || 0));
      const rem = Math.max(0, Number(w.remaining_balance || 0));
      const computedPaid = typeof w.total_paid === 'number' ? Math.max(0, w.total_paid) : Math.max(0, total - rem);
      return { ...w, computedPaid };
    })
    .sort((a, b) => b.remaining_balance - a.remaining_balance || (b.created_date || '').localeCompare(a.created_date || ''));

  const paymentHistory = (input.dailyTransactions || [])
    .filter(tx => tx.party_type === 'wholesaler')
    .filter(tx => inDateRange(tx.transaction_date, input.fromDate, input.toDate))
    .filter(tx => matchesSearch([tx.description, tx.created_by_name, tx.transaction_date, tx.amount], input.searchQuery || ''))
    .sort((a, b) => (b.transaction_date || '').localeCompare(a.transaction_date || ''));

  const totals = {
    totalBillsCount: bills.length,
    pendingCount: bills.filter(b => b.status === 'pending' && b.remaining_balance > 0).length,
    paidCount: bills.filter(b => b.status === 'paid' || b.remaining_balance <= 0).length,
    totalBilled: bills.reduce((s, b) => s + Number(b.total_bill || 0), 0),
    totalPaid: bills.reduce((s, b) => s + b.computedPaid, 0),
    totalRemaining: bills.reduce((s, b) => s + Number(b.remaining_balance || 0), 0),
    paidInPeriod: paymentHistory
      .filter(tx => tx.type === 'out' || tx.type === 'payment')
      .reduce((s, tx) => s + Number(tx.amount || 0), 0)
  };

  return { bills, paymentHistory, totals };
}

export function buildWholesalerPayablesCsv(res: WholesalerPayablesReportResult): string {
  return toCsv(
    ['Wholesaler / Agency', 'Dealer #', 'Invoice #', 'Created Date', 'Status', 'Total Billed (Rs.)', 'Paid (Rs.)', 'Remaining Payable (Rs.)'],
    res.bills.map(b => [b.customer_name, b.agency_dealer_number || b.supplier_number || '', b.invoice_number || '', b.created_date, b.status, b.total_bill, b.computedPaid, b.remaining_balance]),
    [['TOTALS', `${res.totals.totalBillsCount} agencies`, `${res.totals.pendingCount} pending`, '', '', res.totals.totalBilled, res.totals.totalPaid, res.totals.totalRemaining]]
  );
}

// ============================================================================
// 1.6 POS COUNTER SALES & TOP-SELLING ITEMS REPORT
// ============================================================================
export interface PosTopItemRow {
  itemId: string;
  itemName: string;
  category: string;
  qtySold: number;
  unitPrice: number;
  estimatedRevenue: number;
  estimatedProfit: number;
  txCount: number;
}

export interface PosCashierSummaryRow {
  userName: string;
  invoiceCount: number;
  salesTotal: number;
}

export interface PosSalesReportResult {
  invoices: DailyTransaction[];
  topItems: PosTopItemRow[];
  cashiers: PosCashierSummaryRow[];
  totals: {
    invoiceCount: number;
    totalCounterSales: number;
    averageTicket: number;
    totalUnitsSold: number;
    estimatedItemRevenue: number;
  };
}

export function buildPosSalesReport(input: {
  dailyTransactions: DailyTransaction[];
  stockTransactions: StockTransaction[];
  bottleItems: BottleItem[];
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): PosSalesReportResult {
  const invoices = (input.dailyTransactions || [])
    .filter(tx => tx.type === 'in' && ((tx.description || '').startsWith('Sale: Bill #') || (tx.description || '').toLowerCase().includes('pos sale')))
    .filter(tx => inDateRange(tx.transaction_date, input.fromDate, input.toDate))
    .filter(tx => matchesSearch([tx.description, tx.created_by_name, tx.transaction_date, tx.amount], input.searchQuery || ''))
    .sort((a, b) => (b.transaction_date || '').localeCompare(a.transaction_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));

  const itemMap = new Map<string, BottleItem>();
  for (const b of input.bottleItems || []) itemMap.set(b.id, b);

  const topMap = new Map<string, PosTopItemRow>();
  for (const st of input.stockTransactions || []) {
    if (st.action_type !== 'remove') continue;
    const stDate = (st.created_at || '').slice(0, 10);
    if (!inDateRange(stDate, input.fromDate, input.toDate)) continue;
    if (!matchesSearch([st.item_name, st.note, st.user_name, stDate], input.searchQuery || '')) continue;

    const prod = itemMap.get(st.item_id);
    const unitPrice = prod ? Number(prod.unit_price || 0) : 0;
    const wholesale = prod ? Number(prod.commission_per_unit || 0) : 0;
    const qty = Number(st.quantity || 0);
    const existing = topMap.get(st.item_id || st.item_name) || {
      itemId: st.item_id,
      itemName: st.item_name || prod?.item_name || 'Item',
      category: prod?.category || 'General',
      qtySold: 0,
      unitPrice,
      estimatedRevenue: 0,
      estimatedProfit: 0,
      txCount: 0
    };
    existing.qtySold += qty;
    existing.estimatedRevenue += qty * unitPrice;
    existing.estimatedProfit += qty * Math.max(0, unitPrice - wholesale);
    existing.txCount += 1;
    topMap.set(st.item_id || st.item_name, existing);
  }

  const cashierMap = new Map<string, PosCashierSummaryRow>();
  for (const inv of invoices) {
    const userName = inv.created_by_name || inv.created_by || 'Cashier';
    const row = cashierMap.get(userName.toLowerCase()) || { userName, invoiceCount: 0, salesTotal: 0 };
    row.invoiceCount += 1;
    row.salesTotal += Number(inv.amount || 0);
    cashierMap.set(userName.toLowerCase(), row);
  }

  const topItems = Array.from(topMap.values()).sort((a, b) => b.qtySold - a.qtySold || b.estimatedRevenue - a.estimatedRevenue);
  const cashiers = Array.from(cashierMap.values()).sort((a, b) => b.salesTotal - a.salesTotal);
  const totalCounterSales = invoices.reduce((s, i) => s + Number(i.amount || 0), 0);

  return {
    invoices,
    topItems,
    cashiers,
    totals: {
      invoiceCount: invoices.length,
      totalCounterSales,
      averageTicket: invoices.length > 0 ? Math.round(totalCounterSales / invoices.length) : 0,
      totalUnitsSold: topItems.reduce((s, i) => s + i.qtySold, 0),
      estimatedItemRevenue: topItems.reduce((s, i) => s + i.estimatedRevenue, 0)
    }
  };
}

export function buildPosSalesCsv(res: PosSalesReportResult): string {
  return toCsv(
    ['Date', 'Invoice / Description', 'Cashier / User', 'Amount (Rs.)'],
    res.invoices.map(i => [i.transaction_date, i.description, i.created_by_name || i.created_by, i.amount]),
    [
      ['TOP SELLING ITEMS', 'Category', 'Qty Sold', 'Estimated Revenue (Rs.)', 'Est. Margin (Rs.)'],
      ...res.topItems.map(t => [t.itemName, t.category, t.qtySold, t.estimatedRevenue, t.estimatedProfit])
    ]
  );
}

// ============================================================================
// 1.7 BOTTLE STOCK, CRATES & INVENTORY VALUATION REPORT
// ============================================================================
export interface InventoryItemValuationRow extends BottleItem {
  retailValue: number;
  wholesaleValue: number;
  expectedProfit: number;
  stockStatus: 'out' | 'low' | 'healthy';
}

export interface InventoryValuationReportResult {
  items: InventoryItemValuationRow[];
  movements: StockTransaction[];
  totals: {
    totalSkus: number;
    totalUnitsInStock: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalRetailValue: number;
    totalWholesaleValue: number;
    expectedProfitValue: number;
  };
}

export function buildInventoryValuationReport(input: {
  bottleItems: BottleItem[];
  stockTransactions: StockTransaction[];
  stockStatusFilter?: 'all' | 'low' | 'out' | 'healthy';
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): InventoryValuationReportResult {
  const items: InventoryItemValuationRow[] = (input.bottleItems || [])
    .map(b => {
      const qty = Math.max(0, Number(b.total_stock || 0));
      const retail = Number(b.unit_price || 0);
      const wholesale = Number(b.commission_per_unit || 0);
      const retailValue = qty * retail;
      const wholesaleValue = qty * wholesale;
      const stockStatus: 'out' | 'low' | 'healthy' = qty <= 0 ? 'out' : qty <= 5 ? 'low' : 'healthy';
      return {
        ...b,
        retailValue,
        wholesaleValue,
        expectedProfit: retailValue - wholesaleValue,
        stockStatus
      };
    })
    .filter(r => (!input.stockStatusFilter || input.stockStatusFilter === 'all' ? true : r.stockStatus === input.stockStatusFilter))
    .filter(r => matchesSearch([r.item_name, r.category, r.stockStatus, r.total_stock], input.searchQuery || ''))
    .sort((a, b) => a.total_stock - b.total_stock || a.item_name.localeCompare(b.item_name));

  const movements = (input.stockTransactions || [])
    .filter(st => inDateRange((st.created_at || '').slice(0, 10), input.fromDate, input.toDate))
    .filter(st => matchesSearch([st.item_name, st.action_type, st.user_name, st.note], input.searchQuery || ''))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

  return {
    items,
    movements,
    totals: {
      totalSkus: items.length,
      totalUnitsInStock: items.reduce((s, i) => s + Math.max(0, i.total_stock || 0), 0),
      lowStockCount: items.filter(i => i.stockStatus === 'low').length,
      outOfStockCount: items.filter(i => i.stockStatus === 'out').length,
      totalRetailValue: items.reduce((s, i) => s + i.retailValue, 0),
      totalWholesaleValue: items.reduce((s, i) => s + i.wholesaleValue, 0),
      expectedProfitValue: items.reduce((s, i) => s + i.expectedProfit, 0)
    }
  };
}

export function buildInventoryValuationCsv(res: InventoryValuationReportResult): string {
  return toCsv(
    ['Item Name', 'Category', 'Status', 'Stock Qty', 'Retail Price', 'Wholesale Cost', 'Retail Value', 'Wholesale Value', 'Expected Profit'],
    res.items.map(i => [i.item_name, i.category, i.stockStatus.toUpperCase(), i.total_stock, i.unit_price, i.commission_per_unit, i.retailValue, i.wholesaleValue, i.expectedProfit]),
    [['TOTALS', `${res.totals.totalSkus} items`, `Low:${res.totals.lowStockCount} Out:${res.totals.outOfStockCount}`, res.totals.totalUnitsInStock, '', '', res.totals.totalRetailValue, res.totals.totalWholesaleValue, res.totals.expectedProfitValue]]
  );
}

// ============================================================================
// 1.8 ITEMS PRICE LIST & MARGIN SHEET REPORT
// ============================================================================
export interface PriceMarginRow extends BottleItem {
  perUnitMargin: number;
  marginPercent: number;
}

export interface PriceMarginReportResult {
  items: PriceMarginRow[];
  categories: string[];
  totals: {
    totalItems: number;
    avgMarginPercent: number;
  };
}

export function buildPriceMarginSheetReport(input: {
  bottleItems: BottleItem[];
  categoryFilter?: string;
  searchQuery?: string;
}): PriceMarginReportResult {
  const categories = Array.from(new Set((input.bottleItems || []).map(b => b.category || 'General'))).sort();
  const items: PriceMarginRow[] = (input.bottleItems || [])
    .filter(b => (!input.categoryFilter || input.categoryFilter === 'all' ? true : (b.category || 'General') === input.categoryFilter))
    .filter(b => matchesSearch([b.item_name, b.category, b.unit_price, b.commission_per_unit, b.salesman_price], input.searchQuery || ''))
    .map(b => {
      const retail = Number(b.unit_price || 0);
      const wholesale = Number(b.commission_per_unit || 0);
      const perUnitMargin = retail - wholesale;
      const marginPercent = retail > 0 ? round2((perUnitMargin / retail) * 100) : 0;
      return { ...b, perUnitMargin, marginPercent };
    })
    .sort((a, b) => (a.category || '').localeCompare(b.category || '') || a.item_name.localeCompare(b.item_name));

  const avgMarginPercent =
    items.length > 0 ? round2(items.reduce((s, i) => s + i.marginPercent, 0) / items.length) : 0;

  return { items, categories, totals: { totalItems: items.length, avgMarginPercent } };
}

export function buildPriceMarginSheetCsv(res: PriceMarginReportResult): string {
  return toCsv(
    ['Item Name', 'Category', 'Retail Price (Rs.)', 'Wholesale Cost (Rs.)', 'Salesman Rate (Rs.)', 'Margin / Unit (Rs.)', 'Margin (%)', 'Stock'],
    res.items.map(i => [i.item_name, i.category, i.unit_price, i.commission_per_unit, i.salesman_price, i.perUnitMargin, `${i.marginPercent}%`, i.total_stock])
  );
}

// ============================================================================
// 1.9 MONTHLY CASH, BACHAT & EXPENSE ANALYTICS REPORT
// ============================================================================
export interface MonthlyAnalyticsRow {
  month: string; // YYYY-MM
  shopCashIn: number;
  shopExpenses: number;
  backCashExpenses: number;
  totalExpenses: number;
  easyloadCommission: number;
  walletCommission: number;
  estimatedNetBachat: number;
  txCount: number;
}

export interface MonthlyAnalyticsReportResult {
  months: MonthlyAnalyticsRow[];
  availableYears: string[];
  totals: {
    shopCashIn: number;
    totalExpenses: number;
    easyloadCommission: number;
    walletCommission: number;
    estimatedNetBachat: number;
  };
}

export function buildMonthlyAnalyticsReport(input: {
  dailyTransactions: DailyTransaction[];
  backCashTransactions: BackCashTransaction[];
  easyloadRecords: Record<string, EasyloadRecord>;
  commissionConfig: EasyloadCommissionConfig;
  yearFilter?: string;
}): MonthlyAnalyticsReportResult {
  const yearsSet = new Set<string>([String(new Date().getFullYear())]);
  for (const t of input.dailyTransactions || []) {
    if (t.transaction_date && t.transaction_date.length >= 4) yearsSet.add(t.transaction_date.slice(0, 4));
  }
  for (const b of input.backCashTransactions || []) {
    if (b.transaction_date && b.transaction_date.length >= 4) yearsSet.add(b.transaction_date.slice(0, 4));
  }
  for (const [dateKey, rec] of Object.entries(input.easyloadRecords || {})) {
    const d = rec?.date_recorded || dateKey || '';
    if (d.length >= 4) yearsSet.add(d.slice(0, 4));
  }

  const monthMap = new Map<string, MonthlyAnalyticsRow>();
  const ensure = (month: string): MonthlyAnalyticsRow => {
    let row = monthMap.get(month);
    if (!row) {
      row = {
        month,
        shopCashIn: 0,
        shopExpenses: 0,
        backCashExpenses: 0,
        totalExpenses: 0,
        easyloadCommission: 0,
        walletCommission: 0,
        estimatedNetBachat: 0,
        txCount: 0
      };
      monthMap.set(month, row);
    }
    return row;
  };

  for (const tx of input.dailyTransactions || []) {
    const d = tx.transaction_date || '';
    if (d.length < 7) continue;
    const m = d.slice(0, 7);
    if (input.yearFilter && input.yearFilter !== 'all' && !m.startsWith(input.yearFilter)) continue;
    const row = ensure(m);
    row.txCount += 1;
    const amt = Number(tx.amount || 0);
    const isInternal = Boolean(tx.linked_transfer_id || tx.transfer_direction);
    if ((tx.type === 'in' || (tx.type === 'payment' && tx.party_type === 'customer')) && !isInternal) {
      row.shopCashIn += amt;
    } else if (tx.type === 'out' && !isInternal && !tx.extra_fields?.is_easyload_purchase && tx.party_type !== 'wholesaler') {
      row.shopExpenses += amt;
    }
  }

  for (const bx of input.backCashTransactions || []) {
    const d = bx.transaction_date || '';
    if (d.length < 7) continue;
    const m = d.slice(0, 7);
    if (input.yearFilter && input.yearFilter !== 'all' && !m.startsWith(input.yearFilter)) continue;
    const row = ensure(m);
    row.txCount += 1;
    const amt = Number(bx.amount || 0);
    if (bx.type === 'commission') {
      row.walletCommission += amt;
    } else if (bx.type === 'out' && !bx.linked_transfer_id && !bx.transfer_direction) {
      row.backCashExpenses += amt;
    }
  }

  for (const [dateKey, rec] of Object.entries(input.easyloadRecords || {})) {
    const d = rec.date_recorded || dateKey;
    if (d.length < 7) continue;
    const m = d.slice(0, 7);
    if (input.yearFilter && input.yearFilter !== 'all' && !m.startsWith(input.yearFilter)) continue;
    const row = ensure(m);
    const rates = resolveCommissionRatesForDate(input.commissionConfig, d);
    const jSale = calcNetSale(rec.jazz_opening || 0, rec.jazz_purchase || 0, rec.jazz_closing || 0);
    const tSale = calcNetSale(rec.telenor_opening || 0, rec.telenor_purchase || 0, rec.telenor_closing || 0);
    const zSale = calcNetSale(rec.zong_opening || 0, rec.zong_purchase || 0, rec.zong_closing || 0);
    const uSale = calcNetSale(rec.ufone_opening || 0, rec.ufone_purchase || 0, rec.ufone_closing || 0);
    row.easyloadCommission = round2(
      row.easyloadCommission +
        (jSale * rates.jazz) / 100 +
        (tSale * rates.telenor) / 100 +
        (zSale * rates.zong) / 100 +
        (uSale * rates.ufone) / 100
    );
  }

  const months = Array.from(monthMap.values())
    .map(r => {
      const totalExpenses = r.shopExpenses + r.backCashExpenses;
      const refRates = resolveCommissionRatesForDate(input.commissionConfig, `${r.month}-28`);
      const shopMargin = Math.round((r.shopCashIn * refRates.shopCash) / 100);
      const estimatedNetBachat = Math.round(shopMargin + r.easyloadCommission + r.walletCommission - totalExpenses);
      return { ...r, totalExpenses, estimatedNetBachat };
    })
    .sort((a, b) => b.month.localeCompare(a.month));

  return {
    months,
    availableYears: Array.from(yearsSet).sort().reverse(),
    totals: {
      shopCashIn: months.reduce((s, m) => s + m.shopCashIn, 0),
      totalExpenses: months.reduce((s, m) => s + m.totalExpenses, 0),
      easyloadCommission: round2(months.reduce((s, m) => s + m.easyloadCommission, 0)),
      walletCommission: months.reduce((s, m) => s + m.walletCommission, 0),
      estimatedNetBachat: months.reduce((s, m) => s + m.estimatedNetBachat, 0)
    }
  };
}

export function buildMonthlyAnalyticsCsv(res: MonthlyAnalyticsReportResult): string {
  return toCsv(
    ['Month', 'Shop Cash In', 'Shop Expense', 'Back Expense', 'Total Expense', 'EasyLoad Comm', 'Wallet Comm', 'Net Monthly Bachat', 'Tx Count'],
    res.months.map(m => [m.month, m.shopCashIn, m.shopExpenses, m.backCashExpenses, m.totalExpenses, m.easyloadCommission, m.walletCommission, m.estimatedNetBachat, m.txCount]),
    [['TOTALS', res.totals.shopCashIn, '', '', res.totals.totalExpenses, res.totals.easyloadCommission, res.totals.walletCommission, res.totals.estimatedNetBachat, '']]
  );
}

// ============================================================================
// 1.10 REMINDERS & RECOVERY FOLLOW-UP REPORT
// ============================================================================
export interface RemindersFollowUpReportResult {
  items: Array<ShopReminder & { isOverdue: boolean }>;
  totals: {
    total: number;
    pending: number;
    overdue: number;
    completed: number;
    incomplete: number;
  };
}

export function buildRemindersFollowUpReport(input: {
  reminders: ShopReminder[];
  statusFilter?: 'all' | 'pending' | 'overdue' | 'completed' | 'incomplete';
  typeFilter?: string;
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): RemindersFollowUpReportResult {
  const nowMs = Date.now();
  const base = (input.reminders || [])
    .map(r => ({
      ...r,
      isOverdue: r.status === 'pending' && Number(r.scheduled_at_ms || 0) < nowMs
    }))
    .filter(r => inDateRange(r.scheduled_date, input.fromDate, input.toDate))
    .filter(r => (!input.typeFilter || input.typeFilter === 'all' ? true : r.type === input.typeFilter))
    .filter(r =>
      matchesSearch(
        [r.message, r.type, r.target_user_name, r.created_by_name, r.response_remarks, r.scheduled_date],
        input.searchQuery || ''
      )
    );

  const items = base
    .filter(r => {
      if (!input.statusFilter || input.statusFilter === 'all') return true;
      if (input.statusFilter === 'overdue') return r.isOverdue;
      return r.status === input.statusFilter;
    })
    .sort((a, b) => Number(b.scheduled_at_ms || 0) - Number(a.scheduled_at_ms || 0));

  return {
    items,
    totals: {
      total: base.length,
      pending: base.filter(r => r.status === 'pending').length,
      overdue: base.filter(r => r.isOverdue).length,
      completed: base.filter(r => r.status === 'completed').length,
      incomplete: base.filter(r => r.status === 'incomplete').length
    }
  };
}

export function buildRemindersFollowUpCsv(res: RemindersFollowUpReportResult): string {
  return toCsv(
    ['Scheduled Date', 'Time', 'Type', 'Status', 'Target User', 'Created By', 'Message', 'Response Remarks'],
    res.items.map(r => [r.scheduled_date, r.scheduled_time_12h, r.type, r.isOverdue ? 'OVERDUE' : r.status.toUpperCase(), r.target_user_name, r.created_by_name, r.message, r.response_remarks || ''])
  );
}

// ============================================================================
// 1.11 AUDIT, EDIT HISTORY & DELETED LOGS REPORT
// ============================================================================
export interface AuditLogsReportResult {
  edits: EditHistoryRecord[];
  deletes: DeletedHistoryRecord[];
  totals: {
    editCount: number;
    deleteCount: number;
    totalDeletedValue: number;
  };
}

export function buildAuditLogsReport(input: {
  editHistory: EditHistoryRecord[];
  deletedHistory: DeletedHistoryRecord[];
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): AuditLogsReportResult {
  const edits = (input.editHistory || [])
    .filter(e => inDateRange(e.transaction_date || (e.edited_at || '').slice(0, 10), input.fromDate, input.toDate))
    .filter(e => matchesSearch([e.note, e.edited_by, e.source, e.old_amount, e.new_amount, e.edited_at], input.searchQuery || ''))
    .sort((a, b) => (b.edited_at || '').localeCompare(a.edited_at || ''));

  const deletes = (input.deletedHistory || [])
    .filter(d => inDateRange(d.transaction_date || (d.deleted_at || '').slice(0, 10), input.fromDate, input.toDate))
    .filter(d => matchesSearch([d.note, d.deleted_by, d.source, d.type, d.amount, d.deleted_at], input.searchQuery || ''))
    .sort((a, b) => (b.deleted_at || '').localeCompare(a.deleted_at || ''));

  return {
    edits,
    deletes,
    totals: {
      editCount: edits.length,
      deleteCount: deletes.length,
      totalDeletedValue: deletes.reduce((s, d) => s + Number(d.amount || 0), 0)
    }
  };
}

export function buildAuditLogsCsv(res: AuditLogsReportResult): string {
  return toCsv(
    ['Audit Kind', 'Source', 'Date / Timestamp', 'By', 'Details', 'Old / Amount', 'New Amount'],
    [
      ...res.edits.map(e => ['EDIT', e.source, e.edited_at, e.edited_by, e.note || '', e.old_amount, e.new_amount]),
      ...res.deletes.map(d => ['DELETED', d.source, d.deleted_at, d.deleted_by, d.note, d.amount, ''])
    ]
  );
}

// ============================================================================
// 1.12 STAFF ACTIVITY & COUNTER PERFORMANCE REPORT
// ============================================================================
export interface StaffPerformanceRow {
  userKey: string;
  userName: string;
  role: string;
  dailyTxCount: number;
  cashInHandled: number;
  recoveriesCollected: number;
  expensesRecorded: number;
  backCashCount: number;
  stockActionsCount: number;
  totalActions: number;
}

export interface StaffPerformanceReportResult {
  rows: StaffPerformanceRow[];
  totals: {
    staffCount: number;
    totalActions: number;
    totalCashHandled: number;
    totalRecoveries: number;
  };
}

export function buildStaffPerformanceReport(input: {
  staffAccounts: StaffAccount[];
  dailyTransactions: DailyTransaction[];
  backCashTransactions: BackCashTransaction[];
  stockTransactions: StockTransaction[];
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): StaffPerformanceReportResult {
  const map = new Map<string, StaffPerformanceRow>();
  const ensure = (rawKey: string, name: string, role: string): StaffPerformanceRow => {
    const key = rawKey.trim().toLowerCase() || 'admin';
    let row = map.get(key);
    if (!row) {
      row = {
        userKey: key,
        userName: name || rawKey || 'Admin',
        role: role || 'user',
        dailyTxCount: 0,
        cashInHandled: 0,
        recoveriesCollected: 0,
        expensesRecorded: 0,
        backCashCount: 0,
        stockActionsCount: 0,
        totalActions: 0
      };
      map.set(key, row);
    }
    return row;
  };

  for (const s of input.staffAccounts || []) {
    ensure(s.username || s.name, s.name || s.username, s.role || 'staff');
  }

  for (const tx of input.dailyTransactions || []) {
    if (!inDateRange(tx.transaction_date, input.fromDate, input.toDate)) continue;
    const key = String(
      tx.extra_fields?.expense_user_key ||
        (tx.created_by && tx.created_by.toLowerCase().startsWith('nh-') ? tx.created_by : '') ||
        tx.created_by_name ||
        tx.created_by ||
        'admin'
    );
    const name = tx.extra_fields?.expense_user_name || tx.created_by_name || tx.created_by || 'Admin';
    const row = ensure(key, name, tx.extra_fields?.expense_user_role || tx.created_by || 'user');
    row.dailyTxCount += 1;
    row.totalActions += 1;
    const amt = Number(tx.amount || 0);
    if ((tx.type === 'in' || tx.type === 'payment') && tx.party_type === 'customer') {
      row.recoveriesCollected += amt;
    } else if (tx.type === 'in') {
      row.cashInHandled += amt;
    }
    if (
      tx.type === 'out' &&
      !tx.linked_transfer_id &&
      !tx.extra_fields?.is_easyload_purchase &&
      (tx.extra_fields?.is_expense === true ||
        (tx.party_type !== 'wholesaler' && tx.party_type !== 'customer'))
    ) {
      row.expensesRecorded += amt;
    }
  }

  for (const bx of input.backCashTransactions || []) {
    if (!inDateRange(bx.transaction_date, input.fromDate, input.toDate)) continue;
    const key = String(
      bx.extra_fields?.expense_user_key ||
        (bx.created_by && bx.created_by.toLowerCase().startsWith('nh-') ? bx.created_by : '') ||
        bx.created_by_name ||
        bx.created_by ||
        'admin'
    );
    const row = ensure(key, bx.created_by_name || bx.created_by || 'Admin', bx.created_by_role || 'user');
    row.backCashCount += 1;
    row.totalActions += 1;
    if (bx.type === 'out' && !bx.linked_transfer_id) {
      row.expensesRecorded += Number(bx.amount || 0);
    }
  }

  for (const st of input.stockTransactions || []) {
    const d = (st.created_at || '').slice(0, 10);
    if (!inDateRange(d, input.fromDate, input.toDate)) continue;
    const row = ensure(st.user_name || 'admin', st.user_name || 'Admin', 'user');
    row.stockActionsCount += 1;
    row.totalActions += 1;
  }

  const rows = Array.from(map.values())
    .filter(r => matchesSearch([r.userName, r.userKey, r.role], input.searchQuery || ''))
    .sort((a, b) => b.totalActions - a.totalActions || b.cashInHandled - a.cashInHandled);

  return {
    rows,
    totals: {
      staffCount: rows.length,
      totalActions: rows.reduce((s, r) => s + r.totalActions, 0),
      totalCashHandled: rows.reduce((s, r) => s + r.cashInHandled, 0),
      totalRecoveries: rows.reduce((s, r) => s + r.recoveriesCollected, 0)
    }
  };
}

export function buildStaffPerformanceCsv(res: StaffPerformanceReportResult): string {
  return toCsv(
    ['Staff / User', 'Role', 'Daily Cash Entries', 'Cash In Handled', 'Recoveries Collected', 'Expenses Recorded', 'Back Cash Entries', 'Stock Updates', 'Total Activity'],
    res.rows.map(r => [r.userName, r.role, r.dailyTxCount, r.cashInHandled, r.recoveriesCollected, r.expensesRecorded, r.backCashCount, r.stockActionsCount, r.totalActions]),
    [['TOTALS', `${res.totals.staffCount} users`, '', res.totals.totalCashHandled, res.totals.totalRecoveries, '', '', '', res.totals.totalActions]]
  );
}

// ============================================================================
// 1.13 GOOGLE DRIVE RECEIPT VAULT LOG REPORT (0 EXTRA API CALLS)
// ============================================================================
export interface DriveVaultCategorySummary {
  category: string;
  count: number;
  totalAmount: number;
}

export interface DriveVaultLogReportResult {
  receipts: DriveReceiptRecord[];
  categorySummary: DriveVaultCategorySummary[];
  totals: {
    totalFiles: number;
    totalAmount: number;
    totalSizeBytes: number;
  };
}

export function buildDriveVaultLogReport(input: {
  receipts: DriveReceiptRecord[];
  categoryFilter?: string;
  fromDate?: string;
  toDate?: string;
  searchQuery?: string;
}): DriveVaultLogReportResult {
  const receipts = (input.receipts || [])
    .filter(r => inDateRange(r.transactionDate, input.fromDate, input.toDate))
    .filter(r => (!input.categoryFilter || input.categoryFilter === 'all' ? true : r.category === input.categoryFilter))
    .filter(r =>
      matchesSearch(
        [r.title, r.category, r.loanBankName, r.referenceNote, r.uploadedByName, r.fileName, r.amount, r.transactionDate],
        input.searchQuery || ''
      )
    )
    .sort((a, b) => (b.transactionDate || '').localeCompare(a.transactionDate || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

  const catMap = new Map<string, DriveVaultCategorySummary>();
  for (const r of receipts) {
    const key = r.category === 'loan_repayment' && r.loanBankName ? `loan_repayment (${r.loanBankName})` : r.category;
    const row = catMap.get(key) || { category: key, count: 0, totalAmount: 0 };
    row.count += 1;
    row.totalAmount += Number(r.amount || 0);
    catMap.set(key, row);
  }

  return {
    receipts,
    categorySummary: Array.from(catMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
    totals: {
      totalFiles: receipts.length,
      totalAmount: receipts.reduce((s, r) => s + Number(r.amount || 0), 0),
      totalSizeBytes: receipts.reduce((s, r) => s + Number(r.sizeBytes || 0), 0)
    }
  };
}

export function buildDriveVaultLogCsv(res: DriveVaultLogReportResult): string {
  return toCsv(
    ['Date', 'Title', 'Category', 'Bank / Sub-Category', 'Amount (Rs.)', 'Uploaded By', 'Drive Email', 'File Name'],
    res.receipts.map(r => [r.transactionDate, r.title, r.category, r.loanBankName || '', r.amount, r.uploadedByName, r.uploaderDriveEmail, r.fileName]),
    [['TOTALS', `${res.totals.totalFiles} files`, '', '', res.totals.totalAmount, '', '', '']]
  );
}
