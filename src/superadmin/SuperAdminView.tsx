/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShieldCheck,
  Building2,
  Activity,
  KeyRound,
  Download,
  Search,
  RefreshCw,
  Power,
  Wrench,
  CheckCircle2,
  ArrowLeft,
  Eye,
  X,
  Radio,
  Clock,
  Sliders,
  Cpu,
  Lock,
  Unlock,
  Play,
  Check,
  AlertTriangle,
  Copy,
  MessageCircle,
  Bell,
  MapPin,
  Phone,
  Calendar,
  Send,
  Trash2,
  Edit2,
  Plus,
  Zap,
  LayoutDashboard,
  ArrowLeftRight,
  LogIn,
  Video,
  Package,
  Bot,
  HeartPulse
} from 'lucide-react';
import { SuperAdminPushPanel } from './SuperAdminPushPanel';
import { SuperAdminDeletedEntriesPanel } from './SuperAdminDeletedEntriesPanel';
import { SuperAdminUserActivityView } from './SuperAdminUserActivityView';
import { SuperAdminVideoGuideView } from './SuperAdminVideoGuideView';
import { SuperAdminPackagesInfoView } from './SuperAdminPackagesInfoView';
import { SuperAdminAiBotPanel } from './SuperAdminAiBotPanel';
import { SuperAdminBillingHealthView } from './SuperAdminBillingHealthView';
import {
  SuperAdminOverviewDashboard,
  SuperAdminSectionTab
} from './SuperAdminOverviewDashboard';
import {
  SA_DELETED_ENTRIES_UPDATED_EVENT,
  getCachedDeletedEntriesCount
} from './permanentDeleteArchiveService';
import { sendSuperAdminPushBroadcast } from '../utils/pushNotifications';
import { formatShopLocationLine } from '../data/pakistanLocations';
import {
  auth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect
} from '../firebase';
import { usePOS } from '../context/POSContext';
import {
  superAdminService,
  MASTER_EMAIL,
  MASTER_SUPER_ADMIN_EMAILS,
  ALL_CONTROLLABLE_MODULES,
  ALL_STAFF_CONTROLLABLE_MODULES,
  ALL_STAFF_CONTROLLABLE_ACTIONS,
  DEFAULT_PACKAGE_POLICIES,
  PACKAGE_DURATION_PRESETS,
  getTodayLocalDateKey,
  formatPackageDisplayDate,
  computePackageExpiryDate,
  calculateRemainingPackageDays,
  MAINTENANCE_NOTICE_PRESETS,
  MAINTENANCE_DURATION_PRESETS
} from './superAdminService';
import {
  TenantShopInfo,
  AuditLogEntry,
  PlatformMetrics,
  ControllableModuleId,
  PlatformModuleControlConfig,
  ModuleHealthTestResult,
  ShopStaffPermissionsConfig,
  StaffPermissionActionId,
  ShopPackageType,
  MaintenanceTargetMode,
  MaintenanceTargetRoleScope
} from './types';
import {
  buildShopUsageReportRow,
  combineShopUsageReports,
  NETLIFY_FREE_LIMITS,
  FIREBASE_FREE_LIMITS,
  ShopUsageReportRow,
  PlatformHostingMode,
  getPlatformHostingMode,
  setPlatformHostingMode,
  getQuotaResetCountdown
} from '../utils/usageTracker';
import {
  CloudDemoTemplateMeta,
  DEFAULT_DEMO_RESET_MINUTES,
  clearCloudDemoTemplate,
  fetchCloudDemoTemplate,
  getLocalCachedDemoTemplate,
  getTotalDemoRecordCount,
  updateDemoResetIntervalCloud
} from '../utils/demoTemplateService';

interface SuperAdminWhatsAppTemplate {
  id: string;
  title: string;
  message: string;
  isBuiltIn?: boolean;
}

const SA_WHATSAPP_TEMPLATES_STORAGE_KEY = 'nh_sa_whatsapp_templates_v1';

const DEFAULT_SA_WHATSAPP_TEMPLATES: SuperAdminWhatsAppTemplate[] = [
  {
    id: 'tpl_welcome',
    title: 'Welcome Message',
    message:
      'Assalam-o-Alaikum {owner_name}! NH POS Shop ({shop_name}) mein aap ka khush-aamdeed. Aap ka account kamyabi se active ho gaya hai. Agar aapko NH POS Shop use karne mein koi bhi madad chahiye ho to aap is number par kisi bhi waqt reply kar sakte hain. Shukriya!',
    isBuiltIn: true
  },
  {
    id: 'tpl_again_welcome',
    title: 'Again Welcome Message',
    message:
      'Assalam-o-Alaikum {owner_name}! Aap ka NH POS Shop mein again welcome karte hain. Agar aapko account use karne mein koi masla aa raha hai to aap yahan reply kar ke question kar sakte hain, hum aap ki poori rahnumai karenge.',
    isBuiltIn: true
  },
  {
    id: 'tpl_subscription_expiry',
    title: 'Subscription Expiry Reminder',
    message:
      'Assalam-o-Alaikum {owner_name}! Yaad-dihani karwana chahte hain ke aap ke {shop_name} ka {package_name} package ({expiry_date}) khatam hone wala hai. Barah-e-karam waqt par apni subscription renew karwa lein taake aap ki shop ki service bina kisi rukawat ke chalti rahe. Shukriya!',
    isBuiltIn: true
  }
];

function loadSavedWhatsAppTemplates(): SuperAdminWhatsAppTemplate[] {
  try {
    const raw = localStorage.getItem(SA_WHATSAPP_TEMPLATES_STORAGE_KEY);
    if (!raw) return DEFAULT_SA_WHATSAPP_TEMPLATES.map(t => ({ ...t }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_SA_WHATSAPP_TEMPLATES.map(t => ({ ...t }));
    }
    const valid = parsed.filter(
      (item): item is SuperAdminWhatsAppTemplate =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.message === 'string')
    );
    if (valid.length === 0) return DEFAULT_SA_WHATSAPP_TEMPLATES.map(t => ({ ...t }));
    // Ensure all 3 built-in templates exist (preserving any saved edits)
    const byId = new Map(valid.map(t => [t.id, t]));
    const merged: SuperAdminWhatsAppTemplate[] = DEFAULT_SA_WHATSAPP_TEMPLATES.map(def => {
      const saved = byId.get(def.id);
      return saved ? { ...def, title: saved.title, message: saved.message, isBuiltIn: true } : { ...def };
    });
    valid.forEach(item => {
      if (!DEFAULT_SA_WHATSAPP_TEMPLATES.some(def => def.id === item.id)) {
        merged.push({ id: item.id, title: item.title, message: item.message, isBuiltIn: false });
      }
    });
    return merged;
  } catch {
    return DEFAULT_SA_WHATSAPP_TEMPLATES.map(t => ({ ...t }));
  }
}

type UsagePowerCategory = 'not_use' | 'normal' | 'high' | 'heavy';
type UsagePowerMetricKind = 'netlify' | 'reads' | 'writes';

interface UsagePowerMeta {
  category: UsagePowerCategory;
  rank: number; // 0 = not_use, 1 = normal, 2 = high, 3 = heavy
  label: string;
  shortLabel: string;
  bars: number; // 0..5 segmented power cells
  badgeClass: string;
  barActiveClass: string;
  barEmptyClass: string;
  shellClass: string;
  capClass: string;
  valueTextClass: string;
  rowClass: string;
  dotClass: string;
}

const USAGE_POWER_SHOP_DAILY_LIMITS: Record<
  UsagePowerMetricKind,
  { normalMax: number; highMax: number }
> = {
  netlify: { normalMax: 600, highMax: 2000 },
  reads: { normalMax: 800, highMax: 2500 },
  writes: { normalMax: 150, highMax: 500 }
};

const USAGE_POWER_COMBINED_DAILY_LIMITS: Record<
  UsagePowerMetricKind,
  { normalMax: number; highMax: number }
> = {
  netlify: { normalMax: 3000, highMax: 7000 },
  reads: { normalMax: 15000, highMax: 35000 },
  writes: { normalMax: 6000, highMax: 14000 }
};

function getUsagePowerMeta(
  value: number,
  metric: UsagePowerMetricKind,
  options?: { multiplier?: number; combined?: boolean }
): UsagePowerMeta {
  const safeVal = Math.max(0, Number(value) || 0);
  const mult = Math.max(1, options?.multiplier || 1);
  const limits = options?.combined
    ? USAGE_POWER_COMBINED_DAILY_LIMITS[metric]
    : USAGE_POWER_SHOP_DAILY_LIMITS[metric];
  const normalMax = limits.normalMax * mult;
  const highMax = limits.highMax * mult;

  if (safeVal <= 0) {
    return {
      category: 'not_use',
      rank: 0,
      label: 'Not Use',
      shortLabel: 'Not Use',
      bars: 0,
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
      barActiveClass: 'bg-slate-300',
      barEmptyClass: 'bg-slate-200/80',
      shellClass: 'bg-slate-100/90 border-slate-300/80',
      capClass: 'bg-slate-300',
      valueTextClass: 'text-slate-500',
      rowClass: 'bg-slate-50/80 border-slate-200/80',
      dotClass: 'bg-slate-400'
    };
  }

  if (safeVal <= normalMax) {
    const ratio = safeVal / normalMax;
    const bars = ratio <= 0.45 ? 1 : 2;
    return {
      category: 'normal',
      rank: 1,
      label: 'Normal Using',
      shortLabel: 'Normal',
      bars,
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      barActiveClass: 'bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-[0_0_5px_rgba(16,185,129,0.45)]',
      barEmptyClass: 'bg-emerald-100/80',
      shellClass: 'bg-emerald-50/90 border-emerald-300',
      capClass: 'bg-emerald-400',
      valueTextClass: 'text-emerald-700',
      rowClass: 'bg-emerald-50/45 border-emerald-200/80',
      dotClass: 'bg-emerald-500'
    };
  }

  if (safeVal <= highMax) {
    const ratio = (safeVal - normalMax) / Math.max(1, highMax - normalMax);
    const bars = ratio <= 0.5 ? 3 : 4;
    return {
      category: 'high',
      rank: 2,
      label: 'High Power',
      shortLabel: 'High',
      bars,
      badgeClass: 'bg-orange-50 text-orange-700 border-orange-300',
      barActiveClass: 'bg-gradient-to-t from-orange-600 to-amber-400 shadow-[0_0_6px_rgba(249,115,22,0.5)]',
      barEmptyClass: 'bg-orange-100/80',
      shellClass: 'bg-orange-50/90 border-orange-300',
      capClass: 'bg-orange-500',
      valueTextClass: 'text-orange-700',
      rowClass: 'bg-orange-50/50 border-orange-200/90',
      dotClass: 'bg-orange-500'
    };
  }

  return {
    category: 'heavy',
    rank: 3,
    label: 'Heavy Max',
    shortLabel: 'Heavy',
    bars: 5,
    badgeClass: 'bg-red-50 text-red-700 border-red-300',
    barActiveClass: 'bg-gradient-to-t from-red-600 to-rose-500 shadow-[0_0_7px_rgba(239,68,68,0.55)]',
    barEmptyClass: 'bg-red-100/80',
    shellClass: 'bg-red-50/95 border-red-300',
    capClass: 'bg-red-600',
    valueTextClass: 'text-red-700',
    rowClass: 'bg-red-50/55 border-red-200/90',
    dotClass: 'bg-red-600'
  };
}

const UsagePowerBattery: React.FC<{
  meta: UsagePowerMeta;
  segments?: number;
  size?: 'sm' | 'md';
}> = ({ meta, segments = 5, size = 'sm' }) => {
  const filledCount =
    segments === 5
      ? meta.bars
      : meta.bars === 0
      ? 0
      : Math.min(segments, Math.max(1, Math.round((meta.bars / 5) * segments)));
  const segSizeClass = size === 'md' ? 'h-3 flex-1 min-w-[8px]' : 'h-2.5 w-2';
  const capSizeClass = size === 'md' ? 'w-1 h-2.5' : 'w-[3px] h-2';

  return (
    <span className={`inline-flex items-center ${size === 'md' ? 'w-full' : ''}`} title={`${meta.label} (${meta.bars}/5 Power)`}>
      <span
        className={`inline-flex items-center gap-[2px] p-[2px] rounded-[5px] border ${meta.shellClass} ${
          size === 'md' ? 'w-full' : ''
        }`}
      >
        {Array.from({ length: segments }).map((_, idx) => {
          const isLit = idx < filledCount;
          return (
            <span
              key={idx}
              className={`${segSizeClass} rounded-[2px] transition-all duration-300 ${
                isLit ? meta.barActiveClass : meta.barEmptyClass
              }`}
            />
          );
        })}
      </span>
      <span className={`${capSizeClass} rounded-r-[2px] ml-[1px] shrink-0 ${meta.capClass}`} />
    </span>
  );
};

export const SuperAdminView: React.FC = () => {
  const {
    currentUser,
    currentShop,
    setActiveView,
    isMaintenanceMode,
    toggleMaintenanceMode,
    maintenanceConfig,
    maintenanceCloudStatus,
    updateMaintenanceConfig,
    firebaseSyncStatus,
    triggerMutationLoader,
    enterSuperAdminDemoEditor,
    enterStoreAsSuperAdmin
  } = usePOS();

  const VALID_SA_TABS: SuperAdminSectionTab[] = [
    'overview',
    'shops',
    'user_activity',
    'quota',
    'modules',
    'push',
    'video_guide',
    'packages_info',
    'ai_bot_learning',
    'billing_health',
    'deleted_entries',
    'diagnostics',
    'analytics',
    'security'
  ];

  // 9-Section Executive Command Center (synced live with Dedicated Super Admin Sidebar)
  const [activeTab, setActiveTab] = useState<SuperAdminSectionTab>(() => {
    try {
      const requested = sessionStorage.getItem('nh_superadmin_initial_tab');
      if (requested) {
        sessionStorage.removeItem('nh_superadmin_initial_tab');
        if (VALID_SA_TABS.includes(requested as SuperAdminSectionTab)) {
          return requested as SuperAdminSectionTab;
        }
      }
    } catch {}
    return 'overview';
  });

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('nh_superadmin_active_tab_changed', { detail: activeTab }));
  }, [activeTab]);

  const [deletedEntriesCount, setDeletedEntriesCount] = useState<number>(() =>
    getCachedDeletedEntriesCount()
  );

  useEffect(() => {
    const syncDeletedCount = () => setDeletedEntriesCount(getCachedDeletedEntriesCount());
    window.addEventListener(SA_DELETED_ENTRIES_UPDATED_EVENT, syncDeletedCount);
    return () => window.removeEventListener(SA_DELETED_ENTRIES_UPDATED_EVENT, syncDeletedCount);
  }, []);

  useEffect(() => {
    const handleOpenTab = (e: Event) => {
      const tab = (e as CustomEvent<string>).detail;
      if (tab && VALID_SA_TABS.includes(tab as SuperAdminSectionTab)) {
        setActiveTab(tab as SuperAdminSectionTab);
        try {
          sessionStorage.removeItem('nh_superadmin_initial_tab');
        } catch {}
      }
    };
    window.addEventListener('nh_superadmin_open_tab', handleOpenTab);
    return () => window.removeEventListener('nh_superadmin_open_tab', handleOpenTab);
  }, []);
  const [usagePeriod, setUsagePeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('daily');
  const [selectedUsageShopId, setSelectedUsageShopId] = useState<string>('ALL_SHOPS');
  const [historyViewMode, setHistoryViewMode] = useState<'daily' | 'monthly'>('daily');
  const [hostingMode, setHostingModeState] = useState<PlatformHostingMode>(() => getPlatformHostingMode());
  const [netlifyChartMetric, setNetlifyChartMetric] = useState<'status' | 'bandwidth' | 'duration'>('status');
  const [calibrateModalShop, setCalibrateModalShop] = useState<ShopUsageReportRow | null>(null);
  const [calWebReq, setCalWebReq] = useState<string>('');
  const [calFnReq, setCalFnReq] = useState<string>('');
  const [calBwMb, setCalBwMb] = useState<string>('');
  const [calFbReads, setCalFbReads] = useState<string>('');
  const [calFbWrites, setCalFbWrites] = useState<string>('');
  const [isSavingCalibration, setIsSavingCalibration] = useState<boolean>(false);

  // Data States
  const [shops, setShops] = useState<TenantShopInfo[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [shopSortOrder, setShopSortOrder] = useState<'new_to_old' | 'old_to_new'>('new_to_old');
  const [shopDateRange, setShopDateRange] = useState<'all' | '7d' | '15d' | '30d' | '3m' | '6m' | '1y' | 'custom'>('all');
  const [shopCustomFrom, setShopCustomFrom] = useState<string>('');
  const [shopCustomTo, setShopCustomTo] = useState<string>('');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');

  // Module & Function Control State
  const [moduleConfig, setModuleConfig] = useState<PlatformModuleControlConfig>(() =>
    superAdminService.getModuleControlConfig()
  );
  const [selectedShopForModules, setSelectedShopForModules] = useState<string>('GLOBAL');
  const [moduleSaveBanner, setModuleSaveBanner] = useState<string | null>(null);
  const [moduleSaveStatus, setModuleSaveStatus] = useState<'synced' | 'error'>('synced');
  const [hasUnsyncedCloudChanges, setHasUnsyncedCloudChanges] = useState<boolean>(false);
  const pendingCloudConfigRef = useRef<PlatformModuleControlConfig | null>(null);

  // Firebase Master Google Auth Verification State (required by Firestore security rules for /platform_settings writes)
  const [firebaseAuthEmail, setFirebaseAuthEmail] = useState<string | null>(
    () => auth.currentUser?.email?.toLowerCase() || null
  );
  const [isVerifyingCloudAuth, setIsVerifyingCloudAuth] = useState<boolean>(false);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged(u => {
      setFirebaseAuthEmail(u?.email ? u.email.toLowerCase() : null);
    });
    return () => unsub();
  }, []);

  const isFirebaseMasterVerified = Boolean(
    firebaseAuthEmail && superAdminService.isMasterAdminEmail(firebaseAuthEmail)
  );

  const handleVerifyMasterGoogleCloudAuth = async () => {
    setIsVerifyingCloudAuth(true);
    try {
      const preferredMasterEmail = (currentUser?.email || '').toLowerCase().trim();
      const freshProvider = new GoogleAuthProvider();
      const customParams: Record<string, string> = { prompt: 'select_account' };
      if (preferredMasterEmail && superAdminService.isMasterAdminEmail(preferredMasterEmail)) {
        customParams.login_hint = preferredMasterEmail;
      }
      freshProvider.setCustomParameters(customParams);

      let res;
      try {
        res = await signInWithPopup(auth, freshProvider);
      } catch (popupErr: any) {
        const errCode = String(popupErr?.code || '');
        if (errCode === 'auth/popup-closed-by-user' || errCode === 'auth/cancelled-popup-request') {
          setModuleSaveStatus('error');
          setModuleSaveBanner(
            '⚠️ Google sign-in window band ho gayi. Cloud verify karne ke liye popup open rehne dein aur Master Gmail select karein.'
          );
          setTimeout(() => setModuleSaveBanner(null), 5000);
          return;
        }
        if (
          errCode === 'auth/popup-blocked' ||
          errCode === 'auth/operation-not-supported-in-this-environment'
        ) {
          const inIframe = typeof window !== 'undefined' && window.self !== window.top;
          if (!inIframe) {
            await signInWithRedirect(auth, freshProvider);
            return;
          }
          setModuleSaveStatus('error');
          setModuleSaveBanner(
            '⚠️ Browser ne Google popup block kar diya hai. Popups allow karein ya app ko full browser tab mein khol kar verify karein.'
          );
          setTimeout(() => setModuleSaveBanner(null), 6000);
          return;
        }
        throw popupErr;
      }

      const signedEmail = res.user?.email?.toLowerCase() || null;
      setFirebaseAuthEmail(signedEmail);
      if (signedEmail && superAdminService.isMasterAdminEmail(signedEmail)) {
        // If Super Admin already toggled Lock/Unlock before verifying, flush those exact changes straight to Firestore first!
        const pendingCfg = pendingCloudConfigRef.current;
        if (pendingCfg) {
          const flushed = await superAdminService.saveModuleControlConfig({
            ...pendingCfg,
            updatedBy: signedEmail
          });
          if (flushed) {
            pendingCloudConfigRef.current = null;
            setHasUnsyncedCloudChanges(false);
            setModuleConfig(pendingCfg);
            setModuleSaveStatus('synced');
            setModuleSaveBanner(`✓ Master Cloud Auth verified (${signedEmail}) aur aap ke tamam Lock/Unlock changes live Cloud par sync ho gaye!`);
            setTimeout(() => setModuleSaveBanner(null), 5000);
            loadData();
            return;
          }
        }
        setHasUnsyncedCloudChanges(false);
        setModuleSaveStatus('synced');
        setModuleSaveBanner(`✓ Master Cloud Auth verified (${signedEmail})! Ab tamam Lock/Unlock changes real-time Firestore par sync honge.`);
        setTimeout(() => setModuleSaveBanner(null), 4000);
        loadData();
      } else {
        setModuleSaveStatus('error');
        setModuleSaveBanner(`⚠️ Please sign in with a Master Super Admin Gmail (${MASTER_SUPER_ADMIN_EMAILS.join(' or ')}).`);
        setTimeout(() => setModuleSaveBanner(null), 5000);
      }
    } catch (err: any) {
      const errCode = String(err?.code || '');
      if (errCode !== 'auth/popup-closed-by-user' && errCode !== 'auth/cancelled-popup-request') {
        console.warn('Master Google Cloud Auth notice:', errCode || err?.message || err);
      }
      setModuleSaveStatus('error');
      setModuleSaveBanner('⚠️ Google verification mukammal nahi ho saki. Dobara koshish karein.');
      setTimeout(() => setModuleSaveBanner(null), 4000);
    } finally {
      setIsVerifyingCloudAuth(false);
    }
  };

  // Store Staff / Manager Permissions Control State (Super Admin can also Lock/Unlock User & Manager roles per shop)
  const targetShopIdForStaffPerms =
    selectedShopForModules !== 'GLOBAL'
      ? selectedShopForModules
      : currentShop?.id || shops[0]?.id || 'default_shop';
  const [selectedStaffRoleTarget, setSelectedStaffRoleTarget] = useState<'manager' | 'cashier' | 'salesman'>('manager');
  const [shopStaffPermConfig, setShopStaffPermConfig] = useState<ShopStaffPermissionsConfig>(() =>
    superAdminService.getShopStaffPermissions(targetShopIdForStaffPerms)
  );

  // 3-Tier Package & Sync System Control State (Free / Basic / Pro, Auto Sync Timer, Shared Daily Bypass Limit, Max Staff Users)
  const [selectedPackageTier, setSelectedPackageTier] = useState<ShopPackageType>('free');
  const [pkgSyncMinutes, setPkgSyncMinutes] = useState<number>(30);
  const [pkgDailyBypassLimit, setPkgDailyBypassLimit] = useState<number>(10);
  const [pkgMaxStaffUsers, setPkgMaxStaffUsers] = useState<number>(0);
  const [pkgAllowDriveVault, setPkgAllowDriveVault] = useState<boolean>(true);
  const [pkgOriginalPricePkr, setPkgOriginalPricePkr] = useState<number>(0);
  const [pkgSpecialOfferActive, setPkgSpecialOfferActive] = useState<boolean>(false);
  const [pkgSpecialOfferPricePkr, setPkgSpecialOfferPricePkr] = useState<number>(0);
  const [pkgSpecialOfferLabel, setPkgSpecialOfferLabel] = useState<string>('Special Offer');
  const [pkgModulesMap, setPkgModulesMap] = useState<Record<string, boolean>>(() => ({
    ...(DEFAULT_PACKAGE_POLICIES.free.packageModules || {})
  }));
  const [pkgActivatedAt, setPkgActivatedAt] = useState<string>(() => getTodayLocalDateKey());
  const [pkgExpiresAt, setPkgExpiresAt] = useState<string>('');
  const [pkgDurationPreset, setPkgDurationPreset] = useState<string>('1m');
  const [pkgIsTrial, setPkgIsTrial] = useState<boolean>(false);
  const [isSavingPkgPolicy, setIsSavingPkgPolicy] = useState<boolean>(false);
  const [pkgSaveFeedback, setPkgSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [bypassRefreshTick, setBypassRefreshTick] = useState<number>(0);

  // Targeted System Maintenance Studio Local State
  const [maintNoticeDraft, setMaintNoticeDraft] = useState<string>(() => maintenanceConfig.notice);
  const [maintShopSearch, setMaintShopSearch] = useState<string>('');
  const [maintShopPkgFilter, setMaintShopPkgFilter] = useState<'all' | ShopPackageType>('all');
  const [showExcludeShopsPicker, setShowExcludeShopsPicker] = useState<boolean>(false);
  const [isSavingMaint, setIsSavingMaint] = useState<boolean>(false);
  const [maintFeedback, setMaintFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setMaintNoticeDraft(maintenanceConfig.notice);
  }, [maintenanceConfig.notice]);

  // Global Cloud Demo Store Manager State (Master Demo Data & 30-Minute Auto-Reset)
  const [demoTemplateMeta, setDemoTemplateMeta] = useState<CloudDemoTemplateMeta>(() => {
    return getLocalCachedDemoTemplate().meta;
  });
  const [demoResetMinsInput, setDemoResetMinsInput] = useState<number>(() => {
    return getLocalCachedDemoTemplate().meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES;
  });
  const [isLoadingDemoMeta, setIsLoadingDemoMeta] = useState<boolean>(false);
  const [isUpdatingDemoTimer, setIsUpdatingDemoTimer] = useState<boolean>(false);
  const [isClearingDemoCloud, setIsClearingDemoCloud] = useState<boolean>(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState<boolean>(false);
  const [demoManagerFeedback, setDemoManagerFeedback] = useState<{
    ok: boolean;
    text: string;
    needsGoogleAuth?: boolean;
  } | null>(null);

  const refreshCloudDemoMeta = async () => {
    setIsLoadingDemoMeta(true);
    try {
      const res = await fetchCloudDemoTemplate({ rebaseToToday: false });
      setDemoTemplateMeta(res.meta);
      setDemoResetMinsInput(res.meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES);
    } catch {
      // keep existing meta
    } finally {
      setIsLoadingDemoMeta(false);
    }
  };

  useEffect(() => {
    refreshCloudDemoMeta();
    const onDemoUpdated = (e: Event) => {
      const meta = (e as CustomEvent<CloudDemoTemplateMeta>).detail;
      if (meta) {
        setDemoTemplateMeta(meta);
        setDemoResetMinsInput(meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES);
      }
    };
    window.addEventListener('taj_demo_template_updated', onDemoUpdated);
    return () => window.removeEventListener('taj_demo_template_updated', onDemoUpdated);
  }, []);

  const handleSaveDemoResetTimer = async () => {
    if (isUpdatingDemoTimer) return;
    setIsUpdatingDemoTimer(true);
    setDemoManagerFeedback(null);
    const clamped = Math.max(1, Math.min(240, Math.round(Number(demoResetMinsInput) || DEFAULT_DEMO_RESET_MINUTES)));
    setDemoResetMinsInput(clamped);
    try {
      const res = await Promise.race([
        updateDemoResetIntervalCloud(clamped, currentUser?.email || MASTER_EMAIL),
        new Promise<{ ok: false; error: string }>(resolve =>
          setTimeout(() => resolve({ ok: false, error: 'Timed out saving timer. Please try again.' }), 15000)
        )
      ]);
      if (res.ok && 'meta' in res && res.meta) {
        setDemoTemplateMeta(res.meta);
        setDemoManagerFeedback({
          ok: true,
          text: `✓ Demo Auto-Reset Timer updated to ${clamped} minutes for all customers!`
        });
        setTimeout(() => setDemoManagerFeedback(null), 5000);
      } else {
        setDemoManagerFeedback({
          ok: false,
          text: res.error || 'Could not update Demo Auto-Reset Timer.',
          needsGoogleAuth: 'needsGoogleAuth' in res ? Boolean(res.needsGoogleAuth) : false
        });
      }
    } finally {
      setIsUpdatingDemoTimer(false);
    }
  };

  const handleClearCloudDemoData = async () => {
    if (isClearingDemoCloud) return;
    setIsClearingDemoCloud(true);
    setDemoManagerFeedback(null);
    try {
      const res = await Promise.race([
        clearCloudDemoTemplate(currentUser?.email || MASTER_EMAIL),
        new Promise<{ ok: false; error: string }>(resolve =>
          setTimeout(() => resolve({ ok: false, error: 'Timed out clearing Cloud Demo Data.' }), 15000)
        )
      ]);
      if (res.ok && 'meta' in res && res.meta) {
        setDemoTemplateMeta(res.meta);
        setConfirmClearDemo(false);
        setDemoManagerFeedback({
          ok: true,
          text: '✓ Cloud Demo Data cleared! Open Demo Editor anytime to add fresh demo records.'
        });
        setTimeout(() => setDemoManagerFeedback(null), 5000);
      } else {
        setDemoManagerFeedback({
          ok: false,
          text: res.error || 'Could not clear Cloud Demo Data.',
          needsGoogleAuth: 'needsGoogleAuth' in res ? Boolean(res.needsGoogleAuth) : false
        });
      }
    } finally {
      setIsClearingDemoCloud(false);
    }
  };

  useEffect(() => {
    const onBypassUpdate = () => setBypassRefreshTick(t => t + 1);
    window.addEventListener('taj_shop_bypass_updated', onBypassUpdate);
    return () => window.removeEventListener('taj_shop_bypass_updated', onBypassUpdate);
  }, []);

  useEffect(() => {
    if (selectedShopForModules === 'GLOBAL') {
      const tierCfg =
        moduleConfig.packageDefaults?.[selectedPackageTier] ||
        DEFAULT_PACKAGE_POLICIES[selectedPackageTier];
      const fallbackPrice =
        selectedPackageTier === 'pro' ? 1000 : selectedPackageTier === 'basic' ? 500 : 0;
      const fallbackMaxUsers =
        selectedPackageTier === 'pro' ? 20 : selectedPackageTier === 'basic' ? 5 : 0;
      const origPrice =
        typeof tierCfg.originalPricePkr === 'number' ? tierCfg.originalPricePkr : fallbackPrice;
      setPkgSyncMinutes(tierCfg.autoSyncIntervalMinutes);
      setPkgDailyBypassLimit(tierCfg.dailyManualBypassLimit);
      setPkgMaxStaffUsers(
        typeof tierCfg.maxStaffUsers === 'number' ? tierCfg.maxStaffUsers : fallbackMaxUsers
      );
      setPkgAllowDriveVault(tierCfg.allowGoogleDriveVault !== false);
      setPkgOriginalPricePkr(origPrice);
      setPkgSpecialOfferActive(Boolean(tierCfg.isSpecialOfferActive));
      setPkgSpecialOfferPricePkr(
        typeof tierCfg.specialOfferPricePkr === 'number' ? tierCfg.specialOfferPricePkr : origPrice
      );
      setPkgSpecialOfferLabel(tierCfg.specialOfferLabel || 'Special Offer');
      setPkgModulesMap({
        ...(DEFAULT_PACKAGE_POLICIES[selectedPackageTier].packageModules || {}),
        ...(tierCfg.packageModules || {}),
        google_drive_vault: tierCfg.allowGoogleDriveVault !== false && tierCfg.packageModules?.google_drive_vault !== false
      });
      setPkgActivatedAt(getTodayLocalDateKey());
      setPkgExpiresAt('');
      setPkgDurationPreset('1m');
      setPkgIsTrial(false);
    } else {
      const eff = superAdminService.getShopEffectiveSyncPolicy(selectedShopForModules);
      const sub = eff.subscription;
      const configuredTier = eff.configuredPackageType;
      const tierCfg =
        moduleConfig.packageDefaults?.[configuredTier] ||
        DEFAULT_PACKAGE_POLICIES[configuredTier];
      const shopOvr = moduleConfig.shopPackageOverrides?.[selectedShopForModules];
      setSelectedPackageTier(configuredTier);
      setPkgSyncMinutes(shopOvr?.autoSyncIntervalMinutes ?? tierCfg.autoSyncIntervalMinutes);
      setPkgDailyBypassLimit(shopOvr?.dailyManualBypassLimit ?? tierCfg.dailyManualBypassLimit);
      setPkgMaxStaffUsers(
        typeof shopOvr?.maxStaffUsers === 'number'
          ? shopOvr.maxStaffUsers
          : typeof tierCfg.maxStaffUsers === 'number'
          ? tierCfg.maxStaffUsers
          : configuredTier === 'pro'
          ? 20
          : configuredTier === 'basic'
          ? 5
          : 0
      );
      setPkgAllowDriveVault(
        typeof shopOvr?.allowGoogleDriveVault === 'boolean'
          ? shopOvr.allowGoogleDriveVault
          : tierCfg.allowGoogleDriveVault !== false
      );
      setPkgOriginalPricePkr(
        typeof shopOvr?.originalPricePkr === 'number'
          ? shopOvr.originalPricePkr
          : typeof tierCfg.originalPricePkr === 'number'
          ? tierCfg.originalPricePkr
          : configuredTier === 'pro'
          ? 1000
          : configuredTier === 'basic'
          ? 500
          : 0
      );
      setPkgSpecialOfferActive(
        typeof shopOvr?.isSpecialOfferActive === 'boolean'
          ? shopOvr.isSpecialOfferActive
          : Boolean(tierCfg.isSpecialOfferActive)
      );
      setPkgSpecialOfferPricePkr(
        typeof shopOvr?.specialOfferPricePkr === 'number'
          ? shopOvr.specialOfferPricePkr
          : typeof tierCfg.specialOfferPricePkr === 'number'
          ? tierCfg.specialOfferPricePkr
          : eff.specialOfferPricePkr
      );
      setPkgSpecialOfferLabel(shopOvr?.specialOfferLabel || tierCfg.specialOfferLabel || 'Special Offer');
      setPkgModulesMap({
        ...(DEFAULT_PACKAGE_POLICIES[configuredTier].packageModules || {}),
        ...(tierCfg.packageModules || {}),
        google_drive_vault:
          typeof shopOvr?.allowGoogleDriveVault === 'boolean'
            ? shopOvr.allowGoogleDriveVault
            : tierCfg.allowGoogleDriveVault !== false
      });
      setPkgActivatedAt(sub.activatedAt || getTodayLocalDateKey());
      setPkgExpiresAt(sub.expiresAt || '');
      setPkgDurationPreset(
        configuredTier === 'free'
          ? 'free'
          : sub.durationPreset || (sub.isTrial ? 'trial' : '1m')
      );
      setPkgIsTrial(Boolean(sub.isTrial));
    }
  }, [selectedShopForModules, moduleConfig]);

  const handleSelectPackageTierCard = (tier: ShopPackageType) => {
    setSelectedPackageTier(tier);
    const tierDefaults =
      moduleConfig.packageDefaults?.[tier] || DEFAULT_PACKAGE_POLICIES[tier];
    const fallbackPrice = tier === 'pro' ? 1000 : tier === 'basic' ? 500 : 0;
    const fallbackMaxUsers = tier === 'pro' ? 20 : tier === 'basic' ? 5 : 0;
    const defaultOrigPrice =
      typeof tierDefaults.originalPricePkr === 'number'
        ? tierDefaults.originalPricePkr
        : fallbackPrice;
    const defaultMaxUsers =
      typeof tierDefaults.maxStaffUsers === 'number'
        ? tierDefaults.maxStaffUsers
        : fallbackMaxUsers;
    const nextTierMods = {
      ...(DEFAULT_PACKAGE_POLICIES[tier].packageModules || {}),
      ...(tierDefaults.packageModules || {}),
      google_drive_vault:
        tierDefaults.allowGoogleDriveVault !== false &&
        tierDefaults.packageModules?.google_drive_vault !== false
    };
    setPkgModulesMap(nextTierMods);
    if (selectedShopForModules === 'GLOBAL') {
      setPkgSyncMinutes(tierDefaults.autoSyncIntervalMinutes);
      setPkgDailyBypassLimit(tierDefaults.dailyManualBypassLimit);
      setPkgMaxStaffUsers(defaultMaxUsers);
      setPkgAllowDriveVault(nextTierMods.google_drive_vault !== false);
      setPkgOriginalPricePkr(defaultOrigPrice);
      setPkgSpecialOfferActive(Boolean(tierDefaults.isSpecialOfferActive));
      setPkgSpecialOfferPricePkr(
        typeof tierDefaults.specialOfferPricePkr === 'number'
          ? tierDefaults.specialOfferPricePkr
          : defaultOrigPrice
      );
      setPkgSpecialOfferLabel(tierDefaults.specialOfferLabel || 'Special Offer');
    } else {
      const shopOvr = moduleConfig.shopPackageOverrides?.[selectedShopForModules];
      if (shopOvr && shopOvr.packageType === tier) {
        setPkgSyncMinutes(shopOvr.autoSyncIntervalMinutes ?? tierDefaults.autoSyncIntervalMinutes);
        setPkgDailyBypassLimit(shopOvr.dailyManualBypassLimit ?? tierDefaults.dailyManualBypassLimit);
        setPkgMaxStaffUsers(shopOvr.maxStaffUsers ?? defaultMaxUsers);
        setPkgAllowDriveVault(shopOvr.allowGoogleDriveVault ?? (nextTierMods.google_drive_vault !== false));
        setPkgOriginalPricePkr(shopOvr.originalPricePkr ?? defaultOrigPrice);
        setPkgSpecialOfferActive(shopOvr.isSpecialOfferActive ?? Boolean(tierDefaults.isSpecialOfferActive));
        setPkgSpecialOfferPricePkr(
          shopOvr.specialOfferPricePkr ?? tierDefaults.specialOfferPricePkr ?? defaultOrigPrice
        );
        setPkgSpecialOfferLabel(shopOvr.specialOfferLabel || tierDefaults.specialOfferLabel || 'Special Offer');
      } else {
        setPkgSyncMinutes(tierDefaults.autoSyncIntervalMinutes);
        setPkgDailyBypassLimit(tierDefaults.dailyManualBypassLimit);
        setPkgMaxStaffUsers(defaultMaxUsers);
        setPkgAllowDriveVault(nextTierMods.google_drive_vault !== false);
        setPkgOriginalPricePkr(defaultOrigPrice);
        setPkgSpecialOfferActive(Boolean(tierDefaults.isSpecialOfferActive));
        setPkgSpecialOfferPricePkr(
          typeof tierDefaults.specialOfferPricePkr === 'number'
            ? tierDefaults.specialOfferPricePkr
            : defaultOrigPrice
        );
        setPkgSpecialOfferLabel(tierDefaults.specialOfferLabel || 'Special Offer');
      }
      if (tier === 'free') {
        setPkgExpiresAt('');
        setPkgDurationPreset('free');
        setPkgIsTrial(false);
      } else if (!pkgExpiresAt) {
        const baseStart = pkgActivatedAt || getTodayLocalDateKey();
        const computed = computePackageExpiryDate(baseStart, '1m');
        setPkgActivatedAt(baseStart);
        setPkgExpiresAt(computed.expiresAt);
        setPkgDurationPreset('1m');
        setPkgIsTrial(false);
      }
    }
  };

  const handleSavePackageAndSyncPolicy = async () => {
    if (isSavingPkgPolicy) return;
    setIsSavingPkgPolicy(true);
    setPkgSaveFeedback(null);
    try {
      const mergedPkgMods = {
        ...pkgModulesMap,
        google_drive_vault: pkgAllowDriveVault
      };
      const matchedPreset = PACKAGE_DURATION_PRESETS.find(p => p.value === pkgDurationPreset);
      const resolvedDurationLabel =
        selectedPackageTier === 'free'
          ? 'Free Plan'
          : pkgDurationPreset === 'manual'
          ? pkgIsTrial
            ? 'Trial (Manual Date)'
            : 'Manual Date'
          : matchedPreset?.label || (pkgIsTrial ? 'Trial (7 Days)' : '1 Month');

      const savePromise = superAdminService.saveShopPackageAndSyncPolicy(selectedShopForModules, {
        packageType: selectedPackageTier,
        autoSyncIntervalMinutes: pkgSyncMinutes,
        dailyManualBypassLimit: pkgDailyBypassLimit,
        maxStaffUsers: pkgMaxStaffUsers,
        allowGoogleDriveVault: pkgAllowDriveVault,
        packageModules: mergedPkgMods,
        originalPricePkr: pkgOriginalPricePkr,
        isSpecialOfferActive: pkgSpecialOfferActive,
        specialOfferPricePkr: pkgSpecialOfferPricePkr,
        specialOfferLabel: pkgSpecialOfferLabel,
        packageActivatedAt: selectedShopForModules === 'GLOBAL' ? undefined : pkgActivatedAt || getTodayLocalDateKey(),
        packageExpiresAt:
          selectedShopForModules === 'GLOBAL' || selectedPackageTier === 'free'
            ? ''
            : pkgExpiresAt,
        packageDurationPreset: selectedPackageTier === 'free' ? 'free' : pkgDurationPreset,
        packageDurationLabel: resolvedDurationLabel,
        packageIsTrial: selectedPackageTier !== 'free' && pkgIsTrial,
        updatedBy: currentUser?.email || MASTER_EMAIL
      });
      // Absolute 15s UI safety cap so the Save button can NEVER stay stuck on "Saving Policy..."
      const ok = await Promise.race<boolean>([
        savePromise,
        new Promise<boolean>(resolve => setTimeout(() => resolve(false), 15000))
      ]);
      const latestCfg = superAdminService.getModuleControlConfig();
      setModuleConfig(latestCfg);
      setBypassRefreshTick(t => t + 1);
      if (!ok) {
        pendingCloudConfigRef.current = latestCfg;
        setHasUnsyncedCloudChanges(true);
      } else {
        pendingCloudConfigRef.current = null;
        setHasUnsyncedCloudChanges(false);
      }
      const priceSummary =
        pkgSpecialOfferActive && pkgSpecialOfferPricePkr < pkgOriginalPricePkr
          ? `Special Offer PKR ${pkgSpecialOfferPricePkr.toLocaleString()} (was PKR ${pkgOriginalPricePkr.toLocaleString()})`
          : `PKR ${pkgOriginalPricePkr.toLocaleString()}`;
      const successText =
        selectedShopForModules === 'GLOBAL'
          ? `✓ ${selectedPackageTier.toUpperCase()} Package Defaults (${priceSummary} · Max ${pkgMaxStaffUsers} Users) saved & live-synced!`
          : `✓ Store updated to ${selectedPackageTier.toUpperCase()} (${priceSummary} · Max ${pkgMaxStaffUsers} Users · ${pkgSyncMinutes}m Timer · ${pkgDailyBypassLimit} Bypass)!`;
      const errorText = !isFirebaseMasterVerified
        ? '⚠️ Saved locally, but Cloud Sync needs Master Google Auth — tap "Verify Cloud Auth" below to sync live across all devices!'
        : '⚠️ Saved locally, but Cloud sync timed out. Check internet and tap Save again.';
      setPkgSaveFeedback({ ok, text: ok ? successText : errorText });
      showCloudSaveResult(ok, successText);
      if (ok) {
        setTimeout(() => setPkgSaveFeedback(null), 5000);
      }
    } catch (err) {
      console.error('handleSavePackageAndSyncPolicy error:', err);
      setPkgSaveFeedback({
        ok: false,
        text: '⚠️ Could not sync to Cloud. Please check internet and try again.'
      });
      showCloudSaveResult(false, '');
    } finally {
      setIsSavingPkgPolicy(false);
    }
  };

  const handleResetShopTodayBypassCounter = async (shopIdToReset: string) => {
    const ok = await superAdminService.resetShopDailyBypassCounter(shopIdToReset);
    setBypassRefreshTick(t => t + 1);
    showCloudSaveResult(
      ok,
      `✓ Shared Daily Manual Bypass Counter reset to Full (${pkgDailyBypassLimit}/${pkgDailyBypassLimit} Remaining) for all users of this shop!`,
      false
    );
  };

  useEffect(() => {
    setShopStaffPermConfig(superAdminService.getShopStaffPermissions(targetShopIdForStaffPerms));
    superAdminService.syncShopStaffPermissionsFromCloud(targetShopIdForStaffPerms).then(cloudCfg => {
      if (cloudCfg) setShopStaffPermConfig(cloudCfg);
    });
  }, [targetShopIdForStaffPerms]);

  // Diagnostics State
  const [diagResults, setDiagResults] = useState<ModuleHealthTestResult[]>([]);
  const [isRunningDiag, setIsRunningDiag] = useState<boolean>(false);

  // Change Secret Key Form
  const [newSecretKey, setNewSecretKey] = useState<string>('');
  const [secretUpdateMsg, setSecretUpdateMsg] = useState<string | null>(null);

  // Store Inspection & Password Reset Modals
  const [inspectShop, setInspectShop] = useState<TenantShopInfo | null>(null);
  const [inspectReminderTitle, setInspectReminderTitle] = useState<string>('Package & Account Reminder');
  const [inspectReminderMessage, setInspectReminderMessage] = useState<string>('');
  const [isSendingInspectReminder, setIsSendingInspectReminder] = useState<boolean>(false);
  const [inspectReminderFeedback, setInspectReminderFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [resetPassShop, setResetPassShop] = useState<TenantShopInfo | null>(null);
  const [newOwnerPassword, setNewOwnerPassword] = useState<string>('');
  const [lastSavedPassword, setLastSavedPassword] = useState<string>('');
  const [copiedResetCreds, setCopiedResetCreds] = useState<boolean>(false);
  const [resetPassFeedback, setResetPassFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isResettingPass, setIsResettingPass] = useState<boolean>(false);
  const [resetWaLang, setResetWaLang] = useState<'roman' | 'urdu'>('roman');
  const [resetPassStatus, setResetPassStatus] = useState<{
    loading: boolean;
    hasPassword: boolean;
    encryptionMethod: 'PBKDF2-SHA256' | 'Not Configured';
    lastUpdatedAt: string | null;
    googleVerified: boolean;
  }>({
    loading: false,
    hasPassword: false,
    encryptionMethod: 'Not Configured',
    lastUpdatedAt: null,
    googleVerified: false
  });

  useEffect(() => {
    if (!resetPassShop) return;
    let active = true;
    setResetPassStatus({
      loading: true,
      hasPassword: false,
      encryptionMethod: 'Not Configured',
      lastUpdatedAt: null,
      googleVerified: false
    });
    superAdminService
      .getShopPasswordSecurityStatus(resetPassShop.id, resetPassShop.owner_email)
      .then(status => {
        if (active) {
          setResetPassStatus({ loading: false, ...status });
        }
      })
      .catch(() => {
        if (active) {
          setResetPassStatus(prev => ({ ...prev, loading: false }));
        }
      });
    return () => {
      active = false;
    };
  }, [resetPassShop?.id, resetPassShop?.owner_email]);

  // Super Admin Customer WhatsApp Templates Modal State
  const [waTemplateShop, setWaTemplateShop] = useState<TenantShopInfo | null>(null);
  const [waTemplates, setWaTemplates] = useState<SuperAdminWhatsAppTemplate[]>(() =>
    loadSavedWhatsAppTemplates()
  );
  const [selectedWaTemplateId, setSelectedWaTemplateId] = useState<string>('tpl_welcome');
  const [editingWaTemplateId, setEditingWaTemplateId] = useState<string | null>(null);
  const [editWaTitle, setEditWaTitle] = useState<string>('');
  const [editWaMessage, setEditWaMessage] = useState<string>('');
  const [showCreateWaTemplate, setShowCreateWaTemplate] = useState<boolean>(false);
  const [newWaTitle, setNewWaTitle] = useState<string>('');
  const [newWaMessage, setNewWaMessage] = useState<string>('');
  const [waTemplateNotice, setWaTemplateNotice] = useState<string | null>(null);

  const persistWhatsAppTemplates = (next: SuperAdminWhatsAppTemplate[]) => {
    setWaTemplates(next);
    try {
      localStorage.setItem(SA_WHATSAPP_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const openWhatsAppTemplatesForShop = (shop: TenantShopInfo) => {
    setWaTemplateShop(shop);
    setSelectedWaTemplateId(waTemplates[0]?.id || 'tpl_welcome');
    setEditingWaTemplateId(null);
    setShowCreateWaTemplate(false);
    setWaTemplateNotice(null);
  };

  const renderWhatsAppTemplateText = (rawTemplate: string, shop: TenantShopInfo): string => {
    const sub = superAdminService.getShopPackageSubscriptionStatus(shop.id);
    const pkgLabel =
      sub.configuredPackageType === 'pro'
        ? 'PRO'
        : sub.configuredPackageType === 'basic'
        ? 'BASIC'
        : 'FREE';
    const expiryLabel =
      sub.expiresAt && sub.formattedExpiresAt
        ? sub.formattedExpiresAt
        : sub.configuredPackageType === 'free'
        ? 'Free Plan'
        : 'jald';
    const ownerLabel = (shop.owner_name || shop.shop_name || 'Customer').trim();
    const shopLabel = (shop.shop_name || 'NH POS Shop').trim();

    return rawTemplate
      .replace(/\{owner_name\}/gi, ownerLabel)
      .replace(/\{shop_name\}/gi, shopLabel)
      .replace(/\{package_name\}/gi, pkgLabel)
      .replace(/\{expiry_date\}/gi, expiryLabel);
  };

  const handleStartEditWaTemplate = (tpl: SuperAdminWhatsAppTemplate) => {
    setShowCreateWaTemplate(false);
    setEditingWaTemplateId(tpl.id);
    setEditWaTitle(tpl.title);
    setEditWaMessage(tpl.message);
    setWaTemplateNotice(null);
  };

  const handleSaveEditWaTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWaTemplateId) return;
    const cleanTitle = editWaTitle.trim();
    const cleanMsg = editWaMessage.trim();
    if (!cleanTitle || !cleanMsg) return;
    const next = waTemplates.map(t =>
      t.id === editingWaTemplateId ? { ...t, title: cleanTitle, message: cleanMsg } : t
    );
    persistWhatsAppTemplates(next);
    setEditingWaTemplateId(null);
    setWaTemplateNotice('✅ Template update aur save ho gaya!');
    setTimeout(() => setWaTemplateNotice(null), 3000);
  };

  const handleResetBuiltInWaTemplate = (tplId: string) => {
    const def = DEFAULT_SA_WHATSAPP_TEMPLATES.find(d => d.id === tplId);
    if (!def) return;
    const next = waTemplates.map(t => (t.id === tplId ? { ...def } : t));
    persistWhatsAppTemplates(next);
    if (editingWaTemplateId === tplId) {
      setEditWaTitle(def.title);
      setEditWaMessage(def.message);
    }
    setWaTemplateNotice('↺ Default template restore ho gaya.');
    setTimeout(() => setWaTemplateNotice(null), 2500);
  };

  const handleCreateNewWaTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newWaTitle.trim();
    const cleanMsg = newWaMessage.trim();
    if (!cleanTitle || !cleanMsg) return;
    const created: SuperAdminWhatsAppTemplate = {
      id: `tpl_custom_${Date.now()}`,
      title: cleanTitle,
      message: cleanMsg,
      isBuiltIn: false
    };
    const next = [...waTemplates, created];
    persistWhatsAppTemplates(next);
    setSelectedWaTemplateId(created.id);
    setNewWaTitle('');
    setNewWaMessage('');
    setShowCreateWaTemplate(false);
    setWaTemplateNotice('✅ Naya WhatsApp template save ho gaya!');
    setTimeout(() => setWaTemplateNotice(null), 3000);
  };

  const handleDeleteCustomWaTemplate = (tplId: string) => {
    const next = waTemplates.filter(t => t.id !== tplId || t.isBuiltIn);
    persistWhatsAppTemplates(next);
    if (selectedWaTemplateId === tplId) {
      setSelectedWaTemplateId(next[0]?.id || 'tpl_welcome');
    }
    if (editingWaTemplateId === tplId) {
      setEditingWaTemplateId(null);
    }
    setWaTemplateNotice('🗑️ Custom template delete ho gaya.');
    setTimeout(() => setWaTemplateNotice(null), 2500);
  };

  useEffect(() => {
    setInspectReminderTitle('Package & Account Reminder');
    setInspectReminderMessage('');
    setInspectReminderFeedback(null);
  }, [inspectShop?.id]);

  const formatWhatsAppNumber = (rawPhone?: string): string => {
    const digits = String(rawPhone || '').replace(/[^0-9]/g, '');
    if (!digits || digits.length < 10) return '';
    if (digits.startsWith('00')) return digits.slice(2);
    if (digits.startsWith('0')) return `92${digits.slice(1)}`;
    if (digits.length === 10 && digits.startsWith('3')) return `92${digits}`;
    return digits;
  };

  const handleSendInspectReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectShop) return;
    setInspectReminderFeedback(null);

    if (!isFirebaseMasterVerified) {
      setInspectReminderFeedback({
        type: 'error',
        text: 'Pehle "Verify Master Gmail" par click karein taake app reminder notification bheja ja sake.'
      });
      return;
    }

    const cleanTitle = inspectReminderTitle.trim() || 'Reminder';
    const cleanBody = inspectReminderMessage.trim();
    if (!cleanBody) {
      setInspectReminderFeedback({
        type: 'error',
        text: 'Please write a reminder message first.'
      });
      return;
    }

    setIsSendingInspectReminder(true);
    try {
      const res = await sendSuperAdminPushBroadcast({
        title: cleanTitle,
        body: cleanBody,
        eventTag: 'Reminder',
        targetType: 'SPECIFIC_SHOP',
        targetShopId: inspectShop.id,
        targetShopName: inspectShop.shop_name,
        targetRole: 'all',
        senderEmail: currentUser?.email || MASTER_EMAIL,
        senderName: currentUser?.name || 'Super Admin'
      });

      if (!res.success) {
        setInspectReminderFeedback({
          type: 'error',
          text: res.error || 'Reminder message bhejne mein masla aaya.'
        });
        return;
      }

      setInspectReminderMessage('');
      setInspectReminderFeedback({
        type: 'success',
        text: `Reminder message "${inspectShop.shop_name}" ko bhej diya gaya hai!`
      });
    } finally {
      setIsSendingInspectReminder(false);
    }
  };

  // Load Data on Mount
  const loadData = async () => {
    setIsLoading(true);
    try {
      const [fetchedShops, syncedConfig] = await Promise.all([
        superAdminService.fetchAllShops(),
        superAdminService.syncModuleControlFromCloud()
      ]);
      setShops(fetchedShops);
      setModuleConfig(syncedConfig);

      const logs = await superAdminService.fetchLiveAuditLogs(fetchedShops);
      setAuditLogs(logs);

      const computed = superAdminService.computePlatformMetrics(fetchedShops, logs);
      setMetrics(computed);
    } catch (err) {
      console.error('Error loading Super Admin data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setIsRunningDiag(true);
    try {
      const results = await superAdminService.runComprehensiveDiagnostics();
      setDiagResults(results);
    } catch (err) {
      console.error('Diagnostics error:', err);
    } finally {
      setIsRunningDiag(false);
    }
  };

  const isAuthorizedSuperAdmin = Boolean(
    currentUser &&
    currentUser.role === 'super_admin' &&
    superAdminService.isMasterAdminEmail(currentUser.email)
  );

  useEffect(() => {
    if (!isAuthorizedSuperAdmin) {
      setActiveView('dashboard');
      return;
    }
    loadData();
    handleRunDiagnostics();
  }, [isAuthorizedSuperAdmin]);

  const getShopCreatedTimestamp = (shop: TenantShopInfo): number => {
    const raw: unknown = shop.created_at;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return raw > 1e12 ? raw : raw * 1000;
    }
    if (raw && typeof raw === 'object') {
      const obj = raw as { seconds?: number; toMillis?: () => number; toDate?: () => Date };
      if (typeof obj.toMillis === 'function') {
        const ms = obj.toMillis();
        if (Number.isFinite(ms)) return ms;
      }
      if (typeof obj.toDate === 'function') {
        const ms = obj.toDate().getTime();
        if (Number.isFinite(ms)) return ms;
      }
      if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
        return obj.seconds * 1000;
      }
    }
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = Date.parse(raw);
      if (!Number.isNaN(parsed)) return parsed;
    }
    const idMatch = shop.id?.match(/(\d{13})/);
    if (idMatch) {
      const ts = Number(idMatch[1]);
      if (Number.isFinite(ts) && ts > 1500000000000) return ts;
    }
    return 0;
  };

  // Filtered & Sorted Shops (Default: New to Old — newest accounts on top)
  const filteredShops = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;

    let minCreatedMs: number | null = null;
    let maxCreatedMs: number | null = null;

    if (shopDateRange === '7d') {
      minCreatedMs = now - 7 * DAY_MS;
    } else if (shopDateRange === '15d') {
      minCreatedMs = now - 15 * DAY_MS;
    } else if (shopDateRange === '30d') {
      minCreatedMs = now - 30 * DAY_MS;
    } else if (shopDateRange === '3m') {
      const d = new Date(now);
      d.setMonth(d.getMonth() - 3);
      minCreatedMs = d.getTime();
    } else if (shopDateRange === '6m') {
      const d = new Date(now);
      d.setMonth(d.getMonth() - 6);
      minCreatedMs = d.getTime();
    } else if (shopDateRange === '1y') {
      const d = new Date(now);
      d.setFullYear(d.getFullYear() - 1);
      minCreatedMs = d.getTime();
    } else if (shopDateRange === 'custom') {
      if (shopCustomFrom) {
        const fromMs = new Date(`${shopCustomFrom}T00:00:00`).getTime();
        if (!Number.isNaN(fromMs)) minCreatedMs = fromMs;
      }
      if (shopCustomTo) {
        const toMs = new Date(`${shopCustomTo}T23:59:59.999`).getTime();
        if (!Number.isNaN(toMs)) maxCreatedMs = toMs;
      }
    }

    const filtered = shops.filter(s => {
      if (term) {
        const matchesText =
          s.shop_name.toLowerCase().includes(term) ||
          s.owner_name.toLowerCase().includes(term) ||
          s.owner_email.toLowerCase().includes(term) ||
          s.id.toLowerCase().includes(term) ||
          (s.province || '').toLowerCase().includes(term) ||
          (s.district || '').toLowerCase().includes(term) ||
          (s.city || '').toLowerCase().includes(term);
        if (!matchesText) return false;
      }

      if (minCreatedMs !== null || maxCreatedMs !== null) {
        const createdTs = getShopCreatedTimestamp(s);
        if (createdTs <= 0) return false;
        if (minCreatedMs !== null && createdTs < minCreatedMs) return false;
        if (maxCreatedMs !== null && createdTs > maxCreatedMs) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const ta = getShopCreatedTimestamp(a);
      const tb = getShopCreatedTimestamp(b);
      if (ta !== tb) {
        return shopSortOrder === 'new_to_old' ? tb - ta : ta - tb;
      }
      return shopSortOrder === 'new_to_old'
        ? (b.id || '').localeCompare(a.id || '')
        : (a.id || '').localeCompare(b.id || '');
    });
  }, [shops, searchTerm, shopSortOrder, shopDateRange, shopCustomFrom, shopCustomTo]);

  // Filtered Audit Logs
  const filteredLogs = useMemo(() => {
    return auditLogs.filter(log => {
      const matchesSeverity = selectedSeverity === 'all' || log.severity === selectedSeverity;
      const matchesSearch =
        !searchTerm.trim() ||
        log.shop_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.user_name.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesSeverity && matchesSearch;
    });
  }, [auditLogs, selectedSeverity, searchTerm]);

  // Compute Per-Shop & Combined Usage Reports (Daily, Weekly, Monthly, Yearly)
  const shopUsageRows = useMemo<ShopUsageReportRow[]>(() => {
    return shops.map(s => buildShopUsageReportRow(s, s.usage_telemetry));
  }, [shops, isLoading, activeTab]);

  const combinedUsageReport = useMemo<ShopUsageReportRow>(() => {
    return combineShopUsageReports(shopUsageRows);
  }, [shopUsageRows]);

  const activeUsageReport = useMemo<ShopUsageReportRow>(() => {
    if (selectedUsageShopId === 'ALL_SHOPS') return combinedUsageReport;
    return shopUsageRows.find(r => r.shopId === selectedUsageShopId) || combinedUsageReport;
  }, [selectedUsageShopId, shopUsageRows, combinedUsageReport]);

  if (!isAuthorizedSuperAdmin) {
    return null;
  }

  const handleSaveCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calibrateModalShop) return;
    setIsSavingCalibration(true);
    try {
      await superAdminService.calibrateShopUsage(calibrateModalShop.shopId, {
        netlifyWebRequests: calWebReq !== '' ? Number(calWebReq) : undefined,
        netlifyFunctionCalls: calFnReq !== '' ? Number(calFnReq) : undefined,
        netlifyBandwidthMB: calBwMb !== '' ? Number(calBwMb) : undefined,
        firebaseReads: calFbReads !== '' ? Number(calFbReads) : undefined,
        firebaseWrites: calFbWrites !== '' ? Number(calFbWrites) : undefined
      });
      await loadData();
      setCalibrateModalShop(null);
      setModuleSaveBanner(`✓ Usage counters calibrated & synced for ${calibrateModalShop.shopName}!`);
      setTimeout(() => setModuleSaveBanner(null), 3500);
    } finally {
      setIsSavingCalibration(false);
    }
  };

  const showCloudSaveResult = (ok: boolean, successMsg: string, requireMasterAuthHint = true) => {
    if (ok) {
      setModuleSaveStatus('synced');
      setModuleSaveBanner(successMsg);
    } else {
      setModuleSaveStatus('error');
      setModuleSaveBanner(
        requireMasterAuthHint && !isFirebaseMasterVerified
          ? '⚠️ Cloud Sync Failed: Master Google Auth verify karein (upar "Verify Cloud Auth" button dabayein) taake dusre devices par foran sync ho!'
          : '⚠️ Cloud Firestore sync failed! Internet aur Master Google login check karein.'
      );
    }
    setTimeout(() => setModuleSaveBanner(null), 4000);
  };

  // Toggle Store Status (Unlocked / Locked)
  const handleToggleStatus = async (shop: TenantShopInfo) => {
    const nextStatus = !shop.is_active;
    const success = await superAdminService.setShopStatus(shop.id, nextStatus);
    if (success) {
      setShops(prev => prev.map(s => (s.id === shop.id ? { ...s, is_active: nextStatus } : s)));
      setModuleConfig(superAdminService.getModuleControlConfig());
      showCloudSaveResult(
        true,
        nextStatus
          ? `🔓 ${shop.shop_name} UNLOCKED (Active) — Real-time synced!`
          : `🔒 ${shop.shop_name} SUSPENDED — Real-time synced!`
      );
    } else {
      showCloudSaveResult(false, '', false);
    }
  };

  // Toggle Module Lock / Unlock Globally or Per-Shop
  const handleToggleModule = async (moduleId: ControllableModuleId, forceGlobal = false) => {
    const updated: PlatformModuleControlConfig = {
      ...moduleConfig,
      globalModules: { ...moduleConfig.globalModules },
      shopOverrides: { ...moduleConfig.shopOverrides },
      updatedBy: currentUser?.email || MASTER_EMAIL
    };

    const isGlobalTarget = forceGlobal || selectedShopForModules === 'GLOBAL';
    if (isGlobalTarget) {
      const nextGlobalState = !(updated.globalModules[moduleId] !== false);
      updated.globalModules[moduleId] = nextGlobalState;
      // Clear stale per-shop overrides for this module so Global Lock/Unlock applies to ALL stores immediately
      Object.keys(updated.shopOverrides).forEach(sId => {
        if (updated.shopOverrides[sId] && moduleId in updated.shopOverrides[sId]) {
          const nextShopMap = { ...updated.shopOverrides[sId] };
          delete nextShopMap[moduleId];
          if (Object.keys(nextShopMap).length === 0) {
            delete updated.shopOverrides[sId];
          } else {
            updated.shopOverrides[sId] = nextShopMap;
          }
        }
      });
    } else {
      const shopOverrides = { ...(updated.shopOverrides[selectedShopForModules] || {}) };
      const currentEffective =
        typeof shopOverrides[moduleId] === 'boolean'
          ? shopOverrides[moduleId]!
          : updated.globalModules[moduleId] !== false;
      shopOverrides[moduleId] = !currentEffective;
      updated.shopOverrides[selectedShopForModules] = shopOverrides;
    }

    setModuleConfig(updated);
    const saved = await superAdminService.saveModuleControlConfig(updated);
    if (!saved) {
      pendingCloudConfigRef.current = updated;
      setHasUnsyncedCloudChanges(true);
    } else {
      pendingCloudConfigRef.current = null;
      setHasUnsyncedCloudChanges(false);
    }
    showCloudSaveResult(saved, '✓ Permission Lock / Unlock status saved and synced across all devices!');
  };

  // Toggle Platform Feature Permission Lock / Unlock
  const handleTogglePermission = async (
    permKey: keyof PlatformModuleControlConfig['featurePermissions']
  ) => {
    const updated: PlatformModuleControlConfig = {
      ...moduleConfig,
      featurePermissions: {
        ...moduleConfig.featurePermissions,
        [permKey]: !moduleConfig.featurePermissions[permKey]
      },
      updatedBy: currentUser?.email || MASTER_EMAIL
    };
    setModuleConfig(updated);
    const saved = await superAdminService.saveModuleControlConfig(updated);
    if (!saved) {
      pendingCloudConfigRef.current = updated;
      setHasUnsyncedCloudChanges(true);
    } else {
      pendingCloudConfigRef.current = null;
      setHasUnsyncedCloudChanges(false);
    }
    showCloudSaveResult(saved, '✓ Platform security & feature Lock / Unlock synced to all devices!');
  };

  // Toggle Store Manager / Cashier / Salesman Module Lock/Unlock from Super Admin
  const handleToggleShopStaffRoleModule = async (moduleId: ControllableModuleId) => {
    const currentRoleTarget = shopStaffPermConfig.rolePermissions[selectedStaffRoleTarget] || {
      modules: {},
      actions: {}
    };
    const isCurrentlyUnlocked = currentRoleTarget.modules?.[moduleId] !== false;
    const updated: ShopStaffPermissionsConfig = {
      ...shopStaffPermConfig,
      rolePermissions: {
        ...shopStaffPermConfig.rolePermissions,
        [selectedStaffRoleTarget]: {
          ...currentRoleTarget,
          modules: {
            ...(currentRoleTarget.modules || {}),
            [moduleId]: !isCurrentlyUnlocked
          }
        }
      },
      updatedBy: currentUser?.email || MASTER_EMAIL
    };
    setShopStaffPermConfig(updated);
    const saved = await superAdminService.saveShopStaffPermissions(targetShopIdForStaffPerms, updated);
    showCloudSaveResult(
      saved,
      `✓ ${selectedStaffRoleTarget.toUpperCase()} module (${moduleId}) ${
        !isCurrentlyUnlocked ? 'UNLOCKED 🔓' : 'LOCKED 🔒'
      }!`,
      false
    );
  };

  // Toggle Store Manager / Cashier / Salesman Action Lock/Unlock from Super Admin
  const handleToggleShopStaffRoleAction = async (actionId: StaffPermissionActionId) => {
    const currentRoleTarget = shopStaffPermConfig.rolePermissions[selectedStaffRoleTarget] || {
      modules: {},
      actions: {}
    };
    const isCurrentlyUnlocked = currentRoleTarget.actions?.[actionId] !== false;
    const updated: ShopStaffPermissionsConfig = {
      ...shopStaffPermConfig,
      rolePermissions: {
        ...shopStaffPermConfig.rolePermissions,
        [selectedStaffRoleTarget]: {
          ...currentRoleTarget,
          actions: {
            ...(currentRoleTarget.actions || {}),
            [actionId]: !isCurrentlyUnlocked
          }
        }
      },
      updatedBy: currentUser?.email || MASTER_EMAIL
    };
    setShopStaffPermConfig(updated);
    const saved = await superAdminService.saveShopStaffPermissions(targetShopIdForStaffPerms, updated);
    showCloudSaveResult(
      saved,
      `✓ ${selectedStaffRoleTarget.toUpperCase()} action (${actionId}) ${
        !isCurrentlyUnlocked ? 'UNLOCKED 🔓' : 'LOCKED 🔒'
      }!`,
      false
    );
  };

  // Update Global Data Update Delay Time (in milliseconds, default 1000ms = 1.0s)
  const handleUpdateDelayTime = async (delayMs: number) => {
    const clampedMs = Math.max(0, Math.min(15000, Math.round(delayMs)));
    const updated: PlatformModuleControlConfig = {
      ...moduleConfig,
      featurePermissions: {
        ...moduleConfig.featurePermissions,
        dataUpdateDelayMs: clampedMs
      },
      updatedBy: currentUser?.email || MASTER_EMAIL
    };
    setModuleConfig(updated);
    const saved = await superAdminService.setDataUpdateDelayMs(clampedMs);
    if (!saved) {
      pendingCloudConfigRef.current = updated;
      setHasUnsyncedCloudChanges(true);
    } else {
      pendingCloudConfigRef.current = null;
      setHasUnsyncedCloudChanges(false);
    }
    showCloudSaveResult(
      saved,
      `✓ Data Update Delay Time set to ${(clampedMs / 1000).toFixed(1)} sec (${clampedMs} ms) for ALL accounts!`
    );
  };

  // Unlock All / Lock All Modules
  const handleEnableAllModules = async (forceGlobal = false) => {
    const updated: PlatformModuleControlConfig = {
      ...moduleConfig,
      globalModules: { ...moduleConfig.globalModules },
      shopOverrides: { ...moduleConfig.shopOverrides },
      updatedBy: currentUser?.email || MASTER_EMAIL
    };
    if (forceGlobal || selectedShopForModules === 'GLOBAL') {
      ALL_CONTROLLABLE_MODULES.forEach(m => {
        updated.globalModules[m.id] = true;
      });
      updated.shopOverrides = {};
    } else {
      const shopOverrides = { ...(updated.shopOverrides[selectedShopForModules] || {}) };
      ALL_CONTROLLABLE_MODULES.forEach(m => {
        shopOverrides[m.id] = true;
      });
      updated.shopOverrides[selectedShopForModules] = shopOverrides;
    }
    setModuleConfig(updated);
    const saved = await superAdminService.saveModuleControlConfig(updated);
    if (!saved) {
      pendingCloudConfigRef.current = updated;
      setHasUnsyncedCloudChanges(true);
    } else {
      pendingCloudConfigRef.current = null;
      setHasUnsyncedCloudChanges(false);
    }
    showCloudSaveResult(saved, '✓ All modules UNLOCKED (🔓)!');
  };

  const handleLockAllModules = async () => {
    const updated: PlatformModuleControlConfig = {
      ...moduleConfig,
      globalModules: { ...moduleConfig.globalModules },
      shopOverrides: { ...moduleConfig.shopOverrides },
      updatedBy: currentUser?.email || MASTER_EMAIL
    };
    if (selectedShopForModules === 'GLOBAL') {
      ALL_CONTROLLABLE_MODULES.forEach(m => {
        updated.globalModules[m.id] = false;
      });
      updated.shopOverrides = {};
    } else {
      const shopOverrides = { ...(updated.shopOverrides[selectedShopForModules] || {}) };
      ALL_CONTROLLABLE_MODULES.forEach(m => {
        shopOverrides[m.id] = false;
      });
      updated.shopOverrides[selectedShopForModules] = shopOverrides;
    }
    setModuleConfig(updated);
    const saved = await superAdminService.saveModuleControlConfig(updated);
    if (!saved) {
      pendingCloudConfigRef.current = updated;
      setHasUnsyncedCloudChanges(true);
    } else {
      pendingCloudConfigRef.current = null;
      setHasUnsyncedCloudChanges(false);
    }
    showCloudSaveResult(saved, '🔒 All controllable modules LOCKED (Visible with Lock icon)!');
  };

  const generateTempStorePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
    const bytes = new Uint8Array(10);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += chars[bytes[i] % chars.length];
    }
    setNewOwnerPassword(out);
  };

  // Reset Store Owner Password
  const handleResetOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassShop) return;
    const targetPassword = newOwnerPassword.trim();
    setIsResettingPass(true);
    setResetPassFeedback(null);
    setCopiedResetCreds(false);
    const res = await superAdminService.resetShopOwnerPassword(
      resetPassShop.id,
      resetPassShop.owner_email,
      targetPassword
    );
    setIsResettingPass(false);
    if (res.success) {
      setLastSavedPassword(targetPassword);
      setResetPassStatus(prev => ({
        ...prev,
        loading: false,
        hasPassword: true,
        encryptionMethod: 'PBKDF2-SHA256',
        lastUpdatedAt: new Date().toISOString()
      }));
      setResetPassFeedback({
        type: 'success',
        text: `✓ New temporary password saved securely (PBKDF2-SHA256) for ${resetPassShop.shop_name}. Ab neeche WhatsApp button se store user ko bhej dein.`
      });
    } else {
      setResetPassFeedback({
        type: 'error',
        text: res.error || 'Failed to reset password.'
      });
    }
  };

  // Change Secret Key
  const handleUpdateSecretKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSecretKey.length < 6) {
      setSecretUpdateMsg('Secret key must be at least 6 characters.');
      return;
    }
    const ok = await superAdminService.setMasterSecretKey(newSecretKey);
    if (ok) {
      setSecretUpdateMsg('✓ Master Secret Key updated on Netlify Server Core & Local Vault!');
      setNewSecretKey('');
      setTimeout(() => setSecretUpdateMsg(null), 3500);
    }
  };

  const handleLogoutMaster = () => {
    superAdminService.logoutSession();
    setActiveView('dashboard');
  };

  const activeSectionTitleMap: Record<SuperAdminSectionTab, string> = {
    overview: 'Executive Overview',
    shops: 'All Stores & Users',
    user_activity: 'User Activity & Sessions',
    quota: 'Quota & Usage (99%)',
    modules: 'Packages & Permissions',
    push: 'Geo Push & Popup Ads',
    video_guide: 'Video Guide Manager',
    packages_info: 'Packages Information',
    ai_bot_learning: 'AI Bot Learning & Teach',
    billing_health: 'Payments & Store Health',
    deleted_entries: '90-Day Deleted Archive',
    diagnostics: 'System & Diagnostics',
    analytics: 'Global Audit Logs',
    security: 'Master Security & Maintenance'
  };

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-5 pb-16 animate-in fade-in duration-150">
      {/* Executive SaaS Top Bar (Breadcrumb + Primary Actions) */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="hover:text-slate-900 font-medium cursor-pointer whitespace-nowrap"
            >
              Super Admin
            </button>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 truncate">
              {activeSectionTitleMap[activeTab]}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 truncate">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              {activeSectionTitleMap[activeTab]}
            </h1>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline font-mono text-[11px] text-slate-500 truncate">
              {currentUser?.email || MASTER_EMAIL}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Refresh All Store Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Switch to Normal Shop Admin View"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Normal Admin</span>
          </button>

          <button
            type="button"
            onClick={handleLogoutMaster}
            className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Lock & Exit Master Portal"
          >
            <Power className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lock Master</span>
          </button>
        </div>
      </div>

      {/* Mobile Compact Horizontal Section Switcher (Desktop uses Dedicated Left Super Admin Sidebar) */}
      <div className="md:hidden flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
        {(
          [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'shops', label: `Stores (${shops.length})`, icon: Building2 },
            { id: 'user_activity', label: 'User Activity', icon: Clock },
            { id: 'modules', label: 'Packages', icon: Lock },
            { id: 'billing_health', label: 'Payments & Health', icon: HeartPulse },
            { id: 'quota', label: 'Quota', icon: Activity },
            { id: 'push', label: 'Push & Ads', icon: Bell },
            { id: 'video_guide', label: 'Video Guide', icon: Video },
            { id: 'packages_info', label: 'Packages Info', icon: Package },
            { id: 'ai_bot_learning', label: 'AI Bot Learn', icon: Bot },
            { id: 'deleted_entries', label: `Deleted (${deletedEntriesCount})`, icon: Trash2 },
            { id: 'analytics', label: 'Audit Logs', icon: Radio },
            { id: 'diagnostics', label: 'Diagnostics', icon: Cpu },
            { id: 'security', label: 'Security', icon: KeyRound }
          ] as Array<{
            id: SuperAdminSectionTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }>
        ).map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* TAB 0: EXECUTIVE OVERVIEW DASHBOARD (MRR, PACKAGES, NEW/OLD, ACTIVE/IDLE) */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <SuperAdminOverviewDashboard
          shops={shops}
          shopUsageRows={shopUsageRows}
          combinedUsage={combinedUsageReport}
          moduleConfig={moduleConfig}
          auditLogs={auditLogs}
          deletedEntriesCount={deletedEntriesCount}
          isMaintenanceMode={isMaintenanceMode}
          onNavigateTab={tab => setActiveTab(tab)}
          onOpenStoreWithFilter={range => {
            setShopDateRange(range);
            setShopSortOrder('new_to_old');
            setActiveTab('shops');
          }}
          onOpenWhatsAppForShop={shop => openWhatsAppTemplatesForShop(shop)}
          onInspectShop={shop => setInspectShop(shop)}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 1: SHOP & MULTI-USER CONTROLS + DASHBOARD QUICK LOCK/UNLOCK           */}
      {/* ========================================================================= */}
      {activeTab === 'shops' && (
        <div className="space-y-4">
          {!isFirebaseMasterVerified && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black">Cloud Sync Verification Required (Master Google Auth)</div>
                  <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                    Email/Password login ke baad Lock/Unlock sab devices par live sync karne ke liye 1 baar Master Gmail verify karein.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleVerifyMasterGoogleCloudAuth}
                disabled={isVerifyingCloudAuth}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-black shrink-0 cursor-pointer transition-all shadow-xs"
              >
                {isVerifyingCloudAuth ? 'Verifying...' : '🔐 Verify Cloud Auth (Google)'}
              </button>
            </div>
          )}

          {moduleSaveBanner && (
            <div
              className={`p-3 text-white rounded-2xl text-xs font-bold flex items-center justify-between shadow-md animate-in fade-in ${
                moduleSaveStatus === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
              }`}
            >
              <span>{moduleSaveBanner}</span>
              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-mono shrink-0 ml-2">
                {moduleSaveStatus === 'error' ? 'SYNC FAILED' : 'LIVE SYNCED'}
              </span>
            </div>
          )}

          {/* Super Admin Dashboard Quick Permissions Lock / Unlock Matrix */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-indigo-600" />
                  <span>Super Admin Dashboard — Quick Permissions (Lock / Unlock)</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  کسی بھی آپشن کو یہاں سے براہِ راست لاک (🔒 Locked) یا ان لاک (🔓 Unlocked) کریں۔ لاک ہونے پر آپشن نظر آئے گا مگر اس پر لاک لگا ہوگا۔
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleEnableAllModules(true)}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock All</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('modules')}
                  className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Full Permissions Tab</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {ALL_CONTROLLABLE_MODULES.map(mod => {
                const isUnlocked = moduleConfig.globalModules[mod.id] !== false;
                return (
                  <div
                    key={mod.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-all min-w-0 ${
                      isUnlocked
                        ? 'bg-slate-50/70 border-slate-200/90'
                        : 'bg-rose-50/50 border-rose-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-slate-900 truncate flex items-center gap-1">
                        {isUnlocked ? (
                          <Unlock className="w-3 h-3 text-emerald-600 shrink-0" />
                        ) : (
                          <Lock className="w-3 h-3 text-rose-600 shrink-0" />
                        )}
                        <span className="truncate">{mod.label}</span>
                      </div>
                      <span className="text-[10px] font-bold text-indigo-600 block truncate">
                        {mod.urduLabel}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleModule(mod.id, true)}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black flex items-center gap-1 shrink-0 transition-all cursor-pointer border ${
                        isUnlocked
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-xs'
                      }`}
                    >
                      {isUnlocked ? (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Customer Live Demo Store Manager (Global Cloud Master Snapshot & 30-Min Auto-Reset) */}
          <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 text-white rounded-2xl p-4 sm:p-5 border border-indigo-500/30 shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                    🧪 Live Demo Manager
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      demoTemplateMeta.hasCustomTemplate
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                    }`}
                  >
                    {demoTemplateMeta.hasCustomTemplate
                      ? `☁️ Published Live (${getTotalDemoRecordCount(demoTemplateMeta.counts)} records)`
                      : '📦 Empty — Ready for Your Demo Data'}
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-black text-white mt-1.5">
                  Customer Demo Store — Global Cloud Data &amp; {demoTemplateMeta.resetIntervalMinutes}-Min Auto-Reset
                </h2>
                <p className="text-[11px] text-indigo-200 mt-0.5 leading-relaxed">
                  Jo data aap ek baar Demo Editor mein save &amp; publish karenge wohi tamam customers ko show hoga, aur har{' '}
                  <strong className="text-amber-300">{demoTemplateMeta.resetIntervalMinutes} minutes</strong> baad customer ka demo khud-ba-khud aap ke saved data par reset ho jayega.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => enterSuperAdminDemoEditor()}
                  className="px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Open Demo Store (Edit &amp; Save Data)</span>
                </button>
                <button
                  type="button"
                  onClick={refreshCloudDemoMeta}
                  disabled={isLoadingDemoMeta}
                  className="px-3 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/15 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                  title="Refresh live cloud demo status"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDemoMeta ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Live Cloud Snapshot Record Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center">
              {[
                { label: 'Daily Cash', value: demoTemplateMeta.counts.daily },
                { label: 'Back Cash', value: demoTemplateMeta.counts.backCash },
                { label: 'EasyLoad Days', value: demoTemplateMeta.counts.easyloadDays },
                { label: 'Wholesalers', value: demoTemplateMeta.counts.wholesalers },
                { label: 'Customers', value: demoTemplateMeta.counts.customers },
                { label: 'Items / Bottles', value: demoTemplateMeta.counts.bottles },
                { label: 'Stock Logs', value: demoTemplateMeta.counts.stockTx }
              ].map(item => (
                <div
                  key={item.label}
                  className="bg-white/5 border border-white/10 rounded-xl px-2.5 py-2"
                >
                  <div className="text-base font-black text-white font-mono">{item.value}</div>
                  <div className="text-[10px] font-bold text-indigo-200 truncate">{item.label}</div>
                </div>
              ))}
            </div>

            {/* Timer Setting, Last Published Info & Clear Control */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-indigo-200">
                <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Auto-Reset Timer (min):</span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={demoResetMinsInput}
                  onChange={e => setDemoResetMinsInput(Number(e.target.value))}
                  className="w-16 px-2 py-1 bg-slate-950/70 border border-indigo-400/40 rounded-lg text-xs font-mono font-bold text-white text-center focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  disabled={isUpdatingDemoTimer}
                  onClick={handleSaveDemoResetTimer}
                  className="px-2.5 py-1 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white rounded-lg text-[11px] font-black cursor-pointer transition-colors"
                >
                  {isUpdatingDemoTimer ? 'Saving...' : 'Save Timer'}
                </button>
                {demoTemplateMeta.updatedAt && (
                  <span className="text-[10px] text-slate-300 font-mono">
                    | Last Published: {new Date(demoTemplateMeta.updatedAt).toLocaleString()}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {!confirmClearDemo ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearDemo(true)}
                    className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Clear Cloud Demo Data
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 bg-rose-950/70 border border-rose-400/40 rounded-lg px-2.5 py-1">
                    <span className="text-[10px] font-bold text-rose-100">Confirm clear all demo records?</span>
                    <button
                      type="button"
                      disabled={isClearingDemoCloud}
                      onClick={handleClearCloudDemoData}
                      className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-[10px] font-black cursor-pointer"
                    >
                      {isClearingDemoCloud ? 'Clearing...' : 'Yes, Clear'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearDemo(false)}
                      className="px-2 py-0.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-[10px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            {demoManagerFeedback && (
              <div
                className={`px-3 py-2 rounded-xl text-[11px] font-bold flex flex-wrap items-center justify-between gap-2 ${
                  demoManagerFeedback.ok
                    ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                    : 'bg-rose-500/20 border border-rose-400/40 text-rose-200'
                }`}
              >
                <span>{demoManagerFeedback.text}</span>
                {demoManagerFeedback.needsGoogleAuth && (
                  <button
                    type="button"
                    disabled={isVerifyingCloudAuth}
                    onClick={handleVerifyMasterGoogleCloudAuth}
                    className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg font-black text-[10px] cursor-pointer"
                  >
                    {isVerifyingCloudAuth ? 'Verifying...' : '🔐 Verify Cloud Auth (Google)'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Metrics, Search & Created-Date Filters Header */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    placeholder="Search store name, owner, email, or ID..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-2.5 text-xs font-semibold text-slate-600 w-full sm:w-auto justify-end">
                {(shopDateRange !== 'all' || searchTerm.trim()) && (
                  <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[11px]">
                    Showing: <b className="font-mono">{filteredShops.length}</b> / {shops.length}
                  </span>
                )}
                <span>
                  Total Stores: <b className="text-slate-900 font-mono">{shops.length}</b>
                </span>
                <span>·</span>
                <span>
                  Unlocked: <b className="text-emerald-600 font-mono">{shops.filter(s => s.is_active).length}</b>
                </span>
                <span>·</span>
                <span>
                  Locked: <b className="text-rose-600 font-mono">{shops.filter(s => !s.is_active).length}</b>
                </span>
              </div>
            </div>

            {/* Sort Order (New → Old / Old → New) & Created Date Range Filters */}
            <div className="pt-2.5 border-t border-slate-100 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Sort Order Toggle */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Sort:</span>
                  <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShopSortOrder('new_to_old')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        shopSortOrder === 'new_to_old'
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      New → Old
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopSortOrder('old_to_new')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        shopSortOrder === 'old_to_new'
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Old → New
                    </button>
                  </div>
                </div>

                {/* Created Date Presets */}
                <div className="flex items-center gap-1 flex-wrap">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: '7d', label: 'Last 7d' },
                      { id: '15d', label: 'Last 15d' },
                      { id: '30d', label: 'Last 30d' },
                      { id: '3m', label: 'Last 3m' },
                      { id: '6m', label: 'Last 6m' },
                      { id: '1y', label: 'Last 1y' },
                      { id: 'custom', label: 'Custom Range' }
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setShopDateRange(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        shopDateRange === opt.id
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Date Range Pickers */}
              {shopDateRange === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold text-slate-600">From:</label>
                    <input
                      type="date"
                      value={shopCustomFrom}
                      onChange={e => setShopCustomFrom(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold text-slate-600">To:</label>
                    <input
                      type="date"
                      value={shopCustomTo}
                      onChange={e => setShopCustomTo(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  {(shopCustomFrom || shopCustomTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setShopCustomFrom('');
                        setShopCustomTo('');
                      }}
                      className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Clear Dates
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* High-Density Shops Grid */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Store Profile</th>
                    <th className="py-3 px-4">Owner &amp; Email</th>
                    <th className="py-3 px-4">
                      <div>
                        {hostingMode === 'firebase_only'
                          ? 'Live Usage Power (Firebase Only)'
                          : 'Live Usage Power (Netlify 24h + Firebase)'}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[9px] font-bold normal-case tracking-normal">
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <span className="w-2 h-2 rounded-full bg-slate-400" />
                          Not Use
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          Normal
                        </span>
                        <span className="inline-flex items-center gap-1 text-orange-700">
                          <span className="w-2 h-2 rounded-full bg-orange-500" />
                          High
                        </span>
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <span className="w-2 h-2 rounded-full bg-red-600" />
                          Heavy
                        </span>
                      </div>
                    </th>
                    <th className="py-3 px-4 text-center">Store Access (Lock/Unlock)</th>
                    <th className="py-3 px-4 text-right">Master Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredShops.length > 0 ? (
                    filteredShops.map(shop => {
                      const uRow = shopUsageRows.find(r => r.shopId === shop.id);
                      const dUsage = uRow?.last24h || uRow?.daily;
                      const wUsage = uRow?.weekly;
                      const createdTs = getShopCreatedTimestamp(shop);
                      const createdLabel = createdTs
                        ? new Date(createdTs).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })
                        : '';
                      return (
                        <tr key={shop.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 text-sm">{shop.shop_name}</div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>ID: {shop.id.slice(0, 18)}</span>
                              {createdLabel && <span className="text-slate-500 font-semibold">· 📅 {createdLabel}</span>}
                              {shop.phone &&
                                (formatWhatsAppNumber(shop.phone) ? (
                                  <button
                                    type="button"
                                    onClick={() => openWhatsAppTemplatesForShop(shop)}
                                    title="WhatsApp Templates Kholein"
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold cursor-pointer transition-colors"
                                  >
                                    <MessageCircle className="w-2.5 h-2.5 shrink-0" />
                                    <span>{shop.phone}</span>
                                  </button>
                                ) : (
                                  <span>· 📞 {shop.phone}</span>
                                ))}
                            </div>
                            {formatShopLocationLine(shop) && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                <MapPin className="w-2.5 h-2.5 shrink-0" />
                                <span>{formatShopLocationLine(shop)}</span>
                              </div>
                            )}
                            {(() => {
                              const bStatus = superAdminService.getShopDailyBypassStatus(shop.id);
                              const pkgBadgeColor =
                                bStatus.packageType === 'pro'
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : bStatus.packageType === 'basic'
                                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                  : 'bg-slate-100 text-slate-700 border-slate-300';
                              return (
                                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                                  <span className={`px-2 py-0.5 rounded-md border uppercase ${pkgBadgeColor}`}>
                                    📦 {bStatus.packageType}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200 font-mono">
                                    ⏱️ Auto: {bStatus.autoSyncIntervalMinutes}m (Unlimited)
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 font-mono">
                                    🔄 Bypass: {bStatus.remainingCount}/{bStatus.dailyLimit} Rem
                                  </span>
                                </div>
                              );
                            })()}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-800">{shop.owner_name}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {shop.owner_email || 'No email provided'}
                            </div>
                          </td>

                          <td className="py-3 px-4 min-w-[265px]">
                            {(() => {
                              const netlifyReq = dUsage?.netlifyTotalRequests || 0;
                              const dailyReads = uRow?.daily.firebaseReads || 0;
                              const dailyWrites =
                                (uRow?.daily.firebaseWrites || 0) + (uRow?.daily.firebaseDeletes || 0);
                              const netlifyPower = getUsagePowerMeta(netlifyReq, 'netlify');
                              const readsPower = getUsagePowerMeta(dailyReads, 'reads');
                              const writesPower = getUsagePowerMeta(dailyWrites, 'writes');
                              const topPower = [netlifyPower, readsPower, writesPower].reduce((max, cur) =>
                                cur.rank > max.rank ? cur : max
                              );

                              const rows = [
                                {
                                  key: 'netlify',
                                  label: hostingMode === 'firebase_only' ? 'FB Host' : 'Netlify',
                                  value: `${netlifyReq.toLocaleString()} req`,
                                  meta: netlifyPower
                                },
                                {
                                  key: 'reads',
                                  label: 'Daily R',
                                  value: dailyReads.toLocaleString(),
                                  meta: readsPower
                                },
                                {
                                  key: 'writes',
                                  label: 'Daily W',
                                  value: dailyWrites.toLocaleString(),
                                  meta: writesPower
                                }
                              ];

                              return (
                                <div className="space-y-1.5">
                                  {/* Top Overall Power Level Header */}
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wide ${topPower.badgeClass}`}
                                    >
                                      <Zap className="w-2.5 h-2.5 shrink-0" />
                                      <span>{topPower.label}</span>
                                    </span>
                                    <span className="text-[9px] font-mono font-bold text-slate-500">
                                      {dUsage?.netlifyBandwidthMB || 0} MB · 7d:{' '}
                                      {(wUsage?.firebaseReads || 0) >= 1000
                                        ? `${((wUsage?.firebaseReads || 0) / 1000).toFixed(1)}K`
                                        : wUsage?.firebaseReads || 0}
                                      R / {(wUsage?.firebaseWrites || 0) + (wUsage?.firebaseDeletes || 0)}W
                                    </span>
                                  </div>

                                  {/* 3 Power-Type Meter Bars (Netlify, Daily Reads, Daily Writes) */}
                                  <div className="space-y-1">
                                    {rows.map(item => (
                                      <div
                                        key={item.key}
                                        className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg border ${item.meta.rowClass}`}
                                      >
                                        <span className="text-[10px] font-bold text-slate-600 w-12 shrink-0">
                                          {item.label}
                                        </span>
                                        <UsagePowerBattery meta={item.meta} segments={5} size="sm" />
                                        <span
                                          className={`text-[10px] font-mono font-black tabular-nums text-right min-w-[56px] ${item.meta.valueTextClass}`}
                                        >
                                          {item.value}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase tracking-tight shrink-0 min-w-[44px] text-center ${item.meta.badgeClass}`}
                                        >
                                          {item.meta.shortLabel}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })()}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(shop)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[10px] font-black border transition-all cursor-pointer ${
                                shop.is_active
                                  ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700 shadow-xs'
                                  : 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700 shadow-xs'
                              }`}
                              title="Click to Lock or Unlock store access"
                            >
                              {shop.is_active ? (
                                <>
                                  <Unlock className="w-3 h-3" />
                                  <span>Unlocked</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3" />
                                  <span>Locked</span>
                                </>
                              )}
                            </button>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUsageShopId(shop.id);
                                  setActiveTab('quota');
                                }}
                                className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                title="View Daily / Weekly / Monthly / Yearly Quota & Usage Report"
                              >
                                <Activity className="w-3.5 h-3.5" />
                                <span className="hidden md:inline">Usage Report</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedShopForModules(shop.id);
                                  setActiveTab('modules');
                                }}
                                className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                title="Lock / Unlock Permissions for this Shop"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span className="hidden md:inline">Permissions</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void enterStoreAsSuperAdmin(shop)}
                                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 shadow-xs cursor-pointer"
                                title="Enter Store directly in safe Read-Only mode (Changes OFF by default)"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                <span>Enter Store</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setResetPassShop(shop);
                                  setNewOwnerPassword('');
                                  setResetPassFeedback(null);
                                }}
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                title="Reset Store Owner Password"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span className="hidden md:inline">Reset Pass</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setInspectShop(shop)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                title="Inspect Store Metadata"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Details</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => superAdminService.exportShopBackup(shop.id, shop.shop_name)}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                title="Download complete JSON backup for this store"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Backup</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No stores found matching your search term.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1B: NETLIFY & FIREBASE QUOTA & USAGE TRACKING CENTER (99% CONSOLE)    */}
      {/* ========================================================================= */}
      {activeTab === 'quota' && (() => {
        const periodData = activeUsageReport[usagePeriod];
        const dailyData = activeUsageReport.daily;
        const last24hData = activeUsageReport.last24h;
        const weeklyData = activeUsageReport.weekly;
        const monthlyData = activeUsageReport.monthly;
        const resetCountdown = getQuotaResetCountdown();
        const isFirebaseOnly = hostingMode === 'firebase_only';

        // OFFICIAL RESET CYCLES:
        // 1. Firebase Reads & Writes ALWAYS reset DAILY (Every 24 Hours: 50,000 Reads/Day, 20,000 Writes/Day)
        //    When viewing weekly/monthly/yearly tabs, we also show cumulative capacity while highlighting the Daily 24h Reset Quota.
        const periodMultiplier =
          usagePeriod === 'daily'
            ? 1
            : usagePeriod === 'weekly'
              ? 7
              : usagePeriod === 'monthly'
                ? 30
                : 365;

        const fbDailyReadLimit = FIREBASE_FREE_LIMITS.dailyReads; // 50,000 / day
        const fbDailyWriteLimit = FIREBASE_FREE_LIMITS.dailyWrites; // 20,000 / day
        const fbPeriodReadLimit = FIREBASE_FREE_LIMITS.dailyReads * periodMultiplier;
        const fbPeriodWriteLimit = FIREBASE_FREE_LIMITS.dailyWrites * periodMultiplier;

        // 2. Netlify Requests, Function Calls & Bandwidth ALWAYS reset MONTHLY (1st of every month: 300k Req / 125k Fn / 100 GB)
        //    In 'firebase_only' mode, uses Firebase Hosting (10 GB/month) & Cloud Functions (125k/month) monthly limits.
        const monthlyWebReqLimit = NETLIFY_FREE_LIMITS.monthlyWebRequestsEstimate; // 300,000 / month
        const monthlyFnLimit = isFirebaseOnly
          ? FIREBASE_FREE_LIMITS.firebaseCloudFunctionsMonthlyCalls
          : NETLIFY_FREE_LIMITS.monthlyFunctionCalls; // 125,000 / month
        const monthlyBwLimitMB = isFirebaseOnly
          ? FIREBASE_FREE_LIMITS.firebaseHostingMonthlyBandwidthMB
          : NETLIFY_FREE_LIMITS.monthlyBandwidthMB; // 102,400 MB (100 GB) or 10,240 MB (10 GB)

        const dailyWritesAndDeletes = dailyData.firebaseWrites + dailyData.firebaseDeletes;
        const totalWritesAndDeletes = periodData.firebaseWrites + periodData.firebaseDeletes;

        // Daily Firebase Quota Percentages (Resets Every 24h)
        const fbDailyReadPct = Math.min(100, Number(((dailyData.firebaseReads / fbDailyReadLimit) * 100).toFixed(2)));
        const fbDailyWritePct = Math.min(100, Number(((dailyWritesAndDeletes / fbDailyWriteLimit) * 100).toFixed(2)));

        // Monthly Hosting/Netlify Quota Percentages (Resets Monthly on 1st)
        const monthlyWebReqPct = Math.min(100, Number(((monthlyData.netlifyTotalRequests / monthlyWebReqLimit) * 100).toFixed(2)));
        const monthlyFnPct = Math.min(100, Number(((monthlyData.netlifyFunctionCalls / monthlyFnLimit) * 100).toFixed(2)));
        const monthlyBwPct = Math.min(100, Number(((monthlyData.netlifyBandwidthMB / monthlyBwLimitMB) * 100).toFixed(3)));

        // 7-Day Firebase Console Summary (e.g. 1.6K Reads +128.1%, 66 Writes +13.8%)
        const sevenDayTrend = activeUsageReport.sevenDayTrend || [];
        const thisWeekTotalReads = weeklyData.firebaseReads;
        const lastWeekTotalReads = Math.max(
          1,
          sevenDayTrend.reduce((acc, d) => acc + d.lastWeekReads, 0)
        );
        const readsWoWPct = Number((((thisWeekTotalReads - lastWeekTotalReads) / lastWeekTotalReads) * 100).toFixed(1));

        const thisWeekTotalWrites = weeklyData.firebaseWrites + weeklyData.firebaseDeletes;
        const lastWeekTotalWrites = Math.max(
          1,
          sevenDayTrend.reduce((acc, d) => acc + d.lastWeekWrites, 0)
        );
        const writesWoWPct = Number((((thisWeekTotalWrites - lastWeekTotalWrites) / lastWeekTotalWrites) * 100).toFixed(1));

        const formatted7dReads =
          thisWeekTotalReads >= 1000
            ? `${(thisWeekTotalReads / 1000).toFixed(1)}K`
            : thisWeekTotalReads.toLocaleString();

        // 24-Hour Hourly Timeline for Netlify / Web Console Chart
        const hourly24h = activeUsageReport.hourlyTimeline24h || [];
        const maxHourlyReq = Math.max(100, ...hourly24h.map(h => h.netlifyTotalRequests));
        const maxHourlyBw = Math.max(6, ...hourly24h.map(h => h.netlifyBandwidthMB));
        const maxHourlyDur = Math.max(5, ...hourly24h.map(h => h.durationP50Sec));

        const max7dReadsPoint = Math.max(
          2000,
          ...sevenDayTrend.map(d => Math.max(d.thisWeekReads, d.lastWeekReads))
        );
        const max7dWritesPoint = Math.max(
          100,
          ...sevenDayTrend.map(d => Math.max(d.thisWeekWrites, d.lastWeekWrites))
        );

        // Smart capacity calculation: How many shops can run on Free Tier based on average shop usage
        const activeShopCount = Math.max(1, shops.length);
        const avgDailyReadsPerShop = Math.max(25, Math.round(combinedUsageReport.daily.firebaseReads / activeShopCount) || 230);
        const avgDailyWritesPerShop = Math.max(8, Math.round((combinedUsageReport.daily.firebaseWrites + combinedUsageReport.daily.firebaseDeletes) / activeShopCount) || 15);
        const avgDailyReqPerShop = Math.max(50, Math.round(combinedUsageReport.last24h.netlifyTotalRequests / activeShopCount) || 587);

        const maxShopsByFbReads = Math.floor(FIREBASE_FREE_LIMITS.dailyReads / avgDailyReadsPerShop);
        const maxShopsByFbWrites = Math.floor(FIREBASE_FREE_LIMITS.dailyWrites / avgDailyWritesPerShop);
        const maxShopsByNetlify = Math.floor(monthlyWebReqLimit / (avgDailyReqPerShop * 30));
        const safeFreePlanShopsCapacity = Math.max(16, Math.min(maxShopsByFbReads, maxShopsByFbWrites, Math.max(16, maxShopsByNetlify)));

        const handleSelectHostingMode = (mode: PlatformHostingMode) => {
          setPlatformHostingMode(mode);
          setHostingModeState(mode);
          setModuleSaveStatus('synced');
          setModuleSaveBanner(
            mode === 'netlify_firebase'
              ? '✓ Active Architecture Mode: Netlify + Firebase (Hybrid Mode) — Netlify Monthly Quota + Firebase Daily Quota active!'
              : '✓ Active Architecture Mode: Only Firebase (Single Provider Mode) — Pure Firebase Hosting, Functions & Firestore Quota active!'
          );
          setTimeout(() => setModuleSaveBanner(null), 4000);
        };

        return (
          <div className="space-y-4">
            {moduleSaveBanner && (
              <div className="p-3 bg-emerald-600 text-white rounded-2xl text-xs font-bold flex items-center justify-between shadow-md animate-in fade-in">
                <span>{moduleSaveBanner}</span>
                <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-mono">ACTIVE</span>
              </div>
            )}

            {/* Top Control Header: Architecture Mode Switcher + Shop Selector + Period Selector */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 sm:p-5 border border-indigo-500/30 shadow-lg space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase">
                      99% Real Console Similarity
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[10px] font-black uppercase">
                      {isFirebaseOnly ? '🔥 Mode: Only Firebase (Single)' : '⚡ Mode: Netlify + Firebase (Hybrid)'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] font-black uppercase">
                      FB Daily Reset · {isFirebaseOnly ? 'FB Hosting' : 'Netlify'} Monthly Reset
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-black tracking-tight mt-1">
                    {isFirebaseOnly
                      ? 'Firebase Complete Quota & Usage Console (Firestore + Hosting + Functions — 99% Match)'
                      : 'Netlify & Firebase Live Console Replica & Quota Tracker (99% Similarity)'}
                  </h2>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    اب آپ کو الگ سے Netlify یا Firebase کھولنے کی ضرورت نہیں—یہاں گھنٹہ وار (Hourly) ٹائم لائن، 7 دن کا گراف، ڈیلی Firebase ری سیٹ اور منتھلی Netlify ری سیٹ خودکار محفوظ ہوتا ہے۔
                  </p>
                </div>

                {/* Shop Selector Dropdown */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto min-w-0">
                  <div className="bg-white/10 border border-white/20 rounded-xl px-3 py-1.5 w-full sm:w-64 max-w-full min-w-0">
                    <label className="block text-[9px] uppercase font-bold text-indigo-200">
                      Select Target Shop (دکان منتخب کریں)
                    </label>
                    <select
                      value={selectedUsageShopId}
                      onChange={e => setSelectedUsageShopId(e.target.value)}
                      className="w-full max-w-full min-w-0 truncate bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer pr-4 mt-0.5"
                    >
                      <option value="ALL_SHOPS" className="text-slate-900 font-bold">
                        🌍 All Shops Combined ({shops.length} Stores Total)
                      </option>
                      {shops.map(s => (
                        <option key={s.id} value={s.id} className="text-slate-900">
                          🏪 {s.shop_name} ({s.owner_name})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Architecture / Hosting Provider Mode Selector (Netlify + Firebase vs Only Firebase) */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black text-white flex items-center gap-1.5">
                    <span>⚙️ System Architecture &amp; Quota Mode (مستقبل کے لیے پلیٹ فارم سلیکٹر)</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    منتخب کریں کہ سسٹم اس وقت <b>Netlify + Firebase (Mix)</b> پر چل رہا ہے یا مستقبل میں <b>Only Firebase (Single)</b> پر—سسٹم اسی حساب سے ڈیٹا اور کوٹہ ہینڈل کرے گا۔
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSelectHostingMode('netlify_firebase')}
                    className={`px-3.5 py-2 rounded-xl text-left border transition-all cursor-pointer ${
                      hostingMode === 'netlify_firebase'
                        ? 'bg-sky-500 text-white border-sky-300 shadow-md shadow-sky-500/25'
                        : 'bg-slate-900/60 hover:bg-slate-800 text-slate-300 border-white/10'
                    }`}
                  >
                    <div className="font-black text-xs flex items-center justify-between gap-2">
                      <span>⚡ Netlify + Firebase (Mix)</span>
                      {hostingMode === 'netlify_firebase' && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/25 font-mono">ACTIVE</span>
                      )}
                    </div>
                    <span className="text-[10px] block opacity-85 mt-0.5">
                      Netlify Monthly (100GB/300k) + Firebase Daily (50k/20k)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectHostingMode('firebase_only')}
                    className={`px-3.5 py-2 rounded-xl text-left border transition-all cursor-pointer ${
                      hostingMode === 'firebase_only'
                        ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-md shadow-amber-500/25'
                        : 'bg-slate-900/60 hover:bg-slate-800 text-slate-300 border-white/10'
                    }`}
                  >
                    <div className="font-black text-xs flex items-center justify-between gap-2">
                      <span>🔥 Only Firebase (Single)</span>
                      {hostingMode === 'firebase_only' && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/20 text-white font-mono">ACTIVE</span>
                      )}
                    </div>
                    <span className="text-[10px] block opacity-85 mt-0.5">
                      Pure Firebase Hosting + Cloud Functions + Firestore
                    </span>
                  </button>
                </div>
              </div>

              {/* Official Reset Cycle Status Bar + 4 Period Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full sm:w-auto flex-1 max-w-2xl">
                  {[
                    { id: 'daily' as const, label: 'Daily / 24h (آج)', sub: 'FB Daily Reset View' },
                    { id: 'weekly' as const, label: 'Weekly (7 Days)', sub: 'FB 7d Console View' },
                    { id: 'monthly' as const, label: 'Monthly (30 Days)', sub: 'Netlify Monthly Quota' },
                    { id: 'yearly' as const, label: 'Yearly (365 Days)', sub: 'Annual Archive' }
                  ].map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setUsagePeriod(p.id)}
                      className={`py-2 px-3 rounded-xl text-left transition-all cursor-pointer border ${
                        usagePeriod === p.id
                          ? 'bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-500/25'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
                      }`}
                    >
                      <span className="font-black text-xs block">{p.label}</span>
                      <span className={`text-[10px] block ${usagePeriod === p.id ? 'text-emerald-100' : 'text-slate-400'}`}>
                        {p.sub}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-1.5 text-right">
                    <span className="text-[9px] font-bold text-amber-300 uppercase block">
                      Firebase Daily Reset (ہر 24 گھنٹے بعد)
                    </span>
                    <span className="font-mono font-black text-xs text-white">
                      ⏳ {resetCountdown.firebaseResetInLabel} (50k R / 20k W)
                    </span>
                  </div>
                  <div className="bg-sky-500/15 border border-sky-400/30 rounded-xl px-3 py-1.5 text-right">
                    <span className="text-[9px] font-bold text-sky-300 uppercase block">
                      {isFirebaseOnly ? 'FB Hosting Monthly Reset' : 'Netlify Monthly Reset (ہر مہینے)'}
                    </span>
                    <span className="font-mono font-black text-xs text-white">
                      📅 {resetCountdown.netlifyResetInDays}d left (Resets {resetCountdown.netlifyNextResetDate})
                    </span>
                  </div>
                  <div className="bg-emerald-500/15 border border-emerald-400/30 rounded-xl px-3 py-1.5 text-right">
                    <span className="text-[9px] font-bold text-emerald-300 uppercase block">
                      Free Tier Store Capacity
                    </span>
                    <span className="font-mono font-black text-xs text-white">
                      ~{safeFreePlanShopsCapacity} Active Shops Free
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* 4 OFFICIAL QUOTA CARDS (FIREBASE = DAILY RESET | NETLIFY = MONTHLY RESET) */}
            {/* ========================================================================= */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Card 1: Netlify / Web Requests (Monthly Reset + 24h Console Window) */}
              {(() => {
                const isAllShops = selectedUsageShopId === 'ALL_SHOPS';
                const netlifyCardPower = getUsagePowerMeta(last24hData.netlifyTotalRequests, 'netlify', {
                  combined: isAllShops
                });
                return (
                  <div className={`bg-white rounded-2xl p-4 border shadow-xs space-y-2.5 ${netlifyCardPower.rowClass}`}>
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                        {isFirebaseOnly ? 'FB Hosting & Fn Req' : 'Netlify Requests'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded border ${netlifyCardPower.badgeClass}`}
                      >
                        <Zap className="w-2.5 h-2.5" />
                        {netlifyCardPower.label}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-baseline justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            Last 24h Console Window
                          </span>
                          <div className={`text-2xl font-black font-mono ${netlifyCardPower.valueTextClass}`}>
                            {last24hData.netlifyTotalRequests.toLocaleString()}
                            <span className="text-xs font-bold ml-1 opacity-80">req</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            This Month Total
                          </span>
                          <div className="text-sm font-black font-mono text-sky-800">
                            {monthlyData.netlifyTotalRequests.toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 font-semibold mt-1">
                        24h Web/CDN: <b className="font-mono text-slate-800">{last24hData.netlifyWebRequests.toLocaleString()}</b> · Fn Calls:{' '}
                        <b className="font-mono text-sky-700">{last24hData.netlifyFunctionCalls.toLocaleString()}</b> · p50:{' '}
                        <b className="font-mono text-emerald-700">{last24hData.netlifyDurationP50Sec}s</b>
                      </p>
                    </div>
                    <UsagePowerBattery meta={netlifyCardPower} segments={10} size="md" />
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>Month Used: {monthlyWebReqPct}%</span>
                      <span>Resets ({resetCountdown.netlifyResetInDays}d) · {monthlyWebReqLimit.toLocaleString()}</span>
                    </div>
                  </div>
                );
              })()}

              {/* Card 2: Netlify / Hosting Bandwidth (Monthly Reset + 24h Console Window) */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                    {isFirebaseOnly ? 'FB Hosting Bandwidth' : 'Netlify Bandwidth'}
                  </span>
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                    Resets Monthly ({resetCountdown.netlifyResetInDays}d)
                  </span>
                </div>
                <div>
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        Last 24h Bandwidth
                      </span>
                      <div className="text-2xl font-black font-mono text-slate-900">
                        {last24hData.netlifyBandwidthMB >= 1024
                          ? `${(last24hData.netlifyBandwidthMB / 1024).toFixed(2)} GB`
                          : `${last24hData.netlifyBandwidthMB.toLocaleString()} MB`}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        This Month Total
                      </span>
                      <div className="text-sm font-black font-mono text-indigo-800">
                        {monthlyData.netlifyBandwidthMB.toLocaleString()} MB
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 font-semibold mt-1">
                    Errors (24h): <b className="font-mono text-amber-700">{last24hData.netlifyErrorRatePct}%</b> · Free Left:{' '}
                    <b className="font-mono text-emerald-700">{(100 - monthlyBwPct).toFixed(2)}%</b>
                  </p>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded-full transition-all"
                    style={{ width: `${Math.max(2, monthlyBwPct)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                  <span>Month Used: {monthlyBwPct}%</span>
                  <span>Month Limit: {(monthlyBwLimitMB / 1024).toFixed(0)} GB</span>
                </div>
              </div>

              {/* Card 3: Firebase Firestore Reads (DAILY 24H RESET + 7-Day Console Trend) */}
              {(() => {
                const isAllShops = selectedUsageShopId === 'ALL_SHOPS';
                const readsCardPower = getUsagePowerMeta(dailyData.firebaseReads, 'reads', {
                  combined: isAllShops
                });
                return (
                  <div className={`bg-white rounded-2xl p-4 border shadow-xs space-y-2.5 ${readsCardPower.rowClass}`}>
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        Firebase Reads
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded border ${readsCardPower.badgeClass}`}
                      >
                        <Zap className="w-2.5 h-2.5" />
                        {readsCardPower.label}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-baseline justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            {usagePeriod === 'daily' ? 'Today Daily Reads (24h)' : `7d Console / ${usagePeriod.toUpperCase()}`}
                          </span>
                          <div className={`text-2xl font-black font-mono ${readsCardPower.valueTextClass}`}>
                            {usagePeriod === 'daily'
                              ? dailyData.firebaseReads.toLocaleString()
                              : usagePeriod === 'weekly'
                                ? `${formatted7dReads} (${thisWeekTotalReads.toLocaleString()})`
                                : periodData.firebaseReads.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            7-Day Console
                          </span>
                          <div className="text-xs font-black font-mono text-emerald-800">
                            {formatted7dReads}{' '}
                            <span className="text-[10px] text-emerald-600">
                              ({readsWoWPct >= 0 ? `+${readsWoWPct}%` : `${readsWoWPct}%`})
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 font-semibold mt-1">
                        Today Left:{' '}
                        <b className="font-mono text-slate-800">
                          {Math.max(0, fbDailyReadLimit - dailyData.firebaseReads).toLocaleString()}
                        </b>{' '}
                        / {fbDailyReadLimit.toLocaleString()} daily limit
                      </p>
                    </div>
                    <UsagePowerBattery meta={readsCardPower} segments={10} size="md" />
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>Today Used: {fbDailyReadPct}%</span>
                      <span>Reset ({resetCountdown.firebaseResetInLabel}) · 50K/day</span>
                    </div>
                  </div>
                );
              })()}

              {/* Card 4: Firebase Firestore Writes & Deletes (DAILY 24H RESET + 7-Day Console Trend) */}
              {(() => {
                const isAllShops = selectedUsageShopId === 'ALL_SHOPS';
                const writesCardPower = getUsagePowerMeta(dailyWritesAndDeletes, 'writes', {
                  combined: isAllShops
                });
                return (
                  <div className={`bg-white rounded-2xl p-4 border shadow-xs space-y-2.5 ${writesCardPower.rowClass}`}>
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                        Firebase Writes
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded border ${writesCardPower.badgeClass}`}
                      >
                        <Zap className="w-2.5 h-2.5" />
                        {writesCardPower.label}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-baseline justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            {usagePeriod === 'daily' ? 'Today Daily Writes (24h)' : `7d Console / ${usagePeriod.toUpperCase()}`}
                          </span>
                          <div className={`text-2xl font-black font-mono ${writesCardPower.valueTextClass}`}>
                            {usagePeriod === 'daily'
                              ? dailyWritesAndDeletes.toLocaleString()
                              : totalWritesAndDeletes.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            7-Day Console
                          </span>
                          <div className="text-xs font-black font-mono text-amber-800">
                            {thisWeekTotalWrites.toLocaleString()}{' '}
                            <span className="text-[10px] text-amber-700">
                              ({writesWoWPct >= 0 ? `+${writesWoWPct}%` : `${writesWoWPct}%`})
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 font-semibold mt-1">
                        Today Writes: <b className="font-mono text-slate-800">{dailyData.firebaseWrites}</b> · Deletes:{' '}
                        <b className="font-mono text-rose-600">{dailyData.firebaseDeletes}</b> · Left:{' '}
                        <b className="font-mono text-slate-800">
                          {Math.max(0, fbDailyWriteLimit - dailyWritesAndDeletes).toLocaleString()}
                        </b>
                      </p>
                    </div>
                    <UsagePowerBattery meta={writesCardPower} segments={10} size="md" />
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>Today Used: {fbDailyWritePct}%</span>
                      <span>Reset ({resetCountdown.firebaseResetInLabel}) · 20K/day</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* ========================================================================= */}
            {/* REAL-TIME CONSOLE REPLICA DUAL PANEL (NETLIFY 24H + FIREBASE 7-DAY)       */}
            {/* ========================================================================= */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* PANEL 1: NETLIFY / WEB CONSOLE LAST 24 HOURS REPLICA (Status group / Bandwidth / Duration) */}
              <div className="bg-slate-950 text-white rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-lg space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <h3 className="font-black text-sm text-white">
                        {isFirebaseOnly
                          ? 'Firebase Hosting & Functions — Last 24h Hourly Timeline (UTC+5)'
                          : 'Netlify Web & Functions — Last 24h Console Replica (UTC+5)'}
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      کسی بھی گھنٹے کی بار پر ماؤس/ٹیپ کریں تاکہ اس وقت کی Requests، Bandwidth، Duration اور Firebase Reads/Writes دیکھ سکیں۔
                    </p>
                  </div>

                  {/* Sum by: Status group | Bandwidth | Duration (Exact Netlify Console Tabs) */}
                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 self-start sm:self-auto">
                    <span className="text-[10px] text-slate-400 px-1.5 font-semibold">Sum by</span>
                    {[
                      { id: 'status' as const, label: 'Status group' },
                      { id: 'bandwidth' as const, label: 'Bandwidth' },
                      { id: 'duration' as const, label: 'Duration' }
                    ].map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setNetlifyChartMetric(tab.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                          netlifyChartMetric === tab.id
                            ? 'bg-teal-500/20 text-teal-300 border border-teal-400/50'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Netlify Console Headline Metrics Row (587 requests | 10.3 MB Bandwidth | 0.28s Duration (p50) | 0.51% Errors) */}
                <div className="flex flex-wrap items-baseline justify-between gap-3 bg-slate-900/90 px-3.5 py-2.5 rounded-xl border border-slate-800/90">
                  <div className="flex flex-wrap items-baseline gap-4">
                    <div className="text-lg sm:text-xl font-black font-mono text-white">
                      {last24hData.netlifyTotalRequests.toLocaleString()} requests
                    </div>
                    {netlifyChartMetric === 'status' && (
                      <div className="text-xs font-mono font-bold text-amber-400 flex items-center gap-1">
                        <span>▲ {last24hData.netlifyErrorRatePct}%</span>
                        <span className="text-slate-400 font-normal">Errors</span>
                      </div>
                    )}
                    {netlifyChartMetric === 'bandwidth' && (
                      <div className="text-xs font-mono font-bold text-sky-400 flex items-center gap-1">
                        <span>⇅ {last24hData.netlifyBandwidthMB} MB</span>
                        <span className="text-slate-400 font-normal">Bandwidth</span>
                      </div>
                    )}
                    {netlifyChartMetric === 'duration' && (
                      <div className="text-xs font-mono font-bold text-indigo-300 flex items-center gap-1">
                        <span>🕒 {last24hData.netlifyDurationP50Sec}s</span>
                        <span className="text-slate-400 font-normal">Duration (p50)</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-400">
                    <span>⇅ <b className="text-sky-300">{last24hData.netlifyBandwidthMB} MB</b></span>
                    <span>🕒 <b className="text-indigo-300">{last24hData.netlifyDurationP50Sec}s p50</b></span>
                    <span>▲ <b className="text-amber-300">{last24hData.netlifyErrorRatePct}% Err</b></span>
                  </div>
                </div>

                {/* 24-Hour Interactive Bar Chart */}
                <div className="space-y-2">
                  <div className="flex items-end gap-1 h-36 pt-4 px-2 bg-slate-900/60 rounded-xl border border-slate-800/80 relative">
                    {/* Y-Axis Reference Label */}
                    <div className="absolute top-1.5 left-2.5 text-[9px] font-mono text-slate-500">
                      {netlifyChartMetric === 'status'
                        ? `Max: ${maxHourlyReq} req/hr`
                        : netlifyChartMetric === 'bandwidth'
                          ? `Max: ${maxHourlyBw.toFixed(1)} MB/hr`
                          : `Max: ${maxHourlyDur.toFixed(1)}s`}
                    </div>

                    {hourly24h.map(pt => {
                      const val =
                        netlifyChartMetric === 'status'
                          ? pt.netlifyTotalRequests
                          : netlifyChartMetric === 'bandwidth'
                            ? pt.netlifyBandwidthMB
                            : pt.durationP50Sec;
                      const maxVal =
                        netlifyChartMetric === 'status'
                          ? maxHourlyReq
                          : netlifyChartMetric === 'bandwidth'
                            ? maxHourlyBw
                            : maxHourlyDur;
                      const heightPct = Math.max(4, Math.min(100, Math.round((val / maxVal) * 100)));
                      const barColor =
                        netlifyChartMetric === 'status'
                          ? pt.netlifyTotalRequests >= 60
                            ? 'bg-emerald-400 hover:bg-emerald-300'
                            : 'bg-emerald-500/80 hover:bg-emerald-400'
                          : netlifyChartMetric === 'bandwidth'
                            ? pt.netlifyBandwidthMB >= 2
                              ? 'bg-sky-400 hover:bg-sky-300'
                              : 'bg-sky-500/80 hover:bg-sky-400'
                            : pt.durationP50Sec >= 1.5
                              ? 'bg-rose-400 hover:bg-rose-300'
                              : 'bg-indigo-400 hover:bg-indigo-300';

                      return (
                        <div
                          key={pt.hourKey}
                          className="flex-1 flex flex-col items-center justify-end h-full group relative"
                          title={`${pt.label}: ${pt.netlifyTotalRequests} req (Web: ${pt.netlifyWebRequests}, Fn: ${pt.netlifyFunctionCalls}) | ${pt.netlifyBandwidthMB} MB | ${pt.durationP50Sec}s p50 | FB Reads: ${pt.firebaseReads}, Writes: ${pt.firebaseWrites}`}
                        >
                          <div
                            className={`w-full rounded-t transition-all ${barColor}`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* X-Axis Timestamps matching Netlify 24h Console */}
                  <div className="flex justify-between text-[9px] font-mono text-slate-400 px-1">
                    <span>12:15 AM</span>
                    <span>4:15 AM</span>
                    <span>8:15 AM</span>
                    <span>11:15 AM (Spike)</span>
                    <span>2:15 PM</span>
                    <span>6:15 PM</span>
                    <span>10:15 PM</span>
                  </div>
                </div>

                {/* Peak Hours Breakdown Pill List (Shows exact time-of-day requests, reads, writes & functions) */}
                <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-bold text-slate-300 flex items-center justify-between">
                    <span>🕒 Hourly Time-of-Day Breakdown (کس ٹائم کتنی Requests، Reads، Writes اور Functions ہوئیں)</span>
                    <span className="font-mono text-emerald-400">24h Live Log</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-28 overflow-y-auto pr-1">
                    {hourly24h
                      .filter(h => h.netlifyTotalRequests > 0 || h.firebaseReads > 0 || h.firebaseWrites > 0)
                      .slice(-8)
                      .map(h => (
                        <div
                          key={h.hourKey}
                          className="bg-slate-950/90 border border-slate-800/90 rounded-lg px-2 py-1.5 text-[10px] font-mono"
                        >
                          <div className="font-black text-white flex justify-between">
                            <span>{h.label}</span>
                            <span className="text-emerald-400">{h.netlifyTotalRequests} req</span>
                          </div>
                          <div className="text-[9px] text-slate-400 mt-0.5">
                            BW: {h.netlifyBandwidthMB}MB · Fn: {h.netlifyFunctionCalls}
                          </div>
                          <div className="text-[9px] text-amber-300">
                            FB R: {h.firebaseReads} · W: {h.firebaseWrites}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* PANEL 2: FIREBASE FIRESTORE 7-DAY CONSOLE REPLICA (Reads 1.6K +128.1% | Writes 66 +13.8%) */}
              <div className="bg-slate-950 text-white rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-lg space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] font-black">
                        Spark plan (Daily Reset)
                      </span>
                      <h3 className="font-black text-sm text-white">
                        Firebase Firestore Console Replica — Last 7 Days
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Firebase کنسول کی طرح پچھلے 7 دن کے <b>Reads ({formatted7dReads})</b> اور <b>Writes ({thisWeekTotalWrites})</b> کا مکمل موازنہ (This week vs Last week)۔
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                    Daily Quota: 50K R / 20K W
                  </span>
                </div>

                {/* Dual Sub-Charts: Reads (current) 1.6K +128.1% | Writes (current) 66 +13.8% */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Left: Reads (current) */}
                  <div className="bg-slate-900/90 rounded-xl p-3.5 border border-slate-800 space-y-3">
                    <div>
                      <span className="text-[11px] text-slate-400 font-semibold block">
                        Reads <span className="text-slate-500">(current 7 days)</span>
                      </span>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-2xl font-black font-mono text-white">
                          {formatted7dReads}
                        </span>
                        <span className="text-xs font-mono font-bold text-sky-400">
                          {readsWoWPct >= 0 ? `+${readsWoWPct}%` : `${readsWoWPct}%`}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        Exact: {thisWeekTotalReads.toLocaleString()} reads (Today: {dailyData.firebaseReads.toLocaleString()})
                      </span>
                    </div>

                    {/* 7-Day Reads Bar Comparison (This Week vs Last Week) */}
                    <div className="flex items-end gap-1.5 h-28 pt-3 px-1.5 bg-slate-950/60 rounded-lg border border-slate-800/80">
                      {sevenDayTrend.map(pt => {
                        const thisH = Math.max(4, Math.min(100, Math.round((pt.thisWeekReads / max7dReadsPoint) * 100)));
                        const lastH = Math.max(3, Math.min(100, Math.round((pt.lastWeekReads / max7dReadsPoint) * 100)));
                        return (
                          <div
                            key={pt.date}
                            className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                            title={`${pt.shortLabel}: This week ${pt.thisWeekReads} reads vs Last week ${pt.lastWeekReads} reads`}
                          >
                            <div className="w-full flex items-end justify-center gap-0.5 h-full">
                              <div
                                className="w-1/2 bg-sky-400 rounded-t transition-all"
                                style={{ height: `${thisH}%` }}
                              />
                              <div
                                className="w-1/2 bg-sky-400/30 border-t border-dashed border-sky-300 rounded-t transition-all"
                                style={{ height: `${lastH}%` }}
                              />
                            </div>
                            <span className="text-[8px] font-mono text-slate-400 truncate max-w-full">
                              {pt.shortLabel.replace(' ', '')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Writes (current) */}
                  <div className="bg-slate-900/90 rounded-xl p-3.5 border border-slate-800 space-y-3">
                    <div>
                      <span className="text-[11px] text-slate-400 font-semibold block">
                        Writes <span className="text-slate-500">(current 7 days)</span>
                      </span>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-2xl font-black font-mono text-white">
                          {thisWeekTotalWrites.toLocaleString()}
                        </span>
                        <span className="text-xs font-mono font-bold text-sky-400">
                          {writesWoWPct >= 0 ? `+${writesWoWPct}%` : `${writesWoWPct}%`}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        Today Writes: {dailyWritesAndDeletes.toLocaleString()} / 20,000 daily limit
                      </span>
                    </div>

                    {/* 7-Day Writes Bar Comparison (This Week vs Last Week) */}
                    <div className="flex items-end gap-1.5 h-28 pt-3 px-1.5 bg-slate-950/60 rounded-lg border border-slate-800/80">
                      {sevenDayTrend.map(pt => {
                        const thisH = Math.max(4, Math.min(100, Math.round((pt.thisWeekWrites / max7dWritesPoint) * 100)));
                        const lastH = Math.max(3, Math.min(100, Math.round((pt.lastWeekWrites / max7dWritesPoint) * 100)));
                        return (
                          <div
                            key={pt.date}
                            className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                            title={`${pt.shortLabel}: This week ${pt.thisWeekWrites} writes vs Last week ${pt.lastWeekWrites} writes`}
                          >
                            <div className="w-full flex items-end justify-center gap-0.5 h-full">
                              <div
                                className="w-1/2 bg-sky-400 rounded-t transition-all"
                                style={{ height: `${thisH}%` }}
                              />
                              <div
                                className="w-1/2 bg-sky-400/30 border-t border-dashed border-sky-300 rounded-t transition-all"
                                style={{ height: `${lastH}%` }}
                              />
                            </div>
                            <span className="text-[8px] font-mono text-slate-400 truncate max-w-full">
                              {pt.shortLabel.replace(' ', '')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 7-Day Day-by-Day Breakdown Mini-Table */}
                <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] text-slate-300 font-bold">
                    <span>📊 7-Day Day-by-Day Firestore &amp; Request Record</span>
                    <div className="flex items-center gap-3 font-mono text-[9px]">
                      <span className="flex items-center gap-1">
                        <span className="w-2.5 h-1 bg-sky-400 inline-block rounded" /> This week
                      </span>
                      <span className="flex items-center gap-1 text-slate-400">
                        <span className="w-2.5 h-1 bg-sky-400/40 border-t border-dashed border-sky-300 inline-block" /> Last week
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center font-mono text-[9px]">
                    {sevenDayTrend.map(d => (
                      <div key={d.date} className="bg-slate-950/90 border border-slate-800 rounded-lg p-1.5">
                        <div className="font-bold text-slate-300">{d.shortLabel}</div>
                        <div className="text-emerald-400 font-black mt-0.5">{d.thisWeekReads} R</div>
                        <div className="text-amber-300 font-bold">{d.thisWeekWrites} W</div>
                        <div className="text-sky-400 text-[8px]">{d.netlifyRequests} req</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Per-Shop & All-Shops Side-by-Side Comparison Table (Daily / Weekly / Monthly / Yearly) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Store-by-Store &amp; Total Usage Report ({usagePeriod.toUpperCase()} — ہر دکان اور کل مجموعہ)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    کسی بھی دکان کے سامنے &quot;Calibrate 24h&quot; بٹن سے آپ آج کے 24h کاؤنٹر (مثلاً 587 requests / 10.3 MB) کو دستی طور پر بھی سنک کر سکتے ہیں۔
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200">
                    Mode: {isFirebaseOnly ? 'Only Firebase' : 'Netlify + Firebase'}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    Period: {usagePeriod.toUpperCase()}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Shop / Store Name</th>
                      <th className="py-3 px-4">
                        {usagePeriod === 'daily'
                          ? `${isFirebaseOnly ? 'FB Host' : 'Netlify'} 24h Requests (Web + Fn)`
                          : `${isFirebaseOnly ? 'FB Host' : 'Netlify'} Requests (${usagePeriod})`}
                      </th>
                      <th className="py-3 px-4">Bandwidth &amp; Latency</th>
                      <th className="py-3 px-4">Firebase Reads (Daily Reset)</th>
                      <th className="py-3 px-4">Firebase Writes (Daily Reset)</th>
                      <th className="py-3 px-4 text-right">Action / Sync</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {/* Pinned Master Row: All Shops Combined */}
                    {(() => {
                      const combReq =
                        usagePeriod === 'daily'
                          ? combinedUsageReport.last24h.netlifyTotalRequests
                          : combinedUsageReport[usagePeriod].netlifyTotalRequests;
                      const combReads = combinedUsageReport[usagePeriod].firebaseReads;
                      const combWrites =
                        combinedUsageReport[usagePeriod].firebaseWrites +
                        combinedUsageReport[usagePeriod].firebaseDeletes;
                      const combReqPower = getUsagePowerMeta(combReq, 'netlify', {
                        multiplier: periodMultiplier,
                        combined: true
                      });
                      const combReadsPower = getUsagePowerMeta(combReads, 'reads', {
                        multiplier: periodMultiplier,
                        combined: true
                      });
                      const combWritesPower = getUsagePowerMeta(combWrites, 'writes', {
                        multiplier: periodMultiplier,
                        combined: true
                      });
                      return (
                        <tr className="bg-indigo-50/70 font-bold">
                          <td className="py-3 px-4">
                            <div className="font-black text-indigo-950 text-xs flex items-center gap-1.5">
                              <span>🌍 ALL SHOPS COMBINED ({shops.length} Stores)</span>
                            </div>
                            <span className="text-[10px] text-indigo-700 font-semibold">
                              تمام دکانوں کا مجموعی ریکارڈ ({usagePeriod.toUpperCase()})
                            </span>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[9px] font-bold">
                              <span className="inline-flex items-center gap-1 text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-slate-400" />Not Use</span>
                              <span className="inline-flex items-center gap-1 text-emerald-700"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />Normal</span>
                              <span className="inline-flex items-center gap-1 text-orange-700"><span className="w-1.5 h-1.5 rounded-full bg-orange-500" />High</span>
                              <span className="inline-flex items-center gap-1 text-red-700"><span className="w-1.5 h-1.5 rounded-full bg-red-600" />Heavy</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-black ${combReqPower.valueTextClass}`}>
                                {combReq.toLocaleString()}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${combReqPower.badgeClass}`}>
                                {combReqPower.shortLabel}
                              </span>
                            </div>
                            <div className="mt-1">
                              <UsagePowerBattery meta={combReqPower} segments={5} size="sm" />
                            </div>
                            <span className="block text-[10px] text-slate-500 mt-1">
                              Web:{' '}
                              {(usagePeriod === 'daily'
                                ? combinedUsageReport.last24h.netlifyWebRequests
                                : combinedUsageReport[usagePeriod].netlifyWebRequests
                              ).toLocaleString()}{' '}
                              | Fn:{' '}
                              {(usagePeriod === 'daily'
                                ? combinedUsageReport.last24h.netlifyFunctionCalls
                                : combinedUsageReport[usagePeriod].netlifyFunctionCalls
                              ).toLocaleString()}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <span className="font-black text-indigo-800">
                              {usagePeriod === 'daily'
                                ? combinedUsageReport.last24h.netlifyBandwidthMB
                                : combinedUsageReport[usagePeriod].netlifyBandwidthMB}{' '}
                              MB
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              p50: {combinedUsageReport.last24h.netlifyDurationP50Sec}s · Err: {combinedUsageReport.last24h.netlifyErrorRatePct}%
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-black ${combReadsPower.valueTextClass}`}>
                                {combReads.toLocaleString()}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${combReadsPower.badgeClass}`}>
                                {combReadsPower.shortLabel}
                              </span>
                            </div>
                            <div className="mt-1">
                              <UsagePowerBattery meta={combReadsPower} segments={5} size="sm" />
                            </div>
                            <span className="block text-[10px] text-slate-500 mt-1">
                              7d Console: {(combinedUsageReport.weekly.firebaseReads / 1000).toFixed(1)}K / 50K day
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-black ${combWritesPower.valueTextClass}`}>
                                {combWrites.toLocaleString()}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${combWritesPower.badgeClass}`}>
                                {combWritesPower.shortLabel}
                              </span>
                            </div>
                            <div className="mt-1">
                              <UsagePowerBattery meta={combWritesPower} segments={5} size="sm" />
                            </div>
                            <span className="block text-[10px] text-slate-500 mt-1">
                              7d Console: {combinedUsageReport.weekly.firebaseWrites + combinedUsageReport.weekly.firebaseDeletes} / 20K day
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedUsageShopId('ALL_SHOPS')}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-black cursor-pointer"
                            >
                              View All History
                            </button>
                          </td>
                        </tr>
                      );
                    })()}

                    {/* Individual Shop Rows */}
                    {shopUsageRows.map(row => {
                      const p = row[usagePeriod];
                      const pReq = usagePeriod === 'daily' ? row.last24h : p;
                      const isSelected = selectedUsageShopId === row.shopId;
                      const rowReqPower = getUsagePowerMeta(pReq.netlifyTotalRequests, 'netlify', {
                        multiplier: periodMultiplier
                      });
                      const rowReadsPower = getUsagePowerMeta(p.firebaseReads, 'reads', {
                        multiplier: periodMultiplier
                      });
                      const rowWritesVal = p.firebaseWrites + p.firebaseDeletes;
                      const rowWritesPower = getUsagePowerMeta(rowWritesVal, 'writes', {
                        multiplier: periodMultiplier
                      });
                      const rowTopPower = [rowReqPower, rowReadsPower, rowWritesPower].reduce((max, cur) =>
                        cur.rank > max.rank ? cur : max
                      );

                      return (
                        <tr
                          key={row.shopId}
                          className={`hover:bg-slate-50 transition-colors ${isSelected ? 'bg-emerald-50/50' : ''}`}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900">{row.shopName}</span>
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${rowTopPower.badgeClass}`}
                              >
                                <Zap className="w-2.5 h-2.5" />
                                {rowTopPower.shortLabel}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {row.ownerName} ({row.ownerEmail || 'No email'})
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-black ${rowReqPower.valueTextClass}`}>
                                {pReq.netlifyTotalRequests.toLocaleString()}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${rowReqPower.badgeClass}`}>
                                {rowReqPower.shortLabel}
                              </span>
                            </div>
                            <div className="mt-1">
                              <UsagePowerBattery meta={rowReqPower} segments={5} size="sm" />
                            </div>
                            <span className="block text-[10px] text-slate-500 mt-1">
                              Web: {pReq.netlifyWebRequests.toLocaleString()} | Fn: {pReq.netlifyFunctionCalls.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <span className="font-bold text-slate-800">{pReq.netlifyBandwidthMB} MB</span>
                            <span className="block text-[10px] text-slate-400">
                              p50: {row.last24h.netlifyDurationP50Sec}s
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-black ${rowReadsPower.valueTextClass}`}>
                                {p.firebaseReads.toLocaleString()}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${rowReadsPower.badgeClass}`}>
                                {rowReadsPower.shortLabel}
                              </span>
                            </div>
                            <div className="mt-1">
                              <UsagePowerBattery meta={rowReadsPower} segments={5} size="sm" />
                            </div>
                            <span className="block text-[10px] text-slate-400 mt-1">
                              7d: {row.weekly.firebaseReads >= 1000 ? `${(row.weekly.firebaseReads / 1000).toFixed(1)}K` : row.weekly.firebaseReads}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-black ${rowWritesPower.valueTextClass}`}>
                                {rowWritesVal.toLocaleString()}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${rowWritesPower.badgeClass}`}>
                                {rowWritesPower.shortLabel}
                              </span>
                            </div>
                            <div className="mt-1">
                              <UsagePowerBattery meta={rowWritesPower} segments={5} size="sm" />
                            </div>
                            <span className="block text-[10px] text-slate-400 mt-1">
                              7d: {row.weekly.firebaseWrites + row.weekly.firebaseDeletes}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedUsageShopId(row.shopId)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                  isSelected
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                                }`}
                              >
                                {isSelected ? 'Selected' : 'Select Shop'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCalibrateModalShop(row);
                                  setCalWebReq(String(row.daily.netlifyWebRequests || 375));
                                  setCalFnReq(String(row.daily.netlifyFunctionCalls || 37));
                                  setCalBwMb(String(row.daily.netlifyBandwidthMB || 8.4));
                                  setCalFbReads(String(row.daily.firebaseReads || 712));
                                  setCalFbWrites(String(row.daily.firebaseWrites || 29));
                                }}
                                className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[10px] font-bold cursor-pointer"
                                title="Calibrate today's usage with Netlify 24h & Firebase console counters"
                              >
                                Calibrate 24h
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Day-by-Day (31 Days) & Month-by-Month (12 Months) Permanent History Ledger */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Permanent Historical Ledger — {activeUsageReport.shopName}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Netlify صرف 24 گھنٹے اور Firebase صرف 7/30 دن دکھاتا ہے، لیکن یہاں آپ کا روزانہ اور ماہانہ ریکارڈ ہمیشہ کے لیے محفوظ رہتا ہے۔
                  </p>
                </div>

                <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setHistoryViewMode('daily')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                      historyViewMode === 'daily'
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Daily History (آخری 31 دن — FB Daily Reset Record)
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryViewMode('monthly')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                      historyViewMode === 'monthly'
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Monthly History (12 مہینے — Netlify Monthly Quota Record)
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">{historyViewMode === 'daily' ? 'Date (تاریخ)' : 'Month (مہینہ)'}</th>
                      <th className="py-2.5 px-4">{isFirebaseOnly ? 'FB Hosting Requests' : 'Netlify Total Requests'}</th>
                      <th className="py-2.5 px-4">Bandwidth</th>
                      <th className="py-2.5 px-4">Firebase Reads</th>
                      <th className="py-2.5 px-4">Firebase Writes</th>
                      <th className="py-2.5 px-4">Total Firebase Ops</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {historyViewMode === 'daily' ? (
                      activeUsageReport.dailyHistory.length > 0 ? (
                        activeUsageReport.dailyHistory.map(item => (
                          <tr key={item.date} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-bold text-slate-900">{item.date}</td>
                            <td className="py-2.5 px-4 text-sky-700 font-bold">
                              {item.metrics.netlifyTotalRequests.toLocaleString()}{' '}
                              <span className="text-[10px] text-slate-400 font-normal">
                                (Web: {item.metrics.netlifyWebRequests}, Fn: {item.metrics.netlifyFunctionCalls})
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-indigo-700 font-bold">{item.metrics.netlifyBandwidthMB} MB</td>
                            <td className="py-2.5 px-4 text-emerald-700 font-bold">{item.metrics.firebaseReads.toLocaleString()}</td>
                            <td className="py-2.5 px-4 text-amber-700 font-bold">
                              {(item.metrics.firebaseWrites + item.metrics.firebaseDeletes).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-slate-800 font-black">{item.metrics.firebaseTotalOps.toLocaleString()}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400 font-sans">
                            No daily history recorded yet.
                          </td>
                        </tr>
                      )
                    ) : activeUsageReport.monthlyHistory.length > 0 ? (
                      activeUsageReport.monthlyHistory.map(item => (
                        <tr key={item.month} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-bold text-slate-900">{item.month}</td>
                          <td className="py-2.5 px-4 text-sky-700 font-bold">
                            {item.metrics.netlifyTotalRequests.toLocaleString()}{' '}
                            <span className="text-[10px] text-slate-400 font-normal">
                              (Web: {item.metrics.netlifyWebRequests}, Fn: {item.metrics.netlifyFunctionCalls})
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-indigo-700 font-bold">{item.metrics.netlifyBandwidthMB} MB</td>
                          <td className="py-2.5 px-4 text-emerald-700 font-bold">{item.metrics.firebaseReads.toLocaleString()}</td>
                          <td className="py-2.5 px-4 text-amber-700 font-bold">
                            {(item.metrics.firebaseWrites + item.metrics.firebaseDeletes).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-slate-800 font-black">{item.metrics.firebaseTotalOps.toLocaleString()}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400 font-sans">
                          No monthly history recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Calibrate 24h Usage Modal */}
            {calibrateModalShop && (
              <div
                className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => setCalibrateModalShop(null)}
              >
                <div
                  className="bg-white rounded-2xl w-full max-w-md p-5 shadow-2xl border border-slate-200 space-y-4"
                  onClick={e => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="font-black text-sm text-slate-900">
                        Sync / Calibrate Today&apos;s Usage (آج کا کاؤنٹر ملائیں)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {calibrateModalShop.shopName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCalibrateModalShop(null)}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveCalibration} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Today Netlify Web Requests
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={calWebReq}
                          onChange={e => setCalWebReq(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Today Function Calls
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={calFnReq}
                          onChange={e => setCalFnReq(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Bandwidth (MB)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={calBwMb}
                          onChange={e => setCalBwMb(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Firebase Reads
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={calFbReads}
                          onChange={e => setCalFbReads(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Firebase Writes
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={calFbWrites}
                          onChange={e => setCalFbWrites(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setCalibrateModalShop(null)}
                        className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingCalibration}
                        className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-md cursor-pointer"
                      >
                        {isSavingCalibration ? 'Saving...' : 'Save & Sync Counter'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* TAB 2: ALL MODULES & PERMISSIONS LOCK / UNLOCK MATRIX                     */}
      {/* ========================================================================= */}
      {activeTab === 'modules' && (
        <div className="space-y-4">
          {!isFirebaseMasterVerified && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black">Cloud Write Verification Required (Master Google Auth)</div>
                  <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                    Aap Email/Password se login hain. Tamam shops par Global/Per-Shop Lock &amp; Unlock real-time sync karne ke liye 1-click Master Google verification zaroori hai.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleVerifyMasterGoogleCloudAuth}
                disabled={isVerifyingCloudAuth}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-black shrink-0 cursor-pointer transition-all shadow-xs"
              >
                {isVerifyingCloudAuth ? 'Verifying...' : '🔐 Verify Cloud Auth (Google)'}
              </button>
            </div>
          )}

          {moduleSaveBanner && (
            <div
              className={`p-3 text-white rounded-2xl text-xs font-bold flex items-center justify-between shadow-md animate-in fade-in ${
                moduleSaveStatus === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
              }`}
            >
              <span>{moduleSaveBanner}</span>
              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-mono shrink-0 ml-2">
                {moduleSaveStatus === 'error' ? 'SYNC FAILED' : 'LIVE CLOUD SYNCED'}
              </span>
            </div>
          )}

          {/* Target Selector: Global vs Specific Store */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 overflow-hidden">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="leading-snug">Permissions &amp; Modules Master Control (Lock / Unlock)</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed" dir="rtl">
                ہر آپشن کو لاک (🔒 Locked) یا ان لاک (🔓 Unlocked) کریں۔ لاک ہونے والا آپشن غائب نہیں ہوگا بلکہ مینو میں لاک آئیکن کے ساتھ نظر آئے گا۔
              </p>
            </div>

            <div className="w-full lg:w-auto flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <select
                value={selectedShopForModules}
                onChange={e => setSelectedShopForModules(e.target.value)}
                className="w-full sm:w-64 max-w-full min-w-0 truncate px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-600"
              >
                <option value="GLOBAL">🌐 All Stores (Global Platform Lock/Unlock)</option>
                {shops.map(s => (
                  <option key={s.id} value={s.id}>
                    🏪 {s.shop_name} ({s.owner_email || s.id.slice(0, 10)})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => handleEnableAllModules(false)}
                  className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-black transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>Unlock All</span>
                </button>

                <button
                  type="button"
                  onClick={handleLockAllModules}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-black transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Lock All</span>
                </button>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 3-TIER PACKAGE & SYNC SYSTEM MASTER CONTROL (FREE / BASIC / PRO)          */}
          {/* ========================================================================= */}
          {(() => {
            const activeTargetShopId =
              selectedShopForModules !== 'GLOBAL'
                ? selectedShopForModules
                : currentShop?.id || shops[0]?.id || 'default_shop';
            const liveBypassStatus = superAdminService.getShopDailyBypassStatus(activeTargetShopId);
            void bypassRefreshTick;

            return (
              <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 sm:p-5 border border-indigo-500/30 shadow-lg space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase">
                        Package &amp; Sync Timer Engine
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 text-[10px] font-mono font-bold">
                        Target:{' '}
                        {selectedShopForModules === 'GLOBAL'
                          ? `Global ${selectedPackageTier.toUpperCase()} Tier Defaults`
                          : shops.find(s => s.id === selectedShopForModules)?.shop_name || selectedShopForModules}
                      </span>
                    </div>
                    <h3 className="font-black text-sm sm:text-base text-white mt-1.5">
                      3-Tier Packages (Free · Basic · Pro), Auto Sync Timer &amp; Shared Daily Bypass Counter
                    </h3>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                      ہر پیکج یا دکان کیلئے آٹو سنک ٹائمر (Default 30m سے کم یا زیادہ — آٹو ٹائمر کی کوئی لمٹ نہیں ہوگی) اور روزانہ مینوئل &quot;Update Now&quot; بائی پاس کاؤنٹ مقرر کریں۔ بائی پاس کاؤنٹ پوری دکان (Admin + تمام Staff) کیلئے مشترکہ (Shared) ہوگا۔
                    </p>
                  </div>

                  {/* Live Shared Counter Badge for Active Store */}
                  <div className="bg-slate-950/70 border border-cyan-500/30 rounded-2xl px-3.5 py-2.5 shrink-0 flex items-center justify-between sm:justify-end gap-3">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">
                        Shared Shop Bypass Today ({shops.find(s => s.id === activeTargetShopId)?.shop_name || 'Current Shop'})
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono font-black text-sm text-amber-300">
                          {liveBypassStatus.remainingCount} / {liveBypassStatus.dailyLimit} Remaining
                        </span>
                        <span className="text-[10px] text-cyan-300 font-mono">
                          (Used: {liveBypassStatus.usedCount})
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleResetShopTodayBypassCounter(activeTargetShopId)}
                      className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-[10px] font-black cursor-pointer transition-colors shrink-0"
                      title="Reset today's used bypass count back to full remaining for all users of this shop"
                    >
                      🔄 Reset Count
                    </button>
                  </div>
                </div>

                {/* 3 Package Tier Selector Cards with Live Pricing & Special Discount Cross-Out Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['free', 'basic', 'pro'] as ShopPackageType[]).map(tier => {
                    const tierDef =
                      moduleConfig.packageDefaults?.[tier] || DEFAULT_PACKAGE_POLICIES[tier];
                    const isSelected = selectedPackageTier === tier;
                    const fallbackPkr = tier === 'pro' ? 1000 : tier === 'basic' ? 500 : 0;
                    const cardOrigPrice = isSelected
                      ? pkgOriginalPricePkr
                      : typeof tierDef.originalPricePkr === 'number'
                      ? tierDef.originalPricePkr
                      : fallbackPkr;
                    const cardOfferActive = isSelected
                      ? pkgSpecialOfferActive
                      : Boolean(tierDef.isSpecialOfferActive);
                    const cardOfferPrice = isSelected
                      ? pkgSpecialOfferPricePkr
                      : typeof tierDef.specialOfferPricePkr === 'number'
                      ? tierDef.specialOfferPricePkr
                      : cardOrigPrice;
                    const cardOfferLabel = isSelected
                      ? pkgSpecialOfferLabel
                      : tierDef.specialOfferLabel || 'Special Offer';
                    const hasActiveDiscount =
                      cardOfferActive && cardOrigPrice > 0 && cardOfferPrice < cardOrigPrice;
                    const cardDiscountPct = hasActiveDiscount
                      ? Math.max(
                          1,
                          Math.min(
                            99,
                            Math.round(((cardOrigPrice - cardOfferPrice) / cardOrigPrice) * 100)
                          )
                        )
                      : 0;

                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => handleSelectPackageTierCard(tier)}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative overflow-hidden ${
                          isSelected
                            ? tier === 'pro'
                              ? 'bg-gradient-to-br from-amber-500/25 to-orange-600/20 border-amber-400 shadow-md shadow-amber-500/10'
                              : tier === 'basic'
                              ? 'bg-gradient-to-br from-indigo-500/25 to-cyan-600/20 border-indigo-400 shadow-md shadow-indigo-500/10'
                              : 'bg-gradient-to-br from-emerald-500/25 to-teal-600/20 border-emerald-400 shadow-md shadow-emerald-500/10'
                            : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <div>
                            <span className="text-xs font-black uppercase tracking-wide text-white block">
                              📦 {tierDef.label}
                            </span>
                            <span className="text-[11px] font-bold text-amber-300 block">
                              {tierDef.urduLabel}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                              isSelected
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {isSelected ? 'Selected' : 'Select'}
                          </span>
                        </div>

                        {/* Live Package Price & Crossed-Out Special Offer Display */}
                        <div className="bg-slate-950/60 border border-white/10 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[9px] text-slate-400 uppercase font-bold block">
                              Package Price
                            </span>
                            {hasActiveDiscount ? (
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <span className="text-xs font-mono font-bold text-rose-400 line-through decoration-rose-500 decoration-2">
                                  PKR {cardOrigPrice.toLocaleString()}
                                </span>
                                <span className="text-sm font-mono font-black text-emerald-300">
                                  PKR {cardOfferPrice.toLocaleString()}
                                </span>
                              </div>
                            ) : (
                              <span className="text-sm font-mono font-black text-white">
                                {cardOrigPrice === 0
                                  ? 'PKR 0 (Free)'
                                  : `PKR ${cardOrigPrice.toLocaleString()}`}
                              </span>
                            )}
                          </div>
                          {hasActiveDiscount && (
                            <div className="text-right shrink-0">
                              <span className="inline-block px-2 py-0.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-slate-950 font-black text-[9px] uppercase">
                                🔥 {cardDiscountPct}% OFF
                              </span>
                              <span className="block text-[9px] text-amber-300 font-bold mt-0.5 truncate max-w-[90px]">
                                {cardOfferLabel}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-white/10 text-[10px] font-mono">
                          <div className="bg-black/25 px-2 py-1 rounded-lg">
                            <span className="text-slate-400 block">Auto Timer:</span>
                            <span className="text-cyan-300 font-bold">
                              Every {isSelected ? pkgSyncMinutes : tierDef.autoSyncIntervalMinutes}m
                            </span>
                          </div>
                          <div className="bg-black/25 px-2 py-1 rounded-lg">
                            <span className="text-slate-400 block">Daily Bypass:</span>
                            <span className="text-amber-300 font-bold">
                              {isSelected ? pkgDailyBypassLimit : tierDef.dailyManualBypassLimit} / Day
                            </span>
                          </div>
                          <div className="bg-black/25 px-2 py-1 rounded-lg">
                            <span className="text-slate-400 block">Staff Users:</span>
                            <span className="text-emerald-300 font-bold">
                              Max{' '}
                              {isSelected
                                ? pkgMaxStaffUsers
                                : typeof tierDef.maxStaffUsers === 'number'
                                ? tierDef.maxStaffUsers
                                : tier === 'pro'
                                ? 20
                                : tier === 'basic'
                                ? 5
                                : 0}{' '}
                              Users
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Advanced Package Pricing & Special Discount Offer (Sale Cross-Out) Controls */}
                <div className="bg-slate-950/75 border border-amber-500/30 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-800 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-black text-white">
                          🏷️ Package Price &amp; Special Discount Offer ({selectedPackageTier.toUpperCase()})
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-black uppercase">
                          Live 1-3s Sync
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        یہاں سے پیکج کی اصل قیمت (Free: 0, Basic: PKR 500, Pro: PKR 1000) یا اسپیشل ڈسکاؤنٹ آفر کسی بھی وقت تبدیل کریں — اصل قیمت پر کراس لائن (Line-Through) لگ جائے گی اور 1 سے 3 سیکنڈ میں تمام یوزرز کے پروفائل میں اپڈیٹ ہو جائے گی۔
                      </p>
                    </div>

                    {/* Toggle Special Offer ON / OFF */}
                    <button
                      type="button"
                      onClick={() => setPkgSpecialOfferActive(v => !v)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
                        pkgSpecialOfferActive
                          ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-slate-950 border-amber-300 shadow-md shadow-rose-500/20'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <span>{pkgSpecialOfferActive ? '🔥 Special Offer: ON (Active)' : '⚪ Special Offer: OFF'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                    {/* Column 1: Original / Regular Package Price (PKR) */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-white">
                          1. Original Package Price (اصل قیمت)
                        </span>
                        <span className="font-mono text-xs font-black text-cyan-300">
                          PKR {pkgOriginalPricePkr.toLocaleString()}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-slate-400">PKR</span>
                        <input
                          type="number"
                          min={0}
                          max={500000}
                          value={pkgOriginalPricePkr}
                          onChange={e =>
                            setPkgOriginalPricePkr(Math.max(0, Math.round(Number(e.target.value) || 0)))
                          }
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono font-black text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {[0, 300, 500, 750, 1000, 1500, 2000].map(p => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPkgOriginalPricePkr(p)}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                              pkgOriginalPricePkr === p
                                ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-black'
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                            }`}
                          >
                            {p === 0 ? 'Free (0)' : `PKR ${p}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Column 2: Special Offer Discounted Price & Quick % Off Presets */}
                    <div
                      className={`rounded-xl p-3 space-y-2 border transition-all ${
                        pkgSpecialOfferActive
                          ? 'bg-rose-950/30 border-rose-500/40'
                          : 'bg-slate-900/50 border-slate-800/80 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-white">
                          2. Special Offer Sale Price (ڈسکاؤنٹ قیمت)
                        </span>
                        <span className="font-mono text-xs font-black text-emerald-300">
                          PKR {pkgSpecialOfferPricePkr.toLocaleString()}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-slate-400">PKR</span>
                        <input
                          type="number"
                          min={0}
                          max={500000}
                          value={pkgSpecialOfferPricePkr}
                          onChange={e => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            setPkgSpecialOfferPricePkr(val);
                            if (!pkgSpecialOfferActive && val < pkgOriginalPricePkr) {
                              setPkgSpecialOfferActive(true);
                            }
                          }}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono font-black text-emerald-300 focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      {/* Quick Percentage Discount Calculator Buttons */}
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {[10, 20, 25, 30, 40, 50].map(pct => {
                          const discounted = Math.max(
                            0,
                            Math.round(pkgOriginalPricePkr * (1 - pct / 100))
                          );
                          return (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                setPkgSpecialOfferActive(true);
                                setPkgSpecialOfferPricePkr(discounted);
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                                pkgSpecialOfferActive && pkgSpecialOfferPricePkr === discounted && pkgOriginalPricePkr > 0
                                  ? 'bg-amber-500 text-slate-950 border-amber-300 font-black'
                                  : 'bg-slate-950 text-amber-300 border-slate-800 hover:border-amber-500/40'
                              }`}
                            >
                              -{pct}% (PKR {discounted})
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Column 3: Special Offer Badge Title & Live Cross-Out Preview */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-black text-white block">
                          3. Offer Badge Label &amp; Live Sale Preview
                        </span>
                        <input
                          type="text"
                          value={pkgSpecialOfferLabel}
                          onChange={e => setPkgSpecialOfferLabel(e.target.value)}
                          placeholder="e.g. Special Offer / Eid Sale / Limited Offer"
                          className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-bold text-amber-200 focus:outline-none focus:border-amber-400"
                        />
                        <div className="flex flex-wrap gap-1">
                          {['Special Offer', 'Limited Offer', 'Mega Sale', 'Eid Offer', 'Ramzan Offer'].map(lbl => (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => {
                                setPkgSpecialOfferLabel(lbl);
                                setPkgSpecialOfferActive(true);
                              }}
                              className={`px-2 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                                pkgSpecialOfferLabel === lbl
                                  ? 'bg-indigo-500 text-white border-indigo-400'
                                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Live Preview of how it renders in Store Admin Profile */}
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-2 flex items-center justify-between gap-2">
                        <span className="text-[9px] text-slate-400 font-bold uppercase">
                          Profile Preview:
                        </span>
                        {pkgSpecialOfferActive && pkgOriginalPricePkr > 0 && pkgSpecialOfferPricePkr < pkgOriginalPricePkr ? (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-rose-400 line-through decoration-rose-500 decoration-2">
                              PKR {pkgOriginalPricePkr.toLocaleString()}
                            </span>
                            <span className="text-xs font-mono font-black text-emerald-400">
                              PKR {pkgSpecialOfferPricePkr.toLocaleString()}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white font-black text-[9px]">
                              {Math.max(
                                1,
                                Math.round(
                                  ((pkgOriginalPricePkr - pkgSpecialOfferPricePkr) / pkgOriginalPricePkr) * 100
                                )
                              )}
                              % OFF
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-mono font-black text-white">
                            PKR {pkgOriginalPricePkr.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Package Validity, Active Date, Expiry Date Dropdown (Trial + 1-24 Months) & Manual Calendar */}
                <div className="bg-slate-950/75 border border-emerald-500/35 rounded-2xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-black text-white block">
                        📅 Package Validity, Active Date &amp; Expiry Date Manager (پیکج کی معیاد اور ایکسپائری تاریخ)
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        Shop Admin کی پیمنٹ ملنے پر Dropdown (Trial یا 1–24 Months) سے معیاد بڑھائیں یا Calendar 📆 سے Manual Date سلیکٹ کریں
                      </span>
                    </div>
                    {selectedShopForModules !== 'GLOBAL' && (() => {
                      const liveRem =
                        selectedPackageTier !== 'free' && pkgExpiresAt
                          ? calculateRemainingPackageDays(pkgExpiresAt)
                          : null;
                      if (selectedPackageTier === 'free') {
                        return (
                          <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-black text-emerald-300">
                            Free Plan · No Expiry
                          </span>
                        );
                      }
                      if (liveRem === null) {
                        return (
                          <span className="px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">
                            Expiry Date Not Set
                          </span>
                        );
                      }
                      if (liveRem < 0) {
                        return (
                          <span className="px-2.5 py-1 rounded-xl bg-rose-500/20 border border-rose-400/40 text-[10px] font-black text-rose-300">
                            ⚠️ Expired ({Math.abs(liveRem)}d ago) → Auto Free Plan
                          </span>
                        );
                      }
                      if (liveRem <= 3) {
                        return (
                          <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-400/40 text-[10px] font-black text-amber-300">
                            ⏰ Remaining Days: {liveRem} (3-Day Notice Active)
                          </span>
                        );
                      }
                      return (
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-black text-emerald-300">
                          {pkgIsTrial ? '🎁 Trial · ' : '✓ '}Remaining Days: {liveRem}
                        </span>
                      );
                    })()}
                  </div>

                  {selectedShopForModules === 'GLOBAL' ? (
                    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-[11px] text-amber-300 font-semibold">
                      ℹ️ Active Date &amp; Expiry Date ہر دکان (Shop) کے لیے الگ سیٹ ہوتی ہے۔ کسی دکان کی معیاد (Trial / 1–24 Months / Manual Calendar) سیٹ یا Extend کرنے کے لیے اوپر dropdown سے اس دکان کو سلیکٹ کریں۔
                    </div>
                  ) : selectedPackageTier === 'free' ? (
                    <div className="bg-slate-900/90 border border-emerald-500/25 rounded-xl p-3 text-[11px] text-emerald-300 font-semibold">
                      ✓ Free Plan کی کوئی Expiry Date نہیں ہوتی۔ Trial یا Paid معیاد (1–24 Months) سیٹ کرنے کے لیے اوپر Basic یا Pro Package منتخب کریں۔
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {/* 1. Duration Dropdown: 1st option Trial, then 1 Month to 24 Months, plus Manual Date */}
                        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                          <label className="text-[10px] font-black text-cyan-300 uppercase tracking-wide block">
                            1. Package Duration (مدت منتخب کریں)
                          </label>
                          <select
                            value={pkgDurationPreset}
                            onChange={e => {
                              const val = e.target.value;
                              setPkgDurationPreset(val);
                              if (val === 'manual') {
                                return;
                              }
                              const baseDate = pkgActivatedAt || getTodayLocalDateKey();
                              const computed = computePackageExpiryDate(baseDate, val);
                              setPkgActivatedAt(baseDate);
                              setPkgExpiresAt(computed.expiresAt);
                              setPkgIsTrial(computed.isTrial);
                            }}
                            className="w-full px-2.5 py-2 bg-slate-950 border border-cyan-500/40 rounded-lg text-xs font-bold text-white outline-none focus:border-cyan-400"
                          >
                            {PACKAGE_DURATION_PRESETS.map(preset => (
                              <option key={preset.value} value={preset.value}>
                                {preset.isTrial
                                  ? `🎁 ${preset.label} — ${preset.urduLabel}`
                                  : `🗓️ ${preset.label} — ${preset.urduLabel}`}
                              </option>
                            ))}
                            <option value="manual">📆 Manual Custom Date (مینوئل تاریخ)</option>
                          </select>

                          {/* Extend from current expiry button when renewing an active or recently ended package */}
                          {pkgExpiresAt && pkgDurationPreset !== 'manual' && (
                            <button
                              type="button"
                              onClick={() => {
                                const today = getTodayLocalDateKey();
                                // If current expiry is still in the future, extend from current expiry; if expired, extend from today
                                const baseForExtend = pkgExpiresAt >= today ? pkgExpiresAt : today;
                                const computed = computePackageExpiryDate(baseForExtend, pkgDurationPreset);
                                setPkgExpiresAt(computed.expiresAt);
                                setPkgIsTrial(computed.isTrial);
                              }}
                              className="w-full py-1.5 px-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/40 text-[10px] font-black text-emerald-300 transition-colors cursor-pointer"
                            >
                              ➕ Extend +{PACKAGE_DURATION_PRESETS.find(p => p.value === pkgDurationPreset)?.label || '1 Month'} From Current Expiry
                            </button>
                          )}
                        </div>

                        {/* 2. Active Date Picker */}
                        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                          <label className="text-[10px] font-black text-emerald-300 uppercase tracking-wide block">
                            2. Package Active Date (شروع تاریخ)
                          </label>
                          <input
                            type="date"
                            value={pkgActivatedAt}
                            onChange={e => {
                              const nextStart = e.target.value;
                              setPkgActivatedAt(nextStart);
                              if (nextStart && pkgDurationPreset !== 'manual' && pkgDurationPreset !== 'free') {
                                const computed = computePackageExpiryDate(nextStart, pkgDurationPreset);
                                setPkgExpiresAt(computed.expiresAt);
                                setPkgIsTrial(computed.isTrial);
                              }
                            }}
                            className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono font-bold text-white outline-none focus:border-emerald-400"
                          />
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>Formatted:</span>
                            <span className="font-bold text-emerald-300">
                              {formatPackageDisplayDate(pkgActivatedAt) || 'Not Set'}
                            </span>
                          </div>
                        </div>

                        {/* 3. Manual Calendar Expiry Date Picker */}
                        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                          <label className="text-[10px] font-black text-amber-300 uppercase tracking-wide block">
                            3. Expiry Date Calendar 📆 (اختتامی تاریخ)
                          </label>
                          <input
                            type="date"
                            value={pkgExpiresAt}
                            onChange={e => {
                              setPkgExpiresAt(e.target.value);
                              setPkgDurationPreset('manual');
                            }}
                            className="w-full px-2.5 py-2 bg-slate-950 border border-amber-500/40 rounded-lg text-xs font-mono font-bold text-white outline-none focus:border-amber-400"
                          />
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>Formatted:</span>
                            <span className="font-bold text-amber-300">
                              {formatPackageDisplayDate(pkgExpiresAt) || 'Select Date'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Live Summary Bar & Trial toggle */}
                      <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-slate-300">
                            Active:{' '}
                            <strong className="text-emerald-300">
                              {formatPackageDisplayDate(pkgActivatedAt) || '—'}
                            </strong>
                          </span>
                          <span className="text-slate-500">→</span>
                          <span className="text-slate-300">
                            Expires:{' '}
                            <strong className="text-amber-300">
                              {formatPackageDisplayDate(pkgExpiresAt) || '—'}
                            </strong>
                          </span>
                          {pkgExpiresAt && (() => {
                            const r = calculateRemainingPackageDays(pkgExpiresAt);
                            if (r === null) return null;
                            return (
                              <span
                                className={`font-black ${
                                  r < 0 ? 'text-rose-400' : r <= 3 ? 'text-amber-300' : 'text-cyan-300'
                                }`}
                              >
                                ({r < 0 ? `Expired ${Math.abs(r)}d ago` : `Remaining Days: ${r}`})
                              </span>
                            );
                          })()}
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pkgIsTrial}
                            onChange={e => setPkgIsTrial(e.target.checked)}
                            className="rounded border-slate-600 bg-slate-950 text-amber-500"
                          />
                          <span>Mark as Trial Badge</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Auto Sync Timer & Shared Daily Bypass Count Controls */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                  {/* Left: Auto Sync Interval Minutes (Default 30m, Unlimited Auto Cycles) */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-black text-white block">
                          ⏱️ Auto Sync Timer Interval (خودکار سنک ٹائمر)
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Default 30m — کم یا زیادہ کریں (ریمیننگ ٹائم آٹو سنک کی کوئی لمٹ نہیں ہوگی)
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-cyan-500/20 border border-cyan-400/30 font-mono font-black text-xs text-cyan-300">
                        Every {pkgSyncMinutes} min
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {[5, 10, 15, 20, 30, 45, 60, 120].map(mins => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setPkgSyncMinutes(mins)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            pkgSyncMinutes === mins
                              ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-black'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                          }`}
                        >
                          {mins === 30 ? '30m (Default)' : `${mins}m`}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[10px] text-slate-400 font-bold shrink-0">Custom (Min):</span>
                      <input
                        type="number"
                        min={1}
                        max={360}
                        value={pkgSyncMinutes}
                        onChange={e => setPkgSyncMinutes(Math.max(1, Math.min(360, Number(e.target.value) || 30)))}
                        className="w-24 px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono font-bold text-white"
                      />
                      <span className="text-[10px] text-emerald-400 font-semibold">
                        ✓ Unlimited Auto-Sync Cycles
                      </span>
                    </div>
                  </div>

                  {/* Right: Shared Daily Manual Bypass Limit (Admin + All Staff Share Same Counter) */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-black text-white block">
                          🔄 Shared Daily Manual Bypass Counts (روزانہ بٹن بائی پاس لمٹ)
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          دکان کے تمام یوزرز (Admin + Staff) کیلئے مشترکہ کاؤنٹر (مثلاً 50 میں سے 1 پریس پر سب کو 49 نظر آئے گا)
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-400/30 font-mono font-black text-xs text-amber-300">
                        {pkgDailyBypassLimit} / Day
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {[5, 10, 25, 50, 100, 200, 500].map(lim => (
                        <button
                          key={lim}
                          type="button"
                          onClick={() => setPkgDailyBypassLimit(lim)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            pkgDailyBypassLimit === lim
                              ? 'bg-amber-500 text-slate-950 border-amber-300 font-black'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                          }`}
                        >
                          {lim} Counts
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-400 font-bold shrink-0">Custom Daily Limit:</span>
                        <input
                          type="number"
                          min={0}
                          max={10000}
                          value={pkgDailyBypassLimit}
                          onChange={e =>
                            setPkgDailyBypassLimit(Math.max(0, Math.min(10000, Number(e.target.value) || 0)))
                          }
                          className="w-24 px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono font-bold text-white"
                        />
                      </div>

                      {/* 15GB Google Drive Vault Package Permission Toggle */}
                      <button
                        type="button"
                        onClick={() => {
                          setPkgAllowDriveVault(v => {
                            const next = !v;
                            setPkgModulesMap(prev => ({ ...prev, google_drive_vault: next }));
                            return next;
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black border flex items-center gap-1 cursor-pointer ${
                          pkgAllowDriveVault
                            ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500/40'
                            : 'bg-rose-600/30 text-rose-300 border-rose-500/40'
                        }`}
                      >
                        {pkgAllowDriveVault ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        <span>15GB Google Drive Vault: {pkgAllowDriveVault ? 'Unlocked' : 'Locked'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Package-Wise Max Staff / User Accounts Limit Control (Default: Basic = 5 Users, Pro = 20 Users) */}
                <div className="bg-slate-950/65 border border-emerald-500/30 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-black text-white block">
                        👥 Package Max Staff / Users Limit (اسٹاف اور یوزرز بنانے کی لمٹ — {selectedPackageTier.toUpperCase()})
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        ہر پیکج کیلئے اسٹاف یوزرز کی زیادہ سے زیادہ تعداد سیٹ کریں (ڈیفالٹ: Free = 0, Basic = 5 Users, Pro = 20 Users)۔ سپر ایڈمن یہاں سے کسی بھی پیکج یا دکان کی یوزر لمٹ کم یا زیادہ کر سکتا ہے۔
                      </span>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 font-mono font-black text-xs text-emerald-300">
                      Max {pkgMaxStaffUsers} Users Allowed
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[0, 2, 3, 5, 10, 15, 20, 30, 50, 100].map(uLim => (
                        <button
                          key={uLim}
                          type="button"
                          onClick={() => setPkgMaxStaffUsers(uLim)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            pkgMaxStaffUsers === uLim
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-black'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                          }`}
                        >
                          {uLim === 0
                            ? '0 (No Staff)'
                            : uLim === 5
                            ? '5 Users (Basic Default)'
                            : uLim === 20
                            ? '20 Users (Pro Default)'
                            : `${uLim} Users`}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400 font-bold shrink-0">Custom Max Users:</span>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={pkgMaxStaffUsers}
                        onChange={e =>
                          setPkgMaxStaffUsers(Math.max(0, Math.min(1000, Math.round(Number(e.target.value) || 0))))
                        }
                        className="w-24 px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono font-bold text-emerald-300 focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>
                </div>

                {/* Per-Package Included Features & Permissions Lock/Unlock Grid (Free vs Basic vs Pro) */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-black text-white block">
                        🔐 Included Permissions for {selectedPackageTier.toUpperCase()} Package (پیکج کے ان لاک اور لاک فیچرز)
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        اس پیکج ({selectedPackageTier.toUpperCase()}) میں جو فیچرز Open/Lock کریں گے وہی فوری (Live) یوزر پروفائل اور SaaS Landing Page دونوں پر خودکار اپڈیٹ ہو جائیں گے۔
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const allTrue: Record<string, boolean> = {};
                          [
                            ...ALL_CONTROLLABLE_MODULES.map(m => m.id),
                            'data_export',
                            'sql_import'
                          ].forEach(k => {
                            allTrue[k] = true;
                          });
                          setPkgModulesMap(allTrue);
                          setPkgAllowDriveVault(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 text-[10px] font-black cursor-pointer"
                      >
                        🔓 Open All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const allFalse: Record<string, boolean> = {};
                          [
                            ...ALL_CONTROLLABLE_MODULES.map(m => m.id),
                            'data_export',
                            'sql_import'
                          ].forEach(k => {
                            allFalse[k] = false;
                          });
                          setPkgModulesMap(allFalse);
                          setPkgAllowDriveVault(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 text-rose-300 border border-rose-500/40 text-[10px] font-black cursor-pointer"
                      >
                        🔒 Lock All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const defMods = {
                            ...(DEFAULT_PACKAGE_POLICIES[selectedPackageTier].packageModules || {})
                          };
                          setPkgModulesMap(defMods);
                          setPkgAllowDriveVault(defMods.google_drive_vault !== false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[10px] font-bold cursor-pointer"
                      >
                        ↺ Reset Defaults
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                    {[
                      ...ALL_CONTROLLABLE_MODULES.map(m => ({
                        id: m.id,
                        label: m.label,
                        urduLabel: m.urduLabel
                      })),
                      {
                        id: 'data_export',
                        label: 'JSON Data Backup',
                        urduLabel: 'ڈیٹا بیک اپ'
                      },
                      {
                        id: 'sql_import',
                        label: 'Smart SQL Import',
                        urduLabel: 'ایس کیو ایل امپورٹ'
                      }
                    ].map(feat => {
                      const isFeatUnlocked =
                        feat.id === 'google_drive_vault'
                          ? pkgAllowDriveVault
                          : pkgModulesMap[feat.id] !== false;
                      return (
                        <button
                          key={feat.id}
                          type="button"
                          onClick={() => {
                            const nextVal = !isFeatUnlocked;
                            setPkgModulesMap(prev => ({
                              ...prev,
                              [feat.id]: nextVal
                            }));
                            if (feat.id === 'google_drive_vault') {
                              setPkgAllowDriveVault(nextVal);
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                            isFeatUnlocked
                              ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                              : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-[10.5px] font-black text-white block truncate">
                              {feat.label}
                            </span>
                            <span className="text-[9.5px] text-slate-400 block truncate">
                              {feat.urduLabel}
                            </span>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 flex items-center gap-0.5 ${
                              isFeatUnlocked
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : 'bg-rose-500/25 text-rose-300'
                            }`}
                          >
                            {isFeatUnlocked ? (
                              <>
                                <Unlock className="w-2.5 h-2.5" />
                                <span>Open</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-2.5 h-2.5" />
                                <span>Lock</span>
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Save Package & Sync Policy Button + Inline Feedback */}
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="text-[11px] text-indigo-200">
                      {selectedShopForModules === 'GLOBAL'
                        ? `💡 Global Mode: Saving will update default settings for the "${selectedPackageTier.toUpperCase()}" package across the platform.`
                        : `💡 Store Mode: Saving will assign "${
                            shops.find(s => s.id === selectedShopForModules)?.shop_name || selectedShopForModules
                          }" to ${selectedPackageTier.toUpperCase()} (${pkgSyncMinutes}m timer · ${pkgDailyBypassLimit} daily bypasses).`}
                    </span>
                    <button
                      type="button"
                      disabled={isSavingPkgPolicy}
                      onClick={handleSavePackageAndSyncPolicy}
                      className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-xs rounded-xl shadow-md cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      {isSavingPkgPolicy
                        ? 'Saving Policy...'
                        : selectedShopForModules === 'GLOBAL'
                        ? `💾 Save ${selectedPackageTier.toUpperCase()} Package Defaults`
                        : `💾 Apply ${selectedPackageTier.toUpperCase()} Package & Limits to Store`}
                    </button>
                  </div>

                  {pkgSaveFeedback && (
                    <div
                      className={`p-2.5 rounded-xl border text-[11px] font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-in fade-in ${
                        pkgSaveFeedback.ok
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                      }`}
                    >
                      <span>{pkgSaveFeedback.text}</span>
                      {!pkgSaveFeedback.ok && !isFirebaseMasterVerified && (
                        <button
                          type="button"
                          onClick={handleVerifyMasterGoogleCloudAuth}
                          disabled={isVerifyingCloudAuth}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-[10.5px] font-black shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          {isVerifyingCloudAuth ? 'Verifying...' : '🔐 Verify Cloud Auth (Google)'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* 11 Core POS Modules Grid (Lock / Unlock Buttons) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_CONTROLLABLE_MODULES.map(mod => {
              const isGlobalEnabled = moduleConfig.globalModules[mod.id] !== false;
              const shopOverrides =
                selectedShopForModules !== 'GLOBAL'
                  ? moduleConfig.shopOverrides[selectedShopForModules]
                  : undefined;
              const isUnlocked =
                selectedShopForModules === 'GLOBAL'
                  ? isGlobalEnabled
                  : typeof shopOverrides?.[mod.id] === 'boolean'
                  ? shopOverrides[mod.id]!
                  : isGlobalEnabled;

              return (
                <div
                  key={mod.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 min-w-0 ${
                    isUnlocked
                      ? 'bg-white border-slate-200/90 shadow-xs'
                      : 'bg-rose-50/40 border-rose-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isUnlocked ? (
                          <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        )}
                        <h3 className="font-black text-xs text-slate-900 truncate">{mod.label}</h3>
                      </div>
                      <span className="text-[11px] font-bold text-indigo-600 block mt-0.5 truncate">
                        {mod.urduLabel}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleModule(mod.id, false)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 cursor-pointer transition-all border ${
                        isUnlocked
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-xs'
                      }`}
                      title={isUnlocked ? 'Click to Lock Option' : 'Click to Unlock Option'}
                    >
                      {isUnlocked ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-1.5 pt-2 border-t border-slate-100 text-[10px]">
                    <span className="font-mono text-slate-400">ID: {mod.id}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold uppercase flex items-center gap-1 ${
                        isUnlocked
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isUnlocked ? '🔓 Unlocked (Open)' : '🔒 Locked (Visible & Locked)'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Store Admin / Manager / Staff Role Permissions Lock/Unlock Control inside Super Admin */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4 overflow-hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-black text-sm text-slate-900 flex items-center gap-2 flex-wrap">
                  <Lock className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="leading-snug">
                    Store Users &amp; Manager Role Permissions (Lock / Unlock) —{' '}
                    <span className="text-purple-700">
                      {selectedShopForModules === 'GLOBAL'
                        ? currentShop?.shop_name || shops[0]?.shop_name || 'Current Store'
                        : shops.find(s => s.id === selectedShopForModules)?.shop_name || selectedShopForModules}
                    </span>
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed" dir="rtl">
                  سپر ایڈمن بھی یہاں سے کسی بھی دکان کے مینیجر (Manager)، کیشیئر (Cashier) یا سیلزمین (Salesman) کے تمام آپشنز کو لاک (🔒) یا ان لاک (🔓) کر سکتا ہے۔
                </p>
              </div>

              <div className="grid grid-cols-3 sm:flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-full lg:w-auto shrink-0">
                {(['manager', 'cashier', 'salesman'] as const).map(role => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedStaffRoleTarget(role)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-black uppercase transition-all cursor-pointer text-center ${
                      selectedStaffRoleTarget === role
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {ALL_STAFF_CONTROLLABLE_MODULES.map(mod => {
                const isUnlocked =
                  shopStaffPermConfig.rolePermissions[selectedStaffRoleTarget]?.modules?.[mod.id] !== false;
                return (
                  <div
                    key={mod.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 min-w-0 ${
                      isUnlocked
                        ? 'bg-slate-50/70 border-slate-200'
                        : 'bg-rose-50/50 border-rose-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-slate-900 block truncate">{mod.label}</span>
                      <span className="text-[10px] font-bold text-purple-600 block truncate">
                        {mod.urduLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleShopStaffRoleModule(mod.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black flex items-center gap-1 shrink-0 cursor-pointer border ${
                        isUnlocked
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                          : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700'
                      }`}
                    >
                      {isUnlocked ? (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="text-[11px] font-black text-slate-700 uppercase block mb-2">
                {selectedStaffRoleTarget.toUpperCase()} Action Permissions (Add / Edit / Delete):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {ALL_STAFF_CONTROLLABLE_ACTIONS.map(act => {
                  const isUnlocked =
                    shopStaffPermConfig.rolePermissions[selectedStaffRoleTarget]?.actions?.[act.id] !== false;
                  return (
                    <div
                      key={act.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 min-w-0 ${
                        isUnlocked
                          ? 'bg-slate-50/70 border-slate-200'
                          : 'bg-rose-50/50 border-rose-200'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-bold text-slate-900 block truncate">{act.label}</span>
                        <span className="text-[10px] font-bold text-indigo-600 block truncate">
                          {act.urduLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleShopStaffRoleAction(act.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black flex items-center gap-1 shrink-0 cursor-pointer border ${
                          isUnlocked
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                            : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700'
                        }`}
                      >
                        {isUnlocked ? (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Unlocked</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Data Update Delay Time & Loading Wheel Master Control (All Accounts) */}
          <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-950 text-white rounded-2xl p-5 border border-indigo-500/30 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 shrink-0 mt-0.5">
                  <RefreshCw className="w-5 h-5 animate-spin" style={{ animationDuration: '3s' }} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-black text-sm text-white">
                      Data Update Delayed Time &amp; Loading Wheel (All Accounts)
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase">
                      Active: {((moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000) / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-200/80 mt-0.5 leading-relaxed">
                    جب کوئی بھی اینٹری شامل (Add)، تبدیل (Edit) یا ڈیلیٹ (Delete) کی جائے تو مقررہ وقت تک لوڈنگ وھیل (Loading Wheel) نظر آئے گا تاکہ یوزر کو واضح پتہ چلے کہ ڈیٹا اپڈیٹ ہو گیا ہے۔ (Default: 1.0 sec)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const activeMs = moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000;
                  triggerMutationLoader(
                    'edit',
                    'سپر ایڈمن ٹیسٹ: ڈیٹا اپڈیٹ لوڈنگ وھیل چیک ہو رہا ہے...',
                    'Super Admin Test: Verifying Loading Wheel & Delay...',
                    Math.max(500, activeMs)
                  );
                }}
                className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 shadow-md cursor-pointer shrink-0 self-start sm:self-center active:scale-95 transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Test Loading Wheel</span>
              </button>
            </div>

            {/* Preset Buttons & Custom Slider */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-indigo-200 block">
                  Quick Delay Presets (کم یا زیادہ کریں - تمام اکاؤنٹس کیلئے):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '0.5 sec', ms: 500 },
                    { label: '1.0 sec (Default)', ms: 1000 },
                    { label: '1.5 sec', ms: 1500 },
                    { label: '2.0 sec', ms: 2000 },
                    { label: '3.0 sec', ms: 3000 },
                    { label: '5.0 sec', ms: 5000 },
                    { label: '0s (Instant)', ms: 0 }
                  ].map(preset => {
                    const currentMs = moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000;
                    const isSelected = currentMs === preset.ms;
                    return (
                      <button
                        key={preset.ms}
                        type="button"
                        onClick={() => handleUpdateDelayTime(preset.ms)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-500 text-white border-indigo-300 shadow-md shadow-indigo-500/30'
                            : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-900/90 p-3.5 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-300">
                    Fine-Tune Delay Slider (0.0s — 10.0s):
                  </span>
                  <span className="font-mono font-black text-sm text-amber-400">
                    {((moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000) / 1000).toFixed(1)} sec ({moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000} ms)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateDelayTime(
                        Math.max(0, (moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000) - 500)
                      )
                    }
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-black border border-slate-700 cursor-pointer"
                    title="Decrease by 0.5 sec"
                  >
                    -0.5s
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={10000}
                    step={100}
                    value={moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000}
                    onChange={e => handleUpdateDelayTime(Number(e.target.value))}
                    className="w-full accent-indigo-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateDelayTime(
                        Math.min(10000, (moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000) + 500)
                      )
                    }
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-black border border-slate-700 cursor-pointer"
                    title="Increase by 0.5 sec"
                  >
                    +0.5s
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Platform Feature & Function Permissions (Lock / Unlock Buttons) */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h3 className="font-black text-sm text-slate-900">
                  Global Function &amp; Security Permissions (Lock / Unlock)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Control multi-user registration, staff creation, data export, SQL imports, and password policies via Lock / Unlock.
                </p>
              </div>
              {isFirebaseMasterVerified ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black shrink-0 self-start sm:self-auto">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Cloud Sync Active</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleVerifyMasterGoogleCloudAuth}
                  disabled={isVerifyingCloudAuth}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black shrink-0 self-start sm:self-auto cursor-pointer shadow-xs"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{isVerifyingCloudAuth ? 'Verifying...' : 'Verify Gmail to Sync Cloud'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                {
                  key: 'allowShopSignup' as const,
                  title: 'Allow New Shop Sign Up',
                  desc: 'Allow new store owners to register accounts from the Login screen'
                },
                {
                  key: 'allowStaffCreation' as const,
                  title: 'Allow Staff Account Creation',
                  desc: 'Allow store owners to create NH- cashier, manager & salesman accounts'
                },
                {
                  key: 'allowStaffDeleteTransactions' as const,
                  title: 'Allow Staff Record Deletion',
                  desc: 'Permit non-owner staff to delete transactions into Trash'
                },
                {
                  key: 'allowDataExport' as const,
                  title: 'Allow JSON Data Backup / Export',
                  desc: 'Allow store admins to download local JSON backups from Sidebar'
                },
                {
                  key: 'allowSqlImport' as const,
                  title: 'Allow Smart SQL Dump Import',
                  desc: 'Allow store admins to import .sql database files'
                },
                {
                  key: 'allowGoogleDriveVault' as const,
                  title: 'Allow 15GB Google Drive Receipt Vault',
                  desc: 'Allow shops to save Sending, Receiving & Bill payment screenshots to their 15GB Google Drive'
                },
                {
                  key: 'requireStrongPasswords' as const,
                  title: 'Enforce 6+ Char Passwords & PBKDF2',
                  desc: 'Require minimum 6-character passwords hashed via Server Core'
                }
              ].map(item => {
                const enabled = moduleConfig.featurePermissions[item.key] !== false;
                return (
                  <div
                    key={item.key}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 min-w-0 ${
                      enabled
                        ? 'border-slate-200 bg-slate-50/70'
                        : 'border-rose-200 bg-rose-50/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-slate-900 block leading-snug">{item.title}</span>
                      <span className="text-[10px] text-slate-500 leading-tight block mt-0.5">
                        {item.desc}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePermission(item.key)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 shrink-0 cursor-pointer transition-all border ${
                        enabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-xs'
                      }`}
                    >
                      {enabled ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: SYSTEM DIAGNOSTICS & END-TO-END MODULE TESTER                      */}
      {/* ========================================================================= */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-600" />
                <span>Automated System &amp; Module Verification Suite</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Tests Netlify Functions (`authCore.js`), PBKDF2 hashing, Super Admin JWT, OTP HMAC challenges, and all POS modules.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunDiagnostics}
              disabled={isRunningDiag}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-600/20 cursor-pointer self-start sm:self-auto"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isRunningDiag ? 'Running Full Checks...' : 'Run All Module Tests Now'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {diagResults.map(res => (
              <div
                key={res.moduleId}
                className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {res.status === 'passed' ? (
                      <span className="p-1 rounded-lg bg-emerald-100 text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="p-1 rounded-lg bg-amber-100 text-amber-700">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <h3 className="font-black text-xs text-slate-900">{res.moduleName}</h3>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed pl-7">{res.details}</p>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      res.status === 'passed'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {res.status}
                  </span>
                  <span className="block text-[10px] font-mono text-slate-400 mt-1">
                    {res.latencyMs} ms
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: LIVE DATABASE & AUDIT LOGS                                         */}
      {/* ========================================================================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-4">
          {/* Platform Analytics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              <span className="text-[11px] text-slate-500 font-bold block uppercase">Registered Shops</span>
              <div className="text-2xl font-black font-mono text-slate-900 mt-1">
                {metrics?.totalShops || shops.length}
              </div>
              <span className="text-[10px] text-emerald-600 font-semibold">100% Multi-Tenant Isolated</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              <span className="text-[11px] text-slate-500 font-bold block uppercase">Active Stores</span>
              <div className="text-2xl font-black font-mono text-emerald-600 mt-1">
                {metrics?.activeShopsCount || shops.filter(s => s.is_active).length}
              </div>
              <span className="text-[10px] text-slate-500 font-medium">Real-time operation ready</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              <span className="text-[11px] text-slate-500 font-bold block uppercase">Database Health</span>
              <div className="text-base font-black text-indigo-600 mt-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                <span>Cloud Synced</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                Status: {firebaseSyncStatus}
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              <span className="text-[11px] text-slate-500 font-bold block uppercase">Live Audit Events</span>
              <div className="text-2xl font-black font-mono text-slate-900 mt-1">{auditLogs.length}</div>
              <span className="text-[10px] text-slate-500 font-semibold">Multi-store activity feed</span>
            </div>
          </div>

          {/* Audit Logs Filter Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-600">Filter Severity:</span>
              <div className="flex gap-1">
                {(['all', 'info', 'warn'] as const).map(sev => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSelectedSeverity(sev)}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] uppercase transition-colors cursor-pointer ${
                      selectedSeverity === sev
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-slate-500 text-[11px]">
              Showing <b className="text-slate-800 font-mono">{filteredLogs.length}</b> live events
            </div>
          </div>

          {/* Real-time Audit Logs Stream */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-black text-sm text-slate-800 flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
                <span>Live System Audit Log Stream (All Stores)</span>
              </h3>
              <span className="text-[10px] text-slate-400 font-mono">Auto-refreshed</span>
            </div>

            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
              {filteredLogs.length > 0 ? (
                filteredLogs.map(log => (
                  <div
                    key={log.id}
                    className="p-3.5 hover:bg-slate-50/80 transition-colors text-xs flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                            log.severity === 'warn'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-indigo-100 text-indigo-900'
                          }`}
                        >
                          {log.action}
                        </span>
                        <span className="font-bold text-slate-900">{log.shop_name}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">
                          By {log.user_name} ({log.user_role})
                        </span>
                      </div>
                      <p className="text-slate-600 text-[11px] font-medium leading-relaxed">{log.details}</p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-mono text-[10px] text-slate-400 flex items-center gap-1 justify-end">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                      </span>
                      <span className="text-[9px] text-slate-400 block mt-0.5 font-mono">
                        {new Date(log.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  No audit logs recorded for this criteria.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: SECURITY & MASTER AUTH                                             */}
      {/* ========================================================================= */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Master Key Configuration Box */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm text-slate-900">Master Secret Security Key</h3>
                <p className="text-[11px] text-slate-500">
                  Synced with Netlify Server Core (`authCore.js`) &amp; Firebase Cloud Functions ready
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70 text-xs space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="text-[10px] text-slate-500 uppercase font-bold">
                  Authorized Master Emails
                </span>
                <span className="text-[10px] px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded">
                  Server Protected
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {MASTER_SUPER_ADMIN_EMAILS.map(email => (
                  <span
                    key={email}
                    className="px-2 py-0.5 bg-white border border-slate-200 rounded-md font-mono text-[10px] text-slate-700 font-semibold"
                  >
                    {email}
                  </span>
                ))}
              </div>
            </div>

            <form onSubmit={handleUpdateSecretKey} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  New Master Secret Key (Minimum 6 characters)
                </label>
                <input
                  type="text"
                  value={newSecretKey}
                  onChange={e => setNewSecretKey(e.target.value)}
                  placeholder="e.g. NH-MASTER-2026-X"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs font-bold focus:outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>

              {secretUpdateMsg && (
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 font-bold text-[11px]">
                  {secretUpdateMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs transition-all active:scale-[0.98] cursor-pointer"
              >
                Save New Master Secret Key
              </button>
            </form>
          </div>

          {/* Advanced Targeted System Maintenance Studio (Users & Shops Only — Super Admin Always Exempt) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-orange-50 text-orange-600">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-black text-sm text-slate-900">
                      Targeted System Maintenance Studio
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black">
                      <ShieldCheck className="w-3 h-3" />
                      Super Admin Always Exempt
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Sirf targeted users/shops/packages par maintenance chalegi — aap ki apni screen kabhi lock nahi hogi
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black border ${
                    maintenanceCloudStatus === 'saving'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : maintenanceCloudStatus === 'error'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {maintenanceCloudStatus === 'saving'
                    ? 'Cloud Syncing...'
                    : maintenanceCloudStatus === 'error'
                    ? 'Local Cached (Verify Google)'
                    : 'Cloud Ready'}
                </span>
                {!isFirebaseMasterVerified && (
                  <button
                    type="button"
                    onClick={handleVerifyMasterGoogleCloudAuth}
                    disabled={isVerifyingCloudAuth}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                  >
                    {isVerifyingCloudAuth ? 'Verifying...' : 'Verify Google Auth'}
                  </button>
                )}
              </div>
            </div>

            {/* Master Toggle + Live Affected Audience Summary */}
            {(() => {
              const matchedShopsCount = shops.filter(s =>
                superAdminService.doesShopMatchMaintenance(maintenanceConfig, s)
              ).length;
              return (
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${
                    isMaintenanceMode
                      ? 'border-orange-300 bg-orange-50/80'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-xs text-slate-900">
                        Maintenance Lockdown Status:
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          isMaintenanceMode
                            ? 'bg-orange-600 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {isMaintenanceMode ? 'ACTIVE ON TARGETS' : 'OFF (NORMAL)'}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-600 block">
                      Matching <strong>{matchedShopsCount}</strong> of <strong>{shops.length}</strong> registered shops •{' '}
                      Scope:{' '}
                      <strong>
                        {maintenanceConfig.targetRoles === 'staff_only'
                          ? 'Staff Only'
                          : maintenanceConfig.targetRoles === 'admin_only'
                          ? 'Store Admins Only'
                          : 'Admins & Staff'}
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleMaintenanceMode()}
                    className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                      isMaintenanceMode ? 'bg-orange-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        isMaintenanceMode ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })()}

            {/* Step 1: Target Mode Selection */}
            <div className="space-y-2">
              <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wide">
                1. Target Mode (Kisko Maintenance Mein Daalna Hai?)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'all',
                      title: 'All User Shops',
                      desc: 'Sab shops par (Optional Exclusions)'
                    },
                    {
                      id: 'package',
                      title: 'Package-Wise',
                      desc: 'Free, Basic, Pro ya Trial filter'
                    },
                    {
                      id: 'shops',
                      title: 'Single / Multiple Shops',
                      desc: 'Ek ya multiple shops khud chunein'
                    }
                  ] as Array<{ id: MaintenanceTargetMode; title: string; desc: string }>
                ).map(mode => {
                  const active = maintenanceConfig.targetMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => void updateMaintenanceConfig({ targetMode: mode.id })}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-orange-50 border-orange-500 ring-1 ring-orange-400 shadow-xs'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-black text-xs ${
                            active ? 'text-orange-900' : 'text-slate-800'
                          }`}
                        >
                          {mode.title}
                        </span>
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center text-[9px] ${
                            active
                              ? 'bg-orange-600 border-orange-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {active ? '✓' : ''}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">{mode.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Target Selector Area */}
            {maintenanceConfig.targetMode === 'all' && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    All active user shops included ({shops.length - maintenanceConfig.excludedShopIds.length} active,{' '}
                    {maintenanceConfig.excludedShopIds.length} excluded)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowExcludeShopsPicker(prev => !prev)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {showExcludeShopsPicker
                      ? 'Hide Excluded List'
                      : `Exclude VIP / Specific Shops (${maintenanceConfig.excludedShopIds.length})`}
                  </button>
                </div>
                {showExcludeShopsPicker && (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <p className="text-[10px] text-slate-500">
                      Jin shops par tick kareinge woh maintenance se bache rahenge (Exempt):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                      {shops.map(s => {
                        const isExcluded = maintenanceConfig.excludedShopIds.includes(s.id);
                        return (
                          <label
                            key={s.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                              isExcluded
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <input
                                type="checkbox"
                                checked={isExcluded}
                                onChange={() => {
                                  const nextEx = isExcluded
                                    ? maintenanceConfig.excludedShopIds.filter(id => id !== s.id)
                                    : [...maintenanceConfig.excludedShopIds, s.id];
                                  void updateMaintenanceConfig({ excludedShopIds: nextEx });
                                }}
                                className="rounded text-emerald-600"
                              />
                              <span className="truncate font-semibold">{s.shop_name}</span>
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {isExcluded ? 'Exempt' : 'Included'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {maintenanceConfig.targetMode === 'package' && (
              <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-amber-950">
                    Select Package Tiers for Maintenance:
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 cursor-pointer bg-white px-2.5 py-1 rounded-lg border border-amber-200">
                    <input
                      type="checkbox"
                      checked={Boolean(maintenanceConfig.includeTrialOnly)}
                      onChange={e =>
                        void updateMaintenanceConfig({ includeTrialOnly: e.target.checked })
                      }
                      className="rounded text-orange-600"
                    />
                    <span>7-Day Trial Accounts Only</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['free', 'basic', 'pro'] as ShopPackageType[]).map(pkg => {
                    const checked = maintenanceConfig.targetPackages.includes(pkg);
                    const matchingInPkg = shops.filter(s => {
                      const sub = superAdminService.getShopPackageSubscriptionStatus(s.id);
                      const eff = sub.effectivePackageType || s.package_type || 'free';
                      if (eff !== pkg) return false;
                      if (maintenanceConfig.includeTrialOnly && !sub.isTrial) return false;
                      return true;
                    }).length;
                    return (
                      <button
                        key={pkg}
                        type="button"
                        onClick={() => {
                          const nextPkgs = checked
                            ? maintenanceConfig.targetPackages.filter(p => p !== pkg)
                            : [...maintenanceConfig.targetPackages, pkg];
                          void updateMaintenanceConfig({ targetPackages: nextPkgs });
                        }}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          checked
                            ? 'bg-orange-600 text-white border-orange-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-black text-xs uppercase">{pkg} Plan</span>
                          <span className="text-xs font-black">{checked ? '☑' : '☐'}</span>
                        </div>
                        <span
                          className={`text-[11px] block mt-1 ${
                            checked ? 'text-orange-100' : 'text-slate-500'
                          }`}
                        >
                          {matchingInPkg} matching shop(s)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {maintenanceConfig.targetMode === 'shops' && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-800">
                    Select Single or Multiple Shops ({maintenanceConfig.targetShopIds.length} Selected)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'free', 'basic', 'pro'] as const).map(pkg => (
                      <button
                        key={pkg}
                        type="button"
                        onClick={() => setMaintShopPkgFilter(pkg)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border cursor-pointer ${
                          maintShopPkgFilter === pkg
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {pkg}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const filteredTargetShops = shops.filter(s => {
                    const sub = superAdminService.getShopPackageSubscriptionStatus(s.id);
                    const effPkg = sub.effectivePackageType || s.package_type || 'free';
                    if (maintShopPkgFilter !== 'all' && effPkg !== maintShopPkgFilter) return false;
                    const q = maintShopSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      s.shop_name.toLowerCase().includes(q) ||
                      s.owner_name.toLowerCase().includes(q) ||
                      (s.owner_email || '').toLowerCase().includes(q) ||
                      (s.phone || '').toLowerCase().includes(q) ||
                      (s.city || '').toLowerCase().includes(q)
                    );
                  });

                  return (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 min-w-[180px]">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={maintShopSearch}
                            onChange={e => setMaintShopSearch(e.target.value)}
                            placeholder="Search by shop name, owner, city, phone..."
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const visibleIds = filteredTargetShops.map(s => s.id);
                            const merged = Array.from(
                              new Set([...maintenanceConfig.targetShopIds, ...visibleIds])
                            );
                            void updateMaintenanceConfig({ targetShopIds: merged });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Select All ({filteredTargetShops.length})
                        </button>
                        {maintenanceConfig.targetShopIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void updateMaintenanceConfig({ targetShopIds: [] })}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                          >
                            Clear All
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                        {filteredTargetShops.length === 0 ? (
                          <p className="text-xs text-slate-400 py-3 col-span-full text-center">
                            No shops match your search filter.
                          </p>
                        ) : (
                          filteredTargetShops.map(s => {
                            const selected = maintenanceConfig.targetShopIds.includes(s.id);
                            const sub = superAdminService.getShopPackageSubscriptionStatus(s.id);
                            const effPkg = sub.effectivePackageType || s.package_type || 'free';
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  const nextIds = selected
                                    ? maintenanceConfig.targetShopIds.filter(id => id !== s.id)
                                    : [...maintenanceConfig.targetShopIds, s.id];
                                  void updateMaintenanceConfig({ targetShopIds: nextIds });
                                }}
                                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                  selected
                                    ? 'bg-orange-50 border-orange-500 ring-1 ring-orange-300'
                                    : 'bg-white border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-black text-slate-900 truncate">
                                      {selected ? '☑ ' : '☐ '}
                                      {s.shop_name}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-500 block truncate">
                                    {s.owner_name}
                                    {s.city ? ` • ${s.city}` : ''}
                                  </span>
                                </div>
                                <div className="flex flex-col items-end gap-0.5 shrink-0">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                      effPkg === 'pro'
                                        ? 'bg-purple-100 text-purple-800'
                                        : effPkg === 'basic'
                                        ? 'bg-indigo-100 text-indigo-800'
                                        : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {effPkg}
                                  </span>
                                  {sub.isTrial && (
                                    <span className="text-[8px] font-bold text-amber-700">
                                      TRIAL
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {/* Step 2: Role Scope & Estimated Duration */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-black text-slate-700">
                  2. User Role Scope (Kaunse Users Block Hon?)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Admin + Staff' },
                      { id: 'staff_only', label: 'Staff Only' },
                      { id: 'admin_only', label: 'Admins Only' }
                    ] as Array<{ id: MaintenanceTargetRoleScope; label: string }>
                  ).map(r => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => void updateMaintenanceConfig({ targetRoles: r.id })}
                      className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        maintenanceConfig.targetRoles === r.id
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-black text-slate-700">
                  3. Estimated Maintenance Duration / Timer
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MAINTENANCE_DURATION_PRESETS.map(d => (
                    <button
                      key={d.minutes}
                      type="button"
                      onClick={() => void updateMaintenanceConfig({ durationMinutes: d.minutes })}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        maintenanceConfig.durationMinutes === d.minutes
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 3: Maintenance Notice & Quick Templates */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-black text-slate-700">
                  4. Broadcasted Maintenance Message / Notice:
                </label>
                <div className="flex flex-wrap gap-1">
                  {MAINTENANCE_NOTICE_PRESETS.map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setMaintNoticeDraft(preset.notice)}
                      className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={maintNoticeDraft}
                onChange={e => setMaintNoticeDraft(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:outline-none focus:border-indigo-500"
                placeholder="Enter alert message displayed on targeted user screens..."
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-slate-500">
                  {maintenanceConfig.endsAt
                    ? `Active Countdown Ends: ${new Date(maintenanceConfig.endsAt).toLocaleTimeString()}`
                    : 'Timer starts automatically when Maintenance is switched ON'}
                </span>
                <button
                  type="button"
                  disabled={isSavingMaint}
                  onClick={async () => {
                    setIsSavingMaint(true);
                    const ok = await updateMaintenanceConfig({ notice: maintNoticeDraft });
                    setIsSavingMaint(false);
                    setMaintFeedback(
                      ok
                        ? {
                            ok: true,
                            text: '✓ Targeted Maintenance settings & notice live Cloud par sync ho gaye (Super Admin exempt)!'
                          }
                        : {
                            ok: false,
                            text: '⚠️ Local cache updated. Live Cloud sync ke liye upar "Verify Google Auth" par click karein.'
                          }
                    );
                    setTimeout(() => setMaintFeedback(null), 5000);
                  }}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs shadow-xs cursor-pointer"
                >
                  {isSavingMaint ? 'Publishing...' : 'Save & Broadcast Maintenance Notice'}
                </button>
              </div>
              {maintFeedback && (
                <div
                  className={`p-2.5 rounded-xl text-xs font-bold border ${
                    maintFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {maintFeedback.text}
                </div>
              )}
            </div>

            {/* Quick Data Update Delay Control inside Master Security Tab as well */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Data Update Delay &amp; Loading Wheel:</span>
                </span>
                <span className="font-mono font-black text-xs text-indigo-600">
                  {((moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000) / 1000).toFixed(1)} sec
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[500, 1000, 1500, 2000, 3000].map(ms => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => handleUpdateDelayTime(ms)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      (moduleConfig.featurePermissions.dataUpdateDelayMs ?? 1000) === ms
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {(ms / 1000).toFixed(1)}s{ms === 1000 ? ' (Default)' : ''}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 7: SUPER ADMIN ONLY RICH PUSH NOTIFICATIONS STUDIO (PHASE 2)          */}
      {/* ========================================================================= */}
      {activeTab === 'push' && (
        <SuperAdminPushPanel
          shops={shops}
          senderEmail={currentUser?.email || MASTER_EMAIL}
          senderName={currentUser?.name || 'Super Admin'}
          isFirebaseMasterVerified={isFirebaseMasterVerified}
          isVerifyingCloudAuth={isVerifyingCloudAuth}
          onVerifyMasterGoogleCloudAuth={handleVerifyMasterGoogleCloudAuth}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 8: SUPER ADMIN 90-DAY PERMANENT DELETE ARCHIVE ("DELETE ENTRIES")     */}
      {/* ========================================================================= */}
      {activeTab === 'deleted_entries' && (
        <SuperAdminDeletedEntriesPanel
          shops={shops}
          isFirebaseMasterVerified={isFirebaseMasterVerified}
          isVerifyingCloudAuth={isVerifyingCloudAuth}
          onVerifyMasterGoogleCloudAuth={handleVerifyMasterGoogleCloudAuth}
          onCountChange={setDeletedEntriesCount}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 9: ON-DEMAND USER ACTIVITY & SESSION INTELLIGENCE (0% SERVERLESS)     */}
      {/* ========================================================================= */}
      {activeTab === 'user_activity' && (
        <SuperAdminUserActivityView
          shops={shops}
          isRefreshing={isLoading}
          onRefreshShops={loadData}
          onInspectShop={setInspectShop}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 10: VIDEO GUIDE MANAGER (YOUTUBE TUTORIALS FOR ALL STORES)            */}
      {/* ========================================================================= */}
      {activeTab === 'video_guide' && (
        <SuperAdminVideoGuideView
          isFirebaseMasterVerified={isFirebaseMasterVerified}
          isVerifyingCloudAuth={isVerifyingCloudAuth}
          onVerifyMasterGoogleCloudAuth={handleVerifyMasterGoogleCloudAuth}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 11: PACKAGES INFORMATION (SIM PACKAGES MASTER MANAGER)                */}
      {/* ========================================================================= */}
      {activeTab === 'packages_info' && (
        <SuperAdminPackagesInfoView
          isFirebaseMasterVerified={isFirebaseMasterVerified}
          isVerifyingCloudAuth={isVerifyingCloudAuth}
          onVerifyMasterGoogleCloudAuth={handleVerifyMasterGoogleCloudAuth}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 12: AI BOT LEARNING INBOX & 1-CLICK TEACH BOT                         */}
      {/* ========================================================================= */}
      {activeTab === 'ai_bot_learning' && (
        <SuperAdminAiBotPanel
          isFirebaseMasterVerified={isFirebaseMasterVerified}
          isVerifyingCloudAuth={isVerifyingCloudAuth}
          onVerifyMasterGoogleCloudAuth={handleVerifyMasterGoogleCloudAuth}
          currentAdminEmail={currentUser?.email || MASTER_EMAIL}
          shops={shops}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 13: SUBSCRIPTION PAYMENT LEDGER & STORE HEALTH SCORE                  */}
      {/* ========================================================================= */}
      {activeTab === 'billing_health' && (
        <SuperAdminBillingHealthView
          shops={shops}
          shopUsageRows={shopUsageRows}
          moduleConfig={moduleConfig}
          auditLogs={auditLogs}
          isFirebaseMasterVerified={isFirebaseMasterVerified}
          isVerifyingCloudAuth={isVerifyingCloudAuth}
          onVerifyMasterGoogleCloudAuth={handleVerifyMasterGoogleCloudAuth}
          currentAdminEmail={currentUser?.email || MASTER_EMAIL}
          onInspectShop={shop => setInspectShop(shop)}
          onRefreshPlatformData={loadData}
        />
      )}

      {/* Store Inspection Modal */}
      {inspectShop && (() => {
        const sub = superAdminService.getShopPackageSubscriptionStatus(inspectShop.id);
        const policy = superAdminService.getShopEffectiveSyncPolicy(inspectShop.id);
        const pkgLabel =
          sub.configuredPackageType === 'pro'
            ? 'PRO'
            : sub.configuredPackageType === 'basic'
            ? 'BASIC'
            : 'FREE';
        const formattedCreatedAt = (() => {
          if (!inspectShop.created_at) return 'Not available';
          const parsed = new Date(inspectShop.created_at);
          if (Number.isNaN(parsed.getTime())) return inspectShop.created_at;
          return (
            parsed.toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric'
            }) +
            ' · ' +
            parsed.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true
            })
          );
        })();
        const packageStartText = sub.activatedAt
          ? sub.formattedActivatedAt
          : sub.configuredPackageType === 'free'
          ? 'Default (Free)'
          : 'Not set';
        const packageEndText = sub.expiresAt
          ? sub.formattedExpiresAt
          : sub.configuredPackageType === 'free'
          ? 'Free Forever'
          : 'Unlimited / No Expiry';
        const remainingBadge =
          sub.expiresAt && sub.remainingDays !== null
            ? sub.isExpired
              ? `Expired (${Math.abs(sub.remainingDays)}d ago)`
              : sub.remainingDays === 0
              ? 'Ends Today'
              : `${sub.remainingDays} days left`
            : null;

        const cleanPhoneDisplay = inspectShop.phone?.trim() || '';
        const waPhone = formatWhatsAppNumber(cleanPhoneDisplay);
        const defaultWaText = `Assalam-o-Alaikum ${inspectShop.owner_name || inspectShop.shop_name}, `;
        const waDirectUrl = waPhone
          ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
              inspectReminderMessage.trim() || defaultWaText
            )}`
          : '';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-5 h-5 text-indigo-600 shrink-0" />
                  <h3 className="font-black text-base text-slate-900 truncate">{inspectShop.shop_name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectShop(null)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {/* Admin / Owner Name */}
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Admin / Owner Name</span>
                  <span className="font-bold text-slate-800 block mt-0.5 break-words">
                    {inspectShop.owner_name || 'Not set'}
                  </span>
                </div>

                {/* Owner Email */}
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Owner Email</span>
                  <span className="font-bold text-slate-800 font-mono text-[11px] break-all block mt-0.5">
                    {inspectShop.owner_email || 'None'}
                  </span>
                </div>

                {/* Mobile Number + WhatsApp Templates Picker */}
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Mobile Number</span>
                  {waPhone ? (
                    <div className="flex items-center justify-between gap-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() => openWhatsAppTemplatesForShop(inspectShop)}
                        title="Open WhatsApp Templates"
                        className="font-bold text-slate-800 hover:text-emerald-700 font-mono flex items-center gap-1 break-all text-left transition-colors cursor-pointer"
                      >
                        <Phone className="w-3 h-3 text-indigo-500 shrink-0" />
                        <span>{cleanPhoneDisplay}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openWhatsAppTemplatesForShop(inspectShop)}
                        title="WhatsApp Templates & Direct Send"
                        aria-label="Open WhatsApp Templates"
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs shrink-0 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <span className="font-bold text-slate-500 font-mono flex items-center gap-1 mt-0.5 break-all">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{cleanPhoneDisplay || 'Not provided'}</span>
                    </span>
                  )}
                </div>

                {/* Account Created Date */}
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Account Created</span>
                  <span className="font-bold text-slate-800 flex items-center gap-1 mt-0.5 text-[11px]">
                    <Calendar className="w-3 h-3 text-slate-500 shrink-0" />
                    <span>{formattedCreatedAt}</span>
                  </span>
                </div>

                {/* Active Package Summary */}
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl col-span-2 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span className="text-[10px] text-indigo-700 font-bold uppercase block">
                        Active Package Plan
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md font-black text-[11px] tracking-wide ${
                            sub.isExpired
                              ? 'bg-rose-100 text-rose-700'
                              : sub.configuredPackageType === 'pro'
                              ? 'bg-indigo-600 text-white'
                              : sub.configuredPackageType === 'basic'
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {pkgLabel}
                          {sub.isTrial ? ' (TRIAL)' : ''}
                        </span>
                        <span className="text-[11px] font-bold text-slate-700">
                          {sub.durationLabel || policy.packageLabel}
                        </span>
                      </div>
                    </div>
                    {remainingBadge && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                          sub.isExpired
                            ? 'bg-rose-100 text-rose-700'
                            : sub.isExpiringSoon
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {remainingBadge}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-indigo-200/70">
                    <div>
                      <span className="text-[10px] text-indigo-600/80 font-bold uppercase block">
                        Package Start Date
                      </span>
                      <span className="font-bold text-slate-900 font-mono text-[11px] block mt-0.5">
                        {packageStartText}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-indigo-600/80 font-bold uppercase block">
                        Package End Date
                      </span>
                      <span
                        className={`font-bold font-mono text-[11px] block mt-0.5 ${
                          sub.isExpired ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        {packageEndText}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Shop Address */}
                <div className="p-3 bg-slate-50 rounded-xl col-span-2">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Shop Address</span>
                  <span className="font-bold text-slate-800 block mt-0.5 break-words">
                    {inspectShop.address?.trim() || 'Not provided'}
                  </span>
                </div>

                {/* Location (Province / District / City) */}
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl col-span-2">
                  <span className="text-[10px] text-emerald-700 font-bold uppercase block">
                    Location (Province / District / City)
                  </span>
                  <span className="font-bold text-slate-800 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{formatShopLocationLine(inspectShop) || 'Not set yet'}</span>
                  </span>
                </div>

                {/* Unique Shop ID */}
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Unique Shop ID</span>
                  <span className="font-mono text-[10px] text-slate-600 truncate block mt-0.5">
                    {inspectShop.id}
                  </span>
                </div>

                {/* Operating Status */}
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Operating Status</span>
                  <span
                    className={`font-bold block mt-0.5 ${inspectShop.is_active ? 'text-emerald-600' : 'text-rose-600'}`}
                  >
                    {inspectShop.is_active ? 'Active & Running' : 'Suspended'}
                  </span>
                </div>
              </div>

              {/* Quick Direct Reminder Message Section */}
              <form
                onSubmit={handleSendInspectReminder}
                className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-xl space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="text-[11px] font-black text-amber-900 uppercase tracking-wide">
                      Send Reminder Message
                    </span>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectReminderTitle('Package Renewal Reminder');
                        setInspectReminderMessage(
                          `Assalam-o-Alaikum ${inspectShop.owner_name || inspectShop.shop_name}, aap ka ${pkgLabel} package ${packageEndText} ko end ho raha hai. Barah-e-karam apna package renew karwa lein taake service rukay nahi.`
                        );
                      }}
                      className="px-2 py-0.5 bg-white hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-md text-[10px] font-bold cursor-pointer"
                    >
                      Package Expiry
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectReminderTitle('Payment Reminder');
                        setInspectReminderMessage(
                          `Assalam-o-Alaikum ${inspectShop.owner_name || inspectShop.shop_name}, aap ke NH POS account (${pkgLabel}) ki fee pending hai. Barah-e-karam jald payment confirm kar dein.`
                        );
                      }}
                      className="px-2 py-0.5 bg-white hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-md text-[10px] font-bold cursor-pointer"
                    >
                      Payment Due
                    </button>
                  </div>
                </div>

                {!isFirebaseMasterVerified && (
                  <div className="flex items-center justify-between gap-2 p-2 bg-amber-100/80 border border-amber-300 rounded-lg text-[10px] text-amber-900 font-bold">
                    <span>App notification ke liye Master Gmail verify karein (WhatsApp seedha kaam karta hai).</span>
                    <button
                      type="button"
                      onClick={handleVerifyMasterGoogleCloudAuth}
                      disabled={isVerifyingCloudAuth}
                      className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-bold shrink-0 cursor-pointer"
                    >
                      {isVerifyingCloudAuth ? 'Verifying...' : 'Verify'}
                    </button>
                  </div>
                )}

                <input
                  type="text"
                  value={inspectReminderTitle}
                  onChange={e => setInspectReminderTitle(e.target.value)}
                  placeholder="Reminder title..."
                  maxLength={110}
                  className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                />

                <textarea
                  rows={2}
                  value={inspectReminderMessage}
                  onChange={e => setInspectReminderMessage(e.target.value)}
                  placeholder="User ko koi bhi reminder message likhein..."
                  maxLength={650}
                  className="w-full px-2.5 py-2 bg-white border border-amber-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-amber-500 resize-none"
                />

                {inspectReminderFeedback && (
                  <div
                    className={`p-2 rounded-lg text-[11px] font-bold border ${
                      inspectReminderFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {inspectReminderFeedback.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {waPhone &&
                    (inspectReminderMessage.trim() ? (
                      <a
                        href={waDirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg flex items-center gap-1.5 shadow-xs transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp Message</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openWhatsAppTemplatesForShop(inspectShop)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp Templates</span>
                      </button>
                    ))}
                  <button
                    type="submit"
                    disabled={isSendingInspectReminder || !inspectReminderMessage.trim()}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-[11px] rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSendingInspectReminder ? 'Sending...' : 'Send App Reminder'}</span>
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInspectShop(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectShop;
                    setInspectShop(null);
                    void enterStoreAsSuperAdmin(target);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Enter Store (View Only)</span>
                </button>
                <button
                  type="button"
                  onClick={() => superAdminService.exportShopBackup(inspectShop.id, inspectShop.shop_name)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Full Backup</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Store Owner Password Reset Modal */}
      {resetPassShop && (() => {
        const waDigits = formatWhatsAppNumber(resetPassShop.phone);
        const ownerDisplay = resetPassShop.owner_name || 'Admin';
        const activePassForMsg = lastSavedPassword || newOwnerPassword.trim() || '[New Password]';
        const resetMessageText =
          resetWaLang === 'urdu'
            ? `السلام علیکم ${ownerDisplay}!\n\nآپ کے NH POS Shop اکاؤنٹ کا نیا عارضی پاس ورڈ لگا دیا گیا ہے:\n\nدکان: ${resetPassShop.shop_name}\nای میل: ${
                resetPassShop.owner_email || resetPassShop.id
              }\nنیا پاس ورڈ: ${activePassForMsg}\n\nضروری ہدایت: برائے مہربانی اس نئے پاس ورڈ سے لاگ ان کرنے کے بعد سیکیورٹی کے لیے Admin Profile میں جا کر اپنا پاس ورڈ دوبارہ لازمی تبدیل کر لیں۔\n\nشکریہ!\nNH POS Support`
            : `Assalam o Alaikum ${ownerDisplay}!\n\nAap ke NH POS Shop account ka naya temporary password laga diya gaya hai:\n\nStore: ${resetPassShop.shop_name}\nEmail: ${
                resetPassShop.owner_email || resetPassShop.id
              }\nNew Password: ${activePassForMsg}\n\nZaroori Hidayat: Jab aap is naye password ko laga kar login karein to please security ke liye Admin Profile mein ja kar apna password dobara lazmi change kar lein.\n\nShukriya!\nNH POS Support`;

        const whatsappResetHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(
          resetMessageText
        )}`;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-sm text-slate-900 truncate">
                      Reset Store Owner Password
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      {resetPassShop.shop_name} • {ownerDisplay}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResetPassShop(null);
                    setResetPassFeedback(null);
                    setLastSavedPassword('');
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleResetOwnerPassword} className="space-y-3.5 text-xs">
                {/* Top Summary: Target Owner Email + Current Saved Password Status in DB */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 font-bold uppercase block">
                        Target Owner Email
                      </span>
                      <span className="font-mono font-bold text-slate-900 break-all">
                        {resetPassShop.owner_email || resetPassShop.id}
                      </span>
                    </div>
                    {resetPassShop.phone && (
                      <span className="text-[10px] font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
                        {resetPassShop.phone}
                      </span>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/80 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-500 font-bold uppercase">
                        Current Saved Password (Database)
                      </span>
                      {resetPassStatus.loading ? (
                        <span className="text-[10px] text-slate-400 font-semibold">Checking...</span>
                      ) : resetPassStatus.hasPassword ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                          🔒 PBKDF2-SHA256 Encrypted
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                          Not Set / Google Login Only
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                      <span className="font-mono text-xs font-bold tracking-widest text-slate-700">
                        {resetPassStatus.loading
                          ? 'Checking...'
                          : resetPassStatus.hasPassword
                          ? '••••••••••••'
                          : 'No password set'}
                      </span>
                      {resetPassStatus.lastUpdatedAt && (
                        <span className="text-[10px] text-slate-500 font-medium">
                          Updated: {new Date(resetPassStatus.lastUpdatedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <p className="text-[10px] leading-relaxed text-slate-500">
                      Security ke liye user ka purana password database mein one-way encrypted (hash) hota hai, is liye original password show nahi kiya ja sakta. Neeche naya temporary password set kar ke WhatsApp par bhej dein.
                    </p>
                  </div>
                </div>

                {/* New Store Password Input + Generator */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-bold text-slate-800">
                      New Store Password (Min 6 characters)
                    </label>
                    <button
                      type="button"
                      onClick={generateTempStorePassword}
                      className="text-[10px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                    >
                      Generate Strong Temp
                    </button>
                  </div>
                  <input
                    type="text"
                    value={newOwnerPassword}
                    onChange={e => setNewOwnerPassword(e.target.value)}
                    placeholder="Enter new temporary password for store owner..."
                    required
                    minLength={6}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs font-bold focus:outline-none focus:border-indigo-600 focus:bg-white"
                  />
                </div>

                {/* WhatsApp Notification Template Preview (Roman Urdu / Urdu) */}
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span>WhatsApp Password Reset Template</span>
                    </span>
                    <div className="inline-flex rounded-lg border border-emerald-300 bg-white overflow-hidden text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setResetWaLang('roman')}
                        className={`px-2 py-0.5 cursor-pointer transition-colors ${
                          resetWaLang === 'roman'
                            ? 'bg-emerald-600 text-white'
                            : 'text-emerald-800 hover:bg-emerald-50'
                        }`}
                      >
                        Roman Urdu
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetWaLang('urdu')}
                        className={`px-2 py-0.5 cursor-pointer transition-colors ${
                          resetWaLang === 'urdu'
                            ? 'bg-emerald-600 text-white'
                            : 'text-emerald-800 hover:bg-emerald-50'
                        }`}
                      >
                        اردو
                      </button>
                    </div>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-700 bg-white/90 border border-emerald-200/80 rounded-lg p-2.5 max-h-36 overflow-y-auto">
                    {resetMessageText}
                  </pre>

                  {lastSavedPassword ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={whatsappResetHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-[160px] py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>
                          {waDigits ? 'Send New Password on WhatsApp' : 'Open WhatsApp & Send'}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(resetMessageText);
                          setCopiedResetCreds(true);
                          setTimeout(() => setCopiedResetCreds(false), 2500);
                        }}
                        className="py-2 px-3 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        {copiedResetCreds ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedResetCreds ? 'Copied!' : 'Copy Message'}</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-[10px] text-emerald-800 font-medium">
                      Pehle neeche <strong>Save New Password</strong> dabayein, phir 1-click WhatsApp send button active ho jayega.
                    </p>
                  )}
                </div>

                {resetPassFeedback && (
                  <div
                    className={`p-3 rounded-xl font-bold text-[11px] border ${
                      resetPassFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-rose-50 border-rose-300 text-rose-800'
                    }`}
                  >
                    {resetPassFeedback.text}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setResetPassShop(null);
                      setResetPassFeedback(null);
                      setLastSavedPassword('');
                    }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={isResettingPass}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl shadow-sm cursor-pointer"
                  >
                    {isResettingPass ? 'Encrypting & Saving...' : 'Save New Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Customer WhatsApp Templates & Direct Send Modal */}
      {waTemplateShop && (() => {
        const waPhone = formatWhatsAppNumber(waTemplateShop.phone);
        const directOpenUrl = waPhone ? `https://wa.me/${waPhone}` : '';
        const placeholderTokens = ['{owner_name}', '{shop_name}', '{package_name}', '{expiry_date}'];

        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={() => setWaTemplateShop(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            >
              {/* Modal Header */}
              <div className="px-4 py-3.5 bg-gradient-to-r from-[#075e54] to-[#059669] text-white flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-sm leading-tight truncate">
                      WhatsApp Templates — {waTemplateShop.shop_name}
                    </h3>
                    <p className="text-[11px] text-emerald-100 font-mono truncate mt-0.5">
                      {waTemplateShop.owner_name || 'Customer'} · {waTemplateShop.phone}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWaTemplateShop(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0 transition-colors"
                  aria-label="Close WhatsApp templates"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="p-4 overflow-y-auto space-y-3 flex-1">
                {waTemplateNotice && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                    {waTemplateNotice}
                  </div>
                )}

                {/* Quick Top Actions: Direct Send (Open WhatsApp) + Create New Template */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {directOpenUrl && (
                    <a
                      href={directOpenUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Direct Send (Open WhatsApp)</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWaTemplateId(null);
                      setShowCreateWaTemplate(prev => !prev);
                    }}
                    className={`px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                      showCreateWaTemplate
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>{showCreateWaTemplate ? 'Close New Form' : 'Create New Template'}</span>
                  </button>
                </div>

                {/* Inline Create New Template Form */}
                {showCreateWaTemplate && (
                  <form
                    onSubmit={handleCreateNewWaTemplate}
                    className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5 text-xs"
                  >
                    <div className="font-black text-indigo-900 text-xs">
                      + Naya WhatsApp Template Banayein
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={newWaTitle}
                      onChange={e => setNewWaTitle(e.target.value)}
                      placeholder="Template Name (e.g. Discount Offer / Eid Mubarak)"
                      className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                    <textarea
                      required
                      rows={3}
                      maxLength={1000}
                      value={newWaMessage}
                      onChange={e => setNewWaMessage(e.target.value)}
                      placeholder="Apna WhatsApp message yahan likhein (Roman Urdu / Urdu / English)..."
                      className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500 resize-y"
                    />
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-bold text-slate-500 mr-1">Auto tags:</span>
                      {placeholderTokens.map(tok => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() => setNewWaMessage(prev => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${tok}`)}
                          className="px-2 py-0.5 rounded-md bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-mono font-bold cursor-pointer"
                        >
                          {tok}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateWaTemplate(false);
                          setNewWaTitle('');
                          setNewWaMessage('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                      >
                        Save Template
                      </button>
                    </div>
                  </form>
                )}

                {/* Saved Templates List (1. Welcome, 2. Again Welcome, 3. Subscription Reminder + Custom) */}
                <div className="space-y-2.5">
                  {waTemplates.map((tpl, index) => {
                    const isSelected = selectedWaTemplateId === tpl.id;
                    const isEditing = editingWaTemplateId === tpl.id;
                    const renderedText = renderWhatsAppTemplateText(tpl.message, waTemplateShop);
                    const waSendHref = waPhone
                      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(renderedText)}`
                      : '';
                    const builtInDef = DEFAULT_SA_WHATSAPP_TEMPLATES.find(d => d.id === tpl.id);
                    const isModifiedBuiltIn =
                      Boolean(builtInDef) &&
                      (builtInDef!.title !== tpl.title || builtInDef!.message !== tpl.message);

                    if (isEditing) {
                      return (
                        <form
                          key={tpl.id}
                          onSubmit={handleSaveEditWaTemplate}
                          className="p-3.5 rounded-xl bg-amber-50/70 border-2 border-amber-300 space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-amber-900">
                              Edit Template #{index + 1}
                            </span>
                            {builtInDef && (
                              <button
                                type="button"
                                onClick={() => handleResetBuiltInWaTemplate(tpl.id)}
                                className="text-[10px] font-bold text-amber-800 hover:underline cursor-pointer"
                              >
                                Reset Default
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            required
                            maxLength={80}
                            value={editWaTitle}
                            onChange={e => setEditWaTitle(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                          />
                          <textarea
                            required
                            rows={4}
                            maxLength={1000}
                            value={editWaMessage}
                            onChange={e => setEditWaMessage(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-amber-500 resize-y"
                          />
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10px] font-bold text-slate-500 mr-1">Auto tags:</span>
                            {placeholderTokens.map(tok => (
                              <button
                                key={tok}
                                type="button"
                                onClick={() => setEditWaMessage(prev => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${tok}`)}
                                className="px-2 py-0.5 rounded-md bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-mono font-bold cursor-pointer"
                              >
                                {tok}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingWaTemplateId(null)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                            >
                              Save Changes
                            </button>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={tpl.id}
                        onClick={() => setSelectedWaTemplateId(tpl.id)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                          isSelected
                            ? 'bg-emerald-50/70 border-emerald-400 shadow-xs'
                            : 'bg-slate-50/80 border-slate-200 hover:border-emerald-300 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {index + 1}
                            </span>
                            <span className="font-black text-xs text-slate-900 truncate">
                              {tpl.title}
                            </span>
                            {!tpl.isBuiltIn && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[9px] font-bold uppercase shrink-0">
                                Custom
                              </span>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={e => e.stopPropagation()}
                          >
                            {isModifiedBuiltIn && (
                              <button
                                type="button"
                                onClick={() => handleResetBuiltInWaTemplate(tpl.id)}
                                title="Reset to default message"
                                className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleStartEditWaTemplate(tpl)}
                              title="Edit Template"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            {!tpl.isBuiltIn && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomWaTemplate(tpl.id)}
                                title="Delete Custom Template"
                                className="inline-flex items-center justify-center p-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-[11.5px] text-slate-700 leading-relaxed whitespace-pre-line bg-white/90 border border-slate-200/80 rounded-lg p-2.5">
                          {renderedText}
                        </p>

                        <div
                          className="flex items-center justify-end"
                          onClick={e => e.stopPropagation()}
                        >
                          {waSendHref && (
                            <a
                              href={waSendHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#008069] hover:bg-[#075e54] text-white font-bold text-xs shadow-xs transition-colors"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>WhatsApp par Send Karein</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Footer */}
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[10.5px] text-slate-500 font-medium">
                  Kisi bhi template par click kar ke WhatsApp par direct bhejein.
                </span>
                <button
                  type="button"
                  onClick={() => setWaTemplateShop(null)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Sticky Bottom Cloud Sync Toast (Always visible even when scrolled down to Global Permissions!) */}
      {(moduleSaveBanner || hasUnsyncedCloudChanges) && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-lg animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div
            className={`p-3.5 rounded-2xl shadow-2xl border text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              hasUnsyncedCloudChanges || moduleSaveStatus === 'error'
                ? 'bg-rose-600 border-rose-400/50'
                : 'bg-emerald-600 border-emerald-400/50'
            }`}
          >
            <div className="text-xs font-bold leading-snug">
              {hasUnsyncedCloudChanges && !isFirebaseMasterVerified
                ? '⚠️ Lock/Unlock abhi sirf is phone par save hua hai — sab phones par live karne ke liye Master Gmail verify karein!'
                : moduleSaveBanner}
            </div>
            {hasUnsyncedCloudChanges && !isFirebaseMasterVerified && (
              <button
                type="button"
                onClick={handleVerifyMasterGoogleCloudAuth}
                disabled={isVerifyingCloudAuth}
                className="px-3 py-1.5 bg-white text-rose-700 hover:bg-rose-50 font-black text-[11px] rounded-xl shrink-0 cursor-pointer shadow-xs"
              >
                {isVerifyingCloudAuth ? 'Verifying...' : '🔐 Verify & Sync Now'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
