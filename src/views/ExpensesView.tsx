/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  FileBarChart2,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  User as UserIcon,
  Users,
  Wallet,
  X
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

const CATEGORY_STICK_COLORS = [
  '#e11d48',
  '#f59e0b',
  '#4f46e5',
  '#059669',
  '#0284c7',
  '#9333ea'
];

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

function formatPrettyDate(ymd: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return ymd;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function splitBilingualLabel(raw: string): { primary: string; secondary: string } {
  const clean = String(raw || '').trim();
  const match = clean.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (!match) return { primary: clean, secondary: '' };
  return {
    primary: match[1].trim(),
    secondary: match[2].trim()
  };
}

function extractCleanNote(description: string, expenseType: string): string {
  const raw = String(description || '').trim();
  if (!raw) return '';
  const bracketPrefix = `[${expenseType}]`;
  if (raw.startsWith(bracketPrefix)) {
    return raw.slice(bracketPrefix.length).trim();
  }
  const genericBracket = raw.match(/^\[[^\]]+\]\s*(.*)$/);
  if (genericBracket) {
    return genericBracket[1].trim();
  }
  if (raw === expenseType || raw === 'Cash Out (-)') {
    return '';
  }
  return raw;
}

function formatRoleLabel(role: string): string {
  const clean = String(role || 'user').replace(/_/g, ' ').trim();
  return clean.replace(/\b\w/g, c => c.toUpperCase());
}

export const ExpensesView: React.FC = () => {
  const {
    currentUser,
    currentShop,
    filterDate,
    dailyTransactions,
    backCashTransactions,
    addDailyTransaction,
    updateDailyTransaction,
    addBackCash,
    updateBackCash,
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

  // Add Expense Form State
  const [accountCategory, setAccountCategory] = useState<ExpenseAccountCategory>('shop_cash');
  const [expenseTypes, setExpenseTypes] = useState<string[]>(() => loadExpenseTypes(shopId));
  const [selectedExpenseType, setSelectedExpenseType] = useState<string>(
    () => loadExpenseTypes(shopId)[0] || 'Shop Rent (دکان کرایہ)'
  );
  const [showAddTypeInput, setShowAddTypeInput] = useState<boolean>(false);
  const [customTypeDraft, setCustomTypeDraft] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(() => filterDate || getLocalToday());
  const [note, setNote] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Edit Expense Modal State
  const [editingEntry, setEditingEntry] = useState<NormalizedExpenseEntry | null>(null);
  const [editExpenseType, setEditExpenseType] = useState<string>('');
  const [editAmount, setEditAmount] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');
  const [showEditAddType, setShowEditAddType] = useState<boolean>(false);
  const [editCustomTypeDraft, setEditCustomTypeDraft] = useState<string>('');

  // List & Summary Filter State
  const [filterAccount, setFilterAccount] = useState<'all' | ExpenseAccountCategory>('all');
  const [filterDateMode, setFilterDateMode] = useState<'today' | 'month' | 'all'>('month');
  const [filterUser, setFilterUser] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
    const loaded = loadExpenseTypes(shopId);
    setExpenseTypes(loaded);
    setSelectedExpenseType(prev =>
      loaded.includes(prev) ? prev : loaded[0] || 'Shop Rent (دکان کرایہ)'
    );
  }, [shopId]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback(prev => (prev === msg ? null : prev));
    }, 4000);
  };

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

  const editTypeOptions = useMemo(() => {
    const set = new Set<string>(expenseTypes);
    if (editExpenseType && !set.has(editExpenseType)) {
      set.add(editExpenseType);
    }
    return Array.from(set);
  }, [expenseTypes, editExpenseType]);

  const topCategoryRows = useMemo(() => report.typeRows.slice(0, 6), [report.typeRows]);
  const maxCategorySpend = useMemo(
    () => Math.max(1, ...topCategoryRows.map(r => r.mergedExpenseTotal)),
    [topCategoryRows]
  );

  const shopSharePct =
    report.merged.expenseTotal > 0
      ? Math.round((report.shopCash.expenseTotal / report.merged.expenseTotal) * 100)
      : 0;
  const backSharePct = report.merged.expenseTotal > 0 ? 100 - shopSharePct : 0;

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

  const handleAddCustomTypeInEdit = () => {
    const trimmed = editCustomTypeDraft.trim();
    if (!trimmed) return;
    const { types, addedName } = addCustomExpenseType(shopId, trimmed);
    setExpenseTypes(types);
    if (addedName) {
      setEditExpenseType(addedName);
    }
    setEditCustomTypeDraft('');
    setShowEditAddType(false);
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
    showToast(
      `${formatRs(numericAmount)} (${splitBilingualLabel(selectedExpenseType).primary}) ${
        accountCategory === 'shop_cash' ? 'Shop Cash' : 'Back Cash'
      } mein save ho gaya.`
    );
  };

  const openEditModal = (item: NormalizedExpenseEntry) => {
    setEditingEntry(item);
    setEditExpenseType(item.expenseType);
    setEditAmount(String(item.amount));
    setEditDate(item.date || getLocalToday());
    setEditNote(extractCleanNote(item.description, item.expenseType));
    setShowEditAddType(false);
    setEditCustomTypeDraft('');
  };

  const closeEditModal = () => {
    setEditingEntry(null);
    setShowEditAddType(false);
    setEditCustomTypeDraft('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const numericAmount = Number(editAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const cleanDate =
      editDate && /^\d{4}-\d{2}-\d{2}$/.test(editDate)
        ? editDate
        : editingEntry.date || getLocalToday();
    const chosenType = editExpenseType.trim() || editingEntry.expenseType;
    const cleanNote = editNote.trim();
    const fullDescription = cleanNote ? `[${chosenType}] ${cleanNote}` : `[${chosenType}]`;

    const extraFieldsPatch = {
      is_expense: true,
      expense_account: editingEntry.account,
      expense_type: chosenType,
      expense_user_key: editingEntry.userKey,
      expense_user_name: editingEntry.userName,
      expense_user_role: editingEntry.userRole
    };

    if (editingEntry.account === 'shop_cash') {
      updateDailyTransaction(
        editingEntry.id,
        numericAmount,
        fullDescription,
        'out',
        cleanDate,
        extraFieldsPatch
      );
    } else {
      updateBackCash(
        editingEntry.id,
        numericAmount,
        fullDescription,
        'out',
        cleanDate,
        extraFieldsPatch
      );
    }

    closeEditModal();
    showToast(
      `Expense entry update ho gayi: ${formatRs(numericAmount)} (${
        splitBilingualLabel(chosenType).primary
      }).`
    );
  };

  const handleDeleteExpense = async (item: NormalizedExpenseEntry) => {
    const confirmed = await showAppConfirm({
      title: 'Delete Expense Entry?',
      message: `Delete ${formatRs(item.amount)} (${splitBilingualLabel(item.expenseType).primary}) from ${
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
    showToast(`Entry delete kar di gayi (${formatRs(item.amount)}).`);
  };

  const openFullExpenseReport = () => {
    try {
      sessionStorage.setItem('nh_reports_initial_tab', 'expense_income');
    } catch {}
    setActiveView('reports');
  };

  return (
    <div className="space-y-4 pb-20 sm:pb-12">
      {/* Clean Top Bar (Concise title, zero truncation) */}
      <StickyPageHeader
        onBack={goBack}
        title="Expenses"
        rightSlot={
          <button
            type="button"
            onClick={openFullExpenseReport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileBarChart2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Full Report</span>
            <span className="sm:hidden">Report</span>
          </button>
        }
      />

      {/* Feedback Banner */}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Financial Summary Strip (Mobile 2+1 / Desktop 3-Column) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
        {/* Shop Cash Expense */}
        <div className="rounded-2xl p-3.5 sm:p-4 text-white bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 flex flex-col justify-between min-h-[118px]">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-emerald-100">
            <span className="truncate">Shop Cash Expense</span>
            <Wallet className="w-4 h-4 text-emerald-200 shrink-0" />
          </div>
          <div className="my-1.5">
            <p className="text-lg sm:text-2xl font-black font-mono tabular-nums tracking-tight truncate">
              {formatRs(report.shopCash.expenseTotal)}
            </p>
            <p className="text-[10px] sm:text-[11px] text-emerald-100/90 mt-0.5 font-mono tabular-nums truncate">
              {report.shopCash.expenseCount} entries · In {formatRs(report.shopCash.incomeTotal)}
            </p>
          </div>
        </div>

        {/* Back Cash Expense */}
        <div className="rounded-2xl p-3.5 sm:p-4 text-white bg-gradient-to-br from-blue-600 via-indigo-700 to-slate-900 flex flex-col justify-between min-h-[118px]">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-blue-100">
            <span className="truncate">Back Cash Expense</span>
            <Building2 className="w-4 h-4 text-blue-200 shrink-0" />
          </div>
          <div className="my-1.5">
            <p className="text-lg sm:text-2xl font-black font-mono tabular-nums tracking-tight truncate">
              {formatRs(report.backCash.expenseTotal)}
            </p>
            <p className="text-[10px] sm:text-[11px] text-blue-100/90 mt-0.5 font-mono tabular-nums truncate">
              {report.backCash.expenseCount} entries · In {formatRs(report.backCash.incomeTotal)}
            </p>
          </div>
        </div>

        {/* Merged Total Expense (Spans 2 cols on mobile, 1 col on desktop) */}
        <div className="col-span-2 lg:col-span-1 rounded-2xl p-3.5 sm:p-4 text-white bg-gradient-to-br from-slate-900 via-slate-800 to-rose-950 flex flex-col justify-between min-h-[118px]">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-rose-200">
            <span className="truncate">Total Expenses ({filterDateMode === 'today' ? 'Today' : filterDateMode === 'month' ? 'This Month' : 'All Dates'})</span>
            <Receipt className="w-4 h-4 text-rose-300 shrink-0" />
          </div>
          <div className="my-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xl sm:text-2xl font-black font-mono tabular-nums tracking-tight truncate">
                {formatRs(report.merged.expenseTotal)}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-300 shrink-0">
                {report.merged.expenseCount} entries
              </span>
            </div>
            {/* Shop vs Back Cash visual split bar */}
            <div className="mt-2 h-1.5 w-full rounded-full bg-white/15 overflow-hidden flex">
              <div
                className="h-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${shopSharePct}%` }}
              />
              <div
                className="h-full bg-blue-400 transition-all duration-300"
                style={{ width: `${backSharePct}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300 font-mono tabular-nums">
              <span>Shop {shopSharePct}%</span>
              <span>Back {backSharePct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace (Desktop: Add Form Left + Analytics/Ledger Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Add New Expense Form */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Add New Expense
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {myDisplayName} · {formatRoleLabel(myRole)}
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-400 shrink-0" dir="rtl">
              نیا خرچ شامل کریں
            </span>
          </div>

          <form onSubmit={handleSubmitExpense} className="space-y-4">
            {/* Step 1: Account Category (Crisp non-truncating cards) */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                1. Expense Account *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setAccountCategory('shop_cash')}
                  className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer flex flex-col gap-1.5 min-h-[76px] ${
                    accountCategory === 'shop_cash'
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        accountCategory === 'shop_cash'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-200 text-emerald-600'
                      }`}
                    >
                      <Wallet className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500" dir="rtl">
                      شاپ کیش
                    </span>
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-black leading-tight">Shop Cash</div>
                    <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                      Daily Cash Book
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAccountCategory('back_cash')}
                  className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer flex flex-col gap-1.5 min-h-[76px] ${
                    accountCategory === 'back_cash'
                      ? 'bg-blue-50 border-blue-600 text-blue-950'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        accountCategory === 'back_cash'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-slate-200 text-blue-600'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500" dir="rtl">
                      بیک کیش
                    </span>
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-black leading-tight">Back Cash</div>
                    <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                      Safe Reserve
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Expense Type Grid (Neat 2-col tiles, no mangled RTL parentheses) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800 whitespace-nowrap">
                  2. Expense Type *
                </label>
                <button
                  type="button"
                  onClick={() => setShowAddTypeInput(prev => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>New Type</span>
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
                    placeholder="e.g. Internet Bill, Generator Fuel..."
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-600 font-semibold text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomType}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Add
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 max-h-[216px] overflow-y-auto pr-0.5">
                {expenseTypes.map(typeName => {
                  const active = selectedExpenseType === typeName;
                  const { primary, secondary } = splitBilingualLabel(typeName);
                  return (
                    <button
                      key={typeName}
                      type="button"
                      onClick={() => setSelectedExpenseType(typeName)}
                      className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-center min-h-[46px] ${
                        active
                          ? accountCategory === 'shop_cash'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-[11px] font-bold leading-snug truncate w-full">
                        {primary}
                      </span>
                      {secondary && (
                        <span
                          dir="rtl"
                          className={`text-[10px] leading-tight truncate w-full mt-0.5 ${
                            active ? 'text-white/85' : 'text-slate-500'
                          }`}
                        >
                          {secondary}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Amount, Date & Note */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  3. Amount (Rs.) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">
                    Rs.
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="any"
                    required
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    placeholder="0"
                    className="w-full pl-11 pr-3.5 py-2.5 text-base font-black font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 focus:bg-white text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={e => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 focus:bg-white text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Note / Details (Optional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder="e.g. Guest chai, WAPDA..."
                    className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 focus:bg-white text-slate-800"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className={`w-full min-h-[44px] py-2.5 px-4 rounded-xl text-white text-xs sm:text-sm font-bold transition-colors active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 ${
                accountCategory === 'shop_cash'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <Receipt className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Save {accountCategory === 'shop_cash' ? 'Shop Cash' : 'Back Cash'} Expense
              </span>
            </button>
          </form>
        </section>

        {/* RIGHT COLUMN: Category Breakdown Sticks + Filterable Expense Entries Ledger */}
        <div className="lg:col-span-7 space-y-4">
          {/* Category Breakdown Sticks */}
          {topCategoryRows.length > 0 && (
            <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BarChart3 className="w-4 h-4 text-rose-600 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Spending by Category
                  </h3>
                </div>
                {filterType !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setFilterType('all')}
                    className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear Filter
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {topCategoryRows.map((row, index) => {
                  const pctWidth = Math.max(
                    6,
                    Math.round((row.mergedExpenseTotal / maxCategorySpend) * 100)
                  );
                  const barColor = CATEGORY_STICK_COLORS[index % CATEGORY_STICK_COLORS.length];
                  const { primary } = splitBilingualLabel(row.expenseType);
                  const isActiveFilter = filterType === row.expenseType;

                  return (
                    <button
                      key={row.expenseType}
                      type="button"
                      onClick={() =>
                        setFilterType(prev => (prev === row.expenseType ? 'all' : row.expenseType))
                      }
                      className={`w-full text-left p-2 -mx-2 rounded-xl transition-colors cursor-pointer ${
                        isActiveFilter ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 truncate">{primary}</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap shrink-0">
                          {formatRs(row.mergedExpenseTotal)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pctWidth}%`, backgroundColor: barColor }}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500 font-mono tabular-nums">
                        <span>
                          {row.mergedExpenseCount} entries · {row.sharePercent}% share
                        </span>
                        <span>
                          Shop {formatRs(row.shopExpenseTotal)} · Back {formatRs(row.backExpenseTotal)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filter Bar & Expense Entries Ledger */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
            {/* Segmented Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'shop_cash', label: 'Shop Cash' },
                    { id: 'back_cash', label: 'Back Cash' }
                  ] as const
                ).map(acc => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setFilterAccount(acc.id)}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      filterAccount === acc.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                {(
                  [
                    { id: 'today', label: 'Today' },
                    { id: 'month', label: 'Month' },
                    { id: 'all', label: 'All Dates' }
                  ] as const
                ).map(d => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setFilterDateMode(d.id)}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      filterDateMode === d.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search & Select Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search note, type, amount..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400 focus:bg-white"
                />
              </div>

              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-slate-400"
              >
                <option value="all">All Expense Types</option>
                {report.availableTypes.map(t => (
                  <option key={t} value={t}>
                    {splitBilingualLabel(t).primary}
                  </option>
                ))}
              </select>

              {isStoreAdmin ? (
                <select
                  value={filterUser}
                  onChange={e => setFilterUser(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-slate-400"
                >
                  <option value="all">All Users (Admin + Staff)</option>
                  {report.availableUsers.map(u => (
                    <option key={u.userKey} value={u.userKey}>
                      {u.userName} ({formatRoleLabel(u.userRole)})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-600 flex items-center gap-1.5">
                  <UserIcon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="truncate">{myDisplayName}</span>
                </div>
              )}
            </div>

            {/* Clean Expense Entries List (Zero Badge Sandwich + Edit & Delete Actions) */}
            <div className="divide-y divide-slate-100">
              {report.expenses.length === 0 ? (
                <div className="py-10 text-center text-slate-400 text-xs space-y-1.5">
                  <Receipt className="w-7 h-7 mx-auto opacity-30" />
                  <p className="font-bold text-slate-600">Koi expense record nahi mila.</p>
                  <p className="text-[11px] text-slate-500">
                    Upar form se Shop Cash ya Back Cash select kar ke naya expense add karein.
                  </p>
                </div>
              ) : (
                report.expenses.map(item => {
                  const typeParts = splitBilingualLabel(item.expenseType);
                  const cleanNoteText = extractCleanNote(item.description, item.expenseType);
                  const isShop = item.account === 'shop_cash';

                  return (
                    <div
                      key={`${item.account}_${item.id}`}
                      className="py-3.5 first:pt-2 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      {/* Left: Account Icon + Clean Typography (Zero Pills) */}
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            isShop
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                          title={isShop ? 'Shop Cash' : 'Back Cash'}
                        >
                          {isShop ? (
                            <Wallet className="w-4 h-4" />
                          ) : (
                            <Building2 className="w-4 h-4" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                              {typeParts.primary}
                            </h4>
                            {typeParts.secondary && (
                              <span
                                dir="rtl"
                                className="text-[11px] font-medium text-slate-500"
                              >
                                {typeParts.secondary}
                              </span>
                            )}
                          </div>

                          {cleanNoteText && (
                            <p className="text-xs text-slate-600 mt-0.5 break-words">
                              {cleanNoteText}
                            </p>
                          )}

                          {/* Clean unboxed metadata line with subtle dot separators */}
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500">
                            <span
                              className={`font-bold ${
                                isShop ? 'text-emerald-700' : 'text-blue-700'
                              }`}
                            >
                              {isShop ? 'Shop Cash' : 'Back Cash'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-600">{item.userName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              <span>{formatPrettyDate(item.date)}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Amount + Side-by-Side Edit & Delete Controls */}
                      <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 pl-12 sm:pl-0 shrink-0">
                        <div className="text-sm sm:text-base font-black font-mono tabular-nums text-rose-700 whitespace-nowrap">
                          {formatRs(item.amount)}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Pencil className="w-3 h-3 shrink-0" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDeleteExpense(item)}
                            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      {/* User-Wise Expense Summary Table */}
      {report.userRows.some(u => u.mergedExpenseCount > 0) && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 min-w-0">
              <Users className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">
                {isStoreAdmin
                  ? 'User-Wise Expense Summary (Admin + Staff)'
                  : 'My Expense Summary'}
              </span>
            </div>
            <button
              type="button"
              onClick={openFullExpenseReport}
              className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Complete Report →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-[11px] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-bold">User</th>
                  <th className="py-2.5 px-3 font-bold text-right text-emerald-700">Shop Cash</th>
                  <th className="py-2.5 px-3 font-bold text-right text-blue-700">Back Cash</th>
                  <th className="py-2.5 px-4 font-bold text-right text-slate-900">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.userRows
                  .filter(u => u.mergedExpenseCount > 0)
                  .map(u => (
                    <tr key={u.userKey} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{u.userName}</div>
                        <div className="text-[10px] text-slate-500">
                          {formatRoleLabel(u.userRole)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-emerald-700">
                          {formatRs(u.shopExpenseTotal)}
                        </div>
                        <div className="text-[10px] text-slate-400">{u.shopExpenseCount} entries</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-blue-700">
                          {formatRs(u.backExpenseTotal)}
                        </div>
                        <div className="text-[10px] text-slate-400">{u.backExpenseCount} entries</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        <div className="font-black text-slate-900">
                          {formatRs(u.mergedExpenseTotal)}
                        </div>
                        <div className="text-[10px] text-slate-500">{u.mergedExpenseCount} total</div>
                      </td>
                    </tr>
                  ))}
              </tbody>
              <tfoot className="bg-slate-900 text-white font-mono tabular-nums">
                <tr>
                  <td className="py-2.5 px-4 font-bold font-sans">Grand Total</td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-300 whitespace-nowrap">
                    {formatRs(report.shopCash.expenseTotal)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-blue-300 whitespace-nowrap">
                    {formatRs(report.backCash.expenseTotal)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-black text-amber-300 whitespace-nowrap">
                    {formatRs(report.merged.expenseTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* EDIT EXPENSE MODAL */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeEditModal}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-slate-900">
                  Edit Expense Entry
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {editingEntry.account === 'shop_cash' ? 'Shop Cash Account' : 'Back Cash Account'} ·{' '}
                  {editingEntry.userName}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                className="w-8 h-8 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveEdit} className="p-4 sm:p-5 space-y-4">
              {/* Expense Type */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    Expense Type *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowEditAddType(prev => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Type</span>
                  </button>
                </div>

                {showEditAddType && (
                  <div className="flex gap-2 p-2 rounded-xl bg-indigo-50 border border-indigo-200">
                    <input
                      type="text"
                      value={editCustomTypeDraft}
                      onChange={e => setEditCustomTypeDraft(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomTypeInEdit();
                        }
                      }}
                      placeholder="New expense type name..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomTypeInEdit}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                  </div>
                )}

                <select
                  value={editExpenseType}
                  onChange={e => setEditExpenseType(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-600 focus:bg-white text-slate-900"
                >
                  {editTypeOptions.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* Amount & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Amount (Rs.) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">
                      Rs.
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="1"
                      step="any"
                      required
                      value={editAmount}
                      onChange={e => setEditAmount(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 text-sm font-black font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-600 focus:bg-white text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={e => setEditDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs font-semibold font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-600 focus:bg-white text-slate-800"
                  />
                </div>
              </div>

              {/* Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Note / Details (Optional)
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={e => setEditNote(e.target.value)}
                  placeholder="Enter expense note or details..."
                  className="w-full px-3 py-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-600 focus:bg-white text-slate-800"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
