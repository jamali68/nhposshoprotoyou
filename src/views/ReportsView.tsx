/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  FileBarChart2,
  Printer,
  RotateCcw,
  Search,
  Smartphone
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import {
  EASYLOAD_NETWORKS,
  EasyloadNetwork,
  buildEasyloadPurchaseCsv,
  buildEasyloadPurchaseReport
} from '../core/easyloadPurchaseEngine';

type ReportTabId = 'easyload_purchase';
type DatePreset = 'all' | 'today' | '7d' | 'month' | 'last_month' | 'custom';
type TableMode = 'detailed' | 'date_wise';

const NETWORK_META: Record<
  EasyloadNetwork,
  { label: string; textClass: string; bgClass: string; borderClass: string }
> = {
  jazz: {
    label: 'JAZZ',
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-200'
  },
  telenor: {
    label: 'TELENOR',
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50',
    borderClass: 'border-blue-200'
  },
  zong: {
    label: 'ZONG',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200'
  },
  ufone: {
    label: 'UFONE',
    textClass: 'text-orange-700',
    bgClass: 'bg-orange-50',
    borderClass: 'border-orange-200'
  }
};

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDateRangeForPreset(preset: DatePreset): { from: string; to: string } {
  const today = new Date();
  const todayStr = formatLocalDate(today);

  if (preset === 'today') {
    return { from: todayStr, to: todayStr };
  }
  if (preset === '7d') {
    const start = new Date(today.getTime());
    start.setDate(start.getDate() - 6);
    return { from: formatLocalDate(start), to: todayStr };
  }
  if (preset === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from: formatLocalDate(start), to: todayStr };
  }
  if (preset === 'last_month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { from: formatLocalDate(start), to: formatLocalDate(end) };
  }
  return { from: '', to: '' };
}

function formatRs(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `Rs. ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

export const ReportsView: React.FC = () => {
  const {
    currentShop,
    currentUser,
    dailyTransactions,
    easyloadRecords,
    easyloadCommissionConfig,
    setActiveView
  } = usePOS();

  const [activeReportTab, setActiveReportTab] = useState<ReportTabId>('easyload_purchase');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [networkFilter, setNetworkFilter] = useState<'all' | EasyloadNetwork>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tableMode, setTableMode] = useState<TableMode>('detailed');

  const handlePresetClick = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset !== 'custom') {
      const range = getDateRangeForPreset(preset);
      setFromDate(range.from);
      setToDate(range.to);
    }
  };

  const handleResetFilters = () => {
    setDatePreset('all');
    setFromDate('');
    setToDate('');
    setNetworkFilter('all');
    setSearchQuery('');
  };

  const report = useMemo(
    () =>
      buildEasyloadPurchaseReport({
        dailyTransactions,
        easyloadRecords,
        commissionConfig: easyloadCommissionConfig,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        networkFilter,
        searchQuery
      }),
    [
      dailyTransactions,
      easyloadRecords,
      easyloadCommissionConfig,
      fromDate,
      toDate,
      networkFilter,
      searchQuery
    ]
  );

  const dateRateLabels = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const entry of report.entries) {
      let set = map.get(entry.date);
      if (!set) {
        set = new Set<number>();
        map.set(entry.date, set);
      }
      set.add(entry.commissionPercent);
    }
    const labels: Record<string, string> = {};
    map.forEach((rates, date) => {
      const sorted = Array.from(rates).sort((a, b) => a - b);
      labels[date] =
        sorted.length === 1 ? `${sorted[0]}%` : `${sorted[0]}%–${sorted[sorted.length - 1]}%`;
    });
    return labels;
  }, [report.entries]);

  const hasActiveFilters =
    datePreset !== 'all' || Boolean(fromDate) || Boolean(toDate) || networkFilter !== 'all' || Boolean(searchQuery.trim());

  const handleExportCsv = () => {
    if (report.entries.length === 0) return;
    const csv = buildEasyloadPurchaseCsv(report.entries);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = formatLocalDate(new Date());
    link.href = url;
    link.download = `easyload-purchase-report-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const shopTitle = currentShop?.shop_name || currentUser?.shopName || 'NH POS Shop';

  return (
    <div className="space-y-4 pb-16">
      {/* Top Bar */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveView('dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer print:hidden"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FileBarChart2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  Reports Center (رپورٹس سینٹر)
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {shopTitle} · Complete date-wise &amp; network-wise business reports
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              disabled={report.entries.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={report.entries.length === 0}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Central Report Directory Tabs (Extensible Hub for All Shop Reports) */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 overflow-x-auto print:hidden">
          <button
            type="button"
            onClick={() => setActiveReportTab('easyload_purchase')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
              activeReportTab === 'easyload_purchase'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>EasyLoad Purchase Report (ایزی لوڈ خریداری)</span>
          </button>
        </div>
      </section>

      {/* EasyLoad Purchase Report */}
      {activeReportTab === 'easyload_purchase' && (
        <>
          {/* Filters Panel */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 print:hidden">
            {/* Quick Date Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {(
                  [
                    { id: 'all', label: 'All Dates' },
                    { id: 'today', label: 'Today' },
                    { id: '7d', label: 'Last 7 Days' },
                    { id: 'month', label: 'This Month' },
                    { id: 'last_month', label: 'Last Month' }
                  ] as const
                ).map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetClick(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      datePreset === p.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* Custom Date Range + Search */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mb-1">
                  <Calendar className="w-3 h-3" />
                  <span>From Date</span>
                </span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => {
                    setFromDate(e.target.value);
                    setDatePreset('custom');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-mono text-slate-800 focus:outline-none focus:border-emerald-500"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mb-1">
                  <Calendar className="w-3 h-3" />
                  <span>To Date</span>
                </span>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => {
                    setToDate(e.target.value);
                    setDatePreset('custom');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-mono text-slate-800 focus:outline-none focus:border-emerald-500"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mb-1">
                  <Search className="w-3 h-3" />
                  <span>Search Note / Staff / Amount</span>
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Jazz, note, date, staff..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            {/* Network Segmented Filter + View Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setNetworkFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    networkFilter === 'all'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  All Networks
                </button>
                {EASYLOAD_NETWORKS.map(net => {
                  const meta = NETWORK_META[net];
                  const active = networkFilter === net;
                  return (
                    <button
                      key={net}
                      type="button"
                      onClick={() => setNetworkFilter(net)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? `${meta.bgClass} ${meta.textClass} ${meta.borderClass}`
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setTableMode('detailed')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    tableMode === 'detailed'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Detailed Entries
                </button>
                <button
                  type="button"
                  onClick={() => setTableMode('date_wise')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    tableMode === 'date_wise'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Date-Wise Totals
                </button>
              </div>
            </div>
          </section>

          {/* Grand Summary Metrics Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Total Cash Paid (نقد ادا)
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatRs(report.grandTotals.totalPaid)}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                SIM Balance Received (کل لوڈ)
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {formatRs(report.grandTotals.totalReceived)}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Commission Earned ({report.grandTotals.rateSummaryLabel})
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
                {formatRs(report.grandTotals.totalCommission)}
              </div>
              {report.grandTotals.hasMixedRates && (
                <div className="text-[10.5px] font-mono text-slate-400 mt-0.5">
                  Avg {report.grandTotals.effectiveCommissionPercent}%
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Entries / Active Days
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {report.grandTotals.totalEntries}{' '}
                <span className="text-xs font-sans font-medium text-slate-500">
                  / {report.grandTotals.activeDays}d
                </span>
              </div>
            </div>
          </section>

          {/* 4-Network Breakdown Table Strip */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Network-Wise Breakdown (نیٹ ورک کے مطابق خریداری)
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                {fromDate || toDate ? `${fromDate || 'Start'} → ${toDate || 'Today'}` : 'All Dates'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              {EASYLOAD_NETWORKS.map(net => {
                const meta = NETWORK_META[net];
                const tot = report.networkTotals[net];
                return (
                  <div key={net} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-bold ${meta.textClass}`}>
                        {meta.label}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {tot.count}x
                      </span>
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {formatRs(tot.received)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 flex items-center justify-between">
                      <span>Paid: {formatRs(tot.paid)}</span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-emerald-700">
                      Comm: +{formatRs(tot.commission)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Data Grid Section */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {tableMode === 'detailed'
                  ? `EasyLoad Purchase History (${report.entries.length})`
                  : `Date-Wise Purchase Summary (${report.dateSummaries.length} days)`}
              </h2>
              <span className="text-[11px] text-slate-500">
                {tableMode === 'detailed'
                  ? 'Har purchase entry ki mukammal detail'
                  : 'Har tareekh ka network-wise total'}
              </span>
            </div>

            {report.entries.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700">
                  {hasActiveFilters
                    ? 'Is filter ya date range mein koi EasyLoad purchase entry nahi mili.'
                    : 'Abhi tak koi EasyLoad purchase entry record nahi hui.'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Daily Cash Book mein ja kar EasyLoad Purchase darj karein — har entry ki date-wise aur network-wise report yahan automatically show hogi.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      Reset Filters
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveView('daily_cash')}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      Open Daily Cash Book
                    </button>
                  )}
                </div>
              </div>
            ) : tableMode === 'detailed' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3.5 whitespace-nowrap">Date</th>
                      <th className="py-2.5 px-3.5 whitespace-nowrap">Network</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Rate (%)</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Cash Paid</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">SIM Received</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Comm (Rs)</th>
                      <th className="py-2.5 px-3.5">Note</th>
                      <th className="py-2.5 px-3.5 whitespace-nowrap">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {report.entries.map(row => {
                      const meta = NETWORK_META[row.network];
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <span className={`font-bold ${meta.textClass}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums text-slate-600 whitespace-nowrap">
                            {row.commissionPercent}%
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                            {formatRs(row.paidAmount)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                            {formatRs(row.simBalanceReceived)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                            +{formatRs(row.commissionEarned)}
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-600 max-w-[200px] truncate" title={row.note || '-'}>
                            {row.note || '—'}
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-500 whitespace-nowrap">
                            {row.createdBy}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200 text-xs font-bold text-slate-900">
                      <td className="py-2.5 px-3.5" colSpan={3}>
                        Total ({report.grandTotals.totalEntries}) · {report.grandTotals.rateSummaryLabel}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatRs(report.grandTotals.totalPaid)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                        {formatRs(report.grandTotals.totalReceived)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                        +{formatRs(report.grandTotals.totalCommission)}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3.5 whitespace-nowrap">Date</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap text-amber-700">Jazz</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap text-blue-700">Telenor</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap text-emerald-700">Zong</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap text-orange-700">Ufone</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Cash Paid</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Total Load</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Rate (%)</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Comm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {report.dateSummaries.map(day => (
                      <tr key={day.date} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3.5 font-mono font-semibold tabular-nums text-slate-800 whitespace-nowrap">
                          {day.date}
                          <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                            ({day.count})
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {day.jazz > 0 ? formatRs(day.jazz) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {day.telenor > 0 ? formatRs(day.telenor) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {day.zong > 0 ? formatRs(day.zong) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {day.ufone > 0 ? formatRs(day.ufone) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatRs(day.totalPaid)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                          {formatRs(day.totalReceived)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums text-slate-600 whitespace-nowrap">
                          {dateRateLabels[day.date] || report.grandTotals.rateSummaryLabel}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                          +{formatRs(day.totalCommission)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
