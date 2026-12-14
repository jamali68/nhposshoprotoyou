/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BackCashTransaction, DailyTransaction } from '../types/pos';

export type ExpenseAccountCategory = 'shop_cash' | 'back_cash';

export const DEFAULT_EXPENSE_TYPES = [
  'Shop Rent (دکان کرایہ)',
  'Electricity / Utility Bill (بجلی / بل)',
  'Tea & Refreshment (چائے پانی)',
  'Staff Salary / Advance (تنخواہ / ایڈوانس)',
  'Petrol & Transport (پیٹرول / کرایہ)',
  'Maintenance & Repair (مرمت)',
  'Packing & Stationery (شاپر / اسٹیشنری)',
  'Personal / Home Expense (ذاتی / گھر خرچ)',
  'Other Expense (دیگر اخراجات)'
] as const;

export const LEGACY_UNCATEGORIZED_TYPE = 'General Cash Out (عام خرچ)';

const CUSTOM_EXPENSE_TYPES_KEY_PREFIX = 'nh_pos_custom_expense_types_v1_';

export function loadExpenseTypes(shopId: string): string[] {
  const defaults: string[] = [...DEFAULT_EXPENSE_TYPES];
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    const raw = localStorage.getItem(`${CUSTOM_EXPENSE_TYPES_KEY_PREFIX}${safeShop}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const merged: string[] = [...defaults];
    const seen = new Set(merged.map(item => item.toLowerCase()));
    for (const item of parsed) {
      const clean = String(item || '').trim().slice(0, 80);
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        merged.push(clean);
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function addCustomExpenseType(
  shopId: string,
  rawName: string
): { types: string[]; addedName: string } {
  const cleanName = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const current = loadExpenseTypes(shopId);
  if (!cleanName) {
    return { types: current, addedName: '' };
  }
  const existing = current.find(t => t.toLowerCase() === cleanName.toLowerCase());
  if (existing) {
    return { types: current, addedName: existing };
  }
  const next = [...current, cleanName];
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    const defaultSet = new Set(DEFAULT_EXPENSE_TYPES.map(t => t.toLowerCase()));
    const customOnly = next.filter(t => !defaultSet.has(t.toLowerCase()));
    localStorage.setItem(
      `${CUSTOM_EXPENSE_TYPES_KEY_PREFIX}${safeShop}`,
      JSON.stringify(customOnly)
    );
  } catch {}
  return { types: next, addedName: cleanName };
}

export interface NormalizedExpenseEntry {
  id: string;
  account: ExpenseAccountCategory;
  expenseType: string;
  amount: number;
  description: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  userKey: string;
  userName: string;
  userRole: string;
  isTaggedExpense: boolean;
}

export interface NormalizedIncomeEntry {
  id: string;
  account: ExpenseAccountCategory;
  type: string;
  amount: number;
  description: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  userKey: string;
  userName: string;
  userRole: string;
}

export interface AccountTotalsSummary {
  incomeTotal: number;
  incomeCount: number;
  expenseTotal: number;
  expenseCount: number;
  netBalance: number; // incomeTotal - expenseTotal
}

export interface UserExpenseIncomeRow {
  userKey: string;
  userName: string;
  userRole: string;
  shopExpenseTotal: number;
  shopExpenseCount: number;
  backExpenseTotal: number;
  backExpenseCount: number;
  mergedExpenseTotal: number;
  mergedExpenseCount: number;
  shopIncomeTotal: number;
  backIncomeTotal: number;
  mergedIncomeTotal: number;
}

export interface ExpenseTypeSummaryRow {
  expenseType: string;
  shopExpenseTotal: number;
  shopExpenseCount: number;
  backExpenseTotal: number;
  backExpenseCount: number;
  mergedExpenseTotal: number;
  mergedExpenseCount: number;
  sharePercent: number;
}

export interface DateWiseIncomeExpenseRow {
  date: string;
  shopIncome: number;
  shopExpense: number;
  shopNet: number;
  backIncome: number;
  backExpense: number;
  backNet: number;
  mergedIncome: number;
  mergedExpense: number;
  mergedNet: number;
  expenseCount: number;
  incomeCount: number;
}

export interface ShopCashButtonSummaryRow {
  buttonId: string;
  buttonLabel: string;
  direction: 'in' | 'out' | 'neutral';
  entryCount: number;
  totalAmount: number;
  todayCount: number;
  todayAmount: number;
}

export interface ShopCashButtonGrandTotal {
  totalEntries: number;
  totalAmount: number;
  todayEntries: number;
  todayAmount: number;
  totalInAmount: number;
  totalOutAmount: number;
}

export interface ExpenseIncomeReportResult {
  expenses: NormalizedExpenseEntry[];
  incomes: NormalizedIncomeEntry[];
  shopCash: AccountTotalsSummary;
  backCash: AccountTotalsSummary;
  merged: AccountTotalsSummary;
  userRows: UserExpenseIncomeRow[];
  typeRows: ExpenseTypeSummaryRow[];
  dateWiseRows: DateWiseIncomeExpenseRow[];
  shopCashButtonRows: ShopCashButtonSummaryRow[];
  shopCashButtonGrandTotal: ShopCashButtonGrandTotal;
  availableUsers: Array<{ userKey: string; userName: string; userRole: string }>;
  availableTypes: string[];
}

export interface BuildExpenseIncomeReportInput {
  dailyTransactions: DailyTransaction[];
  backCashTransactions: BackCashTransaction[];
  fromDate?: string;
  toDate?: string;
  accountFilter?: 'all' | ExpenseAccountCategory;
  userFilter?: string; // 'all' or userKey
  expenseTypeFilter?: string; // 'all' or expenseType
  searchQuery?: string;
  includeLegacyCashOut?: boolean;
}

function normalizeUserIdentity(
  extra: Record<string, any> | undefined,
  createdBy: string | undefined,
  createdByName: string | undefined,
  createdByRole?: string
): { userKey: string; userName: string; userRole: string } {
  const rawKey = String(
    extra?.expense_user_key ||
      (createdBy && createdBy.toLowerCase().startsWith('nh-') ? createdBy : '') ||
      createdByName ||
      createdBy ||
      'admin'
  )
    .trim()
    .toLowerCase();

  const rawName = String(
    extra?.expense_user_name || createdByName || createdBy || 'Admin'
  ).trim();

  const rawRole = String(
    extra?.expense_user_role ||
      createdByRole ||
      (createdBy && ['super_admin', 'admin', 'manager', 'cashier', 'salesman'].includes(createdBy.toLowerCase())
        ? createdBy
        : 'user')
  )
    .trim()
    .toLowerCase();

  return {
    userKey: rawKey || 'admin',
    userName: rawName || 'Admin',
    userRole: rawRole || 'user'
  };
}

function isDateWithinRange(dateStr: string, fromDate?: string, toDate?: string): boolean {
  if (!dateStr) return true;
  if (fromDate && dateStr < fromDate) return false;
  if (toDate && dateStr > toDate) return false;
  return true;
}

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function classifyShopCashButton(tx: DailyTransaction): {
  buttonId: string;
  buttonLabel: string;
  direction: 'in' | 'out' | 'neutral';
} {
  const t = String(tx.type || '').toLowerCase();
  const descLower = String(tx.description || '').toLowerCase();

  if (
    tx.transfer_direction === 'from_back_cash' ||
    descLower.includes('[back cash se liya]') ||
    descLower.includes('[from back cash]')
  ) {
    return { buttonId: 'from_back_cash', buttonLabel: 'Back se Aya (+)', direction: 'in' };
  }
  if (
    tx.transfer_direction === 'to_back_cash' ||
    descLower.includes('[back cash ko diya]') ||
    descLower.includes('[to back cash]')
  ) {
    return { buttonId: 'to_back_cash', buttonLabel: 'Back ko Diya (-)', direction: 'out' };
  }
  if (t === 'opening') {
    return { buttonId: 'today_opening', buttonLabel: 'Today Opening Cash (★)', direction: 'neutral' };
  }
  if (t === 'shift_closing') {
    return { buttonId: 'shift_closing', buttonLabel: 'Shift Closing (💼)', direction: 'neutral' };
  }
  if (t === 'in') {
    return { buttonId: 'cash_add', buttonLabel: 'Cash Add (+)', direction: 'in' };
  }
  if (t === 'out') {
    if (
      tx.extra_fields?.shop_out_category === 'purchase_items' ||
      tx.extra_fields?.expense_type === 'Purchase Items'
    ) {
      return { buttonId: 'purchase_items', buttonLabel: 'Purchase Items (-)', direction: 'out' };
    }
    if (tx.extra_fields?.is_expense === true) {
      return { buttonId: 'expenses_module', buttonLabel: 'Expenses Module (-)', direction: 'out' };
    }
    if (tx.extra_fields?.is_easyload_purchase || descLower.includes('easyload purchase')) {
      return { buttonId: 'easyload_purchase', buttonLabel: 'Easyload Purchase (-)', direction: 'out' };
    }
    return {
      buttonId: 'minis_cash',
      buttonLabel: 'Minis Cash / عام خرچ (-)',
      direction: 'out'
    };
  }
  if (t === 'payment' || t === 'bill_add') {
    return {
      buttonId: 'khata_payment',
      buttonLabel: 'Khata / Bill Entries',
      direction: tx.party_type === 'wholesaler' ? 'out' : 'in'
    };
  }
  return { buttonId: `other_${t || 'tx'}`, buttonLabel: String(tx.type || 'Other').toUpperCase(), direction: 'neutral' };
}

function isShopCashExpenseTx(tx: DailyTransaction, includeLegacyCashOut: boolean): boolean {
  if (tx.extra_fields?.is_expense === true) return true;
  if (!includeLegacyCashOut) return false;
  if (tx.type !== 'out') return false;
  if (tx.party_type === 'customer' || tx.party_type === 'wholesaler') return false;
  if (tx.linked_transfer_id || tx.transfer_direction) return false;
  if (tx.extra_fields?.is_easyload_purchase) return false;
  const descLower = String(tx.description || '').toLowerCase();
  if (descLower.includes('easyload purchase') || descLower.includes('transfer to back cash')) {
    return false;
  }
  return true;
}

function isShopCashIncomeTx(tx: DailyTransaction): boolean {
  if (tx.linked_transfer_id || tx.transfer_direction === 'from_back_cash') return false;
  if (tx.type === 'in') return true;
  if (tx.type === 'payment' && tx.party_type !== 'wholesaler') return true;
  return false;
}

function isBackCashExpenseTx(tx: BackCashTransaction, includeLegacyCashOut: boolean): boolean {
  if (tx.extra_fields?.is_expense === true) return true;
  if (!includeLegacyCashOut) return false;
  if (tx.type !== 'out') return false;
  if (tx.linked_transfer_id || tx.transfer_direction) return false;
  const noteLower = String(tx.note || '').toLowerCase();
  if (noteLower.includes('transfer to shop') || noteLower.includes('transfer from shop')) {
    return false;
  }
  return true;
}

function isBackCashIncomeTx(tx: BackCashTransaction): boolean {
  if (tx.type !== 'receiving' && tx.type !== 'commission') return false;
  if (tx.linked_transfer_id || tx.transfer_direction) return false;
  return true;
}

function createEmptyAccountSummary(): AccountTotalsSummary {
  return {
    incomeTotal: 0,
    incomeCount: 0,
    expenseTotal: 0,
    expenseCount: 0,
    netBalance: 0
  };
}

export function buildExpenseIncomeReport(
  input: BuildExpenseIncomeReportInput
): ExpenseIncomeReportResult {
  const includeLegacy = input.includeLegacyCashOut !== false;
  const fromDate = input.fromDate?.trim() || undefined;
  const toDate = input.toDate?.trim() || undefined;
  const accountFilter = input.accountFilter || 'all';
  const userFilter = input.userFilter && input.userFilter !== 'all' ? input.userFilter.toLowerCase() : '';
  const typeFilter = input.expenseTypeFilter && input.expenseTypeFilter !== 'all' ? input.expenseTypeFilter : '';
  const search = (input.searchQuery || '').trim().toLowerCase();

  const allExpensesRaw: NormalizedExpenseEntry[] = [];
  const allIncomesRaw: NormalizedIncomeEntry[] = [];

  // 1. Extract Shop Cash transactions
  for (const tx of input.dailyTransactions || []) {
    const amount = Number(tx.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const date = tx.transaction_date || '';
    const identity = normalizeUserIdentity(
      tx.extra_fields,
      tx.created_by,
      tx.created_by_name
    );

    if (isShopCashExpenseTx(tx, includeLegacy)) {
      const expenseType = String(
        tx.extra_fields?.expense_type || LEGACY_UNCATEGORIZED_TYPE
      ).trim();
      allExpensesRaw.push({
        id: tx.id,
        account: 'shop_cash',
        expenseType,
        amount,
        description: tx.description || expenseType,
        date,
        createdAt: tx.created_at || date,
        userKey: identity.userKey,
        userName: identity.userName,
        userRole: identity.userRole,
        isTaggedExpense: tx.extra_fields?.is_expense === true
      });
    } else if (isShopCashIncomeTx(tx)) {
      allIncomesRaw.push({
        id: tx.id,
        account: 'shop_cash',
        type: tx.type,
        amount,
        description: tx.description || 'Shop Cash In',
        date,
        createdAt: tx.created_at || date,
        userKey: identity.userKey,
        userName: identity.userName,
        userRole: identity.userRole
      });
    }
  }

  // 2. Extract Back Cash transactions
  for (const tx of input.backCashTransactions || []) {
    const amount = Number(tx.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const date = tx.transaction_date || '';
    const identity = normalizeUserIdentity(
      tx.extra_fields,
      tx.created_by,
      tx.created_by_name,
      tx.created_by_role
    );

    if (isBackCashExpenseTx(tx, includeLegacy)) {
      const expenseType = String(
        tx.extra_fields?.expense_type || LEGACY_UNCATEGORIZED_TYPE
      ).trim();
      allExpensesRaw.push({
        id: tx.id,
        account: 'back_cash',
        expenseType,
        amount,
        description: tx.note || expenseType,
        date,
        createdAt: tx.created_at || date,
        userKey: identity.userKey,
        userName: identity.userName,
        userRole: identity.userRole,
        isTaggedExpense: tx.extra_fields?.is_expense === true
      });
    } else if (isBackCashIncomeTx(tx)) {
      allIncomesRaw.push({
        id: tx.id,
        account: 'back_cash',
        type: tx.type,
        amount,
        description: tx.note || 'Back Cash Receiving',
        date,
        createdAt: tx.created_at || date,
        userKey: identity.userKey,
        userName: identity.userName,
        userRole: identity.userRole
      });
    }
  }

  // Build available users & types (before user/type filters so dropdowns stay populated)
  const usersMap = new Map<string, { userKey: string; userName: string; userRole: string }>();
  const typesSet = new Set<string>();
  for (const e of allExpensesRaw) {
    if (!usersMap.has(e.userKey)) {
      usersMap.set(e.userKey, {
        userKey: e.userKey,
        userName: e.userName,
        userRole: e.userRole
      });
    }
    typesSet.add(e.expenseType);
  }
  for (const inc of allIncomesRaw) {
    if (!usersMap.has(inc.userKey)) {
      usersMap.set(inc.userKey, {
        userKey: inc.userKey,
        userName: inc.userName,
        userRole: inc.userRole
      });
    }
  }

  // Apply filters
  const filteredExpenses = allExpensesRaw
    .filter(e => {
      if (!isDateWithinRange(e.date, fromDate, toDate)) return false;
      if (accountFilter !== 'all' && e.account !== accountFilter) return false;
      if (userFilter && e.userKey !== userFilter) return false;
      if (typeFilter && e.expenseType !== typeFilter) return false;
      if (search) {
        const hay = [
          e.description,
          e.expenseType,
          e.userName,
          e.userRole,
          e.account === 'shop_cash' ? 'shop cash' : 'back cash',
          e.date,
          String(e.amount)
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });

  const filteredIncomes = allIncomesRaw
    .filter(inc => {
      if (!isDateWithinRange(inc.date, fromDate, toDate)) return false;
      if (accountFilter !== 'all' && inc.account !== accountFilter) return false;
      if (userFilter && inc.userKey !== userFilter) return false;
      if (search) {
        const hay = [
          inc.description,
          inc.type,
          inc.userName,
          inc.userRole,
          inc.account === 'shop_cash' ? 'shop cash' : 'back cash',
          inc.date,
          String(inc.amount)
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });

  // Account totals
  const shopCash = createEmptyAccountSummary();
  const backCash = createEmptyAccountSummary();

  const userSummaryMap = new Map<string, UserExpenseIncomeRow>();
  const ensureUserRow = (userKey: string, userName: string, userRole: string): UserExpenseIncomeRow => {
    let row = userSummaryMap.get(userKey);
    if (!row) {
      row = {
        userKey,
        userName,
        userRole,
        shopExpenseTotal: 0,
        shopExpenseCount: 0,
        backExpenseTotal: 0,
        backExpenseCount: 0,
        mergedExpenseTotal: 0,
        mergedExpenseCount: 0,
        shopIncomeTotal: 0,
        backIncomeTotal: 0,
        mergedIncomeTotal: 0
      };
      userSummaryMap.set(userKey, row);
    }
    return row;
  };

  const typeSummaryMap = new Map<string, ExpenseTypeSummaryRow>();
  const dateMap = new Map<string, DateWiseIncomeExpenseRow>();
  const ensureDateRow = (date: string): DateWiseIncomeExpenseRow => {
    const key = date || 'Unknown';
    let row = dateMap.get(key);
    if (!row) {
      row = {
        date: key,
        shopIncome: 0,
        shopExpense: 0,
        shopNet: 0,
        backIncome: 0,
        backExpense: 0,
        backNet: 0,
        mergedIncome: 0,
        mergedExpense: 0,
        mergedNet: 0,
        expenseCount: 0,
        incomeCount: 0
      };
      dateMap.set(key, row);
    }
    return row;
  };

  for (const exp of filteredExpenses) {
    const uRow = ensureUserRow(exp.userKey, exp.userName, exp.userRole);
    const dRow = ensureDateRow(exp.date);
    let tRow = typeSummaryMap.get(exp.expenseType);
    if (!tRow) {
      tRow = {
        expenseType: exp.expenseType,
        shopExpenseTotal: 0,
        shopExpenseCount: 0,
        backExpenseTotal: 0,
        backExpenseCount: 0,
        mergedExpenseTotal: 0,
        mergedExpenseCount: 0,
        sharePercent: 0
      };
      typeSummaryMap.set(exp.expenseType, tRow);
    }

    if (exp.account === 'shop_cash') {
      shopCash.expenseTotal += exp.amount;
      shopCash.expenseCount += 1;
      uRow.shopExpenseTotal += exp.amount;
      uRow.shopExpenseCount += 1;
      tRow.shopExpenseTotal += exp.amount;
      tRow.shopExpenseCount += 1;
      dRow.shopExpense += exp.amount;
    } else {
      backCash.expenseTotal += exp.amount;
      backCash.expenseCount += 1;
      uRow.backExpenseTotal += exp.amount;
      uRow.backExpenseCount += 1;
      tRow.backExpenseTotal += exp.amount;
      tRow.backExpenseCount += 1;
      dRow.backExpense += exp.amount;
    }

    uRow.mergedExpenseTotal += exp.amount;
    uRow.mergedExpenseCount += 1;
    tRow.mergedExpenseTotal += exp.amount;
    tRow.mergedExpenseCount += 1;
    dRow.mergedExpense += exp.amount;
    dRow.expenseCount += 1;
  }

  for (const inc of filteredIncomes) {
    const uRow = ensureUserRow(inc.userKey, inc.userName, inc.userRole);
    const dRow = ensureDateRow(inc.date);
    if (inc.account === 'shop_cash') {
      shopCash.incomeTotal += inc.amount;
      shopCash.incomeCount += 1;
      uRow.shopIncomeTotal += inc.amount;
      dRow.shopIncome += inc.amount;
    } else {
      backCash.incomeTotal += inc.amount;
      backCash.incomeCount += 1;
      uRow.backIncomeTotal += inc.amount;
      dRow.backIncome += inc.amount;
    }
    uRow.mergedIncomeTotal += inc.amount;
    dRow.mergedIncome += inc.amount;
    dRow.incomeCount += 1;
  }

  shopCash.netBalance = shopCash.incomeTotal - shopCash.expenseTotal;
  backCash.netBalance = backCash.incomeTotal - backCash.expenseTotal;

  const merged: AccountTotalsSummary = {
    incomeTotal: shopCash.incomeTotal + backCash.incomeTotal,
    incomeCount: shopCash.incomeCount + backCash.incomeCount,
    expenseTotal: shopCash.expenseTotal + backCash.expenseTotal,
    expenseCount: shopCash.expenseCount + backCash.expenseCount,
    netBalance: shopCash.incomeTotal + backCash.incomeTotal - (shopCash.expenseTotal + backCash.expenseTotal)
  };

  const typeRows = Array.from(typeSummaryMap.values())
    .map(r => ({
      ...r,
      sharePercent:
        merged.expenseTotal > 0 ? Math.round((r.mergedExpenseTotal / merged.expenseTotal) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.mergedExpenseTotal - a.mergedExpenseTotal);

  const userRows = Array.from(userSummaryMap.values()).sort(
    (a, b) => b.mergedExpenseTotal - a.mergedExpenseTotal || b.mergedIncomeTotal - a.mergedIncomeTotal
  );

  const dateWiseRows = Array.from(dateMap.values())
    .map(r => ({
      ...r,
      shopNet: r.shopIncome - r.shopExpense,
      backNet: r.backIncome - r.backExpense,
      mergedNet: r.mergedIncome - r.mergedExpense
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  // Build Shop Cash Button-Wise Records (har button ka alag record + entries + amount + today + Grand Total)
  const todayStr = getLocalTodayIso();
  const baseButtonOrder: Array<{
    buttonId: string;
    buttonLabel: string;
    direction: 'in' | 'out' | 'neutral';
  }> = [
    { buttonId: 'purchase_items', buttonLabel: 'Purchase Items (-)', direction: 'out' },
    { buttonId: 'minis_cash', buttonLabel: 'Minis Cash / عام خرچ (-)', direction: 'out' },
    { buttonId: 'cash_add', buttonLabel: 'Cash Add (+)', direction: 'in' },
    { buttonId: 'today_opening', buttonLabel: 'Today Opening Cash (★)', direction: 'neutral' },
    { buttonId: 'shift_closing', buttonLabel: 'Shift Closing (💼)', direction: 'neutral' },
    { buttonId: 'from_back_cash', buttonLabel: 'Back se Aya (+)', direction: 'in' },
    { buttonId: 'to_back_cash', buttonLabel: 'Back ko Diya (-)', direction: 'out' }
  ];

  const buttonMap = new Map<string, ShopCashButtonSummaryRow>();
  for (const def of baseButtonOrder) {
    buttonMap.set(def.buttonId, {
      ...def,
      entryCount: 0,
      totalAmount: 0,
      todayCount: 0,
      todayAmount: 0
    });
  }

  for (const tx of input.dailyTransactions || []) {
    const amount = Number(tx.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const date = tx.transaction_date || '';
    const identity = normalizeUserIdentity(tx.extra_fields, tx.created_by, tx.created_by_name);
    if (userFilter && identity.userKey !== userFilter) continue;

    const btn = classifyShopCashButton(tx);
    if (search) {
      const hay = [
        tx.description || '',
        btn.buttonLabel,
        tx.type || '',
        identity.userName,
        identity.userRole,
        date,
        String(amount)
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(search)) continue;
    }

    let row = buttonMap.get(btn.buttonId);
    if (!row) {
      row = {
        buttonId: btn.buttonId,
        buttonLabel: btn.buttonLabel,
        direction: btn.direction,
        entryCount: 0,
        totalAmount: 0,
        todayCount: 0,
        todayAmount: 0
      };
      buttonMap.set(btn.buttonId, row);
    }

    if (isDateWithinRange(date, fromDate, toDate)) {
      row.entryCount += 1;
      row.totalAmount += amount;
    }
    if (date === todayStr) {
      row.todayCount += 1;
      row.todayAmount += amount;
    }
  }

  const shopCashButtonRows = Array.from(buttonMap.values());
  const shopCashButtonGrandTotal: ShopCashButtonGrandTotal = shopCashButtonRows.reduce(
    (acc, r) => {
      acc.totalEntries += r.entryCount;
      acc.totalAmount += r.totalAmount;
      acc.todayEntries += r.todayCount;
      acc.todayAmount += r.todayAmount;
      if (r.direction === 'in') acc.totalInAmount += r.totalAmount;
      if (r.direction === 'out') acc.totalOutAmount += r.totalAmount;
      return acc;
    },
    {
      totalEntries: 0,
      totalAmount: 0,
      todayEntries: 0,
      todayAmount: 0,
      totalInAmount: 0,
      totalOutAmount: 0
    }
  );

  return {
    expenses: filteredExpenses,
    incomes: filteredIncomes,
    shopCash,
    backCash,
    merged,
    userRows,
    typeRows,
    dateWiseRows,
    shopCashButtonRows,
    shopCashButtonGrandTotal,
    availableUsers: Array.from(usersMap.values()).sort((a, b) => a.userName.localeCompare(b.userName)),
    availableTypes: Array.from(typesSet).sort((a, b) => a.localeCompare(b))
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildExpenseIncomeCsv(report: ExpenseIncomeReportResult): string {
  const lines: string[] = [];

  // Section 1: Account Category Summary (Shop Cash, Back Cash, Merged)
  lines.push(['SUMMARY BY ACCOUNT CATEGORY', 'Total Income (Rs.)', 'Income Entries', 'Total Expense (Rs.)', 'Expense Entries', 'Net (Income - Expense)'].map(escapeCsvCell).join(','));
  lines.push(['Shop Cash', report.shopCash.incomeTotal, report.shopCash.incomeCount, report.shopCash.expenseTotal, report.shopCash.expenseCount, report.shopCash.netBalance].map(escapeCsvCell).join(','));
  lines.push(['Back Cash', report.backCash.incomeTotal, report.backCash.incomeCount, report.backCash.expenseTotal, report.backCash.expenseCount, report.backCash.netBalance].map(escapeCsvCell).join(','));
  lines.push(['MERGED TOTAL (Shop + Back Cash)', report.merged.incomeTotal, report.merged.incomeCount, report.merged.expenseTotal, report.merged.expenseCount, report.merged.netBalance].map(escapeCsvCell).join(','));
  lines.push('');

  // Section 2: User-Wise Breakdown
  lines.push(['USER-WISE EXPENSE BREAKDOWN', 'Role', 'Shop Cash Expense (Rs.)', 'Shop Count', 'Back Cash Expense (Rs.)', 'Back Count', 'Merged Total Expense (Rs.)', 'Total Entries'].map(escapeCsvCell).join(','));
  for (const u of report.userRows) {
    lines.push([u.userName, u.userRole, u.shopExpenseTotal, u.shopExpenseCount, u.backExpenseTotal, u.backExpenseCount, u.mergedExpenseTotal, u.mergedExpenseCount].map(escapeCsvCell).join(','));
  }
  lines.push('');

  // Section 3: Expense Type Breakdown
  lines.push(['EXPENSE TYPE BREAKDOWN', 'Shop Cash (Rs.)', 'Shop Count', 'Back Cash (Rs.)', 'Back Count', 'Merged Total (Rs.)', 'Total Count', 'Share %'].map(escapeCsvCell).join(','));
  for (const t of report.typeRows) {
    lines.push([t.expenseType, t.shopExpenseTotal, t.shopExpenseCount, t.backExpenseTotal, t.backExpenseCount, t.mergedExpenseTotal, t.mergedExpenseCount, `${t.sharePercent}%`].map(escapeCsvCell).join(','));
  }
  lines.push('');

  // Section 3B: Shop Cash Button-Wise Breakdown
  lines.push(['SHOP CASH BUTTON RECORDS', 'Total Entries', 'Total Amount (Rs.)', 'Today Entries', 'Today Amount (Rs.)'].map(escapeCsvCell).join(','));
  for (const b of report.shopCashButtonRows) {
    lines.push([b.buttonLabel, b.entryCount, b.totalAmount, b.todayCount, b.todayAmount].map(escapeCsvCell).join(','));
  }
  lines.push(['GRAND TOTAL', report.shopCashButtonGrandTotal.totalEntries, report.shopCashButtonGrandTotal.totalAmount, report.shopCashButtonGrandTotal.todayEntries, report.shopCashButtonGrandTotal.todayAmount].map(escapeCsvCell).join(','));
  lines.push('');

  // Section 4: Detailed Expense Entries
  lines.push(['DETAILED EXPENSE ENTRIES', 'Account Category', 'Expense Type', 'User', 'Role', 'Description', 'Amount (Rs.)'].map(escapeCsvCell).join(','));
  for (const e of report.expenses) {
    lines.push([
      e.date,
      e.account === 'shop_cash' ? 'Shop Cash' : 'Back Cash',
      e.expenseType,
      e.userName,
      e.userRole,
      e.description,
      e.amount
    ].map(escapeCsvCell).join(','));
  }

  return lines.join('\n');
}
