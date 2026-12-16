/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BellRing,
  BookOpen,
  Boxes,
  Building2,
  Calendar,
  Download,
  FileBarChart2,
  HardDrive,
  History,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShoppingCart,
  Signal,
  Smartphone,
  Tag,
  Truck,
  UserCheck,
  Users
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import {
  EASYLOAD_NETWORKS,
  EasyloadNetwork,
  buildEasyloadPurchaseCsv,
  buildEasyloadPurchaseReport
} from '../core/easyloadPurchaseEngine';
import {
  ExpenseAccountCategory,
  buildExpenseIncomeCsv,
  buildExpenseIncomeReport
} from '../core/expenseReportEngine';
import {
  buildAuditLogsCsv,
  buildAuditLogsReport,
  buildBackCashWalletCsv,
  buildBackCashWalletReport,
  buildCustomerKhataCsv,
  buildCustomerKhataReport,
  buildDailyCashBookCsv,
  buildDailyCashBookReport,
  buildDriveVaultLogCsv,
  buildDriveVaultLogReport,
  buildEasyloadDailySaleCsv,
  buildEasyloadDailySaleReport,
  buildInventoryValuationCsv,
  buildInventoryValuationReport,
  buildMonthlyAnalyticsCsv,
  buildMonthlyAnalyticsReport,
  buildPosSalesCsv,
  buildPosSalesReport,
  buildPriceMarginSheetCsv,
  buildPriceMarginSheetReport,
  buildRemindersFollowUpCsv,
  buildRemindersFollowUpReport,
  buildStaffPerformanceCsv,
  buildStaffPerformanceReport,
  buildWholesalerPayablesCsv,
  buildWholesalerPayablesReport
} from '../core/allModulesReportsEngine';
import { loadLocalShopReceipts } from '../services/googleDriveVaultService';
import { superAdminService } from '../superadmin/superAdminService';
import type { ControllableModuleId } from '../superadmin/types';
import { ExpenseIncomeReportSection } from '../components/ExpenseIncomeReportSection';
import {
  BackCashWalletSection,
  DailyCashBookSection,
  EasyloadDailySaleSection,
  MonthlyAnalyticsSection
} from '../components/reports/CashWalletReportsSection';
import {
  CustomerKhataSection,
  InventoryValuationSection,
  PosSalesSection,
  PriceMarginSheetSection,
  WholesalerPayablesSection
} from '../components/reports/KhataSalesStockReportsSection';
import {
  AuditLogsSection,
  DriveVaultLogSection,
  RemindersFollowUpSection,
  StaffPerformanceSection
} from '../components/reports/OpsAuditVaultReportsSection';

type ReportTabId =
  | 'daily_cash_book'
  | 'back_cash_wallet'
  | 'easyload_purchase'
  | 'easyload_sale'
  | 'expense_income'
  | 'customer_khata'
  | 'wholesaler_payables'
  | 'pos_sales'
  | 'inventory_valuation'
  | 'price_margin'
  | 'monthly_analytics'
  | 'reminders_followup'
  | 'audit_logs'
  | 'staff_performance'
  | 'drive_vault_log';

type DatePreset = 'all' | 'today' | '7d' | 'month' | 'last_month' | 'custom';
type TableMode = 'detailed' | 'date_wise';

interface ReportTabMeta {
  id: ReportTabId;
  label: string;
  shortLabel: string;
  group: 'cash' | 'khata_stock' | 'analytics_audit';
  moduleId?: ControllableModuleId;
  ownerOnly?: boolean;
  managerOrOwner?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_REPORT_TABS: ReportTabMeta[] = [
  {
    id: 'daily_cash_book',
    label: 'Daily Cash Book (روزنامچہ)',
    shortLabel: 'Daily Cash',
    group: 'cash',
    moduleId: 'daily_cash',
    icon: BookOpen
  },
  {
    id: 'back_cash_wallet',
    label: 'Back Cash & Wallet (بیک کیش)',
    shortLabel: 'Back Cash',
    group: 'cash',
    moduleId: 'back_cash',
    managerOrOwner: true,
    icon: Building2
  },
  {
    id: 'easyload_purchase',
    label: 'EasyLoad Purchase (لوڈ خریداری)',
    shortLabel: 'Load Purchase',
    group: 'cash',
    moduleId: 'easyload',
    icon: Smartphone
  },
  {
    id: 'easyload_sale',
    label: 'EasyLoad Sale & Comm (لوڈ سیل)',
    shortLabel: 'Load Sale',
    group: 'cash',
    moduleId: 'easyload',
    icon: Signal
  },
  {
    id: 'expense_income',
    label: 'Expense & Income (آمدن و اخراجات)',
    shortLabel: 'Expenses',
    group: 'cash',
    moduleId: 'expenses',
    icon: Receipt
  },
  {
    id: 'customer_khata',
    label: 'Customer Udhar Khata (کسٹمر ادھار)',
    shortLabel: 'Customer Khata',
    group: 'khata_stock',
    moduleId: 'customer',
    icon: Users
  },
  {
    id: 'wholesaler_payables',
    label: 'Wholesaler Payables (ہول سیلر)',
    shortLabel: 'Wholesalers',
    group: 'khata_stock',
    moduleId: 'wholesaler',
    icon: Truck
  },
  {
    id: 'pos_sales',
    label: 'POS Counter Sales (کاؤنٹر سیل)',
    shortLabel: 'POS Sales',
    group: 'khata_stock',
    moduleId: 'pos',
    icon: ShoppingCart
  },
  {
    id: 'inventory_valuation',
    label: 'Bottle Stock & Valuation (اسٹاک)',
    shortLabel: 'Stock & Value',
    group: 'khata_stock',
    moduleId: 'bottle_stock',
    icon: Boxes
  },
  {
    id: 'price_margin',
    label: 'Items Price & Margin (ریٹ لسٹ)',
    shortLabel: 'Price Margin',
    group: 'khata_stock',
    moduleId: 'items_price',
    icon: Tag
  },
  {
    id: 'monthly_analytics',
    label: 'Monthly Bachat Analytics (ماہانہ)',
    shortLabel: 'Monthly',
    group: 'analytics_audit',
    moduleId: 'monthly_summary',
    ownerOnly: true,
    icon: BarChart3
  },
  {
    id: 'reminders_followup',
    label: 'Reminders Follow-Up (ریمائنڈرز)',
    shortLabel: 'Reminders',
    group: 'analytics_audit',
    moduleId: 'reminders',
    icon: BellRing
  },
  {
    id: 'audit_logs',
    label: 'Audit, Edit & Deleted Logs (آڈٹ)',
    shortLabel: 'Audit Logs',
    group: 'analytics_audit',
    moduleId: 'deleted_history',
    ownerOnly: true,
    icon: History
  },
  {
    id: 'staff_performance',
    label: 'Staff Activity & Performance (اسٹاف)',
    shortLabel: 'Staff Activity',
    group: 'analytics_audit',
    moduleId: 'staff_management',
    ownerOnly: true,
    icon: UserCheck
  },
  {
    id: 'drive_vault_log',
    label: 'Drive Receipt Vault Log (رسید والٹ)',
    shortLabel: 'Drive Vault',
    group: 'analytics_audit',
    moduleId: 'google_drive_vault',
    managerOrOwner: true,
    icon: HardDrive
  }
];

const VALID_TAB_IDS = new Set<ReportTabId>(ALL_REPORT_TABS.map(t => t.id));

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
    backCashTransactions,
    customers,
    wholesalers,
    easyloadRecords,
    easyloadCommissionConfig,
    bottleItems,
    stockTransactions,
    editHistory,
    deletedHistory,
    staffAccounts,
    reminders,
    setActiveView
  } = usePOS();

  const isStoreAdmin = Boolean(
    currentUser?.isGoogleUser ||
      currentUser?.role === 'admin' ||
      currentUser?.role === 'super_admin'
  );
  const isManagerOrAdmin = isStoreAdmin || currentUser?.role === 'manager';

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

  // Compute RBAC + Super Admin / Shop Module Lock permissions
  const permittedTabs = useMemo(() => {
    const userWithShop = {
      ...currentUser,
      shopId: currentShop?.id || currentUser?.shopId || 'default_shop'
    };
    return ALL_REPORT_TABS.filter(tab => {
      if (tab.ownerOnly && !isStoreAdmin) return false;
      if (tab.managerOrOwner && !isManagerOrAdmin) return false;
      if (tab.moduleId) {
        const lock = superAdminService.isModuleUnlockedForUser(tab.moduleId, userWithShop);
        if (!lock.unlocked) return false;
      }
      return true;
    });
  }, [currentShop?.id, currentUser, isManagerOrAdmin, isStoreAdmin]);

  const [activeReportTab, setActiveReportTab] = useState<ReportTabId>(() => {
    try {
      const requested = sessionStorage.getItem('nh_reports_initial_tab') as ReportTabId | null;
      if (requested && VALID_TAB_IDS.has(requested)) {
        sessionStorage.removeItem('nh_reports_initial_tab');
        return requested;
      }
    } catch {}
    return 'daily_cash_book';
  });

  // Fallback to first permitted tab if user lacks permission for active tab
  useEffect(() => {
    if (permittedTabs.length > 0 && !permittedTabs.some(t => t.id === activeReportTab)) {
      setActiveReportTab(permittedTabs[0].id);
    }
  }, [activeReportTab, permittedTabs]);

  // Shared Date & Search Filters
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tableMode, setTableMode] = useState<TableMode>('detailed');

  // Module-Specific Filters
  const [networkFilter, setNetworkFilter] = useState<'all' | EasyloadNetwork>('all');
  const [expAccountFilter, setExpAccountFilter] = useState<'all' | ExpenseAccountCategory>('all');
  const [expUserFilter, setExpUserFilter] = useState<string>('all');
  const [expTypeFilter, setExpTypeFilter] = useState<string>('all');
  const [dailyCashTypeFilter, setDailyCashTypeFilter] = useState<string>('all');
  const [backCashTypeFilter, setBackCashTypeFilter] = useState<string>('all');
  const [customerStatusFilter, setCustomerStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [wholesalerStatusFilter, setWholesalerStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'low' | 'out' | 'healthy'>('all');
  const [priceCategoryFilter, setPriceCategoryFilter] = useState<string>('all');
  const [monthlyYearFilter, setMonthlyYearFilter] = useState<string>('all');
  const [reminderStatusFilter, setReminderStatusFilter] = useState<
    'all' | 'pending' | 'overdue' | 'completed' | 'incomplete'
  >('all');
  const [reminderTypeFilter, setReminderTypeFilter] = useState<string>('all');
  const [driveCategoryFilter, setDriveCategoryFilter] = useState<string>('all');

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
    setSearchQuery('');
    setNetworkFilter('all');
    setExpAccountFilter('all');
    setExpUserFilter('all');
    setExpTypeFilter('all');
    setDailyCashTypeFilter('all');
    setBackCashTypeFilter('all');
    setCustomerStatusFilter('all');
    setWholesalerStatusFilter('all');
    setStockStatusFilter('all');
    setPriceCategoryFilter('all');
    setMonthlyYearFilter('all');
    setReminderStatusFilter('all');
    setReminderTypeFilter('all');
    setDriveCategoryFilter('all');
  };

  const effectiveExpUserFilter = isStoreAdmin ? expUserFilter : myUserKey;

  // --------------------------------------------------------------------------
  // Computed Reports (100% Offline-First, Memoized per active tab + inputs)
  // --------------------------------------------------------------------------
  const easyloadPurchaseReport = useMemo(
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
    [dailyTransactions, easyloadRecords, easyloadCommissionConfig, fromDate, toDate, networkFilter, searchQuery]
  );

  const expenseIncomeReport = useMemo(
    () =>
      buildExpenseIncomeReport({
        dailyTransactions,
        backCashTransactions,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        accountFilter: expAccountFilter,
        userFilter: effectiveExpUserFilter,
        expenseTypeFilter: expTypeFilter,
        searchQuery,
        includeLegacyCashOut: true
      }),
    [
      dailyTransactions,
      backCashTransactions,
      fromDate,
      toDate,
      expAccountFilter,
      effectiveExpUserFilter,
      expTypeFilter,
      searchQuery
    ]
  );

  const dailyCashReport = useMemo(
    () =>
      buildDailyCashBookReport({
        dailyTransactions,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        txTypeFilter: dailyCashTypeFilter,
        searchQuery
      }),
    [dailyTransactions, fromDate, toDate, dailyCashTypeFilter, searchQuery]
  );

  const backCashReport = useMemo(
    () =>
      buildBackCashWalletReport({
        backCashTransactions,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        typeFilter: backCashTypeFilter,
        searchQuery
      }),
    [backCashTransactions, fromDate, toDate, backCashTypeFilter, searchQuery]
  );

  const easyloadSaleReport = useMemo(
    () =>
      buildEasyloadDailySaleReport({
        easyloadRecords,
        commissionConfig: easyloadCommissionConfig,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        networkFilter,
        searchQuery
      }),
    [easyloadRecords, easyloadCommissionConfig, fromDate, toDate, networkFilter, searchQuery]
  );

  const customerKhataReport = useMemo(
    () =>
      buildCustomerKhataReport({
        customers,
        dailyTransactions,
        statusFilter: customerStatusFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [customers, dailyTransactions, customerStatusFilter, fromDate, toDate, searchQuery]
  );

  const wholesalerReport = useMemo(
    () =>
      buildWholesalerPayablesReport({
        wholesalers,
        dailyTransactions,
        statusFilter: wholesalerStatusFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [wholesalers, dailyTransactions, wholesalerStatusFilter, fromDate, toDate, searchQuery]
  );

  const posSalesReport = useMemo(
    () =>
      buildPosSalesReport({
        dailyTransactions,
        stockTransactions,
        bottleItems,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [dailyTransactions, stockTransactions, bottleItems, fromDate, toDate, searchQuery]
  );

  const inventoryReport = useMemo(
    () =>
      buildInventoryValuationReport({
        bottleItems,
        stockTransactions,
        stockStatusFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [bottleItems, stockTransactions, stockStatusFilter, fromDate, toDate, searchQuery]
  );

  const priceMarginReport = useMemo(
    () =>
      buildPriceMarginSheetReport({
        bottleItems,
        categoryFilter: priceCategoryFilter,
        searchQuery
      }),
    [bottleItems, priceCategoryFilter, searchQuery]
  );

  const monthlyAnalyticsReport = useMemo(
    () =>
      buildMonthlyAnalyticsReport({
        dailyTransactions,
        backCashTransactions,
        easyloadRecords,
        commissionConfig: easyloadCommissionConfig,
        yearFilter: monthlyYearFilter
      }),
    [dailyTransactions, backCashTransactions, easyloadRecords, easyloadCommissionConfig, monthlyYearFilter]
  );

  const remindersReport = useMemo(
    () =>
      buildRemindersFollowUpReport({
        reminders,
        statusFilter: reminderStatusFilter,
        typeFilter: reminderTypeFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [reminders, reminderStatusFilter, reminderTypeFilter, fromDate, toDate, searchQuery]
  );

  const auditLogsReport = useMemo(
    () =>
      buildAuditLogsReport({
        editHistory,
        deletedHistory,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [editHistory, deletedHistory, fromDate, toDate, searchQuery]
  );

  const staffPerfReport = useMemo(
    () =>
      buildStaffPerformanceReport({
        staffAccounts,
        dailyTransactions,
        backCashTransactions,
        stockTransactions,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [staffAccounts, dailyTransactions, backCashTransactions, stockTransactions, fromDate, toDate, searchQuery]
  );

  const driveVaultReceipts = useMemo(() => {
    const shopId = currentShop?.id || currentUser?.shopId || 'default_shop';
    return loadLocalShopReceipts(shopId);
  }, [currentShop?.id, currentUser?.shopId, activeReportTab]);

  const driveVaultReport = useMemo(
    () =>
      buildDriveVaultLogReport({
        receipts: driveVaultReceipts,
        categoryFilter: driveCategoryFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        searchQuery
      }),
    [driveVaultReceipts, driveCategoryFilter, fromDate, toDate, searchQuery]
  );

  const dateRateLabels = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const entry of easyloadPurchaseReport.entries) {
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
  }, [easyloadPurchaseReport.entries]);

  const hasActiveFilters =
    datePreset !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    networkFilter !== 'all' ||
    dailyCashTypeFilter !== 'all' ||
    backCashTypeFilter !== 'all' ||
    customerStatusFilter !== 'all' ||
    wholesalerStatusFilter !== 'all' ||
    stockStatusFilter !== 'all' ||
    priceCategoryFilter !== 'all' ||
    reminderStatusFilter !== 'all' ||
    reminderTypeFilter !== 'all' ||
    driveCategoryFilter !== 'all' ||
    Boolean(searchQuery.trim());

  const activeTabHasRows = useMemo(() => {
    switch (activeReportTab) {
      case 'daily_cash_book':
        return dailyCashReport.entries.length > 0;
      case 'back_cash_wallet':
        return backCashReport.entries.length > 0;
      case 'easyload_purchase':
        return easyloadPurchaseReport.entries.length > 0;
      case 'easyload_sale':
        return easyloadSaleReport.rows.length > 0;
      case 'expense_income':
        return expenseIncomeReport.expenses.length > 0 || expenseIncomeReport.incomes.length > 0;
      case 'customer_khata':
        return customerKhataReport.bills.length > 0 || customerKhataReport.recoveryHistory.length > 0;
      case 'wholesaler_payables':
        return wholesalerReport.bills.length > 0 || wholesalerReport.paymentHistory.length > 0;
      case 'pos_sales':
        return posSalesReport.invoices.length > 0 || posSalesReport.topItems.length > 0;
      case 'inventory_valuation':
        return inventoryReport.items.length > 0 || inventoryReport.movements.length > 0;
      case 'price_margin':
        return priceMarginReport.items.length > 0;
      case 'monthly_analytics':
        return monthlyAnalyticsReport.months.length > 0;
      case 'reminders_followup':
        return remindersReport.items.length > 0;
      case 'audit_logs':
        return auditLogsReport.edits.length > 0 || auditLogsReport.deletes.length > 0;
      case 'staff_performance':
        return staffPerfReport.rows.length > 0;
      case 'drive_vault_log':
        return driveVaultReport.receipts.length > 0;
      default:
        return false;
    }
  }, [
    activeReportTab,
    dailyCashReport,
    backCashReport,
    easyloadPurchaseReport,
    easyloadSaleReport,
    expenseIncomeReport,
    customerKhataReport,
    wholesalerReport,
    posSalesReport,
    inventoryReport,
    priceMarginReport,
    monthlyAnalyticsReport,
    remindersReport,
    auditLogsReport,
    staffPerfReport,
    driveVaultReport
  ]);

  const handleExportCsv = () => {
    if (!activeTabHasRows) return;
    const dateStamp = formatLocalDate(new Date());
    let csv = '';
    let filename = `nh-pos-report-${dateStamp}.csv`;

    switch (activeReportTab) {
      case 'daily_cash_book':
        csv = buildDailyCashBookCsv(dailyCashReport);
        filename = `daily-cash-book-${dateStamp}.csv`;
        break;
      case 'back_cash_wallet':
        csv = buildBackCashWalletCsv(backCashReport);
        filename = `back-cash-wallet-${dateStamp}.csv`;
        break;
      case 'easyload_purchase':
        csv = buildEasyloadPurchaseCsv(easyloadPurchaseReport.entries);
        filename = `easyload-purchase-report-${dateStamp}.csv`;
        break;
      case 'easyload_sale':
        csv = buildEasyloadDailySaleCsv(easyloadSaleReport);
        filename = `easyload-daily-sale-${dateStamp}.csv`;
        break;
      case 'expense_income':
        csv = buildExpenseIncomeCsv(expenseIncomeReport);
        filename = `expense-income-report-${dateStamp}.csv`;
        break;
      case 'customer_khata':
        csv = buildCustomerKhataCsv(customerKhataReport);
        filename = `customer-udhar-khata-${dateStamp}.csv`;
        break;
      case 'wholesaler_payables':
        csv = buildWholesalerPayablesCsv(wholesalerReport);
        filename = `wholesaler-payables-${dateStamp}.csv`;
        break;
      case 'pos_sales':
        csv = buildPosSalesCsv(posSalesReport);
        filename = `pos-counter-sales-${dateStamp}.csv`;
        break;
      case 'inventory_valuation':
        csv = buildInventoryValuationCsv(inventoryReport);
        filename = `inventory-valuation-${dateStamp}.csv`;
        break;
      case 'price_margin':
        csv = buildPriceMarginSheetCsv(priceMarginReport);
        filename = `items-price-margin-${dateStamp}.csv`;
        break;
      case 'monthly_analytics':
        csv = buildMonthlyAnalyticsCsv(monthlyAnalyticsReport);
        filename = `monthly-analytics-${dateStamp}.csv`;
        break;
      case 'reminders_followup':
        csv = buildRemindersFollowUpCsv(remindersReport);
        filename = `reminders-followup-${dateStamp}.csv`;
        break;
      case 'audit_logs':
        csv = buildAuditLogsCsv(auditLogsReport);
        filename = `audit-edit-deleted-logs-${dateStamp}.csv`;
        break;
      case 'staff_performance':
        csv = buildStaffPerformanceCsv(staffPerfReport);
        filename = `staff-activity-performance-${dateStamp}.csv`;
        break;
      case 'drive_vault_log':
        csv = buildDriveVaultLogCsv(driveVaultReport);
        filename = `drive-receipt-vault-log-${dateStamp}.csv`;
        break;
    }

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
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
  const activeTabMeta = ALL_REPORT_TABS.find(t => t.id === activeReportTab);

  // Use shared Date + Search bar for tabs that consume fromDate/toDate/searchQuery
  // (exclude easyload_purchase, expense_income which have custom bars, and monthly_analytics which uses yearFilter only)
  const showSharedFilterBar =
    activeReportTab !== 'easyload_purchase' &&
    activeReportTab !== 'expense_income' &&
    activeReportTab !== 'monthly_analytics';
  const showSharedDateControls = activeReportTab !== 'price_margin';

  return (
    <div className="space-y-4 pb-16">
      {/* Top Bar + Multi-Module Report Directory */}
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
            <div className="min-w-0 flex-1">
              <div className="flex items-start sm:items-center gap-2">
                <FileBarChart2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug flex items-baseline gap-x-2 gap-y-0.5 flex-wrap">
                  <span>Reports Center</span>
                  <span
                    dir="rtl"
                    className="text-sm sm:text-base font-bold text-emerald-700"
                  >
                    رپورٹس سینٹر
                  </span>
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                {shopTitle} · {permittedTabs.length} offline reports
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              disabled={!activeTabHasRows}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={!activeTabHasRows}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Print Heading */}
        <div className="hidden print:block mt-3 pt-2 border-t border-slate-200">
          <div className="text-sm font-bold text-slate-900">{activeTabMeta?.label}</div>
          <div className="text-xs text-slate-500">
            Range: {fromDate || toDate ? `${fromDate || 'Start'} → ${toDate || 'Today'}` : 'All Dates'}
          </div>
        </div>

        {/* All 15 Reports Switcher (Responsive Scroll + Quick Select on Mobile) */}
        <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 print:hidden">
          <div className="sm:hidden">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
              Select Report ({permittedTabs.length} Available)
            </label>
            <select
              value={activeReportTab}
              onChange={e => setActiveReportTab(e.target.value as ReportTabId)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900"
            >
              {permittedTabs.map(tab => (
                <option key={tab.id} value={tab.id}>
                  {tab.label}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden sm:flex flex-wrap items-center gap-1.5">
            {permittedTabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeReportTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveReportTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Shared Date Presets + Custom Dates + Search Bar */}
      {showSharedFilterBar && (
        <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 print:hidden">
          {showSharedDateControls ? (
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
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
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
          ) : (
            hasActiveFilters && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            )
          )}

          <div
            className={`grid grid-cols-1 gap-2.5 ${
              showSharedDateControls ? 'sm:grid-cols-3' : 'sm:grid-cols-1'
            }`}
          >
            {showSharedDateControls && (
              <>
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
              </>
            )}

            <label className="block">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mb-1">
                <Search className="w-3 h-3" />
                <span>Search Name / Note / Amount</span>
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Name, phone, invoice, note..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>
        </section>
      )}

      {/* 1.1 Daily Cash Book */}
      {activeReportTab === 'daily_cash_book' && (
        <DailyCashBookSection
          report={dailyCashReport}
          txTypeFilter={dailyCashTypeFilter}
          onTxTypeFilterChange={setDailyCashTypeFilter}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveFilters || dailyCashTypeFilter !== 'all'}
        />
      )}

      {/* 1.2 Back Cash & Wallet */}
      {activeReportTab === 'back_cash_wallet' && (
        <BackCashWalletSection
          report={backCashReport}
          typeFilter={backCashTypeFilter}
          onTypeFilterChange={setBackCashTypeFilter}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveFilters || backCashTypeFilter !== 'all'}
        />
      )}

      {/* EasyLoad Purchase Report (Existing) */}
      {activeReportTab === 'easyload_purchase' && (
        <>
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

          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Total Cash Paid (نقد ادا)</div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatRs(easyloadPurchaseReport.grandTotals.totalPaid)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">SIM Balance Received (کل لوڈ)</div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {formatRs(easyloadPurchaseReport.grandTotals.totalReceived)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Commission Earned ({easyloadPurchaseReport.grandTotals.rateSummaryLabel})
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
                {formatRs(easyloadPurchaseReport.grandTotals.totalCommission)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Entries / Active Days</div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {easyloadPurchaseReport.grandTotals.totalEntries}{' '}
                <span className="text-xs font-sans font-medium text-slate-500">
                  / {easyloadPurchaseReport.grandTotals.activeDays}d
                </span>
              </div>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {tableMode === 'detailed'
                  ? `EasyLoad Purchase History (${easyloadPurchaseReport.entries.length})`
                  : `Date-Wise Purchase Summary (${easyloadPurchaseReport.dateSummaries.length} days)`}
              </h2>
            </div>

            {easyloadPurchaseReport.entries.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700">
                  No EasyLoad purchase entries found.
                </p>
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
                    {easyloadPurchaseReport.entries.map(row => {
                      const meta = NETWORK_META[row.network];
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <span className={`font-bold ${meta.textClass}`}>{meta.label}</span>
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
                          <td className="py-2.5 px-3.5 text-slate-600 max-w-[200px] truncate">
                            {row.note || '—'}
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-500 whitespace-nowrap">
                            {row.createdBy}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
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
                    {easyloadPurchaseReport.dateSummaries.map(day => (
                      <tr key={day.date} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3.5 font-mono font-semibold tabular-nums text-slate-800 whitespace-nowrap">
                          {day.date}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700">
                          {day.jazz > 0 ? formatRs(day.jazz) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700">
                          {day.telenor > 0 ? formatRs(day.telenor) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700">
                          {day.zong > 0 ? formatRs(day.zong) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700">
                          {day.ufone > 0 ? formatRs(day.ufone) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatRs(day.totalPaid)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold tabular-nums text-emerald-700">
                          {formatRs(day.totalReceived)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums text-slate-600">
                          {dateRateLabels[day.date] || easyloadPurchaseReport.grandTotals.rateSummaryLabel}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-amber-700">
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

      {/* 1.3 EasyLoad Daily Sale & Commission */}
      {activeReportTab === 'easyload_sale' && (
        <EasyloadDailySaleSection
          report={easyloadSaleReport}
          networkFilter={networkFilter}
          onNetworkFilterChange={setNetworkFilter}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveFilters}
        />
      )}

      {/* Expense & Income Report (Existing) */}
      {activeReportTab === 'expense_income' && (
        <ExpenseIncomeReportSection
          report={expenseIncomeReport}
          datePreset={datePreset}
          fromDate={fromDate}
          toDate={toDate}
          accountFilter={expAccountFilter}
          userFilter={effectiveExpUserFilter}
          expenseTypeFilter={expTypeFilter}
          searchQuery={searchQuery}
          isStoreAdmin={isStoreAdmin}
          currentUserLabel={`${currentUser?.name || currentUser?.username || 'Staff'} (${currentUser?.role || 'user'})`}
          onPresetClick={handlePresetClick}
          onFromDateChange={val => {
            setDatePreset('custom');
            setFromDate(val);
          }}
          onToDateChange={val => {
            setDatePreset('custom');
            setToDate(val);
          }}
          onAccountFilterChange={setExpAccountFilter}
          onUserFilterChange={setExpUserFilter}
          onExpenseTypeFilterChange={setExpTypeFilter}
          onSearchQueryChange={setSearchQuery}
          onResetFilters={handleResetFilters}
        />
      )}

      {/* 1.4 Customer Udhar Khata */}
      {activeReportTab === 'customer_khata' && (
        <CustomerKhataSection
          report={customerKhataReport}
          statusFilter={customerStatusFilter}
          onStatusFilterChange={setCustomerStatusFilter}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveFilters || customerStatusFilter !== 'all'}
        />
      )}

      {/* 1.5 Wholesaler Payables */}
      {activeReportTab === 'wholesaler_payables' && (
        <WholesalerPayablesSection
          report={wholesalerReport}
          statusFilter={wholesalerStatusFilter}
          onStatusFilterChange={setWholesalerStatusFilter}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveFilters || wholesalerStatusFilter !== 'all'}
        />
      )}

      {/* 1.6 POS Counter Sales */}
      {activeReportTab === 'pos_sales' && (
        <PosSalesSection
          report={posSalesReport}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveFilters}
        />
      )}

      {/* 1.7 Bottle Stock & Inventory Valuation */}
      {activeReportTab === 'inventory_valuation' && (
        <InventoryValuationSection
          report={inventoryReport}
          stockStatusFilter={stockStatusFilter}
          onStockStatusFilterChange={setStockStatusFilter}
        />
      )}

      {/* 1.8 Items Price List & Margin Sheet */}
      {activeReportTab === 'price_margin' && (
        <PriceMarginSheetSection
          report={priceMarginReport}
          categoryFilter={priceCategoryFilter}
          onCategoryFilterChange={setPriceCategoryFilter}
        />
      )}

      {/* 1.9 Monthly Analytics */}
      {activeReportTab === 'monthly_analytics' && (
        <MonthlyAnalyticsSection
          report={monthlyAnalyticsReport}
          yearFilter={monthlyYearFilter}
          onYearFilterChange={setMonthlyYearFilter}
        />
      )}

      {/* 1.10 Reminders Follow-Up */}
      {activeReportTab === 'reminders_followup' && (
        <RemindersFollowUpSection
          report={remindersReport}
          statusFilter={reminderStatusFilter}
          onStatusFilterChange={setReminderStatusFilter}
          typeFilter={reminderTypeFilter}
          onTypeFilterChange={setReminderTypeFilter}
        />
      )}

      {/* 1.11 Audit, Edit History & Deleted Logs */}
      {activeReportTab === 'audit_logs' && <AuditLogsSection report={auditLogsReport} />}

      {/* 1.12 Staff Activity & Counter Performance */}
      {activeReportTab === 'staff_performance' && (
        <StaffPerformanceSection report={staffPerfReport} />
      )}

      {/* 1.13 Google Drive Receipt Vault Log */}
      {activeReportTab === 'drive_vault_log' && (
        <DriveVaultLogSection
          report={driveVaultReport}
          categoryFilter={driveCategoryFilter}
          onCategoryFilterChange={setDriveCategoryFilter}
        />
      )}
    </div>
  );
};
