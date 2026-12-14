/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Building2,
  Calendar,
  Layers,
  Receipt,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet
} from 'lucide-react';
import {
  ExpenseAccountCategory,
  ExpenseIncomeReportResult
} from '../core/expenseReportEngine';

type DatePreset = 'all' | 'today' | '7d' | 'month' | 'last_month' | 'custom';
type ReportSubView = 'overview' | 'shop_buttons' | 'users' | 'types' | 'date_wise' | 'detailed';

interface ExpenseIncomeReportSectionProps {
  report: ExpenseIncomeReportResult;
  datePreset: DatePreset;
  fromDate: string;
  toDate: string;
  accountFilter: 'all' | ExpenseAccountCategory;
  userFilter: string;
  expenseTypeFilter: string;
  searchQuery: string;
  isStoreAdmin: boolean;
  currentUserLabel?: string;
  onPresetClick: (preset: DatePreset) => void;
  onFromDateChange: (val: string) => void;
  onToDateChange: (val: string) => void;
  onAccountFilterChange: (val: 'all' | ExpenseAccountCategory) => void;
  onUserFilterChange: (val: string) => void;
  onExpenseTypeFilterChange: (val: string) => void;
  onSearchQueryChange: (val: string) => void;
  onResetFilters: () => void;
}

function formatRs(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `Rs. ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

export const ExpenseIncomeReportSection: React.FC<ExpenseIncomeReportSectionProps> = ({
  report,
  datePreset,
  fromDate,
  toDate,
  accountFilter,
  userFilter,
  expenseTypeFilter,
  searchQuery,
  isStoreAdmin,
  currentUserLabel,
  onPresetClick,
  onFromDateChange,
  onToDateChange,
  onAccountFilterChange,
  onUserFilterChange,
  onExpenseTypeFilterChange,
  onSearchQueryChange,
  onResetFilters
}) => {
  const [subView, setSubView] = useState<ReportSubView>('overview');

  const hasFilters =
    datePreset !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    accountFilter !== 'all' ||
    (isStoreAdmin && userFilter !== 'all') ||
    expenseTypeFilter !== 'all' ||
    Boolean(searchQuery.trim());

  return (
    <div className="space-y-4">
      {/* Filters Bar */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 print:hidden">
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
                onClick={() => onPresetClick(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  datePreset === p.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Account Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500">Account Category:</span>
          {(
            [
              { id: 'all', label: 'Merged (Shop + Back Cash)' },
              { id: 'shop_cash', label: 'Shop Cash Only' },
              { id: 'back_cash', label: 'Back Cash Only' }
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onAccountFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                accountFilter === opt.id
                  ? opt.id === 'shop_cash'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : opt.id === 'back_cash'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Custom Dates + User + Expense Type + Search */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={e => onFromDateChange(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={e => onToDateChange(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">User Filter</label>
            <select
              value={userFilter}
              disabled={!isStoreAdmin}
              onChange={e => onUserFilterChange(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
            >
              {isStoreAdmin ? (
                <>
                  <option value="all">All Users (Admin + Staff)</option>
                  {report.availableUsers.map(u => (
                    <option key={u.userKey} value={u.userKey}>
                      {u.userName} ({u.userRole})
                    </option>
                  ))}
                </>
              ) : (
                <option value={userFilter}>
                  {currentUserLabel ||
                    report.availableUsers.find(u => u.userKey === userFilter)?.userName ||
                    'My Entries Only'}
                </option>
              )}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">Expense Type</label>
            <select
              value={expenseTypeFilter}
              onChange={e => onExpenseTypeFilterChange(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="all">All Expense Types</option>
              {report.availableTypes.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">Search</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => onSearchQueryChange(e.target.value)}
                placeholder="Note, type, user..."
                className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Account-Wise Separate & Merged Income vs Expense Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Shop Cash Card */}
        <div className="bg-white rounded-2xl border-2 border-emerald-200 p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-black text-sm text-emerald-900">
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span>Shop Cash (شاپ کیش)</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Separate
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
              <div className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                <span>Total Income</span>
              </div>
              <div className="font-mono font-black text-emerald-950 text-sm mt-0.5">
                {formatRs(report.shopCash.incomeTotal)}
              </div>
              <div className="text-[10px] text-emerald-600">{report.shopCash.incomeCount} entries</div>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
              <div className="text-[10px] font-bold text-rose-700 flex items-center gap-1">
                <TrendingDown className="w-3 h-3" />
                <span>Total Expense</span>
              </div>
              <div className="font-mono font-black text-rose-900 text-sm mt-0.5">
                {formatRs(report.shopCash.expenseTotal)}
              </div>
              <div className="text-[10px] text-rose-600">{report.shopCash.expenseCount} entries</div>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-500">Shop Net (Income − Expense):</span>
            <span
              className={`font-mono font-black ${
                report.shopCash.netBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {formatRs(report.shopCash.netBalance)}
            </span>
          </div>
        </div>

        {/* Back Cash Card */}
        <div className="bg-white rounded-2xl border-2 border-blue-200 p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-black text-sm text-blue-900">
              <Building2 className="w-4 h-4 text-blue-600" />
              <span>Back Cash (بیک کیش)</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
              Separate
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
              <div className="text-[10px] font-bold text-blue-700 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                <span>Total Income</span>
              </div>
              <div className="font-mono font-black text-blue-950 text-sm mt-0.5">
                {formatRs(report.backCash.incomeTotal)}
              </div>
              <div className="text-[10px] text-blue-600">{report.backCash.incomeCount} entries</div>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
              <div className="text-[10px] font-bold text-rose-700 flex items-center gap-1">
                <TrendingDown className="w-3 h-3" />
                <span>Total Expense</span>
              </div>
              <div className="font-mono font-black text-rose-900 text-sm mt-0.5">
                {formatRs(report.backCash.expenseTotal)}
              </div>
              <div className="text-[10px] text-rose-600">{report.backCash.expenseCount} entries</div>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-500">Back Net (Income − Expense):</span>
            <span
              className={`font-mono font-black ${
                report.backCash.netBalance >= 0 ? 'text-blue-700' : 'text-rose-700'
              }`}
            >
              {formatRs(report.backCash.netBalance)}
            </span>
          </div>
        </div>

        {/* Merged Grand Total Card */}
        <div className="bg-slate-900 text-white rounded-2xl border-2 border-indigo-500/40 p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-black text-sm text-white">
              <Layers className="w-4 h-4 text-amber-400" />
              <span>Merged Grand Total</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
              Shop + Back
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/30">
              <div className="text-[10px] font-bold text-emerald-300">Combined Income</div>
              <div className="font-mono font-black text-white text-sm mt-0.5">
                {formatRs(report.merged.incomeTotal)}
              </div>
              <div className="text-[10px] text-emerald-300/80">{report.merged.incomeCount} entries</div>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/30">
              <div className="text-[10px] font-bold text-rose-300">Combined Expense</div>
              <div className="font-mono font-black text-white text-sm mt-0.5">
                {formatRs(report.merged.expenseTotal)}
              </div>
              <div className="text-[10px] text-rose-300/80">{report.merged.expenseCount} entries</div>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-700/80 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-300">Combined Net Balance:</span>
            <span
              className={`font-mono font-black ${
                report.merged.netBalance >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatRs(report.merged.netBalance)}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-View Switcher Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 print:hidden">
        {(
          [
            { id: 'overview', label: 'Complete Overview (All Tables)', icon: Layers },
            { id: 'shop_buttons', label: `Shop Cash Buttons (${report.shopCashButtonRows.length})`, icon: Wallet },
            { id: 'users', label: `User-Wise (${report.userRows.length})`, icon: Users },
            { id: 'types', label: `Expense Types (${report.typeRows.length})`, icon: Receipt },
            { id: 'date_wise', label: `Date-Wise (${report.dateWiseRows.length})`, icon: Calendar },
            { id: 'detailed', label: `Detailed Entries (${report.expenses.length})`, icon: Wallet }
          ] as const
        ).map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subView === tab.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 0. SHOP CASH BUTTON-WISE RECORDS (Har Button ka Alag Record + Total Entries + Total Amount + Today + Grand Total) */}
      {(subView === 'overview' || subView === 'shop_buttons') && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span>Shop Cash Button-Wise Records (شاپ کیش کے ہر بٹن کا الگ ریکارڈ)</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500">
              {report.shopCashButtonRows.length} buttons · {report.shopCashButtonGrandTotal.totalEntries} entries
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-[11px] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Shop Cash Button</th>
                  <th className="py-2.5 px-3 font-bold text-right">Total Entries</th>
                  <th className="py-2.5 px-3 font-bold text-right">Total Amount</th>
                  <th className="py-2.5 px-3 font-bold text-right text-indigo-700">Today (Aaj)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.shopCashButtonRows.map(btn => (
                  <tr key={btn.buttonId} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          btn.direction === 'out'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : btn.direction === 'in'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        }`}
                      >
                        {btn.buttonLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-700">
                      {btn.entryCount}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-black ${
                        btn.direction === 'out'
                          ? 'text-rose-700'
                          : btn.direction === 'in'
                          ? 'text-emerald-700'
                          : 'text-indigo-700'
                      }`}
                    >
                      {formatRs(btn.totalAmount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <div className="font-bold text-slate-800">{formatRs(btn.todayAmount)}</div>
                      <div className="text-[10px] text-slate-400">{btn.todayCount} entries</div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-900 text-white font-mono text-[11px]">
                <tr>
                  <td className="py-2.5 px-3 font-black">GRAND TOTAL</td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-200">
                    {report.shopCashButtonGrandTotal.totalEntries} entries
                  </td>
                  <td className="py-2.5 px-3 text-right font-black text-amber-300">
                    {formatRs(report.shopCashButtonGrandTotal.totalAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-300">
                    <div>{formatRs(report.shopCashButtonGrandTotal.todayAmount)}</div>
                    <div className="text-[10px] text-emerald-200/80">
                      {report.shopCashButtonGrandTotal.todayEntries} today
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* 1. USER-WISE BREAKDOWN TABLE (Shop Cash + Back Cash + Merged Total) */}
      {(subView === 'overview' || subView === 'users') && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>User-Wise Expense &amp; Income Report (ہر یوزر کا الگ اور مجموعی حساب)</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500">
              {report.userRows.length} user(s)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-[11px] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">User / Role</th>
                  <th className="py-2.5 px-3 font-bold text-right text-emerald-700">Shop Cash Expense</th>
                  <th className="py-2.5 px-3 font-bold text-right text-blue-700">Back Cash Expense</th>
                  <th className="py-2.5 px-3 font-bold text-right text-rose-700">Merged Total Expense</th>
                  <th className="py-2.5 px-3 font-bold text-right text-slate-700">Total Income Handled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.userRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No user data found for selected filters.
                    </td>
                  </tr>
                ) : (
                  report.userRows.map(u => (
                    <tr key={u.userKey} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{u.userName}</div>
                        <div className="text-[10px] uppercase text-slate-400 font-semibold">
                          {u.userRole}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <div className="font-bold text-emerald-700">{formatRs(u.shopExpenseTotal)}</div>
                        <div className="text-[10px] text-slate-400">{u.shopExpenseCount} entries</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <div className="font-bold text-blue-700">{formatRs(u.backExpenseTotal)}</div>
                        <div className="text-[10px] text-slate-400">{u.backExpenseCount} entries</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <div className="font-black text-rose-700">{formatRs(u.mergedExpenseTotal)}</div>
                        <div className="text-[10px] text-slate-500">{u.mergedExpenseCount} total</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <div className="font-bold text-slate-800">{formatRs(u.mergedIncomeTotal)}</div>
                        <div className="text-[10px] text-slate-400">
                          S: {formatRs(u.shopIncomeTotal)} · B: {formatRs(u.backIncomeTotal)}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {report.userRows.length > 0 && (
                <tfoot className="bg-slate-900 text-white font-mono text-[11px]">
                  <tr>
                    <td className="py-2.5 px-3 font-black">ALL USERS TOTAL</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-300">
                      {formatRs(report.shopCash.expenseTotal)} ({report.shopCash.expenseCount})
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-blue-300">
                      {formatRs(report.backCash.expenseTotal)} ({report.backCash.expenseCount})
                    </td>
                    <td className="py-2.5 px-3 text-right font-black text-amber-300">
                      {formatRs(report.merged.expenseTotal)} ({report.merged.expenseCount})
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-300">
                      {formatRs(report.merged.incomeTotal)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}

      {/* 2. EXPENSE TYPE BREAKDOWN TABLE (Shop vs Back vs Merged) */}
      {(subView === 'overview' || subView === 'types') && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-rose-600" />
              <span>Expense Type Breakdown (ہر قسم کے اخراجات — شاپ کیش، بیک کیش اور مجموعی)</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500">
              {report.typeRows.length} types
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-[11px] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Expense Type</th>
                  <th className="py-2.5 px-3 font-bold text-right text-emerald-700">Shop Cash</th>
                  <th className="py-2.5 px-3 font-bold text-right text-blue-700">Back Cash</th>
                  <th className="py-2.5 px-3 font-bold text-right text-slate-900">Merged Total</th>
                  <th className="py-2.5 px-3 font-bold text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.typeRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No expense categories recorded in this period.
                    </td>
                  </tr>
                ) : (
                  report.typeRows.map(t => (
                    <tr key={t.expenseType} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 font-bold text-slate-800">{t.expenseType}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <span className="font-bold text-emerald-700">{formatRs(t.shopExpenseTotal)}</span>
                        <span className="block text-[10px] text-slate-400">{t.shopExpenseCount}x</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <span className="font-bold text-blue-700">{formatRs(t.backExpenseTotal)}</span>
                        <span className="block text-[10px] text-slate-400">{t.backExpenseCount}x</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <span className="font-black text-slate-900">{formatRs(t.mergedExpenseTotal)}</span>
                        <span className="block text-[10px] text-slate-500">{t.mergedExpenseCount}x</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700">
                        {t.sharePercent}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. DATE-WISE INCOME VS EXPENSE TABLE */}
      {(subView === 'overview' || subView === 'date_wise') && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <span>Date-Wise Income &amp; Expense Summary (تاریخ وار آمدن و اخراجات)</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500">
              {report.dateWiseRows.length} date(s)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-[11px] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Date</th>
                  <th className="py-2.5 px-3 font-bold text-right text-emerald-700">Shop In / Exp</th>
                  <th className="py-2.5 px-3 font-bold text-right text-blue-700">Back In / Exp</th>
                  <th className="py-2.5 px-3 font-bold text-right text-slate-900">Merged Income</th>
                  <th className="py-2.5 px-3 font-bold text-right text-rose-700">Merged Expense</th>
                  <th className="py-2.5 px-3 font-bold text-right">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {report.dateWiseRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400 font-sans">
                      No date-wise records found.
                    </td>
                  </tr>
                ) : (
                  report.dateWiseRows.map(d => (
                    <tr key={d.date} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 font-bold text-slate-800">{d.date}</td>
                      <td className="py-2.5 px-3 text-right text-[11px]">
                        <div className="text-emerald-700 font-bold">+{formatRs(d.shopIncome)}</div>
                        <div className="text-rose-600">−{formatRs(d.shopExpense)}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[11px]">
                        <div className="text-blue-700 font-bold">+{formatRs(d.backIncome)}</div>
                        <div className="text-rose-600">−{formatRs(d.backExpense)}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                        {formatRs(d.mergedIncome)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-rose-700">
                        {formatRs(d.mergedExpense)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-black ${
                          d.mergedNet >= 0 ? 'text-emerald-800' : 'text-rose-800'
                        }`}
                      >
                        {formatRs(d.mergedNet)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. DETAILED EXPENSE ENTRIES TABLE */}
      {(subView === 'overview' || subView === 'detailed') && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-slate-700" />
              <span>Detailed Expense Entries (مکمل اخراجات فہرست)</span>
            </h3>
            <span className="text-[11px] font-mono font-bold text-rose-700">
              {report.expenses.length} entries · {formatRs(report.merged.expenseTotal)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-[11px] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Date</th>
                  <th className="py-2.5 px-3 font-bold">Account</th>
                  <th className="py-2.5 px-3 font-bold">Expense Type</th>
                  <th className="py-2.5 px-3 font-bold">User</th>
                  <th className="py-2.5 px-3 font-bold">Description</th>
                  <th className="py-2.5 px-3 font-bold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.expenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No expense entries found for selected filters.
                    </td>
                  </tr>
                ) : (
                  report.expenses.map(item => (
                    <tr key={`${item.account}_${item.id}`} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                            item.account === 'shop_cash'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {item.account === 'shop_cash' ? 'SHOP CASH' : 'BACK CASH'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-800">{item.expenseType}</td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        <span className="font-bold">{item.userName}</span>
                        <span className="text-[10px] text-slate-400 block uppercase">
                          {item.userRole}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-xs break-words">
                        {item.description}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-rose-700 whitespace-nowrap">
                        {formatRs(item.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
