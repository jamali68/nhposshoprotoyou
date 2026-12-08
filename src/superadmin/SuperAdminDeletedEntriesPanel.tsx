/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Trash2,
  RefreshCw,
  Search,
  Download,
  Clock,
  Building2,
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Calendar,
  User as UserIcon,
  FileText
} from 'lucide-react';
import { TenantShopInfo } from './types';
import {
  PermanentDeleteArchiveEntry,
  PermanentDeleteSource,
  PERMANENT_DELETE_RETENTION_DAYS,
  computeArchiveSummary,
  exportArchiveEntriesToCsv,
  filterAndSortArchiveEntries,
  getRemainingRetentionDays
} from '../core/permanentDeleteArchiveCore';
import {
  SA_DELETED_ENTRIES_UPDATED_EVENT,
  fetchSuperAdminDeletedEntries,
  getCachedSuperAdminDeletedEntries,
  purgeSuperAdminDeletedEntry
} from './permanentDeleteArchiveService';
import { showAppConfirm } from '../components/AppDialogHost';

interface SuperAdminDeletedEntriesPanelProps {
  shops: TenantShopInfo[];
  isFirebaseMasterVerified: boolean;
  isVerifyingCloudAuth: boolean;
  onVerifyMasterGoogleCloudAuth: () => void;
  onCountChange?: (count: number) => void;
}

const SOURCE_META: Record<
  PermanentDeleteSource,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  shop_cash: {
    label: 'Shop Cash',
    shortLabel: 'SHOP CASH',
    badgeClass: 'bg-emerald-600 text-white'
  },
  back_cash: {
    label: 'Back Cash',
    shortLabel: 'BACK CASH',
    badgeClass: 'bg-blue-600 text-white'
  },
  wholesaler_khata: {
    label: 'Wholesaler',
    shortLabel: 'WHOLESALER',
    badgeClass: 'bg-orange-600 text-white'
  },
  customer_khata: {
    label: 'Customer',
    shortLabel: 'CUSTOMER',
    badgeClass: 'bg-purple-600 text-white'
  },
  bottle_item: {
    label: 'Items / Stock',
    shortLabel: 'ITEM',
    badgeClass: 'bg-cyan-600 text-white'
  },
  staff_account: {
    label: 'Staff Account',
    shortLabel: 'STAFF',
    badgeClass: 'bg-indigo-600 text-white'
  },
  reminder: {
    label: 'Reminders',
    shortLabel: 'REMINDER',
    badgeClass: 'bg-amber-600 text-white'
  },
  other: {
    label: 'Other',
    shortLabel: 'OTHER',
    badgeClass: 'bg-slate-600 text-white'
  }
};

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export const SuperAdminDeletedEntriesPanel: React.FC<SuperAdminDeletedEntriesPanelProps> = ({
  shops,
  isFirebaseMasterVerified,
  isVerifyingCloudAuth,
  onVerifyMasterGoogleCloudAuth,
  onCountChange
}) => {
  const [entries, setEntries] = useState<PermanentDeleteArchiveEntry[]>(() =>
    getCachedSuperAdminDeletedEntries()
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [dataSource, setDataSource] = useState<'cloud' | 'cache'>('cache');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState<boolean>(false);
  const [expiredCleaned, setExpiredCleaned] = useState<number>(0);

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedShopId, setSelectedShopId] = useState<string>('ALL');
  const [selectedSource, setSelectedSource] = useState<string>('ALL');
  const [windowDays, setWindowDays] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadArchive = useCallback(async () => {
    setIsLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetchSuperAdminDeletedEntries();
      setEntries(res.entries);
      setDataSource(res.source);
      setExpiredCleaned(res.expiredCleanedCount);
      setNeedsGoogleAuth(Boolean(res.needsMasterGoogleAuth));
      if (res.error) {
        setStatusMessage(res.error);
      }
      onCountChange?.(res.entries.length);
    } finally {
      setIsLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive, isFirebaseMasterVerified]);

  useEffect(() => {
    const handleLocalUpdate = () => {
      const fresh = getCachedSuperAdminDeletedEntries();
      setEntries(fresh);
      onCountChange?.(fresh.length);
    };
    window.addEventListener(SA_DELETED_ENTRIES_UPDATED_EVENT, handleLocalUpdate);
    return () => window.removeEventListener(SA_DELETED_ENTRIES_UPDATED_EVENT, handleLocalUpdate);
  }, [onCountChange]);

  // Unique shops list combining known shops + any shop_id present in archived entries
  const shopOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of shops) {
      map.set(s.id, s.shop_name || s.id);
    }
    for (const e of entries) {
      if (!map.has(e.shop_id)) {
        map.set(e.shop_id, e.shop_name || e.shop_id);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [shops, entries]);

  const filteredEntries = useMemo(
    () =>
      filterAndSortArchiveEntries(entries, {
        search: searchTerm,
        shopId: selectedShopId,
        source: selectedSource,
        windowDays
      }),
    [entries, searchTerm, selectedShopId, selectedSource, windowDays]
  );

  const summary = useMemo(() => computeArchiveSummary(entries), [entries]);
  const filteredSummary = useMemo(() => computeArchiveSummary(filteredEntries), [filteredEntries]);

  const handleExportCsv = () => {
    if (filteredEntries.length === 0) return;
    const csv = exportArchiveEntriesToCsv(filteredEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nh-pos-permanent-delete-archive-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleManualPurge = async (entry: PermanentDeleteArchiveEntry) => {
    const confirmed = await showAppConfirm({
      title: 'Remove from Super Admin Archive?',
      message: `Remove "${entry.note}" (${entry.shop_name}) from the 90-day Super Admin archive permanently? This cannot be undone.`,
      confirmText: 'Remove Now',
      variant: 'danger'
    });
    if (!confirmed) return;
    await purgeSuperAdminDeletedEntry(entry.id);
    setEntries(prev => {
      const next = prev.filter(item => item.id !== entry.id);
      onCountChange?.(next.length);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-rose-950 via-slate-900 to-slate-900 text-white rounded-2xl p-4 sm:p-5 border border-rose-500/30 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5 text-rose-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black tracking-tight">
                  Delete Entries — {PERMANENT_DELETE_RETENTION_DAYS}-Day Archive
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-mono font-black">
                  {summary.totalCount} Entries
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    dataSource === 'cloud'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                  }`}
                >
                  {dataSource === 'cloud' ? 'Cloud Live' : 'Local Cache'}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Kisi bhi shop/user ki taraf se <strong className="text-rose-200">Delete Permanently</strong> ki gayi har entry yahan <strong className="text-amber-300">{PERMANENT_DELETE_RETENTION_DAYS} din</strong> tak mehfooz rehti hai — taake customer ke poochne par Super Admin foran record check kar sake.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => void loadArchive()}
              disabled={isLoading}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? 'Loading...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredEntries.length === 0}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Master Google Auth Warning (if Cloud read denied) */}
      {(!isFirebaseMasterVerified || needsGoogleAuth) && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-black">Master Google Verification Required for Cloud Archive</div>
              <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                Tamam dukanon ki cloud permanently deleted entries dekhne ke liye 1 baar apna Master Super Admin Gmail verify karein.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isVerifyingCloudAuth}
            onClick={onVerifyMasterGoogleCloudAuth}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isVerifyingCloudAuth ? 'Verifying...' : 'Verify Master Google'}</span>
          </button>
        </div>
      )}

      {/* Status / Auto-Clean Info */}
      {(statusMessage || expiredCleaned > 0) && (
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center justify-between gap-2 flex-wrap">
          <span>
            {statusMessage || `✓ ${expiredCleaned} expired (>90 days) archive record(s) auto-cleaned.`}
          </span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
            Total Saved (90d)
          </div>
          <div className="text-2xl font-black text-rose-700 font-mono mt-1">
            {summary.totalCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Showing {filteredEntries.length} matching
          </div>
        </div>

        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
            Shops Recorded
          </div>
          <div className="text-2xl font-black text-indigo-700 font-mono mt-1">
            {summary.uniqueShopsCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Across registered stores
          </div>
        </div>

        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
            Filtered Amount
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono mt-1 truncate">
            Rs. {filteredSummary.totalAmount.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Total value of shown entries
          </div>
        </div>

        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
            Expiring ≤ 7 Days
          </div>
          <div className="text-2xl font-black text-amber-600 font-mono mt-1">
            {summary.expiringSoonCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Auto-cleans after 90 days
          </div>
        </div>
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search shop, owner, note, amount, user, date..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-rose-500 font-medium text-slate-800"
            />
          </div>

          {/* Shop Filter */}
          <select
            value={selectedShopId}
            onChange={e => setSelectedShopId(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-rose-500 font-bold text-slate-700"
          >
            <option value="ALL">All Shops ({summary.uniqueShopsCount})</option>
            {shopOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          {/* Time Window Filter */}
          <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'all', label: '90d' },
                { id: '30d', label: '30d' },
                { id: '7d', label: '7d' },
                { id: 'today', label: 'Today' }
              ] as const
            ).map(w => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWindowDays(w.id)}
                className={`py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  windowDays === w.id
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        {/* Source Category Filter Buttons */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setSelectedSource('ALL')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
              selectedSource === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All ({summary.totalCount})
          </button>
          {(Object.keys(SOURCE_META) as PermanentDeleteSource[]).map(src => {
            const count = summary.bySource[src] || 0;
            if (count === 0 && selectedSource !== src) return null;
            const meta = SOURCE_META[src];
            return (
              <button
                key={src}
                type="button"
                onClick={() => setSelectedSource(src)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  selectedSource === src
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {meta.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Entries List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-xs font-bold text-slate-600">
          <span>Permanently Deleted Entries (Latest First)</span>
          <span className="font-mono text-rose-700">
            {filteredEntries.length} / {summary.totalCount} records
          </span>
        </div>

        {isLoading && entries.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs space-y-2">
            <RefreshCw className="w-6 h-6 mx-auto animate-spin text-rose-500" />
            <p className="font-semibold">Loading 90-day permanent delete archive...</p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-14 text-center text-slate-400 text-xs space-y-1.5">
            <Trash2 className="w-8 h-8 mx-auto opacity-30" />
            <p className="font-bold text-slate-600">No permanently deleted entries found.</p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Jab bhi koi shop user ya admin kisi entry ko Delete Permanently karega, us ka record khud-ba-khud 90 din ke liye yahan show hoga.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredEntries.map(item => {
              const meta = SOURCE_META[item.source] || SOURCE_META.other;
              const daysLeft = getRemainingRetentionDays(item);
              const isExpanded = expandedId === item.id;
              const daysBadgeClass =
                daysLeft <= 7
                  ? 'bg-rose-100 text-rose-700 border-rose-200'
                  : daysLeft <= 20
                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200';

              return (
                <div key={item.id} className="p-4 hover:bg-slate-50/70 transition-colors space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {/* Shop & Badges Row */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">
                          <Building2 className="w-3 h-3 text-amber-300" />
                          <span>{item.shop_name}</span>
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${meta.badgeClass}`}>
                          {meta.shortLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[9px] font-extrabold uppercase">
                          {item.type}
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${daysBadgeClass}`}>
                          <Clock className="w-3 h-3" />
                          <span>{daysLeft}d left</span>
                        </span>
                      </div>

                      {/* Note / Description */}
                      <div className="text-sm font-bold text-slate-900 break-words">
                        {item.note || 'No Description'}
                      </div>

                      {/* Meta details row */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>Entry Date: <strong className="text-slate-700">{item.transaction_date || '—'}</strong></span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserIcon className="w-3 h-3 text-rose-500" />
                          <span>
                            Perm. Deleted by:{' '}
                            <strong className="text-rose-700">{item.permanently_deleted_by}</strong>
                            {item.permanently_deleted_by_role ? ` (${item.permanently_deleted_by_role})` : ''}
                          </span>
                        </span>
                        <span className="text-rose-600 font-semibold">
                          At: {formatDateTimeShort(item.permanently_deleted_at)}
                        </span>
                      </div>
                    </div>

                    {/* Right side Amount */}
                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-base font-black font-mono text-slate-900">
                        Rs. {Number(item.amount || 0).toLocaleString()}
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>{isExpanded ? 'Hide' : 'Details'}</span>
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Audit Details */}
                  {isExpanded && (
                    <div className="mt-2 p-3 rounded-xl bg-slate-900 text-slate-200 text-[11px] space-y-2 animate-in fade-in">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <div>
                          <span className="text-slate-400">Owner:</span>{' '}
                          <span className="font-semibold text-white">
                            {item.owner_name || '—'} {item.owner_email ? `(${item.owner_email})` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Shop ID:</span>{' '}
                          <span className="font-mono text-cyan-300">{item.shop_id}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Originally Deleted By:</span>{' '}
                          <span className="font-semibold text-amber-300">
                            {item.originally_deleted_by || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Originally Deleted At:</span>{' '}
                          <span className="text-slate-200">
                            {formatDateTimeShort(item.originally_deleted_at)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Original Entry ID:</span>{' '}
                          <span className="font-mono text-slate-300">{item.original_id}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Auto-Expires At:</span>{' '}
                          <span className="text-emerald-300">{formatDateTimeShort(item.expires_at)}</span>
                        </div>
                        {item.bill_id && (
                          <div>
                            <span className="text-slate-400">Linked Khata/Bill ID:</span>{' '}
                            <span className="font-mono text-purple-300">
                              {item.bill_id} ({item.party_type})
                            </span>
                          </div>
                        )}
                      </div>

                      {item.extra_summary && (
                        <div className="pt-1.5 border-t border-slate-700/80">
                          <div className="text-[10px] font-bold text-slate-400 uppercase mb-1">
                            Snapshot Metadata
                          </div>
                          <pre className="text-[10px] font-mono bg-slate-950/90 p-2 rounded-lg overflow-x-auto text-emerald-200 max-h-40">
                            {item.extra_summary}
                          </pre>
                        </div>
                      )}

                      <div className="pt-1.5 border-t border-slate-700/80 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleManualPurge(item)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 text-rose-200 border border-rose-500/40 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove from Archive</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
