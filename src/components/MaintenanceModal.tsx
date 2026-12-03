/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Wrench, Clock, Cog, ShieldAlert, Store, LogOut } from 'lucide-react';
import { usePOS } from '../context/POSContext';

function computeRemainingSeconds(endsAt: string | null): number | null {
  if (!endsAt) return null;
  const targetMs = new Date(endsAt).getTime();
  if (Number.isNaN(targetMs)) return null;
  return Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
}

export const MaintenanceModal: React.FC = () => {
  const {
    isMaintenanceActiveForUser,
    maintenanceConfig,
    maintenanceMatchReason,
    currentShop,
    currentUser,
    logout
  } = usePOS();

  const [timeLeft, setTimeLeft] = useState<number | null>(() =>
    computeRemainingSeconds(maintenanceConfig.endsAt)
  );

  useEffect(() => {
    if (!isMaintenanceActiveForUser) return;
    setTimeLeft(computeRemainingSeconds(maintenanceConfig.endsAt));
    const interval = setInterval(() => {
      setTimeLeft(computeRemainingSeconds(maintenanceConfig.endsAt));
    }, 1000);
    return () => clearInterval(interval);
  }, [isMaintenanceActiveForUser, maintenanceConfig.endsAt]);

  // STRICT GUARANTEE: Super Admin (and untargeted shops/users) NEVER see this overlay!
  if (!isMaintenanceActiveForUser) return null;

  let timerStr: string | null = null;
  if (timeLeft !== null) {
    const hours = Math.floor(timeLeft / 3600);
    const minutes = Math.floor((timeLeft % 3600) / 60);
    const seconds = timeLeft % 60;
    timerStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-300">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 max-w-md w-full p-6 sm:p-8 text-center relative overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Top Decorative Alert Bar */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600" />

        {/* Scope & Store Badges */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 mb-3">
          {maintenanceMatchReason && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800 border border-orange-200 text-[10px] font-black uppercase tracking-wide">
              <ShieldAlert className="w-3 h-3" />
              <span>{maintenanceMatchReason}</span>
            </span>
          )}
          {currentShop?.shop_name && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
              <Store className="w-3 h-3 text-slate-500" />
              <span>{currentShop.shop_name}</span>
            </span>
          )}
        </div>

        {/* Animated Gears Icon */}
        <div className="flex items-center justify-center gap-3 text-[#e67e22] mb-3">
          <Cog className="w-11 h-11 animate-spin [animation-duration:4s]" />
          <Wrench className="w-9 h-9 animate-bounce [animation-duration:2s]" />
        </div>

        <div>
          <h2 className="text-xl font-bold text-slate-800 mb-1.5">System Under Maintenance</h2>
          {currentUser?.name && (
            <p className="text-[11px] font-semibold text-slate-500 mb-2">
              Account: {currentUser.name} ({currentUser.role})
            </p>
          )}
          <div className="w-16 h-0.5 bg-slate-200 mx-auto my-3" />

          {/* Real Live Broadcast / Notice Message */}
          <div className="p-3.5 bg-amber-50 border border-amber-200/80 rounded-2xl text-xs font-semibold text-amber-900 leading-relaxed mb-4 text-center whitespace-pre-line">
            {maintenanceConfig.notice ||
              'System is under maintenance. Please do not upload any data or sync to live systems.'}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed mb-4">
            PWA offline mode is operational. Data is safely cached locally on your device and will be synced once maintenance finishes.
          </p>
        </div>

        {/* Countdown Box */}
        <div className="bg-[#fff5e6] border border-[#ffe0b2] rounded-xl p-3 text-[#d35400] text-xs font-bold flex items-center justify-center gap-2 mb-4">
          <Clock className="w-4 h-4 shrink-0" />
          {timerStr !== null ? (
            <>
              <span>Estimated Completion Time:</span>
              <span className="font-mono bg-[#e67e22] text-white px-2 py-0.5 rounded text-sm tracking-wider">
                {timerStr}
              </span>
            </>
          ) : (
            <span>Scheduled Maintenance — Service will resume shortly</span>
          )}
        </div>

        <p className="text-[11px] text-slate-400 mb-3">
          Thank you for your patience and cooperation!
        </p>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-center">
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch Account / Back to Login</span>
          </button>
        </div>
      </div>
    </div>
  );
};
