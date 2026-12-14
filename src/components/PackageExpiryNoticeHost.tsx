/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Clock, ShieldAlert, UserCheck } from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService, getTodayLocalDateKey } from '../superadmin/superAdminService';
import { ShopPackageSubscriptionStatus } from '../superadmin/types';

/**
 * Global Package Expiry Notice Board & Auto-Downgrade Alert Host
 *
 * 1) 3 Days Before Expiry (0 <= remainingDays <= 3):
 *    - Displays a Notice Board Popup to BOTH Shop Admin and Staff Users:
 *      "Your Package End at" + BIG BOLD Expiry Date + Remaining Days
 *      with a full-border Green "Ok I know" button at the bottom.
 *
 * 2) When Package Expires without Payment (remainingDays < 0):
 *    - Automatically shifted to Free Plan defaults by `superAdminService`.
 *    - For Staff Users: prominently shows "Please Contact Your Admin" + Shop Admin's Name
 *      in the Notice Board Popup (with Green "Ok I know" button) AND a slim on-screen notice bar.
 *    - For Shop Admin: shows Package Expired & Auto-Shifted to Free Plan notice with big Expiry Date
 *      and Green "Ok I know" button.
 */
export const PackageExpiryNoticeHost: React.FC = () => {
  const { currentUser, currentShop, isDemoMode } = usePOS();
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [dismissedKey, setDismissedKey] = useState<string>('');

  useEffect(() => {
    const onPolicyUpdate = () => setRefreshTick(t => t + 1);
    window.addEventListener('taj_module_control_updated', onPolicyUpdate);
    window.addEventListener('taj_shop_bypass_updated', onPolicyUpdate);
    // Also re-check periodically in case midnight crosses while app is left open
    const interval = window.setInterval(() => setRefreshTick(t => t + 1), 60_000);
    return () => {
      window.removeEventListener('taj_module_control_updated', onPolicyUpdate);
      window.removeEventListener('taj_shop_bypass_updated', onPolicyUpdate);
      window.clearInterval(interval);
    };
  }, []);

  if (!currentUser || isDemoMode) return null;

  const normalizedRole = (currentUser.role || '').trim().toLowerCase();
  const isVerifiedSuperAdmin =
    normalizedRole === 'super_admin' && superAdminService.isMasterAdminEmail(currentUser.email);
  if (isVerifiedSuperAdmin) return null;

  const shopId = currentShop?.id || currentUser.shopId;
  if (!shopId) return null;

  // Read live package validity status (re-evaluated whenever refreshTick changes)
  void refreshTick;
  const sub: ShopPackageSubscriptionStatus = superAdminService.getShopPackageSubscriptionStatus(shopId);

  if (!sub.isExpiringSoon && !sub.isExpired) {
    return null;
  }

  // Only show the Package Expired notice for the first 5 days after expiry (-1 to -5)
  if (sub.isExpired && (sub.remainingDays === null || sub.remainingDays < -5)) {
    return null;
  }

  const isStoreAdmin = Boolean(
    currentUser.isGoogleUser || normalizedRole === 'admin' || normalizedRole === 'super_admin'
  );
  const adminDisplayName = (currentShop?.owner_name || '').trim() || 'Shop Admin';
  const todayKey = getTodayLocalDateKey();
  const noticeKey = `taj_pkg_notice_ack_${shopId}_${sub.isExpired ? 'expired' : 'warn'}_${sub.expiresAt || 'none'}_${todayKey}_${currentUser.username || currentUser.email || 'user'}`;

  let alreadyAcknowledgedToday = dismissedKey === noticeKey;
  if (!alreadyAcknowledgedToday) {
    try {
      alreadyAcknowledgedToday =
        localStorage.getItem(noticeKey) === '1' || sessionStorage.getItem(noticeKey) === '1';
    } catch {
      alreadyAcknowledgedToday = false;
    }
  }

  const handleAcknowledge = () => {
    try {
      localStorage.setItem(noticeKey, '1');
      sessionStorage.setItem(noticeKey, '1');
    } catch {}
    setDismissedKey(noticeKey);
  };

  const formattedExpiry = sub.formattedExpiresAt || sub.expiresAt || 'Expired';
  const configuredPkgLabel =
    sub.configuredPackageType === 'pro'
      ? 'PRO PACKAGE'
      : sub.configuredPackageType === 'basic'
      ? 'BASIC PACKAGE'
      : 'PACKAGE';

  return (
    <>
      {/* Slim persistent on-screen reminder bar for Staff Users when Package is Expired & shifted to Free Plan */}
      {sub.isExpired && !isStoreAdmin && alreadyAcknowledgedToday && (
        <div
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[85] w-[calc(100%-1.5rem)] max-w-xl bg-rose-950/95 text-white border-2 border-rose-400/70 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center justify-between gap-3 backdrop-blur-md"
          role="alert"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-black text-rose-100 leading-tight truncate">
                Package Ended ({formattedExpiry}) · Shifted to Free Plan
              </p>
              <p className="text-[11px] font-bold text-amber-300 leading-tight truncate">
                Please Contact Your Admin: {adminDisplayName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.removeItem(noticeKey);
                sessionStorage.removeItem(noticeKey);
              } catch {}
              setDismissedKey('');
            }}
            className="shrink-0 px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-[10px] font-black text-white border border-white/25 cursor-pointer"
          >
            Notice
          </button>
        </div>
      )}

      {/* Main Notice Board Popup (3-Day Pre-Expiry Warning OR Expired Free-Plan Notice) */}
      {!alreadyAcknowledgedToday && (
        <div
          className="fixed inset-0 z-[9500] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pkg-expiry-notice-title"
        >
          <div
            className={`w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border-2 animate-in zoom-in-95 duration-200 ${
              sub.isExpired
                ? 'bg-white border-rose-500'
                : 'bg-white border-amber-500'
            }`}
          >
            {/* Notice Board Header Banner */}
            <div
              className={`px-5 py-4 text-white flex items-center gap-3 ${
                sub.isExpired
                  ? 'bg-gradient-to-r from-rose-700 via-rose-600 to-red-700'
                  : 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700'
              }`}
            >
              <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
                {sub.isExpired ? (
                  <ShieldAlert className="w-6 h-6 text-white" />
                ) : (
                  <AlertTriangle className="w-6 h-6 text-white" />
                )}
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-white/85 block">
                  {sub.isExpired ? 'Package Notice Board · Free Plan Active' : 'Important Notice Board'}
                </span>
                <h2 id="pkg-expiry-notice-title" className="text-lg font-black leading-tight">
                  {sub.isExpired ? 'Package Expired' : 'Package Expiry Reminder'}
                </h2>
              </div>
            </div>

            {/* Notice Board Body */}
            <div className="p-5 space-y-4 text-center">
              {/* Big Highlighted Expiry Date Card */}
              <div
                className={`rounded-2xl p-4 border-2 space-y-1.5 ${
                  sub.isExpired
                    ? 'bg-rose-50 border-rose-200'
                    : 'bg-amber-50 border-amber-300'
                }`}
              >
                <p
                  className={`text-xs sm:text-sm font-black uppercase tracking-wider ${
                    sub.isExpired ? 'text-rose-700' : 'text-amber-800'
                  }`}
                >
                  {sub.isExpired ? 'Your Package Ended at' : 'Your Package End at'}
                </p>

                {/* BIG BOLD EXPIRY DATE */}
                <div className="flex items-center justify-center gap-2 py-1">
                  <Calendar
                    className={`w-7 h-7 shrink-0 ${
                      sub.isExpired ? 'text-rose-600' : 'text-amber-600'
                    }`}
                  />
                  <span
                    className={`text-3xl sm:text-4xl font-black tracking-tight font-mono ${
                      sub.isExpired ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {formattedExpiry}
                  </span>
                </div>

                {/* Remaining Days or Auto-Downgrade Pill */}
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-black">
                    {configuredPkgLabel}
                    {sub.isTrial ? ' (TRIAL)' : ''}
                  </span>
                  {sub.isExpired ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-black">
                      Shifted to Free Plan
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-600 text-white text-[11px] font-black">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {sub.remainingDays === 0
                          ? 'Expires Today (0 Days Left)'
                          : `Remaining Days: ${sub.remainingDays}`}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Role-Specific Guidance Message */}
              {sub.isExpired ? (
                !isStoreAdmin ? (
                  /* STAFF USER EXPIRED MESSAGE: "Please Contact Your Admin" + Admin Name */
                  <div className="rounded-2xl bg-slate-900 text-white p-4 border-2 border-amber-400/70 space-y-2 shadow-md">
                    <p className="text-sm font-black text-amber-300 uppercase tracking-wide">
                      Please Contact Your Admin
                    </p>
                    <div className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/10 border border-white/20">
                      <UserCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span className="text-lg font-black text-white">{adminDisplayName}</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed pt-1">
                      اس دکان کا پیکج ختم ہو چکا ہے اور اکاؤنٹ خودکار طور پر{' '}
                      <strong className="text-emerald-300">Free Plan</strong> پر منتقل ہو گیا ہے۔ براہِ مہربانی اپنے ایڈمن{' '}
                      <strong className="text-amber-300">{adminDisplayName}</strong> سے رابطہ کریں۔
                    </p>
                  </div>
                ) : (
                  /* SHOP ADMIN EXPIRED MESSAGE */
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 leading-relaxed space-y-1">
                    <p className="font-black text-rose-700">
                      Your subscription has ended and your shop has been automatically shifted to Free Plan defaults.
                    </p>
                    <p>
                      پیکج کی معیاد ختم ہونے کی وجہ سے آپ کی دکان خودکار طور پر <strong>Free Plan</strong> پر منتقل ہو گئی ہے۔ براہِ مہربانی ادائیگی (Payment) کر کے سپر ایڈمن سے پیکج دوبارہ ایکٹیو کروائیں۔
                    </p>
                  </div>
                )
              ) : (
                /* 3-DAY PRE-EXPIRY WARNING MESSAGE (For both Admin & Staff) */
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 leading-relaxed space-y-1.5">
                  {!isStoreAdmin ? (
                    <>
                      <p className="font-bold text-slate-800">
                        Please inform your Admin (<strong className="text-indigo-700">{adminDisplayName}</strong>) to renew the package before expiry, otherwise the shop will automatically shift to the Free Plan.
                      </p>
                      <p className="text-[11px] text-slate-600">
                        پیکج ختم ہونے میں صرف <strong>{sub.remainingDays} دن</strong> باقی ہیں۔ براہِ مہربانی اپنے ایڈمن <strong>{adminDisplayName}</strong> کو مطلع کریں۔
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-slate-800">
                        Please renew your subscription before <strong>{formattedExpiry}</strong> to keep all package features active without interruption, otherwise your account will automatically shift to the Free Plan.
                      </p>
                      <p className="text-[11px] text-slate-600">
                        پیکج ختم ہونے میں صرف <strong>{sub.remainingDays} دن</strong> باقی ہیں۔ وقت پر ادائیگی کر کے سپر ایڈمن سے تاریخ بڑھا لیں ورنہ سسٹم Free Plan پر منتقل ہو جائے گا۔
                      </p>
                    </>
                  )}
                </div>
              )}

              {/* Full-Border Green "Ok I know" Button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleAcknowledge}
                  className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-base tracking-wide border-4 border-emerald-400 shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Ok I know</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
