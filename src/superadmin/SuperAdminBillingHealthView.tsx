/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  CreditCard,
  DatabaseBackup,
  Download,
  Eye,
  HeartPulse,
  Layers,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  NotebookPen,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  Unlock,
  X
} from 'lucide-react';
import {
  AuditLogEntry,
  PlatformModuleControlConfig,
  ShopPackageType,
  TenantShopInfo
} from './types';
import { ShopUsageReportRow } from '../utils/usageTracker';
import {
  DEFAULT_PACKAGE_POLICIES,
  computePackageExpiryDate,
  getTodayLocalDateKey,
  superAdminService
} from './superAdminService';
import {
  SaPaymentMethod,
  SaSubscriptionPayment,
  StoreHealthReport,
  StoreHealthTier,
  buildPaymentWhatsAppReceiptText,
  buildPaymentWhatsAppReceiptUrl,
  computeStoreHealthScore,
  deleteSaSubscriptionPayment,
  fetchSaSubscriptionPayments,
  formatPaymentMethodLabel,
  formatSaWhatsAppNumber,
  getCachedSaSubscriptionPayments,
  recordSaSubscriptionPayment
} from './subscriptionPaymentService';
import {
  SaStoreCrmNote,
  SaStoreNoteTag,
  deleteSaStoreCrmNote,
  downloadCsvFile,
  fetchSaStoreNotes,
  formatCrmTagLabel,
  getCachedSaStoreNotes,
  saveSaStoreCrmNote
} from './storeCrmNotesService';

interface SuperAdminBillingHealthViewProps {
  shops: TenantShopInfo[];
  shopUsageRows: ShopUsageReportRow[];
  moduleConfig: PlatformModuleControlConfig;
  auditLogs?: AuditLogEntry[];
  isFirebaseMasterVerified: boolean;
  isVerifyingCloudAuth: boolean;
  onVerifyMasterGoogleCloudAuth: () => void;
  currentAdminEmail: string;
  onInspectShop: (shop: TenantShopInfo) => void;
  onRefreshPlatformData: () => Promise<void> | void;
}

const DURATION_PRESET_OPTIONS = [
  { label: '1 Month', months: 1, preset: '1m' },
  { label: '3 Months', months: 3, preset: '3m' },
  { label: '6 Months', months: 6, preset: '6m' },
  { label: '1 Year', months: 12, preset: '12m' },
  { label: 'Custom / Manual', months: 1, preset: 'manual' }
];

function addMonthsToYmd(baseYmd: string, months: number): string {
  const parts = baseYmd.split('-').map(Number);
  const d =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setMonth(d.getMonth() + months);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getEffectiveRateForPkg(
  pkg: ShopPackageType,
  moduleConfig: PlatformModuleControlConfig
): number {
  if (pkg === 'free') return 0;
  const pol = moduleConfig.packageDefaults?.[pkg] || DEFAULT_PACKAGE_POLICIES[pkg];
  if (!pol) return pkg === 'pro' ? 1000 : 500;
  if (
    pol.isSpecialOfferActive &&
    typeof pol.specialOfferPricePkr === 'number' &&
    pol.specialOfferPricePkr >= 0
  ) {
    return pol.specialOfferPricePkr;
  }
  return typeof pol.originalPricePkr === 'number'
    ? pol.originalPricePkr
    : pkg === 'pro'
    ? 1000
    : 500;
}

type BillingHealthSubTab = 'health' | 'ledger' | 'expiry_crm' | 'geo_sync_sec';

export const SuperAdminBillingHealthView: React.FC<SuperAdminBillingHealthViewProps> = ({
  shops,
  shopUsageRows,
  moduleConfig,
  auditLogs = [],
  isFirebaseMasterVerified,
  isVerifyingCloudAuth,
  onVerifyMasterGoogleCloudAuth,
  currentAdminEmail,
  onInspectShop,
  onRefreshPlatformData
}) => {
  const [subTab, setSubTab] = useState<BillingHealthSubTab>('health');
  const [payments, setPayments] = useState<SaSubscriptionPayment[]>(() =>
    getCachedSaSubscriptionPayments()
  );
  const [crmNotes, setCrmNotes] = useState<SaStoreCrmNote[]>(() => getCachedSaStoreNotes());
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Filters & Selection
  const [healthFilter, setHealthFilter] = useState<'all' | StoreHealthTier | 'expiring'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | SaPaymentMethod>('all');
  const [crmTagFilter, setCrmTagFilter] = useState<'all' | SaStoreNoteTag>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);

  // Bulk Store Selection State
  const [selectedShopIds, setSelectedShopIds] = useState<string[]>([]);
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Record Payment Modal State
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [payPackage, setPayPackage] = useState<ShopPackageType>('pro');
  const [payAmount, setPayAmount] = useState<string>('1000');
  const [payMethod, setPayMethod] = useState<SaPaymentMethod>('jazzcash');
  const [payReference, setPayReference] = useState('');
  const [payDurationLabel, setPayDurationLabel] = useState('1 Month');
  const [payPaidDate, setPayPaidDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payValidUntil, setPayValidUntil] = useState(() =>
    addMonthsToYmd(new Date().toISOString().slice(0, 10), 1)
  );
  const [payNote, setPayNote] = useState('');
  const [autoExtendPackage, setAutoExtendPackage] = useState(true);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [lastSavedReceipt, setLastSavedReceipt] = useState<SaSubscriptionPayment | null>(null);

  // Add CRM Note Modal State
  const [showCrmModal, setShowCrmModal] = useState(false);
  const [crmShopId, setCrmShopId] = useState('');
  const [crmTag, setCrmTag] = useState<SaStoreNoteTag>('follow_up');
  const [crmNoteText, setCrmNoteText] = useState('');
  const [crmFollowUpDate, setCrmFollowUpDate] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  const showToast = (ok: boolean, text: string) => {
    setBanner({ ok, text });
    window.setTimeout(() => {
      setBanner(prev => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const loadCloudData = async () => {
    setIsLoadingCloud(true);
    setLoadError(null);
    try {
      const [payList, noteList] = await Promise.all([
        fetchSaSubscriptionPayments(),
        fetchSaStoreNotes()
      ]);
      setPayments(payList);
      setCrmNotes(noteList);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toLowerCase().includes('permission')) {
        setLoadError(
          'Master Google Cloud Auth verification zaroori hai taake Payment Ledger aur Store CRM Notes cloud se sync ho sakein.'
        );
      } else {
        setLoadError('Cloud records load nahi ho sake. Offline cache show ho raha hai.');
      }
    } finally {
      setIsLoadingCloud(false);
    }
  };

  useEffect(() => {
    if (isFirebaseMasterVerified) {
      void loadCloudData();
    }
  }, [isFirebaseMasterVerified]);

  const usageMap = useMemo(() => {
    const m = new Map<string, ShopUsageReportRow>();
    shopUsageRows.forEach(r => m.set(r.shopId, r));
    return m;
  }, [shopUsageRows]);

  const healthReports = useMemo<StoreHealthReport[]>(() => {
    return shops
      .map(s => computeStoreHealthScore(s, usageMap.get(s.id), moduleConfig))
      .sort((a, b) => a.score - b.score);
  }, [shops, usageMap, moduleConfig]);

  const latestNoteByShop = useMemo(() => {
    const map = new Map<string, SaStoreCrmNote>();
    crmNotes.forEach(n => {
      if (!map.has(n.shop_id)) {
        map.set(n.shop_id, n);
      }
    });
    return map;
  }, [crmNotes]);

  const healthStats = useMemo(() => {
    let healthy = 0;
    let moderate = 0;
    let atRisk = 0;
    let expiringOrExpired = 0;
    const moduleAdoption = new Map<string, number>();

    healthReports.forEach(r => {
      if (r.tier === 'healthy') healthy += 1;
      else if (r.tier === 'moderate') moderate += 1;
      else atRisk += 1;
      if (r.isExpired || r.isExpiringSoon) expiringOrExpired += 1;
      r.usedModulesList.forEach(mod => {
        moduleAdoption.set(mod, (moduleAdoption.get(mod) || 0) + 1);
      });
    });

    const topModules = Array.from(moduleAdoption.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const avgScore =
      healthReports.length > 0
        ? Math.round(healthReports.reduce((acc, r) => acc + r.score, 0) / healthReports.length)
        : 0;

    return { healthy, moderate, atRisk, expiringOrExpired, avgScore, topModules };
  }, [healthReports]);

  // Point 20: Top Performing Stores Leaderboard
  const topPerformingStores = useMemo(() => {
    return [...healthReports]
      .filter(r => r.shop.is_active)
      .sort((a, b) => {
        const aPerf =
          a.score * 10 +
          (a.shop.total_transactions || 0) * 2 +
          (a.shop.total_staff || 0) * 20 +
          a.requests24h;
        const bPerf =
          b.score * 10 +
          (b.shop.total_transactions || 0) * 2 +
          (b.shop.total_staff || 0) * 20 +
          b.requests24h;
        return bPerf - aPerf;
      })
      .slice(0, 5);
  }, [healthReports]);

  const filteredHealthReports = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return healthReports.filter(r => {
      if (healthFilter === 'expiring' && !r.isExpired && !r.isExpiringSoon) return false;
      if (
        (healthFilter === 'healthy' || healthFilter === 'moderate' || healthFilter === 'at_risk') &&
        r.tier !== healthFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.shop.shop_name.toLowerCase().includes(q) ||
        r.shop.owner_name.toLowerCase().includes(q) ||
        (r.shop.city || '').toLowerCase().includes(q) ||
        (r.shop.phone || '').toLowerCase().includes(q)
      );
    });
  }, [healthReports, healthFilter, searchTerm]);

  // Point 12: Expected MRR vs Actual Collected Comparison (6 Months)
  const ledgerStats = useMemo(() => {
    const currentMonthPrefix = new Date().toISOString().slice(0, 7);
    let totalCollected = 0;
    let thisMonthCollected = 0;
    const byMethod: Record<SaPaymentMethod, number> = {
      jazzcash: 0,
      easypaisa: 0,
      bank: 0,
      cash: 0
    };
    const collectedByMonth = new Map<string, number>();

    payments.forEach(p => {
      const amt = Number(p.amount_pkr) || 0;
      totalCollected += amt;
      const monthKey = (p.paid_date || p.created_at || '').slice(0, 7);
      if (monthKey) {
        collectedByMonth.set(monthKey, (collectedByMonth.get(monthKey) || 0) + amt);
      }
      if (monthKey === currentMonthPrefix) {
        thisMonthCollected += amt;
      }
      if (p.payment_method in byMethod) {
        byMethod[p.payment_method] += amt;
      }
    });

    const basicRate = getEffectiveRateForPkg('basic', moduleConfig);
    const proRate = getEffectiveRateForPkg('pro', moduleConfig);
    const now = new Date();
    const monthlyComparison: Array<{
      monthKey: string;
      label: string;
      expectedMrr: number;
      actualCollected: number;
    }> = [];

    for (let i = 5; i >= 0; i -= 1) {
      const dStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const dEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const monthKey = `${dStart.getFullYear()}-${String(dStart.getMonth() + 1).padStart(2, '0')}`;
      let expectedMrr = 0;
      shops.forEach(s => {
        const cMs = s.created_at ? new Date(s.created_at).getTime() : 0;
        if (cMs <= dEnd.getTime() && s.is_active) {
          const sub = superAdminService.getShopPackageSubscriptionStatus(s.id);
          const eff = sub.effectivePackageType || s.package_type || 'free';
          if (eff === 'pro' && !sub.isExpired) expectedMrr += proRate;
          else if (eff === 'basic' && !sub.isExpired) expectedMrr += basicRate;
        }
      });
      monthlyComparison.push({
        monthKey,
        label: dStart.toLocaleDateString('en-US', { month: 'short' }),
        expectedMrr,
        actualCollected: collectedByMonth.get(monthKey) || 0
      });
    }

    const currentExpectedMrr =
      monthlyComparison[monthlyComparison.length - 1]?.expectedMrr || 0;
    const maxRevenueBar = Math.max(
      1000,
      ...monthlyComparison.map(m => Math.max(m.expectedMrr, m.actualCollected))
    );
    const collectionEfficiencyPct =
      currentExpectedMrr > 0
        ? Math.min(100, Math.round((thisMonthCollected / currentExpectedMrr) * 100))
        : thisMonthCollected > 0
        ? 100
        : 0;

    return {
      totalCollected,
      thisMonthCollected,
      currentExpectedMrr,
      collectionEfficiencyPct,
      monthlyComparison,
      maxRevenueBar,
      byMethod
    };
  }, [payments, shops, moduleConfig]);

  const filteredPayments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return payments.filter(p => {
      if (methodFilter !== 'all' && p.payment_method !== methodFilter) return false;
      if (!q) return true;
      return (
        p.shop_name.toLowerCase().includes(q) ||
        p.owner_name.toLowerCase().includes(q) ||
        p.receipt_no.toLowerCase().includes(q) ||
        (p.reference_no || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q)
      );
    });
  }, [payments, methodFilter, searchTerm]);

  // Point 16: Automated Expiry Reminder Buckets (Expired, 0-1d, 2-3d, 4-14d)
  const expiryBuckets = useMemo(() => {
    const expired: StoreHealthReport[] = [];
    const urgent1d: StoreHealthReport[] = [];
    const soon3d: StoreHealthReport[] = [];
    const upcoming14d: StoreHealthReport[] = [];

    healthReports.forEach(r => {
      if (r.packageType === 'free') return;
      if (r.isExpired) {
        expired.push(r);
      } else if (typeof r.remainingDays === 'number') {
        if (r.remainingDays <= 1) urgent1d.push(r);
        else if (r.remainingDays <= 3) soon3d.push(r);
        else if (r.remainingDays <= 14) upcoming14d.push(r);
      }
    });

    return {
      expired,
      urgent1d,
      soon3d,
      upcoming14d,
      totalQueue: expired.length + urgent1d.length + soon3d.length + upcoming14d.length
    };
  }, [healthReports]);

  // Point 11: Filtered CRM Notes
  const filteredCrmNotes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return crmNotes.filter(n => {
      if (crmTagFilter !== 'all' && n.tag !== crmTagFilter) return false;
      if (!q) return true;
      return (
        n.shop_name.toLowerCase().includes(q) ||
        n.note_text.toLowerCase().includes(q)
      );
    });
  }, [crmNotes, crmTagFilter, searchTerm]);

  // Point 15: City / District Growth Report
  const cityGrowthRows = useMemo(() => {
    const cityMap = new Map<
      string,
      { city: string; total: number; active: number; paid: number; traffic24h: number }
    >();
    healthReports.forEach(r => {
      const loc =
        (r.shop.city || r.shop.district || r.shop.province || 'City Not Set').trim() ||
        'City Not Set';
      const cur = cityMap.get(loc) || {
        city: loc,
        total: 0,
        active: 0,
        paid: 0,
        traffic24h: 0
      };
      cur.total += 1;
      if (r.shop.is_active) cur.active += 1;
      if (r.packageType !== 'free' && !r.isExpired) cur.paid += 1;
      cur.traffic24h += r.requests24h;
      cityMap.set(loc, cur);
    });
    return Array.from(cityMap.values()).sort((a, b) => b.total - a.total);
  }, [healthReports]);

  // Point 18: Backup & Sync Risk Monitor (stores without cloud sync in 7+ days or never synced)
  const syncRiskStores = useMemo(() => {
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    return shops
      .map(shop => {
        const lastSyncMs = typeof shop.last_data_sync_at === 'number' ? shop.last_data_sync_at : 0;
        const daysSinceSync =
          lastSyncMs > 0 ? Math.max(0, Math.floor((nowMs - lastSyncMs) / (24 * 60 * 60 * 1000))) : null;
        const isAtRisk = lastSyncMs === 0 || nowMs - lastSyncMs > sevenDaysMs;
        return { shop, lastSyncMs, daysSinceSync, isAtRisk };
      })
      .filter(item => item.isAtRisk)
      .sort((a, b) => (b.shop.total_transactions || 0) - (a.shop.total_transactions || 0));
  }, [shops]);

  // Point 19: Security & Suspicious Login Digest
  const securityDigest = useMemo(() => {
    const alerts = auditLogs.filter(l => l.severity === 'alert');
    const warns = auditLogs.filter(l => l.severity === 'warn');
    const lockedCount = shops.filter(s => !s.is_active).length;
    const suspicious = auditLogs
      .filter(
        l =>
          l.severity === 'alert' ||
          l.severity === 'warn' ||
          /failed|revoke|lock|suspend|password|unauthorized/i.test(
            `${l.action} ${l.details}`
          )
      )
      .slice(0, 12);
    return { alertsCount: alerts.length, warnsCount: warns.length, lockedCount, suspicious };
  }, [auditLogs, shops]);

  // Bulk selection helpers (Point 13)
  const toggleSelectShop = (shopId: string) => {
    setSelectedShopIds(prev =>
      prev.includes(shopId) ? prev.filter(id => id !== shopId) : [...prev, shopId]
    );
  };

  const allFilteredSelected =
    filteredHealthReports.length > 0 &&
    filteredHealthReports.every(r => selectedShopIds.includes(r.shop.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredHealthReports.map(r => r.shop.id));
      setSelectedShopIds(prev => prev.filter(id => !filteredSet.has(id)));
    } else {
      const merged = new Set([
        ...selectedShopIds,
        ...filteredHealthReports.map(r => r.shop.id)
      ]);
      setSelectedShopIds(Array.from(merged));
    }
  };

  const handleBulkStatusUpdate = async (active: boolean) => {
    if (selectedShopIds.length === 0 || isBulkRunning) return;
    setIsBulkRunning(true);
    let doneCount = 0;
    try {
      for (const id of selectedShopIds) {
        const ok = await superAdminService.setShopStatus(id, active);
        if (ok) doneCount += 1;
      }
      await onRefreshPlatformData();
      setSelectedShopIds([]);
      showToast(
        true,
        `${doneCount} stores ko ${active ? 'Unlock / Active' : 'Lock / Suspend'} kar diya gaya!`
      );
    } catch {
      showToast(false, 'Bulk status update mein kuch error aaya.');
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleBulkPackageUpdate = async (pkg: ShopPackageType) => {
    if (selectedShopIds.length === 0 || isBulkRunning) return;
    setIsBulkRunning(true);
    let doneCount = 0;
    try {
      const defPol = moduleConfig.packageDefaults?.[pkg] || DEFAULT_PACKAGE_POLICIES[pkg];
      const today = getTodayLocalDateKey();
      const computed =
        pkg === 'free'
          ? { expiresAt: '', label: 'Free Plan', isTrial: false }
          : computePackageExpiryDate(today, '1m');

      for (const id of selectedShopIds) {
        const res = await superAdminService.saveShopPackageAndSyncPolicy(id, {
          packageType: pkg,
          autoSyncIntervalMinutes: defPol.autoSyncIntervalMinutes,
          dailyManualBypassLimit: defPol.dailyManualBypassLimit,
          maxStaffUsers: defPol.maxStaffUsers,
          allowGoogleDriveVault: defPol.allowGoogleDriveVault,
          packageActivatedAt: today,
          packageExpiresAt: computed.expiresAt || undefined,
          packageDurationPreset: pkg === 'free' ? 'manual' : '1m',
          packageDurationLabel: computed.label || '1 Month',
          packageIsTrial: false,
          updatedBy: currentAdminEmail || 'super_admin'
        });
        if (res) doneCount += 1;
      }
      await onRefreshPlatformData();
      setSelectedShopIds([]);
      showToast(true, `${doneCount} stores ko ${pkg.toUpperCase()} package par update kar diya gaya!`);
    } catch {
      showToast(false, 'Bulk package update mukammal nahi ho saka.');
    } finally {
      setIsBulkRunning(false);
    }
  };

  // CSV Exports (Point 14)
  const handleExportHealthCsv = () => {
    const targets =
      selectedShopIds.length > 0
        ? healthReports.filter(r => selectedShopIds.includes(r.shop.id))
        : filteredHealthReports;
    downloadCsvFile(
      `nh_pos_store_health_${getTodayLocalDateKey()}.csv`,
      [
        'Shop Name',
        'Owner Name',
        'Phone',
        'City',
        'Package',
        'Status',
        'Health Score',
        'Health Tier',
        'Transactions',
        '24h Requests',
        'FB Reads 24h',
        'Latest CRM Note'
      ],
      targets.map(r => [
        r.shop.shop_name,
        r.shop.owner_name,
        r.shop.phone || '',
        r.shop.city || r.shop.province || '',
        r.packageType.toUpperCase(),
        r.shop.is_active ? 'Active' : 'Locked',
        r.score,
        r.tier,
        r.shop.total_transactions || 0,
        r.requests24h,
        r.fbReads24h,
        latestNoteByShop.get(r.shop.id)?.note_text || ''
      ])
    );
    showToast(true, `${targets.length} stores ki Health Report CSV download ho gayi.`);
  };

  const handleExportPaymentsCsv = () => {
    downloadCsvFile(
      `nh_pos_payments_ledger_${getTodayLocalDateKey()}.csv`,
      [
        'Receipt #',
        'Shop Name',
        'Owner Name',
        'Phone',
        'Package',
        'Duration',
        'Amount PKR',
        'Method',
        'TID / Ref #',
        'Paid Date',
        'Valid Until',
        'Note'
      ],
      filteredPayments.map(p => [
        p.receipt_no,
        p.shop_name,
        p.owner_name,
        p.phone || '',
        p.package_type.toUpperCase(),
        p.duration_label,
        p.amount_pkr,
        formatPaymentMethodLabel(p.payment_method),
        p.reference_no || '',
        p.paid_date,
        p.valid_until || '',
        p.note || ''
      ])
    );
    showToast(true, `${filteredPayments.length} payment receipts CSV download ho gayi.`);
  };

  const handleExportSyncRiskCsv = () => {
    downloadCsvFile(
      `nh_pos_backup_sync_risk_${getTodayLocalDateKey()}.csv`,
      ['Shop Name', 'Owner', 'Phone', 'City', 'Transactions', 'Last Sync', 'Days Unsynced'],
      syncRiskStores.map(item => [
        item.shop.shop_name,
        item.shop.owner_name,
        item.shop.phone || '',
        item.shop.city || '',
        item.shop.total_transactions || 0,
        item.lastSyncMs > 0 ? new Date(item.lastSyncMs).toLocaleDateString('en-GB') : 'Never',
        item.daysSinceSync === null ? 'Never Synced' : item.daysSinceSync
      ])
    );
    showToast(true, `${syncRiskStores.length} stores ki Backup/Sync Risk CSV download ho gayi.`);
  };

  // Record Payment Modal helpers
  const openRecordModalForShop = (shop?: TenantShopInfo) => {
    const target = shop || shops[0];
    if (!target) {
      showToast(false, 'Abhi koi registered store maujood nahi hai.');
      return;
    }
    const sub = superAdminService.getShopPackageSubscriptionStatus(target.id);
    const initialPkg: ShopPackageType =
      sub.configuredPackageType !== 'free'
        ? sub.configuredPackageType
        : target.package_type && target.package_type !== 'free'
        ? target.package_type
        : 'pro';
    const today = new Date().toISOString().slice(0, 10);

    setSelectedShopId(target.id);
    setPayPackage(initialPkg);
    setPayAmount(String(getEffectiveRateForPkg(initialPkg, moduleConfig)));
    setPayMethod('jazzcash');
    setPayReference('');
    setPayDurationLabel('1 Month');
    setPayPaidDate(today);
    setPayValidUntil(addMonthsToYmd(today, 1));
    setPayNote('');
    setAutoExtendPackage(true);
    setShowRecordModal(true);
  };

  const handleSelectShopInModal = (shopId: string) => {
    setSelectedShopId(shopId);
    const shop = shops.find(s => s.id === shopId);
    if (!shop) return;
    const sub = superAdminService.getShopPackageSubscriptionStatus(shop.id);
    const pkg: ShopPackageType =
      sub.configuredPackageType !== 'free'
        ? sub.configuredPackageType
        : shop.package_type && shop.package_type !== 'free'
        ? shop.package_type
        : 'pro';
    setPayPackage(pkg);
    setPayAmount(String(getEffectiveRateForPkg(pkg, moduleConfig)));
  };

  const handleDurationChange = (label: string) => {
    setPayDurationLabel(label);
    const matched = DURATION_PRESET_OPTIONS.find(d => d.label === label);
    if (matched) {
      setPayValidUntil(addMonthsToYmd(payPaidDate, matched.months));
      if (payPackage !== 'free') {
        const monthly = getEffectiveRateForPkg(payPackage, moduleConfig);
        setPayAmount(String(monthly * matched.months));
      }
    }
  };

  const handlePackageChangeInModal = (pkg: ShopPackageType) => {
    setPayPackage(pkg);
    const matched = DURATION_PRESET_OPTIONS.find(d => d.label === payDurationLabel);
    const months = matched?.months || 1;
    setPayAmount(String(getEffectiveRateForPkg(pkg, moduleConfig) * months));
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPayment) return;
    const shop = shops.find(s => s.id === selectedShopId);
    if (!shop) {
      showToast(false, 'Please select a valid shop.');
      return;
    }
    const amt = Math.max(0, Math.round(Number(payAmount) || 0));
    if (amt <= 0 && payPackage !== 'free') {
      showToast(false, 'Valid PKR amount darj karein.');
      return;
    }

    setIsSavingPayment(true);
    try {
      const saved = await recordSaSubscriptionPayment({
        shop,
        package_type: payPackage,
        amount_pkr: amt,
        payment_method: payMethod,
        reference_no: payReference.trim() || undefined,
        duration_label: payDurationLabel.trim() || '1 Month',
        paid_date: payPaidDate,
        valid_until: payValidUntil.trim() || undefined,
        note: payNote.trim() || undefined,
        created_by: currentAdminEmail || 'super_admin'
      });

      if (autoExtendPackage && payPackage !== 'free') {
        const matchedPreset = DURATION_PRESET_OPTIONS.find(d => d.label === payDurationLabel);
        const defPol =
          moduleConfig.packageDefaults?.[payPackage] || DEFAULT_PACKAGE_POLICIES[payPackage];
        await superAdminService.saveShopPackageAndSyncPolicy(shop.id, {
          packageType: payPackage,
          autoSyncIntervalMinutes: defPol.autoSyncIntervalMinutes,
          dailyManualBypassLimit: defPol.dailyManualBypassLimit,
          maxStaffUsers: defPol.maxStaffUsers,
          allowGoogleDriveVault: defPol.allowGoogleDriveVault,
          packageActivatedAt: payPaidDate,
          packageExpiresAt: payValidUntil || undefined,
          packageDurationPreset: matchedPreset?.preset || 'manual',
          packageDurationLabel: payDurationLabel || '1 Month',
          packageIsTrial: false,
          updatedBy: currentAdminEmail || 'super_admin'
        });
        await onRefreshPlatformData();
      }

      setPayments(prev => [saved, ...prev.filter(p => p.id !== saved.id)]);
      setLastSavedReceipt(saved);
      setShowRecordModal(false);
      setSubTab('ledger');
      showToast(
        true,
        `Payment Receipt ${saved.receipt_no} saved${
          autoExtendPackage ? ' & shop package activated/extended' : ''
        }!`
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      showToast(
        false,
        raw.toLowerCase().includes('permission')
          ? 'Master Google Cloud Auth verify karein taake Firestore mein receipt save ho sake.'
          : 'Payment record save nahi ho saka. Internet check kar ke dobara koshish karein.'
      );
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    setBusyPaymentId(paymentId);
    try {
      await deleteSaSubscriptionPayment(paymentId);
      setPayments(prev => prev.filter(p => p.id !== paymentId));
      if (lastSavedReceipt?.id === paymentId) {
        setLastSavedReceipt(null);
      }
      showToast(true, 'Payment entry delete ho gayi.');
    } catch {
      showToast(false, 'Payment delete nahi ho saki.');
    } finally {
      setBusyPaymentId(null);
    }
  };

  // CRM Note modal handlers
  const openCrmModalForShop = (shop?: TenantShopInfo) => {
    const target = shop || shops[0];
    if (!target) {
      showToast(false, 'Abhi koi registered store maujood nahi hai.');
      return;
    }
    setCrmShopId(target.id);
    setCrmTag('follow_up');
    setCrmNoteText('');
    setCrmFollowUpDate('');
    setShowCrmModal(true);
  };

  const handleSaveCrmNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingNote || !crmNoteText.trim()) return;
    const target = shops.find(s => s.id === crmShopId);
    if (!target) return;

    setIsSavingNote(true);
    try {
      const saved = await saveSaStoreCrmNote({
        shop: target,
        tag: crmTag,
        note_text: crmNoteText.trim(),
        follow_up_date: crmFollowUpDate.trim() || undefined,
        created_by: currentAdminEmail || 'super_admin'
      });
      setCrmNotes(prev => [saved, ...prev.filter(n => n.id !== saved.id)]);
      setShowCrmModal(false);
      showToast(true, `${target.shop_name} ka CRM note save ho gaya.`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      showToast(
        false,
        raw.toLowerCase().includes('permission')
          ? 'Master Google Cloud Auth verify karein taake CRM Note cloud mein save ho.'
          : 'CRM Note save nahi ho saka.'
      );
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteCrmNote = async (noteId: string) => {
    setBusyNoteId(noteId);
    try {
      await deleteSaStoreCrmNote(noteId);
      setCrmNotes(prev => prev.filter(n => n.id !== noteId));
      showToast(true, 'CRM note delete ho gaya.');
    } catch {
      showToast(false, 'Note delete nahi ho saka.');
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleCopyReceipt = async (payment: SaSubscriptionPayment) => {
    try {
      await navigator.clipboard.writeText(buildPaymentWhatsAppReceiptText(payment));
      setCopiedId(payment.id);
      window.setTimeout(() => setCopiedId(prev => (prev === payment.id ? null : prev)), 2000);
    } catch {
      showToast(false, 'Clipboard copy supported nahi hai.');
    }
  };

  const buildHealthFollowUpUrl = (r: StoreHealthReport): string | null => {
    const waPhone = formatSaWhatsAppNumber(r.shop.phone);
    if (!waPhone) return null;
    const owner = r.shop.owner_name || r.shop.shop_name;
    let msg = `Assalam-o-Alaikum ${owner} (${r.shop.shop_name}), `;
    if (r.isExpired || r.isExpiringSoon) {
      msg += `aap ka NH POS ${r.packageType.toUpperCase()} package ${
        r.isExpired ? 'expire ho gaya hai' : `${r.remainingDays ?? 0} din mein expire hone wala hai`
      }. Continuity ke liye renew karwa lein, koi madad chahiye ho to batayein!`;
    } else if (r.tier === 'at_risk') {
      msg += `hum ne note kiya ke aap ne kuch dinon se NH POS Shop app open nahi ki. Agar koi masla ya sawal ho to humein batayein, hum aap ki madad ke liye hazir hain.`;
    } else {
      msg += `NH POS Shop use karne ka shukriya! Koi new feature ya madad chahiye ho to zaroor batayein.`;
    }
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
  };

  const buildSyncReminderUrl = (shop: TenantShopInfo): string | null => {
    const waPhone = formatSaWhatsAppNumber(shop.phone);
    if (!waPhone) return null;
    const msg = `Assalam-o-Alaikum ${shop.owner_name || shop.shop_name}, aap ke NH POS account ka cloud sync/backup kuch dinon se pending hai. Data safety ke liye app open kar ke "Sync Now" ya Backup JSON zaroor save kar lein.`;
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-5">
      {/* Master Auth Banner */}
      {!isFirebaseMasterVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-amber-900">
                Master Google Cloud Auth Verification Required
              </h3>
              <p className="text-xs text-amber-800 mt-0.5">
                Payment Ledger aur Store CRM Notes ko Firestore mein sync karne ke liye Master Gmail verify karein.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onVerifyMasterGoogleCloudAuth}
            disabled={isVerifyingCloudAuth}
            className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isVerifyingCloudAuth ? 'Verifying...' : 'Verify Cloud Auth'}
          </button>
        </div>
      )}

      {/* Toast Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Immediate WhatsApp Receipt Card after Recording a Payment */}
      {lastSavedReceipt && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span className="text-xs font-bold text-emerald-900">
                Receipt Ready: {lastSavedReceipt.receipt_no} — {lastSavedReceipt.shop_name}
              </span>
            </div>
            <p className="text-xs text-emerald-800">
              Rs. {lastSavedReceipt.amount_pkr.toLocaleString()} (
              {formatPaymentMethodLabel(lastSavedReceipt.payment_method)}) · Package:{' '}
              {lastSavedReceipt.package_type.toUpperCase()} ({lastSavedReceipt.duration_label})
              {lastSavedReceipt.valid_until ? ` · Valid till ${lastSavedReceipt.valid_until}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {(() => {
              const waUrl = buildPaymentWhatsAppReceiptUrl(lastSavedReceipt);
              return waUrl ? (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Send WhatsApp Receipt</span>
                </a>
              ) : (
                <span className="text-[11px] text-amber-800 bg-amber-100 px-2.5 py-1.5 rounded-lg font-medium">
                  Store ka phone number missing hai
                </span>
              );
            })()}
            <button
              type="button"
              onClick={() => void handleCopyReceipt(lastSavedReceipt)}
              className="px-3 py-2 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedId === lastSavedReceipt.id ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === lastSavedReceipt.id ? 'Copied' : 'Copy Slip'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLastSavedReceipt(null)}
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Top Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Avg Store Health</span>
            <HeartPulse className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 font-mono tabular-nums">
            {healthStats.avgScore}/100
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {healthStats.healthy} Healthy · {healthStats.atRisk} At Risk
          </div>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>This Month Collected</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1.5 font-mono tabular-nums">
            Rs. {ledgerStats.thisMonthCollected.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">
            Est MRR: Rs. {ledgerStats.currentExpectedMrr.toLocaleString()} ({ledgerStats.collectionEfficiencyPct}%)
          </div>
        </div>

        <div className="bg-white border border-amber-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
            <span>Expiry &amp; CRM Queue</span>
            <CalendarClock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1.5 font-mono tabular-nums">
            {expiryBuckets.totalQueue}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">
            {crmNotes.length} CRM notes · {syncRiskStores.length} unsynced
          </div>
        </div>

        <div className="bg-white border border-rose-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-600">
            <span>Security &amp; Alerts</span>
            <ShieldCheck className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-1.5 font-mono tabular-nums">
            {securityDigest.alertsCount + securityDigest.lockedCount}
          </div>
          <div className="text-[11px] text-rose-600 mt-0.5">
            {securityDigest.alertsCount} alerts · {securityDigest.lockedCount} locked stores
          </div>
        </div>
      </div>

      {/* Main Card Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Top Bar: 4 Comprehensive Sub-Tabs + Search + Primary Buttons */}
        <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setSubTab('health')}
              className={`px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                subTab === 'health'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <HeartPulse className="w-3.5 h-3.5" />
              <span>Health &amp; Bulk ({healthReports.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('ledger')}
              className={`px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                subTab === 'ledger'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Payments &amp; MRR ({payments.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('expiry_crm')}
              className={`px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                subTab === 'expiry_crm'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Expiry Queue &amp; CRM ({expiryBuckets.totalQueue})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('geo_sync_sec')}
              className={`px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                subTab === 'geo_sync_sec'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>City, Sync &amp; Security</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:flex-initial min-w-[190px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search store, city, receipt..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadCloudData()}
              disabled={isLoadingCloud}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCloud ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            <button
              type="button"
              onClick={() => openCrmModalForShop()}
              className="px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <NotebookPen className="w-3.5 h-3.5" />
              <span>Add Note</span>
            </button>

            <button
              type="button"
              onClick={() => openRecordModalForShop()}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Payment</span>
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* SUB-TAB 1: STORE HEALTH, BULK ACTIONS, CSV & TOP PERFORMERS       */}
        {/* ================================================================= */}
        {subTab === 'health' && (
          <div className="p-4 space-y-4">
            {/* Top Performing Stores Leaderboard (Point 20) */}
            {topPerformingStores.length > 0 && (
              <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-950 inline-flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-600" />
                    <span>Top Performing &amp; Most Loyal Stores Leaderboard</span>
                  </span>
                  <span className="text-[11px] text-indigo-700 font-medium">
                    Ranked by Health, Bills, Staff &amp; 24h Traffic
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {topPerformingStores.map((r, idx) => (
                    <div
                      key={r.shop.id}
                      className="p-2.5 rounded-lg bg-white border border-indigo-200/80 flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-mono font-bold text-indigo-700">
                          #{idx + 1} · {r.score}/100
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9.5px] font-bold uppercase">
                          {r.packageType}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {r.shop.shop_name}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        {r.shop.total_transactions || 0} tx · {r.shop.total_staff || 0} staff ·{' '}
                        {r.requests24h} req
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Feature Adoption Digest */}
            {healthStats.topModules.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Top Used POS Modules (Real Shop Telemetry)</span>
                  </span>
                  <span className="text-[11px] text-slate-500">Across {shops.length} stores</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {healthStats.topModules.map(([mod, count]) => (
                    <span
                      key={mod}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <span className="capitalize">{mod.replace(/_/g, ' ')}</span>
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px]">
                        {count} shops
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Filter + Select All + CSV Export Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {allFilteredSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>{allFilteredSelected ? 'Deselect All' : 'Select All'}</span>
                </button>

                {(
                  [
                    { id: 'all', label: `All (${healthReports.length})` },
                    { id: 'at_risk', label: `At Risk (${healthStats.atRisk})` },
                    { id: 'moderate', label: `Moderate (${healthStats.moderate})` },
                    { id: 'healthy', label: `Healthy (${healthStats.healthy})` },
                    { id: 'expiring', label: `Expiring (${healthStats.expiringOrExpired})` }
                  ] as const
                ).map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHealthFilter(f.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                      healthFilter === f.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportHealthCsv}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  Export CSV {selectedShopIds.length > 0 ? `(${selectedShopIds.length})` : ''}
                </span>
              </button>
            </div>

            {/* Bulk Multi-Store Action Toolbar (Point 13) */}
            {selectedShopIds.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs font-bold">
                  {selectedShopIds.length} stores selected — Bulk Actions:
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={isBulkRunning}
                    onClick={() => void handleBulkPackageUpdate('basic')}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Set Basic (1m)
                  </button>
                  <button
                    type="button"
                    disabled={isBulkRunning}
                    onClick={() => void handleBulkPackageUpdate('pro')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Set Pro (1m)
                  </button>
                  <button
                    type="button"
                    disabled={isBulkRunning}
                    onClick={() => void handleBulkStatusUpdate(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>Unlock</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBulkRunning}
                    onClick={() => void handleBulkStatusUpdate(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Lock</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedShopIds([])}
                    className="px-2 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-[11px] font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Store Health List */}
            {filteredHealthReports.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Koi store is filter se match nahi karta.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredHealthReports.map(r => {
                  const waUrl = buildHealthFollowUpUrl(r);
                  const isSelected = selectedShopIds.includes(r.shop.id);
                  const latestNote = latestNoteByShop.get(r.shop.id);
                  const tierStyles =
                    r.tier === 'healthy'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : r.tier === 'moderate'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200';

                  return (
                    <div
                      key={r.shop.id}
                      className={`p-3.5 rounded-xl border transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-indigo-50/40 border-indigo-400'
                          : 'border-slate-200 hover:border-indigo-200'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {/* Bulk Checkbox */}
                        <button
                          type="button"
                          onClick={() => toggleSelectShop(r.shop.id)}
                          className="mt-1 text-slate-500 hover:text-indigo-600 cursor-pointer shrink-0"
                          title="Select store for bulk action"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-indigo-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        {/* Score Dial Box */}
                        <div
                          className={`w-14 h-14 rounded-xl border flex flex-col items-center justify-center shrink-0 font-mono ${tierStyles}`}
                        >
                          <span className="text-lg font-bold leading-none">{r.score}</span>
                          <span className="text-[9px] uppercase font-sans font-bold mt-0.5">
                            {r.tier === 'healthy'
                              ? 'Healthy'
                              : r.tier === 'moderate'
                              ? 'Moderate'
                              : 'At Risk'}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {r.shop.shop_name}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                              {r.packageType}
                            </span>
                            {!r.shop.is_active && (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                Locked
                              </span>
                            )}
                            {r.isExpired && (
                              <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                                Plan Expired
                              </span>
                            )}
                            {!r.isExpired && r.isExpiringSoon && (
                              <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold">
                                {r.remainingDays}d Left
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                            <span>{r.shop.owner_name}</span>
                            {r.shop.city && (
                              <>
                                <span>·</span>
                                <span>{r.shop.city}</span>
                              </>
                            )}
                            <span>·</span>
                            <span className="font-mono text-[11px]">
                              24h Req: {r.requests24h} · Reads: {r.fbReads24h}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {r.reasons.map((reason, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10.5px] font-medium"
                              >
                                {reason}
                              </span>
                            ))}
                            {latestNote && (
                              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10.5px] font-semibold">
                                CRM: {formatCrmTagLabel(latestNote.tag)} — {latestNote.note_text.slice(0, 40)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() => openRecordModalForShop(r.shop)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Pay / Renew</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openCrmModalForShop(r.shop)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <NotebookPen className="w-3.5 h-3.5" />
                          <span>CRM</span>
                        </button>

                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => onInspectShop(r.shop)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* SUB-TAB 2: PAYMENT LEDGER + EXPECTED MRR VS ACTUAL COLLECTED      */}
        {/* ================================================================= */}
        {subTab === 'ledger' && (
          <div className="p-4 space-y-4">
            {/* Expected MRR vs Actual Collected Comparison (Point 12) */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-emerald-600" />
                    <span>Expected MRR vs Actual Collected (6-Month Comparison)</span>
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Active Basic/Pro plans ki expected income vs asal recorded PKR receipts
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold font-mono">
                    This Month: {ledgerStats.collectionEfficiencyPct}% Collected
                  </span>
                  <button
                    type="button"
                    onClick={handleExportPaymentsCsv}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-2 pt-2 items-end">
                {ledgerStats.monthlyComparison.map(m => {
                  const expPct = Math.max(
                    4,
                    Math.round((m.expectedMrr / ledgerStats.maxRevenueBar) * 100)
                  );
                  const actPct = Math.max(
                    m.actualCollected > 0 ? 4 : 0,
                    Math.round((m.actualCollected / ledgerStats.maxRevenueBar) * 100)
                  );
                  return (
                    <div key={m.monthKey} className="space-y-1.5 text-center">
                      <div className="h-24 flex items-end justify-center gap-1 px-1">
                        <div
                          className="w-3 sm:w-4 rounded-t bg-slate-300"
                          style={{ height: `${expPct}%` }}
                          title={`Expected MRR: Rs. ${m.expectedMrr.toLocaleString()}`}
                        />
                        <div
                          className="w-3 sm:w-4 rounded-t bg-emerald-600"
                          style={{ height: `${actPct}%` }}
                          title={`Actual Collected: Rs. ${m.actualCollected.toLocaleString()}`}
                        />
                      </div>
                      <div className="text-[11px] font-bold text-slate-700">{m.label}</div>
                      <div className="text-[9.5px] font-mono text-slate-500">
                        {Math.round(m.actualCollected / 1000)}k / {Math.round(m.expectedMrr / 1000)}k
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-600 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" /> Expected MRR
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" /> Actual Collected
                </span>
              </div>
            </div>

            {/* Method Breakdown Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'jazzcash', label: 'JazzCash', amt: ledgerStats.byMethod.jazzcash },
                  { id: 'easypaisa', label: 'EasyPaisa', amt: ledgerStats.byMethod.easypaisa },
                  { id: 'bank', label: 'Bank Transfer', amt: ledgerStats.byMethod.bank },
                  { id: 'cash', label: 'Cash', amt: ledgerStats.byMethod.cash }
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethodFilter(prev => (prev === m.id ? 'all' : m.id))}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    methodFilter === m.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div
                    className={`text-[11px] font-semibold ${
                      methodFilter === m.id ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {m.label}
                  </div>
                  <div className="text-sm font-bold font-mono tabular-nums mt-0.5">
                    Rs. {m.amt.toLocaleString()}
                  </div>
                </button>
              ))}
            </div>

            {loadError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                {loadError}
              </div>
            )}

            {isLoadingCloud && payments.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                <span className="text-xs font-medium">Loading Subscription Payment Ledger...</span>
              </div>
            ) : filteredPayments.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">Abhi koi payment receipt darj nahi hai</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  &ldquo;Record Payment&rdquo; par click kar ke JazzCash, EasyPaisa ya Bank transfer record karein — foran WhatsApp Receipt Slip aur package activation ho jayegi!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPayments.map(p => {
                  const waUrl = buildPaymentWhatsAppReceiptUrl(p);
                  const isBusy = busyPaymentId === p.id;
                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10.5px] font-mono font-bold">
                            {p.receipt_no}
                          </span>
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {p.shop_name}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10.5px] font-bold uppercase">
                            {p.package_type} · {p.duration_label}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-bold">
                            {formatPaymentMethodLabel(p.payment_method)}
                          </span>
                        </div>

                        <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-emerald-700 font-mono">
                            Rs. {p.amount_pkr.toLocaleString()}
                          </span>
                          <span>·</span>
                          <span>{p.owner_name}</span>
                          <span>·</span>
                          <span>Paid: {p.paid_date}</span>
                          {p.valid_until && (
                            <>
                              <span>·</span>
                              <span className="font-semibold text-slate-800">
                                Valid till: {p.valid_until}
                              </span>
                            </>
                          )}
                          {p.reference_no && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-[11px]">TID/Ref: {p.reference_no}</span>
                            </>
                          )}
                        </div>

                        {p.note && <div className="text-[11px] text-slate-500">Note: {p.note}</div>}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp Receipt</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleCopyReceipt(p)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === p.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === p.id ? 'Copied' : 'Copy Slip'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeletePayment(p.id)}
                          title="Delete payment receipt"
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* SUB-TAB 3: AUTOMATED EXPIRY QUEUE & STORE CRM FOLLOW-UP NOTES     */}
        {/* ================================================================= */}
        {subTab === 'expiry_crm' && (
          <div className="p-4 space-y-5">
            {/* Automated Expiry Reminder Queue (Point 16) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    Automated Expiry Reminder Queue (3-Day / 1-Day / Expired)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Ready-to-send WhatsApp renewal reminders har expiry stage ke mutabiq
                  </p>
                </div>
              </div>

              {expiryBuckets.totalQueue === 0 ? (
                <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-center text-xs font-semibold text-emerald-800">
                  Zabardast! Is waqt koi paid plan expire nahi hua ya 14 din mein expire hone wala nahi hai.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        title: `Expired Plans (${expiryBuckets.expired.length})`,
                        items: expiryBuckets.expired,
                        badgeCls: 'bg-rose-600 text-white'
                      },
                      {
                        title: `Ending Today / 1 Day (${expiryBuckets.urgent1d.length})`,
                        items: expiryBuckets.urgent1d,
                        badgeCls: 'bg-rose-100 text-rose-800'
                      },
                      {
                        title: `Expiring in 2-3 Days (${expiryBuckets.soon3d.length})`,
                        items: expiryBuckets.soon3d,
                        badgeCls: 'bg-amber-100 text-amber-800'
                      },
                      {
                        title: `Expiring in 4-14 Days (${expiryBuckets.upcoming14d.length})`,
                        items: expiryBuckets.upcoming14d,
                        badgeCls: 'bg-indigo-100 text-indigo-800'
                      }
                    ] as const
                  )
                    .filter(b => b.items.length > 0)
                    .map(bucket => (
                      <div
                        key={bucket.title}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${bucket.badgeCls}`}>
                            {bucket.title}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {bucket.items.map(r => {
                            const waUrl = buildHealthFollowUpUrl(r);
                            return (
                              <div
                                key={r.shop.id}
                                className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-900 truncate">
                                    {r.shop.shop_name}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {r.packageType.toUpperCase()} ·{' '}
                                    {r.isExpired ? 'Expired' : `${r.remainingDays ?? 0}d left`}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {waUrl && (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      <span>Remind</span>
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openRecordModalForShop(r.shop)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Renew
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Store CRM Notes & Call Follow-Up Log (Point 11) */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <NotebookPen className="w-4 h-4 text-indigo-600" />
                    <span>Store CRM Notes &amp; Call Follow-Up Log ({crmNotes.length})</span>
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Har store ke liye Super Admin ke private remarks, call status aur follow-up dates
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openCrmModalForShop()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add CRM Note</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: 'All Tags' },
                    { id: 'follow_up', label: 'Follow-Up' },
                    { id: 'payment_promised', label: 'Payment Promised' },
                    { id: 'called', label: 'Called' },
                    { id: 'vip', label: 'VIP / Loyal' },
                    { id: 'issue', label: 'Support Issue' }
                  ] as const
                ).map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCrmTagFilter(t.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      crmTagFilter === t.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {filteredCrmNotes.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Abhi koi CRM note save nahi hai. Kisi bhi store par call ya follow-up note add karein!
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredCrmNotes.map(note => {
                    const isBusy = busyNoteId === note.id;
                    return (
                      <div
                        key={note.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">
                              {note.shop_name}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                              {formatCrmTagLabel(note.tag)}
                            </span>
                            {note.follow_up_date && (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                Follow-up: {note.follow_up_date}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-700">{note.note_text}</p>
                          <div className="text-[10.5px] text-slate-400">
                            {new Date(note.created_at).toLocaleString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}{' '}
                            · {note.created_by}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteCrmNote(note.id)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer self-end sm:self-center disabled:opacity-50"
                          title="Delete CRM note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* SUB-TAB 4: CITY GROWTH, BACKUP/SYNC RISK & SECURITY DIGEST        */}
        {/* ================================================================= */}
        {subTab === 'geo_sync_sec' && (
          <div className="p-4 space-y-5">
            {/* Point 15: City / District Growth Report */}
            <div className="space-y-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-indigo-600" />
                  <span>City / District Growth Report ({cityGrowthRows.length} Locations)</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Kis shahr / ilaqe se sabse zyada stores, paid packages aur traffic aa raha hai
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {cityGrowthRows.slice(0, 12).map(c => {
                  const convPct = c.total > 0 ? Math.round((c.paid / c.total) * 100) : 0;
                  return (
                    <div
                      key={c.city}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{c.city}</span>
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-mono font-bold">
                          {c.total} stores
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 flex items-center justify-between">
                        <span>Paid: {c.paid} ({convPct}%)</span>
                        <span>Active: {c.active}</span>
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500">
                        24h Traffic: {c.traffic24h.toLocaleString()} req
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Point 18: Backup & Sync Risk Monitor */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <DatabaseBackup className="w-4 h-4 text-amber-600" />
                    <span>Backup &amp; Cloud Sync Risk Monitor ({syncRiskStores.length})</span>
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Stores jinhon ne 7+ din se cloud sync nahi kiya — unka backup export ya reminder bhejein
                  </p>
                </div>
                {syncRiskStores.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportSyncRiskCsv}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Sync Risk CSV</span>
                  </button>
                )}
              </div>

              {syncRiskStores.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                  Tamam stores pichle 7 dinon mein kam az kam ek baar cloud sync kar chuke hain!
                </div>
              ) : (
                <div className="space-y-2">
                  {syncRiskStores.slice(0, 10).map(({ shop, daysSinceSync }) => {
                    const waSyncUrl = buildSyncReminderUrl(shop);
                    return (
                      <div
                        key={shop.id}
                        className="p-3 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {shop.shop_name} ({shop.owner_name})
                          </div>
                          <div className="text-[11px] text-amber-900">
                            {daysSinceSync === null
                              ? 'Never Synced to Cloud'
                              : `${daysSinceSync} days since last sync`}{' '}
                            · {shop.total_transactions || 0} recorded transactions
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              superAdminService.exportShopBackup(shop.id, shop.shop_name)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>JSON Backup</span>
                          </button>
                          {waSyncUrl && (
                            <a
                              href={waSyncUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>Remind</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Point 19: Security & Suspicious Login Digest */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Security &amp; Suspicious Login Digest</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Failed attempts, device revocations, password resets aur locked accounts ka summary
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-lg font-bold font-mono text-rose-700">
                    {securityDigest.alertsCount}
                  </div>
                  <div className="text-[11px] font-semibold text-rose-700">High Alerts</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-lg font-bold font-mono text-amber-700">
                    {securityDigest.warnsCount}
                  </div>
                  <div className="text-[11px] font-semibold text-amber-700">Warnings</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-100 border border-slate-200">
                  <div className="text-lg font-bold font-mono text-slate-800">
                    {securityDigest.lockedCount}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-700">Locked Stores</div>
                </div>
              </div>

              {securityDigest.suspicious.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                  Koi suspicious login ya security alert event record nahi hua.
                </div>
              ) : (
                <div className="space-y-2">
                  {securityDigest.suspicious.map(log => {
                    const matchedShop = shops.find(s => s.id === log.shop_id);
                    return (
                      <div
                        key={log.id}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          log.severity === 'alert'
                            ? 'bg-rose-50/50 border-rose-200'
                            : 'bg-amber-50/40 border-amber-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                log.severity === 'alert'
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-amber-600 text-white'
                              }`}
                            >
                              {log.severity}
                            </span>
                            <span className="text-xs font-bold text-slate-900">
                              {log.action} — {log.shop_name}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700 mt-0.5">{log.details}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {log.user_name} ({log.user_role}) ·{' '}
                            {new Date(log.timestamp).toLocaleString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </div>
                        </div>
                        {matchedShop && (
                          <button
                            type="button"
                            onClick={() => onInspectShop(matchedShop)}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold shrink-0 cursor-pointer"
                          >
                            Inspect
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Record Subscription Payment Modal */}
      {showRecordModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-emerald-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Record Subscription Payment &amp; Slip
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    JazzCash / EasyPaisa / Bank payment save karein aur WhatsApp receipt bhejein
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRecordModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-5 overflow-y-auto space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Store *
                </label>
                <select
                  required
                  value={selectedShopId}
                  onChange={e => handleSelectShopInModal(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                >
                  {shops.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.shop_name} ({s.owner_name}) {s.city ? `— ${s.city}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Package *</label>
                  <select
                    value={payPackage}
                    onChange={e => handlePackageChangeInModal(e.target.value as ShopPackageType)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="basic">BASIC</option>
                    <option value="pro">PRO</option>
                    <option value="free">FREE</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Duration *</label>
                  <select
                    value={payDurationLabel}
                    onChange={e => handleDurationChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {DURATION_PRESET_OPTIONS.map(opt => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Amount (PKR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={payAmount}
                    onChange={e => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Method *
                  </label>
                  <select
                    value={payMethod}
                    onChange={e => setPayMethod(e.target.value as SaPaymentMethod)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="jazzcash">JazzCash</option>
                    <option value="easypaisa">EasyPaisa</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    TID / Reference # (Optional)
                  </label>
                  <input
                    type="text"
                    value={payReference}
                    onChange={e => setPayReference(e.target.value)}
                    placeholder="e.g. 0982341255"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Paid Date *</label>
                  <input
                    type="date"
                    required
                    value={payPaidDate}
                    onChange={e => setPayPaidDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Valid Until (Expiry)
                  </label>
                  <input
                    type="date"
                    value={payValidUntil}
                    onChange={e => setPayValidUntil(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={e => setPayNote(e.target.value)}
                  placeholder="e.g. Renewal for 1 month Pro verified"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoExtendPackage}
                  onChange={e => setAutoExtendPackage(e.target.checked)}
                  className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                />
                <div className="text-xs text-emerald-950">
                  <span className="font-bold block">
                    Save ke sath store ka package &amp; expiry date auto-activate karein
                  </span>
                  <span className="text-[11px] text-emerald-800">
                    Store ke cloud policy par selected package ({payPackage.toUpperCase()}) aur valid until date foran apply ho jayegi.
                  </span>
                </div>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPayment}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSavingPayment ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Save &amp; Generate Receipt</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Store CRM Note Modal (Point 11) */}
      {showCrmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-indigo-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <NotebookPen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Store CRM / Call Note</h3>
                  <p className="text-[11px] text-slate-600">
                    Sirf Super Admin ko nazar aayega — customer follow-up yaad rakhne ke liye
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCrmModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCrmNote} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Store *</label>
                <select
                  required
                  value={crmShopId}
                  onChange={e => setCrmShopId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {shops.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.shop_name} ({s.owner_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status Tag *</label>
                  <select
                    value={crmTag}
                    onChange={e => setCrmTag(e.target.value as SaStoreNoteTag)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="follow_up">Follow-Up</option>
                    <option value="called">Called</option>
                    <option value="payment_promised">Payment Promised</option>
                    <option value="vip">VIP / Loyal</option>
                    <option value="issue">Support Issue</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Next Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={crmFollowUpDate}
                    onChange={e => setCrmFollowUpDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Remarks / Call Detail *
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={600}
                  value={crmNoteText}
                  onChange={e => setCrmNoteText(e.target.value)}
                  placeholder="e.g. Owner se phone par baat hui, Friday ko JazzCash bhejenge..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCrmModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingNote}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSavingNote ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <NotebookPen className="w-3.5 h-3.5" />
                  )}
                  <span>Save Note</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
