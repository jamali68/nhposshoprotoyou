/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  AreaChart as AreaChartIcon,
  BarChart3,
  Boxes,
  CalendarClock,
  CreditCard,
  Eye,
  EyeOff,
  FileBarChart2,
  Lock,
  Package,
  PieChart as PieChartIcon,
  Radio,
  Receipt,
  ShoppingCart,
  Tags,
  TrendingUp,
  Truck,
  Users,
  Wallet
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { usePOS } from '../context/POSContext';
import { DateNavigator } from '../components/DateNavigator';
import { superAdminService } from '../superadmin/superAdminService';
import { ControllableModuleId } from '../superadmin/types';
import { computeInventoryDashboardMetrics } from '../core/inventoryDashboardEngine';

const BAR_COLORS = ['#10b981', '#6366f1', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6'];
const PAYMENT_COLORS = {
  cash: '#10b981',
  udhar: '#f59e0b',
  digital: '#6366f1'
};

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(val);
}

export const InventoryDashboardView: React.FC = () => {
  const {
    filterDate,
    setFilterDate,
    yesterdayDate,
    isPrivacyOn,
    setActiveView,
    bottleItems,
    stockTransactions,
    customers,
    wholesalers,
    getShopCashStats,
    getBackCashTotal,
    getEasyloadSaleSummary,
    getBachatProfit,
    currentUser,
    currentShop
  } = usePOS();

  const [, setPermTick] = useState(0);
  useEffect(() => {
    const onPermChange = () => setPermTick(t => t + 1);
    window.addEventListener('taj_module_control_updated', onPermChange);
    return () => window.removeEventListener('taj_module_control_updated', onPermChange);
  }, []);

  const isModuleLocked = (moduleId: ControllableModuleId): boolean => {
    const check = superAdminService.isModuleUnlockedForUser(moduleId, {
      ...currentUser,
      shopId: currentShop?.id || currentUser?.shopId
    });
    return !check.unlocked;
  };

  // Core Inventory Dashboard analytics + 30-day chart data
  const inv = useMemo(
    () =>
      computeInventoryDashboardMetrics(
        bottleItems,
        stockTransactions,
        customers,
        wholesalers,
        filterDate
      ),
    [bottleItems, stockTransactions, customers, wholesalers, filterDate]
  );

  // Cross-dashboard income from JazzCash / EasyLoad / Shop Counter
  const shopStats = getShopCashStats(filterDate);
  const backCashTotal = getBackCashTotal(filterDate);
  const easyloadToday = getEasyloadSaleSummary(filterDate);
  const easyloadYesterday = getEasyloadSaleSummary(yesterdayDate);
  const bachat = getBachatProfit(filterDate);

  const combinedTotalProfit = Math.round(inv.daily.netProfit + bachat.totalNetBachat);

  // Chart controls
  const [chartType, setChartType] = useState<'bar' | 'area'>('bar');
  const [chartRange, setChartRange] = useState<7 | 14 | 30>(7);
  const [sticksTab, setSticksTab] = useState<'products' | 'categories' | 'stock'>('products');
  const [paymentScope, setPaymentScope] = useState<'today' | 'month'>('month');
  const [watchlistTab, setWatchlistTab] = useState<'expiry' | 'stock'>('expiry');

  // Privacy state
  const [boxPrivacy, setBoxPrivacy] = useState<{
    sale: boolean;
    profit: boolean;
    recovery: boolean;
    stockVal: boolean;
    crossIncome: boolean;
  }>({
    sale: isPrivacyOn,
    profit: isPrivacyOn,
    recovery: isPrivacyOn,
    stockVal: isPrivacyOn,
    crossIncome: isPrivacyOn
  });

  const areAllHidden =
    boxPrivacy.sale &&
    boxPrivacy.profit &&
    boxPrivacy.recovery &&
    boxPrivacy.stockVal &&
    boxPrivacy.crossIncome;

  const handleMasterPrivacyToggle = () => {
    const nextVal = !areAllHidden;
    setBoxPrivacy({
      sale: nextVal,
      profit: nextVal,
      recovery: nextVal,
      stockVal: nextVal,
      crossIncome: nextVal
    });
  };

  const toggleSingleBoxPrivacy = (
    key: keyof typeof boxPrivacy,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    setBoxPrivacy(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const formatMoney = (val: number, hidden: boolean) => {
    if (hidden) return 'Rs. ****';
    return `Rs. ${Math.round(val).toLocaleString()}`;
  };

  const formattedDate = (() => {
    const parts = (filterDate || '').split('-').map(Number);
    const localDate =
      parts.length === 3 && !parts.some(Number.isNaN)
        ? new Date(parts[0], parts[1] - 1, parts[2])
        : new Date();
    return localDate.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  })();

  // Sliced chart series (7D / 14D / 30D)
  const visibleTrend = useMemo(
    () => inv.trend30Days.slice(-chartRange),
    [inv.trend30Days, chartRange]
  );

  const periodTotals = useMemo(() => {
    let sales = 0;
    let profit = 0;
    let purchases = 0;
    let bills = 0;
    for (const pt of visibleTrend) {
      sales += pt.sales;
      profit += pt.profit;
      purchases += pt.purchases;
      bills += pt.bills;
    }
    return {
      sales,
      profit,
      purchases,
      bills,
      avgSale: visibleTrend.length > 0 ? Math.round(sales / visibleTrend.length) : 0
    };
  }, [visibleTrend]);

  // Active horizontal sticks dataset (falls back gracefully to Stock Value sticks if no sales yet)
  const activeSticks = useMemo(() => {
    if (sticksTab === 'products') {
      return inv.topProductsMonth.length > 0 ? inv.topProductsMonth : inv.categoryStockValue;
    }
    if (sticksTab === 'categories') {
      return inv.categorySalesMonth.length > 0 ? inv.categorySalesMonth : inv.categoryStockValue;
    }
    return inv.categoryStockValue;
  }, [sticksTab, inv.topProductsMonth, inv.categorySalesMonth, inv.categoryStockValue]);

  const isFallbackStockSticks =
    (sticksTab === 'products' && inv.topProductsMonth.length === 0) ||
    (sticksTab === 'categories' && inv.categorySalesMonth.length === 0) ||
    sticksTab === 'stock';

  const maxStickVal = useMemo(
    () => activeSticks.reduce((max, s) => Math.max(max, s.value), 0) || 1,
    [activeSticks]
  );

  // Payment Mix donut data
  const paymentSummarySource = paymentScope === 'today' ? inv.daily : inv.monthly;
  const paymentMixData = useMemo(() => {
    const raw = [
      { key: 'cash', name: 'Cash', value: Math.max(0, Math.round(paymentSummarySource.cashSales)), color: PAYMENT_COLORS.cash },
      { key: 'udhar', name: 'Udhar / Credit', value: Math.max(0, Math.round(paymentSummarySource.creditSales)), color: PAYMENT_COLORS.udhar },
      { key: 'digital', name: 'Digital / Bank', value: Math.max(0, Math.round(paymentSummarySource.digitalSales)), color: PAYMENT_COLORS.digital }
    ];
    return raw.filter(item => item.value > 0);
  }, [paymentSummarySource]);

  const paymentMixTotal = useMemo(
    () => paymentMixData.reduce((acc, p) => acc + p.value, 0),
    [paymentMixData]
  );

  // Stock Health percentages
  const totalExpiryAlerts = inv.expiredItems.length + inv.nearExpiryItems.length;
  const totalStockAlerts = inv.outOfStockItems.length + inv.lowStockItems.length;
  const skuDenominator = Math.max(1, inv.totalSkus);
  const healthyPct = Math.round((inv.healthyStockCount / skuDenominator) * 100);
  const lowPct = Math.round((inv.lowStockItems.length / skuDenominator) * 100);
  const outPct = Math.round((inv.outOfStockItems.length / skuDenominator) * 100);

  const expiryWatchlist = useMemo(
    () => [...inv.expiredItems, ...inv.nearExpiryItems].slice(0, 7),
    [inv.expiredItems, inv.nearExpiryItems]
  );
  const stockWatchlist = useMemo(
    () => [...inv.outOfStockItems, ...inv.lowStockItems].slice(0, 7),
    [inv.outOfStockItems, inv.lowStockItems]
  );

  const saleDeltaVsYest = Math.round(inv.daily.netSales - inv.yesterdaySales);
  const profitMarginClamp = Math.max(0, Math.min(100, inv.daily.profitMarginPct));

  return (
    <div className="space-y-4 pb-24 sm:pb-12">
      {/* Clean Top Welcome Card (No duplicate Switch Dashboard toggle — Sidebar handles switching) */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-emerald-700 truncate">
            Assalam-o-Alaikum · Inventory POS
          </p>
          <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5 truncate">
            {currentShop?.shop_name || currentUser?.name || 'Owner'}
          </h2>
        </div>

        <div className="w-full sm:w-auto min-w-0">
          <DateNavigator
            value={filterDate}
            onChange={setFilterDate}
            accentColor="emerald"
            compact
            rightSlot={
              <button
                type="button"
                onClick={handleMasterPrivacyToggle}
                title={areAllHidden ? 'Show All Values' : 'Hide All Values (Privacy)'}
                aria-label={areAllHidden ? 'Show All Values' : 'Hide All Values'}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors shrink-0 cursor-pointer border ${
                  areAllHidden
                    ? 'bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                }`}
              >
                {areAllHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
        </div>
      </div>

      {/* Vibrant 2x2 (Mobile) / 4-Column (Desktop) Executive KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
        {/* 1. Total Inventory Sale */}
        <div
          onClick={() => setActiveView('bottle_stock')}
          className="relative rounded-2xl p-3.5 sm:p-4 text-white bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 shadow-sm cursor-pointer flex flex-col justify-between min-h-[132px] overflow-hidden"
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="text-[11px] font-bold text-emerald-100 truncate">
              Total Sale
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {isModuleLocked('bottle_stock') && (
                <Lock className="w-3 h-3 text-rose-200" aria-label="Locked" />
              )}
              <button
                type="button"
                onClick={e => toggleSingleBoxPrivacy('sale', e)}
                className="w-6 h-6 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center cursor-pointer"
                title={boxPrivacy.sale ? 'Show Sale' : 'Hide Sale'}
              >
                {boxPrivacy.sale ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="my-1.5 min-w-0">
            <p className="text-lg sm:text-2xl font-black font-mono tabular-nums tracking-tight truncate">
              {formatMoney(inv.daily.netSales, boxPrivacy.sale)}
            </p>
            <p className="text-[10px] sm:text-[11px] text-emerald-100/90 font-mono tabular-nums mt-0.5 truncate">
              {inv.daily.billsCount} Bills · {inv.daily.totalSaleQty} Qty
            </p>
          </div>

          <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-1 text-[10px] text-emerald-100 font-mono tabular-nums">
            <span className="truncate">
              {boxPrivacy.sale
                ? 'Month: ****'
                : `Month: Rs. ${Math.round(inv.monthly.netSales).toLocaleString()}`}
            </span>
            {!boxPrivacy.sale && inv.yesterdaySales > 0 && (
              <span className="font-bold shrink-0">
                {saleDeltaVsYest >= 0 ? '+' : ''}
                {formatCompactAxis(saleDeltaVsYest)}
              </span>
            )}
          </div>
        </div>

        {/* 2. Total Inventory Profit */}
        <div
          onClick={() => setActiveView('bottle_stock')}
          className="relative rounded-2xl p-3.5 sm:p-4 text-white bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 shadow-sm cursor-pointer flex flex-col justify-between min-h-[132px] overflow-hidden"
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="text-[11px] font-bold text-indigo-100 truncate">
              Sale Profit (Net)
            </span>
            <button
              type="button"
              onClick={e => toggleSingleBoxPrivacy('profit', e)}
              className="w-6 h-6 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center shrink-0 cursor-pointer"
              title={boxPrivacy.profit ? 'Show Profit' : 'Hide Profit'}
            >
              {boxPrivacy.profit ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="my-1.5 min-w-0">
            <p className="text-lg sm:text-2xl font-black font-mono tabular-nums tracking-tight truncate">
              {formatMoney(inv.daily.netProfit, boxPrivacy.profit)}
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-300"
                  style={{ width: `${Math.max(4, profitMarginClamp)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono tabular-nums font-bold text-amber-200 shrink-0">
                {boxPrivacy.profit
                  ? '***%'
                  : `${inv.daily.profitMarginPct}% of Rs. ${Math.round(inv.daily.netSales).toLocaleString()}`}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-1 text-[10px] text-indigo-100 font-mono tabular-nums">
            <span className="truncate">
              {boxPrivacy.profit
                ? 'Month: ****'
                : `Month: Rs. ${Math.round(inv.monthly.netProfit).toLocaleString()}`}
            </span>
            <span className="shrink-0 text-amber-200 font-bold">
              {boxPrivacy.profit
                ? 'Yest: ****'
                : `Yest: ${formatCompactAxis(Math.round(inv.yesterdayProfit))}`}
            </span>
          </div>
        </div>

        {/* 3. Pending Recovery / Udhar Credit */}
        <div
          onClick={() => setActiveView('customer')}
          className="relative rounded-2xl p-3.5 sm:p-4 text-white bg-gradient-to-br from-amber-500 via-orange-600 to-amber-700 shadow-sm cursor-pointer flex flex-col justify-between min-h-[132px] overflow-hidden"
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="text-[11px] font-bold text-amber-50 truncate">
              Pending Recovery
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {isModuleLocked('customer') && (
                <Lock className="w-3 h-3 text-white" aria-label="Locked" />
              )}
              <button
                type="button"
                onClick={e => toggleSingleBoxPrivacy('recovery', e)}
                className="w-6 h-6 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center cursor-pointer"
                title={boxPrivacy.recovery ? 'Show Recovery' : 'Hide Recovery'}
              >
                {boxPrivacy.recovery ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="my-1.5 min-w-0">
            <p className="text-lg sm:text-2xl font-black font-mono tabular-nums tracking-tight truncate">
              {formatMoney(inv.totalCustomerRecovery, boxPrivacy.recovery)}
            </p>
            <p className="text-[10px] sm:text-[11px] text-amber-100 font-mono tabular-nums mt-0.5 truncate">
              {inv.pendingCustomerCount} Customers Udhar
            </p>
          </div>

          <div
            onClick={e => {
              e.stopPropagation();
              setActiveView('wholesaler');
            }}
            className="pt-2 border-t border-white/20 flex items-center justify-between gap-1 text-[10px] text-amber-50 font-mono tabular-nums"
          >
            <span className="truncate">
              {boxPrivacy.recovery
                ? 'Payable: ****'
                : `Payable: Rs. ${Math.round(inv.totalWholesalerPayable).toLocaleString()}`}
            </span>
          </div>
        </div>

        {/* 4. Expiry, Near Expiry & Stock Alerts */}
        <div
          onClick={() => setActiveView('bottle_stock')}
          className={`relative rounded-2xl p-3.5 sm:p-4 text-white shadow-sm cursor-pointer flex flex-col justify-between min-h-[132px] overflow-hidden ${
            inv.expiredItems.length > 0
              ? 'bg-gradient-to-br from-rose-600 via-rose-700 to-red-800'
              : inv.nearExpiryItems.length > 0
              ? 'bg-gradient-to-br from-amber-600 via-orange-700 to-slate-800'
              : 'bg-gradient-to-br from-slate-800 via-slate-900 to-teal-950'
          }`}
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="text-[11px] font-bold text-white/90 truncate">
              Expiry &amp; Stock
            </span>
            <CalendarClock className="w-4 h-4 text-amber-300 shrink-0" />
          </div>

          <div className="my-1.5 min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg sm:text-2xl font-black font-mono tabular-nums">
                {totalExpiryAlerts}
              </span>
              <span className="text-[11px] font-bold text-white/90 truncate">
                {totalExpiryAlerts === 0 ? 'All Fresh' : 'Expiry Alerts'}
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-white/80 font-mono tabular-nums mt-0.5 truncate">
              {inv.expiredItems.length} Exp · {inv.nearExpiryItems.length} Near
            </p>
          </div>

          <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-1 text-[10px] text-white/90 font-mono tabular-nums">
            <span className="truncate">
              {inv.outOfStockItems.length} Out · {inv.lowStockItems.length} Low
            </span>
            <span className="shrink-0">{inv.totalSkus} SKUs</span>
          </div>
        </div>
      </div>

      {/* PRIMARY INTERACTIVE GRAPH CARD: Sales, Profit & Purchase Bars (Sticks) / Area Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Sales, Profit &amp; Purchase Graph
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Last {chartRange} days ending {formattedDate} · {periodTotals.bills} bills recorded
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Bar (Sticks) vs Area Graph Switcher */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  chartType === 'bar'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Bars</span>
              </button>
              <button
                type="button"
                onClick={() => setChartType('area')}
                className={`inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  chartType === 'area'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <AreaChartIcon className="w-3.5 h-3.5" />
                <span>Graph</span>
              </button>
            </div>

            {/* 7D / 14D / 30D Range Selector */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              {([7, 14, 30] as const).map(days => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setChartRange(days)}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                    chartRange === days
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {days}D
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Period Totals Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
            <span className="text-[10px] font-semibold text-emerald-800 block">
              {chartRange}D Total Sale
            </span>
            <span className="font-mono tabular-nums font-black text-sm text-emerald-700">
              {formatMoney(periodTotals.sales, boxPrivacy.sale)}
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200/70">
            <span className="text-[10px] font-semibold text-indigo-800 block">
              {chartRange}D Net Profit
            </span>
            <span className="font-mono tabular-nums font-black text-sm text-indigo-700">
              {formatMoney(periodTotals.profit, boxPrivacy.profit)}
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-200/70">
            <span className="text-[10px] font-semibold text-amber-800 block">
              {chartRange}D Purchases
            </span>
            <span className="font-mono tabular-nums font-black text-sm text-amber-700">
              {formatMoney(periodTotals.purchases, boxPrivacy.stockVal)}
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-semibold text-slate-600 block">
              Daily Avg Sale
            </span>
            <span className="font-mono tabular-nums font-black text-sm text-slate-900">
              {formatMoney(periodTotals.avgSale, boxPrivacy.sale)}
            </span>
          </div>
        </div>

        {/* Interactive Recharts Canvas */}
        <div className="h-[245px] sm:h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart
                data={visibleTrend}
                margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                barGap={3}
              >
                <defs>
                  <linearGradient id="invSaleBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={1} />
                    <stop offset="100%" stopColor="#047857" stopOpacity={0.85} />
                  </linearGradient>
                  <linearGradient id="invProfitBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={1} />
                    <stop offset="100%" stopColor="#4338ca" stopOpacity={0.85} />
                  </linearGradient>
                  <linearGradient id="invPurchBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#d97706" stopOpacity={0.8} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey={chartRange === 7 ? 'dayLabel' : 'shortLabel'}
                  tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={v => (boxPrivacy.sale ? '***' : formatCompactAxis(Number(v)))}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(15, 23, 42, 0.05)' }}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '12px',
                    color: '#f8fafc',
                    fontSize: '12px',
                    padding: '10px 12px'
                  }}
                  labelStyle={{ color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.shortLabel
                      ? `${payload[0].payload.shortLabel} (${payload[0].payload.dayLabel})`
                      : ''
                  }
                  formatter={(value: unknown, name: unknown) => [
                    boxPrivacy.sale ? 'Rs. ****' : `Rs. ${Number(value || 0).toLocaleString()}`,
                    String(name || '')
                  ]}
                />
                <Bar
                  dataKey="sales"
                  name="Net Sale"
                  fill="url(#invSaleBarGrad)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={26}
                />
                <Bar
                  dataKey="profit"
                  name="Net Profit"
                  fill="url(#invProfitBarGrad)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={26}
                />
                <Bar
                  dataKey="purchases"
                  name="Purchase"
                  fill="url(#invPurchBarGrad)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            ) : (
              <AreaChart
                data={visibleTrend}
                margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="invSaleAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="invProfitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey={chartRange === 7 ? 'dayLabel' : 'shortLabel'}
                  tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={v => (boxPrivacy.sale ? '***' : formatCompactAxis(Number(v)))}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '12px',
                    color: '#f8fafc',
                    fontSize: '12px',
                    padding: '10px 12px'
                  }}
                  labelStyle={{ color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.shortLabel
                      ? `${payload[0].payload.shortLabel} (${payload[0].payload.dayLabel})`
                      : ''
                  }
                  formatter={(value: unknown, name: unknown) => [
                    boxPrivacy.sale ? 'Rs. ****' : `Rs. ${Number(value || 0).toLocaleString()}`,
                    String(name || '')
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Net Sale"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#invSaleAreaGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name="Net Profit"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fill="url(#invProfitAreaGrad)"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Clean Chart Legend Row */}
        <div className="flex items-center justify-center gap-4 flex-wrap text-[11px] font-semibold text-slate-600 pt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
            <span>Net Sale</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" />
            <span>Net Profit</span>
          </span>
          {chartType === 'bar' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
              <span>Purchase</span>
            </span>
          )}
        </div>
      </div>

      {/* 2-Column Visual Analytics: Horizontal Sticks (Top Items/Categories) + Payment Mix Donut & Stock Health Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Left: Horizontal Performance Sticks */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isFallbackStockSticks ? 'Stock Value Sticks' : 'Top Sales Sticks'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isFallbackStockSticks
                    ? 'Category-wise current inventory value'
                    : 'Highest revenue items & profit breakdown'}
                </p>
              </div>

              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto">
                {(
                  [
                    { id: 'products', label: 'Items' },
                    { id: 'categories', label: 'Categories' },
                    { id: 'stock', label: 'Stock Val' }
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSticksTab(tab.id)}
                    className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      sticksTab === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {activeSticks.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Boxes className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">
                  Abhi koi stock ya sale data maujood nahi.
                </p>
                <p className="text-[11px] text-slate-500">
                  Items add aur POS bills banane par colorful sticks yahan live ban jayengi.
                </p>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {activeSticks.map((row, index) => {
                  const pctWidth = Math.max(6, Math.round((row.value / maxStickVal) * 100));
                  const barColor = BAR_COLORS[index % BAR_COLORS.length];
                  return (
                    <div key={`${row.id}_${index}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 truncate">
                          {row.label}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap shrink-0">
                          {formatMoney(row.value, isFallbackStockSticks ? boxPrivacy.stockVal : boxPrivacy.sale)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pctWidth}%`, backgroundColor: barColor }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 font-mono tabular-nums">
                        <span>
                          {row.qty.toLocaleString()} Qty · {row.sharePct}% share
                        </span>
                        <span>
                          {isFallbackStockSticks
                            ? `Cost ${formatMoney(row.secondaryValue, boxPrivacy.stockVal)}`
                            : `Profit ${formatMoney(row.secondaryValue, boxPrivacy.profit)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Payment Mix Donut + Stock Health & Valuation Meter */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between gap-4">
          {/* Payment Mix Donut */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <PieChartIcon className="w-4 h-4 text-indigo-600 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Payment Mix (Cash vs Udhar)
                </h3>
              </div>
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => setPaymentScope('today')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                    paymentScope === 'today' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentScope('month')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                    paymentScope === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Month
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
              <div className="h-[145px] w-full relative">
                {paymentMixTotal > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentMixData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={62}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {paymentMixData.map(entry => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: 'none',
                          borderRadius: '10px',
                          color: '#fff',
                          fontSize: '11px'
                        }}
                        formatter={(val: unknown) =>
                          boxPrivacy.sale ? 'Rs. ****' : `Rs. ${Number(val || 0).toLocaleString()}`
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center p-3">
                    <span className="text-xs font-semibold text-slate-500">No Bills Yet</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">
                      Cash / Udhar chart updates live
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2 text-xs">
                {[
                  {
                    label: 'Cash Sales',
                    value: paymentSummarySource.cashSales,
                    color: PAYMENT_COLORS.cash
                  },
                  {
                    label: 'Udhar / Credit',
                    value: paymentSummarySource.creditSales,
                    color: PAYMENT_COLORS.udhar
                  },
                  {
                    label: 'Digital / Bank',
                    value: paymentSummarySource.digitalSales,
                    color: PAYMENT_COLORS.digital
                  }
                ].map(item => {
                  const pct =
                    paymentMixTotal > 0 ? Math.round((item.value / paymentMixTotal) * 100) : 0;
                  return (
                    <div key={item.label} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span>{item.label}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {formatMoney(item.value, boxPrivacy.sale)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Stock Health Progress Bar + Valuation Figures */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900">Stock Health Meter ({inv.totalSkus} SKUs)</span>
              <span className="font-mono tabular-nums text-[11px] font-semibold text-emerald-700">
                {healthyPct}% Healthy
              </span>
            </div>

            <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
              {healthyPct > 0 && (
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${healthyPct}%` }}
                  title={`Healthy: ${inv.healthyStockCount}`}
                />
              )}
              {lowPct > 0 && (
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${lowPct}%` }}
                  title={`Low Stock: ${inv.lowStockItems.length}`}
                />
              )}
              {outPct > 0 && (
                <div
                  className="h-full bg-rose-500"
                  style={{ width: `${outPct}%` }}
                  title={`Out of Stock: ${inv.outOfStockItems.length}`}
                />
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-[10px] text-slate-500 block font-semibold">Stock Cost</span>
                <span className="font-mono tabular-nums text-xs font-bold text-slate-900 block truncate">
                  {formatMoney(inv.totalCostValue, boxPrivacy.stockVal)}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                <span className="text-[10px] text-emerald-800 block font-semibold">Retail Value</span>
                <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 block truncate">
                  {formatMoney(inv.totalRetailValue, boxPrivacy.stockVal)}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-indigo-50/70 border border-indigo-200/70">
                <span className="text-[10px] text-indigo-800 block font-semibold">Est. Profit</span>
                <span className="font-mono tabular-nums text-xs font-bold text-indigo-700 block truncate">
                  {formatMoney(inv.potentialStockProfit, boxPrivacy.stockVal)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Inventory Actions Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2 overflow-x-auto scrollbar-thin">
        <button
          type="button"
          onClick={() => setActiveView('bottle_stock')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Boxes className="w-3.5 h-3.5" />
          <span>POS Stock &amp; Expiry</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('pos')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>New POS Sale</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('customer')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Users className="w-3.5 h-3.5" />
          <span>Recovery</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('wholesaler')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Truck className="w-3.5 h-3.5" />
          <span>Wholesaler</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('items_price')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Tags className="w-3.5 h-3.5" />
          <span>Price List</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('expenses')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Expenses</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('reports')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileBarChart2 className="w-3.5 h-3.5" />
          <span>Reports</span>
        </button>
      </div>

      {/* 2-Column Operational Watchlist & Selected Date Sales Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Expiry & Low Stock Watchlist */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">Expiry &amp; Stock Watchlist</h3>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setWatchlistTab('expiry')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    watchlistTab === 'expiry'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Expiry ({totalExpiryAlerts})
                </button>
                <button
                  type="button"
                  onClick={() => setWatchlistTab('stock')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    watchlistTab === 'stock'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Low Stock ({totalStockAlerts})
                </button>
              </div>
            </div>

            {watchlistTab === 'expiry' ? (
              expiryWatchlist.length === 0 ? (
                <div className="py-7 text-center space-y-1.5">
                  <CalendarClock className="w-7 h-7 text-emerald-500 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">
                    Koi expired ya near-expiry item nahi hai.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    POS Stock mein expiry date set karne par alerts yahan show honge.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 mt-1">
                  {expiryWatchlist.map(entry => (
                    <div
                      key={entry.item.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {entry.item.item_name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Exp: {entry.expiryDate} · {entry.item.total_stock}{' '}
                          {entry.item.unit || 'Pcs'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono tabular-nums font-bold shrink-0 ${
                          entry.status === 'expired' ? 'text-rose-700' : 'text-amber-700'
                        }`}
                      >
                        {entry.status === 'expired'
                          ? `Expired ${Math.abs(entry.daysRemaining)}d ago`
                          : entry.daysRemaining === 0
                          ? 'Expires Today'
                          : `${entry.daysRemaining}d left`}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : stockWatchlist.length === 0 ? (
              <div className="py-7 text-center space-y-1.5">
                <Package className="w-7 h-7 text-emerald-500 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">
                  Tamam items ka stock level healthy hai.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-1">
                {stockWatchlist.map(item => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{item.item_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.category || 'General'} · Rs. {item.unit_price.toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono tabular-nums font-bold shrink-0 ${
                        item.total_stock <= 0 ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      {item.total_stock <= 0
                        ? 'Out of Stock'
                        : `${item.total_stock} ${item.unit || 'Pcs'} left`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 mt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveView('bottle_stock')}
              className="w-full min-h-[36px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              Manage Stock &amp; Near Expiry
            </button>
          </div>
        </div>

        {/* Selected Date POS Sales Ledger */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <CreditCard className="w-4 h-4 text-emerald-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  POS Bills ({formattedDate})
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {inv.selectedDateBills.length} Bills
              </span>
            </div>

            {inv.selectedDateBills.length === 0 ? (
              <div className="py-7 text-center space-y-1.5">
                <ShoppingCart className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">
                  Is tareekh ({formattedDate}) par koi POS bill nahi bana.
                </p>
                <p className="text-[11px] text-slate-500">
                  Naya bill banane ke liye POS Stock &amp; Billing open karein.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto mt-1">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500 font-semibold">
                      <th className="py-2 pr-2">Bill / Customer</th>
                      <th className="py-2 px-2">Mode</th>
                      <th className="py-2 px-2 text-right">Sale</th>
                      <th className="py-2 pl-2 text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inv.selectedDateBills.slice(0, 6).map(bill => (
                      <tr key={bill.billId} className="hover:bg-slate-50">
                        <td className="py-2 pr-2">
                          <div className="font-semibold text-slate-900 truncate max-w-[130px]">
                            {bill.customerName}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            #{bill.billId} · {bill.totalQty} qty
                          </div>
                        </td>
                        <td className="py-2 px-2 text-[11px] font-semibold text-slate-600 capitalize whitespace-nowrap">
                          {bill.paymentMethod}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatMoney(bill.grandTotal, boxPrivacy.sale)}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                            bill.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {formatMoney(bill.profit, boxPrivacy.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pt-3 mt-2 border-t border-slate-100 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('bottle_stock')}
              className="flex-1 min-h-[36px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Open POS Billing &amp; Reports
            </button>
            <button
              type="button"
              onClick={() => setActiveView('daily_cash')}
              className="min-h-[36px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Daily Cash
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION: JazzCash, EasyLoad & Shop Cash Profit Rates (Cross-Dashboard Income) */}
      <div className="bg-gradient-to-br from-[#0f4c5c] via-[#0e5f6e] to-[#115e59] text-white p-4 sm:p-5 rounded-2xl border border-[#0b3a47] space-y-3.5">
        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight truncate">
                JazzCash, EasyLoad &amp; Shop Cash Profit Rates
              </h3>
              <p className="text-[11px] text-white/75 truncate">
                Cross-dashboard income summary ({formattedDate})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={e => toggleSingleBoxPrivacy('crossIncome', e)}
            className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer shrink-0"
            title={boxPrivacy.crossIncome ? 'Show Income' : 'Hide Income'}
          >
            {boxPrivacy.crossIncome ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>{boxPrivacy.crossIncome ? 'Show' : 'Hide'}</span>
          </button>
        </div>

        {/* Cash & EasyLoad Quick Snapshot */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveView('daily_cash')}
            className="text-left p-2.5 rounded-xl bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="text-[10px] text-white/75 block">Shop Counter Cash</span>
            <span className="font-mono tabular-nums font-bold text-sm block mt-0.5 truncate">
              {formatMoney(shopStats.balance, boxPrivacy.crossIncome)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('back_cash')}
            className="text-left p-2.5 rounded-xl bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="text-[10px] text-white/75 block">Back Cash</span>
            <span className="font-mono tabular-nums font-bold text-sm block mt-0.5 truncate">
              {formatMoney(backCashTotal, boxPrivacy.crossIncome)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('easyload')}
            className="text-left p-2.5 rounded-xl bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="text-[10px] text-white/75 block">EasyLoad (Today)</span>
            <span className="font-mono tabular-nums font-bold text-sm block mt-0.5 truncate">
              {formatMoney(easyloadToday.total, boxPrivacy.crossIncome)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('easyload')}
            className="text-left p-2.5 rounded-xl bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="text-[10px] text-white/75 block">EasyLoad (Day Before)</span>
            <span className="font-mono tabular-nums font-bold text-sm block mt-0.5 truncate">
              {formatMoney(easyloadYesterday.total, boxPrivacy.crossIncome)}
            </span>
          </button>
        </div>

        {/* Profit Rates & Combined Total */}
        <div className="space-y-1.5 text-xs sm:text-sm pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-white/90">
              Load Profit ({bachat.effectiveLoadCommissionPercent}% of Rs.{' '}
              {Math.round(bachat.dayBeforeLoadSale).toLocaleString()}):
            </span>
            <b className="font-mono tabular-nums whitespace-nowrap shrink-0">
              {formatMoney(bachat.calculatedLoadBachat, boxPrivacy.crossIncome)}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-white/90">
              Shop Cash Profit ({bachat.shopCommissionPercent}% of Rs.{' '}
              {Math.round(bachat.calculatedShopSale).toLocaleString()}):
            </span>
            <b className="font-mono tabular-nums whitespace-nowrap shrink-0">
              {formatMoney(bachat.calculatedShopBachat, boxPrivacy.crossIncome)}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-white/90">Sending &amp; Receiving Profit:</span>
            <b className="font-mono tabular-nums text-emerald-300 whitespace-nowrap shrink-0">
              {formatMoney(bachat.commissionBachat, boxPrivacy.crossIncome)}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/15">
            <span className="text-white/90 font-semibold">JazzCash / Load Profit Subtotal:</span>
            <b className="font-mono tabular-nums text-amber-200 whitespace-nowrap shrink-0">
              {formatMoney(bachat.totalNetBachat, boxPrivacy.crossIncome)}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-white/90 font-semibold">
              {boxPrivacy.crossIncome
                ? 'POS Inventory Profit (Auto %):'
                : `POS Inventory Profit (${inv.daily.profitMarginPct}% of Rs. ${Math.round(inv.daily.netSales).toLocaleString()}):`}
            </span>
            <b className="font-mono tabular-nums text-emerald-300 whitespace-nowrap shrink-0">
              {formatMoney(inv.daily.netProfit, boxPrivacy.crossIncome)}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2 text-sm sm:text-base border-t border-dashed border-white/30 pt-2.5 mt-2">
            <span className="font-bold flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Combined Business Profit:</span>
            </span>
            <b className="text-amber-300 font-mono tabular-nums text-lg font-black whitespace-nowrap shrink-0">
              {formatMoney(combinedTotalProfit, boxPrivacy.crossIncome)}
            </b>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('monthly_summary')}
            className="w-full mt-3 min-h-[40px] py-2 px-3 bg-white/15 hover:bg-white/25 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer border border-white/20"
          >
            <TrendingUp className="w-4 h-4 text-amber-300" />
            <span>View Monthly Summary &amp; Trends (ماہانہ خلاصہ اور گراف)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
