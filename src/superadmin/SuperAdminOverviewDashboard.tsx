/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import {
  Building2,
  TrendingUp,
  Users,
  Activity,
  Lock,
  Bell,
  Trash2,
  Cpu,
  Radio,
  KeyRound,
  MessageCircle,
  Eye,
  ArrowUpRight,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sliders,
  Crown,
  Bot,
  HeartPulse
} from 'lucide-react';
import {
  TenantShopInfo,
  PlatformModuleControlConfig,
  ShopPackageType,
  AuditLogEntry
} from './types';
import { ShopUsageReportRow } from '../utils/usageTracker';
import { superAdminService, DEFAULT_PACKAGE_POLICIES } from './superAdminService';

export type SuperAdminSectionTab =
  | 'overview'
  | 'shops'
  | 'user_activity'
  | 'quota'
  | 'modules'
  | 'push'
  | 'video_guide'
  | 'packages_info'
  | 'ai_bot_learning'
  | 'billing_health'
  | 'deleted_entries'
  | 'diagnostics'
  | 'analytics'
  | 'security';

interface SuperAdminOverviewDashboardProps {
  shops: TenantShopInfo[];
  shopUsageRows: ShopUsageReportRow[];
  combinedUsage: ShopUsageReportRow;
  moduleConfig: PlatformModuleControlConfig;
  auditLogs: AuditLogEntry[];
  deletedEntriesCount: number;
  isMaintenanceMode: boolean;
  onNavigateTab: (tab: SuperAdminSectionTab) => void;
  onOpenStoreWithFilter: (range: 'all' | '7d' | '30d') => void;
  onOpenWhatsAppForShop: (shop: TenantShopInfo) => void;
  onInspectShop: (shop: TenantShopInfo) => void;
}

function parseShopCreatedMs(shop: TenantShopInfo): number {
  const raw = shop.created_at;
  if (typeof raw === 'string' && raw.trim()) {
    const ms = new Date(raw).getTime();
    if (!Number.isNaN(ms) && ms > 0) return ms;
  }
  return 0;
}

function parseShopLastLoginMs(shop: TenantShopInfo): number {
  const raw = shop.last_activity;
  if (typeof raw === 'string' && raw.trim()) {
    const ms = new Date(raw).getTime();
    if (!Number.isNaN(ms) && ms > 0) return ms;
  }
  return 0;
}

function getEffectiveMonthlyRatePkr(
  tier: ShopPackageType,
  moduleConfig: PlatformModuleControlConfig
): number {
  if (tier === 'free') return 0;
  const pol = moduleConfig.packageDefaults?.[tier] || DEFAULT_PACKAGE_POLICIES[tier];
  if (!pol) return tier === 'pro' ? 1000 : 500;
  if (pol.isSpecialOfferActive && typeof pol.specialOfferPricePkr === 'number' && pol.specialOfferPricePkr >= 0) {
    return pol.specialOfferPricePkr;
  }
  return typeof pol.originalPricePkr === 'number' && pol.originalPricePkr >= 0
    ? pol.originalPricePkr
    : tier === 'pro'
    ? 1000
    : 500;
}

function getShopPowerTier(usageRow?: ShopUsageReportRow): 'not_use' | 'normal' | 'high' | 'heavy' {
  const req = usageRow?.last24h?.netlifyTotalRequests || 0;
  const reads = usageRow?.daily?.firebaseReads || 0;
  const writes = (usageRow?.daily?.firebaseWrites || 0) + (usageRow?.daily?.firebaseDeletes || 0);

  if (req <= 0 && reads <= 0 && writes <= 0) return 'not_use';
  if (req > 2000 || reads > 2500 || writes > 500) return 'heavy';
  if (req > 600 || reads > 800 || writes > 150) return 'high';
  return 'normal';
}

export const SuperAdminOverviewDashboard: React.FC<SuperAdminOverviewDashboardProps> = ({
  shops,
  shopUsageRows,
  combinedUsage,
  moduleConfig,
  auditLogs,
  deletedEntriesCount,
  isMaintenanceMode,
  onNavigateTab,
  onOpenStoreWithFilter,
  onOpenWhatsAppForShop,
  onInspectShop
}) => {
  const stats = useMemo(() => {
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const sevenDaysAgo = nowMs - 7 * dayMs;
    const thirtyDaysAgo = nowMs - 30 * dayMs;

    const usageMap = new Map<string, ShopUsageReportRow>();
    shopUsageRows.forEach(r => usageMap.set(r.shopId, r));

    const basicRate = getEffectiveMonthlyRatePkr('basic', moduleConfig);
    const proRate = getEffectiveMonthlyRatePkr('pro', moduleConfig);

    let newLast7d = 0;
    let newLast30d = 0;
    let oldOver30d = 0;
    let activeUsers = 0;
    let inactiveUsers = 0;
    let lockedStores = 0;

    let freeCount = 0;
    let basicCount = 0;
    let proCount = 0;
    let basicActivePaid = 0;
    let proActivePaid = 0;

    let powerNotUse = 0;
    let powerNormal = 0;
    let powerHigh = 0;
    let powerHeavy = 0;

    const expiringOrAttention: Array<{
      shop: TenantShopInfo;
      packageType: ShopPackageType;
      reason: string;
      urgency: 'critical' | 'warning' | 'locked';
      daysLeft: number | null;
      formattedExpiry: string | null;
    }> = [];

    shops.forEach(shop => {
      const createdMs = parseShopCreatedMs(shop);
      const lastLoginMs = parseShopLastLoginMs(shop);
      const uRow = usageMap.get(shop.id);

      if (createdMs >= sevenDaysAgo) newLast7d += 1;
      if (createdMs >= thirtyDaysAgo) {
        newLast30d += 1;
      } else {
        oldOver30d += 1;
      }

      const powerTier = getShopPowerTier(uRow);
      if (powerTier === 'not_use') powerNotUse += 1;
      else if (powerTier === 'normal') powerNormal += 1;
      else if (powerTier === 'high') powerHigh += 1;
      else powerHeavy += 1;

      const hasRecentUsage = powerTier !== 'not_use';
      const hasRecentLogin = lastLoginMs >= sevenDaysAgo;

      if (!shop.is_active) {
        lockedStores += 1;
        inactiveUsers += 1;
      } else if (hasRecentUsage || hasRecentLogin || createdMs >= sevenDaysAgo) {
        activeUsers += 1;
      } else {
        inactiveUsers += 1;
      }

      const sub = superAdminService.getShopPackageSubscriptionStatus(shop.id);
      const effPkg: ShopPackageType = sub.effectivePackageType || shop.package_type || 'free';
      const cfgPkg: ShopPackageType = sub.configuredPackageType || shop.package_type || 'free';

      if (effPkg === 'pro') {
        proCount += 1;
        if (shop.is_active && !sub.isExpired) proActivePaid += 1;
      } else if (effPkg === 'basic') {
        basicCount += 1;
        if (shop.is_active && !sub.isExpired) basicActivePaid += 1;
      } else {
        freeCount += 1;
      }

      if (!shop.is_active) {
        expiringOrAttention.push({
          shop,
          packageType: cfgPkg,
          reason: 'Account Locked',
          urgency: 'locked',
          daysLeft: null,
          formattedExpiry: sub.formattedExpiresAt || null
        });
      } else if (cfgPkg !== 'free' && sub.isExpired) {
        expiringOrAttention.push({
          shop,
          packageType: cfgPkg,
          reason: 'Package Expired (Fallback Free)',
          urgency: 'critical',
          daysLeft: 0,
          formattedExpiry: sub.formattedExpiresAt || null
        });
      } else if (cfgPkg !== 'free' && typeof sub.remainingDays === 'number' && sub.remainingDays <= 14) {
        expiringOrAttention.push({
          shop,
          packageType: cfgPkg,
          reason:
            sub.remainingDays <= 3
              ? `Expiring in ${sub.remainingDays}d`
              : `Renew within ${sub.remainingDays}d`,
          urgency: sub.remainingDays <= 3 ? 'critical' : 'warning',
          daysLeft: sub.remainingDays,
          formattedExpiry: sub.formattedExpiresAt || null
        });
      }
    });

    const basicMonthlyIncome = basicActivePaid * basicRate;
    const proMonthlyIncome = proActivePaid * proRate;
    const totalMonthlyIncome = basicMonthlyIncome + proMonthlyIncome;
    const projectedAnnualIncome = totalMonthlyIncome * 12;
    const totalPaidCount = basicCount + proCount;
    const paidConversionPct =
      shops.length > 0 ? Number(((totalPaidCount / shops.length) * 100).toFixed(1)) : 0;

    // 6-Month Signup & Cumulative Monthly Income Trend (real timestamps from registered shops)
    const now = new Date();
    const monthlyTrend: Array<{
      key: string;
      label: string;
      newSignups: number;
      estMonthlyIncome: number;
    }> = [];

    for (let i = 5; i >= 0; i -= 1) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const startMs = monthStart.getTime();
      const endMs = monthEnd.getTime();

      let signupsInMonth = 0;
      let cumulativeMrr = 0;

      shops.forEach(s => {
        const cMs = parseShopCreatedMs(s);
        if (cMs >= startMs && cMs <= endMs) {
          signupsInMonth += 1;
        }
        if (cMs <= endMs && s.is_active) {
          const sub = superAdminService.getShopPackageSubscriptionStatus(s.id);
          const eff = sub.effectivePackageType || s.package_type || 'free';
          if (eff === 'pro' && !sub.isExpired) cumulativeMrr += proRate;
          else if (eff === 'basic' && !sub.isExpired) cumulativeMrr += basicRate;
        }
      });

      monthlyTrend.push({
        key: `${monthStart.getFullYear()}-${monthStart.getMonth() + 1}`,
        label: monthStart.toLocaleDateString('en-US', { month: 'short' }),
        newSignups: signupsInMonth,
        estMonthlyIncome: cumulativeMrr
      });
    }

    const maxMonthlyIncomeBar = Math.max(1000, ...monthlyTrend.map(m => m.estMonthlyIncome));
    const maxMonthlySignupsBar = Math.max(1, ...monthlyTrend.map(m => m.newSignups));

    const newestShops = [...shops]
      .sort((a, b) => parseShopCreatedMs(b) - parseShopCreatedMs(a))
      .slice(0, 5);

    const priorityAttention = expiringOrAttention
      .sort((a, b) => {
        const order = { critical: 0, warning: 1, locked: 2 };
        if (order[a.urgency] !== order[b.urgency]) return order[a.urgency] - order[b.urgency];
        return (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
      })
      .slice(0, 5);

    return {
      totalShops: shops.length,
      newLast7d,
      newLast30d,
      oldOver30d,
      activeUsers,
      inactiveUsers,
      lockedStores,
      freeCount,
      basicCount,
      proCount,
      basicActivePaid,
      proActivePaid,
      basicRate,
      proRate,
      basicMonthlyIncome,
      proMonthlyIncome,
      totalMonthlyIncome,
      projectedAnnualIncome,
      totalPaidCount,
      paidConversionPct,
      expiringCount: expiringOrAttention.filter(x => x.urgency !== 'locked').length,
      powerNotUse,
      powerNormal,
      powerHigh,
      powerHeavy,
      monthlyTrend,
      maxMonthlyIncomeBar,
      maxMonthlySignupsBar,
      newestShops,
      priorityAttention
    };
  }, [shops, shopUsageRows, moduleConfig]);

  const totalCountSafe = Math.max(1, stats.totalShops);
  const activePct = Math.round((stats.activeUsers / totalCountSafe) * 100);
  const idleUnlockedCount = Math.max(0, stats.inactiveUsers - stats.lockedStores);
  const idlePct = Math.round((idleUnlockedCount / totalCountSafe) * 100);
  const lockedPct = Math.max(0, 100 - activePct - idlePct);

  const proSharePct = Math.round((stats.proCount / totalCountSafe) * 100);
  const basicSharePct = Math.round((stats.basicCount / totalCountSafe) * 100);
  const freeSharePct = Math.max(0, 100 - proSharePct - basicSharePct);

  const quickModules: Array<{
    tab: SuperAdminSectionTab;
    title: string;
    subtitle: string;
    metric: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      tab: 'shops',
      title: 'All Stores & Users',
      subtitle: 'Manage accounts, WhatsApp templates & lock status',
      metric: `${stats.totalShops} stores`,
      icon: Building2
    },
    {
      tab: 'modules',
      title: 'Packages & Permissions',
      subtitle: 'Free, Basic & Pro pricing and module locks',
      metric: `${stats.totalPaidCount} paid`,
      icon: Sliders
    },
    {
      tab: 'billing_health',
      title: 'Payments & Store Health',
      subtitle: 'Payment ledger, WhatsApp receipts & 0-100 health score',
      metric: `${stats.totalPaidCount} paid`,
      icon: HeartPulse
    },
    {
      tab: 'ai_bot_learning',
      title: 'AI Bot Learning & Teach',
      subtitle: 'Unanswered gaps, pain points & 1-click bot teaching',
      metric: 'Live Bot Inbox',
      icon: Bot
    },
    {
      tab: 'quota',
      title: 'Quota & Usage (99%)',
      subtitle: 'Netlify 24h & Firebase daily power tracking',
      metric: `${combinedUsage.last24h.netlifyTotalRequests.toLocaleString()} req`,
      icon: Activity
    },
    {
      tab: 'push',
      title: 'Geo Push & Popup Ads',
      subtitle: 'Province, district & city broadcast campaigns',
      metric: 'Targeted Studio',
      icon: Bell
    },
    {
      tab: 'deleted_entries',
      title: '90-Day Deleted Archive',
      subtitle: 'Permanent delete safety records across shops',
      metric: `${deletedEntriesCount} archived`,
      icon: Trash2
    },
    {
      tab: 'analytics',
      title: 'Global Audit Logs',
      subtitle: 'Track admin & system actions chronologically',
      metric: `${auditLogs.length} events`,
      icon: Radio
    },
    {
      tab: 'diagnostics',
      title: 'Diagnostics & System Test',
      subtitle: 'Run live POS & server core health checks',
      metric: 'Health Runner',
      icon: Cpu
    },
    {
      tab: 'security',
      title: 'Master Security & Maint.',
      subtitle: 'Master keys, global signup lock & maintenance',
      metric: isMaintenanceMode ? 'Maintenance ON' : 'Normal Live',
      icon: KeyRound
    }
  ];

  return (
    <div className="space-y-6">
      {/* Row 1: 4 Executive KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Monthly Income (MRR) */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Monthly Income (Est. MRR)</p>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                Rs. {stats.totalMonthlyIncome.toLocaleString()}
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-700 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Yearly: <strong className="text-slate-800">Rs. {stats.projectedAnnualIncome.toLocaleString()}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('modules')}
              className="text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
            >
              <span>Rates</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* KPI 2: Total Registered Stores (New vs Old) */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Registered Stores</p>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {stats.totalShops.toLocaleString()}
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200/70 flex items-center justify-center text-indigo-700 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              New 30d: <strong className="text-emerald-700">{stats.newLast30d}</strong> · Old:{' '}
              <strong className="text-slate-800">{stats.oldOver30d}</strong>
            </span>
            <button
              type="button"
              onClick={() => onOpenStoreWithFilter('30d')}
              className="text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
            >
              <span>View New</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* KPI 3: Active vs Inactive Users */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Active vs Inactive Users</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                  {stats.activeUsers}
                </span>
                <span className="text-xs text-slate-400 font-mono">/ {stats.inactiveUsers} inactive</span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200/70 flex items-center justify-center text-sky-700 shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden flex">
              <div className="bg-emerald-500 h-full" style={{ width: `${activePct}%` }} />
              <div className="bg-slate-400 h-full" style={{ width: `${idlePct}%` }} />
              <div className="bg-rose-500 h-full" style={{ width: `${lockedPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
              <span>Active {activePct}%</span>
              <span>Locked: {stats.lockedStores}</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Paid Subscriptions & Expiring Alerts */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Paid Packages (Basic + Pro)</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {stats.totalPaidCount}
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  ({stats.paidConversionPct}% paid)
                </span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-700 shrink-0">
              <Crown className="w-4 h-4" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Free: <strong className="text-slate-800">{stats.freeCount}</strong> · Renewals:{' '}
              <strong className={stats.expiringCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                {stats.expiringCount}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('shops')}
              className="text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
            >
              <span>Stores</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Package Revenue Breakdown + User Lifecycle & Power Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 Cols: Package-Wise Users & Monthly Income + 6-Month Trend */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Package-Wise Users &amp; Monthly Income Breakdown
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Har package ke active stores, user share aur mahana aamdani (PKR) ki live calculation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('modules')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                Edit Package Prices →
              </button>
            </div>

            {/* Proportional Package Share Strip */}
            <div className="mt-4 space-y-2">
              <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  className="bg-amber-500 h-full transition-all"
                  style={{ width: `${proSharePct}%` }}
                  title={`Pro: ${stats.proCount} (${proSharePct}%)`}
                />
                <div
                  className="bg-indigo-600 h-full transition-all"
                  style={{ width: `${basicSharePct}%` }}
                  title={`Basic: ${stats.basicCount} (${basicSharePct}%)`}
                />
                <div
                  className="bg-slate-300 h-full transition-all"
                  style={{ width: `${freeSharePct}%` }}
                  title={`Free: ${stats.freeCount} (${freeSharePct}%)`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                  Pro: <strong className="text-slate-900">{stats.proCount}</strong> ({proSharePct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />
                  Basic: <strong className="text-slate-900">{stats.basicCount}</strong> ({basicSharePct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                  Free: <strong className="text-slate-900">{stats.freeCount}</strong> ({freeSharePct}%)
                </span>
              </div>
            </div>

            {/* Structured Package Income Table */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-y border-slate-200 bg-slate-50/70 text-slate-500 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Package Tier</th>
                    <th className="py-2.5 px-3 text-right">Stores</th>
                    <th className="py-2.5 px-3 text-right">Active Paying</th>
                    <th className="py-2.5 px-3 text-right">Rate / Month</th>
                    <th className="py-2.5 px-3 text-right">Monthly Income</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">
                      Pro Package
                      <span className="block text-[11px] font-normal text-slate-400">
                        High-speed sync · 15GB Vault
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{stats.proCount}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 font-bold">{stats.proActivePaid}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">Rs. {stats.proRate.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                      Rs. {stats.proMonthlyIncome.toLocaleString()}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">
                      Basic Package
                      <span className="block text-[11px] font-normal text-slate-400">
                        Standard POS · Up to 5 Staff
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{stats.basicCount}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 font-bold">{stats.basicActivePaid}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">Rs. {stats.basicRate.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                      Rs. {stats.basicMonthlyIncome.toLocaleString()}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">
                      Free Package
                      <span className="block text-[11px] font-normal text-slate-400">
                        Upgrade conversion pool
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{stats.freeCount}</td>
                    <td className="py-2.5 px-3 text-right text-slate-400">0</td>
                    <td className="py-2.5 px-3 text-right text-slate-400">Rs. 0</td>
                    <td className="py-2.5 px-3 text-right text-slate-400">Rs. 0</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50/60 font-mono tabular-nums">
                    <td className="py-2.5 px-3 font-sans font-bold text-slate-900">Total Monthly</td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{stats.totalShops}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                      {stats.basicActivePaid + stats.proActivePaid}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400">—</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 text-sm">
                      Rs. {stats.totalMonthlyIncome.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* 6-Month Growth & Revenue Bars */}
          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-800">
                6-Month Signups &amp; Monthly Income Trend
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                Real store creation timeline
              </span>
            </div>
            <div className="grid grid-cols-6 gap-2 items-end h-28 pt-2">
              {stats.monthlyTrend.map(m => {
                const incomeH =
                  m.estMonthlyIncome > 0
                    ? Math.max(14, Math.round((m.estMonthlyIncome / stats.maxMonthlyIncomeBar) * 76))
                    : 6;
                const signupH =
                  m.newSignups > 0
                    ? Math.max(12, Math.round((m.newSignups / stats.maxMonthlySignupsBar) * 76))
                    : 4;
                return (
                  <div
                    key={m.key}
                    className="flex flex-col items-center gap-1"
                    title={`${m.label}: +${m.newSignups} new stores · Est. MRR Rs. ${m.estMonthlyIncome.toLocaleString()}`}
                  >
                    <div className="text-[10px] font-mono tabular-nums text-slate-500">
                      +{m.newSignups}
                    </div>
                    <div className="w-full flex items-end justify-center gap-1 h-16">
                      <div
                        className="w-3 rounded-t bg-indigo-500/85 transition-all"
                        style={{ height: `${signupH}%` }}
                      />
                      <div
                        className="w-3 rounded-t bg-emerald-500/85 transition-all"
                        style={{ height: `${incomeH}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">{m.label}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-end gap-4 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" />
                New Signups
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                Est. Monthly Income
              </span>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: User Cohorts & 24h Platform Power Health */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">User Activity &amp; Cohort Breakdown</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                New, old, active, inactive aur locked accounts ki real-time ginti.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                <span className="text-[11px] font-sans text-slate-500 block">New Users (7d)</span>
                <span className="text-lg font-bold text-emerald-700 mt-0.5 block">{stats.newLast7d}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                <span className="text-[11px] font-sans text-slate-500 block">New Users (30d)</span>
                <span className="text-lg font-bold text-indigo-700 mt-0.5 block">{stats.newLast30d}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                <span className="text-[11px] font-sans text-slate-500 block">Old Users (30d+)</span>
                <span className="text-lg font-bold text-slate-900 mt-0.5 block">{stats.oldOver30d}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                <span className="text-[11px] font-sans text-slate-500 block">Locked Accounts</span>
                <span className="text-lg font-bold text-rose-700 mt-0.5 block">{stats.lockedStores}</span>
              </div>
            </div>

            {/* 4-Color Usage Power Distribution */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  <span>24h Usage Power Distribution</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('quota')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  Open Quota →
                </button>
              </div>

              {[
                {
                  label: 'Heavy Max Usage',
                  count: stats.powerHeavy,
                  bar: 'bg-red-600',
                  text: 'text-red-700'
                },
                {
                  label: 'High Power Usage',
                  count: stats.powerHigh,
                  bar: 'bg-orange-500',
                  text: 'text-orange-700'
                },
                {
                  label: 'Normal Using',
                  count: stats.powerNormal,
                  bar: 'bg-emerald-500',
                  text: 'text-emerald-700'
                },
                {
                  label: 'Not Use (Idle 24h)',
                  count: stats.powerNotUse,
                  bar: 'bg-slate-400',
                  text: 'text-slate-600'
                }
              ].map(tier => {
                const pct = Math.round((tier.count / totalCountSafe) * 100);
                return (
                  <div key={tier.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 font-medium">{tier.label}</span>
                      <span className={`font-mono font-bold tabular-nums ${tier.text}`}>
                        {tier.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${tier.bar}`}
                        style={{ width: `${tier.count > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Combined Today Live Traffic Summary */}
          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
              <span className="block text-[10px] font-sans text-slate-500">Netlify 24h</span>
              <span className="text-xs font-bold text-slate-900">
                {combinedUsage.last24h.netlifyTotalRequests.toLocaleString()}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
              <span className="block text-[10px] font-sans text-slate-500">FB Reads 24h</span>
              <span className="text-xs font-bold text-emerald-700">
                {combinedUsage.daily.firebaseReads.toLocaleString()}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
              <span className="block text-[10px] font-sans text-slate-500">FB Writes 24h</span>
              <span className="text-xs font-bold text-amber-700">
                {(combinedUsage.daily.firebaseWrites + combinedUsage.daily.firebaseDeletes).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Actionable Watchlists (Newest Stores + Renewals / Attention Needed) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Newest Signups */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Latest New Users</h3>
              <p className="text-xs text-slate-500">Sab se naye registered stores aur unke packages</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenStoreWithFilter('all')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer whitespace-nowrap"
            >
              View All ({stats.totalShops}) →
            </button>
          </div>

          {stats.newestShops.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {stats.newestShops.map(shop => {
                const sub = superAdminService.getShopPackageSubscriptionStatus(shop.id);
                const pkg = (sub.effectivePackageType || shop.package_type || 'free').toUpperCase();
                const createdMs = parseShopCreatedMs(shop);
                const dateText = createdMs
                  ? new Date(createdMs).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })
                  : '—';

                return (
                  <div key={shop.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{shop.shop_name}</div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {shop.owner_name} · {pkg} · {dateText} ·{' '}
                        <span className={shop.is_active ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                          {shop.is_active ? 'Active' : 'Locked'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {shop.phone && (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsAppForShop(shop)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Send Welcome / WhatsApp Template"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onInspectShop(shop)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">
              Abhi koi registered store maujood nahi hai.
            </div>
          )}
        </div>

        {/* Renewals & Attention Needed */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Renewals &amp; Attention Needed</h3>
              <p className="text-xs text-slate-500">
                Expiring subscriptions, expired plans aur locked accounts
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
              {stats.priorityAttention.length} items
            </span>
          </div>

          {stats.priorityAttention.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {stats.priorityAttention.map(entry => (
                <div key={entry.shop.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                      {entry.urgency === 'critical' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : entry.urgency === 'warning' ? (
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      )}
                      <span className="truncate">{entry.shop.shop_name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {entry.shop.owner_name} · {entry.packageType.toUpperCase()} ·{' '}
                      <span
                        className={
                          entry.urgency === 'critical'
                            ? 'text-rose-700 font-semibold'
                            : entry.urgency === 'warning'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-600 font-semibold'
                        }
                      >
                        {entry.reason}
                      </span>
                      {entry.formattedExpiry ? ` (${entry.formattedExpiry})` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {entry.shop.phone && (
                      <button
                        type="button"
                        onClick={() => onOpenWhatsAppForShop(entry.shop)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Send Subscription Reminder via WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Remind</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspectShop(entry.shop)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>Sab paid accounts aur stores bilkul healthy hain — koi pending renewal alert nahi!</span>
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Super Admin Modules Directory */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Super Admin Modules</h3>
            <p className="text-xs text-slate-500">
              Tamam Super Admin settings, reports aur master controls yahan se ya sidebar se directly open karein.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {quickModules.map(mod => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.tab}
                type="button"
                onClick={() => onNavigateTab(mod.tab)}
                className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-slate-50/80 transition-colors flex flex-col justify-between gap-2.5 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-indigo-50 text-slate-700 group-hover:text-indigo-700 flex items-center justify-center shrink-0 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
                    {mod.metric}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                    {mod.title}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {mod.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
