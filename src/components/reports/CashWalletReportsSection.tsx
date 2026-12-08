/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ArrowDownUp,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  Signal,
  TrendingUp,
  Wallet
} from 'lucide-react';
import type {
  BackCashWalletReportResult,
  DailyCashBookReportResult,
  EasyloadDailySaleReportResult,
  MonthlyAnalyticsReportResult
} from '../../core/allModulesReportsEngine';
import { EASYLOAD_NETWORKS, EasyloadNetwork } from '../../core/easyloadPurchaseEngine';

function formatRs(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `Rs. ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

const NET_COLORS: Record<EasyloadNetwork, { label: string; text: string; bg: string; border: string }> = {
  jazz: { label: 'JAZZ', text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200' },
  telenor: { label: 'TELENOR', text: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200' },
  zong: { label: 'ZONG', text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200' },
  ufone: { label: 'UFONE', text: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-200' }
};

// ============================================================================
// 1.1 DAILY CASH BOOK (ROZNAMCHA) REPORT VIEW
// ============================================================================
interface DailyCashBookSectionProps {
  report: DailyCashBookReportResult;
  txTypeFilter: string;
  onTxTypeFilterChange: (val: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export const DailyCashBookSection: React.FC<DailyCashBookSectionProps> = ({
  report,
  txTypeFilter,
  onTxTypeFilterChange,
  onResetFilters,
  hasActiveFilters
}) => {
  const [tableMode, setTableMode] = useState<'detailed' | 'date_wise'>('detailed');

  return (
    <div className="space-y-4">
      {/* Sub-filters & mode toggle */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: 'All Types' },
              { id: 'opening', label: 'Opening' },
              { id: 'in', label: 'Cash In' },
              { id: 'payment', label: 'Khata Payments' },
              { id: 'out', label: 'Cash Out / Expense' },
              { id: 'shift_closing', label: 'Shift Closing' }
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onTxTypeFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                txTypeFilter === opt.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setTableMode('detailed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              tableMode === 'detailed' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Detailed ({report.entries.length})
          </button>
          <button
            type="button"
            onClick={() => setTableMode('date_wise')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              tableMode === 'date_wise' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Date-Wise ({report.dateRows.length})
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-3">
          <div className="text-[11px] font-semibold text-slate-500">Opening Balance</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
            {formatRs(report.totals.opening)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3">
          <div className="text-[11px] font-semibold text-emerald-700">Counter Cash In</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
            {formatRs(report.totals.cashIn)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 p-3">
          <div className="text-[11px] font-semibold text-blue-700">Customer Wasooli</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-blue-700 mt-0.5">
            {formatRs(report.totals.customerRecovery)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-3">
          <div className="text-[11px] font-semibold text-amber-700">Wholesaler Paid</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-700 mt-0.5">
            {formatRs(report.totals.wholesalerPayment)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-3">
          <div className="text-[11px] font-semibold text-rose-700">Cash Out / Exp</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-rose-700 mt-0.5">
            {formatRs(report.totals.expensesAndOut)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3">
          <div className="text-[11px] font-semibold text-slate-300">Net Cash Flow</div>
          <div
            className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 ${
              report.totals.netCashFlow >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {formatRs(report.totals.netCashFlow)}
          </div>
        </div>
      </section>

      {/* Table */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>
              {tableMode === 'detailed'
                ? `Daily Cash Book Entries (${report.entries.length})`
                : `Date-Wise Roznamcha Summary (${report.dateRows.length} days)`}
            </span>
          </h2>
          <span className="text-[11px] font-mono text-slate-500">
            Shift Closings: {formatRs(report.totals.shiftClosing)}
          </span>
        </div>

        {report.entries.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-700">
              No Daily Cash Book transactions found for the active filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : tableMode === 'detailed' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Type</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">By</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.entries.map(tx => {
                  const isCustomerRecovery =
                    (tx.type === 'in' || tx.type === 'payment') && tx.party_type === 'customer';
                  const isWholesalerOut =
                    (tx.type === 'out' || tx.type === 'payment') && tx.party_type === 'wholesaler';
                  const isBillAdd = tx.type === 'bill_add';
                  const isOut = !isBillAdd && (tx.type === 'out' || isWholesalerOut);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {tx.transaction_date}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            isCustomerRecovery
                              ? 'bg-blue-100 text-blue-800'
                              : isWholesalerOut
                              ? 'bg-amber-100 text-amber-800'
                              : tx.type === 'in'
                              ? 'bg-emerald-100 text-emerald-800'
                              : isOut
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {tx.type}
                          {tx.party_type && tx.party_type !== 'none' ? ` · ${tx.party_type}` : ''}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-xs break-words">
                        {tx.description || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {tx.created_by_name || tx.created_by || 'Admin'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          isBillAdd
                            ? 'text-slate-600'
                            : isOut
                            ? 'text-rose-700'
                            : isCustomerRecovery
                            ? 'text-blue-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isOut ? '−' : ''}
                        {formatRs(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Opening</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Cash In</th>
                  <th className="py-2.5 px-3 text-right text-blue-700">Recovery</th>
                  <th className="py-2.5 px-3 text-right text-amber-700">Wholesaler</th>
                  <th className="py-2.5 px-3 text-right text-rose-700">Out / Exp</th>
                  <th className="py-2.5 px-3 text-right">Net Flow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {report.dateRows.map(d => (
                  <tr key={d.date} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                      {d.date}{' '}
                      <span className="text-[10px] font-normal text-slate-400">({d.count})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{formatRs(d.opening)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                      {formatRs(d.cashIn)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-blue-700">
                      {formatRs(d.customerRecovery)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-700">
                      {formatRs(d.wholesalerPayment)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-rose-700">
                      {formatRs(d.expensesAndOut)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        d.netCashFlow >= 0 ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {formatRs(d.netCashFlow)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 1.2 BACK CASH & JAZZCASH / WALLET REPORT VIEW
// ============================================================================
interface BackCashWalletSectionProps {
  report: BackCashWalletReportResult;
  typeFilter: string;
  onTypeFilterChange: (val: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export const BackCashWalletSection: React.FC<BackCashWalletSectionProps> = ({
  report,
  typeFilter,
  onTypeFilterChange,
  onResetFilters,
  hasActiveFilters
}) => {
  const [tableMode, setTableMode] = useState<'detailed' | 'date_wise'>('detailed');

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: 'All Types' },
              { id: 'receiving', label: 'Receiving' },
              { id: 'out', label: 'Sending / Out' },
              { id: 'commission', label: 'Commission' },
              { id: 'transfer_from_shop', label: 'From Shop' },
              { id: 'transfer_to_shop', label: 'To Shop' },
              { id: 'closing', label: 'Closing' },
              { id: 'closing_minus', label: 'Closing Minus' }
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onTypeFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                typeFilter === opt.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setTableMode('detailed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              tableMode === 'detailed' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Detailed ({report.entries.length})
          </button>
          <button
            type="button"
            onClick={() => setTableMode('date_wise')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              tableMode === 'date_wise' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Date-Wise ({report.dateRows.length})
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-white rounded-2xl border border-emerald-200 p-3">
          <div className="text-[11px] font-semibold text-emerald-700">Receiving</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
            {formatRs(report.totals.receiving)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-3">
          <div className="text-[11px] font-semibold text-rose-700">Out / Sending</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-rose-700 mt-0.5">
            {formatRs(report.totals.outAndSending)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-3">
          <div className="text-[11px] font-semibold text-amber-700">Wallet Commission</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-700 mt-0.5">
            +{formatRs(report.totals.commission)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 p-3">
          <div className="text-[11px] font-semibold text-blue-700">From Shop</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-blue-700 mt-0.5">
            {formatRs(report.totals.transferFromShop)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-indigo-200 p-3">
          <div className="text-[11px] font-semibold text-indigo-700">To Shop</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-indigo-700 mt-0.5">
            {formatRs(report.totals.transferToShop)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3">
          <div className="text-[11px] font-semibold text-slate-300">Net Closing Notes</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-300 mt-0.5">
            {formatRs(report.totals.netClosing)}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <span>
              {tableMode === 'detailed'
                ? `Back Cash & Wallet Entries (${report.entries.length})`
                : `Date-Wise Back Cash Summary (${report.dateRows.length} days)`}
            </span>
          </h2>
          <span className="text-[11px] font-mono text-slate-500">
            Closing: {formatRs(report.totals.closing)} · Minus: {formatRs(report.totals.closingMinus)}
          </span>
        </div>

        {report.entries.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-700">
              No Back Cash / Wallet records match the selected filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : tableMode === 'detailed' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Type</th>
                  <th className="py-2.5 px-3">Note / Details</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">User</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.entries.map(tx => {
                  const isOut =
                    tx.type === 'out' || tx.type === 'transfer_to_shop' || tx.type === 'closing_minus';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {tx.transaction_date}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            tx.type === 'receiving' || tx.type === 'transfer_from_shop'
                              ? 'bg-emerald-100 text-emerald-800'
                              : tx.type === 'commission'
                              ? 'bg-amber-100 text-amber-800'
                              : isOut
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {tx.type.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-xs break-words">
                        {tx.note || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {tx.created_by_name || tx.created_by || 'Admin'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          isOut ? 'text-rose-700' : 'text-blue-700'
                        }`}
                      >
                        {isOut ? '−' : ''}
                        {formatRs(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Receiving</th>
                  <th className="py-2.5 px-3 text-right text-rose-700">Out / Sending</th>
                  <th className="py-2.5 px-3 text-right text-amber-700">Comm</th>
                  <th className="py-2.5 px-3 text-right text-blue-700">From Shop</th>
                  <th className="py-2.5 px-3 text-right text-indigo-700">To Shop</th>
                  <th className="py-2.5 px-3 text-right">Net Wallet Flow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {report.dateRows.map(d => (
                  <tr key={d.date} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                      {d.date}{' '}
                      <span className="text-[10px] font-normal text-slate-400">({d.count})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-700">{formatRs(d.receiving)}</td>
                    <td className="py-2.5 px-3 text-right text-rose-700">{formatRs(d.outAndSending)}</td>
                    <td className="py-2.5 px-3 text-right text-amber-700">{formatRs(d.commission)}</td>
                    <td className="py-2.5 px-3 text-right text-blue-700">
                      {formatRs(d.transferFromShop)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-indigo-700">
                      {formatRs(d.transferToShop)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        d.netWalletFlow >= 0 ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {formatRs(d.netWalletFlow)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 1.3 EASYLOAD DAILY SALE & COMMISSION REPORT VIEW
// ============================================================================
interface EasyloadDailySaleSectionProps {
  report: EasyloadDailySaleReportResult;
  networkFilter: 'all' | EasyloadNetwork;
  onNetworkFilterChange: (val: 'all' | EasyloadNetwork) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export const EasyloadDailySaleSection: React.FC<EasyloadDailySaleSectionProps> = ({
  report,
  networkFilter,
  onNetworkFilterChange,
  onResetFilters,
  hasActiveFilters
}) => {
  return (
    <div className="space-y-4">
      {/* Network Filter */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-1.5 overflow-x-auto print:hidden">
        <button
          type="button"
          onClick={() => onNetworkFilterChange('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
            networkFilter === 'all'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          All Networks
        </button>
        {EASYLOAD_NETWORKS.map(net => {
          const m = NET_COLORS[net];
          return (
            <button
              key={net}
              type="button"
              onClick={() => onNetworkFilterChange(net)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                networkFilter === net
                  ? `${m.bg} ${m.text} ${m.border}`
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </section>

      {/* Top KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Total Net Load Sale</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-800 mt-1">
            {formatRs(report.totals.totalSale)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Total Load Purchase</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatRs(report.totals.totalPurchase)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-3.5">
          <div className="text-[11px] font-semibold text-amber-700">Commission Earned</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
            +{formatRs(report.totals.totalCommission)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5">
          <div className="text-[11px] font-semibold text-slate-300">Recorded Closing Days</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-white mt-1">
            {report.totals.activeDays} days
          </div>
        </div>
      </section>

      {/* 4-Network Breakdown Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {EASYLOAD_NETWORKS.map(net => {
          const m = NET_COLORS[net];
          const nt = report.networkTotals[net];
          return (
            <div key={net} className={`rounded-2xl border ${m.border} ${m.bg} p-3.5 space-y-1`}>
              <div className={`text-xs font-black ${m.text}`}>{m.label}</div>
              <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                Sale: {formatRs(nt.sale)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-600">
                Purchase: {formatRs(nt.purchase)}
              </div>
              <div className="text-[11px] font-mono font-bold tabular-nums text-emerald-700">
                Comm: +{formatRs(nt.commission)}
              </div>
            </div>
          );
        })}
      </section>

      {/* Date-wise Ledger Table */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <Signal className="w-4 h-4 text-emerald-600" />
            <span>EasyLoad Daily Sale &amp; Commission Ledger ({report.rows.length} days)</span>
          </h2>
          <span className="text-[11px] text-slate-500">Formula: Opening + Purchase − Closing</span>
        </div>

        {report.rows.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-700">
              No EasyLoad closing records found in this date range.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right text-amber-700">Jazz Sale</th>
                  <th className="py-2.5 px-3 text-right text-blue-700">Telenor Sale</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Zong Sale</th>
                  <th className="py-2.5 px-3 text-right text-orange-700">Ufone Sale</th>
                  <th className="py-2.5 px-3 text-right">Purchase</th>
                  <th className="py-2.5 px-3 text-right font-black text-slate-900">Net Sale</th>
                  <th className="py-2.5 px-3 text-right text-amber-700">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {report.rows.map(r => (
                  <tr key={r.date} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">{r.date}</td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      <div>{formatRs(r.jazzSale)}</div>
                      <div className="text-[10px] text-slate-400">
                        O:{r.jazzDetails.open} P:{r.jazzDetails.purchase} C:{r.jazzDetails.close}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      <div>{formatRs(r.telenorSale)}</div>
                      <div className="text-[10px] text-slate-400">
                        O:{r.telenorDetails.open} P:{r.telenorDetails.purchase} C:{r.telenorDetails.close}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      <div>{formatRs(r.zongSale)}</div>
                      <div className="text-[10px] text-slate-400">
                        O:{r.zongDetails.open} P:{r.zongDetails.purchase} C:{r.zongDetails.close}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      <div>{formatRs(r.ufoneSale)}</div>
                      <div className="text-[10px] text-slate-400">
                        O:{r.ufoneDetails.open} P:{r.ufoneDetails.purchase} C:{r.ufoneDetails.close}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{formatRs(r.totalPurchase)}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                      {formatRs(r.totalSale)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-700">
                      +{formatRs(r.totalCommission)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 1.9 MONTHLY CASH, BACHAT & EXPENSE ANALYTICS REPORT VIEW (OWNER ONLY)
// ============================================================================
interface MonthlyAnalyticsSectionProps {
  report: MonthlyAnalyticsReportResult;
  yearFilter: string;
  onYearFilterChange: (val: string) => void;
}

export const MonthlyAnalyticsSection: React.FC<MonthlyAnalyticsSectionProps> = ({
  report,
  yearFilter,
  onYearFilterChange
}) => {
  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <Calendar className="w-4 h-4 text-indigo-600" />
          <span>Select Year:</span>
          <select
            value={yearFilter}
            onChange={e => onYearFilterChange(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
          >
            <option value="all">All Years ({report.months.length} months)</option>
            {report.availableYears.map(y => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">
          Owner / Admin Analytics
        </span>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Shop Cash In</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-800 mt-1">
            {formatRs(report.totals.shopCashIn)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-3.5">
          <div className="text-[11px] font-semibold text-rose-700">Total Expenses</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-rose-700 mt-1">
            {formatRs(report.totals.totalExpenses)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-3.5">
          <div className="text-[11px] font-semibold text-amber-700">EasyLoad Comm</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-700 mt-1">
            +{formatRs(report.totals.easyloadCommission)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 p-3.5">
          <div className="text-[11px] font-semibold text-blue-700">Wallet Comm</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-blue-700 mt-1">
            +{formatRs(report.totals.walletCommission)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-emerald-400" />
            <span>Est. Net Bachat</span>
          </div>
          <div
            className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-1 ${
              report.totals.estimatedNetBachat >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {formatRs(report.totals.estimatedNetBachat)}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600" />
            <span>Month-by-Month Cash, Expense &amp; Net Bachat Comparison</span>
          </h2>
          <span className="text-[11px] font-mono text-slate-500">{report.months.length} months</span>
        </div>

        {report.months.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No monthly transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Month</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Shop Cash In</th>
                  <th className="py-2.5 px-3 text-right text-rose-700">Shop Exp</th>
                  <th className="py-2.5 px-3 text-right text-rose-700">Back Exp</th>
                  <th className="py-2.5 px-3 text-right text-rose-800">Total Exp</th>
                  <th className="py-2.5 px-3 text-right text-amber-700">Load Comm</th>
                  <th className="py-2.5 px-3 text-right text-blue-700">Wallet Comm</th>
                  <th className="py-2.5 px-3 text-right font-black text-slate-900">Net Bachat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {report.months.map(m => (
                  <tr key={m.month} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                      {m.month}{' '}
                      <span className="text-[10px] font-normal text-slate-400">({m.txCount})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                      {formatRs(m.shopCashIn)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-rose-600">{formatRs(m.shopExpenses)}</td>
                    <td className="py-2.5 px-3 text-right text-rose-600">
                      {formatRs(m.backCashExpenses)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">
                      {formatRs(m.totalExpenses)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-700">
                      +{formatRs(m.easyloadCommission)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-blue-700">
                      +{formatRs(m.walletCommission)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-black ${
                        m.estimatedNetBachat >= 0 ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {formatRs(m.estimatedNetBachat)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

// unused icons suppress guard
void ArrowDownUp;
void Wallet;
