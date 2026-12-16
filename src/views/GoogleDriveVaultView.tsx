/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 15GB Google Drive Receipt & Bill Screenshot Vault View
 * - Official "Sign in with Google" account chooser (`prompt: 'select_account'`) so each
 *   Admin or Staff member can connect their own personal 15GB Google Drive account.
 * - Store Admin can view all staff members' connected Gmail accounts and inspect all
 *   uploaded receipt/bill screenshots across the team.
 * - Mobile-First Adjustable Views:
 *   1) Grid 2x (2 columns on mobile — default balanced view)
 *   2) Grid 1x (1 large readable card per row on mobile for checking TID/details)
 *   3) Grid 3x (3 compact thumbnails per row on mobile)
 *   4) List View (Detailed horizontal rows with thumbnail, party, amount, staff & Gmail info)
 * - Full-screen Screenshot Inspector (Lightbox) with Zoom (1x..3x), Rotate 90°, Prev/Next,
 *   Open in Google Drive, Download, and Mandatory Delete Confirmation Modal.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Cloud,
  Upload,
  Search,
  LayoutGrid,
  List as ListIcon,
  Columns2,
  Grid3X3,
  Square,
  Trash2,
  ExternalLink,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  UserCheck,
  Users,
  Calendar,
  FileImage,
  ShieldCheck,
  LogOut,
  Camera,
  Eye,
  ArrowLeft,
  HardDrive,
  Filter,
  Plus,
  Building2
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import {
  DriveReceiptRecord,
  BuiltInReceiptCategory,
  ReceiptCategory,
  BUILT_IN_RECEIPT_CATEGORIES,
  loadCustomReceiptCategories,
  addCustomReceiptCategory,
  removeCustomReceiptCategory,
  DEFAULT_LOAN_REPAYMENT_BANKS,
  loadAllSubCategoriesMap,
  addSubCategoryToCategory,
  removeSubCategoryFromCategory,
  DriveStorageQuotaInfo,
  ConnectedStaffDriveAccount,
  initDriveVaultAuth,
  signInWithGoogleForDriveVault,
  signInWithGoogleRedirectForDriveVault,
  consumeDriveRedirectResult,
  disconnectDriveVaultExplicitly,
  persistPermanentDriveBinding,
  getDriveAccessToken,
  getConnectedDriveEmailInMemory,
  restoreDriveVaultSession,
  updateDriveSessionQuota,
  fetchDriveStorageQuota,
  fetchDriveStorageQuotaWithDiagnostics,
  uploadReceiptToGoogleDrive,
  deleteReceiptFromDriveAndVault,
  loadLocalShopReceipts,
  syncShopReceiptsFromCloud,
  loadConnectedStaffDriveAccounts,
  registerConnectedStaffDriveAccount,
  syncConnectedStaffDriveAccountsFromCloud,
  PendingDriveUploadItem,
  DRIVE_PENDING_QUEUE_EVENT,
  isNetworkOfflineError,
  listPendingDriveUploads,
  removePendingDriveUpload,
  enqueueOfflineDriveUpload,
  processPendingDriveUploads
} from '../services/googleDriveVaultService';

type VaultViewMode = 'grid_2' | 'grid_1' | 'grid_3' | 'list';

const VIEW_MODE_STORAGE_KEY = 'taj_pos_drive_vault_view_mode';

interface CategoryDisplayMeta {
  label: string;
  urduOnly: string;
  urduLabel: string;
  badgeClass: string;
  dotClass: string;
  isCustom?: boolean;
}

const CATEGORY_META: Record<BuiltInReceiptCategory, CategoryDisplayMeta> = {
  sending: {
    label: 'Sending',
    urduOnly: 'پیمنٹ بھیجی',
    urduLabel: 'پیمنٹ بھیجی (Sending)',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500'
  },
  receiving: {
    label: 'Receiving',
    urduOnly: 'پیمنٹ وصول',
    urduLabel: 'پیمنٹ وصول (Receiving)',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500'
  },
  bill_payment: {
    label: 'Bill Payment',
    urduOnly: 'بل ادائیگی',
    urduLabel: 'بل ادائیگی (Bill Payment)',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500'
  },
  loan_repayment: {
    label: 'Loan Repayment',
    urduOnly: 'قرض ادائیگی',
    urduLabel: 'قرض ادائیگی (Loan Repayment)',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotClass: 'bg-violet-500'
  },
  easyload: {
    label: 'EasyLoad / Wallet',
    urduOnly: 'لوڈ / موبائل والٹ',
    urduLabel: 'ایزی لوڈ / موبائل والٹ',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500'
  },
  other: {
    label: 'Other Receipt',
    urduOnly: 'دیگر رسید',
    urduLabel: 'دیگر رسید (Other)',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500'
  }
};

const CUSTOM_CATEGORY_PALETTE = [
  { badgeClass: 'bg-teal-50 text-teal-700 border-teal-200', dotClass: 'bg-teal-500' },
  { badgeClass: 'bg-rose-50 text-rose-700 border-rose-200', dotClass: 'bg-rose-500' },
  { badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200', dotClass: 'bg-cyan-500' },
  { badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200', dotClass: 'bg-fuchsia-500' },
  { badgeClass: 'bg-orange-50 text-orange-700 border-orange-200', dotClass: 'bg-orange-500' }
];

function getCategoryMeta(catKey: ReceiptCategory): CategoryDisplayMeta {
  const lower = String(catKey || 'other').trim().toLowerCase() as BuiltInReceiptCategory;
  if (CATEGORY_META[lower]) {
    return CATEGORY_META[lower];
  }
  const cleanLabel = String(catKey || 'Other').trim() || 'Other';
  let hash = 0;
  for (let i = 0; i < cleanLabel.length; i += 1) {
    hash = (hash * 31 + cleanLabel.charCodeAt(i)) >>> 0;
  }
  const style = CUSTOM_CATEGORY_PALETTE[hash % CUSTOM_CATEGORY_PALETTE.length];
  return {
    label: cleanLabel,
    urduOnly: '',
    urduLabel: cleanLabel,
    badgeClass: style.badgeClass,
    dotClass: style.dotClass,
    isCustom: true
  };
}

function formatBytesToGB(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0.00 GB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb < 0.01) {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  }
  return `${gb.toFixed(2)} GB`;
}

function formatBytesToKB(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  const kb = bytes / 1024;
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(2)} MB`;
  }
  return `${Math.round(kb)} KB`;
}

function getTodayLocalIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatVaultDisplayDate(isoDate?: string): string {
  const raw = String(isoDate || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return raw || getTodayLocalIsoDate();
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec'
  ];
  const monthLabel = months[monthIdx] || match[2];
  return `${String(day).padStart(2, '0')} ${monthLabel} ${year}`;
}

export const GoogleDriveVaultView: React.FC = () => {
  const { currentUser, currentShop, setActiveView, registerBackHandler } = usePOS();

  const shopId = currentShop?.id || currentUser?.shopId || 'default_shop';
  const shopName = currentShop?.shop_name || 'NH POS Shop';
  const currentUsername = currentUser?.username || currentUser?.email || 'admin';
  const currentDisplayName = currentUser?.name || currentUsername;
  const currentUserRole = currentUser?.role || 'admin';

  const isStoreAdmin = Boolean(
    currentUser?.role === 'admin' ||
      currentUser?.role === 'super_admin' ||
      currentUser?.isGoogleUser
  );

  // Check Super Admin package permission AND Store Admin staff permission for 15GB Google Drive Vault
  const syncPolicy = superAdminService.getShopEffectiveSyncPolicy(shopId);
  const userLockCheck = superAdminService.isModuleUnlockedForUser('google_drive_vault', {
    ...currentUser,
    shopId
  });
  const isVaultAllowed =
    currentUser?.role === 'super_admin' ||
    (syncPolicy.allowGoogleDriveVault && userLockCheck.unlocked);

  // View Mode (Persisted in localStorage so user's preferred mobile layout is remembered)
  const [viewMode, setViewMode] = useState<VaultViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY) as VaultViewMode;
      if (saved === 'grid_1' || saved === 'grid_2' || saved === 'grid_3' || saved === 'list') {
        return saved;
      }
    } catch {}
    return 'grid_2';
  });

  const handleChangeViewMode = (mode: VaultViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {}
  };

  // Connected Google Drive OAuth State (restored across page refresh from tab-scoped sessionStorage)
  const restoredSession = useMemo(
    () => restoreDriveVaultSession(shopId, currentUsername),
    [shopId, currentUsername]
  );
  const [accessToken, setAccessToken] = useState<string | null>(
    () => restoredSession?.accessToken || null
  );
  const [connectedEmail, setConnectedEmail] = useState<string | null>(
    () => restoredSession?.email || getConnectedDriveEmailInMemory(shopId, currentUsername)
  );
  const [quotaInfo, setQuotaInfo] = useState<DriveStorageQuotaInfo | null>(
    () => restoredSession?.quota || null
  );
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isRefreshingCloud, setIsRefreshingCloud] = useState(false);

  // Shop Receipts & Connected Staff Accounts
  const [receipts, setReceipts] = useState<DriveReceiptRecord[]>(() =>
    loadLocalShopReceipts(shopId)
  );
  const [staffAccounts, setStaffAccounts] = useState<ConnectedStaffDriveAccount[]>(() =>
    loadConnectedStaffDriveAccounts(shopId)
  );
  const [pendingUploads, setPendingUploads] = useState<PendingDriveUploadItem[]>([]);
  const [isSyncingPendingQueue, setIsSyncingPendingQueue] = useState(false);
  const [isOnlineState, setIsOnlineState] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ReceiptCategory>('all');
  const [selectedSubCategoryFilter, setSelectedSubCategoryFilter] = useState<string>('all');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('');

  // Custom Receipt Categories & Per-Category Sub-Categories (Defaults + Shop Custom)
  const [customCategories, setCustomCategories] = useState<string[]>(() =>
    loadCustomReceiptCategories(shopId)
  );
  const [subCategoriesMap, setSubCategoriesMap] = useState<Record<string, string[]>>(() =>
    loadAllSubCategoriesMap(shopId)
  );

  // Unified Add Category / Sub-Category state (Upload Modal)
  const [showAddCategoryInput, setShowAddCategoryInput] = useState(false);
  const [addCategoryMode, setAddCategoryMode] = useState<'main' | 'sub'>('main');
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [targetParentCategory, setTargetParentCategory] = useState<ReceiptCategory>('sending');

  // Unified Add Category / Sub-Category state (Main Filter Bar)
  const [showFilterAddCategoryInput, setShowFilterAddCategoryInput] = useState(false);
  const [filterAddCategoryMode, setFilterAddCategoryMode] = useState<'main' | 'sub'>('main');
  const [newFilterCategoryInput, setNewFilterCategoryInput] = useState('');
  const [filterTargetParentCategory, setFilterTargetParentCategory] =
    useState<ReceiptCategory>('loan_repayment');

  // Selected Sub-Category in Upload Modal (works for loan_repayment banks & any other category!)
  const [selectedUploadSubCategory, setSelectedUploadSubCategory] = useState<string>('');

  useEffect(() => {
    setCustomCategories(loadCustomReceiptCategories(shopId));
    setSubCategoriesMap(loadAllSubCategoriesMap(shopId));
  }, [shopId]);

  const allCategoryKeys = useMemo<ReceiptCategory[]>(() => {
    const list: ReceiptCategory[] = [...BUILT_IN_RECEIPT_CATEGORIES];
    const seen = new Set<string>(list.map(c => c.toLowerCase()));
    for (const c of customCategories) {
      const clean = String(c || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    for (const r of receipts) {
      const clean = String(r.category || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    return list;
  }, [customCategories, receipts]);

  const getSubCategoriesFor = (catKey: ReceiptCategory): string[] => {
    const normalizedKey = String(catKey || 'other').trim().toLowerCase();
    const saved = subCategoriesMap[normalizedKey] || [];
    const seen = new Set<string>(saved.map(s => s.toLowerCase()));
    const merged = [...saved];
    for (const r of receipts) {
      if (String(r.category || '').trim().toLowerCase() !== normalizedKey) continue;
      const sub = String(r.subCategory || r.loanBankName || '').trim();
      if (sub && !seen.has(sub.toLowerCase())) {
        seen.add(sub.toLowerCase());
        merged.push(sub);
      }
    }
    return merged;
  };

  const handleSaveCategoryOrSubInModal = () => {
    const raw = newCategoryInput.trim();
    if (!raw) return;
    if (addCategoryMode === 'main') {
      const { categories, addedCategory } = addCustomReceiptCategory(shopId, raw);
      if (!addedCategory) return;
      setCustomCategories(categories);
      setUploadCategory(addedCategory);
      setSelectedUploadSubCategory('');
    } else {
      const parentCat = targetParentCategory || uploadCategory || 'sending';
      const { map, addedName } = addSubCategoryToCategory(shopId, parentCat, raw);
      if (!addedName) return;
      setSubCategoriesMap(map);
      setUploadCategory(parentCat);
      setSelectedUploadSubCategory(addedName);
    }
    setNewCategoryInput('');
    setShowAddCategoryInput(false);
  };

  const handleSaveCategoryOrSubFromFilter = () => {
    const raw = newFilterCategoryInput.trim();
    if (!raw) return;
    if (filterAddCategoryMode === 'main') {
      const { categories, addedCategory } = addCustomReceiptCategory(shopId, raw);
      if (!addedCategory) return;
      setCustomCategories(categories);
      setSelectedCategory(addedCategory);
      setSelectedSubCategoryFilter('all');
    } else {
      const parentCat =
        filterTargetParentCategory ||
        (selectedCategory !== 'all' ? selectedCategory : 'loan_repayment');
      const { map, addedName } = addSubCategoryToCategory(shopId, parentCat, raw);
      if (!addedName) return;
      setSubCategoriesMap(map);
      setSelectedCategory(parentCat);
      setSelectedSubCategoryFilter(addedName);
    }
    setNewFilterCategoryInput('');
    setShowFilterAddCategoryInput(false);
  };

  const handleRemoveCustomCategory = (catName: string) => {
    const next = removeCustomReceiptCategory(shopId, catName);
    setCustomCategories(next);
    if (uploadCategory.toLowerCase() === catName.toLowerCase()) {
      setUploadCategory('sending');
      setSelectedUploadSubCategory('');
    }
    if (selectedCategory.toLowerCase() === catName.toLowerCase()) {
      setSelectedCategory('all');
      setSelectedSubCategoryFilter('all');
    }
  };

  const handleRemoveSubCategory = (parentCat: ReceiptCategory, subName: string) => {
    const nextMap = removeSubCategoryFromCategory(shopId, parentCat, subName);
    setSubCategoriesMap(nextMap);
    if (selectedUploadSubCategory.toLowerCase() === subName.toLowerCase()) {
      setSelectedUploadSubCategory('');
    }
    if (selectedSubCategoryFilter.toLowerCase() === subName.toLowerCase()) {
      setSelectedSubCategoryFilter('all');
    }
  };

  // Upload Form / Modal State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState<ReceiptCategory>('sending');
  const [uploadAmount, setUploadAmount] = useState('');
  const [uploadDate, setUploadDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [uploadReferenceNote, setUploadReferenceNote] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Full-Screen Screenshot Inspector (Lightbox) State
  const [inspectedReceiptId, setInspectedReceiptId] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [rotationDeg, setRotationDeg] = useState<number>(0);

  // Mandatory Delete Confirmation Modal State
  const [receiptPendingDelete, setReceiptPendingDelete] = useState<DriveReceiptRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // UI Status Banner / Feedback
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
    actionUrl?: string;
    actionLabel?: string;
    onActionClick?: () => void;
    sticky?: boolean;
  } | null>(null);

  const showFeedback = (
    type: 'success' | 'error' | 'info',
    message: string,
    options?: {
      actionUrl?: string;
      actionLabel?: string;
      onActionClick?: () => void;
      sticky?: boolean;
    }
  ) => {
    setFeedbackBanner({
      type,
      message,
      actionUrl: options?.actionUrl,
      actionLabel: options?.actionLabel,
      onActionClick: options?.onActionClick,
      sticky: options?.sticky
    });
    if (!options?.sticky) {
      setTimeout(() => {
        setFeedbackBanner(prev => (prev?.message === message ? null : prev));
      }, type === 'error' ? 14000 : 5500);
    }
  };

  // Register hardware back button handlers for modals
  useEffect(() => {
    if (!inspectedReceiptId) return;
    return registerBackHandler(() => {
      setInspectedReceiptId(null);
      return true;
    });
  }, [inspectedReceiptId, registerBackHandler]);

  useEffect(() => {
    if (!showUploadModal) return;
    return registerBackHandler(() => {
      if (!isUploading) setShowUploadModal(false);
      return true;
    });
  }, [showUploadModal, isUploading, registerBackHandler]);

  useEffect(() => {
    if (!receiptPendingDelete) return;
    return registerBackHandler(() => {
      if (!isDeleting) setReceiptPendingDelete(null);
      return true;
    });
  }, [receiptPendingDelete, isDeleting, registerBackHandler]);

  // Initialize Google Drive Auth listener, handle Redirect sign-in completion & restore permanent cloud/local binding
  useEffect(() => {
    let isMounted = true;

    const unsubscribe = initDriveVaultAuth(async (user, token) => {
      if (!isMounted) return;
      const email = (user.email || '').toLowerCase().trim();
      setAccessToken(token);
      if (email) {
        setConnectedEmail(email);
        persistPermanentDriveBinding({
          email,
          shopId,
          posUserKey: currentUsername,
          accessToken: token
        });
      }
      const quotaRes = await fetchDriveStorageQuotaWithDiagnostics(token);
      if (isMounted && quotaRes.quota) {
        setQuotaInfo(quotaRes.quota);
        updateDriveSessionQuota(quotaRes.quota, shopId, currentUsername);
      }
    });

    // 1. Synchronously restore permanent local binding (survives PWA close/reopen & reboot!)
    const activeBinding = restoreDriveVaultSession(shopId, currentUsername);
    if (activeBinding) {
      setConnectedEmail(activeBinding.email);
      setAccessToken(activeBinding.accessToken);
      if (activeBinding.quota) setQuotaInfo(activeBinding.quota);

      if (activeBinding.accessToken) {
        fetchDriveStorageQuotaWithDiagnostics(activeBinding.accessToken).then(quotaRes => {
          if (!isMounted) return;
          if (quotaRes.quota) {
            setQuotaInfo(quotaRes.quota);
            updateDriveSessionQuota(quotaRes.quota, shopId, currentUsername);
          } else if (quotaRes.errorCode === 'expired') {
            // Keep connectedEmail & quotaInfo PERMANENTLY intact; only mark token for refresh on next upload!
            setAccessToken(null);
          } else if (quotaRes.errorCode === 'api_disabled' && quotaRes.errorMessage) {
            showFeedback('error', quotaRes.errorMessage, {
              actionUrl: quotaRes.apiEnableUrl,
              actionLabel: 'Enable Google Drive API (Google Cloud Console)',
              sticky: true
            });
          }
        });
      }
    } else {
      setAccessToken(null);
      setConnectedEmail(null);
      setQuotaInfo(null);
    }

    // 2. Check if returning from Direct Redirect Google Sign-In (Android PWA fallback)
    consumeDriveRedirectResult({ shopId, posUserKey: currentUsername }).then(async res => {
      if (!isMounted || !res) return;
      setAccessToken(res.accessToken);
      setConnectedEmail(res.email);
      const quotaRes = await fetchDriveStorageQuotaWithDiagnostics(res.accessToken);
      const quota = quotaRes.quota;
      if (isMounted && quota) {
        setQuotaInfo(quota);
        updateDriveSessionQuota(quota, shopId, currentUsername);
      }
      const updatedAccounts = await registerConnectedStaffDriveAccount(shopId, {
        userKey: currentUsername,
        userName: currentDisplayName,
        userRole: currentUserRole,
        driveEmail: res.email,
        driveDisplayName: quota?.displayName || res.user.displayName || currentDisplayName,
        drivePhotoUrl: quota?.photoUrl || res.user.photoURL || undefined,
        limitBytes: quota?.limitBytes,
        usageBytes: quota?.usageBytes,
        lastConnectedAt: new Date().toISOString(),
        isActive: true
      });
      if (isMounted) {
        setStaffAccounts(updatedAccounts);
        showFeedback(
          'success',
          `✅ گوگل ڈرائیو (${res.email}) مستقل طور پر کنیکٹ ہو گیا! اب ایپ بند کرنے یا دوبارہ کھولنے پر بھی لاگ آؤٹ نہیں ہوگا۔`
        );
      }
    });

    // 3. Load cloud receipts + connected accounts (AND auto-restore permanent binding from Firestore even after app uninstall/reinstall!)
    handleRefreshFromCloud(true);

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [shopId, currentUsername]);

  const handleRefreshFromCloud = async (silent = false) => {
    if (!silent) setIsRefreshingCloud(true);
    try {
      const [cloudReceipts, cloudAccounts] = await Promise.all([
        syncShopReceiptsFromCloud(shopId),
        syncConnectedStaffDriveAccountsFromCloud(shopId)
      ]);
      setReceipts(cloudReceipts);
      setStaffAccounts(cloudAccounts);

      // PERMANENT CLOUD RECOVERY (Survives app uninstall/reinstall & new devices!):
      // If local binding doesn't exist yet, restore this user's active cloud Gmail binding from Firestore!
      const localBinding = restoreDriveVaultSession(shopId, currentUsername);
      if (!localBinding) {
        const cloudSelf = cloudAccounts.find(
          a =>
            a.userKey.toLowerCase() === currentUsername.toLowerCase() &&
            a.isActive !== false &&
            Boolean(a.driveEmail)
        );
        if (cloudSelf) {
          const restoredQuota: DriveStorageQuotaInfo | null =
            cloudSelf.limitBytes && cloudSelf.limitBytes > 0
              ? {
                  limitBytes: cloudSelf.limitBytes,
                  usageBytes: cloudSelf.usageBytes || 0,
                  usageInDriveBytes: cloudSelf.usageBytes || 0,
                  usageInDriveTrashBytes: 0,
                  connectedEmail: cloudSelf.driveEmail,
                  displayName: cloudSelf.driveDisplayName || cloudSelf.userName || currentDisplayName,
                  photoUrl: cloudSelf.drivePhotoUrl,
                  updatedAt: cloudSelf.lastConnectedAt || new Date().toISOString()
                }
              : null;
          setConnectedEmail(cloudSelf.driveEmail.toLowerCase().trim());
          if (restoredQuota) setQuotaInfo(restoredQuota);
          persistPermanentDriveBinding({
            email: cloudSelf.driveEmail,
            shopId,
            posUserKey: currentUsername,
            quota: restoredQuota
          });
        }
      }

      const activeToken = accessToken || (await getDriveAccessToken(shopId, currentUsername));
      if (activeToken) {
        // Also flush any pending offline screenshots now that we are online with an active token
        const flushRes = await processPendingDriveUploads({
          shopId,
          accessToken: activeToken
        });
        if (flushRes.uploaded.length > 0) {
          setReceipts(loadLocalShopReceipts(shopId));
        }

        const quotaRes = await fetchDriveStorageQuotaWithDiagnostics(activeToken);
        if (quotaRes.quota) {
          setQuotaInfo(quotaRes.quota);
          updateDriveSessionQuota(quotaRes.quota, shopId, currentUsername);
          if (!silent) {
            showFeedback('success', 'گوگل ڈرائیو والٹ اور تمام اسٹاف کی تصاویر تازہ ترین ریکارڈ کے مطابق اپڈیٹ ہو گئیں۔');
          }
        } else if (quotaRes.errorCode === 'api_disabled' && quotaRes.errorMessage) {
          if (!silent) {
            showFeedback('error', quotaRes.errorMessage, {
              actionUrl: quotaRes.apiEnableUrl,
              actionLabel: 'Enable Google Drive API (Google Cloud Console)',
              sticky: true
            });
          }
        } else if (quotaRes.errorCode === 'expired') {
          // NEVER log out the user! Only clear the stale upload token silently.
          setAccessToken(null);
          if (!silent) {
            showFeedback('success', 'تمام اسٹاف کی تصاویر اور ریکارڈز کلاؤڈ سے اپڈیٹ ہو گئے۔');
          }
        } else if (!silent) {
          showFeedback('success', 'گوگل ڈرائیو والٹ اور تمام اسٹاف کی تصاویر تازہ ترین ریکارڈ کے مطابق اپڈیٹ ہو گئیں۔');
        }
      } else if (!silent) {
        showFeedback('success', 'گوگل ڈرائیو والٹ اور تمام اسٹاف کی تصاویر تازہ ترین ریکارڈ کے مطابق اپڈیٹ ہو گئیں۔');
      }
    } catch (err: any) {
      if (!silent) {
        showFeedback('error', err?.message || 'ریفریش کرنے میں مسئلہ پیش آیا۔');
      }
    } finally {
      if (!silent) setIsRefreshingCloud(false);
    }
  };

  // Load offline pending upload queue & auto-flush when online or token refreshes
  const refreshPendingQueue = async () => {
    const list = await listPendingDriveUploads(shopId);
    setPendingUploads(list);
    return list;
  };

  const handleFlushPendingUploads = async (silent = false) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!silent) {
        showFeedback('info', 'اس وقت انٹرنیٹ آف لائن ہے۔ جیسے ہی انٹرنیٹ آن لائن ہوگا، پینڈنگ سکرین شاٹس خودکار اپلوڈ ہو جائیں گے۔');
      }
      return;
    }

    const currentQueue = await listPendingDriveUploads(shopId);
    if (currentQueue.length === 0) return;

    setIsSyncingPendingQueue(true);
    try {
      let activeToken = accessToken || (await getDriveAccessToken(shopId, currentUsername));
      if (!activeToken && !silent) {
        const signRes = await signInWithGoogleForDriveVault({
          shopId,
          posUserKey: currentUsername,
          loginHint: connectedEmail || undefined,
          forceAccountPicker: !connectedEmail
        });
        if (signRes) {
          activeToken = signRes.accessToken;
          setAccessToken(signRes.accessToken);
          setConnectedEmail(signRes.email);
        }
      }

      const res = await processPendingDriveUploads({
        shopId,
        accessToken: activeToken
      });
      await refreshPendingQueue();

      if (res.uploaded.length > 0) {
        setReceipts(loadLocalShopReceipts(shopId));
        showFeedback(
          'success',
          `☁️ آف لائن محفوظ کردہ ${res.uploaded.length} سکرین شاٹس خودکار طور پر آپ کے 15GB Google Drive میں اپلوڈ ہو گئے!`
        );
      } else if (res.needsAuth && !silent) {
        showFeedback(
          'info',
          'پینڈنگ سکرین شاٹس گوگل ڈرائیو پر اپلوڈ کرنے کیلئے ایک بار گوگل تصدیق مکمل کریں۔'
        );
      }
    } catch (err: any) {
      if (!silent) {
        showFeedback('error', err?.message || 'پینڈنگ سکرین شاٹس سنک کرنے میں مسئلہ پیش آیا۔');
      }
    } finally {
      setIsSyncingPendingQueue(false);
    }
  };

  useEffect(() => {
    refreshPendingQueue();

    const onQueueEvent = () => {
      refreshPendingQueue();
      setReceipts(loadLocalShopReceipts(shopId));
    };

    const onOnline = () => {
      setIsOnlineState(true);
      handleFlushPendingUploads(true);
    };

    const onOffline = () => {
      setIsOnlineState(false);
    };

    window.addEventListener(DRIVE_PENDING_QUEUE_EVENT, onQueueEvent);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener(DRIVE_PENDING_QUEUE_EVENT, onQueueEvent);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [shopId, currentUsername, accessToken]);

  /**
   * Direct Redirect Login (No Popup) — 100% reliable fallback on Android Chrome / Installed PWA
   */
  const handleDirectRedirectGoogleSignIn = async (forceAccountPicker = true) => {
    setIsConnectingGoogle(true);
    try {
      await signInWithGoogleRedirectForDriveVault({
        shopId,
        posUserKey: currentUsername,
        loginHint: !forceAccountPicker ? connectedEmail || undefined : undefined,
        forceAccountPicker
      });
    } catch (err: any) {
      setIsConnectingGoogle(false);
      showFeedback('error', err?.message || 'گوگل ڈائریکٹ لاگ ان شروع کرنے میں مسئلہ پیش آیا۔');
    }
  };

  /**
   * Opens Google Account Chooser so the current user (Admin or Staff) can pick their own Gmail
   */
  const handleSignInWithGoogle = async (options?: { forceConsent?: boolean }) => {
    setIsConnectingGoogle(true);
    setFeedbackBanner(null);
    try {
      const res = await signInWithGoogleForDriveVault({
        shopId,
        posUserKey: currentUsername,
        forceAccountPicker: true,
        forceConsent: options?.forceConsent
      });
      if (!res) return;

      setAccessToken(res.accessToken);
      setConnectedEmail(res.email);

      const quotaRes = await fetchDriveStorageQuotaWithDiagnostics(res.accessToken);
      const quota = quotaRes.quota;
      if (quota) {
        setQuotaInfo(quota);
        updateDriveSessionQuota(quota, shopId, currentUsername);
      }

      // Register this user's connected Gmail permanently in Firestore so Admin ALWAYS sees it
      const updatedAccounts = await registerConnectedStaffDriveAccount(shopId, {
        userKey: currentUsername,
        userName: currentDisplayName,
        userRole: currentUserRole,
        driveEmail: res.email,
        driveDisplayName: quota?.displayName || res.user.displayName || currentDisplayName,
        drivePhotoUrl: quota?.photoUrl || res.user.photoURL || undefined,
        limitBytes: quota?.limitBytes,
        usageBytes: quota?.usageBytes,
        lastConnectedAt: new Date().toISOString(),
        isActive: true
      });
      setStaffAccounts(updatedAccounts);

      if (quotaRes.errorCode === 'api_disabled' || quotaRes.errorCode === 'missing_scope') {
        if (quotaRes.errorCode === 'missing_scope') {
          setAccessToken(null);
        }
        showFeedback(
          'error',
          quotaRes.errorMessage ||
            'گوگل ڈرائیو API یا اجازت میں مسئلہ ہے۔ دوبارہ چیک کریں۔',
          quotaRes.errorCode === 'api_disabled'
            ? {
                actionUrl: quotaRes.apiEnableUrl,
                actionLabel: 'Enable Google Drive API (Google Cloud Console)',
                sticky: true
              }
            : quotaRes.errorCode === 'missing_scope'
            ? {
                actionLabel: 'Allow Drive Permission Now',
                onActionClick: () => handleSignInWithGoogle({ forceConsent: true }),
                sticky: true
              }
            : undefined
        );
      } else {
        showFeedback(
          'success',
          `✅ گوگل ڈرائیو (${res.email}) مستقل طور پر کنیکٹ ہو گیا! اب ایپ بند کرنے یا دوبارہ کھولنے پر بھی سیشن ختم نہیں ہوگا۔`
        );
      }
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = String(err?.message || '');
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        showFeedback(
          'info',
          'موبائل براؤزر نے گوگل پاپ اپ ونڈو بند کر دی ہے۔ بغیر پاپ اپ کے فوری لاگ ان کرنے کیلئے نیچے "Direct Google Login" بٹن پر کلک کریں۔',
          {
            actionLabel: 'Direct Google Login (بغیر پاپ اپ لاگ ان)',
            onActionClick: () => handleDirectRedirectGoogleSignIn(true),
            sticky: true
          }
        );
      } else {
        showFeedback('error', err?.message || 'گوگل ڈرائیو سے کنیکٹ کرنے میں مسئلہ پیش آیا۔', {
          actionLabel: 'Direct Google Login (بغیر پاپ اپ)',
          onActionClick: () => handleDirectRedirectGoogleSignIn(true),
          sticky: true
        });
      }
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  /**
   * EXPLICIT LOGOUT ONLY — The ONLY place where the user's Google Drive session is disconnected!
   * Never deletes uploaded receipts so Store Admin always retains visibility of staff screenshots.
   */
  const handleDisconnectDrive = async () => {
    await disconnectDriveVaultExplicitly(shopId, currentUsername);
    setAccessToken(null);
    setConnectedEmail(null);
    setQuotaInfo(null);
    showFeedback('info', 'آپ نے خود Google Drive لاگ آؤٹ کر دیا ہے۔ آپ کسی بھی وقت دوبارہ اپنی یا نئی Gmail لاگ ان کر سکتے ہیں۔');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showFeedback('error', 'براہ کرم صرف تصویر (Screenshot / Photo) منتخب کریں۔');
      return;
    }
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFilePreview(String(reader.result || ''));
    };
    reader.readAsDataURL(file);

    if (!uploadTitle.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setUploadTitle(baseName.slice(0, 45));
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      showFeedback('error', 'براہ کرم پہلے رسید یا سکرین شاٹ کی تصویر منتخب کریں۔');
      return;
    }

    let activeToken = accessToken || (await getDriveAccessToken(shopId, currentUsername));
    let activeDriveEmail = connectedEmail || getConnectedDriveEmailInMemory(shopId, currentUsername);

    const resolvedSubCategory =
      selectedUploadSubCategory.trim() ||
      (uploadCategory === 'loan_repayment' ? DEFAULT_LOAN_REPAYMENT_BANKS[0] : '') ||
      undefined;
    const resolvedLoanBank =
      uploadCategory === 'loan_repayment' ? resolvedSubCategory : undefined;

    const queueForOfflineAutoSync = async () => {
      const queuedItem = await enqueueOfflineDriveUpload({
        shopId,
        shopName,
        posUserKey: currentUsername,
        file: selectedFile,
        title: uploadTitle.trim() || 'Payment Receipt Screenshot',
        category: uploadCategory,
        subCategory: resolvedSubCategory,
        loanBankName: resolvedLoanBank,
        amount: Number(uploadAmount) || 0,
        transactionDate: uploadDate || new Date().toISOString().slice(0, 10),
        referenceNote: uploadReferenceNote.trim(),
        uploadedByUsername: currentUsername,
        uploadedByName: currentDisplayName,
        uploadedByRole: currentUserRole,
        uploaderDriveEmail: activeDriveEmail || 'connected-gmail',
        storeOwnerEmail: currentShop?.owner_email || null
      });
      await refreshPendingQueue();

      // Reset form & close modal
      setSelectedFile(null);
      setSelectedFilePreview(null);
      setUploadTitle('');
      setUploadAmount('');
      setUploadReferenceNote('');
      setShowUploadModal(false);

      showFeedback(
        'info',
        `📥 انٹرنیٹ آف لائن ہے — سکرین شاٹ "${queuedItem.title}" آف لائن قطار (Pending Queue) میں محفوظ کر لیا گیا ہے! جیسے ہی انٹرنیٹ آن لائن ہوگا، یہ خودکار طور پر آپ کے Google Drive (${queuedItem.uploaderDriveEmail}) میں اپلوڈ ہو جائے گا۔`
      );
    };

    // If device is currently offline, immediately queue in IndexedDB for automatic upload when online!
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsUploading(true);
      try {
        await queueForOfflineAutoSync();
      } catch (qErr: any) {
        showFeedback('error', qErr?.message || 'آف لائن قطار میں تصویر محفوظ کرنے میں مسئلہ پیش آیا۔');
      } finally {
        setIsUploading(false);
      }
      return;
    }

    // If Google's 60-min upload token expired after app close/reopen, transparently refresh ONLY the upload token
    // for the ALREADY-BOUND Gmail (using loginHint so user stays permanently logged in without losing their Vault!)
    if (!activeToken) {
      try {
        setIsConnectingGoogle(true);
        const signRes = await signInWithGoogleForDriveVault({
          shopId,
          posUserKey: currentUsername,
          loginHint: activeDriveEmail || undefined,
          forceAccountPicker: !activeDriveEmail
        });
        if (!signRes) return;
        activeToken = signRes.accessToken;
        activeDriveEmail = signRes.email;
        setAccessToken(activeToken);
        setConnectedEmail(activeDriveEmail);
      } catch (err: any) {
        if (isNetworkOfflineError(err)) {
          setIsUploading(true);
          try {
            await queueForOfflineAutoSync();
          } finally {
            setIsUploading(false);
          }
          return;
        }
        const code = String(err?.code || '');
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          showFeedback(
            'info',
            'اپلوڈ کی اجازت کیلئے گوگل ونڈو بند ہو گئی۔ نیچے "Direct Google Login" پر کلک کر کے فوری کنیکٹ کریں۔',
            {
              actionLabel: 'Direct Google Login (بغیر پاپ اپ)',
              onActionClick: () => handleDirectRedirectGoogleSignIn(false),
              sticky: true
            }
          );
        } else {
          showFeedback('error', 'تصویر گوگل ڈرائیو پر اپلوڈ کرنے کیلئے ایک لمحے کی گوگل تصدیق درکار ہے۔ دوبارہ کوشش کریں۔');
        }
        return;
      } finally {
        setIsConnectingGoogle(false);
      }
    }

    setIsUploading(true);
    try {
      const executeUpload = async (tok: string, emailStr: string) =>
        uploadReceiptToGoogleDrive({
          shopId,
          shopName,
          file: selectedFile,
          title: uploadTitle.trim() || 'Payment Receipt Screenshot',
          category: uploadCategory,
          subCategory: resolvedSubCategory,
          loanBankName: resolvedLoanBank,
          amount: Number(uploadAmount) || 0,
          transactionDate: uploadDate || new Date().toISOString().slice(0, 10),
          referenceNote: uploadReferenceNote.trim(),
          uploadedByUsername: currentUsername,
          uploadedByName: currentDisplayName,
          uploadedByRole: currentUserRole,
          uploaderDriveEmail: emailStr || 'connected-gmail',
          storeOwnerEmail: currentShop?.owner_email || null,
          accessToken: tok
        });

      let record: DriveReceiptRecord;
      try {
        record = await executeUpload(activeToken, activeDriveEmail || 'connected-gmail');
      } catch (uploadErr: any) {
        if (isNetworkOfflineError(uploadErr)) {
          await queueForOfflineAutoSync();
          return;
        }
        // If token just expired on Google's side (HTTP 401), refresh token ONCE transparently and retry!
        if (uploadErr?.errorCode === 'expired') {
          const refreshed = await signInWithGoogleForDriveVault({
            shopId,
            posUserKey: currentUsername,
            loginHint: activeDriveEmail || undefined,
            forceAccountPicker: false
          });
          if (!refreshed) return;
          activeToken = refreshed.accessToken;
          activeDriveEmail = refreshed.email;
          setAccessToken(activeToken);
          setConnectedEmail(activeDriveEmail);
          record = await executeUpload(activeToken, activeDriveEmail);
        } else {
          throw uploadErr;
        }
      }

      setReceipts(prev => [record, ...prev.filter(r => r.id !== record.id)]);

      // Refresh storage quota & update connected account info
      const quota = await fetchDriveStorageQuota(activeToken);
      if (quota) {
        setQuotaInfo(quota);
        updateDriveSessionQuota(quota, shopId, currentUsername);
      }

      if (activeDriveEmail) {
        const updatedAccounts = await registerConnectedStaffDriveAccount(shopId, {
          userKey: currentUsername,
          userName: currentDisplayName,
          userRole: currentUserRole,
          driveEmail: activeDriveEmail,
          driveDisplayName: quota?.displayName || currentDisplayName,
          drivePhotoUrl: quota?.photoUrl,
          limitBytes: quota?.limitBytes,
          usageBytes: quota?.usageBytes,
          lastConnectedAt: new Date().toISOString(),
          isActive: true
        });
        setStaffAccounts(updatedAccounts);
      }

      // Reset form & close modal
      setSelectedFile(null);
      setSelectedFilePreview(null);
      setUploadTitle('');
      setUploadAmount('');
      setUploadReferenceNote('');
      setShowUploadModal(false);

      showFeedback(
        'success',
        `✅ سکرین شاٹ "${record.title}" کامیابی کے ساتھ آپ کے 15GB Google Drive (${record.uploaderDriveEmail}) میں محفوظ ہو گیا!`
      );
    } catch (err: any) {
      if (isNetworkOfflineError(err)) {
        try {
          await queueForOfflineAutoSync();
          return;
        } catch {}
      }
      // NEVER log out connectedEmail on upload error — keep Vault permanently logged in!
      if (err?.errorCode === 'expired') {
        setAccessToken(null);
      }
      showFeedback(
        'error',
        err?.message || 'گوگل ڈرائیو پر تصویر اپلوڈ کرنے میں مسئلہ پیش آیا۔',
        err?.errorCode === 'api_disabled' && err?.apiEnableUrl
          ? {
              actionUrl: err.apiEnableUrl,
              actionLabel: 'Enable Google Drive API (Google Cloud Console)',
              sticky: true
            }
          : err?.errorCode === 'missing_scope'
          ? {
              actionLabel: 'Allow Drive Permission Now',
              onActionClick: () => handleSignInWithGoogle({ forceConsent: true }),
              sticky: true
            }
          : undefined
      );
    } finally {
      setIsUploading(false);
    }
  };

  /**
   * Executes deletion ONLY after user confirms inside the Mandatory Delete Confirmation Modal
   */
  const handleConfirmDeleteReceipt = async () => {
    if (!receiptPendingDelete) return;
    setIsDeleting(true);
    try {
      const target = receiptPendingDelete;
      const res = await deleteReceiptFromDriveAndVault({
        shopId,
        receipt: target,
        accessToken
      });

      setReceipts(prev => prev.filter(r => r.id !== target.id));
      if (inspectedReceiptId === target.id) {
        setInspectedReceiptId(null);
      }
      setReceiptPendingDelete(null);

      showFeedback(
        'success',
        res.deletedFromDrive
          ? `🗑️ رسید "${target.title}" گوگل ڈرائیو اور سسٹم دونوں سے حذف کر دی گئی۔`
          : `🗑️ رسید "${target.title}" سسٹم والٹ لسٹ سے حذف کر دی گئی۔`
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'رسید حذف کرنے میں مسئلہ پیش آیا۔');
    } finally {
      setIsDeleting(false);
    }
  };

  // Compute unique staff/uploaders list for Admin Filter Bar
  const uploaderOptions = useMemo(() => {
    const map = new Map<
      string,
      { username: string; name: string; role: string; email: string; count: number }
    >();

    // Include connected staff accounts
    staffAccounts.forEach(acc => {
      const key = acc.userKey.toLowerCase();
      map.set(key, {
        username: acc.userKey,
        name: acc.userName || acc.userKey,
        role: acc.userRole || 'staff',
        email: acc.driveEmail,
        count: 0
      });
    });

    // Count receipts per uploader
    receipts.forEach(r => {
      const key = (r.uploadedByUsername || 'admin').toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.email && r.uploaderDriveEmail) {
          existing.email = r.uploaderDriveEmail;
        }
      } else {
        map.set(key, {
          username: r.uploadedByUsername || 'admin',
          name: r.uploadedByName || r.uploadedByUsername || 'Admin',
          role: r.uploadedByRole || 'staff',
          email: r.uploaderDriveEmail || '',
          count: 1
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [receipts, staffAccounts]);

  // Filtered receipts according to role, staff filter, category, date, and search query
  const filteredReceipts = useMemo(() => {
    return receipts.filter(r => {
      // Staff filter
      if (selectedStaffFilter === 'mine') {
        if ((r.uploadedByUsername || '').toLowerCase() !== currentUsername.toLowerCase()) {
          return false;
        }
      } else if (selectedStaffFilter !== 'all') {
        if ((r.uploadedByUsername || '').toLowerCase() !== selectedStaffFilter.toLowerCase()) {
          return false;
        }
      }

      // Category filter
      if (
        selectedCategory !== 'all' &&
        String(r.category || '').toLowerCase() !== String(selectedCategory).toLowerCase()
      ) {
        return false;
      }

      // Sub-Category filter (works for loan_repayment banks & any other category!)
      if (
        selectedCategory !== 'all' &&
        selectedSubCategoryFilter !== 'all' &&
        String(r.subCategory || r.loanBankName || '').toLowerCase() !==
          selectedSubCategoryFilter.toLowerCase()
      ) {
        return false;
      }

      // Date filter
      if (selectedDateFilter && r.transactionDate !== selectedDateFilter) {
        return false;
      }

      // Search query (Title, Category, Sub-Category / Bank Name, TID/Reference, Staff Name, Gmail, Amount)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const catMeta = getCategoryMeta(r.category);
        const matchTitle = (r.title || '').toLowerCase().includes(q);
        const matchCategory =
          String(r.category || '').toLowerCase().includes(q) ||
          catMeta.label.toLowerCase().includes(q) ||
          catMeta.urduLabel.toLowerCase().includes(q);
        const matchSub = String(r.subCategory || r.loanBankName || '').toLowerCase().includes(q);
        const matchRef = (r.referenceNote || '').toLowerCase().includes(q);
        const matchUser = (r.uploadedByName || '').toLowerCase().includes(q) ||
          (r.uploadedByUsername || '').toLowerCase().includes(q);
        const matchEmail = (r.uploaderDriveEmail || '').toLowerCase().includes(q);
        const matchAmount = String(r.amount || '').includes(q);
        if (
          !matchTitle &&
          !matchCategory &&
          !matchSub &&
          !matchRef &&
          !matchUser &&
          !matchEmail &&
          !matchAmount
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    receipts,
    selectedStaffFilter,
    selectedCategory,
    selectedSubCategoryFilter,
    selectedDateFilter,
    searchQuery,
    currentUsername
  ]);

  // Currently inspected receipt in full-screen Lightbox
  const inspectedIndex = useMemo(
    () => filteredReceipts.findIndex(r => r.id === inspectedReceiptId),
    [filteredReceipts, inspectedReceiptId]
  );
  const inspectedReceipt = inspectedIndex >= 0 ? filteredReceipts[inspectedIndex] : null;

  const openInspector = (receipt: DriveReceiptRecord) => {
    setInspectedReceiptId(receipt.id);
    setZoomLevel(1);
    setRotationDeg(0);
  };

  const navigateInspector = (dir: -1 | 1) => {
    if (inspectedIndex < 0) return;
    const nextIdx = inspectedIndex + dir;
    if (nextIdx >= 0 && nextIdx < filteredReceipts.length) {
      setInspectedReceiptId(filteredReceipts[nextIdx].id);
      setZoomLevel(1);
      setRotationDeg(0);
    }
  };

  // Summary Totals for Filtered Receipts
  const summaryStats = useMemo(() => {
    let totalAmount = 0;
    let sendingCount = 0;
    let receivingCount = 0;
    let billCount = 0;
    filteredReceipts.forEach(r => {
      totalAmount += Number(r.amount) || 0;
      if (r.category === 'sending') sendingCount += 1;
      else if (r.category === 'receiving') receivingCount += 1;
      else if (r.category === 'bill_payment') billCount += 1;
    });
    return {
      totalCount: filteredReceipts.length,
      totalAmount,
      sendingCount,
      receivingCount,
      billCount
    };
  }, [filteredReceipts]);

  if (!isVaultAllowed) {
    const isAdminLock = userLockCheck.lockedBy === 'admin';
    return (
      <div className="max-w-lg mx-auto my-8 bg-white rounded-3xl border border-rose-200 p-6 sm:p-8 text-center shadow-lg space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Cloud className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-black text-slate-900">
          🔒 15GB Google Drive Receipt Vault Locked
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          {isAdminLock
            ? 'یہ آپشن دکان کے ایڈمن کی جانب سے آپ کے اسٹاف اکاؤنٹ کیلئے لاک (Locked) کیا گیا ہے۔ ان لاک کروانے کیلئے ایڈمن سے رابطہ کریں۔'
            : 'آپ کے موجودہ پیکج پر 15GB Google Drive Receipt & Bill Screenshot Vault سپر ایڈمن کی جانب سے لاک ہے۔ ان لاک کروانے کیلئے اپنا پیکج اپگریڈ کریں۔'}
        </p>
        <button
          type="button"
          onClick={() => setActiveView('dashboard')}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer"
        >
          واپس ڈیش بورڈ پر جائیں
        </button>
      </div>
    );
  }

  // PERMANENT LOGIN STATE: stays connected across PWA close/reopen, reboot, & reinstall
  // until the user explicitly clicks the red "Logout Gmail" button!
  const isDriveConnected = Boolean(connectedEmail);

  const quotaPercent = quotaInfo && quotaInfo.limitBytes > 0
    ? Math.min(100, Math.max(1, Math.round((quotaInfo.usageBytes / quotaInfo.limitBytes) * 100)))
    : 0;

  // Responsive Grid CSS class based on user's chosen viewMode
  const gridContainerClass =
    viewMode === 'grid_1'
      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
      : viewMode === 'grid_3'
      ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3'
      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3';

  return (
    <div className="space-y-4 pb-20">
      {/* Top Header & Back Button */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white shadow-lg border border-indigo-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('dashboard')}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Cloud className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-xl font-black tracking-tight text-white">
                  15GB Google Drive Receipt Vault
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase">
                  15GB Free Cloud
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-200 mt-0.5">
                {isDriveConnected
                  ? 'آپ کی Gmail کامیابی سے لاگ ان ہے — اب آپ سکرین شاٹس اپلوڈ اور چیک کر سکتے ہیں۔'
                  : 'پہلا مرحلہ: اپلوڈ اور والٹ آپشنز کھولنے کیلئے پہلے اپنی Gmail سے گوگل ڈرائیو لاگ ان کریں۔'}
              </p>
            </div>
          </div>

          {/* Header Actions: Only show Upload & Sync buttons AFTER Gmail Login */}
          {isDriveConnected ? (
            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={() => handleRefreshFromCloud(false)}
                disabled={isRefreshingCloud}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 transition-all cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCloud ? 'animate-spin' : ''}`} />
                <span>Sync Vault</span>
              </button>

              <button
                type="button"
                onClick={() => setShowUploadModal(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black shadow-md shadow-emerald-600/30 transition-all cursor-pointer active:scale-95"
              >
                <Upload className="w-4 h-4" />
                <span>+ Upload Screenshot</span>
              </button>
            </div>
          ) : (
            <div className="self-end sm:self-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-black">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                <span>Step 1: Gmail Login Required</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Feedback Notification Banner (Mobile-safe wrapping + 1-Click API Enable Action) */}
      {feedbackBanner && (
        <div
          className={`rounded-2xl p-3.5 border flex items-start justify-between gap-2.5 overflow-hidden animate-in fade-in ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedbackBanner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-indigo-50 border-indigo-200 text-indigo-900'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs font-bold leading-relaxed min-w-0 flex-1">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="break-words whitespace-pre-wrap">{feedbackBanner.message}</p>
              {(feedbackBanner.actionUrl || feedbackBanner.onActionClick) && (
                <div className="flex flex-wrap items-center gap-2">
                  {feedbackBanner.actionUrl ? (
                    <a
                      href={feedbackBanner.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black shadow-sm transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>{feedbackBanner.actionLabel || 'Open Google Cloud Console'}</span>
                    </a>
                  ) : feedbackBanner.onActionClick ? (
                    <button
                      type="button"
                      onClick={feedbackBanner.onActionClick}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black shadow-sm transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{feedbackBanner.actionLabel || 'Continue'}</span>
                    </button>
                  ) : null}
                  {feedbackBanner.actionUrl && (
                    <button
                      type="button"
                      onClick={() => handleRefreshFromCloud(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-black transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCloud ? 'animate-spin' : ''}`} />
                      <span>Retry / Sync Now</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== STEP 1: WHEN NOT LOGGED IN (ONLY SHOW GOOGLE LOGIN CARD) ==================== */}
      {!isDriveConnected ? (
        <div className="bg-white rounded-3xl border-2 border-indigo-100 p-6 sm:p-10 shadow-sm max-w-2xl mx-auto text-center space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-600 to-emerald-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-indigo-600/20">
            <HardDrive className="w-10 h-10" />
          </div>

          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-950 text-white text-[11px] font-black uppercase tracking-wide">
              <span>مرحلہ 1: گوگل ڈرائیو لاگ ان</span>
            </div>

            <h2 className="text-lg sm:text-2xl font-black text-slate-900">
              پہلے اپنی Gmail سے Google Drive لاگ ان کریں
            </h2>

            <div className="inline-flex flex-col items-center gap-2 pt-1">
              <div className="px-3.5 py-2 rounded-xl bg-slate-100 border border-slate-300 text-center space-y-0.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                  NH POS Shop User:
                </div>
                <div className="text-xs sm:text-sm font-black text-slate-900 break-words">
                  {currentDisplayName} ({currentUser?.email || currentUsername})
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-indigo-100 text-indigo-900 border border-indigo-300 text-xs font-black uppercase">
                {currentUserRole}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed max-w-lg mx-auto pt-1">
              جب تک آپ اپنی Gmail لاگ ان نہیں کریں گے، تصویر سلیکٹ کرنے اور اپلوڈ کرنے کے آپشنز بند رہیں گے تاکہ کسی قسم کی کنفیوژن نہ ہو۔ جیسے ہی آپ لاگ ان کریں گے،{' '}
              <strong className="text-emerald-700 font-black">+ Upload Screenshot</strong> اور تمام اگلے آپشنز کھل جائیں گے۔
            </p>
          </div>

          {/* Prominent Primary Sign In with Google CTA + Android Direct Redirect Backup */}
          <div className="pt-1 flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSignInWithGoogle()}
              disabled={isConnectingGoogle}
              className="w-full sm:w-auto min-w-[270px] inline-flex items-center justify-center gap-3 px-7 py-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white border-2 border-slate-900 shadow-xl shadow-slate-900/15 font-black text-sm sm:text-base transition-all cursor-pointer active:scale-95 disabled:opacity-60"
            >
              <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" viewBox="0 0 48 48">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              </span>
              <span>
                {isConnectingGoogle
                  ? 'گوگل اکاؤنٹ ونڈو کھل رہی ہے...'
                  : 'Sign in with Google (اپنی Gmail لاگ ان کریں)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleDirectRedirectGoogleSignIn(true)}
              disabled={isConnectingGoogle}
              className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 underline underline-offset-2 cursor-pointer disabled:opacity-50"
            >
              اگر پاپ اپ ونڈو بند ہو جائے تو یہاں کلک کریں (Direct Login — No Popup)
            </button>
          </div>

          {/* Step-by-Step Unlock Preview Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100 text-left">
            <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200">
              <div className="text-[11px] font-black text-indigo-950">
                1. Gmail لاگ ان کریں
              </div>
              <div className="text-[11px] text-indigo-800 mt-0.5 font-medium">
                اوپر بٹن دبا کر اپنی مرضی کی Gmail منتخب کریں۔
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 opacity-75">
              <div className="text-[11px] font-black text-slate-800">
                2. تصویر منتخب اور اپلوڈ کریں
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                لاگ ان ہوتے ہی + Upload Screenshot کا بٹن کھل جائے گا۔
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 opacity-75">
              <div className="text-[11px] font-black text-slate-800">
                3. 15GB ریکارڈ اور اسٹاف چیکنگ
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                تمام محفوظ شدہ بلز اور پیمنٹ کے سکرین شاٹس دیکھیں۔
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* ==================== STEP 2: LOGGED-IN HIGH-CONTRAST GMAIL & UPLOAD ACTION CARD ==================== */}
          <div className="bg-white rounded-2xl border-2 border-emerald-500/40 p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Left: High-Contrast Active Connected Gmail & POS User Details */}
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 font-black text-sm shadow-md shadow-emerald-600/20">
                  <HardDrive className="w-6 h-6" />
                </div>

                <div className="space-y-2 flex-1 min-w-0">
                  <div className="space-y-1.5">
                    <div className="inline-flex flex-col px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200/90 space-y-0.5 max-w-full">
                      <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700">
                        NH POS Shop User:
                      </span>
                      <span className="text-xs sm:text-sm font-black text-slate-900 break-words">
                        {currentDisplayName} ({currentUser?.email || currentUsername})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-900 border border-indigo-300 text-[10px] font-black uppercase">
                        {currentUserRole}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-black shadow-sm">
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        Google Drive Active
                      </span>
                    </div>
                  </div>

                  {/* High-Contrast Bold Connected Gmail Box (Crystal Clear, Never Pale/Faded) */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white border-2 border-emerald-500 shadow-sm">
                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
                        Active Logged-In Gmail:
                      </span>
                      <span className="text-sm sm:text-base font-black text-white tracking-wide break-all">
                        {connectedEmail}
                      </span>
                    </div>

                    {quotaInfo && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-black">
                        <span>Storage Used:</span>
                        <span>
                          {formatBytesToGB(quotaInfo.usageBytes)} / {formatBytesToGB(quotaInfo.limitBytes)} ({quotaPercent}%)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 15GB Progress Bar when connected */}
                  {quotaInfo && (
                    <div className="w-full max-w-md pt-0.5">
                      <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-300">
                        <div
                          className={`h-full transition-all duration-500 ${
                            quotaPercent > 85
                              ? 'bg-rose-600'
                              : quotaPercent > 65
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                          }`}
                          style={{ width: `${quotaPercent}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Upload Screenshot Button + Switch Gmail + Disconnect Controls */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-md shadow-emerald-600/25 transition-all cursor-pointer active:scale-95"
                >
                  <Upload className="w-4 h-4" />
                  <span>+ Upload Screenshot (تصویر اپلوڈ کریں)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSignInWithGoogle()}
                  disabled={isConnectingGoogle}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 font-black text-xs transition-all cursor-pointer active:scale-95 disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>
                    {isConnectingGoogle ? 'Opening Google...' : 'Switch Gmail'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowUploadModal(false);
                    setSelectedFile(null);
                    setSelectedFilePreview('');
                    handleDisconnectDrive();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black transition-colors cursor-pointer"
                  title="Disconnect Current Google Drive Session"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout Gmail</span>
                </button>
              </div>
            </div>
          </div>

          {/* Offline Pending Upload Queue Banner & Cards (Auto-uploads when internet reconnects) */}
          {pendingUploads.length > 0 && (
            <div className="bg-amber-50/90 rounded-2xl border-2 border-amber-300 p-4 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 font-black">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-black text-amber-950">
                        📥 آف لائن پینڈنگ سکرین شاٹس ({pendingUploads.length} Pending for Google Drive)
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 text-[10px] font-black uppercase">
                        {isOnlineState ? 'Ready to Sync' : 'Waiting for Internet'}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      یہ تصاویر آپ کے موبائل میں محفوظ ہیں اور انٹرنیٹ بحال ہوتے ہی خودکار طور پر Google Drive میں اپلوڈ ہو جائیں گی۔
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isOnlineState || isSyncingPendingQueue}
                  onClick={() => handleFlushPendingUploads(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-sm transition-all cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingPendingQueue ? 'animate-spin' : ''}`} />
                  <span>
                    {isSyncingPendingQueue ? 'Uploading Pending...' : 'Upload Pending Now'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {pendingUploads.map(item => (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl border border-amber-200 p-2.5 flex items-center justify-between gap-2.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {item.previewDataUrl ? (
                        <img
                          src={item.previewDataUrl}
                          alt={item.title}
                          className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                          <FileImage className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-slate-900 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-700">
                          Rs. {(Number(item.amount) || 0).toLocaleString()} • {item.transactionDate}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          📧 {item.uploaderDriveEmail}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await removePendingDriveUpload(item.id, shopId);
                        await refreshPendingQueue();
                      }}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer shrink-0"
                      title="Remove from offline queue"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Store Admin Team Overview: Connected Staff Gmails & Quick Staff Filter */}
          {isStoreAdmin && (
            <div className="bg-white rounded-2xl border border-indigo-200/80 p-4 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-xs sm:text-sm font-black text-slate-900">
                      Store Admin Staff Inspection — اسٹاف کی کنیکٹڈ Gmail اور تصاویر چیک کریں
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      جس اسٹاف ممبر پر کلک کریں گے اس کی اپلوڈ کردہ تمام سینڈنگ/رسیونگ اور بلز کی تصاویر فلٹر ہو جائیں گی۔
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-black text-indigo-800 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 self-start sm:self-center">
                  Total Receipts: {receipts.length}
                </span>
              </div>

              {/* Clickable Staff Filter Pills showing each Staff Member & their connected Gmail in bold contrast */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedStaffFilter('all')}
                  className={`px-3 py-2 rounded-xl text-xs font-black border transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    selectedStaffFilter === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>All Team ({receipts.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedStaffFilter('mine')}
                  className={`px-3 py-2 rounded-xl text-xs font-black border transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    selectedStaffFilter === 'mine'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>My Uploads</span>
                </button>

                {uploaderOptions.map(u => {
                  const isSelected = selectedStaffFilter.toLowerCase() === u.username.toLowerCase();
                  return (
                    <button
                      key={u.username}
                      type="button"
                      onClick={() =>
                        setSelectedStaffFilter(isSelected ? 'all' : u.username)
                      }
                      className={`px-3 py-1.5 rounded-xl text-left border transition-all shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-50 text-slate-900 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black">{u.name}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded font-black ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {u.count} SS
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-bold truncate max-w-[200px] ${
                          isSelected ? 'text-white' : 'text-slate-800'
                        }`}
                      >
                        {u.email ? `📧 ${u.email}` : `ID: ${u.username}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search, Category Filter & Mobile-Responsive View Switcher Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Search Input */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="پارٹی کا نام، رقم، TID، اسٹاف کا نام یا Gmail تلاش کریں..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Date Filter */}
              <div className="flex items-center gap-2">
                <div
                  className={`relative inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors select-none ${
                    selectedDateFilter
                      ? 'bg-indigo-50/80 border-indigo-300 text-indigo-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <Calendar
                    className={`w-3.5 h-3.5 shrink-0 ${
                      selectedDateFilter ? 'text-indigo-600' : 'text-slate-500'
                    }`}
                  />
                  <span className="whitespace-nowrap">
                    {formatVaultDisplayDate(selectedDateFilter || getTodayLocalIsoDate())}
                  </span>
                  {!selectedDateFilter && (
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-slate-200/80 text-slate-600">
                      All
                    </span>
                  )}
                  <input
                    type="date"
                    aria-label="Filter receipts by date"
                    value={selectedDateFilter}
                    onChange={e => setSelectedDateFilter(e.target.value)}
                    onClick={e => {
                      try {
                        (
                          e.currentTarget as HTMLInputElement & { showPicker?: () => void }
                        ).showPicker?.();
                      } catch {}
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
                {selectedDateFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedDateFilter('')}
                    className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                  >
                    Clear Date
                  </button>
                )}
              </div>

              {/* Mobile-First Adjustable View Mode Switcher (List View + Grid 1x, 2x, 3x) */}
              <div className="flex items-center justify-between sm:justify-end gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <span className="text-[10px] font-black text-slate-500 px-2 hidden xl:inline">
                  SCREEN VIEW:
                </span>

                {/* Grid 1x: Full-width large card on mobile */}
                <button
                  type="button"
                  onClick={() => handleChangeViewMode('grid_1')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    viewMode === 'grid_1'
                      ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="1 Large Card per row on mobile (Best for reading TID & text)"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>1x Large</span>
                </button>

                {/* Grid 2x: 2 columns on mobile (Default) */}
                <button
                  type="button"
                  onClick={() => handleChangeViewMode('grid_2')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    viewMode === 'grid_2'
                      ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="2 Cards per row on mobile (Standard Grid)"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>2x Grid</span>
                </button>

                {/* Grid 3x: 3 compact thumbnails per row on mobile */}
                <button
                  type="button"
                  onClick={() => handleChangeViewMode('grid_3')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    viewMode === 'grid_3'
                      ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="3 Compact Cards per row on mobile"
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>3x Mini</span>
                </button>

                {/* List View: Detailed horizontal row list */}
                <button
                  type="button"
                  onClick={() => handleChangeViewMode('list')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Detailed List View"
                >
                  <ListIcon className="w-3.5 h-3.5" />
                  <span>List</span>
                </button>
              </div>
            </div>

            {/* Category Filter Pills & Summary Stats */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedSubCategoryFilter('all');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all shrink-0 cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All Categories ({receipts.length})
                </button>

                {allCategoryKeys.map(catKey => {
                  const meta = getCategoryMeta(catKey);
                  const isSelected =
                    String(selectedCategory).toLowerCase() === String(catKey).toLowerCase();
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => {
                        const nextCat = isSelected ? 'all' : catKey;
                        setSelectedCategory(nextCat);
                        setSelectedSubCategoryFilter('all');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all shrink-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isSelected ? 'bg-white' : meta.dotClass
                        }`}
                      />
                      <span>{meta.urduLabel}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    if (!showFilterAddCategoryInput && selectedCategory !== 'all') {
                      setFilterTargetParentCategory(selectedCategory);
                    }
                    setShowFilterAddCategoryInput(prev => !prev);
                  }}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>Add Category / Sub</span>
                </button>
              </div>

              {showFilterAddCategoryInput && (
                <div className="w-full p-2.5 rounded-xl bg-indigo-50/90 border border-indigo-200 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="inline-flex items-center p-0.5 bg-white rounded-lg border border-indigo-200">
                      <button
                        type="button"
                        onClick={() => setFilterAddCategoryMode('main')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          filterAddCategoryMode === 'main'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Main Category
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFilterAddCategoryMode('sub');
                          if (selectedCategory !== 'all') {
                            setFilterTargetParentCategory(selectedCategory);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          filterAddCategoryMode === 'sub'
                            ? 'bg-violet-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Sub-Category
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowFilterAddCategoryInput(false);
                        setNewFilterCategoryInput('');
                      }}
                      className="p-1 rounded-lg text-slate-500 hover:bg-indigo-100 cursor-pointer shrink-0"
                      aria-label="Close add category"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {filterAddCategoryMode === 'sub' && (
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-900 mb-1">
                        Select Parent Category (مین کیٹیگری منتخب کریں)
                      </label>
                      <select
                        value={filterTargetParentCategory}
                        onChange={e => setFilterTargetParentCategory(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-600"
                      >
                        {allCategoryKeys.map(catKey => {
                          const meta = getCategoryMeta(catKey);
                          return (
                            <option key={catKey} value={catKey}>
                              {meta.urduLabel}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newFilterCategoryInput}
                      onChange={e => setNewFilterCategoryInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveCategoryOrSubFromFilter();
                        }
                      }}
                      placeholder={
                        filterAddCategoryMode === 'main'
                          ? 'New main category (e.g. Electricity Bill, Shop Rent)...'
                          : 'New sub-category (e.g. NRSP Bank, WAPDA, JazzCash)...'
                      }
                      className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-600"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveCategoryOrSubFromFilter}
                      disabled={!newFilterCategoryInput.trim()}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              {selectedCategory !== 'all' &&
                (() => {
                  const subList = getSubCategoriesFor(selectedCategory);
                  if (subList.length === 0) return null;
                  return (
                    <div className="w-full flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                      <span className="text-[10px] font-black text-violet-700 uppercase shrink-0 flex items-center gap-1">
                        <Building2 className="w-3 h-3" />
                        {selectedCategory === 'loan_repayment' ? 'Bank:' : 'Sub:'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedSubCategoryFilter('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
                          selectedSubCategoryFilter === 'all'
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                        }`}
                      >
                        All
                      </button>
                      {subList.map(subName => {
                        const activeSub =
                          selectedSubCategoryFilter.toLowerCase() === subName.toLowerCase();
                        return (
                          <button
                            key={subName}
                            type="button"
                            onClick={() =>
                              setSelectedSubCategoryFilter(activeSub ? 'all' : subName)
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                              activeSub
                                ? 'bg-violet-600 text-white border-violet-600'
                                : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-50'
                            }`}
                          >
                            {subName}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}

              <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600">
                <span>
                  Showing: <strong className="text-slate-900">{summaryStats.totalCount}</strong> SS
                </span>
                <span>
                  Total Amount:{' '}
                  <strong className="text-emerald-700">
                    Rs. {summaryStats.totalAmount.toLocaleString()}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Empty State */}
          {filteredReceipts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-8 sm:p-12 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
                <FileImage className="w-8 h-8" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-base font-black text-slate-900">
                  کوئی سکرین شاٹ یا رسید موجود نہیں ہے
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  اپنے کنیکٹڈ Google Drive ({connectedEmail}) میں سینڈنگ، رسیونگ یا بل ادائیگی کا پہلا سکرین شاٹ محفوظ کرنے کیلئے نیچے بٹن پر کلک کریں۔
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black shadow-md cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>+ Upload First Screenshot</span>
                </button>
              </div>
            </div>
          ) : viewMode === 'list' ? (
        /* ==================== LIST VIEW (فہرست ویو) ==================== */
        <div className="space-y-2.5">
          {filteredReceipts.map(receipt => {
            const catMeta = getCategoryMeta(receipt.category);
            const imgSrc = receipt.previewDataUrl || receipt.thumbnailLink || receipt.webContentLink;
            return (
              <div
                key={receipt.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 p-3 sm:p-3.5 shadow-sm transition-all flex items-center justify-between gap-3"
              >
                {/* Left: Thumbnail + Receipt Details */}
                <div
                  onClick={() => openInspector(receipt)}
                  className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer group"
                >
                  <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 relative">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={receipt.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <FileImage className="w-6 h-6" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                      <Eye className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md border font-bold ${catMeta.badgeClass}`}
                      >
                        {catMeta.urduLabel}
                      </span>
                      {(receipt.subCategory || receipt.loanBankName) && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md border border-violet-300 bg-violet-100 text-violet-800 font-extrabold inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {receipt.subCategory || receipt.loanBankName}
                        </span>
                      )}
                      <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {receipt.transactionDate}
                      </span>
                    </div>

                    <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                      {receipt.title}
                    </h3>

                    {receipt.referenceNote && (
                      <p className="text-[11px] text-slate-600 truncate">
                        TID / Note: <strong className="font-bold">{receipt.referenceNote}</strong>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                      <span>
                        Staff:{' '}
                        <strong className="text-slate-800">
                          {receipt.uploadedByName} ({receipt.uploadedByUsername})
                        </strong>
                      </span>
                      {receipt.uploaderDriveEmail && (
                        <span className="text-indigo-600 font-semibold truncate">
                          📧 {receipt.uploaderDriveEmail}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Amount + Action Buttons */}
                <div className="flex flex-col items-end justify-between gap-2 shrink-0">
                  <div className="text-right">
                    <span className="text-xs sm:text-sm font-black text-emerald-700 block">
                      Rs. {(Number(receipt.amount) || 0).toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatBytesToKB(receipt.sizeBytes)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openInspector(receipt)}
                      className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors cursor-pointer"
                      title="Inspect Full Screenshot"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    {receipt.webViewLink && (
                      <a
                        href={receipt.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors"
                        title="Open in Google Drive"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setReceiptPendingDelete(receipt)}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer"
                      title="Delete Screenshot"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ==================== ADJUSTABLE GRID VIEWS (1x Large, 2x Standard, 3x Compact) ==================== */
        <div className={gridContainerClass}>
          {filteredReceipts.map(receipt => {
            const catMeta = getCategoryMeta(receipt.category);
            const imgSrc = receipt.previewDataUrl || receipt.thumbnailLink || receipt.webContentLink;
            const isCompact3x = viewMode === 'grid_3';
            const isLarge1x = viewMode === 'grid_1';

            return (
              <div
                key={receipt.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col group"
              >
                {/* Screenshot Image Preview Container */}
                <div
                  onClick={() => openInspector(receipt)}
                  className={`relative bg-slate-100 overflow-hidden cursor-pointer ${
                    isLarge1x
                      ? 'h-80 sm:h-72'
                      : isCompact3x
                      ? 'h-32 sm:h-40'
                      : 'h-48 sm:h-56'
                  }`}
                >
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={receipt.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <FileImage className="w-8 h-8" />
                    </div>
                  )}

                  {/* Top Overlay Badge: Category */}
                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                    <span
                      className={`text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md border font-black shadow-sm backdrop-blur-md bg-white/90 text-slate-800`}
                    >
                      {isCompact3x ? catMeta.label.toUpperCase() : catMeta.urduLabel}
                    </span>
                    {!isCompact3x && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-900/80 text-white font-bold backdrop-blur-sm">
                        {receipt.transactionDate}
                      </span>
                    )}
                  </div>

                  {/* Bottom Gradient with Amount */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-2 sm:p-2.5 flex items-end justify-between">
                    <span className="text-white font-black text-xs sm:text-sm drop-shadow">
                      Rs. {(Number(receipt.amount) || 0).toLocaleString()}
                    </span>
                    <span className="p-1.5 rounded-lg bg-white/20 text-white backdrop-blur-sm">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                {/* Card Details Footer */}
                <div className={`${isCompact3x ? 'p-2' : 'p-3'} flex-1 flex flex-col justify-between gap-2`}>
                  <div className="space-y-1">
                    <h3
                      onClick={() => openInspector(receipt)}
                      className={`font-black text-slate-900 truncate cursor-pointer hover:text-indigo-600 ${
                        isCompact3x ? 'text-[11px]' : 'text-xs sm:text-sm'
                      }`}
                    >
                      {receipt.title}
                    </h3>

                    {(receipt.subCategory || receipt.loanBankName) && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-violet-800 text-[10px] font-extrabold max-w-full truncate">
                        <Building2 className="w-3 h-3 shrink-0" />
                        <span className="truncate">{receipt.subCategory || receipt.loanBankName}</span>
                      </div>
                    )}

                    {!isCompact3x && receipt.referenceNote && (
                      <p className="text-[11px] text-slate-600 truncate">
                        TID: <strong>{receipt.referenceNote}</strong>
                      </p>
                    )}

                    <div className="text-[10px] text-slate-500 space-y-0.5">
                      <div className="truncate font-bold text-slate-700">
                        👤 {receipt.uploadedByName}
                      </div>
                      {!isCompact3x && receipt.uploaderDriveEmail && (
                        <div className="truncate text-indigo-600 font-semibold">
                          📧 {receipt.uploaderDriveEmail}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Quick Actions */}
                  <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openInspector(receipt)}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[10px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Check SS</span>
                    </button>

                    {receipt.webViewLink && !isCompact3x && (
                      <a
                        href={receipt.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors"
                        title="Open in Google Drive"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setReceiptPendingDelete(receipt)}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer"
                      title="Delete Screenshot"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* ==================== UPLOAD SCREENSHOT MODAL (ONLY WHEN GMAIL IS LOGGED IN) ==================== */}
      {isDriveConnected && showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 my-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900">
                    Upload Receipt / Bill Screenshot
                  </h3>
                  <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-900 text-white border border-emerald-500 text-[11px] font-black">
                    <span className="text-emerald-300">Gmail:</span>
                    <span className="text-white">{connectedEmail}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isUploading && setShowUploadModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-3.5">
              {/* Image Picker / Camera Capture Box */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {selectedFilePreview ? (
                  <div className="relative rounded-2xl border border-slate-200 bg-slate-900 overflow-hidden h-52 flex items-center justify-center">
                    <img
                      src={selectedFilePreview}
                      alt="Preview"
                      className="max-h-full max-w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-xl bg-white/90 hover:bg-white text-slate-900 text-xs font-bold shadow-md cursor-pointer"
                    >
                      Change Image
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-7 px-4 rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50 text-center space-y-2 transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-md">
                      <Camera className="w-6 h-6" />
                    </div>
                    <div className="text-xs font-black text-slate-900">
                      سکرین شاٹ یا بل کی تصویر منتخب کریں (Gallery / Camera)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      EasyPaisa, JazzCash, Bank Transfer, ya Wholesaler Bill Screenshot
                    </div>
                  </button>
                )}
              </div>

              {/* Category Selection + Unified Add New Category / Sub-Category Button */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-baseline gap-1.5 flex-wrap">
                    <span>Receipt Category</span>
                    <span dir="rtl" className="text-[11px] font-semibold text-slate-500">
                      کیٹیگری
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!showAddCategoryInput) {
                        setTargetParentCategory(uploadCategory || 'sending');
                      }
                      setShowAddCategoryInput(prev => !prev);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Add Category / Sub</span>
                  </button>
                </div>

                {showAddCategoryInput && (
                  <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center p-0.5 bg-white rounded-lg border border-indigo-200">
                        <button
                          type="button"
                          onClick={() => setAddCategoryMode('main')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            addCategoryMode === 'main'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Main Category
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddCategoryMode('sub');
                            setTargetParentCategory(uploadCategory || 'loan_repayment');
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            addCategoryMode === 'sub'
                              ? 'bg-violet-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Sub-Category
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddCategoryInput(false);
                          setNewCategoryInput('');
                        }}
                        className="p-1 rounded-lg text-slate-500 hover:bg-indigo-100 cursor-pointer shrink-0"
                        aria-label="Close"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {addCategoryMode === 'sub' && (
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-900 mb-1">
                          Parent Category (کس کیٹیگری کے اندر بنانی ہے؟)
                        </label>
                        <select
                          value={targetParentCategory}
                          onChange={e => setTargetParentCategory(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-600"
                        >
                          {allCategoryKeys.map(catKey => {
                            const meta = getCategoryMeta(catKey);
                            return (
                              <option key={catKey} value={catKey}>
                                {meta.urduLabel}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newCategoryInput}
                        onChange={e => setNewCategoryInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveCategoryOrSubInModal();
                          }
                        }}
                        placeholder={
                          addCategoryMode === 'main'
                            ? 'New main category (e.g. Electricity Bill, Shop Rent)...'
                            : 'New sub-category (e.g. NRSP Bank, Khushhali, WAPDA)...'
                        }
                        className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-600"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleSaveCategoryOrSubInModal}
                        disabled={!newCategoryInput.trim()}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {allCategoryKeys.map(catKey => {
                    const meta = getCategoryMeta(catKey);
                    const active =
                      String(uploadCategory).toLowerCase() === String(catKey).toLowerCase();
                    const isDeletableCustom =
                      Boolean(meta.isCustom) &&
                      customCategories.some(c => c.toLowerCase() === String(catKey).toLowerCase());
                    return (
                      <div key={catKey} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            setUploadCategory(catKey);
                            setTargetParentCategory(catKey);
                            const subs = getSubCategoriesFor(catKey);
                            if (catKey === 'loan_repayment') {
                              setSelectedUploadSubCategory(
                                subs[0] || DEFAULT_LOAN_REPAYMENT_BANKS[0]
                              );
                            } else {
                              setSelectedUploadSubCategory('');
                            }
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 min-h-[44px] ${
                            isDeletableCustom ? 'pr-7' : ''
                          } ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              active ? 'bg-white' : meta.dotClass
                            }`}
                          />
                          <div className="min-w-0 flex-1 flex flex-col leading-tight">
                            <span className="text-[11px] font-bold truncate">{meta.label}</span>
                            {meta.urduOnly && (
                              <span
                                dir="rtl"
                                className={`text-[10px] truncate mt-0.5 ${
                                  active ? 'text-indigo-100' : 'text-slate-500'
                                }`}
                              >
                                {meta.urduOnly}
                              </span>
                            )}
                          </div>
                        </button>
                        {isDeletableCustom && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleRemoveCustomCategory(String(catKey));
                            }}
                            title="Remove custom category"
                            className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md transition-colors cursor-pointer ${
                              active
                                ? 'text-indigo-100 hover:bg-white/20 hover:text-white'
                                : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                            }`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Unified Sub-Category Selector (Appears automatically for Loan Repayment banks AND any category with sub-categories) */}
              {(() => {
                const activeSubs = getSubCategoriesFor(uploadCategory);
                if (activeSubs.length === 0) return null;
                const defaultLoanSet = new Set(
                  DEFAULT_LOAN_REPAYMENT_BANKS.map(b => b.toLowerCase())
                );
                const catMeta = getCategoryMeta(uploadCategory);
                return (
                  <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-black text-violet-900 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                        <span>
                          {uploadCategory === 'loan_repayment'
                            ? 'Loan Bank / Sub-Category (بینک / ادارہ)'
                            : `${catMeta.label} — Sub-Category`}
                        </span>
                      </label>
                      {uploadCategory !== 'loan_repayment' && selectedUploadSubCategory && (
                        <button
                          type="button"
                          onClick={() => setSelectedUploadSubCategory('')}
                          className="text-[10px] font-bold text-violet-700 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeSubs.map(subName => {
                        const isSelected =
                          selectedUploadSubCategory.toLowerCase() === subName.toLowerCase();
                        const canDeleteSub = !(
                          uploadCategory === 'loan_repayment' &&
                          defaultLoanSet.has(subName.toLowerCase())
                        );
                        return (
                          <div key={subName} className="inline-flex items-center">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedUploadSubCategory(
                                  isSelected && uploadCategory !== 'loan_repayment' ? '' : subName
                                )
                              }
                              className={`px-3 py-1.5 text-[11px] font-bold border transition-all cursor-pointer ${
                                canDeleteSub ? 'rounded-l-xl border-r-0' : 'rounded-xl'
                              } ${
                                isSelected
                                  ? 'bg-violet-700 text-white border-violet-700'
                                  : 'bg-white text-violet-800 border-violet-200 hover:bg-violet-100'
                              }`}
                            >
                              {subName}
                            </button>
                            {canDeleteSub && (
                              <button
                                type="button"
                                onClick={() => handleRemoveSubCategory(uploadCategory, subName)}
                                title="Remove sub-category"
                                className={`px-1.5 py-1.5 rounded-r-xl border border-l-0 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-violet-700 text-violet-200 hover:text-white border-violet-700'
                                    : 'bg-white text-slate-400 hover:text-rose-600 border-violet-200 hover:bg-rose-50'
                                }`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Title / Party Name & Amount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    پارٹی کا نام / تفصیل (Title / Party Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadTitle}
                    onChange={e => setUploadTitle(e.target.value)}
                    placeholder="مثلاً: علی ہول سیلر / JazzCash Sending"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    رقم (Amount Rs.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={uploadAmount}
                    onChange={e => setUploadAmount(e.target.value)}
                    placeholder="مثلاً: 15000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Transaction Date & TID / Reference Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    تاریخ (Date)
                  </label>
                  <div className="relative flex items-center justify-between gap-2 w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus-within:border-indigo-500">
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>{formatVaultDisplayDate(uploadDate || getTodayLocalIsoDate())}</span>
                    </span>
                    <input
                      type="date"
                      aria-label="Receipt transaction date"
                      value={uploadDate}
                      onChange={e => setUploadDate(e.target.value || getTodayLocalIsoDate())}
                      onClick={e => {
                        try {
                          (
                            e.currentTarget as HTMLInputElement & { showPicker?: () => void }
                          ).showPicker?.();
                        } catch {}
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ٹرانزیکشن آئی ڈی / نوٹ (TID / Reference)
                  </label>
                  <input
                    type="text"
                    value={uploadReferenceNote}
                    onChange={e => setUploadReferenceNote(e.target.value)}
                    placeholder="TID # یا بل نمبر (اختیاری)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Submit & Cancel */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading || !selectedFile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md cursor-pointer disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Uploading to Google Drive...</span>
                    </>
                  ) : (
                    <>
                      <Cloud className="w-4 h-4" />
                      <span>Save to 15GB Google Drive</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== FULL-SCREEN SCREENSHOT INSPECTOR (LIGHTBOX) ==================== */}
      {inspectedReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-5 text-white animate-in fade-in">
          {/* Top Bar: Receipt Info & Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-white/10 rounded-2xl p-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-black text-white truncate">
                  {inspectedReceipt.title}
                </h3>
                {(inspectedReceipt.subCategory || inspectedReceipt.loanBankName) && (
                  <span className="px-2 py-0.5 rounded-md bg-violet-500/25 text-violet-200 border border-violet-400/40 text-xs font-extrabold inline-flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    {inspectedReceipt.subCategory || inspectedReceipt.loanBankName}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs font-black">
                  Rs. {(Number(inspectedReceipt.amount) || 0).toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-300">
                  {inspectedReceipt.transactionDate}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                <span>
                  Uploaded by:{' '}
                  <strong className="text-white">
                    {inspectedReceipt.uploadedByName} ({inspectedReceipt.uploadedByUsername})
                  </strong>
                </span>
                {inspectedReceipt.uploaderDriveEmail && (
                  <span className="text-emerald-300">
                    📧 {inspectedReceipt.uploaderDriveEmail}
                  </span>
                )}
                {inspectedReceipt.referenceNote && (
                  <span className="text-amber-300">
                    TID/Ref: <strong>{inspectedReceipt.referenceNote}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Zoom, Rotate, Open in Drive & Close Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomLevel(z => Math.max(1, Number((z - 0.5).toFixed(1))))}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(z => (z >= 3 ? 1 : Number((z + 0.5).toFixed(1))))}
                className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black cursor-pointer"
                title="Cycle Zoom (1x, 1.5x, 2x, 2.5x, 3x)"
              >
                {zoomLevel}x
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(z => Math.min(3, Number((z + 0.5).toFixed(1))))}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotationDeg(r => (r + 90) % 360)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                title="Rotate 90°"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              {inspectedReceipt.webViewLink && (
                <a
                  href={inspectedReceipt.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Open in Drive</span>
                </a>
              )}

              {inspectedReceipt.previewDataUrl && (
                <a
                  href={inspectedReceipt.previewDataUrl}
                  download={inspectedReceipt.fileName || 'receipt.jpg'}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                  title="Download Screenshot"
                >
                  <Download className="w-4 h-4" />
                </a>
              )}

              <button
                type="button"
                onClick={() => setReceiptPendingDelete(inspectedReceipt)}
                className="p-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white cursor-pointer"
                title="Delete Screenshot"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setInspectedReceiptId(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer ml-1"
                title="Close Inspector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Interactive Screenshot Canvas */}
          <div className="relative flex-1 flex items-center justify-center overflow-auto my-2 select-none">
            {inspectedIndex > 0 && (
              <button
                type="button"
                onClick={() => navigateInspector(-1)}
                className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white border border-white/15 shadow-xl cursor-pointer"
                title="Previous Screenshot"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div className="max-w-full max-h-full flex items-center justify-center p-4">
              <img
                src={
                  inspectedReceipt.previewDataUrl ||
                  inspectedReceipt.thumbnailLink ||
                  inspectedReceipt.webContentLink
                }
                alt={inspectedReceipt.title}
                style={{
                  transform: `scale(${zoomLevel}) rotate(${rotationDeg}deg)`,
                  transition: 'transform 0.2s ease-out'
                }}
                className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-2xl"
              />
            </div>

            {inspectedIndex < filteredReceipts.length - 1 && (
              <button
                type="button"
                onClick={() => navigateInspector(1)}
                className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white border border-white/15 shadow-xl cursor-pointer"
                title="Next Screenshot"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Bottom Bar: Counter & Quick Zoom Buttons */}
          <div className="flex items-center justify-between bg-slate-900/90 border border-white/10 rounded-2xl px-4 py-2.5 text-xs">
            <span className="font-bold text-slate-300">
              Screenshot {inspectedIndex + 1} of {filteredReceipts.length}
            </span>
            <div className="flex items-center gap-1.5">
              {[1, 1.5, 2, 3].map(z => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoomLevel(z)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    zoomLevel === z
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white/10 text-slate-300 hover:bg-white/20'
                  }`}
                >
                  {z}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MANDATORY DELETE CONFIRMATION MODAL ==================== */}
      {receiptPendingDelete && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Confirm Receipt Deletion
                </h3>
                <p className="text-xs text-slate-500">
                  کیا آپ واقعی اس سکرین شاٹ کو گوگل ڈرائیو والٹ سے حذف کرنا چاہتے ہیں؟
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-1 text-xs">
              <div>
                <span className="text-slate-500">Title / Party:</span>{' '}
                <strong className="text-slate-900">{receiptPendingDelete.title}</strong>
              </div>
              <div>
                <span className="text-slate-500">Amount:</span>{' '}
                <strong className="text-emerald-700">
                  Rs. {(Number(receiptPendingDelete.amount) || 0).toLocaleString()}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Date:</span>{' '}
                <strong className="text-slate-800">{receiptPendingDelete.transactionDate}</strong>
              </div>
              <div>
                <span className="text-slate-500">Uploaded By:</span>{' '}
                <strong className="text-slate-800">
                  {receiptPendingDelete.uploadedByName} ({receiptPendingDelete.uploaderDriveEmail})
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setReceiptPendingDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeleteReceipt}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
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
