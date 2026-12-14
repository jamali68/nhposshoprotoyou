/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Users,
  RefreshCw,
  Search,
  Download,
  Smartphone,
  Monitor,
  Eye,
  X,
  CheckCircle2,
  AlertCircle,
  Zap,
  Calendar,
  BarChart3,
  Layers,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Loader2
} from 'lucide-react';
import type { TenantShopInfo } from './types';
import {
  UserActivityProfile,
  fetchShopUserActivitiesOnDemand,
  formatDurationHuman,
  formatViewDisplayName,
  getLocalTodayDateKey,
  resolveBestStoreLastSeenMs
} from '../services/userActivityService';

interface SuperAdminUserActivityViewProps {
  shops: TenantShopInfo[];
  isRefreshing: boolean;
  onRefreshShops: () => Promise<void> | void;
  onInspectShop?: (shop: TenantShopInfo) => void;
}

type ActivityStatusFilter = 'all' | 'today' | 'week' | 'inactive' | 'high_usage';
type ActivitySortBy = 'recent' | 'duration' | 'sessions' | 'today_duration' | 'name';

function formatRelativeAgo(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function formatExactDateTime(msOrIso: number | string | undefined): string {
  if (!msOrIso) return 'Not recorded';
  const d = typeof msOrIso === 'number' ? new Date(msOrIso) : new Date(msOrIso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return d.toLocaleString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export const SuperAdminUserActivityView: React.FC<SuperAdminUserActivityViewProps> = ({
  shops,
  isRefreshing,
  onRefreshShops,
  onInspectShop
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ActivityStatusFilter>('all');
  const [packageFilter, setPackageFilter] = useState<'all' | 'free' | 'basic' | 'pro'>('all');
  const [sortBy, setSortBy] = useState<ActivitySortBy>('recent');
  const [lastFetchedAt, setLastFetchedAt] = useState<string>(() =>
    new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
  );

  // On-demand per-store deep-dive state (ZERO background reads — only fetched when Super Admin clicks Inspect!)
  const [selectedShop, setSelectedShop] = useState<TenantShopInfo | null>(null);
  const [shopUsersLoading, setShopUsersLoading] = useState(false);
  const [shopUserProfiles, setShopUserProfiles] = useState<UserActivityProfile[]>([]);
  const [selectedUserIdx, setSelectedUserIdx] = useState<number>(0);

  const todayKey = getLocalTodayDateKey();
  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const [inspectedByShop, setInspectedByShop] = useState<Record<string, UserActivityProfile[]>>({});

  const handleManualFetchLive = async () => {
    await Promise.resolve(onRefreshShops());
    setLastFetchedAt(
      new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
    );
  };

  const handleOpenStoreActivityInspector = async (shop: TenantShopInfo) => {
    setSelectedShop(shop);
    setSelectedUserIdx(0);
    setShopUserProfiles([]);
    setShopUsersLoading(true);
    try {
      const profiles = await fetchShopUserActivitiesOnDemand(shop);
      setShopUserProfiles(profiles);
      if (profiles.length > 0) {
        setInspectedByShop(prev => ({ ...prev, [shop.id]: profiles }));
      }
    } finally {
      setShopUsersLoading(false);
    }
  };

  const enrichedRows = useMemo(() => {
    return shops.map(shop => {
      const summary = shop.usage_activity_summary;
      const inspectedProfiles = inspectedByShop[shop.id];
      const baseLastSeenMs = resolveBestStoreLastSeenMs(shop);

      // Compute inspected aggregate if Super Admin already clicked Inspect Sessions for this store
      let inspectedLastSeenMs = 0;
      let inspectedTotalSessions = 0;
      let inspectedTotalSeconds = 0;
      let inspectedTodaySessions = 0;
      let inspectedTodaySeconds = 0;
      let inspectedLastBy = '';
      let inspectedLastRole = '';
      const inspectedModTotals: Record<string, number> = {};

      if (inspectedProfiles && inspectedProfiles.length > 0) {
        inspectedProfiles.forEach(p => {
          const ms = p.last_seen_at ? new Date(p.last_seen_at).getTime() : 0;
          if (ms > inspectedLastSeenMs) {
            inspectedLastSeenMs = ms;
            inspectedLastBy = p.user_name;
            inspectedLastRole = p.user_role;
          }
          inspectedTotalSessions += p.total_sessions || 0;
          inspectedTotalSeconds += p.total_active_seconds || 0;
          if (p.today_date === todayKey) {
            inspectedTodaySessions += p.today_sessions || 0;
            inspectedTodaySeconds += p.today_active_seconds || 0;
          }
          Object.entries(p.module_seconds || {}).forEach(([k, sec]) => {
            inspectedModTotals[k] = (inspectedModTotals[k] || 0) + (sec || 0);
          });
        });
      }

      const bestLastSeenMs = Math.max(baseLastSeenMs, inspectedLastSeenMs);

      // Count ONLY genuine non-seeded device write days (exclude synthetic dev_console_verified seed)
      const realWriteDates = new Set<string>();
      Object.entries(shop.usage_telemetry?.devices || {}).forEach(([devId, dateMap]) => {
        if (devId === 'dev_console_verified') return;
        Object.entries(dateMap || {}).forEach(([dKey, m]) => {
          if (m && (m.firebaseWrites || 0) > 0) {
            realWriteDates.add(dKey);
          }
        });
      });
      const activeTelemetryDays = realWriteDates.size;
      const todayTelemetryActivity = realWriteDates.has(todayKey);

      const isToday =
        Boolean(summary?.today_date === todayKey && (summary.today_active_seconds > 0 || summary.today_sessions > 0)) ||
        inspectedTodaySessions > 0 ||
        todayTelemetryActivity ||
        (bestLastSeenMs > 0 && getLocalTodayDateKey(new Date(bestLastSeenMs)) === todayKey);
      const isActiveWeek = bestLastSeenMs > 0 && nowMs - bestLastSeenMs <= sevenDaysMs;
      const isInactive = !isActiveWeek;

      const totalSessions = Math.max(
        summary?.total_sessions || 0,
        inspectedTotalSessions,
        activeTelemetryDays
      );
      const totalSeconds = Math.max(summary?.total_active_seconds || 0, inspectedTotalSeconds);
      const todaySessions = Math.max(
        summary?.today_date === todayKey ? summary.today_sessions || 0 : 0,
        inspectedTodaySessions,
        todayTelemetryActivity ? 1 : 0
      );
      const todaySeconds = Math.max(
        summary?.today_date === todayKey ? summary.today_active_seconds || 0 : 0,
        inspectedTodaySeconds
      );
      const avgSessionSec = totalSessions > 0 && totalSeconds > 0 ? Math.round(totalSeconds / totalSessions) : 0;

      const rawModMap =
        Object.keys(summary?.top_modules || {}).length > 0
          ? summary!.top_modules!
          : inspectedModTotals;
      const topModules = Object.entries(rawModMap)
        .filter(([, sec]) => sec > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);

      return {
        shop,
        summary,
        bestLastSeenMs,
        isToday,
        isActiveWeek,
        isInactive,
        totalSessions,
        totalSeconds,
        todaySessions,
        todaySeconds,
        avgSessionSec,
        topModules,
        activeTelemetryDays,
        lastActiveBy:
          inspectedLastBy ||
          summary?.last_active_user_name ||
          shop.last_data_sync_by ||
          shop.owner_name ||
          'Owner',
        lastActiveRole: inspectedLastRole || summary?.last_active_user_role || 'admin',
        deviceType: summary?.device_type || (inspectedProfiles?.[0]?.device_type ?? null),
        uniqueUsersCount: Math.max(
          summary?.unique_users_count || 0,
          inspectedProfiles?.length || 0,
          totalSessions > 0 ? 1 : 0
        )
      };
    });
  }, [shops, todayKey, nowMs, inspectedByShop]);

  const kpis = useMemo(() => {
    let activeTodayStores = 0;
    let activeWeekStores = 0;
    let inactiveStores = 0;
    let totalSessionsAll = 0;
    let totalSecondsAll = 0;
    let todaySessionsAll = 0;
    let todaySecondsAll = 0;
    let topStoreName = '—';
    let topStoreSeconds = 0;

    enrichedRows.forEach(r => {
      if (r.isToday) activeTodayStores += 1;
      if (r.isActiveWeek) activeWeekStores += 1;
      else inactiveStores += 1;
      totalSessionsAll += r.totalSessions;
      totalSecondsAll += r.totalSeconds;
      todaySessionsAll += r.todaySessions;
      todaySecondsAll += r.todaySeconds;
      if (r.totalSeconds > topStoreSeconds) {
        topStoreSeconds = r.totalSeconds;
        topStoreName = r.shop.shop_name;
      }
    });

    const avgSessionAll = totalSessionsAll > 0 ? Math.round(totalSecondsAll / totalSessionsAll) : 0;

    return {
      activeTodayStores,
      activeWeekStores,
      inactiveStores,
      totalSessionsAll,
      totalSecondsAll,
      todaySessionsAll,
      todaySecondsAll,
      avgSessionAll,
      topStoreName,
      topStoreSeconds
    };
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows
      .filter(r => {
        if (packageFilter !== 'all') {
          const pkg = (r.shop.package_type || 'free').toLowerCase();
          if (pkg !== packageFilter) return false;
        }
        if (statusFilter === 'today' && !r.isToday) return false;
        if (statusFilter === 'week' && !r.isActiveWeek) return false;
        if (statusFilter === 'inactive' && !r.isInactive) return false;
        if (statusFilter === 'high_usage' && r.totalSeconds < 1800) return false;

        if (!q) return true;
        return (
          (r.shop.shop_name || '').toLowerCase().includes(q) ||
          (r.shop.owner_name || '').toLowerCase().includes(q) ||
          (r.shop.owner_email || '').toLowerCase().includes(q) ||
          (r.shop.phone || '').toLowerCase().includes(q) ||
          (r.lastActiveBy || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'duration') return b.totalSeconds - a.totalSeconds;
        if (sortBy === 'sessions') return b.totalSessions - a.totalSessions;
        if (sortBy === 'today_duration') return b.todaySeconds - a.todaySeconds;
        if (sortBy === 'name') return (a.shop.shop_name || '').localeCompare(b.shop.shop_name || '');
        return b.bestLastSeenMs - a.bestLastSeenMs;
      });
  }, [enrichedRows, searchQuery, statusFilter, packageFilter, sortBy]);

  const handleExportCsv = () => {
    const headers = [
      'Store Name',
      'Owner Name',
      'Owner Email',
      'Package',
      'Status',
      'Last Active',
      'Last Active User',
      'Total Sessions',
      'Today Sessions',
      'Total Active Time',
      'Today Active Time',
      'Avg Session Time',
      'Device',
      'Top Modules'
    ];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCsv).join(','),
      ...filteredRows.map(r =>
        [
          r.shop.shop_name,
          r.shop.owner_name,
          r.shop.owner_email,
          (r.shop.package_type || 'free').toUpperCase(),
          r.shop.is_active ? 'Active' : 'Suspended',
          r.bestLastSeenMs ? formatExactDateTime(r.bestLastSeenMs) : 'Never',
          `${r.lastActiveBy} (${r.lastActiveRole})`,
          r.totalSessions,
          r.todaySessions,
          formatDurationHuman(r.totalSeconds),
          formatDurationHuman(r.todaySeconds),
          formatDurationHuman(r.avgSessionSec),
          r.deviceType || 'Unknown',
          r.topModules.map(([k, s]) => `${formatViewDisplayName(k)} (${formatDurationHuman(s)})`).join(' | ')
        ]
          .map(escapeCsv)
          .join(',')
      )
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NH_POS_User_Activity_Report_${todayKey}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
  };

  const activeInspectedUser: UserActivityProfile | null = shopUserProfiles[selectedUserIdx] || null;

  return (
    <div className="space-y-5">
      {/* On-Demand Cost-Shield & Action Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
                <Activity className="w-5 h-5" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                User Activity &amp; Session Intelligence
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Zap className="w-3 h-3" />
                <span>On-Demand Only • 0% Serverless Cost</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Track which store owners and staff used the system, when they visited, how many times, and exact active duration. Zero background polling and zero Netlify Function invocations — cloud data loads only when you click Fetch.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono">
              Checked: <span className="font-semibold text-slate-700">{lastFetchedAt}</span>
            </div>
            <button
              type="button"
              onClick={handleManualFetchLive}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Fetching...' : 'Fetch Live Activity'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6 Executive KPI Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Active Today</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1.5">
            {kpis.activeTodayStores}
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-0.5 truncate">
            {kpis.todaySessionsAll} visits • {formatDurationHuman(kpis.todaySecondsAll)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Active (7 Days)</span>
            <TrendingUp className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1.5">
            {kpis.activeWeekStores}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            of {shops.length} total stores
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Inactive (7d+)</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 font-mono tabular-nums mt-1.5">
            {kpis.inactiveStores}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Idle / need follow-up
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Sessions</span>
            <Layers className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1.5">
            {kpis.totalSessionsAll.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Tracked system visits
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Usage Time</span>
            <Clock className="w-4 h-4 text-cyan-600" />
          </div>
          <div className="text-2xl font-black text-cyan-700 font-mono tabular-nums mt-1.5">
            {formatDurationHuman(kpis.totalSecondsAll)}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Avg: {formatDurationHuman(kpis.avgSessionAll)} / visit
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Top Active Store</span>
            <ShieldCheck className="w-4 h-4 text-violet-500" />
          </div>
          <div className="text-sm font-black text-slate-900 truncate mt-2" title={kpis.topStoreName}>
            {kpis.topStoreName}
          </div>
          <p className="text-[11px] text-violet-600 font-mono font-semibold mt-1">
            {kpis.topStoreSeconds > 0 ? formatDurationHuman(kpis.topStoreSeconds) : 'Awaiting sessions'}
          </p>
        </div>
      </div>

      {/* Filter, Search & Sort Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search store, owner, email, phone, or last active user..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {/* Package & Sort Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={packageFilter}
              onChange={e => setPackageFilter(e.target.value as 'all' | 'free' | 'basic' | 'pro')}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden focus:border-indigo-500"
            >
              <option value="all">All Packages</option>
              <option value="pro">Pro Package</option>
              <option value="basic">Basic Package</option>
              <option value="free">Free Package</option>
            </select>

            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as ActivitySortBy)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden focus:border-indigo-500"
            >
              <option value="recent">Sort: Most Recently Active</option>
              <option value="duration">Sort: Longest Total Time</option>
              <option value="sessions">Sort: Most Visits / Sessions</option>
              <option value="today_duration">Sort: Highest Today Usage</option>
              <option value="name">Sort: Store Name (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All Stores (${enrichedRows.length})` },
              { id: 'today', label: `Active Today (${kpis.activeTodayStores})` },
              { id: 'week', label: `Active Last 7 Days (${kpis.activeWeekStores})` },
              { id: 'inactive', label: `Inactive 7d+ (${kpis.inactiveStores})` },
              { id: 'high_usage', label: 'Heavy Users (30m+)' }
            ] as Array<{ id: ActivityStatusFilter; label: string }>
          ).map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Store & User Activity Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Users className="w-4 h-4 text-indigo-600" />
            <span>Store &amp; User Usage Activity ({filteredRows.length})</span>
          </div>
          <span className="text-[11px] text-slate-500">
            Click &ldquo;Inspect Sessions&rdquo; to load Owner &amp; Staff timeline on-demand
          </span>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            No stores match your selected activity filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Store &amp; Owner</th>
                  <th className="py-3 px-3">Last Active (When)</th>
                  <th className="py-3 px-3 text-right">Sessions (Visits)</th>
                  <th className="py-3 px-3 text-right">Active Time (Duration)</th>
                  <th className="py-3 px-3">Top Modules &amp; Device</th>
                  <th className="py-3 px-4 text-right">Deep-Dive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map(row => {
                  const pkg = (row.shop.package_type || 'free').toUpperCase();
                  return (
                    <tr key={row.shop.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Store & Owner */}
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              row.isToday
                                ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]'
                                : row.isActiveWeek
                                ? 'bg-blue-500'
                                : 'bg-slate-300'
                            }`}
                            title={row.isToday ? 'Active Today' : row.isActiveWeek ? 'Active this week' : 'Inactive 7d+'}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 truncate max-w-[190px]">
                                {row.shop.shop_name}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                  pkg === 'PRO'
                                    ? 'bg-violet-50 text-violet-700 border-violet-200'
                                    : pkg === 'BASIC'
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {pkg}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                              {row.shop.owner_name} • {row.shop.owner_email}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Last Active */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-bold text-slate-800">
                          {row.bestLastSeenMs ? formatRelativeAgo(row.bestLastSeenMs) : 'No record'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.bestLastSeenMs ? formatExactDateTime(row.bestLastSeenMs) : '—'}
                        </div>
                        <div className="text-[10px] text-indigo-600 font-semibold mt-0.5">
                          By: {row.lastActiveBy} ({row.lastActiveRole})
                        </div>
                      </td>

                      {/* Sessions */}
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-sm font-black text-slate-900">
                          {row.totalSessions > 0 ? row.totalSessions.toLocaleString() : '—'}
                        </div>
                        <div className="text-[11px] text-emerald-600 font-semibold">
                          Today: {row.todaySessions}
                        </div>
                        {row.uniqueUsersCount > 0 && (
                          <div className="text-[10px] text-slate-400">
                            {row.uniqueUsersCount} tracked user{row.uniqueUsersCount > 1 ? 's' : ''}
                          </div>
                        )}
                      </td>

                      {/* Active Duration */}
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-sm font-black text-cyan-700">
                          {row.totalSeconds > 0 ? formatDurationHuman(row.totalSeconds) : '—'}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Today: <span className="font-semibold">{formatDurationHuman(row.todaySeconds)}</span>
                        </div>
                        {row.avgSessionSec > 0 && (
                          <div className="text-[10px] text-slate-400">
                            Avg: {formatDurationHuman(row.avgSessionSec)}/visit
                          </div>
                        )}
                      </td>

                      {/* Top Modules & Device */}
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1 max-w-[240px]">
                          {row.deviceType && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                              {row.deviceType === 'Mobile' ? (
                                <Smartphone className="w-3 h-3 text-indigo-500" />
                              ) : (
                                <Monitor className="w-3 h-3 text-slate-500" />
                              )}
                              <span>{row.deviceType}</span>
                            </span>
                          )}
                          {row.topModules.length > 0 ? (
                            row.topModules.slice(0, 2).map(([modKey, sec]) => (
                              <span
                                key={modKey}
                                className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200/80"
                              >
                                {formatViewDisplayName(modKey)} ({formatDurationHuman(sec)})
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {row.bestLastSeenMs ? 'Legacy sync only' : 'No activity yet'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenStoreActivityInspector(row.shop)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect Sessions</span>
                          </button>
                          {onInspectShop && (
                            <button
                              type="button"
                              onClick={() => onInspectShop(row.shop)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                              title="Open Store Details"
                            >
                              Store
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ON-DEMAND DEEP-DIVE INSPECTOR MODAL (Owner + Staff Breakdown & Session Timeline) */}
      {selectedShop && (
        <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-slate-900 text-white flex items-start sm:items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Activity className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400 shrink-0" />
                  <h3 className="text-sm sm:text-base font-bold truncate max-w-[200px] sm:max-w-md">
                    {selectedShop.shop_name}
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shrink-0">
                    On-Demand Read
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-400 truncate mt-0.5">
                  Owner: {selectedShop.owner_name} ({selectedShop.owner_email})
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenStoreActivityInspector(selectedShop)}
                  disabled={shopUsersLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${shopUsersLoading ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Reload</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedShop(null)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-slate-50/50">
              {shopUsersLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
                  <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
                  <p className="text-xs font-semibold">Loading owner &amp; staff activity timeline on-demand...</p>
                </div>
              ) : shopUserProfiles.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2">
                  <Clock className="w-8 h-8 text-slate-400 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-800">
                    No Activity or Entries Recorded Yet
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    This store has no recorded entries or tracked sessions in cloud storage yet.
                    {resolveBestStoreLastSeenMs(selectedShop) > 0 && (
                      <>
                        {' '}Last known login/sync was on{' '}
                        <strong className="text-slate-700">
                          {formatExactDateTime(resolveBestStoreLastSeenMs(selectedShop))}
                        </strong>
                        .
                      </>
                    )}
                  </p>
                </div>
              ) : (
                <>
                  {/* Per-User Selector Tabs (Owner + Every Tracked Staff Member) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-indigo-600" />
                        <span>Active Users in This Store ({shopUserProfiles.length})</span>
                      </div>
                      {activeInspectedUser?.data_source && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            activeInspectedUser.data_source === 'live_tracker' ||
                            activeInspectedUser.data_source === 'combined'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          }`}
                        >
                          {activeInspectedUser.data_source === 'combined'
                            ? 'Live Timer + Record History'
                            : activeInspectedUser.data_source === 'live_tracker'
                            ? 'Live Session Tracker'
                            : 'Reconstructed from Real Store Entries'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {shopUserProfiles.map((u, idx) => {
                        const isSelected = idx === selectedUserIdx;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setSelectedUserIdx(idx)}
                            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            <span>{u.user_name}</span>
                            <span
                              className={`text-[10px] uppercase px-1.5 py-0.5 rounded font-bold ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : u.user_role === 'admin'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {u.user_role === 'admin' ? 'Owner' : u.user_role}
                            </span>
                            <span className={`font-mono text-[10px] ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                              {formatDurationHuman(u.total_active_seconds)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activeInspectedUser && (
                    <div className="space-y-4">
                      {/* User Metric Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                          <span className="text-[11px] font-semibold text-slate-500">Total Visits (Sessions)</span>
                          <div className="text-xl font-black font-mono text-slate-900 mt-1">
                            {activeInspectedUser.total_sessions.toLocaleString()}
                          </div>
                          <span className="text-[11px] text-emerald-600 font-semibold">
                            Today: {activeInspectedUser.today_date === todayKey ? activeInspectedUser.today_sessions : 0}
                            {typeof activeInspectedUser.total_entries_recorded === 'number'
                              ? ` • ${activeInspectedUser.total_entries_recorded} entries`
                              : ''}
                          </span>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                          <span className="text-[11px] font-semibold text-slate-500">Total Active Duration</span>
                          <div className="text-xl font-black font-mono text-cyan-700 mt-1">
                            {formatDurationHuman(activeInspectedUser.total_active_seconds)}
                          </div>
                          <span className="text-[11px] text-slate-500">
                            Today: {formatDurationHuman(activeInspectedUser.today_date === todayKey ? activeInspectedUser.today_active_seconds : 0)}
                          </span>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                          <span className="text-[11px] font-semibold text-slate-500">Avg / Last Session</span>
                          <div className="text-xl font-black font-mono text-indigo-700 mt-1">
                            {formatDurationHuman(
                              activeInspectedUser.total_sessions > 0
                                ? Math.round(activeInspectedUser.total_active_seconds / activeInspectedUser.total_sessions)
                                : 0
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500">
                            Last: {formatDurationHuman(activeInspectedUser.last_session_seconds)}
                          </span>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                          <span className="text-[11px] font-semibold text-slate-500">Last Active</span>
                          <div className="text-sm font-bold text-slate-900 mt-1 truncate">
                            {formatRelativeAgo(new Date(activeInspectedUser.last_seen_at).getTime())}
                          </div>
                          <span className="text-[11px] text-slate-500 block truncate">
                            {formatExactDateTime(activeInspectedUser.last_seen_at)}
                          </span>
                        </div>
                      </div>

                      {/* Module Time Breakdown */}
                      {Object.keys(activeInspectedUser.module_seconds || {}).length > 0 && (() => {
                        const modEntries = Object.entries(activeInspectedUser.module_seconds)
                          .filter(([, sec]) => sec > 0)
                          .sort((a, b) => b[1] - a[1]);
                        const maxModSec = Math.max(1, modEntries[0]?.[1] || 1);
                        const sumModSec = Math.max(1, modEntries.reduce((acc, [, s]) => acc + s, 0));

                        return (
                          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                                <BarChart3 className="w-4 h-4 text-indigo-600" />
                                <span>Time Spent by Module / Screen</span>
                              </div>
                              <span className="text-[11px] text-slate-400">
                                First seen: {formatExactDateTime(activeInspectedUser.first_seen_at)}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {modEntries.slice(0, 8).map(([modKey, sec]) => {
                                const sharePct = Math.round((sec / sumModSec) * 100);
                                const barPct = Math.max(6, Math.round((sec / maxModSec) * 100));
                                return (
                                  <div key={modKey} className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="font-semibold text-slate-700">
                                        {formatViewDisplayName(modKey)}
                                      </span>
                                      <span className="font-mono text-slate-600 font-bold">
                                        {formatDurationHuman(sec)} ({sharePct}%)
                                      </span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                      <div
                                        className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full"
                                        style={{ width: `${barPct}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Recent Sessions Timeline (Last 10) */}
                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                            <Calendar className="w-4 h-4 text-cyan-600" />
                            <span>Recent Sessions Timeline (Last {activeInspectedUser.recent_sessions.length})</span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            Latest 10 sessions stored compactly
                          </span>
                        </div>
                        {activeInspectedUser.recent_sessions.length === 0 ? (
                          <div className="p-4 text-xs text-slate-500 text-center">No session logs recorded yet.</div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {activeInspectedUser.recent_sessions.map(sess => (
                              <div
                                key={sess.session_id}
                                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                              >
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-slate-800">
                                    {formatExactDateTime(sess.started_at)}
                                    <span className="text-slate-400 mx-1.5">→</span>
                                    <span className="text-slate-600">
                                      {new Date(sess.ended_at).toLocaleTimeString('en-US', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                        hour12: true
                                      })}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                    {(sess.views_visited || []).map(v => (
                                      <span
                                        key={v}
                                        className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium"
                                      >
                                        {formatViewDisplayName(v)}
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0">
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                    {sess.device_type}
                                  </span>
                                  <span className="font-mono text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                                    {formatDurationHuman(sess.duration_sec)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>Zero background polling • Queried on-demand only</span>
              <button
                type="button"
                onClick={() => setSelectedShop(null)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
