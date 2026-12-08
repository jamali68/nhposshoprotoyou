/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  FileBarChart2,
  Plus,
  Receipt,
  Search,
  Trash2,
  User as UserIcon,
  Users,
  Wallet
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { StickyPageHeader } from '../components/StickyPageHeader';
import { showAppConfirm } from '../components/AppDialogHost';
import {
  ExpenseAccountCategory,
  NormalizedExpenseEntry,
  addCustomExpenseType,
  buildExpenseIncomeReport,
  loadExpenseTypes
} from '../core/expenseReportEngine';

function formatRs(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `Rs. ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function getLocalToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ExpensesView: React.FC = () => {
  const {
    currentUser,
    currentShop,
    filterDate,
    dailyTransactions,
    backCashTransactions,
    addDailyTransaction,
    addBackCash,
    deleteDailyTransaction,
    deleteBackCash,
    setActiveView,
    goBack
  } = usePOS();

  const shopId = currentShop?.id || currentUser?.shopId || 'default_shop';
  const isStoreAdmin = Boolean(
    currentUser?.isGoogleUser ||
      currentUser?.role === 'admin' ||
      currentUser?.role === 'super_admin'
  );

  const myUserKey = String(
    (currentUser?.username && currentUser.username.toLowerCase().startsWith('nh-')
      ? currentUser.username
      : '') ||
      currentUser?.name ||
      currentUser?.username ||
      'admin'
  )
    .trim()
    .toLowerCase();

  const myDisplayName =
    currentUser?.name || currentUser?.username || (isStoreAdmin ? 'Admin' : 'Staff');
  const myRole = currentUser?.role || (isStoreAdmin ? 'admin' : 'user');

  // Expense Form State (Account Category FIRST at top, BEFORE Expense Type)
  const [accountCategory, setAccountCategory] = useState<ExpenseAccountCategory>('shop_cash');
  const [expenseTypes, setExpenseTypes] = useState<string[]>(() => loadExpenseTypes(shopId));
  const [selectedExpenseType, setSelectedExpenseType] = useState<string>(
    () => loadExpenseTypes(shopId)[0] || 'Shop Rent (دکان کرایہ)'
  );

  useEffect(() => {
    const loaded = loadExpenseTypes(shopId);
    setExpenseTypes(loaded);
    setSelectedExpenseType(prev => (loaded.includes(prev) ? prev : loaded[0] || 'Shop Rent (دکان کرایہ)'));
  }, [shopId]);
  const [showAddTypeInput, setShowAddTypeInput] = useState<boolean>(false);
  const [customTypeDraft, setCustomTypeDraft] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(() => filterDate || getLocalToday());
  const [note, setNote] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // List & Summary Filter State
  const [filterAccount, setFilterAccount] = useState<'all' | ExpenseAccountCategory>('all');
  const [filterDateMode, setFilterDateMode] = useState<'today' | 'month' | 'all'>('month');
  const [filterUser, setFilterUser] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const dateBounds = useMemo(() => {
    const today = getLocalToday();
    if (filterDateMode === 'today') {
      return { from: today, to: today };
    }
    if (filterDateMode === 'month') {
      const d = new Date();
      const first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
      return { from: first, to: today };
    }
    return { from: undefined, to: undefined };
  }, [filterDateMode]);

  // Staff sees their own expenses cleanly; Admin sees all users (and can filter per user)
  const effectiveUserFilter = isStoreAdmin ? filterUser : myUserKey;

  const report = useMemo(
    () =>
      buildExpenseIncomeReport({
        dailyTransactions,
        backCashTransactions,
        fromDate: dateBounds.from,
        toDate: dateBounds.to,
        accountFilter: filterAccount,
        userFilter: effectiveUserFilter,
        expenseTypeFilter: filterType,
        searchQuery: searchTerm,
        includeLegacyCashOut: true
      }),
    [
      dailyTransactions,
      backCashTransactions,
      dateBounds.from,
      dateBounds.to,
      filterAccount,
      effectiveUserFilter,
      filterType,
      searchTerm
    ]
  );

  const handleAddCustomType = () => {
    const trimmed = customTypeDraft.trim();
    if (!trimmed) return;
    const { types, addedName } = addCustomExpenseType(shopId, trimmed);
    setExpenseTypes(types);
    if (addedName) {
      setSelectedExpenseType(addedName);
    }
    setCustomTypeDraft('');
    setShowAddTypeInput(false);
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const cleanDate =
      entryDate && /^\d{4}-\d{2}-\d{2}$/.test(entryDate) ? entryDate : getLocalToday();
    const cleanNote = note.trim();
    const fullDescription = cleanNote
      ? `[${selectedExpenseType}] ${cleanNote}`
      : `[${selectedExpenseType}]`;

    const expenseExtraFields = {
      is_expense: true,
      expense_account: accountCategory,
      expense_type: selectedExpenseType,
      expense_user_key: myUserKey,
      expense_user_name: myDisplayName,
      expense_user_role: myRole
    };

    if (accountCategory === 'shop_cash') {
      addDailyTransaction({
        type: 'out',
        amount: numericAmount,
        description: fullDescription,
        transaction_date: cleanDate,
        created_by_name: myDisplayName,
        party_type: 'none',
        extra_fields: expenseExtraFields
      });
    } else {
      addBackCash({
        type: 'out',
        amount: numericAmount,
        note: fullDescription,
        transaction_date: cleanDate,
        created_by_name: myDisplayName,
        created_by_role: myRole,
        extra_fields: expenseExtraFields
      });
    }

    setAmount('');
    setNote('');
    setFeedback(
      `✓ ${formatRs(numericAmount)} (${selectedExpenseType}) ${
        accountCategory === 'shop_cash' ? 'Shop Cash' : 'Back Cash'
      } mein ${myDisplayName} ke naam par save ho gaya!`
    );
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleDeleteExpense = async (item: NormalizedExpenseEntry) => {
    const confirmed = await showAppConfirm({
      title: 'Delete Expense Entry?',
      message: `Delete ${formatRs(item.amount)} (${item.expenseType}) from ${
        item.account === 'shop_cash' ? 'Shop Cash' : 'Back Cash'
      }? It will move to Deleted Logs (90 Days).`,
      confirmText: 'Delete',
      variant: 'danger'
    });
    if (!confirmed) return;

    if (item.account === 'shop_cash') {
      deleteDailyTransaction(item.id);
    } else {
      deleteBackCash(item.id);
    }
  };

  const openFullExpenseReport = () => {
    try {
      sessionStorage.setItem('nh_reports_initial_tab', 'expense_income');
    } catch {}
    setActiveView('reports');
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Sticky Header */}
      <StickyPageHeader
        onBack={goBack}
        title="Expenses (اخراجات)"
        rightSlot={
          <button
            type="button"
            onClick={openFullExpenseReport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs shrink-0"
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Full Income &amp; Expense Report</span>
            <span className="sm:hidden">Report</span>
          </button>
        }
      />

      {/* Add New Expense Card */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Add New Expense (نیا خرچ شامل کریں)
              </h3>
              <p className="text-[11px] text-slate-500">
                Pehle Account Category (Shop Cash ya Back Cash) chunein, phir Expense Type select karein.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700">
            <UserIcon className="w-3.5 h-3.5 text-indigo-600" />
            <span>
              {myDisplayName} ({myRole})
            </span>
          </span>
        </div>

        <form onSubmit={handleSubmitExpense} className="space-y-4">
          {/* STEP 1 (TOP — BEFORE EXPENSE TYPE): EXPENSE ACCOUNT CATEGORY */}
          <div className="space-y-1.5">
            <label className="block text-xs font-black text-slate-800">
              1. Expense Account Category (اخراجات کس کھاتے سے ہو رہے ہیں؟) *
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAccountCategory('shop_cash')}
                className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                  accountCategory === 'shop_cash'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-950 shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-300'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    accountCategory === 'shop_cash'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white border border-slate-200 text-emerald-600'
                  }`}
                >
                  <Wallet className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black truncate">
                    Shop Cash (شاپ کیش)
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    Daily Cash Book se minus hoga
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAccountCategory('back_cash')}
                className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                  accountCategory === 'back_cash'
                    ? 'bg-blue-50 border-blue-600 text-blue-950 shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-blue-300'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    accountCategory === 'back_cash'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-blue-600'
                  }`}
                >
                  <Building2 className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black truncate">
                    Back Cash (بیک کیش)
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    Back Cash Safe se minus hoga
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* STEP 2 (BELOW ACCOUNT CATEGORY): EXPENSE TYPE + ADD NEW */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-black text-slate-800">
                2. Expense Type (اخراجات کی قسم) *
              </label>
              <button
                type="button"
                onClick={() => setShowAddTypeInput(prev => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add New Type</span>
              </button>
            </div>

            {showAddTypeInput && (
              <div className="flex gap-2 p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200">
                <input
                  type="text"
                  value={customTypeDraft}
                  onChange={e => setCustomTypeDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomType();
                    }
                  }}
                  placeholder="Nayi expense type likhein (e.g. Internet Bill, Generator Fuel)..."
                  className="flex-1 px-3 py-1.5 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-600 font-semibold text-slate-800"
                />
                <button
                  type="button"
                  onClick={handleAddCustomType}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {expenseTypes.map(typeName => {
                const active = selectedExpenseType === typeName;
                return (
                  <button
                    key={typeName}
                    type="button"
                    onClick={() => setSelectedExpenseType(typeName)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      active
                        ? accountCategory === 'shop_cash'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {typeName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 3: AMOUNT, DATE & DESCRIPTION */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Amount (رقم Rs.) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                required
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="e.g. 1500"
                className="w-full px-3 py-2.5 text-sm font-black font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-rose-500 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Date (تاریخ) *
              </label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={e => setEntryDate(e.target.value)}
                className="w-full px-3 py-2.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-rose-500 text-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Note / Details (تفصیل — اختیاری)
              </label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="e.g. Guest chai, WAPDA meter..."
                className="w-full px-3 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-rose-500 text-slate-800"
              />
            </div>
          </div>

          <button
            type="submit"
            className={`w-full py-3 rounded-xl text-white text-xs sm:text-sm font-black shadow-md transition-all active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 ${
              accountCategory === 'shop_cash'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>
              Save {accountCategory === 'shop_cash' ? 'Shop Cash' : 'Back Cash'} Expense —{' '}
              {selectedExpenseType}
            </span>
          </button>

          {feedback && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
        </form>
      </section>

      {/* Summary KPI Cards (Shop Cash vs Back Cash vs Merged) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
            <span className="flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span>Shop Cash Expense</span>
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900">
              {report.shopCash.expenseCount} entries
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-emerald-950 mt-2">
            {formatRs(report.shopCash.expenseTotal)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1">
            Shop Income: <strong>{formatRs(report.shopCash.incomeTotal)}</strong>
          </div>
        </div>

        <div className="bg-blue-50/70 rounded-2xl border border-blue-200 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-blue-800">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-blue-600" />
              <span>Back Cash Expense</span>
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-blue-100 text-blue-900">
              {report.backCash.expenseCount} entries
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-blue-950 mt-2">
            {formatRs(report.backCash.expenseTotal)}
          </div>
          <div className="text-[11px] text-blue-700 mt-1">
            Back Income: <strong>{formatRs(report.backCash.incomeTotal)}</strong>
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-rose-400" />
              <span>Merged Total Expense</span>
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-rose-500/25 text-rose-200">
              {report.merged.expenseCount} total
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-white mt-2">
            {formatRs(report.merged.expenseTotal)}
          </div>
          <div className="text-[11px] text-emerald-300 mt-1">
            Merged Income: <strong>{formatRs(report.merged.incomeTotal)}</strong>
          </div>
        </div>
      </div>

      {/* User-Wise Expense Summary Table (Har User ka Shop + Back + Merged) */}
      {report.userRows.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>
                {isStoreAdmin
                  ? 'User-Wise Expense Summary (Admin + All Staff)'
                  : 'My Expense Breakdown (Shop Cash + Back Cash)'}
              </span>
            </div>
            <button
              type="button"
              onClick={openFullExpenseReport}
              className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
            >
              View Complete Report →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-[11px] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">User</th>
                  <th className="py-2.5 px-3 font-bold text-right text-emerald-700">Shop Cash</th>
                  <th className="py-2.5 px-3 font-bold text-right text-blue-700">Back Cash</th>
                  <th className="py-2.5 px-3 font-bold text-right text-slate-900">Merged Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.userRows
                  .filter(u => u.mergedExpenseCount > 0)
                  .map(u => (
                    <tr key={u.userKey} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 font-bold text-slate-800">
                        <div>{u.userName}</div>
                        <span className="text-[10px] font-semibold uppercase text-slate-400">
                          {u.userRole}
                        </span>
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
                        <div className="font-black text-slate-900">{formatRs(u.mergedExpenseTotal)}</div>
                        <div className="text-[10px] text-slate-500">{u.mergedExpenseCount} total</div>
                      </td>
                    </tr>
                  ))}
              </tbody>
              <tfoot className="bg-slate-900 text-white font-mono">
                <tr>
                  <td className="py-2.5 px-3 font-black">GRAND TOTAL</td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-300">
                    {formatRs(report.shopCash.expenseTotal)} ({report.shopCash.expenseCount})
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-blue-300">
                    {formatRs(report.backCash.expenseTotal)} ({report.backCash.expenseCount})
                  </td>
                  <td className="py-2.5 px-3 text-right font-black text-amber-300">
                    {formatRs(report.merged.expenseTotal)} ({report.merged.expenseCount})
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* Filter Bar & Expense Entries List */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: 'All Accounts' },
                { id: 'shop_cash', label: 'Shop Cash' },
                { id: 'back_cash', label: 'Back Cash' }
              ] as const
            ).map(acc => (
              <button
                key={acc.id}
                type="button"
                onClick={() => setFilterAccount(acc.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  filterAccount === acc.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {acc.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'month', label: 'This Month' },
                { id: 'all', label: 'All Dates' }
              ] as const
            ).map(d => (
              <button
                key={d.id}
                type="button"
                onClick={() => setFilterDateMode(d.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                  filterDateMode === d.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search note, type, user, amount..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400"
            />
          </div>

          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
          >
            <option value="all">All Expense Types</option>
            {report.availableTypes.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          {isStoreAdmin ? (
            <select
              value={filterUser}
              onChange={e => setFilterUser(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
            >
              <option value="all">All Users (Admin + Staff)</option>
              {report.availableUsers.map(u => (
                <option key={u.userKey} value={u.userKey}>
                  {u.userName} ({u.userRole})
                </option>
              ))}
            </select>
          ) : (
            <div className="px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl text-slate-600 flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-indigo-600" />
              <span className="truncate">My Entries: {myDisplayName}</span>
            </div>
          )}
        </div>

        {/* Entries List */}
        <div className="divide-y divide-slate-100 pt-1">
          {report.expenses.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs space-y-1">
              <Receipt className="w-6 h-6 mx-auto opacity-30" />
              <p className="font-bold text-slate-500">Koi expense record nahi mila.</p>
              <p className="text-[11px]">
                Upar se Shop Cash ya Back Cash select kar ke naya expense add karein.
              </p>
            </div>
          ) : (
            report.expenses.map(item => (
              <div
                key={`${item.account}_${item.id}`}
                className="py-3 flex items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                        item.account === 'shop_cash'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      {item.account === 'shop_cash' ? 'SHOP CASH' : 'BACK CASH'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 text-[10px] font-bold">
                      {item.expenseType}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      {item.userName}
                    </span>
                  </div>

                  <div className="text-slate-900 font-bold text-[13px] break-words">
                    {item.description}
                  </div>

                  <div className="text-[11px] text-slate-400 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      <span>{item.date}</span>
                    </span>
                    <span>•</span>
                    <span className="uppercase">{item.userRole}</span>
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                  <div className="text-sm font-black font-mono text-rose-700">
                    {formatRs(item.amount)}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteExpense(item)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-[10px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
