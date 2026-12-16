/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  RefreshCw,
  Edit2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Store,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Search,
  X,
  Share2,
  Globe,
  Plus,
  Trash2,
  Download,
  Copy,
  Check,
  ExternalLink
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from './superAdminService';
import { SimPackageEditorPanel } from '../components/SimPackageEditorPanel';
import {
  CustomSimNetwork,
  CustomSimOption,
  SIM_PACKAGES_UPDATED_EVENT,
  SimNetworkMeta,
  SimPackageRecord,
  fetchSimPackagesFromCloud,
  getAllSimCategories,
  getAllSimNetworks,
  getCachedSimPackages,
  getLocalCustomSimNetworks,
  getSimCategoryLabel,
  getSimNetworkMeta,
  getSimPackageAllowanceSpecs,
  matchesSimPackageSearch,
  resolvePackageContributorInfo,
  sanitizeCustomSimCategories,
  sanitizeCustomSimNetworks,
  sanitizeSimPackageShareLinks,
  saveSimPackage
} from '../services/simPackagesService';
import {
  SimPackageSharePreviewPayload,
  generateSimPackageShareCardPreview,
  shareSimPackageOnWhatsApp
} from '../utils/simPackageShareCard';

interface SuperAdminPackagesInfoViewProps {
  isFirebaseMasterVerified?: boolean;
  isVerifyingCloudAuth?: boolean;
  onVerifyMasterGoogleCloudAuth?: () => void;
}

export const SuperAdminPackagesInfoView: React.FC<SuperAdminPackagesInfoViewProps> = ({
  isFirebaseMasterVerified = true,
  isVerifyingCloudAuth = false,
  onVerifyMasterGoogleCloudAuth
}) => {
  const { currentUser, currentShop } = usePOS();

  const contributor = useMemo(() => {
    const base = resolvePackageContributorInfo(currentUser, currentShop);
    // Inside Super Admin portal, always treat verified session as Super Admin official author
    return {
      ...base,
      role: 'super_admin' as const,
      shopName: 'NH POS Official',
      shopId: 'super_admin_official',
      isSuperAdmin: true,
      isShopAdmin: false
    };
  }, [currentUser, currentShop]);

  const [allowShopAdmins, setAllowShopAdmins] = useState<boolean>(() =>
    Boolean(superAdminService.getModuleControlConfig().allowShopAdminsAddSimPackages)
  );
  const [cloudCustomNetworks, setCloudCustomNetworks] = useState<CustomSimNetwork[]>(() =>
    sanitizeCustomSimNetworks(superAdminService.getModuleControlConfig().customSimNetworks)
  );
  const [localCustomNetworks, setLocalCustomNetworks] = useState<CustomSimNetwork[]>(() =>
    getLocalCustomSimNetworks()
  );
  const [cloudCustomCategories, setCloudCustomCategories] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimCategories(superAdminService.getModuleControlConfig().customSimCategories)
  );
  const [savedShareLinks, setSavedShareLinks] = useState<string[]>(() =>
    sanitizeSimPackageShareLinks(superAdminService.getModuleControlConfig().simPackageShareLinks)
  );
  const [shareLinkInputs, setShareLinkInputs] = useState<string[]>(() => {
    const initial = sanitizeSimPackageShareLinks(
      superAdminService.getModuleControlConfig().simPackageShareLinks
    );
    return initial.length > 0 ? initial : [''];
  });
  const [isSavingShareLinks, setIsSavingShareLinks] = useState(false);
  const [isTogglingPermission, setIsTogglingPermission] = useState(false);
  const [shareCardPreview, setShareCardPreview] = useState<SimPackageSharePreviewPayload | null>(null);
  const [copiedShareText, setCopiedShareText] = useState(false);

  const [packages, setPackages] = useState<SimPackageRecord[]>(() => getCachedSimPackages());
  const [editingRecord, setEditingRecord] = useState<SimPackageRecord | null>(null);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [togglingVisibilityId, setTogglingVisibilityId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Saved ledger filters
  const [listNetworkFilter, setListNetworkFilter] = useState<string>('all');
  const [listStatusFilter, setListStatusFilter] = useState<'all' | 'active' | 'hidden' | 'shop_admins'>('all');
  const [listSearch, setListSearch] = useState('');

  useEffect(() => {
    let active = true;
    const syncModuleCfg = () => {
      if (!active) return;
      const cfg = superAdminService.getModuleControlConfig();
      setAllowShopAdmins(Boolean(cfg.allowShopAdminsAddSimPackages));
      setCloudCustomNetworks(sanitizeCustomSimNetworks(cfg.customSimNetworks));
      setCloudCustomCategories(sanitizeCustomSimCategories(cfg.customSimCategories));
      const nextLinks = sanitizeSimPackageShareLinks(cfg.simPackageShareLinks);
      setSavedShareLinks(nextLinks);
      setShareLinkInputs(nextLinks.length > 0 ? nextLinks : ['']);
    };
    const syncLocalPkgs = () => {
      if (!active) return;
      setPackages(getCachedSimPackages());
    };

    window.addEventListener('taj_module_control_updated', syncModuleCfg);
    window.addEventListener(SIM_PACKAGES_UPDATED_EVENT, syncLocalPkgs);

    void superAdminService
      .syncModuleControlFromCloud(false)
      .then(cfg => {
        if (active && cfg) {
          setAllowShopAdmins(Boolean(cfg.allowShopAdminsAddSimPackages));
          setCloudCustomNetworks(sanitizeCustomSimNetworks(cfg.customSimNetworks));
          setCloudCustomCategories(sanitizeCustomSimCategories(cfg.customSimCategories));
          const nextLinks = sanitizeSimPackageShareLinks(cfg.simPackageShareLinks);
          setSavedShareLinks(nextLinks);
          setShareLinkInputs(nextLinks.length > 0 ? nextLinks : ['']);
        }
      })
      .catch(() => {});

    setIsLoadingCloud(true);
    void fetchSimPackagesFromCloud(true)
      .then(list => {
        if (active) setPackages(list);
      })
      .finally(() => {
        if (active) setIsLoadingCloud(false);
      });

    return () => {
      active = false;
      window.removeEventListener('taj_module_control_updated', syncModuleCfg);
      window.removeEventListener(SIM_PACKAGES_UPDATED_EVENT, syncLocalPkgs);
    };
  }, []);

  const handleRefreshAll = async () => {
    if (isLoadingCloud) return;
    setIsLoadingCloud(true);
    try {
      const [cfg, list] = await Promise.all([
        superAdminService.syncModuleControlFromCloud(true),
        fetchSimPackagesFromCloud(true)
      ]);
      if (cfg) {
        setAllowShopAdmins(Boolean(cfg.allowShopAdminsAddSimPackages));
        setCloudCustomNetworks(sanitizeCustomSimNetworks(cfg.customSimNetworks));
        setCloudCustomCategories(sanitizeCustomSimCategories(cfg.customSimCategories));
        const nextLinks = sanitizeSimPackageShareLinks(cfg.simPackageShareLinks);
        setSavedShareLinks(nextLinks);
        setShareLinkInputs(nextLinks.length > 0 ? nextLinks : ['']);
      }
      setPackages(list);
    } finally {
      setIsLoadingCloud(false);
    }
  };

  const handleSaveShareLinks = async () => {
    if (isSavingShareLinks) return;
    setIsSavingShareLinks(true);
    setFeedback(null);
    try {
      const sanitized = sanitizeSimPackageShareLinks(shareLinkInputs);
      const synced = await superAdminService.saveSimPackageShareLinks(sanitized);
      setSavedShareLinks(sanitized);
      setShareLinkInputs(sanitized.length > 0 ? sanitized : ['']);
      setFeedback({
        ok: synced,
        text: synced
          ? sanitized.length > 0
            ? `Share Card Website Links (${sanitized.length}) update aur Cloud par sync ho gaye hain — ab har user ke share card par "NH POS Shop" ke sath show honge!`
            : 'Website links clear aur sync kar diye gaye hain (Share Card par "NH POS Shop" branding show rahegi).'
          : 'Website links locally save hue — Cloud sync ke liye Super Admin Google Auth verify karein.'
      });
    } finally {
      setIsSavingShareLinks(false);
    }
  };

  const handleSharePackage = async (item: SimPackageRecord, netMeta: SimNetworkMeta) => {
    const catLabel = getSimCategoryLabel(item.category, allCategories, item.category_label);
    const preview = generateSimPackageShareCardPreview(
      item,
      netMeta,
      catLabel,
      savedShareLinks,
      'NH POS Shop'
    );
    const outcome = await shareSimPackageOnWhatsApp(preview);
    if (outcome === 'opened_whatsapp') {
      setShareCardPreview(preview);
    }
  };

  const handleToggleShopAdminPermission = async (nextAllowed: boolean) => {
    if (isTogglingPermission) return;
    setAllowShopAdmins(nextAllowed);
    setIsTogglingPermission(true);
    setFeedback(null);
    try {
      const synced = await superAdminService.saveAllowShopAdminsAddSimPackages(nextAllowed);
      setFeedback({
        ok: synced,
        text: synced
          ? nextAllowed
            ? 'Allowed: Ab tamam Store Admins apne Shop Name aur Admin Name ke sath naye packages add kar sakte hain.'
            : 'Restricted: Ab sirf Super Admin hi packages add kar sakta hai (Store Admins ke liye add band kar diya gaya hai).'
          : 'Setting locally save hui — Cloud sync ke liye Super Admin Google Auth verify karein.'
      });
    } finally {
      setIsTogglingPermission(false);
    }
  };

  const handleTogglePackageVisibility = async (item: SimPackageRecord) => {
    if (togglingVisibilityId) return;
    const nextActive = !item.is_active;
    setTogglingVisibilityId(item.id);
    setFeedback(null);
    try {
      const res = await saveSimPackage({
        ...item,
        is_active: nextActive,
        updated_at: new Date().toISOString()
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error || 'Package status update nahi ho saka.' });
        return;
      }
      setPackages(getCachedSimPackages());
      setFeedback({
        ok: res.syncedCloud,
        text: nextActive
          ? `Package "${item.package_name}" dobara Show (Active) kar diya gaya hai!`
          : `Package "${item.package_name}" hide kar diya gaya hai — delete nahi hua, aap kabhi bhi Show kar sakte hain.`
      });
    } finally {
      setTogglingVisibilityId(null);
    }
  };

  const allNetworks = useMemo(
    () => getAllSimNetworks(cloudCustomNetworks, localCustomNetworks, packages),
    [cloudCustomNetworks, localCustomNetworks, packages]
  );

  const allCategories = useMemo(
    () => getAllSimCategories(cloudCustomCategories, packages),
    [cloudCustomCategories, packages]
  );

  const summaryCounts = useMemo(() => {
    let activeCount = 0;
    let hiddenCount = 0;
    let shopSubmittedCount = 0;
    for (const p of packages) {
      if (p.is_active) activeCount += 1;
      else hiddenCount += 1;
      if (p.added_by_role === 'shop_admin') shopSubmittedCount += 1;
    }
    return { activeCount, hiddenCount, shopSubmittedCount };
  }, [packages]);

  const filteredPackages = useMemo(() => {
    return packages.filter(item => {
      if (listNetworkFilter !== 'all' && item.network !== listNetworkFilter) return false;
      if (listStatusFilter === 'active' && !item.is_active) return false;
      if (listStatusFilter === 'hidden' && item.is_active) return false;
      if (listStatusFilter === 'shop_admins' && item.added_by_role !== 'shop_admin') return false;
      return matchesSimPackageSearch(item, listSearch, allNetworks, allCategories);
    });
  }, [packages, allNetworks, allCategories, listNetworkFilter, listStatusFilter, listSearch]);

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header Summary Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
              <span>Super Admin · Packages Information</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {summaryCounts.activeCount} Active
              </span>
              {summaryCounts.hiddenCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-amber-700">
                    {summaryCounts.hiddenCount} Hidden
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {summaryCounts.shopSubmittedCount} by Shops
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              SIM Packages Master Manager
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRefreshAll()}
          disabled={isLoadingCloud}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCloud ? 'animate-spin' : ''}`} />
          <span>{isLoadingCloud ? 'Syncing...' : 'Refresh Cloud'}</span>
        </button>
      </div>

      {/* Optional Master Google Auth Prompt if Cloud Auth not yet verified */}
      {!isFirebaseMasterVerified && onVerifyMasterGoogleCloudAuth && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Cloud Sync Verification Required</p>
              <p className="text-amber-800 mt-0.5">
                Naye packages ya Shop Admin permission ko Cloud par save karne ke liye Master Google Auth verify karein.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isVerifyingCloudAuth}
            onClick={onVerifyMasterGoogleCloudAuth}
            className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            {isVerifyingCloudAuth ? 'Verifying...' : 'Verify Master Google Auth'}
          </button>
        </div>
      )}

      {/* Super Admin Permission Control (Lives strictly inside Super Admin Portal) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              allowShopAdmins
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-slate-100 border-slate-200 text-slate-600'
            }`}
          >
            {allowShopAdmins ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
              <span className="font-semibold text-slate-700">Super Admin Permission Control</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  allowShopAdmins
                    ? 'text-emerald-700 font-semibold'
                    : 'text-amber-700 font-semibold'
                }
              >
                {allowShopAdmins ? 'All Store Admins Allowed' : 'Super Admin Only'}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
              Allow All Store Admins to Add Packages
            </p>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Agar ye option ON hoga toh tamam verified Store Admins apne Shop Name aur Admin Name ke sath naye packages add kar sakein ge. OFF rakhne par sirf Super Admin add kar sakega (Store Admins sirf templates mein packages dekh sakein ge).
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer shrink-0 select-none self-start sm:self-center">
          <input
            type="checkbox"
            checked={allowShopAdmins}
            disabled={isTogglingPermission}
            onChange={e => void handleToggleShopAdminPermission(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
            {isTogglingPermission
              ? 'Updating...'
              : allowShopAdmins
              ? 'Store Admins Allowed'
              : 'Allow Store Admins'}
          </span>
        </label>
      </div>

      {/* Share Card Branding & Website Links Control (Super Admin Only) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                <span className="font-semibold text-indigo-700">Share Card Publicity Branding</span>
                <span aria-hidden="true">·</span>
                <span>Watermark: NH POS Shop</span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
                WhatsApp Share Card Website Links
              </p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Koi bhi user jab package Share karega toh card ke background mein halka dim &quot;NH POS Shop&quot; watermark aur neeche yahan diye gaye tamam website links ek sath show honge (aap kabhi bhi change ya naya link add kar sakte hain).
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSavingShareLinks}
            onClick={() => void handleSaveShareLinks()}
            className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            {isSavingShareLinks ? 'Saving...' : 'Save Website Links'}
          </button>
        </div>

        <div className="space-y-2">
          {shareLinkInputs.map((linkVal, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 w-16 shrink-0">
                Link {idx + 1}
              </span>
              <input
                type="url"
                value={linkVal}
                onChange={e => {
                  const val = e.target.value;
                  setShareLinkInputs(prev => prev.map((item, i) => (i === idx ? val : item)));
                }}
                placeholder="e.g. https://nhposshop.com"
                maxLength={180}
                className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 focus:bg-white text-slate-900"
              />
              {shareLinkInputs.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setShareLinkInputs(prev => prev.filter((_, i) => i !== idx))
                  }
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer shrink-0"
                  title="Remove Link"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}

          {shareLinkInputs.length < 5 && (
            <button
              type="button"
              onClick={() => setShareLinkInputs(prev => [...prev, ''])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Another Website Link (Show Together)</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-start justify-between gap-3 border ${
            feedback.ok
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
            aria-label="Close message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Package Fill & Entry Form + Live Preview */}
      <SimPackageEditorPanel
        contributor={contributor}
        packages={packages}
        editingRecord={editingRecord}
        cloudCustomNetworks={cloudCustomNetworks}
        localCustomNetworks={localCustomNetworks}
        onCloudNetworksChange={setCloudCustomNetworks}
        onLocalNetworksChange={setLocalCustomNetworks}
        onCancelEdit={() => setEditingRecord(null)}
        onSaved={(record, nextList, syncedCloud, isEdit) => {
          setPackages(nextList);
          setEditingRecord(null);
          setFeedback({
            ok: syncedCloud,
            text: syncedCloud
              ? isEdit
                ? `Package "${record.package_name}" update aur Cloud par sync ho gaya hai!`
                : `Package "${record.package_name}" publish ho gaya hai — ab tamam Store Admins ko nazar aayega!`
              : `Package "${record.package_name}" locally save ho gaya hai.`
          });
        }}
      />

      {/* All Saved Packages Master Ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              All Saved Packages ({filteredPackages.length})
            </h3>
            <p className="text-xs text-slate-500">
              Koi package delete nahi hota — aap kabhi bhi Edit/Rename ya Show/Hide kar sakte hain.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={listSearch}
                onChange={e => setListSearch(e.target.value)}
                placeholder="Name, code, minutes, GB, weekly, price..."
                className="w-full sm:w-60 pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
              />
              {listSearch && (
                <button
                  type="button"
                  onClick={() => setListSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={listStatusFilter}
              onChange={e =>
                setListStatusFilter(e.target.value as 'all' | 'active' | 'hidden' | 'shop_admins')
              }
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800 font-semibold"
            >
              <option value="all">All Status ({packages.length})</option>
              <option value="active">Active Only ({summaryCounts.activeCount})</option>
              <option value="hidden">Hidden Only ({summaryCounts.hiddenCount})</option>
              <option value="shop_admins">Added by Shops ({summaryCounts.shopSubmittedCount})</option>
            </select>

            <select
              value={listNetworkFilter}
              onChange={e => setListNetworkFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800 font-semibold"
            >
              <option value="all">All Networks</option>
              {allNetworks.map(net => (
                <option key={net.id} value={net.id}>
                  {net.label}
                  {net.isHidden ? ' (Hidden)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredPackages.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-700">
              {packages.length === 0
                ? 'Abhi koi SIM package add nahi kiya gaya.'
                : 'Search ya filter ke mutabiq koi package nahi mila.'}
            </p>
            <p>Upar diye gaye form se naya package fill kar ke publish karein.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPackages.map(item => {
              const netMeta = getSimNetworkMeta(item.network, allNetworks, item.network_label);
              const isHiddenPkg = !item.is_active;
              const isTogglingThis = togglingVisibilityId === item.id;
              const allowanceSpecs = getSimPackageAllowanceSpecs(item);

              return (
                <div
                  key={item.id}
                  className={`px-4 py-3.5 sm:px-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isHiddenPkg
                      ? 'bg-slate-50/80 opacity-80 hover:bg-slate-100/70'
                      : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
                      <span className="font-bold" style={{ color: netMeta.accentHex }}>
                        {netMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {getSimCategoryLabel(item.category, allCategories, item.category_label)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.validity_label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {item.activation_code}
                      </span>
                      {isHiddenPkg && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-amber-700">Hidden</span>
                        </>
                      )}
                    </div>

                    <h4
                      className={`text-sm font-bold break-words ${
                        isHiddenPkg ? 'text-slate-500' : 'text-slate-900'
                      }`}
                    >
                      {item.package_name}
                    </h4>

                    {allowanceSpecs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {allowanceSpecs.map(spec => (
                          <span
                            key={spec.key}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px]"
                          >
                            <span className="text-slate-500 font-semibold">{spec.shortLabel}:</span>
                            <span className="font-bold">{spec.value}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap text-xs pt-0.5 text-slate-600">
                      {item.added_by_role === 'super_admin' ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      ) : (
                        <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span className="text-slate-500">Added by</span>
                      <span className="font-bold text-slate-900">{item.added_by_shop_name}</span>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-medium text-slate-700">{item.added_by_name}</span>
                      {item.added_by_city && (
                        <>
                          <span aria-hidden="true" className="text-slate-400">
                            ·
                          </span>
                          <span className="text-slate-500">{item.added_by_city}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="sm:text-right">
                      <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900">
                        Rs. {item.price_rs.toLocaleString()}
                      </p>
                      {item.load_required_rs !== undefined && (
                        <p className="text-[11px] font-mono tabular-nums text-slate-500">
                          Load Rs. {item.load_required_rs.toLocaleString()}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSharePackage(item, netMeta)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        title="Share Package Card on WhatsApp"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRecord(item);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        title="Edit / Rename Package"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePackageVisibility(item)}
                        disabled={isTogglingThis}
                        className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                          isHiddenPkg
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                        title={isHiddenPkg ? 'Show Package' : 'Hide Package'}
                      >
                        {isHiddenPkg ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isTogglingThis ? '...' : 'Show'}</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>{isTogglingThis ? '...' : 'Hide'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Branded Share Card Preview Modal */}
      {shareCardPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white text-slate-900 w-full max-w-lg rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  NH POS Shop · Share Card Ready
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {shareCardPreview.record.package_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareCardPreview(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 bg-slate-100">
              <img
                src={shareCardPreview.dataUrl}
                alt={`${shareCardPreview.record.package_name} Share Card`}
                className="w-full rounded-xl border border-slate-200 shadow-sm"
              />
            </div>

            <div className="p-4 border-t border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-3 gap-2">
              <a
                href={shareCardPreview.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Send WhatsApp</span>
              </a>
              <a
                href={shareCardPreview.dataUrl}
                download={shareCardPreview.fileName}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Card</span>
              </a>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard?.writeText(shareCardPreview.whatsappText);
                    setCopiedShareText(true);
                    setTimeout(() => setCopiedShareText(false), 1800);
                  } catch {}
                }}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedShareText ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
