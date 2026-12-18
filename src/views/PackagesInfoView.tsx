/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Plus,
  RefreshCw,
  Edit2,
  Eye,
  EyeOff,
  Lock,
  Store,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Search,
  X,
  Clock,
  Hash,
  MapPin,
  Copy,
  Check,
  Share2,
  LayoutGrid,
  Columns3,
  Table2,
  Printer,
  Calendar,
  Download,
  ExternalLink
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import { SimPackageEditorPanel } from '../components/SimPackageEditorPanel';
import {
  CustomSimNetwork,
  CustomSimOption,
  SIM_PACKAGES_UPDATED_EVENT,
  SimNetworkMeta,
  SimPackageRecord,
  buildCustomOptionId,
  fetchSimPackagesFromCloud,
  getAllSimCategories,
  getAllSimNetworks,
  getAllSimRegions,
  getAllSimValidities,
  getCachedSimPackages,
  getLocalCustomSimNetworks,
  getSimCategoryLabel,
  getSimNetworkMeta,
  getSimPackageAllowanceSpecs,
  matchesSimPackageSearch,
  resolvePackageContributorInfo,
  sanitizeCustomSimCategories,
  sanitizeCustomSimNetworks,
  sanitizeCustomSimRegions,
  sanitizeCustomSimValidities,
  sanitizeSimPackageShareLinks,
  saveSimPackage
} from '../services/simPackagesService';
import {
  SimPackageSharePreviewPayload,
  generateSimPackageShareCardPreview,
  shareSimPackageOnWhatsApp
} from '../utils/simPackageShareCard';

type StorePackageTemplate = 'poster_cards' | 'compact_grid' | 'rate_chart';
type ValidityBucket = 'all' | 'daily' | 'weekly' | 'monthly' | 'long_term';
type SortMode = 'latest' | 'price_asc' | 'price_desc';

const TEMPLATE_PREF_KEY = 'nh_store_packages_template_v1';

function getSavedTemplate(): StorePackageTemplate {
  try {
    const raw = localStorage.getItem(TEMPLATE_PREF_KEY);
    if (raw === 'poster_cards' || raw === 'compact_grid' || raw === 'rate_chart') return raw;
  } catch {}
  return 'poster_cards';
}

function classifyValidityBucket(validityLabel: string): ValidityBucket {
  const v = (validityLabel || '').toLowerCase();
  if (/\b\d+\s*h(?:ours?|rs?)?\b|hour|1 day|24\s*h|daily|night|day/.test(v) && !/3 day|7 day|10 day|15 day|30 day|90 day|100 day|180 day|365 day|week|month|year/.test(v)) {
    return 'daily';
  }
  if (/3 day|7 day|week|hafta/.test(v)) {
    return 'weekly';
  }
  if (/10 day|15 day|30 day|month|mahina/.test(v)) {
    return 'monthly';
  }
  if (/90 day|100 day|180 day|365 day|3 month|6 month|year/.test(v)) {
    return 'long_term';
  }
  return 'monthly';
}

function getHeroHighlight(
  item: SimPackageRecord,
  allCategories?: Array<{ id: string; label: string }>
): { value: string; label: string } {
  if (item.data_allowance && item.data_allowance.trim()) {
    return { value: item.data_allowance.trim(), label: 'INTERNET / DATA' };
  }
  if (item.on_net_mins && item.on_net_mins.trim()) {
    return { value: item.on_net_mins.trim(), label: 'ON-NET MINUTES' };
  }
  if (item.off_net_mins && item.off_net_mins.trim()) {
    return { value: item.off_net_mins.trim(), label: 'ALL-NET MINUTES' };
  }
  if (item.sms_allowance && item.sms_allowance.trim()) {
    return { value: item.sms_allowance.trim(), label: 'SMS BUNDLE' };
  }
  return {
    value: item.validity_label,
    label: getSimCategoryLabel(item.category, allCategories, item.category_label).toUpperCase()
  };
}

// (WhatsApp card builder lives in ../utils/simPackageShareCard)

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printPackagesRateChart(
  items: SimPackageRecord[],
  allNetworks: SimNetworkMeta[],
  titleLabel: string,
  accentHex: string,
  shopName: string,
  shopPhone?: string
): void {
  if (typeof document === 'undefined' || items.length === 0) return;

  const rowsHtml = items
    .map(item => {
      const net = getSimNetworkMeta(item.network, allNetworks, item.network_label);
      const specs = getSimPackageAllowanceSpecs(item)
        .map(spec => `${spec.shortLabel}: ${spec.value}`)
        .join(' · ');

      return `
        <tr>
          <td>
            <div class="net-tag" style="color:${escapeHtml(net.accentHex)}">${escapeHtml(net.shortLabel)}</div>
            <div class="pkg-name">${escapeHtml(item.package_name)}</div>
            ${item.region && item.region !== 'All Pakistan' ? `<div class="muted">${escapeHtml(item.region)}</div>` : ''}
          </td>
          <td class="center">${escapeHtml(item.validity_label)}</td>
          <td>${escapeHtml(specs || item.details_note || '—')}</td>
          <td class="price">Rs. ${item.price_rs.toLocaleString()}${item.load_required_rs ? `<div class="muted">Load Rs. ${item.load_required_rs.toLocaleString()}</div>` : ''}</td>
          <td class="code">${escapeHtml(item.activation_code)}${item.status_code ? `<div class="muted">Status: ${escapeHtml(item.status_code)}</div>` : ''}</td>
        </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(titleLabel)} - Rate Chart</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; color: #111827; font-size: 12px; }
  .banner { background: ${escapeHtml(accentHex)}; color: #fff; padding: 14px 18px; border-radius: 10px 10px 0 0; display: flex; justify-content: space-between; align-items: center; }
  .banner h1 { margin: 0; font-size: 18px; font-weight: 800; letter-spacing: 0.02em; }
  .banner .sub { font-size: 11px; opacity: 0.92; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; border: 1.5px solid ${escapeHtml(accentHex)}; }
  th { background: #FACC15; color: #111827; font-weight: 800; text-align: left; padding: 8px 10px; border: 1px solid #d1d5db; font-size: 11px; text-transform: uppercase; }
  td { padding: 8px 10px; border: 1px solid #e5e7eb; vertical-align: middle; }
  tr:nth-child(even) td { background: #f9fafb; }
  .net-tag { font-size: 10px; font-weight: 800; text-transform: uppercase; }
  .pkg-name { font-weight: 700; font-size: 12.5px; color: #0f172a; }
  .muted { font-size: 10px; color: #64748b; margin-top: 2px; }
  .center { text-align: center; white-space: nowrap; font-weight: 600; }
  .price { text-align: right; white-space: nowrap; font-weight: 800; font-size: 13px; color: #b91c1c; font-family: monospace; }
  .code { text-align: center; white-space: nowrap; font-weight: 800; font-size: 13px; color: #111827; font-family: monospace; }
  .foot { margin-top: 8px; text-align: center; font-size: 10.5px; color: #475569; }
</style>
</head>
<body>
  <div class="banner">
    <div>
      <h1>${escapeHtml(titleLabel)}</h1>
      <div class="sub">${escapeHtml(shopName)}${shopPhone ? ` · Tel: ${escapeHtml(shopPhone)}` : ''}</div>
    </div>
    <div style="text-align:right;font-size:11px;font-weight:700;">${items.length} Packages</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Bundle / Package</th>
        <th style="text-align:center;">Validity</th>
        <th>Data / Minutes / SMS</th>
        <th style="text-align:right;">Price</th>
        <th style="text-align:center;">Subscribe Code</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="foot">Qeemat aur dastiyabi company policy ke mutabiq tabdeel ho sakti hai — subscribe karne se pehle tasdeeq karein.</div>
</body>
</html>`;

  const prev = document.getElementById('nh-packages-chart-print-frame');
  if (prev) prev.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'nh-packages-chart-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.print();
    }
    setTimeout(() => {
      try {
        iframe.remove();
      } catch {}
    }, 60_000);
  }, 180);
}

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
  const [cloudCustomCategories, setCloudCustomCategories] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimCategories(superAdminService.getModuleControlConfig().customSimCategories)
  );
  const [cloudCustomRegions, setCloudCustomRegions] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimRegions(superAdminService.getModuleControlConfig().customSimRegions)
  );
  const [cloudCustomValidities, setCloudCustomValidities] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimValidities(superAdminService.getModuleControlConfig().customSimValidities)
  );
  const [shareWebsiteLinks, setShareWebsiteLinks] = useState<string[]>(() =>
    sanitizeSimPackageShareLinks(superAdminService.getModuleControlConfig().simPackageShareLinks)
  );

  // Super Admin Quick Add / Manage Options panel inside filter bar
  const [quickOptionPanelOpen, setQuickOptionPanelOpen] = useState(false);
  const [quickOptionKind, setQuickOptionKind] = useState<'categories' | 'validities' | 'regions'>('categories');
  const [quickOptionInput, setQuickOptionInput] = useState('');
  const [savingQuickOption, setSavingQuickOption] = useState(false);
  const [renamingQuickOptionId, setRenamingQuickOptionId] = useState<string | null>(null);
  const [renameQuickOptionLabel, setRenameQuickOptionLabel] = useState('');

  const [packages, setPackages] = useState<SimPackageRecord[]>(() => getCachedSimPackages());
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [togglingVisibilityId, setTogglingVisibilityId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Store Admin Template & Filter controls
  const [template, setTemplate] = useState<StorePackageTemplate>(() => getSavedTemplate());
  const [selectedNetworks, setSelectedNetworks] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedValidity, setSelectedValidity] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMyPackagesOnly, setShowMyPackagesOnly] = useState(false);

  // Copy toast indicator & Share Card modal state
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shareCardPreview, setShareCardPreview] = useState<SimPackageSharePreviewPayload | null>(null);
  const [copiedShareText, setCopiedShareText] = useState(false);

  // Add / Edit Package Modal state (Store Admin)
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SimPackageRecord | null>(null);

  const canFillPackages =
    contributor.isSuperAdmin || (contributor.isShopAdmin && allowShopAdmins);

  const handleSelectTemplate = (next: StorePackageTemplate) => {
    setTemplate(next);
    try {
      localStorage.setItem(TEMPLATE_PREF_KEY, next);
    } catch {}
  };

  useEffect(() => {
    let active = true;
    const syncModuleCfg = () => {
      if (!active) return;
      const cfg = superAdminService.getModuleControlConfig();
      setAllowShopAdmins(Boolean(cfg.allowShopAdminsAddSimPackages));
      setCloudCustomNetworks(sanitizeCustomSimNetworks(cfg.customSimNetworks));
      setCloudCustomCategories(sanitizeCustomSimCategories(cfg.customSimCategories));
      setCloudCustomRegions(sanitizeCustomSimRegions(cfg.customSimRegions));
      setCloudCustomValidities(sanitizeCustomSimValidities(cfg.customSimValidities));
      setShareWebsiteLinks(sanitizeSimPackageShareLinks(cfg.simPackageShareLinks));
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
          setCloudCustomRegions(sanitizeCustomSimRegions(cfg.customSimRegions));
          setCloudCustomValidities(sanitizeCustomSimValidities(cfg.customSimValidities));
          setShareWebsiteLinks(sanitizeSimPackageShareLinks(cfg.simPackageShareLinks));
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
        setCloudCustomCategories(sanitizeCustomSimCategories(cfg.customSimCategories));
        setCloudCustomRegions(sanitizeCustomSimRegions(cfg.customSimRegions));
        setCloudCustomValidities(sanitizeCustomSimValidities(cfg.customSimValidities));
        setShareWebsiteLinks(sanitizeSimPackageShareLinks(cfg.simPackageShareLinks));
      }
      setPackages(list);
    } finally {
      setIsLoadingCloud(false);
    }
  };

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

  const isOwnPackage = (item: SimPackageRecord): boolean => {
    if (contributor.isSuperAdmin) return item.added_by_role === 'super_admin';
    return Boolean(
      contributor.shopId &&
        item.added_by_role === 'shop_admin' &&
        item.added_by_shop_id === contributor.shopId
    );
  };

  const allNetworks = useMemo(
    () => getAllSimNetworks(cloudCustomNetworks, localCustomNetworks, packages),
    [cloudCustomNetworks, localCustomNetworks, packages]
  );

  const allCategories = useMemo(
    () => getAllSimCategories(cloudCustomCategories, packages),
    [cloudCustomCategories, packages]
  );
  const visibleCategories = useMemo(
    () => allCategories.filter(c => !c.isHidden),
    [allCategories]
  );
  const allRegions = useMemo(
    () => getAllSimRegions(cloudCustomRegions, packages),
    [cloudCustomRegions, packages]
  );
  const allValidities = useMemo(
    () => getAllSimValidities(cloudCustomValidities),
    [cloudCustomValidities]
  );

  const persistQuickOptions = async (
    kind: 'categories' | 'validities' | 'regions',
    nextList: CustomSimOption[],
    successMsg: string
  ) => {
    const sanitized =
      kind === 'categories'
        ? sanitizeCustomSimCategories(nextList)
        : kind === 'regions'
        ? sanitizeCustomSimRegions(nextList)
        : sanitizeCustomSimValidities(nextList);

    if (kind === 'categories') setCloudCustomCategories(sanitized);
    else if (kind === 'regions') setCloudCustomRegions(sanitized);
    else setCloudCustomValidities(sanitized);

    setSavingQuickOption(true);
    try {
      const synced = await superAdminService.saveCustomSimOptions(kind, sanitized);
      setFeedback({
        ok: synced,
        text: synced
          ? `${successMsg} (Cloud par sync ho gaya — sab Store Admins ko nazar aayega).`
          : `${successMsg} (Locally save ho gaya — Cloud sync ke liye Super Admin auth verify karein).`
      });
    } finally {
      setSavingQuickOption(false);
    }
  };

  const handleAddQuickOption = async () => {
    if (!contributor.isSuperAdmin || savingQuickOption) return;
    const cleanLabel = quickOptionInput.trim().slice(0, 60);
    if (cleanLabel.length < 2) {
      setFeedback({ ok: false, text: 'Kam az kam 2 haroof ka naam likhein.' });
      return;
    }

    const pool =
      quickOptionKind === 'categories'
        ? allCategories
        : quickOptionKind === 'regions'
        ? allRegions
        : allValidities;

    if (pool.some(item => item.label.toLowerCase() === cleanLabel.toLowerCase())) {
      setFeedback({ ok: false, text: `"${cleanLabel}" pehle se list mein maujood hai.` });
      return;
    }

    const prefix =
      quickOptionKind === 'categories' ? 'cat' : quickOptionKind === 'regions' ? 'reg' : 'val';
    const newItem: CustomSimOption = {
      id: buildCustomOptionId(cleanLabel, prefix),
      label: cleanLabel
    };

    const currentList =
      quickOptionKind === 'categories'
        ? cloudCustomCategories
        : quickOptionKind === 'regions'
        ? cloudCustomRegions
        : cloudCustomValidities;

    setQuickOptionInput('');
    await persistQuickOptions(
      quickOptionKind,
      [...currentList, newItem],
      `"${cleanLabel}" add kar diya gaya hai`
    );
  };

  const handleSaveRenameQuickOption = async (itemId: string) => {
    if (!contributor.isSuperAdmin || savingQuickOption) return;
    const cleanLabel = renameQuickOptionLabel.trim().slice(0, 60);
    if (cleanLabel.length < 2) return;

    const currentList =
      quickOptionKind === 'categories'
        ? cloudCustomCategories
        : quickOptionKind === 'regions'
        ? cloudCustomRegions
        : cloudCustomValidities;

    const nextList = currentList.map(item =>
      item.id === itemId ? { ...item, label: cleanLabel } : item
    );
    setRenamingQuickOptionId(null);
    setRenameQuickOptionLabel('');
    await persistQuickOptions(
      quickOptionKind,
      nextList,
      `Option ka naam "${cleanLabel}" update ho gaya hai`
    );
  };

  const handleToggleQuickOptionHidden = async (itemId: string) => {
    if (!contributor.isSuperAdmin || savingQuickOption) return;
    const currentList =
      quickOptionKind === 'categories'
        ? cloudCustomCategories
        : quickOptionKind === 'regions'
        ? cloudCustomRegions
        : cloudCustomValidities;
    const target = currentList.find(i => i.id === itemId);
    if (!target) return;
    const nextHidden = !target.isHidden;
    const nextList = currentList.map(item =>
      item.id === itemId
        ? { id: item.id, label: item.label, ...(nextHidden ? { isHidden: true } : {}) }
        : item
    );
    await persistQuickOptions(
      quickOptionKind,
      nextList,
      nextHidden
        ? `"${target.label}" hide kar diya gaya hai`
        : `"${target.label}" dobara Show kar diya gaya hai`
    );
  };

  // Visible packages to this user (all active packages + own hidden packages if editable)
  const accessiblePackages = useMemo(() => {
    return packages.filter(item => item.is_active || canModifyRecord(item));
  }, [packages, contributor.isSuperAdmin, contributor.isShopAdmin, contributor.shopId, allowShopAdmins]);

  // Combine all non-hidden preset/custom validities plus any custom validity labels used on packages
  const filterValidityOptions = useMemo(() => {
    const out: Array<{ id: string; label: string }> = [];
    const seenLower = new Set<string>();

    for (const v of allValidities) {
      if (v.isHidden) continue;
      const key = v.label.trim().toLowerCase();
      if (!key || seenLower.has(key)) continue;
      seenLower.add(key);
      out.push({ id: v.id, label: v.label.trim() });
    }

    for (const pkg of accessiblePackages) {
      const label = (pkg.validity_label || '').trim();
      const key = label.toLowerCase();
      if (!key || seenLower.has(key)) continue;
      seenLower.add(key);
      out.push({ id: buildCustomOptionId(label, 'val'), label });
    }

    return out;
  }, [allValidities, accessiblePackages]);

  const myPackagesCount = useMemo(
    () => accessiblePackages.filter(isOwnPackage).length,
    [accessiblePackages, contributor.isSuperAdmin, contributor.shopId]
  );

  const matchesValidityFilter = (validityLabel: string, filterVal: string): boolean => {
    if (filterVal === 'all') return true;
    if (filterVal.startsWith('exact:')) {
      const targetVal = filterVal.slice(6).trim().toLowerCase();
      return validityLabel.trim().toLowerCase() === targetVal;
    }
    return classifyValidityBucket(validityLabel) === filterVal;
  };

  const handleToggleNetworkFilter = (netId: string) => {
    setSelectedNetworks(prev =>
      prev.includes(netId) ? prev.filter(id => id !== netId) : [...prev, netId]
    );
  };

  // Base list filtered by active/my-packages, category, and search (used to calculate per-network and per-validity counts)
  const baseScopedPackages = useMemo(() => {
    return accessiblePackages.filter(item => {
      if (showMyPackagesOnly) {
        if (!isOwnPackage(item)) return false;
      } else {
        if (!item.is_active) return false;
      }
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      return matchesSimPackageSearch(item, searchQuery, allNetworks, allCategories);
    });
  }, [
    accessiblePackages,
    allNetworks,
    allCategories,
    showMyPackagesOnly,
    selectedCategory,
    searchQuery,
    contributor.isSuperAdmin,
    contributor.shopId
  ]);

  // Per-network counts respect the active Time Period, Category & Search filters
  const networkCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of baseScopedPackages) {
      if (!matchesValidityFilter(p.validity_label, selectedValidity)) continue;
      map.set(p.network, (map.get(p.network) || 0) + 1);
    }
    return map;
  }, [baseScopedPackages, selectedValidity]);

  const networkTotalForActiveFilters = useMemo(() => {
    let total = 0;
    networkCounts.forEach(c => {
      total += c;
    });
    return total;
  }, [networkCounts]);

  // Per-validity counts respect the selected SIM company(s), Category & Search filters
  const validityCounts = useMemo(() => {
    const bucketMap = new Map<ValidityBucket, number>();
    const exactMap = new Map<string, number>();
    let total = 0;
    for (const p of baseScopedPackages) {
      if (selectedNetworks.length > 0 && !selectedNetworks.includes(p.network)) continue;
      total += 1;
      const bucket = classifyValidityBucket(p.validity_label);
      bucketMap.set(bucket, (bucketMap.get(bucket) || 0) + 1);
      const exactKey = p.validity_label.trim().toLowerCase();
      exactMap.set(exactKey, (exactMap.get(exactKey) || 0) + 1);
    }
    return { total, bucketMap, exactMap };
  }, [baseScopedPackages, selectedNetworks]);

  const visibleNetworkTabs = useMemo(
    () =>
      allNetworks.filter(
        n => !n.isHidden || (networkCounts.get(n.id) || 0) > 0 || selectedNetworks.includes(n.id)
      ),
    [allNetworks, networkCounts, selectedNetworks]
  );

  const filteredPackages = useMemo(() => {
    const list = baseScopedPackages.filter(item => {
      if (selectedNetworks.length > 0 && !selectedNetworks.includes(item.network)) return false;
      if (!matchesValidityFilter(item.validity_label, selectedValidity)) return false;
      return true;
    });

    if (sortMode === 'price_asc') {
      return [...list].sort((a, b) => a.price_rs - b.price_rs);
    }
    if (sortMode === 'price_desc') {
      return [...list].sort((a, b) => b.price_rs - a.price_rs);
    }
    return list;
  }, [baseScopedPackages, selectedNetworks, selectedValidity, sortMode]);

  const handleCopyText = async (key: string, text: string, successMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setFeedback({ ok: true, text: successMsg });
      setTimeout(() => {
        setCopiedId(prev => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setFeedback({ ok: false, text: `Copy manually: ${text}` });
    }
  };

  const handleSharePackage = async (item: SimPackageRecord, netMeta: SimNetworkMeta) => {
    const catLabel = getSimCategoryLabel(item.category, allCategories, item.category_label);
    const preview = generateSimPackageShareCardPreview(
      item,
      netMeta,
      catLabel,
      shareWebsiteLinks,
      currentShop?.shop_name || 'NH POS Shop'
    );
    const outcome = await shareSimPackageOnWhatsApp(preview);
    if (outcome === 'opened_whatsapp') {
      setShareCardPreview(preview);
      setFeedback({
        ok: true,
        text: `"${item.package_name}" WhatsApp ke liye khol diya gaya hai aur NH POS Shop Share Card taiyar hai!`
      });
    } else if (outcome === 'shared_card') {
      setFeedback({
        ok: true,
        text: `"${item.package_name}" ka branded NH POS Shop card share ho gaya!`
      });
    }
  };

  const handleTogglePackageVisibility = async (item: SimPackageRecord) => {
    if (!canModifyRecord(item) || togglingVisibilityId) return;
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
          : `Package "${item.package_name}" hide kar diya gaya hai (My Packages mein ja kar kabhi bhi Show kar sakte hain).`
      });
    } finally {
      setTogglingVisibilityId(null);
    }
  };

  const handleOpenAddModal = () => {
    if (!canFillPackages) {
      setFeedback({
        ok: false,
        text: contributor.isShopAdmin
          ? 'Package add karne ki ijazat abhi Super Admin ki taraf se OFF hai. Jab Super Admin "Allow Store Admins" ON karein ge, aap yahan se apne Shop Name ke sath packages add kar sakein ge.'
          : 'Naye packages sirf Super Admin ya ijazat-yafta Store Admin hi add kar sakte hain.'
      });
      return;
    }
    setEditingRecord(null);
    setEditorModalOpen(true);
  };

  const handleOpenEditModal = (item: SimPackageRecord) => {
    if (!canModifyRecord(item)) return;
    setEditingRecord(item);
    setEditorModalOpen(true);
  };

  const activeSelectedNetMeta =
    selectedNetworks.length === 1 ? getSimNetworkMeta(selectedNetworks[0], allNetworks) : null;
  const chartAccentHex = activeSelectedNetMeta
    ? activeSelectedNetMeta.accentHex
    : selectedNetworks.length > 1
    ? '#0F172A'
    : '#B91C1C';
  const chartHeading = activeSelectedNetMeta
    ? `${activeSelectedNetMeta.label.toUpperCase()} PACKAGES RATE CHART`
    : selectedNetworks.length > 1
    ? `${selectedNetworks
        .map(id => getSimNetworkMeta(id, allNetworks).shortLabel.toUpperCase())
        .join(' + ')} PACKAGES RATE CHART`
    : 'ALL NETWORKS SIM PACKAGES RATE CHART';

  const activeTotalCount = useMemo(
    () => accessiblePackages.filter(p => p.is_active).length,
    [accessiblePackages]
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-14 animate-in fade-in duration-150">
      {/* Top Store Admin Header */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
              <span>All Networks Directory</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {activeTotalCount} Live Packages
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              Packages Information
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleOpenAddModal}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              canFillPackages
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200'
            }`}
          >
            {canFillPackages ? <Plus className="w-4 h-4" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{canFillPackages ? 'Add Package' : 'Add Package (Locked)'}</span>
          </button>

          {filteredPackages.length > 0 && (
            <button
              type="button"
              onClick={() =>
                printPackagesRateChart(
                  filteredPackages,
                  allNetworks,
                  chartHeading,
                  chartAccentHex,
                  currentShop?.shop_name || 'NH POS Shop',
                  currentShop?.phone
                )
              }
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Print current packages list as Shop Rate Chart"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print Chart</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            disabled={isLoadingCloud}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCloud ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isLoadingCloud ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Notice */}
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
            aria-label="Close notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Network Selector Strip (All / Single / Multiple SIM Companies) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            SIM Companies (All / Single / Multiple Select)
          </span>
          {selectedNetworks.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedNetworks([])}
              className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
            >
              {selectedNetworks.length} Selected · Show All
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
          <button
            type="button"
            onClick={() => setSelectedNetworks([])}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              selectedNetworks.length === 0
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Networks ({networkTotalForActiveFilters})
          </button>

          {visibleNetworkTabs.map(net => {
            const isSelected = selectedNetworks.includes(net.id);
            const count = networkCounts.get(net.id) || 0;
            return (
              <button
                key={net.id}
                type="button"
                onClick={() => handleToggleNetworkFilter(net.id)}
                style={
                  isSelected
                    ? { backgroundColor: net.accentHex, borderColor: net.accentHex, color: '#ffffff' }
                    : undefined
                }
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  isSelected
                    ? 'shadow-xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                title="Single ya multiple SIM companies select / deselect karein"
              >
                {isSelected ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: net.accentHex }}
                  />
                )}
                <span>{net.shortLabel}</span>
                <span
                  className={`font-mono text-[11px] ${
                    isSelected ? 'opacity-90' : 'text-slate-400'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Time Period / Validity Filter Strip */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Time Period / Validity Filter</span>
            </span>
            {selectedValidity !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedValidity('all')}
                className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                Clear Time Filter
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            <button
              type="button"
              onClick={() => setSelectedValidity('all')}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedValidity === 'all'
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              All Time ({validityCounts.total})
            </button>

            {(
              [
                { id: 'daily', label: 'Daily / Hourly' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
                { id: 'long_term', label: 'Long Term' }
              ] as const
            ).map(bucket => {
              const count = validityCounts.bucketMap.get(bucket.id) || 0;
              const isSelected = selectedValidity === bucket.id;
              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() => setSelectedValidity(isSelected ? 'all' : bucket.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                    isSelected
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-indigo-50/70 border-indigo-200/80 text-indigo-900 hover:bg-indigo-100'
                  }`}
                >
                  <span>{bucket.label}</span>
                  <span className={`font-mono text-[11px] ${isSelected ? 'opacity-90' : 'text-indigo-600'}`}>
                    ({count})
                  </span>
                </button>
              );
            })}

            {filterValidityOptions.map(v => {
              const valKey = `exact:${v.label}`;
              const isSelected = selectedValidity === valKey;
              const count = validityCounts.exactMap.get(v.label.toLowerCase()) || 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedValidity(isSelected ? 'all' : valKey)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                    isSelected
                      ? 'bg-emerald-600 border-emerald-600 text-white font-bold'
                      : count > 0
                      ? 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                      : 'bg-slate-50/60 border-slate-200/70 text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <span>{v.label}</span>
                  <span className={`font-mono text-[11px] ${isSelected ? 'opacity-90' : 'text-slate-400'}`}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search, Category, Validity, Sort & 3 Template Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Package naam, code (*2223#), minutes, GB, weekly, price search karein..."
                className="w-full min-h-[38px] pl-9 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={selectedCategory}
              onChange={e => {
                const val = e.target.value;
                if (val === '__add_new_category__') {
                  setQuickOptionKind('categories');
                  setQuickOptionPanelOpen(true);
                  return;
                }
                setSelectedCategory(val);
              }}
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
            >
              <option value="all">All Categories</option>
              {visibleCategories.map(c => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
              {contributor.isSuperAdmin && (
                <option value="__add_new_category__">+ Add New Category...</option>
              )}
            </select>

            <select
              value={selectedValidity}
              onChange={e => {
                const val = e.target.value;
                if (val === '__add_new_validity__') {
                  setQuickOptionKind('validities');
                  setQuickOptionPanelOpen(true);
                  return;
                }
                setSelectedValidity(val);
              }}
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
            >
              <option value="all">All Time Periods ({validityCounts.total})</option>
              <optgroup label="Quick Groups">
                <option value="daily">
                  Daily / Hourly ({validityCounts.bucketMap.get('daily') || 0})
                </option>
                <option value="weekly">
                  Weekly (3-7 Days) ({validityCounts.bucketMap.get('weekly') || 0})
                </option>
                <option value="monthly">
                  Monthly (15-30 Days) ({validityCounts.bucketMap.get('monthly') || 0})
                </option>
                <option value="long_term">
                  Long Term (3-12 Months) ({validityCounts.bucketMap.get('long_term') || 0})
                </option>
              </optgroup>
              <optgroup label="Exact Time Periods">
                {filterValidityOptions.map(v => (
                  <option key={v.id} value={`exact:${v.label}`}>
                    {v.label} ({validityCounts.exactMap.get(v.label.toLowerCase()) || 0})
                  </option>
                ))}
              </optgroup>
              {contributor.isSuperAdmin && (
                <option value="__add_new_validity__">+ Add New Validity...</option>
              )}
            </select>

            <select
              value={sortMode}
              onChange={e => setSortMode(e.target.value as SortMode)}
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
            >
              <option value="latest">Sort: Latest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>

            {contributor.isSuperAdmin && (
              <button
                type="button"
                onClick={() => setQuickOptionPanelOpen(prev => !prev)}
                className={`inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  quickOptionPanelOpen
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100'
                }`}
                title="Super Admin: Add New Category, Validity or Region"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Option</span>
              </button>
            )}

            {myPackagesCount > 0 && (
              <button
                type="button"
                onClick={() => setShowMyPackagesOnly(prev => !prev)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  showMyPackagesOnly
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                My Packages ({myPackagesCount})
              </button>
            )}
          </div>

          {/* 3 Visual Template Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => handleSelectTemplate('poster_cards')}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                template === 'poster_cards'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Offer Cards Template (Comparison Poster Style)"
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Offer Cards</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTemplate('compact_grid')}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                template === 'compact_grid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Compact Grid Template (Quick Offer Tiles)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid Tiles</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTemplate('rate_chart')}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                template === 'rate_chart'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Telecom Rate Chart Table Template"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Rate Chart</span>
            </button>
          </div>
        </div>

        {/* Super Admin Inline Quick Add / Rename / Hide Custom Options Panel */}
        {contributor.isSuperAdmin && quickOptionPanelOpen && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-slate-700 mr-1">
                  Super Admin Custom Options:
                </span>
                {(
                  [
                    { id: 'categories', label: `Categories (${cloudCustomCategories.length})` },
                    { id: 'validities', label: `Validity (${cloudCustomValidities.length})` },
                    { id: 'regions', label: `Regions (${cloudCustomRegions.length})` }
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setQuickOptionKind(tab.id);
                      setRenamingQuickOptionId(null);
                      setQuickOptionInput('');
                    }}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      quickOptionKind === tab.id
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setQuickOptionPanelOpen(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer self-end sm:self-auto"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={quickOptionInput}
                onChange={e => setQuickOptionInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddQuickOption();
                  }
                }}
                placeholder={
                  quickOptionKind === 'categories'
                    ? 'Nayi category likhein (e.g. Gaming Offers, 5G Bundles, International)...'
                    : quickOptionKind === 'validities'
                    ? 'Nayi validity likhein (e.g. 2 Days, 45 Days, Night 12AM-9AM)...'
                    : 'Naya region / city likhein (e.g. Lahore Only, Karachi Only)...'
                }
                maxLength={60}
                className="flex-1 min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
              <button
                type="button"
                disabled={savingQuickOption}
                onClick={() => void handleAddQuickOption()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingQuickOption ? 'Saving...' : 'Add & Sync'}</span>
              </button>
            </div>

            {(() => {
              const activeList =
                quickOptionKind === 'categories'
                  ? cloudCustomCategories
                  : quickOptionKind === 'regions'
                  ? cloudCustomRegions
                  : cloudCustomValidities;
              if (activeList.length === 0) {
                return (
                  <p className="text-[11px] text-slate-500">
                    Abhi koi custom {quickOptionKind === 'categories' ? 'category' : quickOptionKind === 'regions' ? 'region' : 'validity'} add nahi ki gayi. Upar naam likh kar Add karein (kabhi delete nahi hota, sirf Rename ya Show/Hide hota hai).
                  </p>
                );
              }
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {activeList.map(opt => {
                    const isRenaming = renamingQuickOptionId === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                          opt.isHidden
                            ? 'bg-slate-50 border-dashed border-amber-300 text-slate-500'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        {isRenaming ? (
                          <div className="flex items-center gap-1 flex-1 min-w-0">
                            <input
                              type="text"
                              value={renameQuickOptionLabel}
                              onChange={e => setRenameQuickOptionLabel(e.target.value)}
                              maxLength={60}
                              className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveRenameQuickOption(opt.id)}
                              className="p-1 rounded-md bg-emerald-600 text-white cursor-pointer"
                              title="Save Rename"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingQuickOptionId(null)}
                              className="p-1 rounded-md bg-slate-200 text-slate-700 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-semibold truncate">
                              {opt.label}
                              {opt.isHidden && (
                                <span className="ml-1.5 text-[10px] font-bold text-amber-700">
                                  (Hidden)
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingQuickOptionId(opt.id);
                                  setRenameQuickOptionLabel(opt.label);
                                }}
                                className="p-1 rounded-md hover:bg-slate-200 text-slate-600 cursor-pointer"
                                title="Rename"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={savingQuickOption}
                                onClick={() => void handleToggleQuickOptionHidden(opt.id)}
                                className="p-1 rounded-md hover:bg-slate-200 text-amber-700 cursor-pointer"
                                title={opt.isHidden ? 'Show Option' : 'Hide Option'}
                              >
                                {opt.isHidden ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Empty State */}
      {filteredPackages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-800">
              {activeTotalCount === 0
                ? 'Abhi koi SIM package publish nahi kiya gaya'
                : 'Search ya filter ke mutabiq koi package nahi mila'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {activeTotalCount === 0
                ? canFillPackages
                  ? 'Aap "+ Add Package" button par click kar ke apna pehla mobile package add kar sakte hain.'
                  : 'Jab Super Admin ya ijazat-yafta Store Admins packages publish karein ge, tamam packages in templates mein yahan live nazar aayenge.'
                : 'Network, category ya search filter clear kar ke dobara check karein.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {activeTotalCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedNetworks([]);
                  setSelectedCategory('all');
                  setSelectedValidity('all');
                  setSearchQuery('');
                  setShowMyPackagesOnly(false);
                }}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            {canFillPackages && (
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Package</span>
              </button>
            )}
          </div>
        </div>
      ) : template === 'poster_cards' ? (
        /* ================= TEMPLATE 1: OFFER POSTER CARDS (SS 7 STYLE) ================= */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredPackages.map(item => {
            const netMeta = getSimNetworkMeta(item.network, allNetworks, item.network_label);
            const hero = getHeroHighlight(item, allCategories);
            const editable = canModifyRecord(item);
            const isHiddenPkg = !item.is_active;
            const codeCopyKey = `code_${item.id}`;
            const allowanceSpecs = getSimPackageAllowanceSpecs(item);

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border-2 overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md ${
                  isHiddenPkg ? 'opacity-75 border-dashed border-amber-300' : 'border-slate-200'
                }`}
              >
                <div>
                  {/* Colored Top Header Banner */}
                  <div
                    className="px-4 py-3 text-white text-center"
                    style={{ backgroundColor: netMeta.accentHex }}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider opacity-90 mb-0.5">
                      <span>{netMeta.shortLabel}</span>
                      <span>{item.validity_label}</span>
                    </div>
                    <h3 className="text-sm font-extrabold leading-snug break-words">
                      {item.package_name}
                    </h3>
                  </div>

                  {/* Hero Data / Offer Callout */}
                  <div className="px-4 pt-4 pb-3 text-center border-b border-slate-100">
                    <p
                      className="text-2xl font-black tracking-tight leading-tight break-words"
                      style={{ color: netMeta.accentHex }}
                    >
                      {hero.value}
                    </p>
                    <p className="text-[10px] font-bold tracking-widest uppercase text-slate-500 mt-0.5">
                      {hero.label}
                    </p>
                  </div>

                  {/* Checkmarked Labeled Benefits List */}
                  <div className="px-4 py-3 space-y-1.5 text-xs text-slate-700">
                    {allowanceSpecs.length > 0 ? (
                      allowanceSpecs.map(spec => (
                        <div key={spec.key} className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0 mt-0.5"
                            style={{ color: netMeta.accentHex }}
                          />
                          <span className="leading-snug break-words">
                            <span className="text-slate-500 font-semibold">{spec.label}:</span>{' '}
                            <span className="font-bold text-slate-900">{spec.value}</span>
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="flex items-start gap-2">
                        <CheckCircle2
                          className="w-3.5 h-3.5 shrink-0 mt-0.5"
                          style={{ color: netMeta.accentHex }}
                        />
                        <span className="font-semibold">
                          {getSimCategoryLabel(item.category, allCategories, item.category_label)}
                        </span>
                      </div>
                    )}

                    {item.region && item.region !== 'All Pakistan' && (
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{item.region}</span>
                      </div>
                    )}

                    {(item.status_code || item.unsubscribe_code) && (
                      <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 pt-1 text-[11px] text-slate-500 font-mono">
                        {item.status_code && <span>Check: {item.status_code}</span>}
                        {item.unsubscribe_code && <span>Unsub: {item.unsubscribe_code}</span>}
                      </div>
                    )}

                    {item.details_note && (
                      <p className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
                        {item.details_note}
                      </p>
                    )}
                  </div>
                </div>

                {/* Price Box + High-Contrast Dark Code Bar + Attribution */}
                <div className="px-3 pb-3 space-y-2">
                  {/* Bold Price Box */}
                  <div
                    className="rounded-xl px-3 py-2 text-center text-white"
                    style={{ backgroundColor: netMeta.accentHex }}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-90 block">
                      PRICE (INCL. TAX)
                    </span>
                    <span className="text-lg font-black font-mono tabular-nums leading-tight block">
                      Rs. {item.price_rs.toLocaleString()}
                    </span>
                    {item.load_required_rs !== undefined && (
                      <span className="text-[10px] font-mono opacity-90 block">
                        Load Required: Rs. {item.load_required_rs.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {/* Dark High-Contrast Code Bar with Copy & Share */}
                  <div className="rounded-xl bg-slate-900 text-white px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[9px] uppercase tracking-widest text-slate-400 font-bold block">
                        SUBSCRIBE CODE
                      </span>
                      <span className="font-mono text-sm font-black text-amber-300 truncate block">
                        {item.activation_code}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            codeCopyKey,
                            item.activation_code,
                            `Subscribe code "${item.activation_code}" copy ho gaya!`
                          )
                        }
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                        title="Copy Subscribe Code"
                      >
                        {copiedId === codeCopyKey ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSharePackage(item, netMeta)}
                        className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                        title="Share Card on WhatsApp"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Shop Attribution + Owner Edit/Hide */}
                  <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <div className="flex items-center gap-1 min-w-0">
                      {item.added_by_role === 'super_admin' ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      ) : (
                        <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span className="truncate font-semibold text-slate-700">
                        {item.added_by_shop_name}
                      </span>
                    </div>

                    {editable && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="p-1 rounded-md hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Edit Package"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={togglingVisibilityId === item.id}
                          onClick={() => void handleTogglePackageVisibility(item)}
                          className="p-1 rounded-md hover:bg-slate-100 text-amber-700 cursor-pointer"
                          title={isHiddenPkg ? 'Show Package' : 'Hide Package'}
                        >
                          {isHiddenPkg ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : template === 'compact_grid' ? (
        /* ================= TEMPLATE 2: COMPACT GRID TILES (SS 6 STYLE) ================= */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
          {filteredPackages.map(item => {
            const netMeta = getSimNetworkMeta(item.network, allNetworks, item.network_label);
            const hero = getHeroHighlight(item, allCategories);
            const editable = canModifyRecord(item);
            const isHiddenPkg = !item.is_active;
            const codeCopyKey = `grid_code_${item.id}`;
            const allowanceSpecs = getSimPackageAllowanceSpecs(item);

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md ${
                  isHiddenPkg ? 'border-dashed border-amber-300 opacity-75' : 'border-slate-200'
                }`}
              >
                {/* Top Colored Ribbon Strip */}
                <div
                  className="px-3.5 py-2 text-white flex items-center justify-between gap-2"
                  style={{ backgroundColor: netMeta.accentHex }}
                >
                  <span className="text-xs font-extrabold uppercase tracking-wide truncate">
                    {item.package_name}
                  </span>
                  <span className="text-[10px] font-bold bg-black/20 px-1.5 py-0.5 rounded shrink-0">
                    {netMeta.shortLabel}
                  </span>
                </div>

                {/* Centered Bold Offer Info */}
                <div className="px-4 py-3.5 text-center space-y-2 flex-1 flex flex-col justify-center">
                  <div>
                    <p className="text-2xl font-black text-slate-900 tracking-tight leading-none break-words">
                      {hero.value}
                    </p>
                    <p className="text-[10px] font-bold tracking-widest uppercase text-slate-500 mt-1">
                      {hero.label}
                    </p>
                  </div>

                  <div className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-600 mx-auto">
                    <Calendar className="w-3.5 h-3.5" style={{ color: netMeta.accentHex }} />
                    <span className="uppercase">{item.validity_label}</span>
                  </div>

                  {allowanceSpecs.length > 0 && (
                    <div className="grid grid-cols-2 gap-1.5 text-left pt-1">
                      {allowanceSpecs.map(spec => (
                        <div
                          key={spec.key}
                          className="rounded-lg bg-slate-50 border border-slate-100 px-2 py-1"
                        >
                          <span className="block text-[10px] font-semibold text-slate-500 leading-tight">
                            {spec.shortLabel}
                          </span>
                          <span className="block text-xs font-bold text-slate-900 leading-tight break-words">
                            {spec.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Bold Colored Price Pill + Code Strip */}
                  <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                    <span
                      className="px-3.5 py-1.5 rounded-lg text-white font-mono text-sm font-black tabular-nums"
                      style={{ backgroundColor: netMeta.accentHex }}
                    >
                      RS. {item.price_rs.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          codeCopyKey,
                          item.activation_code,
                          `Subscribe code "${item.activation_code}" copy ho gaya!`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 font-mono text-xs font-extrabold cursor-pointer"
                      title="Click to Copy Subscribe Code"
                    >
                      {copiedId === codeCopyKey ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Hash className="w-3 h-3" />
                      )}
                      <span>{item.activation_code}</span>
                    </button>
                  </div>
                </div>

                {/* Footer */}
                <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="truncate font-medium text-slate-600">
                    {item.added_by_shop_name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleSharePackage(item, netMeta)}
                      className="p-1 rounded-md hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                      title="Share Card on WhatsApp"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="p-1 rounded-md hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="Edit Package"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={togglingVisibilityId === item.id}
                          onClick={() => void handleTogglePackageVisibility(item)}
                          className="p-1 rounded-md hover:bg-slate-200 text-amber-700 cursor-pointer"
                          title={isHiddenPkg ? 'Show Package' : 'Hide Package'}
                        >
                          {isHiddenPkg ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ================= TEMPLATE 3: TELECOM RATE CHART TABLE (SS 2 & SS 5 STYLE) ================= */
        <div className="bg-white rounded-2xl border-2 overflow-hidden shadow-xs" style={{ borderColor: chartAccentHex }}>
          {/* Network-Branded Chart Title Banner */}
          <div
            className="px-4 py-3.5 sm:px-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            style={{ backgroundColor: chartAccentHex }}
          >
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-wide uppercase">
                {chartHeading}
              </h2>
              <p className="text-[11px] opacity-90">
                Saste se mehngay aur latest bundles · Qeemat aur subscribe code ek hi chart mein
              </p>
            </div>
            <span className="text-xs font-mono font-bold bg-black/20 px-3 py-1 rounded-lg self-start sm:self-auto">
              {filteredPackages.length} Offers
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[660px]">
              <thead>
                <tr className="bg-amber-400 text-slate-950 text-[11px] font-black uppercase tracking-wider">
                  <th className="px-4 py-2.5 border-b border-amber-500/40">Package / Bundle</th>
                  <th className="px-3 py-2.5 border-b border-amber-500/40 text-center">Validity</th>
                  <th className="px-3 py-2.5 border-b border-amber-500/40">Data / Minutes / SMS</th>
                  <th className="px-3 py-2.5 border-b border-amber-500/40 text-right">Price (Rs.)</th>
                  <th className="px-3 py-2.5 border-b border-amber-500/40 text-center">Subscribe Code</th>
                  <th className="px-3 py-2.5 border-b border-amber-500/40 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredPackages.map((item, idx) => {
                  const netMeta = getSimNetworkMeta(item.network, allNetworks, item.network_label);
                  const editable = canModifyRecord(item);
                  const isHiddenPkg = !item.is_active;
                  const codeCopyKey = `tbl_code_${item.id}`;
                  const allowanceSpecs = getSimPackageAllowanceSpecs(item);

                  return (
                    <tr
                      key={item.id}
                      className={`${
                        isHiddenPkg
                          ? 'bg-amber-50/50 opacity-75'
                          : idx % 2 === 1
                          ? 'bg-slate-50/70 hover:bg-slate-100/70'
                          : 'bg-white hover:bg-slate-50'
                      } transition-colors`}
                    >
                      <td className="px-4 py-3 align-middle">
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase">
                          <span style={{ color: netMeta.accentHex }}>{netMeta.shortLabel}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">
                            {getSimCategoryLabel(item.category, allCategories, item.category_label)}
                          </span>
                          {isHiddenPkg && <span className="text-amber-700">· HIDDEN</span>}
                        </div>
                        <p className="font-bold text-slate-900 text-xs sm:text-sm mt-0.5">
                          {item.package_name}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          By {item.added_by_shop_name}
                          {item.region && item.region !== 'All Pakistan' ? ` · ${item.region}` : ''}
                        </p>
                      </td>

                      <td className="px-3 py-3 text-center align-middle whitespace-nowrap font-bold text-slate-800">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{item.validity_label}</span>
                        </span>
                      </td>

                      <td className="px-3 py-3 align-middle text-slate-700 max-w-[280px]">
                        {allowanceSpecs.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {allowanceSpecs.map(spec => (
                              <span
                                key={spec.key}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px]"
                              >
                                <span className="text-slate-500 font-semibold">
                                  {spec.shortLabel}:
                                </span>
                                <span className="font-bold">{spec.value}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {item.details_note && (
                          <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                            {item.details_note}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right align-middle whitespace-nowrap font-mono tabular-nums">
                        <span
                          className="text-sm font-black block"
                          style={{ color: netMeta.accentHex }}
                        >
                          Rs. {item.price_rs.toLocaleString()}
                        </span>
                        {item.load_required_rs !== undefined && (
                          <span className="text-[10px] text-slate-500 block">
                            Load Rs. {item.load_required_rs.toLocaleString()}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              codeCopyKey,
                              item.activation_code,
                              `Subscribe code "${item.activation_code}" copy ho gaya!`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 font-mono text-xs font-extrabold cursor-pointer"
                          title="Click to Copy Subscribe Code"
                        >
                          {copiedId === codeCopyKey ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                          <span>{item.activation_code}</span>
                        </button>
                        {item.status_code && (
                          <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                            Check: {item.status_code}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right align-middle whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleSharePackage(item, netMeta)}
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
                            title="Share Card on WhatsApp"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>

                          {editable && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(item)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title="Edit Package"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={togglingVisibilityId === item.id}
                                onClick={() => void handleTogglePackageVisibility(item)}
                                className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                                title={isHiddenPkg ? 'Show Package' : 'Hide Package'}
                              >
                                {isHiddenPkg ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 text-center">
            Qeemat aur dastiyabi SIM / ilaqay ke mutabiq tabdeel ho sakti hai — subscribe karne se pehle tasdeeq karein.
          </div>
        </div>
      )}

      {/* ================= STORE ADMIN ADD / EDIT PACKAGE MODAL ================= */}
      {editorModalOpen && canFillPackages && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white text-slate-900 w-full max-w-2xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingRecord ? 'Edit Mobile Package' : 'Add New Mobile Package'}
                </h2>
                <p className="text-xs text-slate-500">
                  Aap ka Shop Name aur Admin Name khud-ba-khud credit ke sath save hoga.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditorModalOpen(false);
                  setEditingRecord(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              <SimPackageEditorPanel
                contributor={contributor}
                packages={packages}
                editingRecord={editingRecord}
                cloudCustomNetworks={cloudCustomNetworks}
                localCustomNetworks={localCustomNetworks}
                onCloudNetworksChange={setCloudCustomNetworks}
                onLocalNetworksChange={setLocalCustomNetworks}
                compactModal={true}
                onCancelEdit={() => {
                  setEditorModalOpen(false);
                  setEditingRecord(null);
                }}
                onSaved={(record, nextList, syncedCloud, isEdit) => {
                  setPackages(nextList);
                  setEditorModalOpen(false);
                  setEditingRecord(null);
                  setFeedback({
                    ok: syncedCloud,
                    text: syncedCloud
                      ? isEdit
                        ? `Package "${record.package_name}" update aur sync ho gaya hai!`
                        : `Package "${record.package_name}" publish ho gaya hai — "${record.added_by_shop_name}" ke credit ke sath!`
                      : `Package "${record.package_name}" locally save ho gaya hai.`
                  });
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ================= BRANDED SHARE CARD PREVIEW MODAL ================= */}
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
