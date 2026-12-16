/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { collection, deleteDoc, doc, getDocs, query, setDoc, auth, db } from '../firebase';
import { limit, orderBy } from 'firebase/firestore';
import { PlatformModuleControlConfig, ShopPackageType, TenantShopInfo } from './types';
import { superAdminService } from './superAdminService';
import { ShopUsageReportRow } from '../utils/usageTracker';

export type SaPaymentMethod = 'jazzcash' | 'easypaisa' | 'bank' | 'cash';

export interface SaSubscriptionPayment {
  id: string;
  receipt_no: string;
  shop_id: string;
  shop_name: string;
  owner_name: string;
  phone?: string;
  package_type: ShopPackageType;
  amount_pkr: number;
  payment_method: SaPaymentMethod;
  reference_no?: string;
  duration_label: string;
  paid_date: string;
  valid_until?: string;
  note?: string;
  created_by: string;
  created_at: string;
}

export type StoreHealthTier = 'healthy' | 'moderate' | 'at_risk';

export interface StoreHealthReport {
  shop: TenantShopInfo;
  score: number;
  tier: StoreHealthTier;
  reasons: string[];
  packageType: ShopPackageType;
  daysSinceLastSeen: number | null;
  requests24h: number;
  fbReads24h: number;
  fbWrites24h: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
  remainingDays: number | null;
  enabledModulesCount: number;
  usedModulesList: string[];
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || false
    },
    operationType,
    path
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const COLLECTION = 'sa_subscription_payments';
const CACHE_KEY = 'nh_sa_sub_payments_v1';

export function formatSaWhatsAppNumber(phone?: string): string {
  const raw = String(phone || '').replace(/[^0-9]/g, '');
  if (!raw) return '';
  if (raw.startsWith('0092')) return raw.slice(2);
  if (raw.startsWith('92')) return raw;
  if (raw.startsWith('0') && raw.length === 11) return `92${raw.slice(1)}`;
  if (raw.startsWith('3') && raw.length === 10) return `92${raw}`;
  return raw.length >= 10 ? raw : '';
}

export function getCachedSaSubscriptionPayments(): SaSubscriptionPayment[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SaSubscriptionPayment[]) : [];
  } catch {
    return [];
  }
}

function saveCachedSaSubscriptionPayments(items: SaSubscriptionPayment[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchSaSubscriptionPayments(): Promise<SaSubscriptionPayment[]> {
  try {
    const q = query(collection(db, COLLECTION), orderBy('created_at', 'desc'), limit(200));
    const snap = await getDocs(q);
    const list: SaSubscriptionPayment[] = [];
    snap.forEach(docSnap => {
      const data = docSnap.data() as SaSubscriptionPayment;
      if (data && data.id && data.shop_id) {
        list.push(data);
      }
    });
    saveCachedSaSubscriptionPayments(list);
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTION);
    return getCachedSaSubscriptionPayments();
  }
}

export interface RecordSaSubscriptionPaymentInput {
  shop: TenantShopInfo;
  package_type: ShopPackageType;
  amount_pkr: number;
  payment_method: SaPaymentMethod;
  reference_no?: string;
  duration_label: string;
  paid_date: string;
  valid_until?: string;
  note?: string;
  created_by: string;
}

function generateReceiptNumber(paidDate: string): string {
  const datePart = (paidDate || '').replace(/[^0-9]/g, '').slice(0, 8) || '20260101';
  const randPart = String(Math.floor(1000 + Math.random() * 9000));
  return `NH-${datePart}-${randPart}`;
}

export async function recordSaSubscriptionPayment(
  input: RecordSaSubscriptionPaymentInput
): Promise<SaSubscriptionPayment> {
  const nowIso = new Date().toISOString();
  const cleanId = `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`.replace(
    /[^a-zA-Z0-9._@-]/g,
    ''
  );
  const receiptNo = generateReceiptNumber(input.paid_date);

  const payload: SaSubscriptionPayment = {
    id: cleanId,
    receipt_no: receiptNo,
    shop_id: String(input.shop.id).slice(0, 128),
    shop_name: String(input.shop.shop_name || 'Shop').trim().slice(0, 200),
    owner_name: String(input.shop.owner_name || 'Owner').trim().slice(0, 160),
    ...(input.shop.phone?.trim() ? { phone: input.shop.phone.trim().slice(0, 48) } : {}),
    package_type: input.package_type,
    amount_pkr: Math.max(0, Math.round(Number(input.amount_pkr) || 0)),
    payment_method: input.payment_method,
    ...(input.reference_no?.trim() ? { reference_no: input.reference_no.trim().slice(0, 80) } : {}),
    duration_label: String(input.duration_label || '1 Month').trim().slice(0, 60),
    paid_date: String(input.paid_date || nowIso.slice(0, 10)).slice(0, 32),
    ...(input.valid_until?.trim() ? { valid_until: input.valid_until.trim().slice(0, 32) } : {}),
    ...(input.note?.trim() ? { note: input.note.trim().slice(0, 400) } : {}),
    created_by: String(input.created_by || 'super_admin').trim().slice(0, 160),
    created_at: nowIso
  };

  try {
    await setDoc(doc(db, COLLECTION, payload.id), payload);
    const cached = getCachedSaSubscriptionPayments().filter(p => p.id !== payload.id);
    saveCachedSaSubscriptionPayments([payload, ...cached]);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COLLECTION}/${payload.id}`);
    throw err;
  }
}

export async function deleteSaSubscriptionPayment(paymentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLLECTION, paymentId));
    const updated = getCachedSaSubscriptionPayments().filter(p => p.id !== paymentId);
    saveCachedSaSubscriptionPayments(updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTION}/${paymentId}`);
  }
}

export function formatPaymentMethodLabel(method: SaPaymentMethod): string {
  switch (method) {
    case 'jazzcash':
      return 'JazzCash';
    case 'easypaisa':
      return 'EasyPaisa';
    case 'bank':
      return 'Bank Transfer';
    case 'cash':
      return 'Cash';
    default:
      return method;
  }
}

export function buildPaymentWhatsAppReceiptText(payment: SaSubscriptionPayment): string {
  const lines = [
    `*NH POS Shop — Payment Receipt*`,
    `Receipt #: ${payment.receipt_no}`,
    `Store: ${payment.shop_name}`,
    `Owner: ${payment.owner_name}`,
    `Package: ${payment.package_type.toUpperCase()} (${payment.duration_label})`,
    `Amount Paid: Rs. ${payment.amount_pkr.toLocaleString()}`,
    `Method: ${formatPaymentMethodLabel(payment.payment_method)}${
      payment.reference_no ? ` (Ref: ${payment.reference_no})` : ''
    }`,
    `Paid Date: ${payment.paid_date}`,
    ...(payment.valid_until ? [`Valid Until: ${payment.valid_until}`] : []),
    ...(payment.note ? [`Note: ${payment.note}`] : []),
    ``,
    `Shukriya! Aap ka package active/verified hai. Koi madad chahiye ho to reply karein.`
  ];
  return lines.join('\n');
}

export function buildPaymentWhatsAppReceiptUrl(payment: SaSubscriptionPayment): string | null {
  const waPhone = formatSaWhatsAppNumber(payment.phone);
  if (!waPhone) return null;
  const text = buildPaymentWhatsAppReceiptText(payment);
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

export function computeStoreHealthScore(
  shop: TenantShopInfo,
  usageRow: ShopUsageReportRow | undefined,
  moduleConfig: PlatformModuleControlConfig
): StoreHealthReport {
  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const sub = superAdminService.getShopPackageSubscriptionStatus(shop.id);
  const effectivePkg = sub.effectivePackageType || shop.package_type || 'free';
  const configuredPkg = sub.configuredPackageType || shop.package_type || 'free';

  const lastActivityMs = shop.last_activity ? new Date(shop.last_activity).getTime() : 0;
  const lastSyncMs = typeof shop.last_data_sync_at === 'number' ? shop.last_data_sync_at : 0;
  const bestSeenMs = Math.max(
    Number.isFinite(lastActivityMs) ? lastActivityMs : 0,
    Number.isFinite(lastSyncMs) ? lastSyncMs : 0
  );
  const daysSinceLastSeen =
    bestSeenMs > 0 ? Math.max(0, Math.floor((nowMs - bestSeenMs) / dayMs)) : null;

  const requests24h = usageRow?.last24h?.netlifyTotalRequests || 0;
  const fbReads24h = usageRow?.daily?.firebaseReads || 0;
  const fbWrites24h =
    (usageRow?.daily?.firebaseWrites || 0) + (usageRow?.daily?.firebaseDeletes || 0);
  const hasTodayTraffic = requests24h > 0 || fbReads24h > 0 || fbWrites24h > 0;

  // Determine enabled & actually-used modules
  const shopOverrideMap = moduleConfig.shopOverrides?.[shop.id] || {};
  const globalMap = moduleConfig.globalModules || {};
  const allKeys = new Set([...Object.keys(globalMap), ...Object.keys(shopOverrideMap)]);
  let enabledModulesCount = 0;
  allKeys.forEach(k => {
    const val = k in shopOverrideMap ? shopOverrideMap[k] : globalMap[k];
    if (val !== false) enabledModulesCount += 1;
  });

  const usedModulesList: string[] = [];
  const moduleHits = shop.usage_activity_summary?.top_modules;
  if (moduleHits && typeof moduleHits === 'object') {
    Object.entries(moduleHits)
      .sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0))
      .forEach(([modKey, hits]) => {
        if (Number(hits) > 0) usedModulesList.push(modKey);
      });
  }

  let score = 0;
  const reasons: string[] = [];

  if (!shop.is_active) {
    reasons.push('Account Locked');
    return {
      shop,
      score: 15,
      tier: 'at_risk',
      reasons,
      packageType: configuredPkg,
      daysSinceLastSeen,
      requests24h,
      fbReads24h,
      fbWrites24h,
      isExpired: sub.isExpired,
      isExpiringSoon: sub.isExpiringSoon,
      remainingDays: sub.remainingDays,
      enabledModulesCount,
      usedModulesList
    };
  }

  // 1. Account active (+25)
  score += 25;

  // 2. Recency (+30)
  if (hasTodayTraffic || (daysSinceLastSeen !== null && daysSinceLastSeen <= 1)) {
    score += 30;
    reasons.push('Active today');
  } else if (daysSinceLastSeen !== null && daysSinceLastSeen <= 3) {
    score += 22;
    reasons.push(`Seen ${daysSinceLastSeen}d ago`);
  } else if (daysSinceLastSeen !== null && daysSinceLastSeen <= 7) {
    score += 14;
    reasons.push(`Idle ${daysSinceLastSeen}d`);
  } else if (daysSinceLastSeen !== null && daysSinceLastSeen <= 14) {
    score += 6;
    reasons.push(`Sleeping ${daysSinceLastSeen}d`);
  } else {
    reasons.push(daysSinceLastSeen === null ? 'No recent sync logged' : `Dormant ${daysSinceLastSeen}d`);
  }

  // 3. Usage Depth (+20)
  const txCount = shop.total_transactions || 0;
  const createdMs = shop.created_at ? new Date(shop.created_at).getTime() : 0;
  const isNewUnder7d = createdMs > 0 && nowMs - createdMs <= 7 * dayMs;
  if (txCount >= 20 || requests24h >= 50 || usedModulesList.length >= 3) {
    score += 20;
  } else if (txCount > 0 || hasTodayTraffic || usedModulesList.length > 0) {
    score += 12;
  } else if (isNewUnder7d) {
    score += 8;
    reasons.push('New store onboarding');
  } else {
    reasons.push('Low transaction activity');
  }

  // 4. Subscription Health (+15)
  if (configuredPkg !== 'free' && sub.isExpired) {
    score += 0;
    reasons.push('Package expired');
  } else if (configuredPkg !== 'free' && sub.isExpiringSoon) {
    score += 7;
    reasons.push(`Expires in ${sub.remainingDays ?? 0}d`);
  } else if (effectivePkg !== 'free') {
    score += 15;
    reasons.push(`${effectivePkg.toUpperCase()} active`);
  } else {
    score += 12;
  }

  // 5. Profile & Team Completeness (+10)
  const hasPhone = Boolean(formatSaWhatsAppNumber(shop.phone));
  const hasLocation = Boolean(shop.city || shop.district || shop.province);
  if (hasPhone && hasLocation) {
    score += 10;
  } else if (hasPhone || hasLocation) {
    score += 6;
  } else {
    reasons.push('Missing phone/city');
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const tier: StoreHealthTier =
    finalScore >= 70 ? 'healthy' : finalScore >= 40 ? 'moderate' : 'at_risk';

  return {
    shop,
    score: finalScore,
    tier,
    reasons,
    packageType: configuredPkg,
    daysSinceLastSeen,
    requests24h,
    fbReads24h,
    fbWrites24h,
    isExpired: sub.isExpired,
    isExpiringSoon: sub.isExpiringSoon,
    remainingDays: sub.remainingDays,
    enabledModulesCount,
    usedModulesList
  };
}
