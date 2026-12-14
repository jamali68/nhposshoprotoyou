/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Plus,
  Save,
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
  PhoneCall,
  Wifi,
  MessageSquare,
  Clock,
  Hash,
  MapPin
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import {
  CUSTOM_NETWORK_COLOR_PRESETS,
  CustomSimNetwork,
  SIM_PACKAGE_CATEGORIES,
  SIM_PACKAGES_UPDATED_EVENT,
  SIM_REGION_PRESETS,
  SIM_VALIDITY_PRESETS,
  SimNetworkId,
  SimNetworkMeta,
  SimPackageCategory,
  SimPackageRecord,
  buildCustomNetworkId,
  fetchSimPackagesFromCloud,
  getAllSimNetworks,
  getCachedSimPackages,
  getLocalCustomSimNetworks,
  getSimCategoryLabel,
  getSimNetworkMeta,
  resolvePackageContributorInfo,
  sanitizeCustomSimNetworks,
  saveLocalCustomSimNetworks,
  saveSimPackage
} from '../services/simPackagesService';

export const PackagesInfoView: React.FC = () => {
  const { currentUser, currentShop } = usePOS();

  const contributor = useMemo(
    () => resolvePackageContributorInfo(currentUser, currentShop),
    [currentUser, currentShop]
  );

  const [allowShopAdmins, setAllowShopAdmins] = useState<boolean>(() =>
    Boolean(superAdminService.getModuleControlConfig().allowShopAdminsAddSimPackages)
  );
  const [cloudCustomNetworks, setCloudCustomNetworks] = useState<CustomSimNetwork[]>(() =>
    sanitizeCustomSimNetworks(superAdminService.getModuleControlConfig().customSimNetworks)
  );
  const [localCustomNetworks, setLocalCustomNetworks] = useState<CustomSimNetwork[]>(() =>
    getLocalCustomSimNetworks()
  );
  const [isAddNetworkOpen, setIsAddNetworkOpen] = useState(false);
  const [isManageNetworksOpen, setIsManageNetworksOpen] = useState(false);
  const [newNetworkName, setNewNetworkName] = useState('');
  const [newNetworkColor, setNewNetworkColor] = useState<string>(CUSTOM_NETWORK_COLOR_PRESETS[0].hex);
  const [renamingNetId, setRenamingNetId] = useState<string | null>(null);
  const [renameNetLabel, setRenameNetLabel] = useState('');
  const [renameNetColor, setRenameNetColor] = useState<string>(CUSTOM_NETWORK_COLOR_PRESETS[0].hex);
  const [isSavingNetwork, setIsSavingNetwork] = useState(false);
  const [isTogglingPermission, setIsTogglingPermission] = useState(false);

  const [packages, setPackages] = useState<SimPackageRecord[]>(() => getCachedSimPackages());
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingVisibilityId, setTogglingVisibilityId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Form state (Phase 1: Package Entry / Fill Design)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [network, setNetwork] = useState<SimNetworkId>('jazz');
  const [category, setCategory] = useState<SimPackageCategory>('hybrid');
  const [packageName, setPackageName] = useState('');
  const [priceRs, setPriceRs] = useState('');
  const [loadRequiredRs, setLoadRequiredRs] = useState('');
  const [validityPreset, setValidityPreset] = useState<string>('30 Days (Monthly)');
  const [customValidity, setCustomValidity] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [statusCode, setStatusCode] = useState('');
  const [unsubscribeCode, setUnsubscribeCode] = useState('');
  const [dataAllowance, setDataAllowance] = useState('');
  const [onNetMins, setOnNetMins] = useState('');
  const [offNetMins, setOffNetMins] = useState('');
  const [smsAllowance, setSmsAllowance] = useState('');
  const [region, setRegion] = useState('All Pakistan');
  const [detailsNote, setDetailsNote] = useState('');

  // Quick filter for saved packages ledger below
  const [listNetworkFilter, setListNetworkFilter] = useState<string>('all');
  const [listSearch, setListSearch] = useState('');

  const canFillPackages =
    contributor.isSuperAdmin || (contributor.isShopAdmin && allowShopAdmins);

  // Sync permission flag & packages on mount
  useEffect(() => {
    let active = true;
    const syncModuleCfg = () => {
      if (!active) return;
      const cfg = superAdminService.getModuleControlConfig();
      setAllowShopAdmins(Boolean(cfg.allowShopAdminsAddSimPackages));
      setCloudCustomNetworks(sanitizeCustomSimNetworks(cfg.customSimNetworks));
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
        }
      })
      .catch(() => {});

    setIsLoadingCloud(true);
    void fetchSimPackagesFromCloud(contributor.isSuperAdmin)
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
  }, [contributor.isSuperAdmin]);

  const handleRefreshAll = async () => {
    if (isLoadingCloud) return;
    setIsLoadingCloud(true);
    try {
      const [cfg, list] = await Promise.all([
        superAdminService.syncModuleControlFromCloud(true),
        fetchSimPackagesFromCloud(contributor.isSuperAdmin)
      ]);
      if (cfg) {
        setAllowShopAdmins(Boolean(cfg.allowShopAdminsAddSimPackages));
        setCloudCustomNetworks(sanitizeCustomSimNetworks(cfg.customSimNetworks));
      }
      setPackages(list);
    } finally {
      setIsLoadingCloud(false);
    }
  };

  const handleToggleShopAdminPermission = async (nextAllowed: boolean) => {
    if (!contributor.isSuperAdmin || isTogglingPermission) return;
    setAllowShopAdmins(nextAllowed);
    setIsTogglingPermission(true);
    setFeedback(null);
    try {
      const synced = await superAdminService.saveAllowShopAdminsAddSimPackages(nextAllowed);
      setFeedback({
        ok: synced,
        text: synced
          ? nextAllowed
            ? 'Allowed: Ab tamam Shop Admins apne Shop Name aur Admin Name ke sath packages add kar sakte hain.'
            : 'Restricted: Ab sirf Super Admin hi packages add kar sakta hai (Shop Admins ke liye band kar diya gaya hai).'
          : 'Setting saved locally — Cloud sync ke liye Super Admin Google Auth verify karein.'
      });
    } finally {
      setIsTogglingPermission(false);
    }
  };

  const allNetworks = useMemo(
    () => getAllSimNetworks(cloudCustomNetworks, localCustomNetworks, packages),
    [cloudCustomNetworks, localCustomNetworks, packages]
  );

  // Networks visible in the main selection grid (hidden custom networks stay safely in Manage Networks)
  const visibleNetworks = useMemo(
    () => allNetworks.filter(net => !net.isHidden || net.id === network),
    [allNetworks, network]
  );

  // Custom networks the current admin can Rename or Show/Hide (never delete)
  const manageableCustomNetworks = useMemo(() => {
    if (contributor.isSuperAdmin) {
      return allNetworks.filter(net => net.isCustom);
    }
    const localIds = new Set(localCustomNetworks.map(n => n.id));
    return allNetworks.filter(net => net.isCustom && localIds.has(net.id));
  }, [allNetworks, contributor.isSuperAdmin, localCustomNetworks]);

  const persistCustomNetworkUpdate = async (
    updater: (list: CustomSimNetwork[]) => CustomSimNetwork[],
    targetNetMeta?: SimNetworkMeta
  ): Promise<boolean> => {
    if (contributor.isSuperAdmin) {
      const baseCloud = [...cloudCustomNetworks];
      if (targetNetMeta && !baseCloud.some(n => n.id === targetNetMeta.id)) {
        baseCloud.push({
          id: targetNetMeta.id,
          label: targetNetMeta.label,
          shortLabel: targetNetMeta.shortLabel,
          accentHex: targetNetMeta.accentHex,
          ...(targetNetMeta.isHidden ? { isHidden: true } : {})
        });
      }
      const nextCloud = sanitizeCustomSimNetworks(updater(baseCloud));
      setCloudCustomNetworks(nextCloud);
      if (localCustomNetworks.some(n => targetNetMeta && n.id === targetNetMeta.id)) {
        const nextLocal = sanitizeCustomSimNetworks(updater(localCustomNetworks));
        setLocalCustomNetworks(nextLocal);
        saveLocalCustomSimNetworks(nextLocal);
      }
      return superAdminService.saveCustomSimNetworks(nextCloud);
    }

    const nextLocal = sanitizeCustomSimNetworks(updater(localCustomNetworks));
    setLocalCustomNetworks(nextLocal);
    saveLocalCustomSimNetworks(nextLocal);
    return true;
  };

  const handleAddCustomNetwork = async () => {
    const cleanLabel = newNetworkName.trim().slice(0, 48);
    if (!cleanLabel) {
      setFeedback({ ok: false, text: 'Naye network ka naam likhein (maslan PTCL, NayaTel, SCO).' });
      return;
    }

    const newId = buildCustomNetworkId(cleanLabel);
    const existing = allNetworks.find(
      n => n.id === newId || n.label.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (existing) {
      if (existing.isHidden && existing.isCustom) {
        setIsSavingNetwork(true);
        try {
          await persistCustomNetworkUpdate(
            list => list.map(n => (n.id === existing.id ? { ...n, isHidden: false } : n)),
            existing
          );
        } finally {
          setIsSavingNetwork(false);
        }
        setNetwork(existing.id);
        setIsAddNetworkOpen(false);
        setNewNetworkName('');
        setFeedback({
          ok: true,
          text: `"${existing.label}" pehle hidden tha — ab dobara Show aur select kar diya gaya hai!`
        });
        return;
      }

      setNetwork(existing.id);
      setIsAddNetworkOpen(false);
      setNewNetworkName('');
      setFeedback({ ok: true, text: `"${existing.label}" pehle se maujood hai aur select kar diya gaya hai.` });
      return;
    }

    const created: CustomSimNetwork = {
      id: newId,
      label: cleanLabel,
      shortLabel: cleanLabel.slice(0, 20),
      accentHex: newNetworkColor
    };

    setIsSavingNetwork(true);
    setFeedback(null);
    try {
      if (contributor.isSuperAdmin) {
        const nextCloud = sanitizeCustomSimNetworks([...cloudCustomNetworks, created]);
        setCloudCustomNetworks(nextCloud);
        const synced = await superAdminService.saveCustomSimNetworks(nextCloud);
        setNetwork(created.id);
        setIsAddNetworkOpen(false);
        setNewNetworkName('');
        setFeedback({
          ok: synced,
          text: synced
            ? `Naya network "${created.label}" add aur sync ho gaya hai!`
            : `Network "${created.label}" locally add ho gaya hai.`
        });
      } else {
        const nextLocal = sanitizeCustomSimNetworks([...localCustomNetworks, created]);
        setLocalCustomNetworks(nextLocal);
        saveLocalCustomSimNetworks(nextLocal);
        setNetwork(created.id);
        setIsAddNetworkOpen(false);
        setNewNetworkName('');
        setFeedback({
          ok: true,
          text: `Naya network "${created.label}" add aur select ho gaya hai!`
        });
      }
    } finally {
      setIsSavingNetwork(false);
    }
  };

  const handleStartRenameNetwork = (net: SimNetworkMeta) => {
    setRenamingNetId(net.id);
    setRenameNetLabel(net.label);
    setRenameNetColor(net.accentHex);
    setFeedback(null);
  };

  const handleSaveRenameNetwork = async (net: SimNetworkMeta) => {
    if (isSavingNetwork) return;
    const cleanLabel = renameNetLabel.trim().slice(0, 48);
    if (!cleanLabel) {
      setFeedback({ ok: false, text: 'Network ka naya naam likhna zaroori hai.' });
      return;
    }

    const duplicate = allNetworks.find(
      n => n.id !== net.id && n.label.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (duplicate) {
      setFeedback({ ok: false, text: `"${duplicate.label}" naam ka network pehle se maujood hai.` });
      return;
    }

    setIsSavingNetwork(true);
    setFeedback(null);
    try {
      const synced = await persistCustomNetworkUpdate(
        list =>
          list.map(item =>
            item.id === net.id
              ? {
                  ...item,
                  label: cleanLabel,
                  shortLabel: cleanLabel.slice(0, 20),
                  accentHex: renameNetColor
                }
              : item
          ),
        net
      );
      setRenamingNetId(null);
      setRenameNetLabel('');
      setFeedback({
        ok: synced,
        text: synced
          ? `Network "${net.label}" ka naam badal kar "${cleanLabel}" kar diya gaya hai!`
          : `Network "${cleanLabel}" locally rename ho gaya hai.`
      });
    } finally {
      setIsSavingNetwork(false);
    }
  };

  const handleToggleHideCustomNetwork = async (net: SimNetworkMeta) => {
    if (isSavingNetwork) return;
    const nextHidden = !net.isHidden;
    setIsSavingNetwork(true);
    setFeedback(null);
    try {
      const synced = await persistCustomNetworkUpdate(
        list =>
          list.map(item =>
            item.id === net.id ? { ...item, isHidden: nextHidden } : item
          ),
        net
      );
      if (nextHidden && network === net.id) {
        setNetwork('jazz');
      }
      setFeedback({
        ok: synced,
        text: nextHidden
          ? `Network "${net.label}" hide kar diya gaya hai (delete nahi hua — aap kabhi bhi Show kar sakte hain).`
          : `Network "${net.label}" dobara Show kar diya gaya hai!`
      });
    } finally {
      setIsSavingNetwork(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setNetwork('jazz');
    setCategory('hybrid');
    setPackageName('');
    setPriceRs('');
    setLoadRequiredRs('');
    setValidityPreset('30 Days (Monthly)');
    setCustomValidity('');
    setActivationCode('');
    setStatusCode('');
    setUnsubscribeCode('');
    setDataAllowance('');
    setOnNetMins('');
    setOffNetMins('');
    setSmsAllowance('');
    setRegion('All Pakistan');
    setDetailsNote('');
  };

  const resolvedValidityLabel =
    validityPreset === 'custom' ? customValidity.trim() : validityPreset;

  const canModifyRecord = (item: SimPackageRecord): boolean => {
    if (contributor.isSuperAdmin) return true;
    if (
      contributor.isShopAdmin &&
      allowShopAdmins &&
      item.added_by_role === 'shop_admin' &&
      contributor.shopId &&
      item.added_by_shop_id === contributor.shopId
    ) {
      return true;
    }
    return false;
  };

  const handleStartEdit = (item: SimPackageRecord) => {
    if (!canModifyRecord(item)) return;
    setEditingId(item.id);
    setNetwork(item.network);
    setCategory(item.category);
    setPackageName(item.package_name);
    setPriceRs(String(item.price_rs));
    setLoadRequiredRs(
      item.load_required_rs !== undefined ? String(item.load_required_rs) : ''
    );
    if (SIM_VALIDITY_PRESETS.includes(item.validity_label)) {
      setValidityPreset(item.validity_label);
      setCustomValidity('');
    } else {
      setValidityPreset('custom');
      setCustomValidity(item.validity_label);
    }
    setActivationCode(item.activation_code);
    setStatusCode(item.status_code || '');
    setUnsubscribeCode(item.unsubscribe_code || '');
    setDataAllowance(item.data_allowance || '');
    setOnNetMins(item.on_net_mins || '');
    setOffNetMins(item.off_net_mins || '');
    setSmsAllowance(item.sms_allowance || '');
    setRegion(item.region || 'All Pakistan');
    setDetailsNote(item.details_note || '');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTogglePackageVisibility = async (item: SimPackageRecord) => {
    if (!canModifyRecord(item) || togglingVisibilityId || isSaving) return;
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canFillPackages || isSaving) return;

    const cleanName = packageName.trim();
    const cleanCode = activationCode.trim();
    const cleanValidity = resolvedValidityLabel.trim();
    const numericPrice = Number(priceRs);
    const numericLoad = loadRequiredRs.trim() ? Number(loadRequiredRs) : undefined;

    if (!cleanName) {
      setFeedback({ ok: false, text: 'Package ka naam likhna zaroori hai.' });
      return;
    }
    if (!priceRs.trim() || !Number.isFinite(numericPrice) || numericPrice < 0) {
      setFeedback({ ok: false, text: 'Sahi Price (Rs.) darj karein.' });
      return;
    }
    if (numericLoad !== undefined && (!Number.isFinite(numericLoad) || numericLoad < 0)) {
      setFeedback({ ok: false, text: 'Load Required (Rs.) mein sahi raqam likhein.' });
      return;
    }
    if (!cleanValidity) {
      setFeedback({ ok: false, text: 'Validity / Muddat select karein ya custom likhein.' });
      return;
    }
    if (!cleanCode) {
      setFeedback({ ok: false, text: 'Activation / Dial Code darj karein (maslan *706# ya Retailer Load).' });
      return;
    }
    if (!contributor.isSuperAdmin && !contributor.shopId) {
      setFeedback({ ok: false, text: 'Shop profile load nahi hui. Dobara login kar ke koshish karein.' });
      return;
    }

    const existing = editingId ? packages.find(p => p.id === editingId) : undefined;
    const selectedNetMeta = getSimNetworkMeta(network, allNetworks);
    const nowIso = new Date().toISOString();

    const record: SimPackageRecord = {
      id: existing ? existing.id : `pkg_${network}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      network,
      ...(selectedNetMeta.isCustom ? { network_label: selectedNetMeta.label.slice(0, 60) } : {}),
      category,
      package_name: cleanName.slice(0, 140),
      price_rs: Math.round(numericPrice * 100) / 100,
      ...(numericLoad !== undefined ? { load_required_rs: Math.round(numericLoad * 100) / 100 } : {}),
      validity_label: cleanValidity.slice(0, 60),
      activation_code: cleanCode.slice(0, 80),
      ...(statusCode.trim() ? { status_code: statusCode.trim().slice(0, 80) } : {}),
      ...(unsubscribeCode.trim() ? { unsubscribe_code: unsubscribeCode.trim().slice(0, 80) } : {}),
      ...(dataAllowance.trim() ? { data_allowance: dataAllowance.trim().slice(0, 100) } : {}),
      ...(onNetMins.trim() ? { on_net_mins: onNetMins.trim().slice(0, 80) } : {}),
      ...(offNetMins.trim() ? { off_net_mins: offNetMins.trim().slice(0, 80) } : {}),
      ...(smsAllowance.trim() ? { sms_allowance: smsAllowance.trim().slice(0, 80) } : {}),
      ...(region.trim() ? { region: region.trim().slice(0, 80) } : {}),
      ...(detailsNote.trim() ? { details_note: detailsNote.trim().slice(0, 600) } : {}),
      is_active: existing ? existing.is_active : true,
      // Keep original creator when editing; auto-fetch current admin/super-admin when creating
      added_by_role: existing ? existing.added_by_role : contributor.role,
      added_by_name: existing ? existing.added_by_name : contributor.name,
      added_by_shop_name: existing ? existing.added_by_shop_name : contributor.shopName,
      added_by_shop_id: existing ? existing.added_by_shop_id : contributor.shopId,
      ...(existing?.added_by_uid ? { added_by_uid: existing.added_by_uid } : {}),
      ...(existing?.added_by_city || (!existing && contributor.city)
        ? { added_by_city: existing ? existing.added_by_city : contributor.city }
        : {}),
      created_at: existing ? existing.created_at : nowIso,
      updated_at: nowIso
    };

    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveSimPackage(record);
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error || 'Package save nahi ho saka.' });
        return;
      }
      setPackages(getCachedSimPackages());
      resetForm();
      setFeedback({
        ok: res.syncedCloud,
        text: res.syncedCloud
          ? existing
            ? `Package "${res.record.package_name}" update aur sync ho gaya hai!`
            : `Package "${res.record.package_name}" save ho gaya hai — "${res.record.added_by_shop_name}" ke naam ke sath!`
          : res.error || 'Package locally save ho gaya hai.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const filteredPackages = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return packages.filter(item => {
      // Hidden packages remain visible ONLY to Super Admin or the owning Shop Admin so they can Show/Edit anytime
      if (!item.is_active && !canModifyRecord(item)) return false;
      if (listNetworkFilter !== 'all' && item.network !== listNetworkFilter) return false;
      if (!q) return true;
      return (
        item.package_name.toLowerCase().includes(q) ||
        item.activation_code.toLowerCase().includes(q) ||
        item.added_by_shop_name.toLowerCase().includes(q) ||
        item.added_by_name.toLowerCase().includes(q) ||
        item.validity_label.toLowerCase().includes(q)
      );
    });
  }, [packages, listNetworkFilter, listSearch, contributor.isSuperAdmin, contributor.isShopAdmin, contributor.shopId, allowShopAdmins]);

  const hiddenPackagesCount = useMemo(
    () => filteredPackages.filter(item => !item.is_active).length,
    [filteredPackages]
  );

  const activeNetworkMeta = getSimNetworkMeta(network, allNetworks);
  const editingRecord = editingId ? packages.find(p => p.id === editingId) : undefined;
  const previewContributorRole = editingRecord ? editingRecord.added_by_role : contributor.role;
  const previewContributorName = editingRecord ? editingRecord.added_by_name : contributor.name;
  const previewContributorShop = editingRecord
    ? editingRecord.added_by_shop_name
    : contributor.shopName;
  const previewContributorCity = editingRecord ? editingRecord.added_by_city || '' : contributor.city;

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-14 animate-in fade-in duration-150">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Packages Information</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{packages.length} Saved</span>
            </div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              Package Fill &amp; Entry Form
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRefreshAll()}
          disabled={isLoadingCloud}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCloud ? 'animate-spin' : ''}`} />
          <span>{isLoadingCloud ? 'Syncing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Super Admin Permission Control (Strictly Visible to Verified Super Admin Only) */}
      {contributor.isSuperAdmin && (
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
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Super Admin Permission Control</span>
                <span aria-hidden="true">·</span>
                <span className={allowShopAdmins ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                  {allowShopAdmins ? 'All Shop Admins Allowed' : 'Super Admin Only'}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
                Allow All Shop Admins to Add Packages
              </p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Agar ye option ON hoga toh tamam verified Shop Admins apne Shop Name aur Admin Name ke sath naye packages add kar sakein ge. OFF rakhne par sirf Super Admin add kar sakega.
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
                ? 'Shop Admins Allowed'
                : 'Allow Shop Admins'}
            </span>
          </label>
        </div>
      )}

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

      {/* Main Content: Package Fill Form + Live Attribution Preview (or Permission Notice) */}
      {canFillPackages ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Columns: Clean Structured Package Fill Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5"
          >
            {/* Form Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                  {editingId ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    {editingId ? 'Edit Package Details' : 'Add New Mobile Package'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Fill the package details below — creator attribution is fetched automatically.
                  </p>
                </div>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            {/* Auto-Fetched Attribution Info Strip (Read-Only) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                {previewContributorRole === 'super_admin' ? (
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                ) : (
                  <Store className="w-4 h-4 text-emerald-600" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">Auto-Fetched Package Credit</span>
                  <span aria-hidden="true">·</span>
                  <span>{previewContributorRole === 'super_admin' ? 'Super Admin' : 'Shop Admin'}</span>
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 break-words">
                  {previewContributorShop}
                  <span className="font-normal text-slate-400 mx-1.5">·</span>
                  <span className="font-semibold text-slate-700">{previewContributorName}</span>
                  {previewContributorCity ? (
                    <>
                      <span className="font-normal text-slate-400 mx-1.5">·</span>
                      <span className="font-normal text-slate-500">{previewContributorCity}</span>
                    </>
                  ) : null}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {previewContributorRole === 'super_admin'
                    ? 'Ye package Super Admin ke naam se save hoga.'
                    : 'Aap ki shop aur admin ka naam khud-ba-khud fetch ho gaya hai — jo bhi ye package dekhega usay aap ki shop ka naam nazar aayega.'}
                </p>
              </div>
            </div>

            {/* Step 1: Select SIM Network + Add New Network + Rename/Show-Hide Manage Button */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-bold text-slate-700">
                  1. SIM Network / Company <span className="text-rose-600">*</span>
                </label>
                <div className="flex items-center gap-1.5 shrink-0">
                  {manageableCustomNetworks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsManageNetworksOpen(prev => {
                          const next = !prev;
                          if (next) setIsAddNetworkOpen(false);
                          if (!next) setRenamingNetId(null);
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isManageNetworksOpen
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>
                        {isManageNetworksOpen
                          ? 'Done'
                          : `Rename / Hide (${manageableCustomNetworks.length})`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsAddNetworkOpen(prev => {
                        const next = !prev;
                        if (next) {
                          setIsManageNetworksOpen(false);
                          setRenamingNetId(null);
                        }
                        return next;
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isAddNetworkOpen ? (
                      <>
                        <X className="w-3 h-3" />
                        <span>Close</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Add New Network</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {isAddNetworkOpen && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newNetworkName}
                      onChange={e => setNewNetworkName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCustomNetwork();
                        }
                      }}
                      placeholder="Enter new network name (e.g. PTCL, NayaTel, SCO)"
                      maxLength={48}
                      className="flex-1 min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={isSavingNetwork}
                      onClick={() => void handleAddCustomNetwork()}
                      className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isSavingNetwork ? 'Adding...' : 'Add Network'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-medium text-slate-500">
                      Button Color:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {CUSTOM_NETWORK_COLOR_PRESETS.map(c => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setNewNetworkColor(c.hex)}
                          title={c.name}
                          aria-label={c.name}
                          className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                            newNetworkColor === c.hex ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {isManageNetworksOpen && manageableCustomNetworks.length > 0 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-600">
                      Koi network delete nahi hota — aap naam badal (Rename) ya Show/Hide kar sakte hain.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-200/80 bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {manageableCustomNetworks.map(net => {
                      const isRenaming = renamingNetId === net.id;
                      return (
                        <div key={net.id} className="p-2.5 space-y-2">
                          {isRenaming ? (
                            <div className="space-y-2">
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={renameNetLabel}
                                  onChange={e => setRenameNetLabel(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void handleSaveRenameNetwork(net);
                                    }
                                  }}
                                  maxLength={48}
                                  placeholder="New network name"
                                  className="flex-1 min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 text-slate-900"
                                />
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={isSavingNetwork}
                                    onClick={() => void handleSaveRenameNetwork(net)}
                                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    {isSavingNetwork ? 'Saving...' : 'Save Name'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingNetId(null);
                                      setRenameNetLabel('');
                                    }}
                                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[11px] text-slate-500">Color:</span>
                                <div className="flex items-center gap-1.5">
                                  {CUSTOM_NETWORK_COLOR_PRESETS.map(c => (
                                    <button
                                      key={c.hex}
                                      type="button"
                                      onClick={() => setRenameNetColor(c.hex)}
                                      title={c.name}
                                      aria-label={c.name}
                                      className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                                        renameNetColor === c.hex
                                          ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                                          : 'opacity-80 hover:opacity-100'
                                      }`}
                                      style={{ backgroundColor: c.hex }}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-3 h-3 rounded-full shrink-0"
                                  style={{ backgroundColor: net.accentHex }}
                                />
                                <span
                                  className={`text-xs font-bold truncate ${
                                    net.isHidden ? 'text-slate-400 line-through' : 'text-slate-900'
                                  }`}
                                >
                                  {net.label}
                                </span>
                                <span className="text-[11px] font-semibold">
                                  {net.isHidden ? (
                                    <span className="text-amber-700">· Hidden</span>
                                  ) : (
                                    <span className="text-emerald-700">· Visible</span>
                                  )}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isSavingNetwork}
                                  onClick={() => handleStartRenameNetwork(net)}
                                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>Rename</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingNetwork}
                                  onClick={() => void handleToggleHideCustomNetwork(net)}
                                  className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                                    net.isHidden
                                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {net.isHidden ? (
                                    <>
                                      <Eye className="w-3 h-3" />
                                      <span>Show</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3 h-3" />
                                      <span>Hide</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {visibleNetworks.map(net => {
                  const isSelected = network === net.id;

                  return (
                    <button
                      key={net.id}
                      type="button"
                      onClick={() => setNetwork(net.id)}
                      style={
                        isSelected && net.isCustom
                          ? { backgroundColor: net.accentHex, borderColor: net.accentHex }
                          : undefined
                      }
                      className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer truncate ${
                        isSelected
                          ? net.isCustom
                            ? 'text-white'
                            : `${net.activeBg} ${net.activeText} ${net.borderClass}`
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                      title={net.label}
                    >
                      {net.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Package Name, Category & Region */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  2. Package Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={packageName}
                  onChange={e => setPackageName(e.target.value)}
                  placeholder={`e.g. ${activeNetworkMeta.shortLabel} Monthly Super Duper / Weekly Pro`}
                  maxLength={140}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Package Type / Category
                </label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value as SimPackageCategory)}
                  className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                >
                  {SIM_PACKAGE_CATEGORIES.map(cat => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Region / Area
                </label>
                <select
                  value={region}
                  onChange={e => setRegion(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                >
                  {SIM_REGION_PRESETS.map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Step 3: Pricing & Validity */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Package Price (Rs.) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={priceRs}
                  onChange={e => setPriceRs(e.target.value)}
                  placeholder="e.g. 1350"
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Load Required (Rs.) <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={loadRequiredRs}
                  onChange={e => setLoadRequiredRs(e.target.value)}
                  placeholder="e.g. 1500"
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Validity / Duration <span className="text-rose-600">*</span>
                </label>
                <select
                  value={validityPreset}
                  onChange={e => setValidityPreset(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                >
                  {SIM_VALIDITY_PRESETS.map(v => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                  <option value="custom">Custom Duration...</option>
                </select>
              </div>

              {validityPreset === 'custom' && (
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Custom Validity <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={customValidity}
                    onChange={e => setCustomValidity(e.target.value)}
                    placeholder="e.g. 45 Days, 2 Months, 60 Months"
                    maxLength={60}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                </div>
              )}
            </div>

            {/* Step 4: Dial & Subscription Codes */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Activation / Dial Code <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={activationCode}
                  onChange={e => setActivationCode(e.target.value)}
                  placeholder="e.g. *706# or Retailer App"
                  maxLength={80}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Status Check Code <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={statusCode}
                  onChange={e => setStatusCode(e.target.value)}
                  placeholder="e.g. *706*2#"
                  maxLength={80}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Unsubscribe Code <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={unsubscribeCode}
                  onChange={e => setUnsubscribeCode(e.target.value)}
                  placeholder="e.g. *706*4#"
                  maxLength={80}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>
            </div>

            {/* Step 5: Package Allowances / Resources */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-slate-700">
                  Package Resources / Incentives <span className="font-normal text-slate-400">(Fill only what applies)</span>
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Internet / Data (GB / MB)
                  </label>
                  <input
                    type="text"
                    value={dataAllowance}
                    onChange={e => setDataAllowance(e.target.value)}
                    placeholder="e.g. 40 GB or 15 GB + 10 GB Social"
                    maxLength={100}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    On-Net Minutes ({activeNetworkMeta.shortLabel} Mins)
                  </label>
                  <input
                    type="text"
                    value={onNetMins}
                    onChange={e => setOnNetMins(e.target.value)}
                    placeholder={`e.g. 3000 ${activeNetworkMeta.shortLabel} Mins`}
                    maxLength={80}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Off-Net / Other Network Minutes
                  </label>
                  <input
                    type="text"
                    value={offNetMins}
                    onChange={e => setOffNetMins(e.target.value)}
                    placeholder="e.g. 300 All-Net Mins"
                    maxLength={80}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    SMS Allowance
                  </label>
                  <input
                    type="text"
                    value={smsAllowance}
                    onChange={e => setSmsAllowance(e.target.value)}
                    placeholder="e.g. 3000 SMS"
                    maxLength={80}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Step 6: Additional Note / Terms */}
            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Extra Details / Terms Note <span className="font-normal text-slate-400">(Optional — Urdu / English)</span>
              </label>
              <textarea
                rows={2}
                value={detailsNote}
                onChange={e => setDetailsNote(e.target.value)}
                placeholder="e.g. 24 hours valid · No call setup charges · WhatsApp & Facebook included..."
                maxLength={600}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900 resize-y"
              />
            </div>

            {/* Submit Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSaving
                    ? 'Saving Package...'
                    : editingId
                    ? 'Update Package'
                    : 'Save & Publish Package'}
                </span>
              </button>

              <button
                type="button"
                onClick={resetForm}
                disabled={isSaving}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Clear Form
              </button>
            </div>
          </form>

          {/* Right 5 Columns: Live Entry Check & Auto-Attribution Preview */}
          <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Live Package Data Preview</span>
                <span className="text-[11px] text-slate-500">Auto-Credit Active</span>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                {/* Network + Title + Price */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <span
                        className="font-bold"
                        style={{ color: activeNetworkMeta.accentHex }}
                      >
                        {activeNetworkMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{getSimCategoryLabel(category)}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1 break-words">
                      {packageName.trim() || 'Package Name Preview'}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                      Rs. {priceRs.trim() ? Number(priceRs || 0).toLocaleString() : '0'}
                    </p>
                    {loadRequiredRs.trim() && (
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        Load: Rs. {Number(loadRequiredRs || 0).toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>

                {/* Validity, Code & Region */}
                <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-100 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Validity</span>
                    <span className="font-semibold text-slate-900 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{resolvedValidityLabel || '—'}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Activation Code</span>
                    <span className="font-bold font-mono text-slate-900 flex items-center gap-1 mt-0.5">
                      <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{activationCode.trim() || '*---#'}</span>
                    </span>
                  </div>
                  {(statusCode.trim() || unsubscribeCode.trim()) && (
                    <div className="col-span-2 flex items-center flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 pt-1">
                      {statusCode.trim() && (
                        <span>
                          Status: <strong className="font-mono text-slate-900">{statusCode.trim()}</strong>
                        </span>
                      )}
                      {unsubscribeCode.trim() && (
                        <span>
                          Unsub: <strong className="font-mono text-slate-900">{unsubscribeCode.trim()}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Allowances */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Wifi className="w-3 h-3 text-slate-400" />
                      <span>Data</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {dataAllowance.trim() || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <PhoneCall className="w-3 h-3 text-slate-400" />
                      <span>On-Net Mins</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {onNetMins.trim() || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <PhoneCall className="w-3 h-3 text-slate-400" />
                      <span>Off-Net Mins</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {offNetMins.trim() || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-slate-400" />
                      <span>SMS</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {smsAllowance.trim() || '—'}
                    </p>
                  </div>
                </div>

                {detailsNote.trim() && (
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    {detailsNote.trim()}
                  </p>
                )}

                {/* Region + Mandatory Contributor Attribution Footer */}
                <div className="pt-3 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      <span>{region}</span>
                    </span>
                    <span>Shown on package</span>
                  </div>

                  <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-300">
                        {previewContributorRole === 'super_admin'
                          ? 'Added by Super Admin'
                          : 'Added by Shop Admin'}
                      </p>
                      <p className="text-xs font-bold text-white truncate">
                        {previewContributorShop}
                      </p>
                      <p className="text-[11px] text-slate-300 truncate">
                        {previewContributorName}
                        {previewContributorCity ? ` · ${previewContributorCity}` : ''}
                      </p>
                    </div>
                    {previewContributorRole === 'super_admin' ? (
                      <ShieldCheck className="w-5 h-5 text-indigo-300 shrink-0" />
                    ) : (
                      <Store className="w-5 h-5 text-emerald-400 shrink-0" />
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-800">Next Phase:</span> Public view templates (jis tarah users aur shop admins packages browse karein ge) agle step mein design kiye jayenge.
            </div>
          </div>
        </div>
      ) : (
        /* Locked / Restricted State when Shop Admin permission is OFF or user is Staff */
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {contributor.isShopAdmin
              ? 'Package Add Permission Currently Disabled'
              : 'Package Entry Restricted to Admins'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            {contributor.isShopAdmin
              ? 'Super Admin ne abhi Shop Admins ko naye packages add karne ki ijazat (Allow) nahi di. Jab Super Admin allow karein ge, aap yahan se apne Shop Name aur Admin Name ke sath packages fill kar sakein ge.'
              : 'Naye packages sirf Super Admin ya Super Admin ki ijazat se Shop Admin hi add kar sakte hain.'}
          </p>
        </div>
      )}

      {/* Saved Packages Management Ledger (Compact verification & edit list for Phase 1) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 flex-wrap">
              <span>Saved Packages ({filteredPackages.length})</span>
              {hiddenPackagesCount > 0 && (
                <span className="text-xs font-semibold text-amber-700">
                  · {hiddenPackagesCount} Hidden
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              Koi package delete nahi hota — aap kabhi bhi Edit/Rename ya Show/Hide kar sakte hain.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={listSearch}
                onChange={e => setListSearch(e.target.value)}
                placeholder="Search name, code, shop..."
                className="w-full sm:w-52 pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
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
              value={listNetworkFilter}
              onChange={e => setListNetworkFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800 font-semibold"
            >
              <option value="all">All Networks</option>
              {allNetworks.map(net => (
                <option key={net.id} value={net.id}>
                  {net.label}{net.isHidden ? ' (Hidden)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredPackages.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-700">
              {packages.length === 0
                ? 'Abhi koi package fill nahi kiya gaya.'
                : 'Search ya filter ke mutabiq koi package nahi mila.'}
            </p>
            <p>
              {canFillPackages
                ? 'Upar diye gaye form se apna pehla package fill kar ke save karein.'
                : 'Jab packages add honge toh unki list yahan nazar aayegi.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPackages.map(item => {
              const netMeta = getSimNetworkMeta(item.network, allNetworks, item.network_label);
              const editable = canModifyRecord(item);
              const isHiddenPkg = !item.is_active;
              const isTogglingThis = togglingVisibilityId === item.id;
              const specs = [
                item.data_allowance,
                item.on_net_mins,
                item.off_net_mins,
                item.sms_allowance
              ].filter(Boolean);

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
                      <span>{getSimCategoryLabel(item.category)}</span>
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

                    <h3
                      className={`text-sm font-bold break-words ${
                        isHiddenPkg ? 'text-slate-500' : 'text-slate-900'
                      }`}
                    >
                      {item.package_name}
                    </h3>

                    {specs.length > 0 && (
                      <p className="text-xs text-slate-600">
                        {specs.join(' · ')}
                      </p>
                    )}

                    {/* Auto-Fetched Shop & Admin Attribution Credit */}
                    <div className="flex items-center gap-1.5 flex-wrap text-xs pt-0.5 text-slate-600">
                      {item.added_by_role === 'super_admin' ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      ) : (
                        <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span className="text-slate-500">Added by</span>
                      <span className="font-bold text-slate-900">{item.added_by_shop_name}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-medium text-slate-700">{item.added_by_name}</span>
                      {item.added_by_city && (
                        <>
                          <span aria-hidden="true" className="text-slate-400">·</span>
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

                    {editable && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          title="Edit / Rename Package"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePackageVisibility(item)}
                          disabled={isTogglingThis || isSaving}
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
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
