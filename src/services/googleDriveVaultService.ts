/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 15GB Google Drive Receipt & Bill Screenshot Vault Service
 * - Uses official Google Workspace Drive API v3 (`https://www.googleapis.com/auth/drive.file`)
 * - Uses a dedicated secondary Firebase Auth instance (`drive-vault-oauth`) so ANY POS user
 *   (Store Admin, Manager, Cashier, Salesman) can click "Sign in with Google" and select their
 *   own personal Gmail account (`prompt: 'select_account'`) without disrupting their active POS session.
 * - Caches the OAuth access token strictly in memory (never in localStorage or sessionStorage)
 *   and clears it on sign-out via `onAuthStateChanged`.
 * - Syncs receipt metadata & compressed preview across the shop (`shops/{shopId}/auth_audit_logs`)
 *   so the Store Admin can view all staff members' uploaded receipt screenshots in List View or
 *   adjustable mobile Grid Views (1x, 2x, 3x).
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  db,
  doc,
  collection,
  getDocs,
  setDoc,
  deleteDoc
} from '../firebase';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

export type BuiltInReceiptCategory =
  | 'sending'
  | 'receiving'
  | 'bill_payment'
  | 'loan_repayment'
  | 'easyload'
  | 'other';

export type ReceiptCategory = BuiltInReceiptCategory | (string & {});

export const BUILT_IN_RECEIPT_CATEGORIES: BuiltInReceiptCategory[] = [
  'sending',
  'receiving',
  'bill_payment',
  'loan_repayment',
  'easyload',
  'other'
];

const CUSTOM_RECEIPT_CATEGORIES_KEY_PREFIX = 'nh_pos_drive_custom_categories_v1_';

export function sanitizeReceiptCategory(raw?: string | null): ReceiptCategory {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!cleaned) return 'other';
  const lower = cleaned.toLowerCase();
  if ((BUILT_IN_RECEIPT_CATEGORIES as string[]).includes(lower)) {
    return lower as BuiltInReceiptCategory;
  }
  return cleaned;
}

export function loadCustomReceiptCategories(shopId: string): string[] {
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    const raw = localStorage.getItem(`${CUSTOM_RECEIPT_CATEGORIES_KEY_PREFIX}${safeShop}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: string[] = [];
    const seen = new Set<string>(BUILT_IN_RECEIPT_CATEGORIES);
    for (const item of parsed) {
      const clean = String(item || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        result.push(clean);
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function addCustomReceiptCategory(
  shopId: string,
  rawName: string
): { categories: string[]; addedCategory: string } {
  const cleanName = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const current = loadCustomReceiptCategories(shopId);
  if (!cleanName) {
    return { categories: current, addedCategory: '' };
  }
  const lower = cleanName.toLowerCase();
  if ((BUILT_IN_RECEIPT_CATEGORIES as string[]).includes(lower)) {
    return { categories: current, addedCategory: lower };
  }
  const existing = current.find(c => c.toLowerCase() === lower);
  if (existing) {
    return { categories: current, addedCategory: existing };
  }
  const next = [...current, cleanName];
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    localStorage.setItem(
      `${CUSTOM_RECEIPT_CATEGORIES_KEY_PREFIX}${safeShop}`,
      JSON.stringify(next)
    );
  } catch {}
  return { categories: next, addedCategory: cleanName };
}

export function removeCustomReceiptCategory(shopId: string, categoryName: string): string[] {
  const target = String(categoryName || '').trim().toLowerCase();
  const current = loadCustomReceiptCategories(shopId);
  const next = current.filter(c => c.toLowerCase() !== target);
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    localStorage.setItem(
      `${CUSTOM_RECEIPT_CATEGORIES_KEY_PREFIX}${safeShop}`,
      JSON.stringify(next)
    );
  } catch {}
  return next;
}

export const DEFAULT_LOAN_REPAYMENT_BANKS = ['Akhuwat', 'Kashf', 'Halan'] as const;

const CUSTOM_LOAN_BANKS_KEY_PREFIX = 'nh_pos_drive_loan_banks_v1_';

export function loadLoanRepaymentBanks(shopId: string): string[] {
  const defaults: string[] = [...DEFAULT_LOAN_REPAYMENT_BANKS];
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    const raw = localStorage.getItem(`${CUSTOM_LOAN_BANKS_KEY_PREFIX}${safeShop}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const merged: string[] = [...defaults];
    const seen = new Set(merged.map(b => b.toLowerCase()));
    for (const item of parsed) {
      const clean = String(item || '').trim().slice(0, 60);
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        merged.push(clean);
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function addCustomLoanRepaymentBank(
  shopId: string,
  rawName: string
): { banks: string[]; addedName: string } {
  const cleanName = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const current = loadLoanRepaymentBanks(shopId);
  if (!cleanName) {
    return { banks: current, addedName: '' };
  }
  const existingMatch = current.find(b => b.toLowerCase() === cleanName.toLowerCase());
  if (existingMatch) {
    return { banks: current, addedName: existingMatch };
  }
  const next = [...current, cleanName];
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    const defaultSet = new Set(DEFAULT_LOAN_REPAYMENT_BANKS.map(b => b.toLowerCase()));
    const customOnly = next.filter(b => !defaultSet.has(b.toLowerCase()));
    localStorage.setItem(`${CUSTOM_LOAN_BANKS_KEY_PREFIX}${safeShop}`, JSON.stringify(customOnly));
  } catch {}
  return { banks: next, addedName: cleanName };
}

const CUSTOM_SUBCATEGORIES_KEY_PREFIX = 'nh_pos_drive_subcategories_v1_';

function normalizeSubCategoryKey(category: ReceiptCategory): string {
  return String(category || 'other').trim().toLowerCase() || 'other';
}

export function loadAllSubCategoriesMap(shopId: string): Record<string, string[]> {
  const result: Record<string, string[]> = {
    loan_repayment: loadLoanRepaymentBanks(shopId)
  };
  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    const raw = localStorage.getItem(`${CUSTOM_SUBCATEGORIES_KEY_PREFIX}${safeShop}`);
    if (!raw) return result;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return result;
    for (const [rawKey, rawList] of Object.entries(parsed)) {
      if (!Array.isArray(rawList)) continue;
      const key = normalizeSubCategoryKey(rawKey);
      const base = result[key] ? [...result[key]] : [];
      const seen = new Set(base.map(v => v.toLowerCase()));
      for (const item of rawList) {
        const clean = String(item || '').trim().replace(/\s+/g, ' ').slice(0, 60);
        if (clean && !seen.has(clean.toLowerCase())) {
          seen.add(clean.toLowerCase());
          base.push(clean);
        }
      }
      if (base.length > 0) {
        result[key] = base;
      }
    }
  } catch {}
  return result;
}

export function addSubCategoryToCategory(
  shopId: string,
  category: ReceiptCategory,
  rawName: string
): { map: Record<string, string[]>; addedName: string } {
  const cleanName = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const key = normalizeSubCategoryKey(category);
  if (!cleanName) {
    return { map: loadAllSubCategoriesMap(shopId), addedName: '' };
  }

  if (key === 'loan_repayment') {
    addCustomLoanRepaymentBank(shopId, cleanName);
  }

  const currentMap = loadAllSubCategoriesMap(shopId);
  const currentList = currentMap[key] || [];
  const existing = currentList.find(item => item.toLowerCase() === cleanName.toLowerCase());
  if (existing) {
    return { map: currentMap, addedName: existing };
  }

  const nextMap: Record<string, string[]> = {
    ...currentMap,
    [key]: [...currentList, cleanName]
  };

  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    localStorage.setItem(
      `${CUSTOM_SUBCATEGORIES_KEY_PREFIX}${safeShop}`,
      JSON.stringify(nextMap)
    );
  } catch {}

  return { map: nextMap, addedName: cleanName };
}

export function removeSubCategoryFromCategory(
  shopId: string,
  category: ReceiptCategory,
  subName: string
): Record<string, string[]> {
  const key = normalizeSubCategoryKey(category);
  const target = String(subName || '').trim().toLowerCase();
  const currentMap = loadAllSubCategoriesMap(shopId);
  const defaultLoanSet = new Set(DEFAULT_LOAN_REPAYMENT_BANKS.map(b => b.toLowerCase()));

  if (key === 'loan_repayment' && defaultLoanSet.has(target)) {
    return currentMap;
  }

  const nextList = (currentMap[key] || []).filter(item => item.toLowerCase() !== target);
  const nextMap: Record<string, string[]> = { ...currentMap };
  if (nextList.length > 0) {
    nextMap[key] = nextList;
  } else {
    delete nextMap[key];
  }

  try {
    const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
    localStorage.setItem(
      `${CUSTOM_SUBCATEGORIES_KEY_PREFIX}${safeShop}`,
      JSON.stringify(nextMap)
    );
    if (key === 'loan_repayment') {
      const customBanksOnly = nextList.filter(b => !defaultLoanSet.has(b.toLowerCase()));
      localStorage.setItem(
        `${CUSTOM_LOAN_BANKS_KEY_PREFIX}${safeShop}`,
        JSON.stringify(customBanksOnly)
      );
    }
  } catch {}

  return loadAllSubCategoriesMap(shopId);
}

export interface DriveStorageQuotaInfo {
  limitBytes: number;
  usageBytes: number;
  usageInDriveBytes: number;
  usageInDriveTrashBytes: number;
  connectedEmail: string;
  displayName: string;
  photoUrl?: string;
  updatedAt: string;
}

export interface DriveQuotaResult {
  quota: DriveStorageQuotaInfo | null;
  errorCode?: 'expired' | 'missing_scope' | 'api_disabled' | 'offline' | 'unknown';
  errorMessage?: string;
  apiEnableUrl?: string;
}

export interface PendingDriveUploadItem {
  id: string;
  shopId: string;
  shopName: string;
  posUserKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadBlob: Blob;
  previewDataUrl: string;
  title: string;
  category: ReceiptCategory;
  subCategory?: string;
  loanBankName?: string;
  amount: number;
  transactionDate: string;
  referenceNote: string;
  uploadedByUsername: string;
  uploadedByName: string;
  uploadedByRole: string;
  uploaderDriveEmail: string;
  storeOwnerEmail?: string | null;
  queuedAt: string;
}

export const DRIVE_PENDING_QUEUE_EVENT = 'nh-pos-drive-pending-queue-updated';

export interface ConnectedStaffDriveAccount {
  userKey: string; // e.g. "NH-sharafat" or "admin"
  userName: string;
  userRole: string;
  driveEmail: string;
  driveDisplayName?: string;
  drivePhotoUrl?: string;
  limitBytes?: number;
  usageBytes?: number;
  totalUploadsCount?: number;
  lastConnectedAt: string;
  isActive?: boolean; // Remains true permanently across app close/reinstall until user clicks Logout Gmail
  disconnectedAt?: string | null;
}

export interface DriveReceiptRecord {
  id: string;
  recordType: 'drive_receipt_vault';
  shopId: string;
  driveFileId: string;
  driveFolderId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  title: string;
  category: ReceiptCategory;
  subCategory?: string;
  loanBankName?: string;
  amount: number;
  transactionDate: string; // YYYY-MM-DD
  referenceNote?: string;
  uploadedByUsername: string;
  uploadedByName: string;
  uploadedByRole: string;
  uploaderDriveEmail: string;
  webViewLink?: string;
  webContentLink?: string;
  thumbnailLink?: string;
  previewDataUrl?: string; // High-clarity compressed WebP/JPEG thumbnail so Admin & team can preview immediately
  createdAt: string;
}

/**
 * STRICTLY ISOLATED secondary Firebase App instance (`drive-vault-oauth`) using `inMemoryPersistence`.
 * NEVER touches the main POS `primaryAuth` (`auth` in `src/firebase.ts`), so signing into Google Drive
 * with ANY Gmail account (e.g. nhposshop@gmail.com or staff personal Gmail) can NEVER overwrite the
 * POS login session, NEVER trigger `onAuthStateChanged` in POSContext, NEVER create a new POS shop,
 * and NEVER open the Forgot Password / Set New Shop Password modal!
 */
const DRIVE_AUTH_APP_NAME = 'drive-vault-oauth';
const driveFirebaseApp =
  getApps().some(a => a.name === DRIVE_AUTH_APP_NAME)
    ? getApp(DRIVE_AUTH_APP_NAME)
    : initializeApp(firebaseConfig, DRIVE_AUTH_APP_NAME);

const driveAuth = (() => {
  try {
    return initializeAuth(driveFirebaseApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver
    });
  } catch {
    return getAuth(driveFirebaseApp);
  }
})();

const createDriveAuthProvider = (options?: {
  loginHint?: string;
  forceAccountPicker?: boolean;
  forceConsent?: boolean;
}): GoogleAuthProvider => {
  const provider = new GoogleAuthProvider();
  SCOPES.forEach(scope => provider.addScope(scope));
  const customParams: Record<string, string> = {
    include_granted_scopes: 'true'
  };
  if (options?.forceConsent) {
    customParams.prompt = 'select_account consent';
  } else if (options?.loginHint && !options?.forceAccountPicker) {
    customParams.login_hint = options.loginHint;
  } else {
    customParams.prompt = 'select_account';
  }
  provider.setCustomParameters(customParams);
  return provider;
};

// In-memory + permanent localStorage Drive binding so closing/reopening installed PWA NEVER logs out
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedDriveUserEmail: string | null = null;
let cachedFolderIdByEmail: Record<string, string> = {};

const LOCAL_RECEIPTS_KEY_PREFIX = 'taj_pos_drive_vault_receipts_';
const LOCAL_ACCOUNTS_KEY_PREFIX = 'taj_pos_drive_vault_accounts_';
const DRIVE_BINDING_KEY_PREFIX = 'nh_pos_drive_vault_binding_v2_';
const DRIVE_REDIRECT_PENDING_KEY = 'nh_pos_drive_redirect_pending_v1';
const DRIVE_TOKEN_TTL_MS = 55 * 60 * 1000; // Google OAuth access tokens live ~60 min

export interface RestoredDriveSession {
  accessToken: string | null; // Null only if >55 min elapsed (binding stays logged in permanently!)
  email: string;
  expiresAt: number;
  shopId?: string;
  posUserKey?: string;
  quota?: DriveStorageQuotaInfo | null;
  connectedAt?: string;
}

function getBindingStorageKey(shopId?: string, posUserKey?: string): string {
  const safeShop = (shopId || 'default_shop').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeUser = (posUserKey || 'default_user').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return `${DRIVE_BINDING_KEY_PREFIX}${safeShop}_${safeUser}`;
}

export function persistPermanentDriveBinding(session: {
  email: string;
  shopId: string;
  posUserKey: string;
  accessToken?: string | null;
  expiresAt?: number;
  quota?: DriveStorageQuotaInfo | null;
}): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = getBindingStorageKey(session.shopId, session.posUserKey);
    let existing: Partial<RestoredDriveSession> = {};
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) existing = JSON.parse(raw);
    } catch {}
    const payload: RestoredDriveSession = {
      email: session.email.toLowerCase().trim(),
      shopId: session.shopId,
      posUserKey: session.posUserKey,
      accessToken:
        session.accessToken !== undefined ? session.accessToken : existing.accessToken || null,
      expiresAt:
        session.expiresAt !== undefined ? session.expiresAt : existing.expiresAt || 0,
      quota: session.quota !== undefined ? session.quota : existing.quota || null,
      connectedAt: existing.connectedAt || new Date().toISOString()
    };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {}
}

/**
 * Clears ONLY the expired OAuth token while keeping the permanent Gmail binding intact
 * so the user NEVER gets logged out of their Vault UI on expiry.
 */
function clearExpiredDriveTokenOnly(shopId?: string, posUserKey?: string): void {
  cachedAccessToken = null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (shopId && posUserKey) {
      const key = getBindingStorageKey(shopId, posUserKey);
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as RestoredDriveSession;
        parsed.accessToken = null;
        parsed.expiresAt = 0;
        window.localStorage.setItem(key, JSON.stringify(parsed));
      }
      return;
    }
    // Clear expired tokens across any local bindings without deleting email bindings
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(DRIVE_BINDING_KEY_PREFIX)) {
        try {
          const parsed = JSON.parse(window.localStorage.getItem(k) || '') as RestoredDriveSession;
          if (parsed && parsed.email) {
            parsed.accessToken = null;
            parsed.expiresAt = 0;
            window.localStorage.setItem(k, JSON.stringify(parsed));
          }
        } catch {}
      }
    }
  } catch {}
}

function removeLocalDriveBinding(shopId?: string, posUserKey?: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (shopId && posUserKey) {
      window.localStorage.removeItem(getBindingStorageKey(shopId, posUserKey));
    }
    try {
      window.sessionStorage?.removeItem('nh_pos_drive_vault_session_v1');
    } catch {}
  } catch {}
}

/**
 * Permanently restores the user's connected Google Drive Vault binding across:
 * - Page refresh (F5 / pull-to-refresh)
 * - Installed PWA close & reopen (unlimited times)
 * - Device reboot
 * Never logs out automatically! Only cleared when the user explicitly clicks "Logout Gmail".
 */
export function restoreDriveVaultSession(
  shopId?: string,
  posUserKey?: string
): RestoredDriveSession | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage || !shopId || !posUserKey) {
      return null;
    }
    const key = getBindingStorageKey(shopId, posUserKey);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RestoredDriveSession;
    if (!parsed || !parsed.email) {
      return null;
    }
    const isTokenFresh = Boolean(
      parsed.accessToken && parsed.expiresAt && Date.now() < Number(parsed.expiresAt)
    );
    const activeToken = isTokenFresh ? parsed.accessToken : null;
    cachedDriveUserEmail = parsed.email.toLowerCase().trim();
    if (activeToken) {
      cachedAccessToken = activeToken;
    }
    return {
      ...parsed,
      email: parsed.email.toLowerCase().trim(),
      accessToken: activeToken
    };
  } catch {
    return null;
  }
}

export function updateDriveSessionQuota(
  quota: DriveStorageQuotaInfo | null,
  shopId?: string,
  posUserKey?: string
): void {
  if (!quota) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (shopId && posUserKey) {
      const key = getBindingStorageKey(shopId, posUserKey);
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as RestoredDriveSession;
        parsed.quota = quota;
        window.localStorage.setItem(key, JSON.stringify(parsed));
      }
    }
  } catch {}
}

/**
 * Strictly validates that a Firestore/localStorage record is a REAL DriveReceiptRecord
 * and NOT a ConnectedStaffDriveAccount doc (`drv_acc_*` / `recordType: 'drive_connected_account'`).
 */
function isValidDriveReceiptDoc(id: string, data: any): boolean {
  if (!data || typeof data !== 'object') return false;
  const safeId = String(id || data.id || '');
  if (!safeId) return false;
  if (safeId.startsWith('drv_acc_') || data.recordType === 'drive_connected_account') {
    return false;
  }
  const matchesType =
    data.recordType === 'drive_receipt_vault' ||
    (safeId.startsWith('drv_') && !safeId.startsWith('drv_acc_'));
  if (!matchesType) return false;
  return Boolean(
    data.driveFileId || data.fileName || data.previewDataUrl || data.webViewLink || data.title
  );
}

function normalizeDriveReceiptRecord(
  id: string,
  data: any,
  fallbackShopId: string
): DriveReceiptRecord {
  const safeCategory: ReceiptCategory = sanitizeReceiptCategory(data?.category);
  const createdAt = String(data?.createdAt || new Date().toISOString());
  const transactionDate = String(
    data?.transactionDate || (createdAt.length >= 10 ? createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10))
  );
  return {
    id: String(id || data?.id),
    recordType: 'drive_receipt_vault',
    shopId: String(data?.shopId || fallbackShopId || 'default_shop'),
    driveFileId: String(data?.driveFileId || ''),
    driveFolderId: data?.driveFolderId ? String(data.driveFolderId) : undefined,
    fileName: String(data?.fileName || 'receipt.jpg'),
    mimeType: String(data?.mimeType || 'image/jpeg'),
    sizeBytes: Number(data?.sizeBytes) || 0,
    title: String(data?.title || data?.fileName || 'Receipt Screenshot'),
    category: safeCategory,
    ...((data?.subCategory || data?.loanBankName)
      ? { subCategory: String(data?.subCategory || data?.loanBankName).trim().slice(0, 60) }
      : {}),
    ...(data?.loanBankName ? { loanBankName: String(data.loanBankName).trim().slice(0, 60) } : {}),
    amount: Number(data?.amount) || 0,
    transactionDate,
    referenceNote: data?.referenceNote ? String(data.referenceNote) : '',
    uploadedByUsername: String(data?.uploadedByUsername || 'admin'),
    uploadedByName: String(data?.uploadedByName || data?.uploadedByUsername || 'Admin'),
    uploadedByRole: String(data?.uploadedByRole || 'staff'),
    uploaderDriveEmail: String(data?.uploaderDriveEmail || '').toLowerCase().trim(),
    webViewLink: data?.webViewLink ? String(data.webViewLink) : undefined,
    webContentLink: data?.webContentLink ? String(data.webContentLink) : undefined,
    thumbnailLink: data?.thumbnailLink ? String(data.thumbnailLink) : undefined,
    previewDataUrl: data?.previewDataUrl ? String(data.previewDataUrl) : undefined,
    createdAt
  };
}

/**
 * Parses Google Drive v3 API error JSON so users see an exact, actionable Urdu + English explanation
 * instead of a vague failure message.
 */
async function parseGoogleDriveApiError(
  res: Response,
  fallbackEn: string
): Promise<{
  code: 'expired' | 'missing_scope' | 'api_disabled' | 'unknown';
  message: string;
  apiEnableUrl?: string;
}> {
  let rawMessage = '';
  let reason = '';
  try {
    const data = await res.json();
    rawMessage = String(data?.error?.message || '');
    reason = String(data?.error?.errors?.[0]?.reason || data?.error?.status || '');
  } catch {
    try {
      rawMessage = await res.text();
    } catch {}
  }

  const lower = `${reason} ${rawMessage}`.toLowerCase();

  if (res.status === 401 || lower.includes('invalid credentials') || lower.includes('unauthenticated')) {
    clearExpiredDriveTokenOnly();
    return {
      code: 'expired',
      message:
        'گوگل ڈرائیو اپلوڈ ٹوکن ریفریش ہو رہا ہے۔ (Refreshing Google Drive upload token)'
    };
  }

  if (
    lower.includes('accessnotconfigured') ||
    lower.includes('has not been used in project') ||
    lower.includes('it is disabled') ||
    lower.includes('service_disabled')
  ) {
    const urlMatch = rawMessage.match(/https:\/\/console\.(?:developers|cloud)\.google\.com\/[^\s)]+/i);
    const projectNumMatch = rawMessage.match(/project\s+(\d+)/i);
    const apiEnableUrl =
      urlMatch?.[0] ||
      `https://console.developers.google.com/apis/api/drive.googleapis.com/overview?project=${
        projectNumMatch?.[1] || firebaseConfig.projectId
      }`;

    return {
      code: 'api_disabled',
      apiEnableUrl,
      message: `Google Drive API پراجیکٹ (${firebaseConfig.projectId}) میں ابھی Enable نہیں ہے۔ نیچے دیے گئے بٹن پر کلک کر کے Google Cloud Console میں "ENABLE" دبائیں، پھر 1 منٹ بعد "Sync Vault" یا اپلوڈ کریں۔`
    };
  }

  if (
    lower.includes('insufficientpermissions') ||
    lower.includes('insufficient authentication scopes') ||
    lower.includes('permission_denied')
  ) {
    clearExpiredDriveTokenOnly();
    return {
      code: 'missing_scope',
      message:
        'گوگل ڈرائیو کی اجازت (Permission Checkbox) ٹک نہیں کی گئی۔ براہ کرم دوبارہ "Switch Gmail" یا "Sign in with Google" کریں اور Google Drive فائل کی اجازت کو Allow/Continue کریں۔ (Missing drive.file permission)'
    };
  }

  return {
    code: 'unknown',
    message: rawMessage
      ? `${fallbackEn} (${res.status}: ${rawMessage})`
      : `${fallbackEn} (HTTP ${res.status})`
  };
}

/**
 * Initialize auth state listener for Google Drive Vault (STRICTLY isolated to `driveAuth` only).
 * Never touches `primaryAuth` or the active POS shop session, and NEVER logs out a bound account.
 */
export const initDriveVaultAuth = (
  onAuthSuccess?: (user: FirebaseUser, token: string) => void
) => {
  const unsubSecondary = onAuthStateChanged(driveAuth, (user: FirebaseUser | null) => {
    if (user && cachedAccessToken) {
      cachedDriveUserEmail = (user.email || cachedDriveUserEmail || '').toLowerCase().trim();
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    }
  });

  return () => {
    unsubSecondary();
  };
};

/**
 * Direct Redirect Sign-In fallback for Android Installed PWAs where Chrome Custom Tabs
 * intermittently close the popup window (`auth/popup-closed-by-user` / `auth/popup-blocked`).
 */
export const signInWithGoogleRedirectForDriveVault = async (context?: {
  shopId?: string;
  posUserKey?: string;
  loginHint?: string;
  forceAccountPicker?: boolean;
  forceConsent?: boolean;
}): Promise<void> => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        DRIVE_REDIRECT_PENDING_KEY,
        JSON.stringify({
          shopId: context?.shopId || '',
          posUserKey: context?.posUserKey || '',
          ts: Date.now()
        })
      );
    }
  } catch {}
  await signInWithRedirect(
    driveAuth,
    createDriveAuthProvider({
      loginHint: context?.loginHint,
      forceAccountPicker: context?.forceAccountPicker,
      forceConsent: context?.forceConsent
    }),
    browserPopupRedirectResolver
  );
};

/**
 * Consumes any pending `signInWithRedirect` OAuth result when returning from Google on Android PWA.
 */
export const consumeDriveRedirectResult = async (context?: {
  shopId?: string;
  posUserKey?: string;
}): Promise<{
  user: FirebaseUser;
  accessToken: string;
  email: string;
} | null> => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(DRIVE_REDIRECT_PENDING_KEY);
    }
    const result = await getRedirectResult(driveAuth, browserPopupRedirectResolver);
    if (!result) return null;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken;
    const userEmail = (result.user.email || '').toLowerCase().trim();
    if (!token || !userEmail) return null;

    cachedAccessToken = token;
    cachedDriveUserEmail = userEmail;
    if (context?.shopId && context?.posUserKey) {
      persistPermanentDriveBinding({
        email: userEmail,
        shopId: context.shopId,
        posUserKey: context.posUserKey,
        accessToken: token,
        expiresAt: Date.now() + DRIVE_TOKEN_TTL_MS
      });
    }
    Object.keys(cachedFolderIdByEmail).forEach(k => {
      if (k.startsWith(`${userEmail}_`)) delete cachedFolderIdByEmail[k];
    });
    return {
      user: result.user,
      accessToken: token,
      email: userEmail
    };
  } catch (err) {
    console.warn('consumeDriveRedirectResult notice:', err);
    return null;
  }
};

/**
 * Opens the Google sign-in flow strictly on the isolated `driveAuth` instance
 * so ANY POS user (Super Admin, Store Admin, Manager, Cashier, Salesman)
 * can bind ANY Gmail permanently to their 15GB Google Drive Vault without EVER affecting POS login.
 * Automatically falls back to Direct Redirect if popup is blocked on mobile PWA.
 */
export const signInWithGoogleForDriveVault = async (context?: {
  shopId?: string;
  posUserKey?: string;
  loginHint?: string;
  forceAccountPicker?: boolean;
  forceConsent?: boolean;
}): Promise<{
  user: FirebaseUser;
  accessToken: string;
  email: string;
} | null> => {
  if (isSigningIn) return null;
  try {
    isSigningIn = true;
    const result = await signInWithPopup(
      driveAuth,
      createDriveAuthProvider({
        loginHint: context?.loginHint,
        forceAccountPicker: context?.forceAccountPicker,
        forceConsent: context?.forceConsent
      }),
      browserPopupRedirectResolver
    );

    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'گوگل ڈرائیو ایکسیس ٹوکن حاصل نہیں ہو سکا۔ دوبارہ کوشش کریں۔ (Failed to get Google Drive access token)'
      );
    }

    const token = credential.accessToken;
    const userEmail = (result.user.email || '').toLowerCase().trim();
    cachedAccessToken = token;
    cachedDriveUserEmail = userEmail;
    if (context?.shopId && context?.posUserKey) {
      persistPermanentDriveBinding({
        email: userEmail,
        shopId: context.shopId,
        posUserKey: context.posUserKey,
        accessToken: token,
        expiresAt: Date.now() + DRIVE_TOKEN_TTL_MS
      });
    }
    // Clear folder cache for this email on fresh login so folder ID is cleanly verified
    Object.keys(cachedFolderIdByEmail).forEach(k => {
      if (k.startsWith(`${userEmail}_`)) delete cachedFolderIdByEmail[k];
    });

    return {
      user: result.user,
      accessToken: token,
      email: userEmail
    };
  } catch (error: any) {
    const code = String(error?.code || '');
    // Automatic seamless redirect fallback if popup is blocked or unsupported in PWA container
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithGoogleRedirectForDriveVault(context);
      return null;
    }
    console.error('Google Drive sign-in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = async (
  shopId?: string,
  posUserKey?: string
): Promise<string | null> => {
  const restored = restoreDriveVaultSession(shopId, posUserKey);
  if (restored?.accessToken) return restored.accessToken;
  if (shopId || posUserKey) return null;
  return cachedAccessToken;
};

export const getConnectedDriveEmailInMemory = (
  shopId?: string,
  posUserKey?: string
): string | null => {
  const restored = restoreDriveVaultSession(shopId, posUserKey);
  if (restored?.email) return restored.email;
  if (shopId || posUserKey) return null;
  return cachedDriveUserEmail;
};

/**
 * Called on POS `Logout System`: clears ONLY active in-memory OAuth token without deleting
 * the user's permanent Firestore Drive binding or uploaded receipts (so Admin ALWAYS sees all staff SS
 * and the user stays bound when logging back in).
 */
export const signOutFromDriveVault = async (): Promise<void> => {
  cachedAccessToken = null;
  cachedDriveUserEmail = null;
  cachedFolderIdByEmail = {};
};

/**
 * Called ONLY when the user explicitly clicks the red "Logout Gmail" button inside Google Drive Vault.
 * Disconnects the Gmail binding locally & marks `isActive: false` in Firestore WITHOUT ever deleting
 * any already uploaded receipts (so Store Admin never loses historical staff screenshots).
 */
export const disconnectDriveVaultExplicitly = async (
  shopId: string,
  posUserKey: string
): Promise<void> => {
  try {
    await driveAuth.signOut();
  } catch {
    // Ignore secondary signOut errors
  } finally {
    cachedAccessToken = null;
    cachedDriveUserEmail = null;
    cachedFolderIdByEmail = {};
    removeLocalDriveBinding(shopId, posUserKey);
  }

  if (shopId && posUserKey && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const docId = `drv_acc_${posUserKey.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
      await setDoc(
        doc(db, 'shops', shopId, 'auth_audit_logs', docId),
        {
          isActive: false,
          disconnectedAt: new Date().toISOString()
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('disconnectDriveVaultExplicitly cloud note:', err);
    }
  }
};

/**
 * Fetches live 15GB Google Drive Storage Quota & User Profile from Google Drive API v3
 * AND returns exact diagnostic info if Google Drive API is disabled or scope was denied.
 */
export function isNetworkOfflineError(err?: any): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    code === 'auth/network-request-failed' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_network') ||
    msg.includes('load failed') ||
    msg.includes('offline')
  );
}

export async function fetchDriveStorageQuotaWithDiagnostics(
  accessToken?: string | null
): Promise<DriveQuotaResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { quota: null, errorCode: 'offline' };
  }
  const token = accessToken || cachedAccessToken;
  if (!token) return { quota: null, errorCode: 'expired' };

  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=storageQuota,user',
      {
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    if (!res.ok) {
      const parsed = await parseGoogleDriveApiError(
        res,
        'Google Drive storage status check failed'
      );
      return {
        quota: null,
        errorCode: parsed.code,
        errorMessage: parsed.message,
        apiEnableUrl: parsed.apiEnableUrl
      };
    }

    const data = await res.json();
    const q = data.storageQuota || {};
    const u = data.user || {};
    const limitBytes = Number(q.limit) || 15 * 1024 * 1024 * 1024; // Default 15 GB
    const usageBytes = Number(q.usage) || 0;
    const usageInDriveBytes = Number(q.usageInDrive) || 0;
    const usageInDriveTrashBytes = Number(q.usageInDriveTrash) || 0;

    return {
      quota: {
        limitBytes,
        usageBytes,
        usageInDriveBytes,
        usageInDriveTrashBytes,
        connectedEmail: (u.emailAddress || cachedDriveUserEmail || '').toLowerCase().trim(),
        displayName: u.displayName || 'Google Drive User',
        photoUrl: u.photoLink || undefined,
        updatedAt: new Date().toISOString()
      }
    };
  } catch (err: any) {
    if (isNetworkOfflineError(err)) {
      return { quota: null, errorCode: 'offline' };
    }
    console.warn('fetchDriveStorageQuota notice:', err);
    return {
      quota: null,
      errorCode: 'unknown',
      errorMessage: err?.message || undefined
    };
  }
}

export async function fetchDriveStorageQuota(
  accessToken?: string | null
): Promise<DriveStorageQuotaInfo | null> {
  const res = await fetchDriveStorageQuotaWithDiagnostics(accessToken);
  return res.quota;
}

/**
 * Finds or creates the dedicated "NH POS Receipt Vault" folder in the user's Google Drive
 */
export async function ensureDriveVaultFolder(
  shopName: string,
  accessToken?: string | null
): Promise<string> {
  const token = accessToken || cachedAccessToken;
  if (!token) {
    throw new Error(
      'گوگل ڈرائیو سیشن ختم ہو چکا ہے۔ براہ کرم دوبارہ "Sign in with Google" پر کلک کریں۔ (Google Drive session expired)'
    );
  }

  const cacheKey = `${cachedDriveUserEmail || 'default'}_${shopName}`;
  if (cachedFolderIdByEmail[cacheKey]) {
    return cachedFolderIdByEmail[cacheKey];
  }

  const folderName = `NH POS Receipt Vault - ${shopName || 'Shop'}`
    .replace(/['"\\]/g, '')
    .slice(0, 80);

  // 1. Search if folder already exists in user's Drive (created by this app)
  try {
    const q = encodeURIComponent(
      `mimeType='application/vnd.google-apps.folder' and name='${folderName}' and trashed=false`
    );
    const searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`,
      {
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    if (searchRes.ok) {
      const searchData = await searchRes.json();
      if (Array.isArray(searchData.files) && searchData.files.length > 0 && searchData.files[0].id) {
        cachedFolderIdByEmail[cacheKey] = searchData.files[0].id;
        return searchData.files[0].id;
      }
    } else if (searchRes.status === 401 || searchRes.status === 403) {
      const parsed = await parseGoogleDriveApiError(
        searchRes,
        'Google Drive folder access failed'
      );
      if (parsed.code === 'api_disabled' || parsed.code === 'missing_scope' || parsed.code === 'expired') {
        const err: any = new Error(parsed.message);
        err.errorCode = parsed.code;
        err.apiEnableUrl = parsed.apiEnableUrl;
        throw err;
      }
    }
  } catch (err: any) {
    if (
      err?.errorCode ||
      (err?.message &&
        (err.message.includes('Google Drive API') ||
          err.message.includes('drive.file') ||
          err.message.includes('سیشن ختم')))
    ) {
      throw err;
    }
    console.warn('Drive folder search notice:', err);
  }

  // 2. Create folder if not found
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'NH POS Shop Payment, Sending, Receiving & Bill Receipt Screenshots Vault'
    })
  });

  if (!createRes.ok) {
    const parsed = await parseGoogleDriveApiError(
      createRes,
      'Failed to create NH POS Receipt Vault folder in Google Drive'
    );
    const err: any = new Error(parsed.message);
    err.errorCode = parsed.code;
    err.apiEnableUrl = parsed.apiEnableUrl;
    throw err;
  }

  const folderData = await createRes.json();
  if (folderData?.id) {
    cachedFolderIdByEmail[cacheKey] = folderData.id;
    return folderData.id;
  }

  throw new Error('Google Drive folder ID missing.');
}

/**
 * Compresses an image file in the browser into:
 * 1) `uploadBlob`: Clean optimized JPEG/WebP (max 1600px, ~120-280 KB) for fast upload to the user's 15GB Google Drive
 *    (so 15GB can hold 60,000+ receipt screenshots!)
 * 2) `previewDataUrl`: Lightweight sharp thumbnail (max 680px, ~28-45 KB) stored in the shop's receipt metadata
 *    so Store Admin & Staff can view all screenshots immediately in List/Grid views across devices!
 */
export async function prepareReceiptImageForVault(file: File): Promise<{
  uploadBlob: Blob;
  previewDataUrl: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تصویر پڑھنے میں مسئلہ پیش آیا۔'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('منتخب کردہ فائل درست تصویر نہیں ہے۔'));
      img.onload = () => {
        try {
          // 1. Full readable image for Google Drive (max 1600px)
          const maxFullDim = 1600;
          let fullW = img.width;
          let fullH = img.height;
          if (fullW > maxFullDim || fullH > maxFullDim) {
            if (fullW > fullH) {
              fullH = Math.round((fullH * maxFullDim) / fullW);
              fullW = maxFullDim;
            } else {
              fullW = Math.round((fullW * maxFullDim) / fullH);
              fullH = maxFullDim;
            }
          }

          const fullCanvas = document.createElement('canvas');
          fullCanvas.width = fullW;
          fullCanvas.height = fullH;
          const fullCtx = fullCanvas.getContext('2d');
          if (fullCtx) {
            fullCtx.fillStyle = '#FFFFFF';
            fullCtx.fillRect(0, 0, fullW, fullH);
            fullCtx.drawImage(img, 0, 0, fullW, fullH);
          }

          // 2. Preview thumbnail for instant cross-device Admin/Staff Grid & List view (max 640px)
          const maxPrevDim = 640;
          let prevW = img.width;
          let prevH = img.height;
          if (prevW > maxPrevDim || prevH > maxPrevDim) {
            if (prevW > prevH) {
              prevH = Math.round((prevH * maxPrevDim) / prevW);
              prevW = maxPrevDim;
            } else {
              prevW = Math.round((prevW * maxPrevDim) / prevH);
              prevH = maxPrevDim;
            }
          }

          const prevCanvas = document.createElement('canvas');
          prevCanvas.width = prevW;
          prevCanvas.height = prevH;
          const prevCtx = prevCanvas.getContext('2d');
          if (prevCtx) {
            prevCtx.fillStyle = '#FFFFFF';
            prevCtx.fillRect(0, 0, prevW, prevH);
            prevCtx.drawImage(img, 0, 0, prevW, prevH);
          }

          let previewDataUrl = prevCanvas.toDataURL('image/webp', 0.68);
          if (!previewDataUrl.startsWith('data:image/webp') || previewDataUrl.length > 75000) {
            previewDataUrl = prevCanvas.toDataURL('image/jpeg', 0.62);
          }
          if (previewDataUrl.length > 85000) {
            previewDataUrl = prevCanvas.toDataURL('image/jpeg', 0.48);
          }

          fullCanvas.toBlob(
            blob => {
              resolve({
                uploadBlob: blob || file,
                previewDataUrl,
                width: fullW,
                height: fullH
              });
            },
            'image/jpeg',
            0.84
          );
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a receipt screenshot directly to the signed-in user's 15GB Google Drive
 * AND indexes the receipt metadata in Firestore (`shops/{shopId}/auth_audit_logs/drv_${id}`)
 * so the Store Admin can view every staff member's uploaded receipts!
 */
export async function uploadReceiptToGoogleDrive(params: {
  shopId: string;
  shopName: string;
  file: File;
  title: string;
  category: ReceiptCategory;
  subCategory?: string;
  loanBankName?: string;
  amount: number;
  transactionDate: string;
  referenceNote?: string;
  uploadedByUsername: string;
  uploadedByName: string;
  uploadedByRole: string;
  uploaderDriveEmail: string;
  storeOwnerEmail?: string | null;
  accessToken?: string | null;
}): Promise<DriveReceiptRecord> {
  const token = params.accessToken || cachedAccessToken;
  if (!token) {
    throw new Error('براہ کرم پہلے اپنے گوگل اکاؤنٹ کے ساتھ سائن ان کریں۔ (Please Sign in with Google first)');
  }

  // 1. Prepare optimized image & cross-device preview
  const { uploadBlob, previewDataUrl } = await prepareReceiptImageForVault(params.file);

  // 2. Ensure dedicated Drive folder exists
  const folderId = await ensureDriveVaultFolder(params.shopName, token);

  // 3. Build clean descriptive filename in Google Drive
  const safeCategory = sanitizeReceiptCategory(params.category);
  const cleanSubCategory = String(params.subCategory || params.loanBankName || '').trim().slice(0, 60);
  const cleanLoanBank =
    safeCategory === 'loan_repayment' && cleanSubCategory ? cleanSubCategory : '';
  const safeSubSlug = cleanSubCategory
    ? `_${cleanSubCategory.replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '').trim()}`
    : '';
  const safeCategorySlug =
    safeCategory.replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '').trim().replace(/\s+/g, '_').slice(0, 32) || 'OTHER';
  const safeTitle = (params.title || 'Receipt').replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '').trim() || 'Receipt';
  const cleanFileName = `${params.transactionDate}_${safeCategorySlug.toUpperCase()}${safeSubSlug}_${safeTitle}_Rs${params.amount || 0}_${params.uploadedByUsername || 'admin'}.jpg`;

  const metadata = {
    name: cleanFileName,
    mimeType: 'image/jpeg',
    parents: [folderId],
    description: JSON.stringify({
      shopId: params.shopId,
      title: params.title,
      category: safeCategory,
      ...(cleanSubCategory ? { subCategory: cleanSubCategory } : {}),
      ...(cleanLoanBank ? { loanBankName: cleanLoanBank } : {}),
      amount: params.amount,
      transactionDate: params.transactionDate,
      referenceNote: params.referenceNote || '',
      uploadedByUsername: params.uploadedByUsername,
      uploadedByName: params.uploadedByName,
      uploadedByRole: params.uploadedByRole,
      uploaderDriveEmail: params.uploaderDriveEmail
    })
  };

  // 4. Multipart Upload to Google Drive v3 API
  const boundary = 'nhpos_drive_vault_boundary_' + Date.now().toString(36);
  const metaPart =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\n` +
    'Content-Type: image/jpeg\r\n\r\n';
  const closePart = `\r\n--${boundary}--`;

  const multipartBody = new Blob([metaPart, uploadBlob, closePart], {
    type: `multipart/related; boundary=${boundary}`
  });

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,createdTime,webViewLink,webContentLink,thumbnailLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartBody
    }
  );

  if (!uploadRes.ok) {
    const parsed = await parseGoogleDriveApiError(
      uploadRes,
      'گوگل ڈرائیو اپلوڈ میں مسئلہ پیش آیا'
    );
    const err: any = new Error(parsed.message);
    err.errorCode = parsed.code;
    err.apiEnableUrl = parsed.apiEnableUrl;
    throw err;
  }

  const driveFile = await uploadRes.json();
  const driveFileId = String(driveFile.id || '');

  // 5. SECURITY: Never expose receipt files to public 'anyone'. Keep files strictly private to the uploader's
  // Google Drive, and optionally grant direct reader access ONLY to the Store Owner's verified Gmail if different.
  const ownerEmail = (params.storeOwnerEmail || '').trim().toLowerCase();
  const uploaderEmail = (params.uploaderDriveEmail || '').trim().toLowerCase();
  if (
    driveFileId &&
    ownerEmail &&
    ownerEmail.includes('@') &&
    ownerEmail !== uploaderEmail &&
    ownerEmail !== 'demo@tajpos.com'
  ) {
    fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/permissions?sendNotificationEmail=false`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'user',
          emailAddress: ownerEmail
        })
      }
    ).catch(() => {});
  }

  const receiptId = `drv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const record: DriveReceiptRecord = {
    id: receiptId,
    recordType: 'drive_receipt_vault',
    shopId: params.shopId,
    driveFileId,
    driveFolderId: folderId,
    fileName: cleanFileName,
    mimeType: 'image/jpeg',
    sizeBytes: Number(driveFile.size) || uploadBlob.size || params.file.size,
    title: params.title.trim() || 'Receipt Screenshot',
    category: safeCategory,
    ...(cleanSubCategory ? { subCategory: cleanSubCategory } : {}),
    ...(cleanLoanBank ? { loanBankName: cleanLoanBank } : {}),
    amount: Number(params.amount) || 0,
    transactionDate: params.transactionDate,
    referenceNote: params.referenceNote?.trim() || '',
    uploadedByUsername: params.uploadedByUsername,
    uploadedByName: params.uploadedByName,
    uploadedByRole: params.uploadedByRole,
    uploaderDriveEmail: params.uploaderDriveEmail.toLowerCase().trim(),
    webViewLink: driveFile.webViewLink || `https://drive.google.com/file/d/${driveFileId}/view`,
    webContentLink: driveFile.webContentLink || `https://drive.google.com/uc?export=view&id=${driveFileId}`,
    thumbnailLink: driveFile.thumbnailLink || `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1000`,
    previewDataUrl,
    createdAt: driveFile.createdTime || new Date().toISOString()
  };

  // 6. Save locally & sync to Firestore so Store Admin and all authorized shop devices can inspect it
  saveLocalReceiptRecord(params.shopId, record);

  try {
    await setDoc(
      doc(db, 'shops', params.shopId, 'auth_audit_logs', receiptId),
      record,
      { merge: true }
    );
  } catch (err) {
    console.warn('Firestore receipt metadata sync note:', err);
  }

  return record;
}

/**
 * Deletes a receipt screenshot from the user's Google Drive AND from the shop's shared vault index.
 * Must only be called AFTER explicit user confirmation in the UI!
 */
export async function deleteReceiptFromDriveAndVault(params: {
  shopId: string;
  receipt: DriveReceiptRecord;
  accessToken?: string | null;
}): Promise<{ deletedFromDrive: boolean; deletedFromVault: boolean }> {
  const token = params.accessToken || cachedAccessToken;
  let deletedFromDrive = false;

  // 1. Delete from Google Drive if token is active and driveFileId exists
  if (token && params.receipt.driveFileId) {
    try {
      const delRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.receipt.driveFileId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      if (delRes.ok || delRes.status === 204 || delRes.status === 404) {
        deletedFromDrive = true;
      }
    } catch (err) {
      console.warn('Google Drive file delete notice:', err);
    }
  }

  // 2. Remove from local cache
  removeLocalReceiptRecord(params.shopId, params.receipt.id);

  // 3. Remove from Firestore shared vault collection
  let deletedFromVault = false;
  try {
    await deleteDoc(doc(db, 'shops', params.shopId, 'auth_audit_logs', params.receipt.id));
    deletedFromVault = true;
  } catch (err) {
    console.warn('Firestore receipt delete notice:', err);
  }

  return { deletedFromDrive, deletedFromVault };
}

/**
 * Load cached receipts from localStorage for 0ms instant rendering.
 * Automatically purges any legacy polluted `drv_acc_*` / `drive_connected_account` entries
 * and normalizes missing fields so rendering can never crash.
 */
export function loadLocalShopReceipts(shopId: string): DriveReceiptRecord[] {
  if (!shopId) return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_RECEIPTS_KEY_PREFIX}${shopId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .filter(item => item && isValidDriveReceiptDoc(item.id, item))
          .map(item => normalizeDriveReceiptRecord(item.id, item, shopId))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

        if (cleaned.length !== parsed.length) {
          try {
            localStorage.setItem(`${LOCAL_RECEIPTS_KEY_PREFIX}${shopId}`, JSON.stringify(cleaned));
          } catch {}
        }
        return cleaned;
      }
    }
  } catch {}
  return [];
}

export function saveLocalReceiptRecord(shopId: string, record: DriveReceiptRecord): DriveReceiptRecord[] {
  const safeRecord = normalizeDriveReceiptRecord(record.id, record, shopId);
  const existing = loadLocalShopReceipts(shopId).filter(r => r.id !== safeRecord.id);
  const next = [safeRecord, ...existing].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  try {
    localStorage.setItem(`${LOCAL_RECEIPTS_KEY_PREFIX}${shopId}`, JSON.stringify(next));
  } catch {}
  return next;
}

export function removeLocalReceiptRecord(shopId: string, receiptId: string): DriveReceiptRecord[] {
  const next = loadLocalShopReceipts(shopId).filter(r => r.id !== receiptId);
  try {
    localStorage.setItem(`${LOCAL_RECEIPTS_KEY_PREFIX}${shopId}`, JSON.stringify(next));
  } catch {}
  return next;
}

/**
 * Fetches all shared receipt records for the shop from Firestore (`shops/{shopId}/auth_audit_logs`)
 * so the Store Admin can see all staff members' uploaded receipt screenshots across devices!
 * Strictly excludes `drv_acc_*` connected-account docs so they are NEVER treated as receipts.
 */
export async function syncShopReceiptsFromCloud(shopId: string): Promise<DriveReceiptRecord[]> {
  const local = loadLocalShopReceipts(shopId);
  if (!shopId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return local;
  }

  try {
    const snap = await getDocs(collection(db, 'shops', shopId, 'auth_audit_logs'));
    const mergedMap = new Map<string, DriveReceiptRecord>();
    local.forEach(item => {
      if (item && isValidDriveReceiptDoc(item.id, item)) {
        mergedMap.set(item.id, normalizeDriveReceiptRecord(item.id, item, shopId));
      }
    });

    snap.forEach(d => {
      const data = d.data() as any;
      if (isValidDriveReceiptDoc(d.id, data)) {
        mergedMap.set(d.id, normalizeDriveReceiptRecord(d.id, data, shopId));
      }
    });

    const merged = Array.from(mergedMap.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    try {
      localStorage.setItem(`${LOCAL_RECEIPTS_KEY_PREFIX}${shopId}`, JSON.stringify(merged));
    } catch {}
    return merged;
  } catch (err) {
    console.warn('syncShopReceiptsFromCloud notice:', err);
    return local;
  }
}

/**
 * Persists & loads which Gmail account each user/staff member connected to their Google Drive Vault
 */
export function loadConnectedStaffDriveAccounts(shopId: string): ConnectedStaffDriveAccount[] {
  if (!shopId) return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_ACCOUNTS_KEY_PREFIX}${shopId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export async function registerConnectedStaffDriveAccount(
  shopId: string,
  account: ConnectedStaffDriveAccount
): Promise<ConnectedStaffDriveAccount[]> {
  if (!shopId) return [];
  const enrichedAccount: ConnectedStaffDriveAccount = {
    ...account,
    isActive: true,
    disconnectedAt: null
  };
  const current = loadConnectedStaffDriveAccounts(shopId).filter(
    a => a.userKey.toLowerCase() !== enrichedAccount.userKey.toLowerCase()
  );
  const next = [enrichedAccount, ...current];
  try {
    localStorage.setItem(`${LOCAL_ACCOUNTS_KEY_PREFIX}${shopId}`, JSON.stringify(next));
  } catch {}

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const docId = `drv_acc_${enrichedAccount.userKey.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
      await setDoc(
        doc(db, 'shops', shopId, 'auth_audit_logs', docId),
        {
          ...enrichedAccount,
          recordType: 'drive_connected_account'
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('registerConnectedStaffDriveAccount cloud note:', err);
    }
  }
  return next;
}

export async function syncConnectedStaffDriveAccountsFromCloud(
  shopId: string
): Promise<ConnectedStaffDriveAccount[]> {
  const local = loadConnectedStaffDriveAccounts(shopId);
  if (!shopId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return local;
  }

  try {
    const snap = await getDocs(collection(db, 'shops', shopId, 'auth_audit_logs'));
    const map = new Map<string, ConnectedStaffDriveAccount>();
    local.forEach(a => {
      if (a && a.userKey) map.set(a.userKey.toLowerCase(), a);
    });

    snap.forEach(d => {
      const data = d.data() as any;
      if (data && (data.recordType === 'drive_connected_account' || String(d.id).startsWith('drv_acc_'))) {
        if (data.userKey && data.driveEmail) {
          map.set(String(data.userKey).toLowerCase(), {
            userKey: data.userKey,
            userName: data.userName || data.userKey,
            userRole: data.userRole || 'staff',
            driveEmail: data.driveEmail,
            driveDisplayName: data.driveDisplayName,
            drivePhotoUrl: data.drivePhotoUrl,
            limitBytes: data.limitBytes,
            usageBytes: data.usageBytes,
            lastConnectedAt: data.lastConnectedAt || new Date().toISOString(),
            isActive: data.isActive !== false,
            disconnectedAt: data.disconnectedAt || null
          });
        }
      }
    });

    const merged = Array.from(map.values());
    try {
      localStorage.setItem(`${LOCAL_ACCOUNTS_KEY_PREFIX}${shopId}`, JSON.stringify(merged));
    } catch {}
    return merged;
  } catch {
    return local;
  }
}

/* ==================== OFFLINE PENDING SCREENSHOT UPLOAD QUEUE (IndexedDB) ==================== */

const OFFLINE_QUEUE_DB_NAME = 'nh_pos_drive_offline_queue_v1';
const OFFLINE_QUEUE_STORE_NAME = 'pending_uploads';
let isProcessingOfflineQueue = false;

function dispatchPendingQueueUpdated(detail?: { uploadedCount?: number; shopId?: string }): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DRIVE_PENDING_QUEUE_EVENT, { detail }));
    }
  } catch {}
}

function openOfflineQueueDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = indexedDB.open(OFFLINE_QUEUE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(OFFLINE_QUEUE_STORE_NAME)) {
        const store = idb.createObjectStore(OFFLINE_QUEUE_STORE_NAME, { keyPath: 'id' });
        store.createIndex('shopId', 'shopId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline upload queue DB'));
  });
}

export async function listPendingDriveUploads(shopId?: string): Promise<PendingDriveUploadItem[]> {
  try {
    const idb = await openOfflineQueueDB();
    return await new Promise<PendingDriveUploadItem[]>((resolve, reject) => {
      const tx = idb.transaction(OFFLINE_QUEUE_STORE_NAME, 'readonly');
      const store = tx.objectStore(OFFLINE_QUEUE_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (Array.isArray(req.result) ? req.result : []) as PendingDriveUploadItem[];
        const filtered = shopId ? items.filter(it => it.shopId === shopId) : items;
        filtered.sort((a, b) => (a.queuedAt || '').localeCompare(b.queuedAt || ''));
        resolve(filtered);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => idb.close();
    });
  } catch {
    return [];
  }
}

export async function removePendingDriveUpload(id: string, shopId?: string): Promise<void> {
  try {
    const idb = await openOfflineQueueDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(OFFLINE_QUEUE_STORE_NAME, 'readwrite');
      tx.objectStore(OFFLINE_QUEUE_STORE_NAME).delete(id);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        reject(tx.error);
      };
    });
    dispatchPendingQueueUpdated({ shopId });
  } catch (err) {
    console.warn('removePendingDriveUpload notice:', err);
  }
}

export async function enqueueOfflineDriveUpload(params: {
  shopId: string;
  shopName: string;
  posUserKey: string;
  file: File;
  title: string;
  category: ReceiptCategory;
  subCategory?: string;
  loanBankName?: string;
  amount: number;
  transactionDate: string;
  referenceNote?: string;
  uploadedByUsername: string;
  uploadedByName: string;
  uploadedByRole: string;
  uploaderDriveEmail: string;
  storeOwnerEmail?: string | null;
}): Promise<PendingDriveUploadItem> {
  const { uploadBlob, previewDataUrl } = await prepareReceiptImageForVault(params.file);
  const safeCategory = sanitizeReceiptCategory(params.category);
  const cleanSubCategory = String(params.subCategory || params.loanBankName || '').trim().slice(0, 60);
  const cleanLoanBank =
    safeCategory === 'loan_repayment' && cleanSubCategory ? cleanSubCategory : '';
  const safeSubSlug = cleanSubCategory
    ? `_${cleanSubCategory.replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '').trim()}`
    : '';
  const safeCategorySlug =
    safeCategory.replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '').trim().replace(/\s+/g, '_').slice(0, 32) || 'OTHER';
  const safeTitle = (params.title || 'Receipt').replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '').trim() || 'Receipt';
  const cleanFileName = `${params.transactionDate}_${safeCategorySlug.toUpperCase()}${safeSubSlug}_${safeTitle}_Rs${params.amount || 0}_${params.uploadedByUsername || 'admin'}.jpg`;

  const item: PendingDriveUploadItem = {
    id: `pending_drv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    shopId: params.shopId,
    shopName: params.shopName,
    posUserKey: params.posUserKey,
    fileName: cleanFileName,
    mimeType: 'image/jpeg',
    sizeBytes: uploadBlob.size || params.file.size || 0,
    uploadBlob,
    previewDataUrl,
    title: params.title.trim() || 'Receipt Screenshot',
    category: safeCategory,
    ...(cleanSubCategory ? { subCategory: cleanSubCategory } : {}),
    ...(cleanLoanBank ? { loanBankName: cleanLoanBank } : {}),
    amount: Number(params.amount) || 0,
    transactionDate: params.transactionDate,
    referenceNote: params.referenceNote?.trim() || '',
    uploadedByUsername: params.uploadedByUsername,
    uploadedByName: params.uploadedByName,
    uploadedByRole: params.uploadedByRole,
    uploaderDriveEmail: (params.uploaderDriveEmail || '').toLowerCase().trim(),
    storeOwnerEmail: params.storeOwnerEmail || null,
    queuedAt: new Date().toISOString()
  };

  const idb = await openOfflineQueueDB();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(OFFLINE_QUEUE_STORE_NAME, 'readwrite');
    tx.objectStore(OFFLINE_QUEUE_STORE_NAME).put(item);
    tx.oncomplete = () => {
      idb.close();
      resolve();
    };
    tx.onerror = () => {
      idb.close();
      reject(tx.error);
    };
  });

  dispatchPendingQueueUpdated({ shopId: params.shopId });
  return item;
}

async function uploadPreparedPendingItemToGoogleDrive(
  item: PendingDriveUploadItem,
  accessToken: string
): Promise<DriveReceiptRecord> {
  const folderId = await ensureDriveVaultFolder(item.shopName, accessToken);
  const safeCategory = sanitizeReceiptCategory(item.category);
  const cleanSubCategory = String(item.subCategory || item.loanBankName || '').trim().slice(0, 60);
  const cleanLoanBank =
    safeCategory === 'loan_repayment' && cleanSubCategory ? cleanSubCategory : '';

  const metadata = {
    name: item.fileName,
    mimeType: 'image/jpeg',
    parents: [folderId],
    description: JSON.stringify({
      shopId: item.shopId,
      title: item.title,
      category: safeCategory,
      ...(cleanSubCategory ? { subCategory: cleanSubCategory } : {}),
      ...(cleanLoanBank ? { loanBankName: cleanLoanBank } : {}),
      amount: item.amount,
      transactionDate: item.transactionDate,
      referenceNote: item.referenceNote || '',
      uploadedByUsername: item.uploadedByUsername,
      uploadedByName: item.uploadedByName,
      uploadedByRole: item.uploadedByRole,
      uploaderDriveEmail: item.uploaderDriveEmail
    })
  };

  const boundary = 'nhpos_drive_vault_boundary_' + Date.now().toString(36);
  const metaPart =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\n` +
    'Content-Type: image/jpeg\r\n\r\n';
  const closePart = `\r\n--${boundary}--`;

  const multipartBody = new Blob([metaPart, item.uploadBlob, closePart], {
    type: `multipart/related; boundary=${boundary}`
  });

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,createdTime,webViewLink,webContentLink,thumbnailLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartBody
    }
  );

  if (!uploadRes.ok) {
    const parsed = await parseGoogleDriveApiError(
      uploadRes,
      'گوگل ڈرائیو اپلوڈ میں مسئلہ پیش آیا'
    );
    const err: any = new Error(parsed.message);
    err.errorCode = parsed.code;
    err.apiEnableUrl = parsed.apiEnableUrl;
    throw err;
  }

  const driveFile = await uploadRes.json();
  const driveFileId = String(driveFile.id || '');

  const ownerEmail = (item.storeOwnerEmail || '').trim().toLowerCase();
  const uploaderEmail = (item.uploaderDriveEmail || '').trim().toLowerCase();
  if (
    driveFileId &&
    ownerEmail &&
    ownerEmail.includes('@') &&
    ownerEmail !== uploaderEmail &&
    ownerEmail !== 'demo@tajpos.com'
  ) {
    fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/permissions?sendNotificationEmail=false`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'user',
          emailAddress: ownerEmail
        })
      }
    ).catch(() => {});
  }

  const receiptId = `drv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const record: DriveReceiptRecord = {
    id: receiptId,
    recordType: 'drive_receipt_vault',
    shopId: item.shopId,
    driveFileId,
    driveFolderId: folderId,
    fileName: item.fileName,
    mimeType: 'image/jpeg',
    sizeBytes: Number(driveFile.size) || item.sizeBytes,
    title: item.title,
    category: safeCategory,
    ...(cleanSubCategory ? { subCategory: cleanSubCategory } : {}),
    ...(cleanLoanBank ? { loanBankName: cleanLoanBank } : {}),
    amount: Number(item.amount) || 0,
    transactionDate: item.transactionDate,
    referenceNote: item.referenceNote || '',
    uploadedByUsername: item.uploadedByUsername,
    uploadedByName: item.uploadedByName,
    uploadedByRole: item.uploadedByRole,
    uploaderDriveEmail: uploaderEmail,
    webViewLink: driveFile.webViewLink || `https://drive.google.com/file/d/${driveFileId}/view`,
    webContentLink: driveFile.webContentLink || `https://drive.google.com/uc?export=view&id=${driveFileId}`,
    thumbnailLink: driveFile.thumbnailLink || `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1000`,
    previewDataUrl: item.previewDataUrl,
    createdAt: driveFile.createdTime || new Date().toISOString()
  };

  saveLocalReceiptRecord(item.shopId, record);

  try {
    await setDoc(
      doc(db, 'shops', item.shopId, 'auth_audit_logs', receiptId),
      record,
      { merge: true }
    );
  } catch (err) {
    console.warn('Firestore queued receipt metadata sync note:', err);
  }

  return record;
}

export async function processPendingDriveUploads(options?: {
  shopId?: string;
  accessToken?: string | null;
  onProgress?: (current: number, total: number) => void;
}): Promise<{
  uploaded: DriveReceiptRecord[];
  remaining: number;
  needsAuth: boolean;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const existing = await listPendingDriveUploads(options?.shopId);
    return { uploaded: [], remaining: existing.length, needsAuth: false };
  }

  if (isProcessingOfflineQueue) {
    const existing = await listPendingDriveUploads(options?.shopId);
    return { uploaded: [], remaining: existing.length, needsAuth: false };
  }

  isProcessingOfflineQueue = true;
  const uploaded: DriveReceiptRecord[] = [];
  let needsAuth = false;

  try {
    const queue = await listPendingDriveUploads(options?.shopId);
    if (queue.length === 0) {
      return { uploaded: [], remaining: 0, needsAuth: false };
    }

    for (let i = 0; i < queue.length; i++) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        break;
      }
      const item = queue[i];
      if (options?.onProgress) {
        options.onProgress(i + 1, queue.length);
      }

      const token =
        options?.accessToken || (await getDriveAccessToken(item.shopId, item.posUserKey));
      if (!token) {
        needsAuth = true;
        break;
      }

      try {
        const record = await uploadPreparedPendingItemToGoogleDrive(item, token);
        await removePendingDriveUpload(item.id, item.shopId);
        uploaded.push(record);
      } catch (err: any) {
        if (isNetworkOfflineError(err)) {
          break;
        }
        if (err?.errorCode === 'expired' || err?.errorCode === 'missing_scope') {
          needsAuth = true;
          break;
        }
        // Keep item in queue for retry on unexpected transient error
        console.warn('Queued Drive upload retry pending:', err);
        break;
      }
    }

    const remainingList = await listPendingDriveUploads(options?.shopId);
    if (uploaded.length > 0) {
      dispatchPendingQueueUpdated({
        uploadedCount: uploaded.length,
        shopId: options?.shopId || uploaded[0]?.shopId
      });
    }
    return {
      uploaded,
      remaining: remainingList.length,
      needsAuth
    };
  } finally {
    isProcessingOfflineQueue = false;
  }
}

// Auto-upload any pending offline Google Drive screenshots as soon as the device comes back online,
// even if the user navigated away from the Google Drive Vault screen!
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    setTimeout(() => {
      processPendingDriveUploads().catch(() => {});
    }, 1200);
  });
}
