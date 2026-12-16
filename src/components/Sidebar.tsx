/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Home,
  Wallet,
  Building2,
  Smartphone,
  TrendingUp,
  Wine,
  Boxes,
  Tags,
  Truck,
  Users,
  ShoppingCart,
  Trash2,
  Power,
  ChevronLeft,
  ChevronDown,
  Sparkles,
  Flag,
  Wrench,
  Download,
  Upload,
  Cloud,
  UserCheck,
  Database,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileCode,
  ShieldCheck,
  Lock,
  Monitor,
  Bell,
  Megaphone,
  Copy,
  Check,
  X,
  BookOpen,
  Bot,
  FileBarChart2,
  Receipt,
  LayoutDashboard,
  Activity,
  Sliders,
  Cpu,
  Radio,
  KeyRound,
  ArrowLeftRight,
  Video,
  Package
} from 'lucide-react';
import { useAppVersion, refreshAppVersion } from '../utils/version';
import { usePOS, ActiveView, JsonImportReport } from '../context/POSContext';
import { formatTime12h, formatRelativeTime } from '../utils/syncTime';
import { TajLogo } from './TajLogo';
import { PWAInstallGuideModal } from './PWAInstallGuideModal';
import { SqlImportModal } from './SqlImportModal';
import { ImportProgressModal } from './ImportProgressModal';
import { showAppAlert } from './AppDialogHost';
import {
  superAdminService,
  MAINTENANCE_NOTICE_PRESETS,
  MAINTENANCE_DURATION_PRESETS
} from '../superadmin/superAdminService';
import {
  SA_DELETED_ENTRIES_UPDATED_EVENT,
  fetchSuperAdminDeletedEntries,
  getCachedDeletedEntriesCount
} from '../superadmin/permanentDeleteArchiveService';
import { TenantShopInfo, ShopPackageType } from '../superadmin/types';
import { getOsNotificationPermission, requestOsNotificationPermission } from '../utils/pushNotifications';
import {
  SMART_BOT_TOGGLE_EVENT,
  getSmartBotEnabled,
  setSmartBotEnabled
} from '../core/localSmartAssistant';
import { DashboardMode } from '../types/pos';
import {
  DASHBOARD_MODE_UPDATED_EVENT,
  resolveDashboardMode,
  saveLocalDashboardMode
} from '../core/inventoryDashboardEngine';

const PC_AUTO_OPEN_KEY = 'taj_pos_pc_auto_open';

function detectIsDesktopComputer(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = (navigator.userAgent || '').toLowerCase();
  // Chromebook (CrOS) is always treated as a desktop/laptop computer
  if (/cros/.test(ua)) return true;
  // Exclude mobile phones and mobile tablets (Android / iPhone / iPad / iPod)
  if (/android|iphone|ipad|ipod|iemobile|opera mini|mobile/.test(ua)) {
    return false;
  }
  // Exclude modern iPadOS Safari which reports Macintosh UA with multi-touch
  if (/macintosh/.test(ua) && navigator.maxTouchPoints > 1) {
    return false;
  }
  return true;
}

function detectDesktopEnvironment(): {
  os: 'windows' | 'mac' | 'chromeos' | 'linux';
  browserAppsUrl: string;
  browserLabel: string;
} {
  if (typeof navigator === 'undefined') {
    return { os: 'windows', browserAppsUrl: 'chrome://apps', browserLabel: 'Chrome' };
  }
  const ua = (navigator.userAgent || '').toLowerCase();
  const os: 'windows' | 'mac' | 'chromeos' | 'linux' = /cros/.test(ua)
    ? 'chromeos'
    : /win/.test(ua)
    ? 'windows'
    : /mac/.test(ua)
    ? 'mac'
    : 'linux';
  const isEdge = /edg\//.test(ua);
  const isBrave = Boolean((navigator as any).brave);
  return {
    os,
    browserAppsUrl: isEdge ? 'edge://apps' : 'chrome://apps',
    browserLabel: isEdge ? 'Edge' : isBrave ? 'Brave' : 'Chrome'
  };
}

function buildSafeWindowsStartupCommand(enable: boolean): string {
  const startupShortcutPath =
    '%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\NH POS Shop.url';
  if (!enable) {
    return `cmd /c del /f /q "${startupShortcutPath}"`;
  }
  let safeOrigin = 'https://nhposshop.netlify.app';
  try {
    const rawOrigin = window.location.origin;
    if (/^https?:\/\/[a-zA-Z0-9.-]+(:[0-9]+)?$/.test(rawOrigin)) {
      safeOrigin = rawOrigin;
    }
  } catch {}
  return `cmd /c "(echo [InternetShortcut]&echo URL=${safeOrigin}/?autostart=1)>"${startupShortcutPath}""`;
}

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const {
    activeView,
    setActiveView,
    currentUser,
    currentShop,
    updateShopProfile,
    setShowAdminProfileModal,
    logout,
    setShowWhatsNewModal,
    setShowIndependenceModal,
    toggleMaintenanceMode,
    isMaintenanceMode,
    maintenanceConfig,
    maintenanceCloudStatus,
    updateMaintenanceConfig,
    exportDataJSON,
    importDataJSONDetailed,
    isFirebaseConnected,
    saveCurrentAsDemoTemplate,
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
    isAppInstalled,
    installApp,
    isSuperAdminSupportMode,
    exitStoreAsSuperAdmin
  } = usePOS();

  const { version: appVersion } = useAppVersion();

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

  const handleQuickSwitchDashboard = (nextMode: DashboardMode) => {
    setDashboardMode(nextMode);
    saveLocalDashboardMode(nextMode, currentShop?.id);
    const canPersistShop =
      Boolean(currentShop) &&
      (currentUser?.role === 'admin' ||
        currentUser?.role === 'super_admin' ||
        currentUser?.isGoogleUser);
    if (canPersistShop) {
      void updateShopProfile({ dashboard_mode: nextMode }).catch(() => {});
    }
    setActiveView('dashboard');
    onClose();
  };

  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [showSqlImportModal, setShowSqlImportModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showInstallGuideModal, setShowInstallGuideModal] = useState(false);
  const [demoTemplateSavedMessage, setDemoTemplateSavedMessage] = useState(false);
  const [importNotification, setImportNotification] = useState<string | null>(null);
  const [importProgressState, setImportProgressState] = useState<{
    isOpen: boolean;
    fileName: string;
    report: JsonImportReport | null;
  }>({ isOpen: false, fileName: '', report: null });
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [relativeTimeStr, setRelativeTimeStr] = useState<string>('');
  const [moduleConfig, setModuleConfig] = useState(() => superAdminService.getModuleControlConfig());
  const [, setPermTick] = useState(0);

  // PC / Laptop / Chromebook-only Auto-Open Toggle (Default: ON)
  const [isDesktopComputer] = useState<boolean>(() => detectIsDesktopComputer());
  const [desktopEnv] = useState(() => detectDesktopEnvironment());
  const [pcAutoOpenEnabled, setPcAutoOpenEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(PC_AUTO_OPEN_KEY);
      if (saved === null) {
        localStorage.setItem(PC_AUTO_OPEN_KEY, 'true');
        return true;
      }
      return saved !== 'false';
    } catch {
      return true;
    }
  });
  const [pcAutoOpenNotice, setPcAutoOpenNotice] = useState<string | null>(null);
  const [showPcAutoSetup, setShowPcAutoSetup] = useState<boolean>(false);
  const [copiedPcKey, setCopiedPcKey] = useState<'apps' | 'win' | null>(null);
  const pcNoticeTimerRef = useRef<number | null>(null);
  const pcCopyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isDesktopComputer) return;
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === PC_AUTO_OPEN_KEY && e.newValue !== null) {
        setPcAutoOpenEnabled(e.newValue !== 'false');
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
      if (pcNoticeTimerRef.current !== null) window.clearTimeout(pcNoticeTimerRef.current);
      if (pcCopyTimerRef.current !== null) window.clearTimeout(pcCopyTimerRef.current);
    };
  }, [isDesktopComputer]);

  const copyPcSetupText = async (text: string, key: 'apps' | 'win') => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedPcKey(key);
      if (pcCopyTimerRef.current !== null) window.clearTimeout(pcCopyTimerRef.current);
      pcCopyTimerRef.current = window.setTimeout(() => setCopiedPcKey(null), 2500);
    } catch {}
  };

  const handleTogglePcAutoOpen = () => {
    const nextState = !pcAutoOpenEnabled;
    setPcAutoOpenEnabled(nextState);
    try {
      localStorage.setItem(PC_AUTO_OPEN_KEY, nextState ? 'true' : 'false');
    } catch {}
    setShowPcAutoSetup(true);
    setPcAutoOpenNotice(
      nextState
        ? '✓ PC Auto-Open ON کر دیا گیا — کمپیوٹر پر مستقل آن کرنے کیلئے نیچے 1-کلک سیٹ اپ کریں'
        : '✓ PC Auto-Open OFF کر دیا گیا — اب آٹو اسٹارٹ بلاک رہے گا (نیچے سے Windows/Browser سے بھی بند کر سکتے ہیں)'
    );
    if (pcNoticeTimerRef.current !== null) window.clearTimeout(pcNoticeTimerRef.current);
    pcNoticeTimerRef.current = window.setTimeout(() => setPcAutoOpenNotice(null), 5500);
  };

  const [showMaintConfig, setShowMaintConfig] = useState(false);
  const [maintNoticeDraft, setMaintNoticeDraft] = useState(maintenanceConfig.notice);
  const [maintShops, setMaintShops] = useState<TenantShopInfo[]>([]);
  const [maintShopSearch, setMaintShopSearch] = useState('');
  const [isLoadingMaintShops, setIsLoadingMaintShops] = useState(false);
  const [maintSaveFeedback, setMaintSaveFeedback] = useState<string | null>(null);
  const [smartBotEnabled, setSmartBotEnabledState] = useState<boolean>(() => getSmartBotEnabled());
  const [saDeletedEntriesCount, setSaDeletedEntriesCount] = useState<number>(() =>
    getCachedDeletedEntriesCount()
  );
  const [saActiveTab, setSaActiveTab] = useState<string>('overview');

  useEffect(() => {
    const handleSaTabSync = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail && typeof detail === 'string') {
        setSaActiveTab(detail);
      }
    };
    window.addEventListener('nh_superadmin_active_tab_changed', handleSaTabSync);
    window.addEventListener('nh_superadmin_open_tab', handleSaTabSync);
    return () => {
      window.removeEventListener('nh_superadmin_active_tab_changed', handleSaTabSync);
      window.removeEventListener('nh_superadmin_open_tab', handleSaTabSync);
    };
  }, []);

  useEffect(() => {
    const syncSmartBot = (ev: Event) => {
      const custom = ev as CustomEvent<{ enabled?: boolean }>;
      if (typeof custom.detail?.enabled === 'boolean') {
        setSmartBotEnabledState(custom.detail.enabled);
      } else {
        setSmartBotEnabledState(getSmartBotEnabled());
      }
    };
    window.addEventListener(SMART_BOT_TOGGLE_EVENT, syncSmartBot);
    return () => window.removeEventListener(SMART_BOT_TOGGLE_EVENT, syncSmartBot);
  }, []);

  const handleToggleSmartBot = () => {
    const next = !smartBotEnabled;
    setSmartBotEnabledState(next);
    setSmartBotEnabled(next);
  };

  useEffect(() => {
    setMaintNoticeDraft(maintenanceConfig.notice);
  }, [maintenanceConfig.notice]);

  useEffect(() => {
    if (currentUser?.role !== 'super_admin') return;
    if (!isOpen && activeView !== 'super_admin' && !showMaintConfig && !isMaintenanceMode) return;
    let active = true;
    setIsLoadingMaintShops(true);
    superAdminService
      .fetchAllShops()
      .then(list => {
        if (active && Array.isArray(list)) {
          setMaintShops(list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingMaintShops(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.role, isOpen, activeView, showMaintConfig, isMaintenanceMode]);

  useEffect(() => {
    const handleModuleUpdate = () => {
      setModuleConfig(superAdminService.getModuleControlConfig());
      setPermTick(t => t + 1);
    };
    window.addEventListener('taj_module_control_updated', handleModuleUpdate);
    return () => window.removeEventListener('taj_module_control_updated', handleModuleUpdate);
  }, []);

  // Keep Super Admin's 90-day Delete Entries sidebar count badge synced
  useEffect(() => {
    if (currentUser?.role !== 'super_admin') return;
    const syncCount = () => setSaDeletedEntriesCount(getCachedDeletedEntriesCount());
    syncCount();
    window.addEventListener(SA_DELETED_ENTRIES_UPDATED_EVENT, syncCount);
    if (isOpen || activeView === 'super_admin') {
      void fetchSuperAdminDeletedEntries()
        .then(res => setSaDeletedEntriesCount(res.entries.length))
        .catch(() => {});
    }
    return () => {
      window.removeEventListener(SA_DELETED_ENTRIES_UPDATED_EVENT, syncCount);
    };
  }, [currentUser?.role, isOpen, activeView]);

  useEffect(() => {
    setRelativeTimeStr(formatRelativeTime(lastSyncTime));
    const timer = setInterval(() => {
      setRelativeTimeStr(formatRelativeTime(lastSyncTime));
    }, 15000);
    return () => clearInterval(timer);
  }, [lastSyncTime]);

  const handleManualSync = async () => {
    if (isSyncing || isManualSyncing) return;
    setIsManualSyncing(true);
    try {
      const res = await syncNow(true);
      if (res.bypassLimitReached) {
        setSyncFeedback(res.error || 'آج کے مینوئل بائی پاس کاؤنٹس مکمل ہو چکے ہیں!');
      } else if (res.noPendingData) {
        setSyncFeedback(
          res.message ||
            `✓ No Pending Data — کوئی پینڈنگ ڈیٹا نہیں ہے! (${autoSyncIntervalMinutes}m ٹائمر ری اسٹارٹ)`
        );
      } else if (res.success) {
        setSyncFeedback(
          res.message ||
            `✓ ${res.count || 1} پینڈنگ انٹریز کلاؤڈ پر اپڈیٹ ہو چکی ہیں (باقی بائی پاس: ${dailyBypassRemaining})`
        );
      } else {
        setSyncFeedback(res.error || 'سنک نہ ہو سکا۔ کنکشن چیک کریں۔');
      }
    } catch {
      setSyncFeedback('سنک نہیں ہو سکا۔ دوبارہ کوشش کریں۔');
    } finally {
      setIsManualSyncing(false);
      setTimeout(() => setSyncFeedback(null), 4500);
    }
  };

  const [osNotifPerm, setOsNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getOsNotificationPermission()
  );

  useEffect(() => {
    if (isOpen) {
      refreshAppVersion();
      setOsNotifPerm(getOsNotificationPermission());
    }
  }, [isOpen]);

  const handleNav = (view: ActiveView) => {
    setActiveView(view);
    onClose();
  };

  const handleConfirmLogout = () => {
    setShowLogoutModal(false);
    onClose();
    logout();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;
    const pickedName = file.name || 'backup.json';
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = String(event.target?.result || '');
        const report = importDataJSONDetailed(text, pickedName);
        setImportProgressState({
          isOpen: true,
          fileName: pickedName,
          report
        });
        onClose();
      } finally {
        inputEl.value = '';
      }
    };
    reader.onerror = () => {
      inputEl.value = '';
      setImportProgressState({
        isOpen: true,
        fileName: pickedName,
        report: {
          success: false,
          error: 'Failed to read the selected file. Please try again.',
          fileName: pickedName,
          totalInFile: 0,
          totalExistingSkipped: 0,
          totalNewlyAdded: 0,
          newAccountsCount: 0,
          existingAccountsCount: 0,
          newEntriesCount: 0,
          existingEntriesCount: 0,
          categories: []
        }
      });
      onClose();
    };
    reader.readAsText(file);
  };

  const allNavItems: Array<{ id: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'daily_cash', label: 'Daily Cash Book', icon: Wallet },
    { id: 'back_cash', label: 'Back Cash Manager', icon: Building2 },
    { id: 'expenses', label: 'Expenses (اخراجات)', icon: Receipt },
    { id: 'easyload', label: 'Easy Load Ledger', icon: Smartphone },
    { id: 'bottle_stock', label: 'POS Stock & Billing', icon: Boxes },
    { id: 'items_price', label: 'Items Price List', icon: Tags },
    { id: 'wholesaler', label: 'Wholesaler Ledger', icon: Truck },
    { id: 'customer', label: 'Customer Ledger', icon: Users },
    { id: 'pos', label: 'New Sale (POS Counter)', icon: ShoppingCart },
    { id: 'monthly_summary', label: 'Monthly Cash & Trends', icon: TrendingUp },
    { id: 'reports', label: 'Reports (رپورٹس)', icon: FileBarChart2 },
    { id: 'google_drive_vault', label: 'Google Drive Receipt Vault', icon: Cloud },
    { id: 'reminders', label: 'Reminders (ریمائنڈر)', icon: Bell },
    { id: 'staff_management', label: 'Staff & Users', icon: UserCheck },
    { id: 'permissions', label: 'Permissions (Lock/Unlock)', icon: Lock },
    { id: 'deleted_history', label: 'Deleted Logs (Trash)', icon: Trash2 },
    { id: 'user_guide', label: 'User Guide (ٹریننگ)', icon: BookOpen },
    { id: 'video_guide', label: 'Video Guide', icon: Video },
    { id: 'packages_info', label: 'Packages Information', icon: Package }
  ];

  const isVerifiedSuperAdmin = Boolean(
    currentUser?.role === 'super_admin' &&
    superAdminService.isMasterAdminEmail(currentUser?.email)
  );
  const isStoreAdmin = Boolean(currentUser?.isGoogleUser || currentUser?.role === 'admin' || isVerifiedSuperAdmin);
  const userRole = isVerifiedSuperAdmin
    ? 'super_admin'
    : currentUser?.role === 'super_admin'
    ? 'admin'
    : currentUser?.role || (isStoreAdmin ? 'admin' : 'cashier');

  // Keep all POS options visible for all users; locked options show a Lock badge instead of disappearing!
  const navItems = allNavItems.filter(item => {
    if (item.id === 'staff_management' || item.id === 'permissions') {
      return isStoreAdmin;
    }
    return true;
  });

  const isSuperAdminMode = isVerifiedSuperAdmin && activeView === 'super_admin';

  const openSuperAdminSection = (tabId: string) => {
    setSaActiveTab(tabId);
    try {
      sessionStorage.setItem('nh_superadmin_initial_tab', tabId);
    } catch {}
    window.dispatchEvent(new CustomEvent('nh_superadmin_open_tab', { detail: tabId }));
    if (activeView !== 'super_admin') {
      setActiveView('super_admin');
    }
    onClose();
  };

  const superAdminNavGroups: Array<{
    groupLabel: string;
    items: Array<{
      id: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: string | number;
    }>;
  }> = [
    {
      groupLabel: 'Executive',
      items: [
        { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
        {
          id: 'shops',
          label: 'All Stores & Users',
          icon: Building2,
          badge: maintShops.length > 0 ? maintShops.length : undefined
        },
        { id: 'user_activity', label: 'User Activity', icon: Clock }
      ]
    },
    {
      groupLabel: 'Controls & Growth',
      items: [
        { id: 'modules', label: 'Packages & Permissions', icon: Sliders },
        { id: 'billing_health', label: 'Payments & Health', icon: Receipt },
        { id: 'quota', label: 'Quota & Usage (99%)', icon: Activity },
        { id: 'push', label: 'Geo Push & Popup Ads', icon: Megaphone },
        { id: 'video_guide', label: 'Video Guide', icon: Video },
        { id: 'packages_info', label: 'Packages Information', icon: Package },
        { id: 'ai_bot_learning', label: 'AI Bot Learning', icon: Bot }
      ]
    },
    {
      groupLabel: 'Safety & Security',
      items: [
        {
          id: 'deleted_entries',
          label: 'Deleted Entries (90d)',
          icon: Trash2,
          badge: saDeletedEntriesCount
        },
        { id: 'analytics', label: 'Global Audit Logs', icon: Radio },
        { id: 'diagnostics', label: 'System & Diagnostics', icon: Cpu },
        { id: 'security', label: 'Master Security & Maint.', icon: KeyRound }
      ]
    }
  ];

  return (
    <>
      {/* Dark Backdrop for mobile */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-black/60 z-40 backdrop-blur-xs transition-opacity duration-300 md:hidden"
        />
      )}

      {/* Main Sidebar (Dedicated Super Admin Mode vs Regular Shop Admin Mode) */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 ${
          isSuperAdminMode ? 'bg-[#0b1220]' : 'bg-[#1b263b]'
        } text-slate-100 flex flex-col shadow-2xl transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {isSuperAdminMode ? (
          <>
            {/* Executive Super Admin Brand Header */}
            <div className="p-4 bg-[#070d18] border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-indigo-400" />
                </div>
                <div className="min-w-0">
                  <h1 className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5 truncate">
                    <span className="truncate">Super Admin</span>
                    <span className="text-[10px] px-1.5 py-0.5 bg-indigo-600/30 text-indigo-200 border border-indigo-500/40 rounded font-mono font-semibold shrink-0">
                      {appVersion}
                    </span>
                  </h1>
                  <p className="text-[11px] text-slate-400 truncate">
                    NH POS Command Center
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="md:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            {/* Master Account Summary */}
            <div className="px-4 py-3 bg-[#0e1729] border-b border-slate-800/90 flex items-center gap-2.5 text-xs">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center font-bold text-amber-300 uppercase shrink-0">
                {(currentUser?.name || currentUser?.username || 'S').charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-white truncate">
                  {currentUser?.name || 'Master Super Admin'}
                </div>
                <div className="text-[10px] text-slate-400 font-mono truncate">
                  {currentUser?.email || `@${currentUser?.username}`}
                </div>
              </div>
            </div>

            {/* Firebase Cloud Connection Bar (Super Admin Only) */}
            <div className="px-4 py-2 bg-[#0a1324] border-b border-slate-800/80 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                <Cloud
                  className={`w-3.5 h-3.5 ${
                    isFirebaseConnected || (typeof navigator !== 'undefined' && navigator.onLine)
                      ? 'text-emerald-400'
                      : 'text-slate-400'
                  }`}
                />
                <span>Firebase Cloud:</span>
              </div>
              <div className="flex items-center gap-1 font-bold">
                <span
                  className={
                    isFirebaseConnected || (typeof navigator !== 'undefined' && navigator.onLine)
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }
                >
                  {isFirebaseConnected || (typeof navigator !== 'undefined' && navigator.onLine)
                    ? 'Connected (آن لائن)'
                    : 'Offline (آف لائن)'}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isFirebaseConnected || (typeof navigator !== 'undefined' && navigator.onLine)
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-rose-400'
                  }`}
                />
              </div>
            </div>

            {/* Dedicated Super Admin Module Navigation */}
            <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4 scrollbar-thin scrollbar-thumb-slate-700">
              {superAdminNavGroups.map(group => (
                <div key={group.groupLabel} className="space-y-1">
                  <div className="px-3 text-[10px] font-semibold text-slate-500 tracking-wider uppercase">
                    {group.groupLabel}
                  </div>
                  {group.items.map(item => {
                    const Icon = item.icon;
                    const isActive = saActiveTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openSuperAdminSection(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate flex-1 text-left">{item.label}</span>
                        {item.badge !== undefined && (
                          <span
                            className={`text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}

              {/* Platform Quick Controls & Utilities (Moved exclusively into Super Admin) */}
              <div className="pt-2 border-t border-slate-800/90 space-y-2">
                <div className="px-3 text-[10px] font-semibold text-slate-500 tracking-wider uppercase">
                  Super Admin Utilities
                </div>

                {/* System Maintenance with ON/OFF Toggle Switch & Targeted Broadcast Control */}
                <div className="px-3 py-2.5 bg-slate-900/80 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Wrench className="w-4 h-4 text-orange-400 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-200 block leading-tight">
                          System Maintenance
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          {isMaintenanceMode
                            ? maintenanceConfig.targetMode === 'package'
                              ? `Active: ${maintenanceConfig.targetPackages.map(p => p.toUpperCase()).join(', ') || '0 pkgs'}`
                              : maintenanceConfig.targetMode === 'shops'
                              ? `Active: ${maintenanceConfig.targetShopIds.length} shop(s)`
                              : 'Active: All User Shops'
                            : 'OFF — Users Normal'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowMaintConfig(prev => !prev)}
                        className={`text-[9px] font-bold px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                          showMaintConfig || isMaintenanceMode
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        {showMaintConfig ? 'Hide' : 'Target'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!isMaintenanceMode) {
                            setShowMaintConfig(true);
                          }
                          toggleMaintenanceMode();
                        }}
                        title={isMaintenanceMode ? 'Turn Maintenance Mode OFF' : 'Turn Maintenance Mode ON'}
                        className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          isMaintenanceMode ? 'bg-orange-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                            isMaintenanceMode ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[9px] px-2 py-1 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                    <span>✓ Super Admin Always Exempt</span>
                    <span>
                      {maintenanceCloudStatus === 'saving'
                        ? 'Syncing...'
                        : maintenanceCloudStatus === 'error'
                        ? 'Local Only'
                        : 'Users Only'}
                    </span>
                  </div>

                  {(isMaintenanceMode || showMaintConfig) && (
                    <div className="pt-2 border-t border-slate-800 space-y-2.5">
                      <div>
                        <span className="text-[10px] font-bold text-slate-300 block mb-1">
                          Target Scope (Kis par lagana hai?):
                        </span>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'all', label: 'All Shops' },
                              { id: 'package', label: 'Package' },
                              { id: 'shops', label: 'Pick Shops' }
                            ] as const
                          ).map(opt => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => void updateMaintenanceConfig({ targetMode: opt.id })}
                              className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                                maintenanceConfig.targetMode === opt.id
                                  ? 'bg-orange-600 text-white border-orange-500'
                                  : 'bg-[#070d18] text-slate-300 border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {maintenanceConfig.targetMode === 'package' && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] text-amber-300 font-semibold block">
                            Select Packages:
                          </span>
                          <div className="grid grid-cols-3 gap-1">
                            {(['free', 'basic', 'pro'] as ShopPackageType[]).map(pkg => {
                              const selected = maintenanceConfig.targetPackages.includes(pkg);
                              const count = maintShops.filter(
                                s =>
                                  (superAdminService.getShopPackageSubscriptionStatus(s.id)
                                    .effectivePackageType ||
                                    s.package_type ||
                                    'free') === pkg
                              ).length;
                              return (
                                <button
                                  key={pkg}
                                  type="button"
                                  onClick={() => {
                                    const nextPkgs = selected
                                      ? maintenanceConfig.targetPackages.filter(p => p !== pkg)
                                      : [...maintenanceConfig.targetPackages, pkg];
                                    void updateMaintenanceConfig({ targetPackages: nextPkgs });
                                  }}
                                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border text-center cursor-pointer ${
                                    selected
                                      ? 'bg-amber-500/25 text-amber-200 border-amber-400'
                                      : 'bg-[#070d18] text-slate-400 border-slate-700'
                                  }`}
                                >
                                  <span className="uppercase block">{pkg}</span>
                                  <span className="text-[8px] opacity-80">{count} shops</span>
                                </button>
                              );
                            })}
                          </div>
                          <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer pt-0.5">
                            <input
                              type="checkbox"
                              checked={Boolean(maintenanceConfig.includeTrialOnly)}
                              onChange={e =>
                                void updateMaintenanceConfig({ includeTrialOnly: e.target.checked })
                              }
                              className="rounded border-slate-600 bg-slate-900 text-orange-500"
                            />
                            <span>Only Trial Accounts inside selected package</span>
                          </label>
                        </div>
                      )}

                      {maintenanceConfig.targetMode === 'shops' && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-amber-300 font-semibold">
                              Selected: {maintenanceConfig.targetShopIds.length} shop(s)
                            </span>
                            {maintenanceConfig.targetShopIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => void updateMaintenanceConfig({ targetShopIds: [] })}
                                className="text-[9px] text-rose-300 hover:text-rose-200 underline cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={maintShopSearch}
                            onChange={e => setMaintShopSearch(e.target.value)}
                            placeholder="Search shop name or owner..."
                            className="w-full text-[10px] px-2 py-1 bg-[#070d18] border border-slate-700 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
                          />
                          <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                            {isLoadingMaintShops && maintShops.length === 0 ? (
                              <p className="text-[10px] text-slate-400 py-1">Loading shops...</p>
                            ) : (
                              maintShops
                                .filter(s => {
                                  const q = maintShopSearch.trim().toLowerCase();
                                  if (!q) return true;
                                  return (
                                    s.shop_name.toLowerCase().includes(q) ||
                                    s.owner_name.toLowerCase().includes(q) ||
                                    (s.city || '').toLowerCase().includes(q)
                                  );
                                })
                                .map(s => {
                                  const checked = maintenanceConfig.targetShopIds.includes(s.id);
                                  const effPkg =
                                    superAdminService.getShopPackageSubscriptionStatus(s.id)
                                      .effectivePackageType ||
                                    s.package_type ||
                                    'free';
                                  return (
                                    <button
                                      key={s.id}
                                      type="button"
                                      onClick={() => {
                                        const nextIds = checked
                                          ? maintenanceConfig.targetShopIds.filter(id => id !== s.id)
                                          : [...maintenanceConfig.targetShopIds, s.id];
                                        void updateMaintenanceConfig({ targetShopIds: nextIds });
                                      }}
                                      className={`w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border text-left text-[10px] cursor-pointer ${
                                        checked
                                          ? 'bg-orange-600/25 border-orange-500/60 text-white'
                                          : 'bg-[#070d18] border-slate-700/80 text-slate-300 hover:border-slate-500'
                                      }`}
                                    >
                                      <span className="truncate flex-1 font-medium">
                                        {checked ? '☑ ' : '☐ '}
                                        {s.shop_name}
                                      </span>
                                      <span className="text-[8px] uppercase px-1 py-0.5 rounded bg-slate-800 text-amber-300 shrink-0">
                                        {effPkg}
                                      </span>
                                    </button>
                                  );
                                })
                            )}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <span className="text-[9px] text-slate-400 block mb-0.5">Users Scope:</span>
                          <select
                            value={maintenanceConfig.targetRoles}
                            onChange={e =>
                              void updateMaintenanceConfig({
                                targetRoles: e.target.value as 'all' | 'staff_only' | 'admin_only'
                              })
                            }
                            className="w-full text-[10px] px-1.5 py-1 bg-[#070d18] border border-slate-700 rounded-lg text-slate-200 focus:outline-none"
                          >
                            <option value="all">Admin + Staff</option>
                            <option value="staff_only">Staff Only</option>
                            <option value="admin_only">Admins Only</option>
                          </select>
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 block mb-0.5">Duration:</span>
                          <select
                            value={maintenanceConfig.durationMinutes}
                            onChange={e =>
                              void updateMaintenanceConfig({
                                durationMinutes: Number(e.target.value)
                              })
                            }
                            className="w-full text-[10px] px-1.5 py-1 bg-[#070d18] border border-slate-700 rounded-lg text-slate-200 focus:outline-none"
                          >
                            {MAINTENANCE_DURATION_PRESETS.map(d => (
                              <option key={d.minutes} value={d.minutes}>
                                {d.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] text-amber-300 font-medium">
                            Notice Message:
                          </label>
                          <select
                            value=""
                            onChange={e => {
                              const preset = MAINTENANCE_NOTICE_PRESETS.find(
                                p => p.id === e.target.value
                              );
                              if (preset) {
                                setMaintNoticeDraft(preset.notice);
                                void updateMaintenanceConfig({ notice: preset.notice });
                              }
                            }}
                            className="text-[9px] px-1.5 py-0.5 bg-[#070d18] border border-slate-700 rounded text-amber-300 focus:outline-none"
                          >
                            <option value="">+ Quick Template</option>
                            {MAINTENANCE_NOTICE_PRESETS.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          value={maintNoticeDraft}
                          onChange={e => setMaintNoticeDraft(e.target.value)}
                          placeholder="Enter maintenance message for targeted users..."
                          className="w-full text-[11px] p-2 bg-[#070d18] border border-amber-500/40 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400 resize-none"
                        />
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await updateMaintenanceConfig({
                                notice: maintNoticeDraft
                              });
                              setMaintSaveFeedback(
                                ok
                                  ? '✓ Notice & Targets Cloud par update ho gaye!'
                                  : 'Saved locally — Verify Master Google in Portal for Cloud sync'
                              );
                              setTimeout(() => setMaintSaveFeedback(null), 3500);
                            }}
                            className="flex-1 py-1 px-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-[10px] cursor-pointer"
                          >
                            Save &amp; Broadcast
                          </button>
                          <button
                            type="button"
                            onClick={() => openSuperAdminSection('security')}
                            className="py-1 px-2 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white font-bold text-[10px] cursor-pointer"
                          >
                            Full Studio →
                          </button>
                        </div>
                        {maintSaveFeedback && (
                          <p className="text-[9px] text-emerald-300 mt-1">{maintSaveFeedback}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Demo Store Baseline Manager (Super Admin Only) */}
                <div className="px-3 py-2.5 bg-slate-900/80 rounded-xl border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-200 block leading-tight">
                        Demo Store Baseline
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate">
                        Save current records as demo template
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      saveCurrentAsDemoTemplate();
                      setDemoTemplateSavedMessage(true);
                      setTimeout(() => setDemoTemplateSavedMessage(false), 3000);
                    }}
                    className="w-full mt-1 py-1.5 px-2 bg-amber-600/25 hover:bg-amber-600/45 text-amber-300 border border-amber-500/30 rounded-lg text-[10px] font-bold transition-all text-center cursor-pointer active:scale-95"
                  >
                    {demoTemplateSavedMessage
                      ? '✓ Demo Baseline Saved!'
                      : 'Save Current Data as Demo Template'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowWhatsNewModal(true);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-amber-300 hover:bg-amber-950/30 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">What&apos;s New ({appVersion})</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 shrink-0">
                    View
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowIndependenceModal(true);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-emerald-400 hover:bg-emerald-950/30 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Flag className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">Independence Banner</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                    View
                  </span>
                </button>
              </div>
            </nav>

            {/* Super Admin Footer: Switch to Normal Admin + Logout */}
            <div className="p-3 bg-[#070d18] border-t border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setActiveView('dashboard');
                }}
                className="w-full flex items-center justify-between gap-2 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-sm transition-colors cursor-pointer"
                title="Switch back to Normal Shop Admin Account"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  <span className="truncate">Switch to Normal Admin</span>
                </span>
                <span className="text-[10px] font-mono bg-black/20 px-1.5 py-0.5 rounded shrink-0">
                  POS
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowLogoutModal(true)}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                <Power className="w-4 h-4" />
                <span>Logout System</span>
              </button>
            </div>
          </>
        ) : (
          <>
        {/* Header Branding */}
        <div className="p-4 bg-[#0d1b2a] border-b border-slate-700/60 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <TajLogo size="sm" showSubtitle={false} />
            <div className="min-w-0">
              <h1 className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5 truncate">
                <span className="truncate">{currentShop?.shop_name || currentUser?.shopName || 'NH POS Shop'}</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-emerald-600 text-white rounded font-mono font-bold shrink-0">
                  {appVersion}
                </span>
              </h1>
              <p className="text-[10px] text-amber-300 font-medium truncate">
                {currentShop?.owner_name ? `Owner: ${currentShop.owner_name}` : 'Point of Sale Pro'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="md:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* User Card - Clickable Admin Area */}
        <div
          onClick={() => {
            setShowAdminProfileModal(true);
            onClose();
          }}
          className="px-4 py-3 bg-[#162235] hover:bg-[#1f2e46] border-b border-slate-700/40 flex items-center justify-between text-xs cursor-pointer transition-colors group"
          title="ایڈمن پروفائل، دکان کا نام اور مالک کا نام تبدیل کرنے کے لیے کلک کریں (Click to Edit Details)"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-blue-600/30 border border-blue-400/40 flex items-center justify-center font-bold text-blue-200 uppercase shrink-0">
              {currentUser?.username.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-200 truncate group-hover:text-blue-300 transition-colors flex items-center gap-1">
                <span className="truncate">{currentUser?.name || currentUser?.username}</span>
                <span className="text-[9px] text-slate-400 group-hover:text-white shrink-0">✏️</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {currentUser?.email ? currentUser.email : `@${currentUser?.username}`}
              </div>
            </div>
          </div>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 group-hover:scale-105 transition-transform ${
              userRole === 'super_admin'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : userRole === 'admin'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : userRole === 'manager'
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                : userRole === 'cashier'
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                : 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
            }`}
          >
            {userRole === 'super_admin' ? 'Super Admin' : userRole}
          </span>
        </div>

        {/* Clear & Prominent Switch Dashboard Control right below Admin Profile */}
        <div className="px-3 py-2.5 bg-[#111c2e] border-b border-slate-700/50 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-300">
            <span className="flex items-center gap-1.5">
              <ArrowLeftRight className="w-3 h-3 text-emerald-400 shrink-0" />
              <span>Switch Dashboard</span>
            </span>
            <span className="text-emerald-300 font-semibold">
              {dashboardMode === 'inventory' ? 'Inventory POS' : 'JazzCash / Load'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900/90 rounded-xl border border-slate-700/70">
            <button
              type="button"
              onClick={() => handleQuickSwitchDashboard('jazz_karyana')}
              className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                dashboardMode === 'jazz_karyana'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Switch to JazzCash / Karyana Dashboard (Default)"
            >
              <Radio className="w-3 h-3 shrink-0" />
              <span className="truncate">JazzCash</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickSwitchDashboard('inventory')}
              className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                dashboardMode === 'inventory'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Switch to Inventory Management Dashboard"
            >
              <Boxes className="w-3 h-3 shrink-0" />
              <span className="truncate">Inventory</span>
            </button>
          </div>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-1 scrollbar-thin scrollbar-thumb-slate-700">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const effectiveShopId = currentShop?.id || currentUser?.shopId;
            const userWithShop = currentUser ? { ...currentUser, shopId: effectiveShopId } : null;
            const userLockCheck = superAdminService.isModuleUnlockedForUser(item.id, userWithShop);
            const isOptionLocked = !userLockCheck.unlocked;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#2980b9] text-white shadow-md shadow-[#2980b9]/30'
                    : isOptionLocked && userRole !== 'super_admin'
                    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : isOptionLocked ? 'text-rose-400' : item.id === 'google_drive_vault' ? 'text-emerald-400' : item.id === 'video_guide' ? 'text-rose-400' : item.id === 'packages_info' ? 'text-amber-400' : 'text-slate-400'}`} />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {!isOptionLocked && item.id === 'google_drive_vault' && (
                  <span className="text-[9px] px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 rounded-full border border-emerald-500/40 font-bold shrink-0">
                    15GB
                  </span>
                )}
                {isOptionLocked && (
                  <span className="text-[9px] px-1.5 py-0.5 bg-rose-500/20 text-rose-300 rounded-full border border-rose-500/40 font-bold shrink-0 flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" />
                    <span>Locked</span>
                  </span>
                )}
                {!isOptionLocked && item.id === 'staff_management' && typeof navigator !== 'undefined' && !navigator.onLine && (
                  <span className="text-[9px] px-1.5 py-0.5 bg-amber-500/20 text-amber-300 rounded-full border border-amber-500/30 font-bold shrink-0">
                    Online Only
                  </span>
                )}
              </button>
            );
          })}

          {/* Cloud Sync & Shift Handoff Card */}
          <div className="pt-2 pb-1">
            <div className={`p-3 rounded-2xl border transition-all ${
              (!navigator.onLine || (hasPendingChanges && pendingSyncCount > 0))
                ? 'bg-rose-950/30 border-rose-500/40'
                : 'bg-slate-800/60 border-slate-700/70'
            }`}>
              {/* Header: Title and Status Badge */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <Cloud className={`w-3.5 h-3.5 ${
                    (!navigator.onLine || (hasPendingChanges && pendingSyncCount > 0)) ? 'text-rose-400' : 'text-emerald-400'
                  }`} />
                  <span className="text-xs font-bold text-slate-200">کلاؤڈ سنک اور شفٹ</span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                  (!navigator.onLine || (hasPendingChanges && pendingSyncCount > 0))
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    (!navigator.onLine || (hasPendingChanges && pendingSyncCount > 0)) ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                  }`} />
                  {(!navigator.onLine)
                    ? 'آف لائن (Offline)'
                    : (hasPendingChanges && pendingSyncCount > 0)
                    ? `${pendingSyncCount} باقی (Pending)`
                    : 'کلاؤڈ محفوظ (Synced)'}
                </span>
              </div>

              {/* Status explanation line */}
              <div className="text-[10px] mb-2 leading-relaxed text-slate-300">
                {(!navigator.onLine || (hasPendingChanges && pendingSyncCount > 0)) ? (
                  <div className="flex items-start gap-1.5 text-rose-300 bg-rose-900/30 p-1.5 rounded-lg border border-rose-500/30">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                    <span>
                      کچھ ریکارڈز کلاؤڈ پر منتقل ہونا باقی ہیں۔ یہ ڈیوائس پر محفوظ ہیں۔
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-emerald-300 bg-emerald-900/20 p-1.5 rounded-lg border border-emerald-500/30">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                    <span>تمام ریکارڈز کلاؤڈ پر 100% اپڈیٹ ہیں۔</span>
                  </div>
                )}
              </div>

              {/* Last Updated Time Display */}
              <div className="space-y-1 py-1.5 px-2 bg-[#0d1b2a]/70 rounded-xl border border-slate-700/50 mb-2">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-cyan-400" />
                    <span>آخری اپڈیٹ (Last Updated):</span>
                  </span>
                  <span className="font-mono font-bold text-slate-200">
                    {formatTime12h(lastSyncTime)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">کتنی دیر پہلے:</span>
                  <span className="text-cyan-300 font-semibold">
                    {relativeTimeStr || 'ابھی ابھی'}
                  </span>
                </div>
              </div>

              {/* Auto Sync timer indication (Configured by Super Admin Package, Unlimited Auto Cycles) */}
              <div className="text-[9.5px] text-slate-400 flex items-center justify-between mb-2 px-1">
                <span className="flex items-center gap-1 text-slate-300">
                  <span>⏱️ آٹو سنک (Unlimited):</span>
                  <span className="text-amber-400 font-bold">ہر {autoSyncIntervalMinutes} منٹ</span>
                  {(!navigator.onLine || isWaitingForOnlineSync) && nextSyncRemainingSec === 0 && (
                    <span className="text-rose-400 font-bold">(نیٹ کا انتظار)</span>
                  )}
                </span>
                <span className="font-mono font-bold text-cyan-300 bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-500/30">
                  {Math.floor(nextSyncRemainingSec / 60)}m {String(nextSyncRemainingSec % 60).padStart(2, '0')}s
                </span>
              </div>

              {/* Update Now / Sync Now Button with Shared Shop-Wide Remaining Bypass Countdown Inside */}
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing || isManualSyncing || dailyBypassRemaining <= 0}
                className={`w-full flex items-center justify-between gap-2 py-2 px-3.5 rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 ${
                  dailyBypassRemaining <= 0
                    ? 'bg-slate-700/80 text-slate-400 border border-slate-600 cursor-not-allowed'
                    : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-60 text-white shadow-cyan-900/30 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <RefreshCw className={`w-4 h-4 shrink-0 ${(isSyncing || isManualSyncing) ? 'animate-spin' : ''}`} />
                  <span className="text-sm font-black tracking-wide whitespace-nowrap">
                    {(isSyncing || isManualSyncing)
                      ? 'Syncing...'
                      : dailyBypassRemaining <= 0
                      ? 'Limit Reached'
                      : 'Sync Now'}
                  </span>
                </div>
                <div
                  className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg shrink-0 border leading-none ${
                    dailyBypassRemaining <= 0
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : 'bg-slate-950/45 text-amber-300 border-white/20'
                  }`}
                  title={`Today's Shared Manual Bypass Remaining for this shop (${dailyBypassRemaining} left out of ${dailyBypassLimit})`}
                >
                  <span className="font-mono text-[11px] font-black leading-none">
                    {dailyBypassRemaining}/{dailyBypassLimit}
                  </span>
                  <span className="text-[9px] font-bold tracking-wide mt-0.5 leading-none">
                    Remaining
                  </span>
                </div>
              </button>
              <div className="flex items-center justify-between text-[9px] text-slate-400 mt-1 px-0.5 leading-tight">
                <span>پیکج: <strong className="text-amber-300 uppercase">{activeShopPackageType}</strong></span>
                <span>تمام یوزرز کیلئے مشترکہ روزانہ بائی پاس: <strong className="text-cyan-300">{dailyBypassRemaining} باقی</strong></span>
              </div>

              {/* Toast Feedback for Sync */}
              {syncFeedback && (
                <div className="mt-2 py-1.5 px-2 bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 rounded-lg text-[10px] text-center font-bold animate-in fade-in">
                  {syncFeedback}
                </div>
              )}
            </div>
          </div>

          {/* Data Backup & Restore Collapsible Sub-menu (Visible ONLY to Admin / Store Owner, NEVER to Staff) */}
          {isStoreAdmin && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setIsBackupOpen(prev => !prev)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isBackupOpen
                    ? 'bg-slate-800/90 text-white border border-slate-700/80 shadow-inner'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Database className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="truncate">Data Backup & Restore</span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                    isBackupOpen ? 'rotate-180 text-cyan-400' : ''
                  }`}
                />
              </button>

              {/* Sub-menu sliding downwards */}
              {isBackupOpen && (
                <div className="mt-1 ml-3 pl-3 border-l-2 border-cyan-500/40 space-y-1 py-1">
                  {/* Download Backup Sub-menu Item */}
                  {(() => {
                    const canExport = userRole === 'super_admin' || moduleConfig.featurePermissions.allowDataExport !== false;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (!canExport) {
                            showAppAlert('🔒 JSON Data Backup / Export سپر ایڈمن کی جانب سے لاک (Locked) ہے۔');
                            return;
                          }
                          exportDataJSON();
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left group cursor-pointer ${
                          canExport
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                            : 'text-slate-500 hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Download className={`w-3.5 h-3.5 shrink-0 ${canExport ? 'text-emerald-400 group-hover:scale-110 transition-transform' : 'text-rose-400'}`} />
                          <div className="min-w-0">
                            <span className={`block font-semibold truncate ${canExport ? 'text-slate-200' : 'text-slate-400'}`}>Data Backup</span>
                            <span className="block text-[10px] text-slate-400 truncate">Download JSON backup</span>
                          </div>
                        </div>
                        {!canExport && (
                          <span className="text-[9px] px-1.5 py-0.5 bg-rose-500/20 text-rose-300 rounded-full border border-rose-500/40 font-bold shrink-0 flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Locked</span>
                          </span>
                        )}
                      </button>
                    );
                  })()}

                  {/* Restore Backup Sub-menu Item (No restrictive accept attr so Android Chrome never greys out .json files) */}
                  <label className="relative w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer text-left group">
                    <Upload className="w-3.5 h-3.5 text-blue-400 shrink-0 group-hover:scale-110 transition-transform" />
                    <div>
                      <span className="block font-semibold text-slate-200">Data Restore</span>
                      <span className="block text-[10px] text-slate-400">Import backup JSON</span>
                    </div>
                    <input type="file" onChange={handleImportFile} className="sr-only" />
                  </label>

                  {/* Smart SQL / JSON Import Sub-menu Item */}
                  {(() => {
                    const canSqlImport = userRole === 'super_admin' || moduleConfig.featurePermissions.allowSqlImport !== false;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (!canSqlImport) {
                            showAppAlert('🔒 Smart SQL Dump Import سپر ایڈمن کی جانب سے لاک (Locked) ہے۔');
                            return;
                          }
                          setShowSqlImportModal(true);
                          onClose();
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left group cursor-pointer ${
                          canSqlImport
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                            : 'text-slate-500 hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <FileCode className={`w-3.5 h-3.5 shrink-0 ${canSqlImport ? 'text-cyan-400 group-hover:scale-110 transition-transform' : 'text-rose-400'}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-semibold truncate ${canSqlImport ? 'text-slate-200' : 'text-slate-400'}`}>Smart Data Importer</span>
                              <span className="text-[9px] px-1.5 py-0.2 bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 rounded font-bold uppercase shrink-0">
                                AUTO
                              </span>
                            </div>
                            <span className="block text-[10px] text-slate-400 truncate">.json, .sql, .csv, .xlsx &amp; .xls</span>
                          </div>
                        </div>
                        {!canSqlImport && (
                          <span className="text-[9px] px-1.5 py-0.5 bg-rose-500/20 text-rose-300 rounded-full border border-rose-500/40 font-bold shrink-0 flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Locked</span>
                          </span>
                        )}
                      </button>
                    );
                  })()}

                  {/* 15GB Google Drive Receipt & Bill Screenshot Vault (Super Admin Permission Controlled) */}
                  {(() => {
                    const effectiveShopId = currentShop?.id || currentUser?.shopId;
                    const syncPolicy = superAdminService.getShopEffectiveSyncPolicy(effectiveShopId);
                    const canDriveVault = userRole === 'super_admin' || syncPolicy.allowGoogleDriveVault;
                    const isDriveActive = activeView === 'google_drive_vault';
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (!canDriveVault) {
                            showAppAlert('🔒 15GB Google Drive Receipt Vault آپ کے موجودہ پیکج پر سپر ایڈمن کی جانب سے لاک (Locked) ہے۔ ان لاک کروانے کیلئے سپر ایڈمن یا پیکج اپگریڈ سے رابطہ کریں۔');
                            return;
                          }
                          setActiveView('google_drive_vault');
                          onClose();
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left group cursor-pointer ${
                          isDriveActive
                            ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                            : canDriveVault
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                            : 'text-slate-500 hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <Cloud className={`w-3.5 h-3.5 shrink-0 ${canDriveVault ? 'text-emerald-400 group-hover:scale-110 transition-transform' : 'text-rose-400'}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-semibold truncate ${canDriveVault ? 'text-slate-200' : 'text-slate-400'}`}>Google Drive Receipt Vault</span>
                              <span className="text-[9px] px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded font-bold uppercase shrink-0">
                                15GB
                              </span>
                            </div>
                            <span className="block text-[10px] text-slate-400 truncate">Save Bill &amp; Sending SS to Google Drive</span>
                          </div>
                        </div>
                        {!canDriveVault && (
                          <span className="text-[9px] px-1.5 py-0.5 bg-rose-500/20 text-rose-300 rounded-full border border-rose-500/40 font-bold shrink-0 flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Locked</span>
                          </span>
                        )}
                      </button>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

        </nav>

        {/* Footer Area: PC Auto-Open Toggle (Desktop Only), Install & Logout */}
        <div className="p-3 bg-[#0d1b2a] border-t border-slate-700/60 space-y-2">
          {importNotification && (
            <div className="py-2 px-3 bg-blue-600/20 border border-blue-500/40 text-blue-200 rounded-xl text-[11px] text-center font-medium animate-in fade-in">
              {importNotification}
            </div>
          )}

          {/* Synced Smart AI Assistant ON/OFF Toggle (Hidden on Super Admin view) */}
          {activeView !== 'super_admin' && (
            <div className="px-3 py-2 bg-slate-800/75 rounded-xl border border-slate-700/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Bot className={`w-4 h-4 shrink-0 ${smartBotEnabled ? 'text-emerald-400' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-100 truncate">
                      AI Assistant
                    </span>
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.2 rounded ${
                        smartBotEnabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-300 border border-slate-600'
                      }`}
                    >
                      {smartBotEnabled ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 block truncate">
                    {smartBotEnabled ? 'آف لائن بوٹ آن ہے' : 'آف لائن بوٹ بند ہے'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={smartBotEnabled}
                onClick={handleToggleSmartBot}
                title={smartBotEnabled ? 'Turn AI Assistant OFF' : 'Turn AI Assistant ON'}
                className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  smartBotEnabled ? 'bg-emerald-600' : 'bg-slate-700'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    smartBotEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          )}

          {/* PC / Laptop / Chromebook-Only Auto-Open ON/OFF Toggle (Default: ON, Hidden on Mobile) */}
          {isDesktopComputer && (
            <div className="px-3 py-2.5 bg-slate-800/75 rounded-xl border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Monitor className={`w-4 h-4 shrink-0 ${pcAutoOpenEnabled ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-100 truncate">
                        PC Auto-Open (آٹو اوپن)
                      </span>
                      <span
                        className={`text-[9px] font-mono font-black px-1.5 py-0.2 rounded ${
                          pcAutoOpenEnabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-700 text-slate-300 border border-slate-600'
                        }`}
                      >
                        {pcAutoOpenEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 truncate">
                        {pcAutoOpenEnabled
                          ? 'کمپیوٹر آن ہونے پر آٹو اوپن: آن'
                          : 'کمپیوٹر آن ہونے پر آٹو اوپن: آف'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPcAutoSetup(prev => !prev)}
                        className="text-[10px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-2 shrink-0 cursor-pointer"
                      >
                        {showPcAutoSetup ? 'بند' : 'سیٹ اپ'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* ON / OFF Toggle Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={pcAutoOpenEnabled}
                  onClick={handleTogglePcAutoOpen}
                  title={
                    pcAutoOpenEnabled
                      ? 'PC Auto-Open ON hai — Band (OFF) karne ke liye click karein'
                      : 'PC Auto-Open OFF hai — Chalu (ON) karne ke liye click karein'
                  }
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    pcAutoOpenEnabled ? 'bg-emerald-600' : 'bg-slate-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      pcAutoOpenEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {pcAutoOpenNotice && (
                <div
                  className={`py-1.5 px-2 rounded-lg text-[10px] text-center font-bold border animate-in fade-in ${
                    pcAutoOpenEnabled
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                  }`}
                >
                  {pcAutoOpenNotice}
                </div>
              )}

              {showPcAutoSetup && (
                <div className="p-2.5 bg-slate-900/90 border border-slate-700/90 rounded-lg space-y-2 text-[10px] text-slate-300 animate-in fade-in">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-100">
                      {pcAutoOpenEnabled
                        ? 'PC پر Auto-Open چالو (ON) کرنے کا طریقہ:'
                        : 'PC پر Auto-Open بند (OFF) کرنے کا طریقہ:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPcAutoSetup(false)}
                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Close PC Auto-Open setup"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {!isAppInstalled && pcAutoOpenEnabled && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await installApp();
                        if (!ok) setShowInstallGuideModal(true);
                      }}
                      className="w-full py-1.5 px-2 bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/40 rounded-md font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>1. پہلے PC App انسٹال کریں</span>
                    </button>
                  )}

                  {/* Option 1: Chrome / Edge Native App Startup */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => copyPcSetupText(desktopEnv.browserAppsUrl, 'apps')}
                      className="w-full py-1.5 px-2 bg-indigo-600/25 hover:bg-indigo-600/40 text-indigo-200 border border-indigo-400/35 rounded-md font-bold flex items-center justify-between gap-1.5 cursor-pointer"
                    >
                      <span className="truncate">
                        {copiedPcKey === 'apps'
                          ? `✓ ${desktopEnv.browserAppsUrl} کاپی ہو گیا!`
                          : `Copy ${desktopEnv.browserAppsUrl} (${desktopEnv.browserLabel})`}
                      </span>
                      {copiedPcKey === 'apps' ? (
                        <Check className="w-3 h-3 text-emerald-300 shrink-0" />
                      ) : (
                        <Copy className="w-3 h-3 shrink-0" />
                      )}
                    </button>
                    <p className="text-[9.5px] leading-relaxed text-slate-400">
                      {pcAutoOpenEnabled
                        ? `ایڈریس بار میں پیسٹ کریں ← NH POS Shop پر رائٹ کلک کریں ← "Start app when you sign in" آن (ON) کریں۔`
                        : `ایڈریس بار میں پیسٹ کریں ← NH POS Shop پر رائٹ کلک کریں ← "Start app when you sign in" آف (OFF) کریں۔`}
                    </p>
                  </div>

                  {/* Option 2: Windows 1-Click Startup Sync Command */}
                  {desktopEnv.os === 'windows' && (
                    <div className="pt-1.5 border-t border-slate-700/70 space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          copyPcSetupText(buildSafeWindowsStartupCommand(pcAutoOpenEnabled), 'win')
                        }
                        className={`w-full py-1.5 px-2 rounded-md font-bold border flex items-center justify-between gap-1.5 cursor-pointer ${
                          pcAutoOpenEnabled
                            ? 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border-emerald-500/35'
                            : 'bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 border-rose-500/35'
                        }`}
                      >
                        <span className="truncate">
                          {copiedPcKey === 'win'
                            ? '✓ Windows کمانڈ کاپی ہو گئی!'
                            : pcAutoOpenEnabled
                            ? 'Windows Startup ON کمانڈ کاپی کریں'
                            : 'Windows Startup OFF کمانڈ کاپی کریں'}
                        </span>
                        {copiedPcKey === 'win' ? (
                          <Check className="w-3 h-3 text-emerald-300 shrink-0" />
                        ) : (
                          <Copy className="w-3 h-3 shrink-0" />
                        )}
                      </button>
                      <p className="text-[9.5px] leading-relaxed text-slate-400">
                        کی بورڈ سے <strong className="text-slate-200">Win + R</strong> دبائیں ← پیسٹ کریں ← <strong className="text-slate-200">Enter</strong> دبائیں۔
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 1-Tap Enable Phone Push Alerts (shown cleanly only when permission is default) */}
          {osNotifPerm === 'default' && (
            <button
              type="button"
              onClick={async () => {
                const res = await requestOsNotificationPermission();
                setOsNotifPerm(res);
              }}
              className="w-full py-2 px-3 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>🔔 Enable Phone Alerts (نوٹیفکیشن آن کریں)</span>
            </button>
          )}

          {/* PWA Install Button when not running standalone */}
          {!isAppInstalled && (
            <button
              type="button"
              onClick={async () => {
                const success = await installApp();
                if (!success) {
                  setShowInstallGuideModal(true);
                }
              }}
              className="w-full flex items-center justify-between p-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white rounded-xl text-xs font-black shadow-md shadow-emerald-950/40 transition-all active:scale-95 cursor-pointer border border-emerald-400/30"
            >
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-emerald-200 animate-bounce" />
                <span>انسٹال NH POS Shop ایپ</span>
              </div>
              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-bold">
                Install
              </span>
            </button>
          )}

          {/* Switch to Super Admin Button (Visible ONLY to verified Super Admin emails) */}
          {isVerifiedSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                if (isSuperAdminSupportMode) {
                  onClose();
                  void exitStoreAsSuperAdmin();
                } else {
                  openSuperAdminSection('overview');
                }
              }}
              className="w-full flex items-center justify-between p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-950/40 transition-all active:scale-95 cursor-pointer group"
              title={
                isSuperAdminSupportMode
                  ? 'Exit customer store and return to Super Admin Command Center'
                  : 'Switch to Super Admin Command Center'
              }
            >
              <div className="flex items-center gap-2 min-w-0">
                <ArrowLeftRight className="w-4 h-4 text-indigo-100 shrink-0" />
                <span className="truncate">
                  {isSuperAdminSupportMode ? 'Exit Store → Super Admin' : 'Switch to Super Admin'}
                </span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/25 text-indigo-100 shrink-0">
                MASTER
              </span>
            </button>
          )}

          {/* Modern Safe Logout Button at the very end */}
          <button
            type="button"
            onClick={() => setShowLogoutModal(true)}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-gradient-to-r from-rose-500 to-rose-700 hover:from-rose-600 hover:to-rose-800 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-900/30 transition-all active:scale-95 cursor-pointer"
          >
            <Power className="w-4 h-4" />
            <span>Logout System</span>
          </button>
        </div>
          </>
        )}
      </aside>

      {/* PWA Install Guide Modal for Sidebar */}
      <PWAInstallGuideModal
        isOpen={showInstallGuideModal}
        onClose={() => setShowInstallGuideModal(false)}
        onNativeInstall={installApp}
        canNativeInstall={Boolean((window as any).deferredInstallPrompt)}
      />

      {/* Safe in-app Logout Confirmation Modal (works reliably in all iframes and mobile browsers) */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-xs w-full p-5 text-center shadow-2xl border border-slate-200 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3 shadow-inner">
              <Power className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-slate-800">Confirm Logout</h3>
            <p className="text-xs text-slate-500 mt-1 mb-4 leading-relaxed">
              Are you sure you want to logout from the system?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="flex-1 py-2.5 bg-gradient-to-r from-rose-500 to-rose-700 hover:from-rose-600 hover:to-rose-800 text-white text-xs font-bold rounded-xl shadow-md shadow-rose-600/30 transition-all cursor-pointer active:scale-95"
              >
                Yes, Logout
              </button>
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smart SQL / JSON Import Modal */}
      <SqlImportModal
        isOpen={showSqlImportModal}
        onClose={() => setShowSqlImportModal(false)}
      />

      {/* Professional English Data Upload Progress & Duplicate-Skip Summary Modal */}
      <ImportProgressModal
        isOpen={importProgressState.isOpen}
        fileName={importProgressState.fileName}
        report={importProgressState.report}
        onClose={() => setImportProgressState({ isOpen: false, fileName: '', report: null })}
        onGoToDashboard={() => {
          setActiveView('dashboard');
          setImportProgressState({ isOpen: false, fileName: '', report: null });
          onClose();
        }}
        primaryActionLabel="Open Dashboard"
      />
    </>
  );
};
