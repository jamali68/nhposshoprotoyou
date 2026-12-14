/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Menu, Zap, Download, RefreshCw, CheckCircle2, AlertCircle, Cloud, Clock, Lock, Unlock, Eye, ShieldCheck, ArrowLeft, Bell } from 'lucide-react';
import { POSProvider, usePOS } from './context/POSContext';
import { formatTime12h, formatRelativeTime } from './utils/syncTime';
import { syncPageSeoMetadata } from './utils/seo';
import { Sidebar } from './components/Sidebar';
import { TajLogo } from './components/TajLogo';
import { WhatsNewModal } from './components/WhatsNewModal';
import { MaintenanceModal } from './components/MaintenanceModal';
import { IndependenceOverlay } from './components/IndependenceOverlay';
import { ShopSetupModal } from './components/ShopSetupModal';
import { ForcePasswordChangeModal } from './components/ForcePasswordChangeModal';
import { AdminProfileModal } from './components/AdminProfileModal';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { PWAInstallGuideModal } from './components/PWAInstallGuideModal';
import { AppDialogHost } from './components/AppDialogHost';
import { PushNotificationHost } from './components/PushNotificationHost';
import { ReminderHostModal } from './components/ReminderHostModal';
import { PackageExpiryNoticeHost } from './components/PackageExpiryNoticeHost';
import {
  getCurrentReminderUserKey,
  isReminderDueForUser,
  isReminderFeedbackUnreadForUser
} from './services/reminderService';
import { useUserActivityTracker } from './services/userActivityService';

import { LandingPageView } from './views/LandingPageView';
import { LoginView } from './views/LoginView';
import { DashboardView } from './views/DashboardView';
import { DailyCashView } from './views/DailyCashView';
import { BackCashView } from './views/BackCashView';
import { EasyloadLedgerView } from './views/EasyloadLedgerView';
import { BottleStockView } from './views/BottleStockView';
import { ItemsPriceView } from './views/ItemsPriceView';
import { WholesalerBillsView } from './views/WholesalerBillsView';
import { CustomerBillsView } from './views/CustomerBillsView';
import { POSSaleView } from './views/POSSaleView';
import { DeletedHistoryView } from './views/DeletedHistoryView';
import { EditHistoryLogsView } from './views/EditHistoryLogsView';
import { StaffManagementView } from './views/StaffManagementView';
import { MonthlySummaryView } from './views/MonthlySummaryView';
import { GoogleDriveVaultView } from './views/GoogleDriveVaultView';
import { RemindersView } from './views/RemindersView';
import { ReportsView } from './views/ReportsView';
import { ExpensesView } from './views/ExpensesView';
import { UserGuideView } from './views/UserGuideView';
import { VideoGuideView } from './views/VideoGuideView';
import { PackagesInfoView } from './views/PackagesInfoView';
import { SmartAssistantWidget } from './components/SmartAssistantWidget';
import { SuperAdminView } from './superadmin/SuperAdminView';
import { SuperAdminAuthModal } from './superadmin/SuperAdminAuthModal';
import { superAdminService, MASTER_EMAIL, ALL_CONTROLLABLE_MODULES } from './superadmin/superAdminService';
import { auth, googleProvider, signInWithPopup } from './firebase';

const MainAppContent: React.FC = () => {
  const {
    currentUser,
    currentShop,
    activeView,
    setActiveView,
    goBack,
    stepBackView,
    registerBackHandler,
    executeTopBackHandler,
    isFirebaseConnected,
    firebaseSyncStatus,
    lastSyncTime,
    hasPendingChanges,
    pendingSyncCount,
    isSyncing,
    nextSyncRemainingSec,
    isWaitingForOnlineSync,
    autoSyncIntervalMinutes,
    dailyBypassLimit,
    dailyBypassRemaining,
    activeShopPackageType,
    syncNow,
    isDemoMode,
    isSuperAdminDemoEditor,
    demoResetIntervalMinutes,
    demoTimeLeft,
    resetDemoData,
    saveCurrentAsDemoTemplate,
    exitSuperAdminDemoEditor,
    isSuperAdminSupportMode,
    superAdminSupportEditMode,
    isLoadingSupportStore,
    setSuperAdminSupportEditMode,
    exitStoreAsSuperAdmin,
    refreshSupportStoreFromCloud,
    exportDataJSON,
    logout,
    loginWithGmail,
    showAdminProfileModal,
    setShowAdminProfileModal,
    isAppInstalled,
    installApp,
    mutationLoader,
    reminders,
    isOtpVerificationRequired,
    authRedirectError
  } = usePOS();
  const [unauthScreen, setUnauthScreen] = useState<'landing' | 'login'>('landing');
  const [loginInitialTab, setLoginInitialTab] = useState<'login' | 'signup' | 'staff_login' | 'demo_store'>('login');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showReminderBellModal, setShowReminderBellModal] = useState(false);
  const [bellNowMs, setBellNowMs] = useState<number>(() => Date.now());
  const [isPublishingDemo, setIsPublishingDemo] = useState(false);
  const [isVerifyingDemoAuth, setIsVerifyingDemoAuth] = useState(false);
  const [demoPublishFeedback, setDemoPublishFeedback] = useState<{
    ok: boolean;
    text: string;
    needsGoogleAuth?: boolean;
  } | null>(null);
  const [confirmEnableSupportEdits, setConfirmEnableSupportEdits] = useState(false);
  const [isSyncingSupportEdits, setIsSyncingSupportEdits] = useState(false);
  const [supportSyncMsg, setSupportSyncMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [showStatusToast, setShowStatusToast] = useState<boolean>(false);
  const [topSyncFeedback, setTopSyncFeedback] = useState<{ text: string; isNoPending?: boolean; isError?: boolean } | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState<boolean>(false);
  const [showExitToast, setShowExitToast] = useState<boolean>(false);
  const [showSuperAdminAuthModal, setShowSuperAdminAuthModal] = useState<boolean>(false);
  const [, setModuleControlTick] = useState<number>(0);
  const lastBackPressTimeRef = useRef<number>(0);
  const exitToastTimerRef = useRef<any>(null);
  const statusPopupRef = useRef<HTMLDivElement | null>(null);
  const [, setTick] = useState<number>(0);

  // Local-first batched User Activity tracker (0% serverless calls, flushes only on hide/15m/logout)
  useUserActivityTracker({
    currentUser,
    currentShop,
    activeView,
    isDemoMode,
    isSuperAdminSupportMode
  });

  useEffect(() => {
    const t = setInterval(() => setBellNowMs(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const myReminderKey = getCurrentReminderUserKey(currentUser);
  const activeBellCount = myReminderKey
    ? reminders.filter(
        r =>
          isReminderDueForUser(r, myReminderKey, bellNowMs) ||
          isReminderFeedbackUnreadForUser(r, myReminderKey)
      ).length
    : 0;

  // Module Control & Shop Status Listener (Super Admin entry is strictly restricted to the Sidebar when logged in as one of the 2 Master emails)
  useEffect(() => {
    const handleModuleUpdate = () => setModuleControlTick(t => t + 1);
    window.addEventListener('taj_module_control_updated', handleModuleUpdate);
    window.addEventListener('taj_shop_status_changed', handleModuleUpdate);

    return () => {
      window.removeEventListener('taj_module_control_updated', handleModuleUpdate);
      window.removeEventListener('taj_shop_status_changed', handleModuleUpdate);
    };
  }, []);

  // Auto-tick every 30s so relative times ("Just now", "2 mins ago") stay fresh
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Register Back Handler for Sidebar (Hardware back closes sidebar first)
  useEffect(() => {
    if (!isSidebarOpen) return;
    return registerBackHandler(() => {
      setIsSidebarOpen(false);
      return true;
    });
  }, [isSidebarOpen, registerBackHandler]);

  // Register Back Handler for Install Guide Modal
  useEffect(() => {
    if (!showInstallGuide) return;
    return registerBackHandler(() => {
      setShowInstallGuide(false);
      return true;
    });
  }, [showInstallGuide, registerBackHandler]);

  // Register Back Handler & Click-Outside Handler for Status Toast Card
  useEffect(() => {
    if (!showStatusToast) return;

    const handleOutsidePointer = (event: MouseEvent | TouchEvent) => {
      if (
        statusPopupRef.current &&
        event.target instanceof Node &&
        !statusPopupRef.current.contains(event.target)
      ) {
        setShowStatusToast(false);
      }
    };

    document.addEventListener('mousedown', handleOutsidePointer);
    document.addEventListener('touchstart', handleOutsidePointer, { passive: true });
    const unregisterBack = registerBackHandler(() => {
      setShowStatusToast(false);
      return true;
    });

    return () => {
      document.removeEventListener('mousedown', handleOutsidePointer);
      document.removeEventListener('touchstart', handleOutsidePointer);
      unregisterBack();
    };
  }, [showStatusToast, registerBackHandler]);

  // Initial history state anchor on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState({ appState: 'root', view: 'dashboard' }, '', window.location.href);
      window.history.pushState({ appState: 'app', view: activeView }, '', window.location.href);
    }
  }, []);

  // Hardware Back Button & Browser Popstate Navigation
  useEffect(() => {
    const handlePopState = () => {
      // 1. If any modal / dialog / sidebar back handler is active, invoke it!
      if (executeTopBackHandler()) {
        // Re-push state so user doesn't lose history buffer
        window.history.pushState({ appState: 'app', view: activeView }, '', window.location.href);
        return;
      }

      // 2. If user is in a sub-view (not on dashboard), go one step back to previous view!
      if (activeView !== 'dashboard') {
        stepBackView();
        return;
      }

      // 3. User is already on Dashboard! Check for double-press to exit
      const now = Date.now();
      if (now - lastBackPressTimeRef.current < 2000) {
        // Double-press within 2 seconds: allow exit!
        try {
          window.close();
        } catch (_) {}
      } else {
        // First press: warn user and arm the double-press timer
        lastBackPressTimeRef.current = now;
        window.history.pushState({ appState: 'app', view: 'dashboard' }, '', window.location.href);
        setShowExitToast(true);
        if (exitToastTimerRef.current) clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = setTimeout(() => {
          setShowExitToast(false);
        }, 2000);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitToastTimerRef.current) clearTimeout(exitToastTimerRef.current);
    };
  }, [activeView, executeTopBackHandler, stepBackView]);

  // Dynamic SPA SEO synchronization (canonical, og:url, og:image, page title & robots directive)
  useEffect(() => {
    if (!currentUser) {
      const forceLoginScreen = Boolean(isOtpVerificationRequired || authRedirectError);
      const screen = unauthScreen === 'landing' && !forceLoginScreen ? 'landing' : 'login';
      syncPageSeoMetadata({ screen });
      return;
    }
    syncPageSeoMetadata({ screen: 'app', activeView });
  }, [currentUser, unauthScreen, isOtpVerificationRequired, authRedirectError, activeView]);

  if (!currentUser) {
    const forceLoginScreen = Boolean(isOtpVerificationRequired || authRedirectError);
    if (unauthScreen === 'landing' && !forceLoginScreen) {
      return (
        <>
          <LandingPageView
            onOpenAuth={(tab = 'login') => {
              setLoginInitialTab(tab);
              setUnauthScreen('login');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
          <PWAInstallBanner />
        </>
      );
    }

    return (
      <>
        <LoginView
          initialTab={loginInitialTab}
          onBackToLanding={() => {
            setUnauthScreen('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        <PWAInstallBanner />
      </>
    );
  }

  const isAuthorizedSuperAdmin = Boolean(
    currentUser.role === 'super_admin' &&
    superAdminService.isMasterAdminEmail(currentUser.email)
  );

  // Enforce Store Suspension for non-Super-Admin users
  if (!isAuthorizedSuperAdmin && superAdminService.isShopSuspended(currentUser.shopId)) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-6 text-center shadow-2xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-black text-slate-900">Store Account Suspended</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            آپ کی دکان کا اکاؤنٹ عارضی طور پر سپر ایڈمن کی جانب سے معطل (Suspended) کیا گیا ہے۔ برائے مہربانی سسٹم ایڈمنسٹریٹر سے رابطہ کریں۔
          </p>
          <button
            type="button"
            onClick={logout}
            className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs cursor-pointer"
          >
            Back to Login Screen
          </button>
        </div>
      </div>
    );
  }

  const handleStatusClick = () => {
    setShowStatusToast(prev => !prev);
  };

  const renderActiveView = () => {
    // Check if current module is Locked by Super Admin or Store Admin
    const userWithShop = currentUser
      ? { ...currentUser, shopId: currentShop?.id || currentUser.shopId }
      : null;
    const lockCheck = superAdminService.isModuleUnlockedForUser(activeView, userWithShop);
    if (
      !isAuthorizedSuperAdmin &&
      activeView !== 'dashboard' &&
      activeView !== 'reports' &&
      activeView !== 'user_guide' &&
      activeView !== 'video_guide' &&
      activeView !== 'packages_info' &&
      activeView !== 'super_admin' &&
      activeView !== 'google_drive_vault' &&
      !lockCheck.unlocked
    ) {
      const lookupModId = activeView === 'permissions' ? 'staff_management' : activeView;
      const modInfo = ALL_CONTROLLABLE_MODULES.find(m => m.id === lookupModId);
      const isSuperLock = lockCheck.lockedBy === 'super_admin';
      return (
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center max-w-md mx-auto my-8 shadow-lg space-y-4 animate-in fade-in">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-inner">
            <Lock className="w-8 h-8" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-black uppercase">
            <Lock className="w-3 h-3" />
            <span>{isSuperLock ? 'Locked by Super Admin' : 'Locked by Store Admin'}</span>
          </div>
          <h3 className="font-black text-lg text-slate-900">
            🔒 {modInfo ? `${modInfo.label} (${modInfo.urduLabel})` : 'Option'} Locked
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isSuperLock
              ? 'یہ آپشن سسٹم کے سپر ایڈمن کی جانب سے اس دکان کیلئے لاک (🔒 Locked) کیا گیا ہے۔'
              : 'یہ آپشن دکان کے ایڈمن کی جانب سے آپ کے اکاؤنٹ کیلئے لاک (🔒 Locked) کیا گیا ہے۔ ان لاک کروانے کیلئے ایڈمن سے رابطہ کریں۔'}
          </p>
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl cursor-pointer shadow-sm transition-all active:scale-95"
          >
            Return to Dashboard
          </button>
        </div>
      );
    }

    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'daily_cash':
        return <DailyCashView />;
      case 'back_cash':
        return <BackCashView />;
      case 'easyload':
        return <EasyloadLedgerView />;
      case 'bottle_stock':
        return <BottleStockView />;
      case 'items_price':
        return <ItemsPriceView />;
      case 'wholesaler':
        return <WholesalerBillsView />;
      case 'customer':
        return <CustomerBillsView />;
      case 'pos':
        return <POSSaleView />;
      case 'deleted_history':
        return <DeletedHistoryView />;
      case 'edit_logs':
        return <EditHistoryLogsView />;
      case 'staff_management':
      case 'permissions': {
        const isStoreAdmin = Boolean(currentUser?.isGoogleUser || currentUser?.role === 'admin' || isAuthorizedSuperAdmin);
        return isStoreAdmin ? <StaffManagementView /> : <DashboardView />;
      }
      case 'monthly_summary':
        return <MonthlySummaryView />;
      case 'google_drive_vault':
        return <GoogleDriveVaultView />;
      case 'reminders':
        return <RemindersView />;
      case 'reports':
        return <ReportsView />;
      case 'expenses':
        return <ExpensesView />;
      case 'user_guide':
        return <UserGuideView />;
      case 'video_guide':
        return <VideoGuideView />;
      case 'packages_info':
        return <PackagesInfoView />;
      case 'super_admin':
        return isAuthorizedSuperAdmin ? <SuperAdminView /> : <DashboardView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7f6] text-slate-800 font-sans flex flex-col selection:bg-blue-600 selection:text-white">


      {/* Sidebar Component */}
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      {/* Main Content Area */}
      <div className="md:ml-64 flex-1 flex flex-col min-w-0">
        {/* Super Admin Direct Store Inspection / Support Mode Top Banner */}
        {isSuperAdminSupportMode && activeView !== 'super_admin' && (
          <div
            className={`px-3 sm:px-4 py-2.5 text-xs shadow-md z-30 border-b transition-colors ${
              superAdminSupportEditMode
                ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-rose-700 text-white border-amber-300/50'
                : 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white border-indigo-500/40'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Left: Store Identity & Read-Only / Live Edit Status */}
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-black text-[10px] uppercase tracking-wider shrink-0 ${
                    superAdminSupportEditMode
                      ? 'bg-white text-rose-700 shadow-xs'
                      : 'bg-indigo-500/25 text-indigo-100 border border-indigo-400/40'
                  }`}
                >
                  {superAdminSupportEditMode ? (
                    <>
                      <Unlock className="w-3 h-3" />
                      <span>Changes: ON (Live Edit)</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3" />
                      <span>View-Only (Read Only)</span>
                    </>
                  )}
                </span>

                <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="font-bold text-white truncate max-w-[180px] sm:max-w-[260px]">
                    {currentShop?.shop_name || 'Customer Store'}
                  </span>
                  {currentShop?.owner_email && (
                    <span className="hidden sm:inline font-mono text-[10px] text-white/75 truncate max-w-[200px]">
                      ({currentShop.owner_email})
                    </span>
                  )}
                </div>

                {isLoadingSupportStore && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Loading store cloud data...</span>
                  </span>
                )}
              </div>

              {/* Right: Changes Toggle, Sync, Refresh, Download Data, Exit */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-[11px] font-bold">
                {/* Explicit Changes ON/OFF Control with 1-Click Safety Confirm */}
                {!superAdminSupportEditMode ? (
                  confirmEnableSupportEdits ? (
                    <div className="inline-flex items-center gap-1 bg-rose-950/80 border border-rose-400/50 rounded-lg px-2 py-1">
                      <span className="text-[10px] text-amber-200 font-bold">Enable Live Changes?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSuperAdminSupportEditMode(true);
                          setConfirmEnableSupportEdits(false);
                        }}
                        className="px-2 py-0.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded text-[10px] font-black cursor-pointer"
                      >
                        Yes, Turn ON
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmEnableSupportEdits(false)}
                        className="px-1.5 py-0.5 bg-white/15 hover:bg-white/25 text-white rounded text-[10px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmEnableSupportEdits(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-lg transition-colors cursor-pointer"
                      title="Abhi Read-Only mode hai — Changes ON karne ke liye click karein"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                      <span>Changes: OFF</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSuperAdminSupportEditMode(false);
                      setConfirmEnableSupportEdits(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white text-rose-700 hover:bg-rose-50 rounded-lg font-black shadow-xs transition-colors cursor-pointer"
                    title="Changes band kar ke dobara safe Read-Only mode mein jayein"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Changes: ON (Lock)</span>
                  </button>
                )}

                {/* Sync Live Changes Button when Changes are ON and edits are queued */}
                {superAdminSupportEditMode && pendingSyncCount > 0 && (
                  <button
                    type="button"
                    disabled={isSyncingSupportEdits}
                    onClick={async () => {
                      setIsSyncingSupportEdits(true);
                      setSupportSyncMsg(null);
                      try {
                        const res = await syncNow(true);
                        setSupportSyncMsg(
                          res.success
                            ? '✓ Store changes Cloud par save ho gaye!'
                            : res.error || 'Sync failed.'
                        );
                        setTimeout(() => setSupportSyncMsg(null), 4000);
                      } finally {
                        setIsSyncingSupportEdits(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 rounded-lg font-black shadow-xs transition-colors cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>
                      {isSyncingSupportEdits ? 'Saving...' : `Sync Changes (${pendingSyncCount})`}
                    </span>
                  </button>
                )}

                {/* Refresh Cloud Data */}
                <button
                  type="button"
                  disabled={isLoadingSupportStore}
                  onClick={() => void refreshSupportStoreFromCloud()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white border border-white/20 rounded-lg transition-colors cursor-pointer"
                  title="Store ka taza data Cloud se refresh karein"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSupportStore ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>

                {/* Download Full Store Backup (JSON) — Always available even in Read-Only */}
                <button
                  type="button"
                  onClick={() => exportDataJSON()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg font-black shadow-xs transition-colors cursor-pointer"
                  title="Is store ka mukammal JSON data backup download karein"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Data</span>
                </button>

                {/* Exit Store & Return to Super Admin */}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmEnableSupportEdits(false);
                    void exitStoreAsSuperAdmin({
                      syncPendingBeforeExit: superAdminSupportEditMode && pendingSyncCount > 0
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-950/70 hover:bg-slate-950 text-white border border-white/25 rounded-lg transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>
                    {superAdminSupportEditMode && pendingSyncCount > 0
                      ? 'Save & Exit'
                      : 'Exit Store'}
                  </span>
                </button>
              </div>
            </div>

            {supportSyncMsg && (
              <div className="mt-2 px-3 py-1.5 rounded-lg bg-black/30 border border-white/20 text-[11px] font-bold text-emerald-200">
                {supportSyncMsg}
              </div>
            )}
          </div>
        )}

        {/* Interactive Demo Mode Top Banner (Super Admin Demo Editor vs Customer 30-Min Auto-Reset Mode) */}
        {isDemoMode && isSuperAdminDemoEditor && (
          <div className="bg-gradient-to-r from-indigo-700 via-purple-700 to-indigo-800 text-white px-3 sm:px-4 py-2.5 text-xs shadow-md z-30 border-b border-indigo-400/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider shadow-xs">
                  👑 Super Admin Demo Editor
                </span>
                <span className="text-[11px] font-semibold text-indigo-100">
                  Add or edit data anywhere in this Demo Store, then click Publish. Customers auto-reset to your saved data every {demoResetIntervalMinutes}m.
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-bold flex-wrap">
                <button
                  type="button"
                  disabled={isPublishingDemo}
                  onClick={async () => {
                    if (isPublishingDemo) return;
                    setIsPublishingDemo(true);
                    setDemoPublishFeedback(null);
                    try {
                      const res = await Promise.race([
                        saveCurrentAsDemoTemplate(),
                        new Promise<{ ok: false; error: string }>(resolve =>
                          setTimeout(
                            () =>
                              resolve({
                                ok: false,
                                error: 'Cloud publish timed out. Please check internet connection and try again.'
                              }),
                            15000
                          )
                        )
                      ]);
                      if (res.ok) {
                        setDemoPublishFeedback({
                          ok: true,
                          text: `✓ Demo Data Published Live to Cloud! All customers will now see this data (auto-resets every ${demoResetIntervalMinutes}m).`
                        });
                        setTimeout(() => setDemoPublishFeedback(null), 6000);
                      } else {
                        setDemoPublishFeedback({
                          ok: false,
                          text: res.error || 'Could not publish Demo Data to Cloud.',
                          needsGoogleAuth: 'needsGoogleAuth' in res ? Boolean(res.needsGoogleAuth) : false
                        });
                      }
                    } finally {
                      setIsPublishingDemo(false);
                    }
                  }}
                  className="px-3 py-1.5 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 font-black rounded-lg transition-all shadow-sm active:scale-95 cursor-pointer"
                >
                  {isPublishingDemo ? '⏳ Publishing to Cloud...' : '☁️ Save & Publish to All Customers'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetDemoData({ forceCloudRefresh: true });
                    setDemoPublishFeedback({
                      ok: true,
                      text: '↺ Reloaded last published Cloud Demo Data.'
                    });
                    setTimeout(() => setDemoPublishFeedback(null), 3500);
                  }}
                  className="px-2.5 py-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-lg transition-colors cursor-pointer"
                >
                  ↺ Reload Saved
                </button>
                <button
                  type="button"
                  onClick={exitSuperAdminDemoEditor}
                  className="px-2.5 py-1.5 bg-slate-950/60 hover:bg-slate-950 text-white border border-white/25 rounded-lg transition-colors cursor-pointer"
                >
                  ← Back to Super Admin
                </button>
              </div>
            </div>

            {demoPublishFeedback && (
              <div
                className={`mt-2 px-3 py-2 rounded-xl text-[11px] font-bold flex flex-wrap items-center justify-between gap-2 ${
                  demoPublishFeedback.ok
                    ? 'bg-emerald-950/60 border border-emerald-400/50 text-emerald-100'
                    : 'bg-rose-950/70 border border-rose-400/50 text-rose-100'
                }`}
              >
                <span>{demoPublishFeedback.text}</span>
                {demoPublishFeedback.needsGoogleAuth && (
                  <button
                    type="button"
                    disabled={isVerifyingDemoAuth}
                    onClick={async () => {
                      setIsVerifyingDemoAuth(true);
                      try {
                        const preferred = (currentUser?.email || '').toLowerCase().trim();
                        const freshProvider = googleProvider;
                        if (preferred && superAdminService.isMasterAdminEmail(preferred)) {
                          freshProvider.setCustomParameters({ prompt: 'select_account', login_hint: preferred });
                        } else {
                          freshProvider.setCustomParameters({ prompt: 'select_account' });
                        }
                        const authRes = await signInWithPopup(auth, freshProvider);
                        const signedEmail = authRes.user?.email?.toLowerCase() || '';
                        if (superAdminService.isMasterAdminEmail(signedEmail)) {
                          const retry = await saveCurrentAsDemoTemplate();
                          if (retry.ok) {
                            setDemoPublishFeedback({
                              ok: true,
                              text: `✓ Verified (${signedEmail}) & Published Live to Cloud! All customers will now see this demo data.`
                            });
                            setTimeout(() => setDemoPublishFeedback(null), 6000);
                          } else {
                            setDemoPublishFeedback({
                              ok: false,
                              text: retry.error || 'Publish failed after auth.'
                            });
                          }
                        } else {
                          setDemoPublishFeedback({
                            ok: false,
                            text: 'Please sign in with your Master Super Admin Gmail account.',
                            needsGoogleAuth: true
                          });
                        }
                      } catch (err: any) {
                        const code = String(err?.code || '');
                        setDemoPublishFeedback({
                          ok: false,
                          text:
                            code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request'
                              ? 'Google sign-in popup was closed. Please click again and select your Master Gmail.'
                              : 'Google sign-in popup was blocked or interrupted. Please allow popups and try again.',
                          needsGoogleAuth: true
                        });
                      } finally {
                        setIsVerifyingDemoAuth(false);
                      }
                    }}
                    className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg font-black text-[10px] cursor-pointer"
                  >
                    {isVerifyingDemoAuth ? 'Verifying...' : '🔐 Verify Google Auth & Publish'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {isDemoMode && !isSuperAdminDemoEditor && (
          <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm z-30">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-white/20 font-bold text-[10px] uppercase tracking-wider">
                🧪 Live Demo Mode
              </span>
              <span className="text-[11px] font-medium hidden sm:inline">
                یہ تجرباتی دکان ہے! آپ آزادانہ ڈیٹا شامل یا ڈیلیٹ کر سکتے ہیں۔
              </span>
              <span className="text-[10px] text-amber-200 font-mono font-semibold">
                (Auto-reset: {Math.floor(demoTimeLeft / 60)}m {String(demoTimeLeft % 60).padStart(2, '0')}s)
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                }}
                title="تمام ڈیٹا کو اصل ڈیمو حالت میں واپس لائیں"
                className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 rounded-lg transition-colors shadow-xs active:scale-95 cursor-pointer"
              >
                Reset Demo Now
              </button>
              <button
                type="button"
                onClick={logout}
                title="ڈیمو سے باہر نکل کر اصلی لاگ ان پیج پر جائیں"
                className="px-2.5 py-1 bg-rose-900/70 hover:bg-rose-900 text-white border border-rose-400/40 rounded-lg transition-colors active:scale-95 cursor-pointer"
              >
                Exit Demo / Sign In
              </button>
            </div>
          </div>
        )}

        {/* Top Sticky Navbar */}
        <header
          className="bg-white px-3 sm:px-4 pb-2.5 sm:pb-3 border-b border-slate-200/80 sticky top-0 z-20 flex items-center justify-between gap-2 sm:gap-3 shadow-xs"
          style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 pr-1">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="p-1.5 sm:p-2 text-[#2c3e50] hover:bg-slate-100 rounded-xl transition-colors md:hidden shrink-0"
            >
              <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>

            <button
              type="button"
              onClick={() => setIsSidebarOpen(prev => !prev)}
              className="hidden md:flex p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <TajLogo size="sm" showSubtitle={false} />
              <div className="min-w-0 flex-1">
                {(() => {
                  const headerShopName = (currentShop?.shop_name || currentUser.shopName || 'NH POS Shop').trim();
                  const len = headerShopName.length;
                  const titleSizeClass =
                    len <= 16
                      ? 'text-base sm:text-lg'
                      : len <= 24
                      ? 'text-[14px] sm:text-base'
                      : len <= 30
                      ? 'text-[13px] sm:text-base'
                      : 'text-xs sm:text-sm';
                  return (
                    <span
                      className={`font-black ${titleSizeClass} text-[#2c3e50] block tracking-tight leading-tight whitespace-nowrap truncate`}
                      title={headerShopName}
                    >
                      {headerShopName}
                    </span>
                  );
                })()}
                <span className="text-[10px] sm:text-[11px] text-amber-600 font-medium block leading-tight whitespace-nowrap truncate mt-0.5">
                  {currentShop?.owner_name ? `Owner: ${currentShop.owner_name}` : 'Point of Sale System'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Bell 🔔 Icon on the left side of the Online/Offline circle whenever Reminders is unlocked and there is an active reminder or reply for this user / All */}
            {activeBellCount > 0 &&
              (isAuthorizedSuperAdmin ||
                superAdminService.isModuleUnlockedForUser('reminders', {
                  ...currentUser,
                  shopId: currentShop?.id || currentUser.shopId
                }).unlocked) && (
              <button
                type="button"
                onClick={() => setShowReminderBellModal(true)}
                title={`Active Reminders (${activeBellCount}) — Click to view & respond`}
                aria-label="Open Reminders Popup"
                className="relative p-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-700 transition-all shadow-xs active:scale-95 cursor-pointer"
              >
                <Bell className="w-4 h-4 sm:w-4.5 sm:h-4.5 animate-bounce text-amber-600" />
                <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center shadow-xs font-mono">
                  {activeBellCount}
                </span>
              </button>
            )}

            <div ref={statusPopupRef} className="relative flex flex-col items-center">
            {/* Online / Offline Status Dot with Outer Ring & Red Line Below ONLY if Unsynced Pending Entries */}
            <button
              type="button"
              onClick={handleStatusClick}
              title={
                !isOnline
                  ? "آف لائن (Offline)"
                  : hasPendingChanges && pendingSyncCount > 0
                  ? `آن لائن - کلاؤڈ سنک باقی ہے: ${pendingSyncCount} اینٹریز`
                  : "آن لائن: تمام ڈیٹا کلاؤڈ پر محفوظ ہے (Online)"
              }
              className="group relative flex flex-col items-center justify-center p-1 rounded-xl hover:bg-slate-100 transition-colors focus:outline-none cursor-pointer"
              aria-label={isOnline ? "Online Status" : "Offline Status"}
            >
              {/* Outer bareek (fine) circle with inner dot - STRICTLY Online (Green) / Offline (Red) */}
              <div
                className={`relative flex items-center justify-center w-5 h-5 rounded-full border border-[1.5px] transition-all duration-300 ${
                  isOnline
                    ? 'border-emerald-500 bg-emerald-50/60 shadow-xs shadow-emerald-500/20'
                    : 'border-rose-500 bg-rose-50/60 shadow-xs shadow-rose-500/20'
                }`}
              >
                {/* Subtle pulse effect */}
                <span
                  className={`absolute w-full h-full rounded-full opacity-40 animate-ping ${
                    isOnline ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                  style={{ animationDuration: '2.5s' }}
                />
                
                {/* Central solid dot */}
                <span
                  className={`relative w-2 h-2 rounded-full transition-colors duration-300 ${
                    isOnline
                      ? 'bg-emerald-500 shadow-xs shadow-emerald-500/50'
                      : 'bg-rose-500 shadow-xs shadow-rose-500/50'
                  }`}
                />
              </div>

              {/* Dedicated Pending Line: Appears ONLY if there is at least one unsynced pending entry (NO text label) */}
              {hasPendingChanges && pendingSyncCount > 0 && (
                <div className="w-full flex justify-center mt-1">
                  <span className="h-[2.5px] w-5 bg-rose-500 rounded-full shadow-xs shadow-rose-500/50 animate-pulse" />
                </div>
              )}
            </button>

            {/* Click Message Popup / Tooltip Card */}
            {showStatusToast && (
              <div
                className="absolute top-full right-0 mt-2 z-50 w-64 sm:w-72 bg-white rounded-2xl shadow-2xl border border-slate-200/90 p-3.5 animate-in fade-in slide-in-from-top-2 duration-200 text-left"
              >
                {/* Header with Close */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                    <span className="text-xs font-black text-slate-800">
                      {isOnline ? 'آن لائن (Online)' : 'آف لائن (Offline)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowStatusToast(false);
                    }}
                    className="text-slate-400 hover:text-slate-600 text-xs px-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* Cloud Sync Status Info */}
                <div className="mt-2.5 space-y-2.5 text-xs">
                  <div className={`p-2.5 rounded-xl border flex items-start gap-2 ${
                    hasPendingChanges && pendingSyncCount > 0
                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  }`}>
                    {hasPendingChanges && pendingSyncCount > 0 ? (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-[11px] leading-tight">
                        {hasPendingChanges && pendingSyncCount > 0
                          ? `کلاؤڈ پر ${pendingSyncCount} اینٹریز سنک ہونا باقی ہیں`
                          : 'تمام ڈیٹا کلاؤڈ پر محفوظ ہے (100% Synced)'}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {hasPendingChanges && pendingSyncCount > 0
                          ? 'نیچے والا بٹن دبا کر فوری کلاؤڈ پر بھیجیں۔'
                          : 'تمام یوزرز اور ڈیوائسز پر ڈیٹا ہم آہنگ ہے۔'}
                      </p>
                    </div>
                  </div>

                  {/* Last Updated Time info */}
                  <div className="bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/70 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>آخری اپڈیٹ (Last Sync):</span>
                      </span>
                      <span className="font-bold font-mono text-slate-800">
                        {lastSyncTime ? formatTime12h(lastSyncTime) : 'Just now'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 text-right font-medium">
                      {formatRelativeTime(lastSyncTime)}
                    </div>
                  </div>

                  <div className="text-[10px] text-slate-500 flex items-center justify-between px-1">
                    <span>
                      ⏱️ خودکار اپڈیٹ (Unlimited): ہر {autoSyncIntervalMinutes} منٹ
                      {(!isOnline || isWaitingForOnlineSync) && nextSyncRemainingSec === 0 ? ' (نیٹ کا انتظار)' : ''}
                    </span>
                    <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/70">
                      {Math.floor(nextSyncRemainingSec / 60)}m {String(nextSyncRemainingSec % 60).padStart(2, '0')}s
                    </span>
                  </div>

                  {/* Update Now Button with Shared Remaining Bypass Counter Inside */}
                  <button
                    type="button"
                    disabled={!isOnline || isSyncing || dailyBypassRemaining <= 0}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (!isOnline || dailyBypassRemaining <= 0) return;
                      const res = await syncNow(true);
                      if (res.bypassLimitReached) {
                        setTopSyncFeedback({
                          text: res.error || 'آج کے مینوئل بائی پاس کاؤنٹس مکمل ہو چکے ہیں!',
                          isNoPending: true
                        });
                      } else if (res.noPendingData) {
                        setTopSyncFeedback({
                          text:
                            res.message ||
                            `✓ No Pending Data — کوئی پینڈنگ ڈیٹا نہیں ہے! (${autoSyncIntervalMinutes}m ٹائمر ری اسٹارٹ)`,
                          isNoPending: true
                        });
                      } else if (res.success) {
                        setTopSyncFeedback({
                          text:
                            res.message ||
                            `✓ ${res.count || 1} پینڈنگ انٹریز کلاؤڈ پر اپڈیٹ ہو گئیں!`,
                          isNoPending: false
                        });
                      } else {
                        setTopSyncFeedback({
                          text: res.error || 'اپڈیٹ نہیں ہو سکا',
                          isNoPending: false,
                          isError: true
                        });
                      }
                      setTimeout(() => setTopSyncFeedback(null), res.success ? 4500 : 6500);
                    }}
                    className={`w-full mt-1 py-2 px-3.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-all ${
                      isOnline && dailyBypassRemaining > 0
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-md shadow-emerald-600/25 cursor-pointer active:scale-95 disabled:opacity-60'
                        : 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed shadow-none'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <RefreshCw className={`w-4 h-4 shrink-0 ${isOnline && isSyncing ? 'animate-spin' : ''}`} />
                      <span className="text-sm font-black tracking-wide whitespace-nowrap">
                        {isSyncing
                          ? 'Syncing...'
                          : dailyBypassRemaining <= 0
                          ? 'Limit Reached'
                          : 'Sync Now'}
                      </span>
                    </div>
                    <div
                      className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg shrink-0 border leading-none ${
                        dailyBypassRemaining <= 0
                          ? 'bg-rose-100 text-rose-700 border-rose-300'
                          : 'bg-black/25 text-amber-200 border-white/25'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-black leading-none">
                        {dailyBypassRemaining}/{dailyBypassLimit}
                      </span>
                      <span className="text-[9px] font-bold tracking-wide mt-0.5 leading-none">
                        Remaining
                      </span>
                    </div>
                  </button>
                  <div className="flex items-center justify-between text-[9.5px] text-slate-500 px-1 pt-0.5">
                    <span>پیکج: <strong className="text-emerald-700 uppercase">{activeShopPackageType}</strong></span>
                    <span>مشترکہ روزانہ بائی پاس باقی: <strong className="text-slate-800">{dailyBypassRemaining}</strong></span>
                  </div>

                  {topSyncFeedback && (
                    <div
                      className={`mt-1.5 py-1.5 px-2.5 rounded-xl text-[10.5px] font-bold text-center border animate-in fade-in ${
                        topSyncFeedback.isError
                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                          : topSyncFeedback.isNoPending
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      {topSyncFeedback.text}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

        {/* View Content Container */}
        <main
          className="p-3 sm:p-5 max-w-4xl mx-auto w-full flex-1"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          {renderActiveView()}
        </main>
      </div>

      {/* Global Modals & Overlays */}
      <ShopSetupModal />
      <ForcePasswordChangeModal />
      <AdminProfileModal
        isOpen={showAdminProfileModal}
        onClose={() => setShowAdminProfileModal(false)}
      />
      <WhatsNewModal />
      <PushNotificationHost />
      <ReminderHostModal
        isBellModalOpen={showReminderBellModal}
        onCloseBellModal={() => setShowReminderBellModal(false)}
        onOpenBellModal={() => setShowReminderBellModal(true)}
      />
      <PackageExpiryNoticeHost />
      <MaintenanceModal />
      <IndependenceOverlay />
      <SmartAssistantWidget />
      <PWAInstallBanner />
      <PWAInstallGuideModal
        isOpen={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
        onNativeInstall={installApp}
        canNativeInstall={Boolean((window as any).deferredInstallPrompt)}
      />
      {isAuthorizedSuperAdmin && (
        <SuperAdminAuthModal
          isOpen={showSuperAdminAuthModal}
          onClose={() => setShowSuperAdminAuthModal(false)}
          onSuccess={() => setActiveView('super_admin')}
        />
      )}
      {/* Global Data Update Loading Wheel Overlay (Add / Edit / Delete Delay Feedback) */}
      {mutationLoader.active && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-150"
          role="status"
          aria-live="polite"
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 px-6 py-5 max-w-xs w-full text-center space-y-3.5 animate-in zoom-in-95 duration-150">
            {/* Dual Concentric Spinning Loading Wheels */}
            <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
              <div
                className={`absolute inset-0 rounded-full border-4 border-t-transparent animate-spin ${
                  mutationLoader.actionType === 'delete'
                    ? 'border-rose-500'
                    : mutationLoader.actionType === 'edit'
                    ? 'border-amber-500'
                    : 'border-indigo-600'
                }`}
              />
              <div
                className={`w-10 h-10 rounded-full border-4 border-b-transparent animate-spin ${
                  mutationLoader.actionType === 'delete'
                    ? 'border-rose-300'
                    : mutationLoader.actionType === 'edit'
                    ? 'border-amber-300'
                    : 'border-emerald-500'
                }`}
                style={{ animationDirection: 'reverse', animationDuration: '0.75s' }}
              />
              <RefreshCw
                className={`w-4 h-4 animate-spin ${
                  mutationLoader.actionType === 'delete'
                    ? 'text-rose-600'
                    : mutationLoader.actionType === 'edit'
                    ? 'text-amber-600'
                    : 'text-indigo-600'
                }`}
              />
            </div>

            {/* Action Badge */}
            <div>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  mutationLoader.actionType === 'delete'
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : mutationLoader.actionType === 'edit'
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping" />
                <span>
                  {mutationLoader.actionType === 'delete'
                    ? 'Deleting Entry'
                    : mutationLoader.actionType === 'edit'
                    ? 'Updating Data'
                    : 'Saving New Entry'}
                </span>
              </span>
            </div>

            {/* Urdu & English Status Labels */}
            <div className="space-y-1">
              <p className="text-sm font-black text-slate-900 leading-snug">
                {mutationLoader.labelUrdu}
              </p>
              <p className="text-[11px] font-semibold text-slate-500">
                {mutationLoader.labelEn}
              </p>
            </div>

            {/* Active Delay Indicator */}
            <div className="pt-1 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[10px] font-mono font-bold text-slate-400">
              <Clock className="w-3 h-3 text-indigo-500" />
              <span>Data Sync Delay: {(mutationLoader.durationMs / 1000).toFixed(1)}s</span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Double-Back-to-Exit Toast */}
      {showExitToast && (
        <div className="fixed bottom-16 sm:bottom-8 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white px-4 py-2.5 rounded-full shadow-2xl border border-slate-700/80 backdrop-blur-md flex items-center gap-2.5 text-xs font-bold animate-in fade-in slide-in-from-bottom-4 duration-150">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span>ایپ بند کرنے کیلئے دوبارہ بیک دبائیں</span>
          <span className="text-slate-400 text-[10px] border-l border-slate-700 pl-2">Press back again to exit</span>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <POSProvider>
      <MainAppContent />
      <AppDialogHost />
    </POSProvider>
  );
}
