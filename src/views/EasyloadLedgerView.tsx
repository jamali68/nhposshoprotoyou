/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Save,
  CheckCircle2,
  Bolt,
  Circle,
  Leaf,
  Radio,
  Percent,
  ChevronDown,
  RotateCcw,
  Lock,
  Store
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { EasyloadRecord } from '../types/pos';
import { DateNavigator } from '../components/DateNavigator';
import { AmountInput } from '../components/AmountInput';
import { showAppAlert } from '../components/AppDialogHost';
import { superAdminService } from '../superadmin/superAdminService';
import {
  CommissionRateKey,
  DEFAULT_EASYLOAD_RATES,
  EASYLOAD_NETWORKS,
  EasyloadCommissionApplyMode
} from '../core/easyloadPurchaseEngine';

export const EasyloadLedgerView: React.FC = () => {
  const {
    currentUser,
    currentShop,
    filterDate,
    setFilterDate,
    yesterdayDate,
    easyloadRecords,
    saveEasyloadRecord,
    getEasyloadCommissionRates,
    updateEasyloadCommissionConfig,
    setActiveView
  } = usePOS();

  const [activeState, setActiveState] = useState<'closing' | 'opening'>('closing');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showCommissionPanel, setShowCommissionPanel] = useState(false);
  const [commissionMode, setCommissionMode] = useState<EasyloadCommissionApplyMode>('from_date_onward');

  const activeRatesForDate = getEasyloadCommissionRates(filterDate);
  const [rateInputs, setRateInputs] = useState<Record<CommissionRateKey, string>>({
    shopCash: String(activeRatesForDate.shopCash),
    jazz: String(activeRatesForDate.jazz),
    telenor: String(activeRatesForDate.telenor),
    zong: String(activeRatesForDate.zong),
    ufone: String(activeRatesForDate.ufone)
  });

  useEffect(() => {
    const resolved = getEasyloadCommissionRates(filterDate);
    setRateInputs({
      shopCash: String(resolved.shopCash),
      jazz: String(resolved.jazz),
      telenor: String(resolved.telenor),
      zong: String(resolved.zong),
      ufone: String(resolved.ufone)
    });
  }, [filterDate, getEasyloadCommissionRates]);

  const isAdminAccount = Boolean(
    currentUser?.isGoogleUser ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'super_admin'
  );

  const savedRecordForDate = easyloadRecords[filterDate];

  const currentData = savedRecordForDate || {
    date_recorded: filterDate,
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
    ufone_closing: 0,
    total_commission_earned: 0
  };

  const yesterdayData = easyloadRecords[yesterdayDate] || {
    date_recorded: yesterdayDate,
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
    ufone_closing: 0,
    total_commission_earned: 0
  };

  type BalanceSnapshot = {
    jazz_closing: number;
    telenor_closing: number;
    zong_closing: number;
    ufone_closing: number;
    jazz_opening: number;
    telenor_opening: number;
    zong_opening: number;
    ufone_opening: number;
  };

  const buildSnapshotFromForm = (data: Partial<EasyloadRecord>): BalanceSnapshot => ({
    jazz_closing: Number(data.jazz_closing || 0),
    telenor_closing: Number(data.telenor_closing || 0),
    zong_closing: Number(data.zong_closing || 0),
    ufone_closing: Number(data.ufone_closing || 0),
    jazz_opening: Number(data.jazz_opening || 0),
    telenor_opening: Number(data.telenor_opening || 0),
    zong_opening: Number(data.zong_opening || 0),
    ufone_opening: Number(data.ufone_opening || 0)
  });

  // Immediate optimistic saved snapshot per date (avoids any 1s delay flicker while scheduleDataMutation commits)
  const [optimisticSavedByDate, setOptimisticSavedByDate] = useState<Record<string, BalanceSnapshot>>({});

  // State values for form inputs
  const [formData, setFormData] = useState<Partial<EasyloadRecord>>({
    jazz_closing: currentData.jazz_closing,
    telenor_closing: currentData.telenor_closing,
    zong_closing: currentData.zong_closing,
    ufone_closing: currentData.ufone_closing,
    jazz_opening: currentData.jazz_opening || yesterdayData.jazz_closing,
    telenor_opening: currentData.telenor_opening || yesterdayData.telenor_closing,
    zong_opening: currentData.zong_opening || yesterdayData.zong_closing,
    ufone_opening: currentData.ufone_opening || yesterdayData.ufone_closing
  });

  useEffect(() => {
    const rec = easyloadRecords[filterDate];
    const yRec = easyloadRecords[yesterdayDate];
    setFormData({
      jazz_closing: rec ? Number(rec.jazz_closing || 0) : 0,
      telenor_closing: rec ? Number(rec.telenor_closing || 0) : 0,
      zong_closing: rec ? Number(rec.zong_closing || 0) : 0,
      ufone_closing: rec ? Number(rec.ufone_closing || 0) : 0,
      jazz_opening: rec
        ? Number(rec.jazz_opening || 0)
        : Number(yRec?.jazz_closing || 0),
      telenor_opening: rec
        ? Number(rec.telenor_opening || 0)
        : Number(yRec?.telenor_closing || 0),
      zong_opening: rec
        ? Number(rec.zong_opening || 0)
        : Number(yRec?.zong_closing || 0),
      ufone_opening: rec
        ? Number(rec.ufone_opening || 0)
        : Number(yRec?.ufone_closing || 0)
    });
    if (rec) {
      setOptimisticSavedByDate(prev => {
        if (!prev[filterDate]) return prev;
        const next = { ...prev };
        delete next[filterDate];
        return next;
      });
    }
  }, [filterDate, yesterdayDate, easyloadRecords]);

  // Baseline saved snapshot for the selected date (optimistic snapshot takes precedence during 1s save commit)
  const savedBaseline: BalanceSnapshot | null = optimisticSavedByDate[filterDate]
    ? optimisticSavedByDate[filterDate]
    : savedRecordForDate
    ? buildSnapshotFromForm(savedRecordForDate)
    : null;

  const currentSnapshot = buildSnapshotFromForm(formData);

  // True when date has never been saved OR any field differs from the saved snapshot.
  // Automatically returns to false (Gray / "Saved Successful") if user reverts inputs back to the exact saved values.
  const isUnsaved =
    !savedBaseline ||
    currentSnapshot.jazz_closing !== savedBaseline.jazz_closing ||
    currentSnapshot.telenor_closing !== savedBaseline.telenor_closing ||
    currentSnapshot.zong_closing !== savedBaseline.zong_closing ||
    currentSnapshot.ufone_closing !== savedBaseline.ufone_closing ||
    currentSnapshot.jazz_opening !== savedBaseline.jazz_opening ||
    currentSnapshot.telenor_opening !== savedBaseline.telenor_opening ||
    currentSnapshot.zong_opening !== savedBaseline.zong_opening ||
    currentSnapshot.ufone_opening !== savedBaseline.ufone_opening;

  const totalOpening =
    (formData.jazz_opening || 0) +
    (formData.telenor_opening || 0) +
    (formData.zong_opening || 0) +
    (formData.ufone_opening || 0);

  const totalClosing =
    (formData.jazz_closing || 0) +
    (formData.telenor_closing || 0) +
    (formData.zong_closing || 0) +
    (formData.ufone_closing || 0);

  const handleInputChange = (field: keyof EasyloadRecord, val: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: parseFloat(val) || 0
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnsaved) return;
    if (
      !superAdminService.isActionUnlockedForUser('allowEditEntry', {
        ...currentUser,
        shopId: currentShop?.id || currentUser?.shopId
      })
    ) {
      showAppAlert('🔒 ایزی لوڈ ریکارڈ محفوظ / تبدیل کرنے کی اجازت فی الحال لاک (Locked) ہے۔');
      return;
    }
    const snapshotToSave = buildSnapshotFromForm(formData);
    setOptimisticSavedByDate(prev => ({
      ...prev,
      [filterDate]: snapshotToSave
    }));
    saveEasyloadRecord(filterDate, snapshotToSave);
    setSuccessMsg('Record Saved Successfully!');
    setTimeout(() => setSuccessMsg(null), 2500);
  };

  const handleSaveCommissions = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminAccount) {
      showAppAlert('🔒 کمیشن % صرف دکان کا مالک (Admin) تبدیل کر سکتا ہے۔');
      return;
    }
    const parsedRates: Partial<Record<CommissionRateKey, number>> = {};

    const shopCashVal = Number.parseFloat(rateInputs.shopCash);
    if (!Number.isFinite(shopCashVal) || shopCashVal < 0 || shopCashVal > 100) {
      showAppAlert('براہ کرم Shop Cash Commission کیلئے 0 سے 100 کے درمیان درست % درج کریں۔');
      return;
    }
    parsedRates.shopCash = shopCashVal;

    for (const net of EASYLOAD_NETWORKS) {
      const val = Number.parseFloat(rateInputs[net]);
      if (!Number.isFinite(val) || val < 0 || val > 100) {
        showAppAlert(`براہ کرم ${net.toUpperCase()} کیلئے 0 سے 100 کے درمیان درست % درج کریں۔`);
        return;
      }
      parsedRates[net] = val;
    }

    const res = updateEasyloadCommissionConfig({
      dateStr: filterDate,
      rates: parsedRates,
      mode: commissionMode
    });

    if (!res.success) {
      showAppAlert(res.error || 'Commission update failed.');
      return;
    }

    const modeMsg =
      commissionMode === 'single_date'
        ? `Commissions saved for ${filterDate} only!`
        : commissionMode === 'all_dates'
        ? 'Commissions saved for ALL dates!'
        : `Commissions saved from ${filterDate} onward!`;
    setSuccessMsg(modeMsg);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const handleResetDefaultRates = () => {
    setRateInputs({
      shopCash: String(DEFAULT_EASYLOAD_RATES.shopCash),
      jazz: String(DEFAULT_EASYLOAD_RATES.jazz),
      telenor: String(DEFAULT_EASYLOAD_RATES.telenor),
      zong: String(DEFAULT_EASYLOAD_RATES.zong),
      ufone: String(DEFAULT_EASYLOAD_RATES.ufone)
    });
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveView('dashboard')}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2c3e50] hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <h2 className="text-base sm:text-lg font-black text-slate-800 text-center tracking-tight">
          Easy Load Balance Manager
        </h2>

        <div className="w-8" />
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 text-emerald-800 rounded-xl text-xs font-bold text-center border border-emerald-200 flex items-center justify-center gap-1.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Date Filter */}
      <DateNavigator
        value={filterDate}
        onChange={setFilterDate}
        accentColor="blue"
      />

      {/* Toggle Slider (Matching PHP: Closing vs Opening) */}
      <div className="bg-slate-200 p-1.5 rounded-full flex relative select-none cursor-pointer">
        <div
          className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-full transition-all duration-300 shadow-md ${
            activeState === 'closing'
              ? 'left-1.5 bg-gradient-to-r from-purple-600 to-purple-500'
              : 'left-[calc(50%+1.5px)] bg-gradient-to-r from-blue-600 to-blue-500'
          }`}
        />
        <button
          type="button"
          onClick={() => setActiveState('closing')}
          className={`flex-1 py-2 text-xs font-bold z-10 text-center transition-colors ${
            activeState === 'closing' ? 'text-white' : 'text-slate-600'
          }`}
        >
          TOTAL CLOSING
        </button>
        <button
          type="button"
          onClick={() => setActiveState('opening')}
          className={`flex-1 py-2 text-xs font-bold z-10 text-center transition-colors ${
            activeState === 'opening' ? 'text-white' : 'text-slate-600'
          }`}
        >
          TOTAL OPENING
        </button>
      </div>

      {/* Live Total Display Banner */}
      <div
        className={`p-4 rounded-2xl text-white text-center shadow-md transition-all duration-300 ${
          activeState === 'closing'
            ? 'bg-gradient-to-r from-[#8e44ad] to-[#9b59b6]'
            : 'bg-gradient-to-r from-[#2980b9] to-[#3498db]'
        }`}
      >
        <div className="text-2xl font-black font-mono tracking-tight">
          Rs. {(activeState === 'closing' ? totalClosing : totalOpening).toLocaleString()}
        </div>
        <p className="text-[10px] font-bold uppercase tracking-wider opacity-90 mt-0.5">
          {activeState === 'closing' ? 'Total Closing Balance Loaded' : 'Total Opening Balance Loaded'}
        </p>
      </div>

      {/* 4 Networks Form Card */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-slate-200/80 space-y-4">
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          {/* JAZZ */}
          <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-200 gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                <span className="font-bold text-amber-700 text-sm flex items-center gap-1 shrink-0">
                  <Bolt className="w-4 h-4 text-amber-500" /> JAZZ
                </span>
                <span
                  className={`text-[11px] font-bold font-mono tabular-nums ${
                    (currentData.jazz_purchase || 0) > 0 ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  Purchase: Rs. {(currentData.jazz_purchase || 0).toLocaleString()}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 block mt-0.5 font-medium">
                Yesterday: Rs. {yesterdayData.jazz_closing.toLocaleString()}
              </span>
            </div>
            <div className="w-28 sm:w-32 shrink-0">
              <AmountInput
                value={activeState === 'closing' ? formData.jazz_closing || '' : formData.jazz_opening || ''}
                onValueChange={val =>
                  handleInputChange(activeState === 'closing' ? 'jazz_closing' : 'jazz_opening', val)
                }
                placeholder="0.00"
                className="w-full p-2 bg-slate-50 border-2 border-amber-300 rounded-xl font-bold text-right text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* TELENOR */}
          <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-200 gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                <span className="font-bold text-blue-700 text-sm flex items-center gap-1 shrink-0">
                  <Circle className="w-4 h-4 text-blue-500" /> TELENOR
                </span>
                <span
                  className={`text-[11px] font-bold font-mono tabular-nums ${
                    (currentData.telenor_purchase || 0) > 0 ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  Purchase: Rs. {(currentData.telenor_purchase || 0).toLocaleString()}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 block mt-0.5 font-medium">
                Yesterday: Rs. {yesterdayData.telenor_closing.toLocaleString()}
              </span>
            </div>
            <div className="w-28 sm:w-32 shrink-0">
              <AmountInput
                value={activeState === 'closing' ? formData.telenor_closing || '' : formData.telenor_opening || ''}
                onValueChange={val =>
                  handleInputChange(activeState === 'closing' ? 'telenor_closing' : 'telenor_opening', val)
                }
                placeholder="0.00"
                className="w-full p-2 bg-slate-50 border-2 border-blue-300 rounded-xl font-bold text-right text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* ZONG */}
          <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-200 gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                <span className="font-bold text-emerald-700 text-sm flex items-center gap-1 shrink-0">
                  <Leaf className="w-4 h-4 text-emerald-500" /> ZONG
                </span>
                <span
                  className={`text-[11px] font-bold font-mono tabular-nums ${
                    (currentData.zong_purchase || 0) > 0 ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  Purchase: Rs. {(currentData.zong_purchase || 0).toLocaleString()}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 block mt-0.5 font-medium">
                Yesterday: Rs. {yesterdayData.zong_closing.toLocaleString()}
              </span>
            </div>
            <div className="w-28 sm:w-32 shrink-0">
              <AmountInput
                value={activeState === 'closing' ? formData.zong_closing || '' : formData.zong_opening || ''}
                onValueChange={val =>
                  handleInputChange(activeState === 'closing' ? 'zong_closing' : 'zong_opening', val)
                }
                placeholder="0.00"
                className="w-full p-2 bg-slate-50 border-2 border-emerald-300 rounded-xl font-bold text-right text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* UFONE */}
          <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-200 gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                <span className="font-bold text-orange-700 text-sm flex items-center gap-1 shrink-0">
                  <Radio className="w-4 h-4 text-orange-500" /> UFONE
                </span>
                <span
                  className={`text-[11px] font-bold font-mono tabular-nums ${
                    (currentData.ufone_purchase || 0) > 0 ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  Purchase: Rs. {(currentData.ufone_purchase || 0).toLocaleString()}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 block mt-0.5 font-medium">
                Yesterday: Rs. {yesterdayData.ufone_closing.toLocaleString()}
              </span>
            </div>
            <div className="w-28 sm:w-32 shrink-0">
              <AmountInput
                value={activeState === 'closing' ? formData.ufone_closing || '' : formData.ufone_opening || ''}
                onValueChange={val =>
                  handleInputChange(activeState === 'closing' ? 'ufone_closing' : 'ufone_opening', val)
                }
                placeholder="0.00"
                className="w-full p-2 bg-slate-50 border-2 border-orange-300 rounded-xl font-bold text-right text-xs focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isUnsaved}
            className={`w-full py-3 font-bold rounded-xl flex items-center justify-center gap-2 transition-all ${
              isUnsaved
                ? 'bg-[#27ae60] hover:bg-emerald-700 text-white shadow-md cursor-pointer active:scale-98'
                : 'bg-slate-400 text-white shadow-none border border-slate-400/80 cursor-default'
            }`}
          >
            {isUnsaved ? (
              <>
                <Save className="w-4 h-4" />
                <span>Unsaved Value</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Saved Successfully</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Set Commissions Card (Per-Load Editable % with Single Date / From Date Onward / All Dates) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowCommissionPanel(prev => !prev)}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors cursor-pointer text-left"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <Percent className="w-4 h-4" />
              </span>
              <span className="text-sm font-extrabold text-slate-900">
                Set Commissions
              </span>
              {!isAdminAccount && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                  <Lock className="w-3 h-3" />
                  Admin Only
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1 truncate">
              {filterDate}: Shop {activeRatesForDate.shopCash}% · Jazz {activeRatesForDate.jazz}% · Telenor {activeRatesForDate.telenor}% · Zong {activeRatesForDate.zong}% · Ufone {activeRatesForDate.ufone}%
            </p>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
              showCommissionPanel ? 'rotate-180 text-emerald-600' : ''
            }`}
          />
        </button>

        {showCommissionPanel && (
          <form
            onSubmit={handleSaveCommissions}
            className="px-4 sm:px-5 pb-5 pt-3 border-t border-slate-100 space-y-4 text-xs"
          >
            {/* Shop Cash Commission (Default 8%) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Shop Cash Commission
              </div>
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-teal-50/70 border border-teal-200/80">
                <div className="min-w-0">
                  <span className="font-bold text-sm flex items-center gap-1.5 text-teal-800">
                    <Store className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>SHOP CASH</span>
                  </span>
                  <span className="text-[11px] text-teal-700/80 font-mono tabular-nums block mt-0.5">
                    Active: {activeRatesForDate.shopCash}% (Default 8%)
                  </span>
                </div>

                <div className="flex items-center shrink-0">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    disabled={!isAdminAccount}
                    value={rateInputs.shopCash}
                    onChange={e =>
                      setRateInputs(prev => ({
                        ...prev,
                        shopCash: e.target.value
                      }))
                    }
                    aria-label="Shop Cash commission percent"
                    className="w-20 p-2 bg-white border-2 border-teal-400 rounded-l-xl font-bold font-mono tabular-nums text-right text-xs text-slate-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  <span className="px-2.5 py-2 border-2 border-l-0 border-teal-400 bg-teal-100/70 rounded-r-xl font-extrabold text-teal-900 text-xs">
                    %
                  </span>
                </div>
              </div>
            </div>

            {/* EasyLoad Commissions (Default 2.4% per network) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                EasyLoad Commissions
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      id: 'jazz' as const,
                      label: 'JAZZ',
                      colorClass: 'text-amber-700',
                      borderClass: 'border-amber-300',
                      icon: <Bolt className="w-4 h-4 text-amber-500" />
                    },
                    {
                      id: 'telenor' as const,
                      label: 'TELENOR',
                      colorClass: 'text-blue-700',
                      borderClass: 'border-blue-300',
                      icon: <Circle className="w-4 h-4 text-blue-500" />
                    },
                    {
                      id: 'zong' as const,
                      label: 'ZONG',
                      colorClass: 'text-emerald-700',
                      borderClass: 'border-emerald-300',
                      icon: <Leaf className="w-4 h-4 text-emerald-500" />
                    },
                    {
                      id: 'ufone' as const,
                      label: 'UFONE',
                      colorClass: 'text-orange-700',
                      borderClass: 'border-orange-300',
                      icon: <Radio className="w-4 h-4 text-orange-500" />
                    }
                  ] as const
                ).map(net => (
                  <div
                    key={net.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/80 border border-slate-200/80"
                  >
                    <div className="min-w-0">
                      <span className={`font-bold text-sm flex items-center gap-1.5 ${net.colorClass}`}>
                        {net.icon}
                        <span>{net.label}</span>
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums block mt-0.5">
                        Active: {activeRatesForDate[net.id]}%
                      </span>
                    </div>

                    <div className="flex items-center shrink-0">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        disabled={!isAdminAccount}
                        value={rateInputs[net.id]}
                        onChange={e =>
                          setRateInputs(prev => ({
                            ...prev,
                            [net.id]: e.target.value
                          }))
                        }
                        aria-label={`${net.label} commission percent`}
                        className={`w-20 p-2 bg-white border-2 ${net.borderClass} rounded-l-xl font-bold font-mono tabular-nums text-right text-xs text-slate-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500`}
                      />
                      <span
                        className={`px-2.5 py-2 border-2 border-l-0 ${net.borderClass} bg-slate-100 rounded-r-xl font-extrabold text-slate-700 text-xs`}
                      >
                        %
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {isAdminAccount ? (
              <>
                {/* Date Scope Selector */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Apply Commission Change On (کس تاریخ پر لاگو ہو؟)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setCommissionMode('from_date_onward')}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        commissionMode === 'from_date_onward'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="font-bold text-xs">From {filterDate} Onward</div>
                      <div
                        className={`text-[10.5px] mt-0.5 ${
                          commissionMode === 'from_date_onward' ? 'text-emerald-100' : 'text-slate-500'
                        }`}
                      >
                        اس تاریخ سے آگے جاری رہے (پرانی تاریخیں محفوظ)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCommissionMode('single_date')}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        commissionMode === 'single_date'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="font-bold text-xs">Single Date ({filterDate})</div>
                      <div
                        className={`text-[10.5px] mt-0.5 ${
                          commissionMode === 'single_date' ? 'text-emerald-100' : 'text-slate-500'
                        }`}
                      >
                        صرف اسی ایک تاریخ کیلئے تبدیل کریں
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCommissionMode('all_dates')}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        commissionMode === 'all_dates'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="font-bold text-xs">All Dates (Sab Dates)</div>
                      <div
                        className={`text-[10.5px] mt-0.5 ${
                          commissionMode === 'all_dates' ? 'text-emerald-100' : 'text-slate-500'
                        }`}
                      >
                        تمام پرانی اور نئی تاریخوں پر لاگو کریں
                      </div>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResetDefaultRates}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Default 8% / 2.4%</span>
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 bg-[#2c3e50] hover:bg-slate-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Commissions</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3 text-center font-medium">
                صرف دکان کا مالک (Admin) Shop Cash اور EasyLoad کمیشن % تبدیل کر سکتا ہے۔
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
