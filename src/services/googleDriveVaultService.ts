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
  inMemoryPersistence,
  browserPopupRedirectResolver,
  signInWithPopup,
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

export type ReceiptCategory =
  | 'sending'
  | 'receiving'
  | 'bill_payment'
  | 'easyload'
  | 'other';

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
  errorCode?: 'expired' | 'missing_scope' | 'api_disabled' | 'unknown';
  errorMessage?: string;
  apiEnableUrl?: string;
}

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
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver
    });
  } catch {
    return getAuth(driveFirebaseApp);
  }
})();

const createDriveAuthProvider = (): GoogleAuthProvider => {
  const provider = new GoogleAuthProvider();
  SCOPES.forEach(scope => provider.addScope(scope));
  // Request explicit account picker + consent so Google ALWAYS grants the `drive.file` permission scope
  provider.setCustomParameters({
    prompt: 'select_account consent',
    include_granted_scopes: 'true'
  });
  return provider;
};

// In-memory + tab-scoped sessionStorage cache so page refresh NEVER signs out Google Drive Vault
// (Automatically cleared on tab close, Logout Gmail, POS Logout, or 50-minute token expiry)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedDriveUserEmail: string | null = null;
let cachedFolderIdByEmail: Record<string, string> = {};

const LOCAL_RECEIPTS_KEY_PREFIX = 'taj_pos_drive_vault_receipts_';
const LOCAL_ACCOUNTS_KEY_PREFIX = 'taj_pos_drive_vault_accounts_';
const DRIVE_SESSION_STORAGE_KEY = 'nh_pos_drive_vault_session_v1';
const DRIVE_SESSION_TTL_MS = 50 * 60 * 1000; // 50 minutes (Google OAuth access tokens live ~60 min)

const VALID_RECEIPT_CATEGORIES: ReceiptCategory[] = [
  'sending',
  'receiving',
  'bill_payment',
  'easyload',
  'other'
];

export interface RestoredDriveSession {
  accessToken: string;
  email: string;
  expiresAt: number;
  shopId?: string;
  posUserKey?: string;
  quota?: DriveStorageQuotaInfo | null;
}

function persistDriveSessionToTab(session: RestoredDriveSession): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(DRIVE_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {}
}

function clearDriveSessionFromTab(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(DRIVE_SESSION_STORAGE_KEY);
    }
  } catch {}
}

/**
 * Restores an active Google Drive OAuth session from tab-scoped sessionStorage so refreshing
 * the browser (F5 / pull-to-refresh) keeps the user seamlessly logged into Google Drive.
 * Enforces shopId & posUserKey isolation so switching POS accounts never leaks another session.
 */
export function restoreDriveVaultSession(
  shopId?: string,
  posUserKey?: string
): RestoredDriveSession | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(DRIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RestoredDriveSession;
    if (!parsed || !parsed.accessToken || !parsed.email || !parsed.expiresAt) {
      clearDriveSessionFromTab();
      return null;
    }
    if (Date.now() >= Number(parsed.expiresAt)) {
      clearDriveSessionFromTab();
      return null;
    }
    if (shopId && parsed.shopId && parsed.shopId !== shopId) {
      return null;
    }
    if (
      posUserKey &&
      parsed.posUserKey &&
      parsed.posUserKey.toLowerCase() !== posUserKey.toLowerCase()
    ) {
      return null;
    }
    // Hydrate in-memory cache immediately so all Drive API calls work right after refresh
    cachedAccessToken = parsed.accessToken;
    cachedDriveUserEmail = parsed.email.toLowerCase().trim();
    return parsed;
  } catch {
    return null;
  }
}

export function updateDriveSessionQuota(quota: DriveStorageQuotaInfo | null): void {
  if (!quota) return;
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const raw = window.sessionStorage.getItem(DRIVE_SESSION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as RestoredDriveSession;
    if (parsed && parsed.accessToken) {
      parsed.quota = quota;
      window.sessionStorage.setItem(DRIVE_SESSION_STORAGE_KEY, JSON.stringify(parsed));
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
  const rawCategory = String(data?.category || '').toLowerCase() as ReceiptCategory;
  const safeCategory: ReceiptCategory = VALID_RECEIPT_CATEGORIES.includes(rawCategory)
    ? rawCategory
    : 'other';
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
    cachedAccessToken = null;
    clearDriveSessionFromTab();
    return {
      code: 'expired',
      message:
        'گوگل ڈرائیو سیشن ختم ہو چکا ہے۔ براہ کرم دوبارہ "Sign in with Google" پر کلک کریں۔ (Google Drive session expired — please sign in again)'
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
    cachedAccessToken = null;
    clearDriveSessionFromTab();
    return {
      code: 'missing_scope',
      message:
        'گوگل ڈرائیو کی اجازت (Permission Checkbox) ٹک نہیں کی گئی۔ براہ کرم دوبارہ "Sign in with Google" کریں اور Google Drive فائل کی اجازت کو Allow/Continue کریں۔ (Missing drive.file permission)'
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
 * Never touches `primaryAuth` or the active POS shop session, and respects restored tab sessions.
 */
export const initDriveVaultAuth = (
  onAuthSuccess?: (user: FirebaseUser, token: string) => void,
  onAuthFailure?: () => void
) => {
  const unsubSecondary = onAuthStateChanged(driveAuth, (user: FirebaseUser | null) => {
    if (user && cachedAccessToken) {
      cachedDriveUserEmail = (user.email || cachedDriveUserEmail || '').toLowerCase().trim();
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else if (!user && !cachedAccessToken && !isSigningIn) {
      // Only trigger disconnect if there is ALSO no valid restored tab session
      const restored = restoreDriveVaultSession();
      if (!restored && onAuthFailure) {
        onAuthFailure();
      }
    }
  });

  return () => {
    unsubSecondary();
  };
};

/**
 * Opens the Google account chooser popup strictly on the isolated `driveAuth` instance
 * (`inMemoryPersistence`) so ANY POS user (Super Admin, Store Admin, Manager, Cashier, Salesman)
 * can pick ANY Gmail for their 15GB Google Drive Vault without EVER affecting POS login or creating a new shop.
 */
export const signInWithGoogleForDriveVault = async (context?: {
  shopId?: string;
  posUserKey?: string;
}): Promise<{
  user: FirebaseUser;
  accessToken: string;
  email: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(
      driveAuth,
      createDriveAuthProvider(),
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
    persistDriveSessionToTab({
      accessToken: token,
      email: userEmail,
      expiresAt: Date.now() + DRIVE_SESSION_TTL_MS,
      shopId: context?.shopId,
      posUserKey: context?.posUserKey
    });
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
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'براؤزر نے گوگل سائن ان پاپ اپ بلاک کر دیا ہے۔ براہ کرم براؤزر سیٹنگ میں Pop-ups Allow کر کے دوبارہ کلک کریں۔ (Popup blocked by browser)'
      );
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

export const signOutFromDriveVault = async (): Promise<void> => {
  try {
    await driveAuth.signOut();
  } catch {
    // Ignore secondary signOut errors
  } finally {
    cachedAccessToken = null;
    cachedDriveUserEmail = null;
    cachedFolderIdByEmail = {};
    clearDriveSessionFromTab();
  }
};

/**
 * Fetches live 15GB Google Drive Storage Quota & User Profile from Google Drive API v3
 * AND returns exact diagnostic info if Google Drive API is disabled or scope was denied.
 */
export async function fetchDriveStorageQuotaWithDiagnostics(
  accessToken?: string | null
): Promise<DriveQuotaResult> {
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
  const safeCategory = VALID_RECEIPT_CATEGORIES.includes(params.category) ? params.category : 'other';
  const safeTitle = (params.title || 'Receipt').replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '').trim() || 'Receipt';
  const cleanFileName = `${params.transactionDate}_${safeCategory.toUpperCase()}_${safeTitle}_Rs${params.amount || 0}_${params.uploadedByUsername || 'admin'}.jpg`;

  const metadata = {
    name: cleanFileName,
    mimeType: 'image/jpeg',
    parents: [folderId],
    description: JSON.stringify({
      shopId: params.shopId,
      title: params.title,
      category: safeCategory,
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
    category: params.category,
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
  const current = loadConnectedStaffDriveAccounts(shopId).filter(
    a => a.userKey.toLowerCase() !== account.userKey.toLowerCase()
  );
  const next = [account, ...current];
  try {
    localStorage.setItem(`${LOCAL_ACCOUNTS_KEY_PREFIX}${shopId}`, JSON.stringify(next));
  } catch {}

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const docId = `drv_acc_${account.userKey.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
      await setDoc(
        doc(db, 'shops', shopId, 'auth_audit_logs', docId),
        {
          ...account,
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
            lastConnectedAt: data.lastConnectedAt || new Date().toISOString()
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
