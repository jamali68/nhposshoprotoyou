/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Eye,
  EyeOff,
  PlusCircle,
  TrendingUp,
  Bolt,
  Circle,
  Leaf,
  Radio,
  Calendar,
  Sparkles,
  Lock,
  Boxes
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { DateNavigator } from '../components/DateNavigator';
import { superAdminService } from '../superadmin/superAdminService';
import { ControllableModuleId } from '../superadmin/types';
import { DashboardMode } from '../types/pos';
import {
  DASHBOARD_MODE_UPDATED_EVENT,
  computeInventoryDashboardMetrics,
  resolveDashboardMode
} from '../core/inventoryDashboardEngine';
import { InventoryDashboardView } from './InventoryDashboardView';

export const DashboardView: React.FC = () => {
  const {
    filterDate,
    setFilterDate,
    yesterdayDate,
    isPrivacyOn,
    togglePrivacy,
    setActiveView,
    getShopCashStats,
    getBackCashTotal,
    getYesterdayClosingCash,
    getCalculatedYesterdaySale,
    getEasyloadSaleSummary,
    getBachatProfit,
    getRemainingPets,
    getTotalBottleSalesValue,
    getTotalPendingMarketBalance,
    dailyTransactions,
    easyloadRecords,
    bottleItems,
    stockTransactions,
    customers,
    wholesalers,
    currentUser,
    currentShop
  } = usePOS();

  const [dashboardMode, setDashboardMode] = useState<DashboardMode>(() =>
    resolveDashboardMode(currentShop?.dashboard_mode, currentShop?.id)
  );

  useEffect(() => {
    setDashboardMode(resolveDashboardMode(currentShop?.dashboard_mode, currentShop?.id));
  }, [currentShop?.dashboard_mode, currentShop?.id]);

  useEffect(() => {
    const onModeChange = () => {
      setDashboardMode(resolveDashboardMode(currentShop?.dashboard_mode, currentShop?.id));
    };
    window.addEventListener(DASHBOARD_MODE_UPDATED_EVENT, onModeChange);
    return () => window.removeEventListener(DASHBOARD_MODE_UPDATED_EVENT, onModeChange);
  }, [currentShop?.dashboard_mode, currentShop?.id]);

  const inventoryMetrics = useMemo(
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

  // Easyload network live records (defaults to 0 for clean accounts)
  const currentLoadRecord = easyloadRecords[filterDate] || {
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
    ufone_closing: 0
  };

  // Calculations
  const shopStats = getShopCashStats(filterDate);
  const backCashTotal = getBackCashTotal(filterDate);
  const remainingPets = getRemainingPets();
  const totalSalesVal = getTotalBottleSalesValue();
  const pendingBalance = getTotalPendingMarketBalance();

  const yesterdayClosing = getYesterdayClosingCash(filterDate);
  const yesterdayOpening = getShopCashStats(yesterdayDate).opening;
  const todayOpening = shopStats.opening;
  const calculatedYesterdaySale = getCalculatedYesterdaySale(filterDate);

  const easyloadToday = getEasyloadSaleSummary(filterDate);
  const easyloadYesterday = getEasyloadSaleSummary(yesterdayDate);
  const bachat = getBachatProfit(filterDate);

  // Individual box privacy state (true = hidden with ****, false = visible amount)
  const [boxPrivacy, setBoxPrivacy] = useState<{
    backCash: boolean;
    shopCash: boolean;
    pending: boolean;
    petsStock: boolean;
    totalSales: boolean;
  }>({
    backCash: isPrivacyOn,
    shopCash: isPrivacyOn,
    pending: isPrivacyOn,
    petsStock: isPrivacyOn,
    totalSales: isPrivacyOn
  });

  // Are all boxes currently hidden?
  const areAllHidden =
    boxPrivacy.backCash &&
    boxPrivacy.shopCash &&
    boxPrivacy.pending &&
    boxPrivacy.petsStock &&
    boxPrivacy.totalSales;

  // Master toggle:
  // If all are currently hidden -> reveal all
  // If any or all are currently visible -> hide all
  const handleMasterPrivacyToggle = () => {
    const nextVal = !areAllHidden;
    setBoxPrivacy({
      backCash: nextVal,
      shopCash: nextVal,
      pending: nextVal,
      petsStock: nextVal,
      totalSales: nextVal
    });
  };

  // Toggle privacy for a single box only
  const toggleSingleBoxPrivacy = (
    key: keyof typeof boxPrivacy,
    e?: React.MouseEvent
  ) => {
    if (e) {
      e.stopPropagation();
    }
    setBoxPrivacy(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const formatBoxAmount = (val: number, isHidden: boolean, isCurrency = true) => {
    if (isHidden) return isCurrency ? 'Rs. ****' : '****';
    return isCurrency ? `Rs. ${val.toLocaleString()}` : val.toLocaleString();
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

  if (dashboardMode === 'inventory') {
    return <InventoryDashboardView />;
  }

  return (
    <div className="space-y-3.5 sm:space-y-4 pb-24 sm:pb-12">
      {/* Welcome Card with Date Picker */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="w-full sm:w-auto min-w-0">
          <p className="text-xs sm:text-sm font-bold text-emerald-700 tracking-wide">
            Assalam-o-Alaikum 👋
          </p>
          <h2 className="text-[17px] sm:text-2xl font-black text-slate-800 tracking-tight mt-0.5 truncate">
            {currentUser?.name || 'Owner'}
          </h2>
        </div>

        {/* Dynamic Date Navigator (< Date > + Today + Eye on Right) */}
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

      {/* Main Dashboard Stats Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        {/* Back Cash Box */}
        <div className="relative rounded-2xl px-3 pt-7 pb-3.5 sm:p-4 text-center text-white bg-[#2980b9] shadow-md shadow-[#2980b9]/20 flex flex-col justify-center min-h-[104px] min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={(e) => toggleSingleBoxPrivacy('backCash', e)}
            title={boxPrivacy.backCash ? 'Show Back Cash' : 'Hide Back Cash'}
            className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/20 flex items-center justify-center hover:bg-black/30 transition-colors z-10 cursor-pointer"
          >
            {boxPrivacy.backCash ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          {isModuleLocked('back_cash') && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-rose-600/90 text-white text-[9px] font-black uppercase flex items-center gap-0.5 shadow-xs z-10">
              <Lock className="w-2.5 h-2.5" />
              <span>Locked</span>
            </span>
          )}
          <div
            onClick={() => setActiveView('back_cash')}
            className="cursor-pointer select-none group min-w-0"
          >
            <h3 className="text-base sm:text-xl font-extrabold tracking-tight leading-snug break-words group-hover:scale-105 transition-transform">
              {formatBoxAmount(backCashTotal, boxPrivacy.backCash)}
            </h3>
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider mt-1 opacity-90">
              Back Cash
            </p>
          </div>
        </div>

        {/* Shop Cash Box */}
        <div className="relative rounded-2xl px-3 pt-7 pb-3.5 sm:p-4 text-center text-white bg-[#27ae60] shadow-md shadow-[#27ae60]/20 flex flex-col justify-center min-h-[104px] min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={(e) => toggleSingleBoxPrivacy('shopCash', e)}
            title={boxPrivacy.shopCash ? 'Show Shop Counter Cash' : 'Hide Shop Counter Cash'}
            className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/20 flex items-center justify-center hover:bg-black/30 transition-colors z-10 cursor-pointer"
          >
            {boxPrivacy.shopCash ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          {isModuleLocked('daily_cash') && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-rose-600/90 text-white text-[9px] font-black uppercase flex items-center gap-0.5 shadow-xs z-10">
              <Lock className="w-2.5 h-2.5" />
              <span>Locked</span>
            </span>
          )}
          <div
            onClick={() => setActiveView('daily_cash')}
            className="cursor-pointer select-none group min-w-0"
          >
            <h3 className="text-base sm:text-xl font-extrabold tracking-tight leading-snug break-words group-hover:scale-105 transition-transform">
              {formatBoxAmount(shopStats.balance, boxPrivacy.shopCash)}
            </h3>
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider mt-1 opacity-90">
              Shop Counter Cash
            </p>
          </div>
        </div>

        {/* Pending Box (Yellow / Orange Box) */}
        <div className="relative rounded-2xl px-3 pt-7 pb-3.5 sm:p-4 text-center text-white bg-[#e67e22] shadow-md shadow-[#e67e22]/20 flex flex-col justify-center min-h-[104px] min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={(e) => toggleSingleBoxPrivacy('pending', e)}
            title={boxPrivacy.pending ? 'Show Pending Market' : 'Hide Pending Market'}
            className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/20 flex items-center justify-center hover:bg-black/30 transition-colors z-10 cursor-pointer"
          >
            {boxPrivacy.pending ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          {isModuleLocked('customer') && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-rose-600/90 text-white text-[9px] font-black uppercase flex items-center gap-0.5 shadow-xs z-10">
              <Lock className="w-2.5 h-2.5" />
              <span>Locked</span>
            </span>
          )}
          <div
            onClick={() => setActiveView('customer')}
            className="cursor-pointer select-none group min-w-0"
          >
            <h3 className="text-base sm:text-xl font-extrabold tracking-tight leading-snug break-words group-hover:scale-105 transition-transform">
              {formatBoxAmount(pendingBalance, boxPrivacy.pending)}
            </h3>
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider mt-1 opacity-90">
              Pending Market
            </p>
          </div>
        </div>

        {/* Pets / Bottle Stock Box */}
        <div className="relative rounded-2xl px-3 pt-7 pb-3.5 sm:p-4 text-center text-white bg-[#2c3e50] shadow-md shadow-[#2c3e50]/20 flex flex-col justify-center min-h-[104px] min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={(e) => toggleSingleBoxPrivacy('petsStock', e)}
            title={boxPrivacy.petsStock ? 'Show Pets Stock' : 'Hide Pets Stock'}
            className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/20 flex items-center justify-center hover:bg-black/30 transition-colors z-10 cursor-pointer"
          >
            {boxPrivacy.petsStock ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          {isModuleLocked('bottle_stock') && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-rose-600/90 text-white text-[9px] font-black uppercase flex items-center gap-0.5 shadow-xs z-10">
              <Lock className="w-2.5 h-2.5" />
              <span>Locked</span>
            </span>
          )}
          <div
            onClick={() => setActiveView('bottle_stock')}
            className="cursor-pointer select-none group min-w-0"
          >
            <h3 className="text-base sm:text-xl font-extrabold tracking-tight leading-snug break-words group-hover:scale-105 transition-transform">
              {formatBoxAmount(remainingPets, boxPrivacy.petsStock, false)} <span className="text-xs font-normal">Pets</span>
            </h3>
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider mt-1 opacity-90">
              Pets Stock
            </p>
          </div>
        </div>

        {/* Total Sales Value Box (Span 2 cols) */}
        <div className="col-span-2 relative rounded-2xl p-4 text-center text-white bg-[#00BFA5] shadow-md shadow-[#00BFA5]/20 flex flex-col justify-center">
          <button
            type="button"
            onClick={(e) => toggleSingleBoxPrivacy('totalSales', e)}
            title={boxPrivacy.totalSales ? 'Show Total Sales' : 'Hide Total Sales'}
            className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/20 flex items-center justify-center hover:bg-black/30 transition-colors z-10"
          >
            {boxPrivacy.totalSales ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          {isModuleLocked('bottle_stock') && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-rose-600/90 text-white text-[9px] font-black uppercase flex items-center gap-0.5 shadow-xs z-10">
              <Lock className="w-2.5 h-2.5" />
              <span>Locked</span>
            </span>
          )}
          <div onClick={() => setActiveView('bottle_stock')} className="cursor-pointer select-none">
            <h3 className="text-xl sm:text-2xl font-black tracking-tight">
              {formatBoxAmount(totalSalesVal, boxPrivacy.totalSales)}
            </h3>
            <p className="text-[11px] font-bold uppercase tracking-wider mt-0.5 opacity-90">
              Total Sales Value
            </p>
          </div>
        </div>
      </div>

      {/* Easyload Ledger Section (Matching load_index.php) */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 shadow-xs border border-slate-200/80 space-y-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <Radio className="w-4 h-4 text-[#e67e22] shrink-0" />
            <h3 className="font-extrabold text-xs sm:text-base text-slate-800 tracking-tight truncate">
              Easy Load Ledger ({formattedDate})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('daily_cash')}
            className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-[#2c3e50] hover:bg-slate-700 text-white rounded-xl text-[10px] sm:text-xs font-bold transition-colors shrink-0 whitespace-nowrap"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Load Purchase</span>
          </button>
        </div>

        {/* 4 Network Cards */}
        <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
          {/* Jazz */}
          <div className="p-2.5 sm:p-3 rounded-xl border-l-4 border-amber-400 bg-amber-50/60 text-[11px] sm:text-xs space-y-1 min-w-0 overflow-hidden">
            <span className="font-bold text-amber-800 flex items-center gap-1">
              <Bolt className="w-3.5 h-3.5 shrink-0" /> JAZZ
            </span>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Open:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.jazz_opening || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-blue-600">
              <span className="truncate">Purchase:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.jazz_purchase || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Close:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.jazz_closing || 0).toLocaleString()}</b>
            </div>
            <div className="pt-1 border-t border-amber-200/60 flex justify-between gap-1 font-bold text-emerald-700">
              <span className="truncate">Today:</span>
              <span className="whitespace-nowrap">Rs. {easyloadToday.jazz.toLocaleString()}</span>
            </div>
            <div className="flex justify-between gap-1 text-[10px] text-slate-400">
              <span className="truncate">Yest:</span>
              <span className="whitespace-nowrap">Rs. {easyloadYesterday.jazz.toLocaleString()}</span>
            </div>
          </div>

          {/* Telenor */}
          <div className="p-2.5 sm:p-3 rounded-xl border-l-4 border-blue-500 bg-blue-50/60 text-[11px] sm:text-xs space-y-1 min-w-0 overflow-hidden">
            <span className="font-bold text-blue-700 flex items-center gap-1">
              <Circle className="w-3.5 h-3.5 shrink-0" /> TELENOR
            </span>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Open:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.telenor_opening || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-blue-600">
              <span className="truncate">Purchase:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.telenor_purchase || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Close:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.telenor_closing || 0).toLocaleString()}</b>
            </div>
            <div className="pt-1 border-t border-blue-200/60 flex justify-between gap-1 font-bold text-emerald-700">
              <span className="truncate">Today:</span>
              <span className="whitespace-nowrap">Rs. {easyloadToday.telenor.toLocaleString()}</span>
            </div>
            <div className="flex justify-between gap-1 text-[10px] text-slate-400">
              <span className="truncate">Yest:</span>
              <span className="whitespace-nowrap">Rs. {easyloadYesterday.telenor.toLocaleString()}</span>
            </div>
          </div>

          {/* Zong */}
          <div className="p-2.5 sm:p-3 rounded-xl border-l-4 border-emerald-500 bg-emerald-50/60 text-[11px] sm:text-xs space-y-1 min-w-0 overflow-hidden">
            <span className="font-bold text-emerald-700 flex items-center gap-1">
              <Leaf className="w-3.5 h-3.5 shrink-0" /> ZONG
            </span>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Open:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.zong_opening || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-blue-600">
              <span className="truncate">Purchase:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.zong_purchase || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Close:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.zong_closing || 0).toLocaleString()}</b>
            </div>
            <div className="pt-1 border-t border-emerald-200/60 flex justify-between gap-1 font-bold text-emerald-700">
              <span className="truncate">Today:</span>
              <span className="whitespace-nowrap">Rs. {easyloadToday.zong.toLocaleString()}</span>
            </div>
            <div className="flex justify-between gap-1 text-[10px] text-slate-400">
              <span className="truncate">Yest:</span>
              <span className="whitespace-nowrap">Rs. {easyloadYesterday.zong.toLocaleString()}</span>
            </div>
          </div>

          {/* Ufone */}
          <div className="p-2.5 sm:p-3 rounded-xl border-l-4 border-orange-500 bg-orange-50/60 text-[11px] sm:text-xs space-y-1 min-w-0 overflow-hidden">
            <span className="font-bold text-orange-700 flex items-center gap-1">
              <Radio className="w-3.5 h-3.5 shrink-0" /> UFONE
            </span>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Open:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.ufone_opening || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-blue-600">
              <span className="truncate">Purchase:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.ufone_purchase || 0).toLocaleString()}</b>
            </div>
            <div className="flex justify-between gap-1 text-slate-500">
              <span className="truncate">Close:</span>
              <b className="whitespace-nowrap">Rs. {(currentLoadRecord.ufone_closing || 0).toLocaleString()}</b>
            </div>
            <div className="pt-1 border-t border-orange-200/60 flex justify-between gap-1 font-bold text-emerald-700">
              <span className="truncate">Today:</span>
              <span className="whitespace-nowrap">Rs. {easyloadToday.ufone.toLocaleString()}</span>
            </div>
            <div className="flex justify-between gap-1 text-[10px] text-slate-400">
              <span className="truncate">Yest:</span>
              <span className="whitespace-nowrap">Rs. {easyloadYesterday.ufone.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Load Sales Overview Bar */}
        <div className="bg-[#34495e] text-white p-3 rounded-xl text-center">
          <small className="text-[10px] uppercase font-bold text-slate-300 tracking-wider block mb-1">
            Total Load Sales Overview
          </small>
          <div className="flex items-center justify-around text-xs">
            <div>
              <span className="text-emerald-400 font-bold block text-[11px]">Selected Date</span>
              <b className="text-sm">Rs. {easyloadToday.total.toLocaleString()}</b>
            </div>
            <div className="h-6 w-px bg-slate-600 border-dashed" />
            <div>
              <span className="text-slate-300 font-bold block text-[11px]">Day Before</span>
              <b className="text-sm">Rs. {easyloadYesterday.total.toLocaleString()}</b>
            </div>
          </div>
        </div>
      </div>

      {/* Yesterday Report / Calculation Boxes Layout (3 purple boxes) */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-[#7d3c98] text-white px-2 py-2.5 sm:p-3 rounded-xl text-center shadow-xs min-w-0 overflow-hidden">
          <h4 className="text-[11px] sm:text-sm font-extrabold truncate">Rs. {yesterdayOpening.toLocaleString()}</h4>
          <p className="text-[9px] font-bold uppercase tracking-wider opacity-90 mt-0.5 truncate">Yest. Opening</p>
        </div>

        <div className="bg-[#6c3483] text-white px-2 py-2.5 sm:p-3 rounded-xl text-center shadow-xs min-w-0 overflow-hidden">
          <h4 className="text-[11px] sm:text-sm font-extrabold truncate">Rs. {yesterdayClosing.toLocaleString()}</h4>
          <p className="text-[9px] font-bold uppercase tracking-wider opacity-90 mt-0.5 truncate">Yest. Closing</p>
        </div>

        <div className="bg-[#512e5f] text-white px-2 py-2.5 sm:p-3 rounded-xl text-center shadow-xs min-w-0 overflow-hidden">
          <h4 className="text-[11px] sm:text-sm font-extrabold truncate">Rs. {todayOpening.toLocaleString()}</h4>
          <p className="text-[9px] font-bold uppercase tracking-wider opacity-90 mt-0.5 truncate">Today Opening</p>
        </div>
      </div>

      {/* Calculated Yesterday Sale Box */}
      <div className="bg-[#8e44ad] text-white p-4 rounded-2xl text-center shadow-md shadow-[#8e44ad]/20">
        <h3 className="text-xl sm:text-2xl font-black tracking-tight">
          Rs. {calculatedYesterdaySale.toLocaleString()}
        </h3>
        <p className="text-xs font-bold uppercase tracking-wider opacity-90 mt-1">
          Calculated Yesterday Sale
        </p>
      </div>

      {/* DAILY PROFIT / SAVINGS SUMMARY BOX */}
      <div className="bg-[#16a085] text-white p-4 sm:p-5 rounded-2xl shadow-md shadow-[#16a085]/20 space-y-3">
        <div className="flex items-center justify-between border-b border-white/20 pb-2.5 text-xs font-bold uppercase tracking-wide">
          <span className="flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-amber-300" />
            <span>📊 Daily Profit / Savings Summary</span>
          </span>
          <span className="text-white/80 font-mono">(Profit Report)</span>
        </div>

        <div className="space-y-1.5 text-xs sm:text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-white/90">
              Load Profit ({bachat.effectiveLoadCommissionPercent}% of Rs. {Math.round(bachat.dayBeforeLoadSale).toLocaleString()}):
            </span>
            <b className="font-mono whitespace-nowrap shrink-0">
              Rs. {Math.round(bachat.calculatedLoadBachat).toLocaleString()}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-white/90">
              Shop Profit ({bachat.shopCommissionPercent}% of Rs. {Math.round(bachat.calculatedShopSale).toLocaleString()}):
            </span>
            <b className="font-mono whitespace-nowrap shrink-0">
              Rs. {Math.round(bachat.calculatedShopBachat).toLocaleString()}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-white/90">
              Sending &amp; Receiving Profit:
            </span>
            <b className="font-mono text-emerald-200 whitespace-nowrap shrink-0">
              Rs. {Math.round(bachat.commissionBachat).toLocaleString()}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2 text-sm sm:text-base border-t border-dashed border-white/30 pt-2.5 mt-2">
            <span className="font-bold">Total Net Profit (Load / Cash):</span>
            <b className="text-[#f1c40f] font-mono tabular-nums text-lg font-black drop-shadow-xs whitespace-nowrap shrink-0">
              Rs. {Math.round(bachat.totalNetBachat).toLocaleString()}
            </b>
          </div>

          {/* Cross-Dashboard Income: POS Inventory Sales & Net Profit */}
          <div className="mt-3 pt-3 border-t border-white/25 space-y-1.5 bg-black/15 rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-amber-200 flex items-center gap-1.5">
                <Boxes className="w-3.5 h-3.5 shrink-0" />
                <span>POS Inventory Income ({formattedDate})</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveView('bottle_stock')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-white hover:text-amber-200 underline underline-offset-2 cursor-pointer whitespace-nowrap"
              >
                <span>POS Stock</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-white/90">
                Inventory POS Sale ({inventoryMetrics.daily.billsCount} Bills):
              </span>
              <b className="font-mono tabular-nums whitespace-nowrap shrink-0">
                Rs. {Math.round(inventoryMetrics.daily.netSales).toLocaleString()}
              </b>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-white/90">
                Inventory Net Profit ({inventoryMetrics.daily.profitMarginPct}% of Rs. {Math.round(inventoryMetrics.daily.netSales).toLocaleString()}):
              </span>
              <b className="font-mono tabular-nums text-emerald-200 whitespace-nowrap shrink-0">
                Rs. {Math.round(inventoryMetrics.daily.netProfit).toLocaleString()}
              </b>
            </div>

            {(inventoryMetrics.expiredItems.length > 0 ||
              inventoryMetrics.nearExpiryItems.length > 0) && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200 pt-0.5">
                <span>Expiry / Near Expiry Alerts:</span>
                <button
                  type="button"
                  onClick={() => setActiveView('bottle_stock')}
                  className="font-mono tabular-nums font-bold underline cursor-pointer"
                >
                  {inventoryMetrics.expiredItems.length} Exp ·{' '}
                  {inventoryMetrics.nearExpiryItems.length} Near
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm border-t border-white/20 pt-2 mt-1">
              <span className="font-bold text-white">Combined Total Business Profit:</span>
              <b className="text-[#f1c40f] font-mono tabular-nums text-base font-black whitespace-nowrap shrink-0">
                Rs. {Math.round(bachat.totalNetBachat + inventoryMetrics.daily.netProfit).toLocaleString()}
              </b>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('monthly_summary')}
            className="w-full mt-3 py-2.5 px-3 bg-white/20 hover:bg-white/30 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border border-white/30 shadow-xs"
          >
            <TrendingUp className="w-4 h-4 text-amber-300" />
            <span>📈 View Monthly Summary & Recharts Trends (ماہانہ خلاصہ اور گراف)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
