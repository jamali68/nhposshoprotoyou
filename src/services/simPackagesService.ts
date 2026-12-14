/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { limit } from 'firebase/firestore';
import { auth, collection, db, doc, getDocs, query, setDoc, where } from '../firebase';
import { handleFirestoreError, OperationType } from '../firestoreErrorHandler';
import type { ShopProfile, User } from '../types/pos';
import { superAdminService } from '../superadmin/superAdminService';

export const SIM_PACKAGES_COLLECTION = 'sim_packages';
export const SIM_PACKAGES_UPDATED_EVENT = 'taj_sim_packages_updated';
const LOCAL_SIM_PACKAGES_CACHE_KEY = 'taj_sim_packages_cache_v1';
const LOCAL_CUSTOM_NETWORKS_KEY = 'taj_custom_sim_networks_local_v1';
const MAX_FETCH_PACKAGES = 250;

export type BuiltInSimNetworkId = 'jazz' | 'zong' | 'telenor' | 'ufone' | 'scom' | 'onic';
export type SimNetworkId = BuiltInSimNetworkId | (string & {});

export interface CustomSimNetwork {
  id: string;
  label: string;
  shortLabel: string;
  accentHex: string;
  isHidden?: boolean;
}

export const CUSTOM_NETWORK_COLOR_PRESETS: Array<{ hex: string; name: string }> = [
  { hex: '#0D9488', name: 'Teal' },
  { hex: '#2563EB', name: 'Blue' },
  { hex: '#E11D48', name: 'Rose' },
  { hex: '#D97706', name: 'Amber' },
  { hex: '#7C3AED', name: 'Purple' },
  { hex: '#334155', name: 'Slate' }
];

export type SimPackageCategory =
  | 'hybrid'
  | 'internet'
  | 'call'
  | 'sms'
  | 'social'
  | 'special';

export type SimPackageContributorRole = 'super_admin' | 'shop_admin';

export interface SimPackageRecord {
  id: string;
  network: SimNetworkId;
  network_label?: string;
  category: SimPackageCategory;
  package_name: string;
  price_rs: number;
  load_required_rs?: number;
  validity_label: string;
  activation_code: string;
  status_code?: string;
  unsubscribe_code?: string;
  data_allowance?: string;
  on_net_mins?: string;
  off_net_mins?: string;
  sms_allowance?: string;
  region?: string;
  details_note?: string;
  is_active: boolean;
  // Auto-fetched attribution (always recorded automatically for credit & encouragement)
  added_by_role: SimPackageContributorRole;
  added_by_name: string;
  added_by_shop_name: string;
  added_by_shop_id: string;
  added_by_uid?: string;
  added_by_city?: string;
  created_at: string;
  updated_at: string;
}

export interface SimNetworkMeta {
  id: SimNetworkId;
  label: string;
  shortLabel: string;
  accentHex: string;
  activeBg: string;
  activeText: string;
  borderClass: string;
  subtleBg: string;
  isCustom?: boolean;
  isHidden?: boolean;
}

export const SIM_NETWORKS: SimNetworkMeta[] = [
  {
    id: 'jazz',
    label: 'Jazz / Warid',
    shortLabel: 'Jazz',
    accentHex: '#DC2626',
    activeBg: 'bg-red-600',
    activeText: 'text-white',
    borderClass: 'border-red-600',
    subtleBg: 'bg-red-50 text-red-700'
  },
  {
    id: 'zong',
    label: 'Zong 4G',
    shortLabel: 'Zong',
    accentHex: '#059669',
    activeBg: 'bg-emerald-600',
    activeText: 'text-white',
    borderClass: 'border-emerald-600',
    subtleBg: 'bg-emerald-50 text-emerald-700'
  },
  {
    id: 'telenor',
    label: 'Telenor',
    shortLabel: 'Telenor',
    accentHex: '#0284C7',
    activeBg: 'bg-sky-600',
    activeText: 'text-white',
    borderClass: 'border-sky-600',
    subtleBg: 'bg-sky-50 text-sky-700'
  },
  {
    id: 'ufone',
    label: 'Ufone',
    shortLabel: 'Ufone',
    accentHex: '#EA580C',
    activeBg: 'bg-orange-600',
    activeText: 'text-white',
    borderClass: 'border-orange-600',
    subtleBg: 'bg-orange-50 text-orange-700'
  },
  {
    id: 'scom',
    label: 'SCOM / SCO',
    shortLabel: 'SCOM',
    accentHex: '#4F46E5',
    activeBg: 'bg-indigo-600',
    activeText: 'text-white',
    borderClass: 'border-indigo-600',
    subtleBg: 'bg-indigo-50 text-indigo-700'
  },
  {
    id: 'onic',
    label: 'Onic',
    shortLabel: 'Onic',
    accentHex: '#7C3AED',
    activeBg: 'bg-violet-600',
    activeText: 'text-white',
    borderClass: 'border-violet-600',
    subtleBg: 'bg-violet-50 text-violet-700'
  }
];

export const SIM_PACKAGE_CATEGORIES: Array<{ id: SimPackageCategory; label: string }> = [
  { id: 'hybrid', label: 'All-in-One / Hybrid' },
  { id: 'internet', label: 'Internet / Data' },
  { id: 'call', label: 'Call Package' },
  { id: 'sms', label: 'SMS Package' },
  { id: 'social', label: 'Social (WhatsApp/FB/YT)' },
  { id: 'special', label: 'Sim Lagao / Special' }
];

export const SIM_VALIDITY_PRESETS: string[] = [
  '1 Hour',
  '2 Hours',
  '3 Hours',
  '6 Hours',
  '12 Hours',
  '24 Hours (1 Day)',
  '3 Days',
  '7 Days (Weekly)',
  '10 Days',
  '15 Days',
  '30 Days (Monthly)',
  '90 Days (3 Months)',
  '100 Days',
  '180 Days (6 Months)',
  '365 Days (1 Year)'
];

export const SIM_REGION_PRESETS: string[] = [
  'All Pakistan',
  'Punjab',
  'Sindh',
  'KPK',
  'Balochistan',
  'Islamabad / AJK / GB',
  'Selected Cities Only'
];

export function buildCustomNetworkId(rawName: string): string {
  const slug = String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
  if (slug.length >= 2) return slug;
  return `net_${Date.now().toString(36).slice(-5)}`;
}

export function sanitizeCustomSimNetworks(raw: unknown): CustomSimNetwork[] {
  if (!Array.isArray(raw)) return [];
  const builtInIds = new Set(SIM_NETWORKS.map(n => n.id));
  const seen = new Set<string>();
  const out: CustomSimNetwork[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = String(obj.label || obj.shortLabel || '').trim().slice(0, 48);
    if (!label) continue;
    const id = buildCustomNetworkId(String(obj.id || label));
    if (builtInIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    const shortLabel = String(obj.shortLabel || label).trim().slice(0, 20) || label.slice(0, 20);
    const rawHex = String(obj.accentHex || '').trim();
    const accentHex = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex : '#0D9488';
    const isHidden = obj.isHidden === true;
    out.push({ id, label, shortLabel, accentHex, ...(isHidden ? { isHidden: true } : {}) });
    if (out.length >= 40) break;
  }
  return out;
}

export function getLocalCustomSimNetworks(): CustomSimNetwork[] {
  try {
    const raw = localStorage.getItem(LOCAL_CUSTOM_NETWORKS_KEY);
    if (!raw) return [];
    return sanitizeCustomSimNetworks(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveLocalCustomSimNetworks(list: CustomSimNetwork[]): void {
  try {
    localStorage.setItem(LOCAL_CUSTOM_NETWORKS_KEY, JSON.stringify(sanitizeCustomSimNetworks(list)));
  } catch {}
}

export function getAllSimNetworks(
  cloudCustomNetworks?: CustomSimNetwork[],
  localCustomNetworks?: CustomSimNetwork[],
  existingPackages?: SimPackageRecord[]
): SimNetworkMeta[] {
  const merged: SimNetworkMeta[] = [...SIM_NETWORKS];
  const seen = new Set<string>(SIM_NETWORKS.map(n => n.id));

  const appendCustom = (net: CustomSimNetwork) => {
    if (seen.has(net.id)) return;
    seen.add(net.id);
    merged.push({
      id: net.id,
      label: net.label,
      shortLabel: net.shortLabel,
      accentHex: net.accentHex,
      activeBg: 'bg-slate-900',
      activeText: 'text-white',
      borderClass: 'border-slate-900',
      subtleBg: 'bg-slate-100 text-slate-800',
      isCustom: true,
      isHidden: Boolean(net.isHidden)
    });
  };

  sanitizeCustomSimNetworks(cloudCustomNetworks || []).forEach(appendCustom);
  sanitizeCustomSimNetworks(localCustomNetworks || []).forEach(appendCustom);

  (existingPackages || []).forEach(pkg => {
    const id = String(pkg.network || '').trim().toLowerCase();
    if (!id || seen.has(id)) return;
    const label =
      (pkg.network_label || '').trim() ||
      id.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    appendCustom({
      id,
      label: label.slice(0, 48),
      shortLabel: label.slice(0, 20),
      accentHex: '#0D9488'
    });
  });

  return merged;
}

export function getSimNetworkMeta(
  network: string,
  allNetworks?: SimNetworkMeta[],
  fallbackLabel?: string
): SimNetworkMeta {
  const id = String(network || '').trim().toLowerCase();
  const pool = allNetworks && allNetworks.length > 0 ? allNetworks : SIM_NETWORKS;
  const found = pool.find(n => n.id === id);
  if (found) return found;

  const cleanLabel =
    (fallbackLabel || '').trim() ||
    (id ? id.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Custom Network');
  return {
    id: id || 'custom',
    label: cleanLabel.slice(0, 48),
    shortLabel: cleanLabel.slice(0, 20),
    accentHex: '#0D9488',
    activeBg: 'bg-slate-900',
    activeText: 'text-white',
    borderClass: 'border-slate-900',
    subtleBg: 'bg-slate-100 text-slate-800',
    isCustom: true
  };
}

export function getSimCategoryLabel(category: string): string {
  return SIM_PACKAGE_CATEGORIES.find(c => c.id === category)?.label || 'All-in-One / Hybrid';
}

/**
 * Automatically extracts immutable contributor attribution from the active signed-in user & shop.
 * - Super Admin -> role: 'super_admin', name: Super Admin name, shop: 'NH POS Official'
 * - Shop Admin  -> role: 'shop_admin', name: Shop Owner / Admin Name, shop: Shop Name (+ optional city)
 */
export function resolvePackageContributorInfo(
  currentUser: User | null | undefined,
  currentShop: ShopProfile | null | undefined
): {
  role: SimPackageContributorRole;
  name: string;
  shopName: string;
  shopId: string;
  city: string;
  isSuperAdmin: boolean;
  isShopAdmin: boolean;
} {
  const normalizedRole = (currentUser?.role || '').trim().toLowerCase();
  const isSuperAdmin = Boolean(
    normalizedRole === 'super_admin' && superAdminService.isMasterAdminEmail(currentUser?.email)
  );
  const isShopAdmin = Boolean(
    !isSuperAdmin &&
      currentUser &&
      (currentUser.isGoogleUser || normalizedRole === 'admin' || normalizedRole === 'super_admin')
  );

  if (isSuperAdmin) {
    const saName = (currentUser?.name || currentShop?.owner_name || 'Super Admin').trim().slice(0, 120) || 'Super Admin';
    return {
      role: 'super_admin',
      name: saName,
      shopName: 'NH POS Official',
      shopId: 'super_admin_official',
      city: '',
      isSuperAdmin: true,
      isShopAdmin: false
    };
  }

  const ownerName = (
    currentShop?.owner_name ||
    currentUser?.name ||
    currentUser?.username ||
    'Shop Admin'
  )
    .trim()
    .slice(0, 120) || 'Shop Admin';

  const shopName = (
    currentShop?.shop_name ||
    currentUser?.shopName ||
    'Verified Shop'
  )
    .trim()
    .slice(0, 160) || 'Verified Shop';

  const shopId = (currentShop?.id || currentUser?.shopId || '').trim().slice(0, 128);
  const city = (currentShop?.city || currentShop?.district || '').trim().slice(0, 80);

  return {
    role: 'shop_admin',
    name: ownerName,
    shopName,
    shopId,
    city,
    isSuperAdmin: false,
    isShopAdmin
  };
}

function sanitizeOptionalString(val: unknown, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim().slice(0, maxLen);
  return s ? s : undefined;
}

export function normalizeSimPackageRecord(raw: unknown): SimPackageRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const id = String(obj.id || '').trim().slice(0, 128);
  const packageName = String(obj.package_name || '').trim().slice(0, 140);
  const validityLabel = String(obj.validity_label || '').trim().slice(0, 60);
  const activationCode = String(obj.activation_code || '').trim().slice(0, 80);

  if (!id || !packageName || !validityLabel || !activationCode) return null;

  const rawNetwork = String(obj.network || 'jazz')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const network: SimNetworkId = rawNetwork.length >= 2 ? rawNetwork : 'jazz';
  const network_label = sanitizeOptionalString(obj.network_label, 60);

  const rawCategory = String(obj.category || 'hybrid').trim().toLowerCase();
  const category: SimPackageCategory = ['hybrid', 'internet', 'call', 'sms', 'social', 'special'].includes(
    rawCategory
  )
    ? (rawCategory as SimPackageCategory)
    : 'hybrid';

  const priceNum = Number(obj.price_rs);
  const price_rs = Number.isFinite(priceNum) && priceNum >= 0 ? Math.min(1_000_000, Math.round(priceNum * 100) / 100) : 0;

  const loadNum = obj.load_required_rs !== undefined && obj.load_required_rs !== null && obj.load_required_rs !== ''
    ? Number(obj.load_required_rs)
    : NaN;
  const load_required_rs =
    Number.isFinite(loadNum) && loadNum >= 0
      ? Math.min(1_000_000, Math.round(loadNum * 100) / 100)
      : undefined;

  const added_by_role: SimPackageContributorRole =
    String(obj.added_by_role || '').trim().toLowerCase() === 'super_admin'
      ? 'super_admin'
      : 'shop_admin';
  const added_by_name = String(obj.added_by_name || (added_by_role === 'super_admin' ? 'Super Admin' : 'Shop Admin'))
    .trim()
    .slice(0, 120) || 'Admin';
  const added_by_shop_name = String(
    obj.added_by_shop_name || (added_by_role === 'super_admin' ? 'NH POS Official' : 'Verified Shop')
  )
    .trim()
    .slice(0, 160) || 'Verified Shop';
  const added_by_shop_id = String(obj.added_by_shop_id || (added_by_role === 'super_admin' ? 'super_admin_official' : ''))
    .trim()
    .slice(0, 128);

  const nowIso = new Date().toISOString();
  const record: SimPackageRecord = {
    id,
    network,
    ...(network_label ? { network_label } : {}),
    category,
    package_name: packageName,
    price_rs,
    validity_label: validityLabel,
    activation_code: activationCode,
    is_active: obj.is_active !== false,
    added_by_role,
    added_by_name,
    added_by_shop_name,
    added_by_shop_id: added_by_shop_id || 'shop',
    created_at: String(obj.created_at || nowIso).slice(0, 64),
    updated_at: String(obj.updated_at || nowIso).slice(0, 64)
  };

  if (load_required_rs !== undefined) record.load_required_rs = load_required_rs;
  const status_code = sanitizeOptionalString(obj.status_code, 80);
  if (status_code) record.status_code = status_code;
  const unsubscribe_code = sanitizeOptionalString(obj.unsubscribe_code, 80);
  if (unsubscribe_code) record.unsubscribe_code = unsubscribe_code;
  const data_allowance = sanitizeOptionalString(obj.data_allowance, 100);
  if (data_allowance) record.data_allowance = data_allowance;
  const on_net_mins = sanitizeOptionalString(obj.on_net_mins, 80);
  if (on_net_mins) record.on_net_mins = on_net_mins;
  const off_net_mins = sanitizeOptionalString(obj.off_net_mins, 80);
  if (off_net_mins) record.off_net_mins = off_net_mins;
  const sms_allowance = sanitizeOptionalString(obj.sms_allowance, 80);
  if (sms_allowance) record.sms_allowance = sms_allowance;
  const region = sanitizeOptionalString(obj.region, 80);
  if (region) record.region = region;
  const details_note = sanitizeOptionalString(obj.details_note, 600);
  if (details_note) record.details_note = details_note;
  const added_by_uid = sanitizeOptionalString(obj.added_by_uid, 128);
  if (added_by_uid) record.added_by_uid = added_by_uid;
  const added_by_city = sanitizeOptionalString(obj.added_by_city, 80);
  if (added_by_city) record.added_by_city = added_by_city;

  return record;
}

function sortPackagesNewestFirst(items: SimPackageRecord[]): SimPackageRecord[] {
  return [...items].sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at));
}

export function getCachedSimPackages(): SimPackageRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_SIM_PACKAGES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortPackagesNewestFirst(
      parsed
        .map(item => normalizeSimPackageRecord(item))
        .filter((x): x is SimPackageRecord => x !== null)
    );
  } catch {
    return [];
  }
}

function saveCachedSimPackages(items: SimPackageRecord[]): void {
  const sorted = sortPackagesNewestFirst(items);
  try {
    localStorage.setItem(LOCAL_SIM_PACKAGES_CACHE_KEY, JSON.stringify(sorted));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SIM_PACKAGES_UPDATED_EVENT, { detail: sorted }));
    }
  } catch {}
}

/**
 * Fetch SIM packages from Cloud Firestore (one-time bounded query, zero composite index needed).
 * - Super Admin sees all active + hidden packages.
 * - Signed-in Shop Admins also fetch their own packages (including hidden ones) so they can Show/Hide anytime.
 */
export async function fetchSimPackagesFromCloud(isSuperAdmin: boolean): Promise<SimPackageRecord[]> {
  const cached = getCachedSimPackages();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return cached;
  }

  try {
    const byId = new Map<string, SimPackageRecord>();

    if (isSuperAdmin) {
      const snap = await getDocs(
        query(collection(db, SIM_PACKAGES_COLLECTION), limit(MAX_FETCH_PACKAGES))
      );
      snap.forEach(docSnap => {
        const normalized = normalizeSimPackageRecord({ id: docSnap.id, ...docSnap.data() });
        if (normalized) byId.set(normalized.id, normalized);
      });
    } else {
      const activeSnap = await getDocs(
        query(
          collection(db, SIM_PACKAGES_COLLECTION),
          where('is_active', '==', true),
          limit(MAX_FETCH_PACKAGES)
        )
      );
      activeSnap.forEach(docSnap => {
        const normalized = normalizeSimPackageRecord({ id: docSnap.id, ...docSnap.data() });
        if (normalized) byId.set(normalized.id, normalized);
      });

      // Also fetch this Google-signed-in Shop Admin's own hidden packages so they can un-hide anytime
      const currentUid = auth.currentUser?.uid;
      if (currentUid) {
        try {
          const ownSnap = await getDocs(
            query(
              collection(db, SIM_PACKAGES_COLLECTION),
              where('added_by_uid', '==', currentUid),
              limit(120)
            )
          );
          ownSnap.forEach(docSnap => {
            const normalized = normalizeSimPackageRecord({ id: docSnap.id, ...docSnap.data() });
            if (normalized) byId.set(normalized.id, normalized);
          });
        } catch {
          // Non-blocking fallback
        }
      }

      // Preserve any locally hidden packages authored by this device when using legacy non-Firebase auth
      cached.forEach(localItem => {
        if (!localItem.is_active && !byId.has(localItem.id)) {
          byId.set(localItem.id, localItem);
        }
      });
    }

    const sorted = sortPackagesNewestFirst(Array.from(byId.values()));
    saveCachedSimPackages(sorted);
    return sorted;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, SIM_PACKAGES_COLLECTION);
    return cached;
  }
}

/**
 * Save (create or update) a SIM Package document to Firestore and local cache.
 */
export async function saveSimPackage(
  record: SimPackageRecord
): Promise<{ ok: boolean; syncedCloud: boolean; error?: string; record: SimPackageRecord }> {
  const uid = auth.currentUser?.uid;
  const withUid: SimPackageRecord =
    !record.added_by_uid && uid ? { ...record, added_by_uid: uid } : record;
  const normalized = normalizeSimPackageRecord(withUid);
  if (!normalized) {
    return {
      ok: false,
      syncedCloud: false,
      error: 'Please fill all required package fields (Network, Name, Price, Validity, and Activation Code).',
      record
    };
  }

  // Update local cache optimistically
  const prev = getCachedSimPackages();
  const nextLocal = sortPackagesNewestFirst([
    normalized,
    ...prev.filter(item => item.id !== normalized.id)
  ]);
  saveCachedSimPackages(nextLocal);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: true,
      syncedCloud: false,
      error: 'Saved locally (offline). Reconnect to sync to Cloud.',
      record: normalized
    };
  }

  try {
    await setDoc(doc(db, SIM_PACKAGES_COLLECTION, normalized.id), normalized);
    return { ok: true, syncedCloud: true, record: normalized };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${SIM_PACKAGES_COLLECTION}/${normalized.id}`);
    const errMsg = err instanceof Error ? err.message : String(err);
    const isPermDenied = errMsg.toLowerCase().includes('permission');
    if (isPermDenied) {
      // Roll back optimistic local cache if server rejected permission
      saveCachedSimPackages(prev);
      return {
        ok: false,
        syncedCloud: false,
        error: 'Permission denied by server. Make sure Super Admin has allowed Shop Admins to add packages.',
        record: normalized
      };
    }
    return {
      ok: true,
      syncedCloud: false,
      error: 'Saved locally, but cloud sync encountered a temporary issue.',
      record: normalized
    };
  }
}
