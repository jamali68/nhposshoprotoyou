/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Sparkles, X, Check } from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { useAppVersion } from '../utils/version';

export const WhatsNewModal: React.FC = () => {
  const { showWhatsNewModal, setShowWhatsNewModal } = usePOS();
  const { version: appVersion } = useAppVersion();

  if (!showWhatsNewModal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-[#1b263b] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-base">What&apos;s New in Version {appVersion}</h3>
          </div>

          <button
            type="button"
            onClick={() => setShowWhatsNewModal(false)}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-700/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 max-h-80 overflow-y-auto">
          <div className="space-y-3 text-left">
            <p className="text-xs text-slate-500 font-medium">
              We have released version {appVersion} with exciting updates, performance enhancements, and bug fixes:
            </p>
            <ul className="text-xs text-slate-700 space-y-3 list-disc pl-4 leading-relaxed">
              <li>
                <span className="font-bold text-slate-900">Expenses Manager &amp; Income/Expense Reports (Shop Cash vs Back Cash):</span> Dedicated <strong>Expenses (اخراجات)</strong> screen where Admin and Staff can record expenses separately under <strong>Shop Cash</strong> or <strong>Back Cash</strong> (account selector right at the top before Expense Type + custom types), with separate, user-wise, and merged Grand Total reports in Reports Center.
              </li>
              <li>
                <span className="font-bold text-slate-900">Complete All-Modules Reports Suite (15/15 Reports):</span> Added Daily Cash Book, Back Cash &amp; Wallet, EasyLoad Purchase &amp; Sale, Expense &amp; Income, Customer Udhar Khata, Wholesaler Payables, POS Counter Sales, Bottle Stock Valuation, Price Margin Sheet, Monthly Bachat Analytics, Reminders Follow-Up, Audit Logs, Staff Activity, and Drive Vault Log with CSV &amp; Print support.
              </li>
              <li>
                <span className="font-bold text-slate-900">All-Browser PWA Install &amp; Cross-Device Responsive UI:</span> Fixed iPhone Safari/Chrome Home Screen install guide, Android/Desktop 1-click PWA install, and cross-device <code>DateNavigator</code> layout so date arrows never overlap on iPhone or Android.
              </li>
              <li>
                <span className="font-bold text-slate-900">Khata Reversal Guard, Admin Password Reveal, Loan Banks &amp; 90-Day Archive:</span> Added pre-reversal validation guard on delete/restore, encrypted Admin-only Staff password reveal, Google Drive Loan Repayment custom banks (Akhuwat, Kashf, Halan + custom), and Super Admin 90-day Delete Entries archive.
              </li>
              <li>
                <span className="font-bold text-slate-900">Date-Wise Set Commissions (Shop Cash 8% &amp; EasyLoad 2.4%):</span> Admins can now customize Shop Cash Commission (default 8%) and per-network EasyLoad rates (Jazz, Telenor, Zong, Ufone — default 2.4%) directly inside EasyLoad Ledger with <strong>From Date Onward</strong> (auto carry-forward while keeping earlier dates safe), <strong>Single Date</strong>, and <strong>All Dates</strong> modes, synced live to Dashboard Profit Report, Daily Cash, Reports, CSV &amp; Print.
              </li>
              <li>
                <span className="font-bold text-slate-900">Reports Center &amp; EasyLoad Purchase Auto-Reversal:</span> Added a central Reports hub in the Sidebar featuring date-wise &amp; network-wise EasyLoad Purchase reports, exact rate columns, CSV export, and printing—plus full automatic Dashboard &amp; Ledger reversal whenever an EasyLoad purchase entry is deleted or edited.
              </li>
              <li>
                <span className="font-bold text-slate-900">Offline Smart Assistant &amp; Complete Bilingual User Guide (EN / اردو):</span> Added an offline-first, security-hardened Smart Assistant and full interactive User Guide with step-by-step instructions, FAQs, and real-world practical examples for every module in English and Urdu.
              </li>
              <li>
                <span className="font-bold text-slate-900">Targeted System Maintenance Studio (Super Admin Always Exempt):</span> Maintenance mode now applies strictly to targeted user accounts and never locks out the Super Admin screen. Target All Shops (with VIP exclusions), Package-Wise (Free / Basic / Pro / 7-Day Trial), or Single/Multiple Shops, with role scopes, live countdown timers, and Urdu/English notice templates synced in real time.
              </li>
              <li>
                <span className="font-bold text-slate-900">Google Drive Offline Pending Queue &amp; Sticky Header Stability:</span> Bill &amp; receipt uploads queued while offline now appear in an interactive Pending Upload Queue banner and automatically sync to Google Drive upon reconnect, alongside ultra-smooth zero-jitter sticky header scrolling and improved PC Auto-Open setup.
              </li>
              <li>
                <span className="font-bold text-slate-900">15GB Google Drive Vault Stability, Refresh Persistence &amp; Crash Fix:</span> Fixed the `toUpperCase` crash caused by connected staff Gmail metadata mixing into receipt lists, preserved active Google Drive Vault logins across browser page refreshes via shop-scoped tab session caching, and added mobile-safe error wrapping with 1-click Google Drive API diagnostics.
              </li>
              <li>
                <span className="font-bold text-slate-900">Instant Auto-Suggest Search in Wholesaler &amp; Customer Ledgers:</span> Typing any name, invoice, phone number, or balance in Wholesaler or Customer Credit Ledger opens an instant auto-suggest dropdown right below the search bar—tap any account to jump directly to that highlighted record.
              </li>
              <li>
                <span className="font-bold text-slate-900">Strict Demo Store Staff Isolation &amp; Outer Shield Hardening:</span> Enforced multi-layer shop-ID isolation so switching from a real account to Demo Store on the same device never carries over staff accounts, alongside exact production domain lock (`nhposshop.netlify.app`), Netlify edge 404 probe blocking, and Firestore subscription date locks.
              </li>
              <li>
                <span className="font-bold text-slate-900">SaaS Landing Page with Live Package &amp; Permission Sync:</span> Visitors now land on a complete SaaS storefront showcasing all 15 sidebar modules (including Google Drive Receipt Vault), live Free/Basic/Pro packages, and the full ✓/✕ permission table synced in real time directly from Super Admin package settings.
              </li>
              <li>
                <span className="font-bold text-slate-900">Package Active Date, Expiry Date, 3-Day Notice &amp; Auto Free Plan:</span> Super Admin can assign Trial (7 Days), 1–24 Months, or custom Calendar expiry dates; Shop Admin Profile shows Remaining Days, a 3-day pre-expiry Notice Board appears to Admin &amp; Staff, and expired plans shift automatically to Free Plan defaults.
              </li>
              <li>
                <span className="font-bold text-slate-900">Smart Reminders &amp; Isolated Google Drive Receipt Vault:</span> Attach scheduled or instant reminders to any transaction with bell notifications &amp; Complete/Incomplete remarks, while Google Drive OAuth remains 100% isolated from POS login and password reset flows.
              </li>
              <li>
                <span className="font-bold text-slate-900">Smart 3-Button Login Screen:</span> Streamlined top navigation into 3 clean buttons (<strong>Admin Login</strong>, <strong>Staff Login</strong>, and <strong>Demo</strong>), with a smart Sign In / Create New Shop switcher built right inside Admin Login.
              </li>
              <li>
                <span className="font-bold text-slate-900">Google Password Reset &amp; Instant New Password Popup:</span> On the Reset Password page, users can click &ldquo;Continue with Google&rdquo; at the top using their registered shop email to log in and immediately set a new password via an automatic popup.
              </li>
              <li>
                <span className="font-bold text-slate-900">Super Admin Security Lock (Sidebar-Only Entry):</span> Removed the Super Admin button from the Login screen; Super Admin Portal is strictly accessible only from the Sidebar when logged in with the 2 authorized Master emails.
              </li>
              <li>
                <span className="font-bold text-slate-900">Data Update Delay &amp; Loading Wheel (All Accounts):</span> Every Add, Edit, and Delete action displays a clear spinning Loading Wheel for 1.0 sec (default), configurable anytime by Super Admin for all accounts.
              </li>
              <li>
                <span className="font-bold text-slate-900">Instant Multi-User Online &amp; Offline Sync:</span> Store Admin and Staff (`NH-`) accounts can log in online or offline seamlessly, with instant real-time cloud sync across all connected devices of the same shop.
              </li>
              <li>
                <span className="font-bold text-slate-900">Super Admin Master Portal &amp; Server Core:</span> Secure master control with Netlify Functions (`authCore.js`), PBKDF2-SHA256 password encryption, live multi-shop database management, and module controls.
              </li>
              <li>
                <span className="font-bold text-slate-900">Progressive Web App (PWA {appVersion}):</span> Enhanced offline caching, fast background updates, iPhone/Android/Desktop install support, and full compatibility across AI Studio, GitHub Pages, and Netlify.
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-100 p-4 flex justify-center">
          <button
            type="button"
            onClick={() => setShowWhatsNewModal(false)}
            className="flex items-center gap-1.5 px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/20 active:scale-95"
          >
            <Check className="w-4 h-4" />
            <span>Got it, Thanks!</span>
          </button>
        </div>
      </div>
    </div>
  );
};
