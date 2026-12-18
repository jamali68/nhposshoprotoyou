/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import {
  db,
  auth,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  GoogleAuthProvider,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  where
} from '../firebase';
import { signOutFromDriveVault } from '../services/googleDriveVaultService';
import {
  setActiveTelemetryShopId,
  loadShopTelemetry,
  mergeShopUsageTelemetry,
  trackNetlifyFunctionCall
} from '../utils/usageTracker';
import {
  rememberTextSuggestion,
  getCombinedSuggestions
} from '../utils/suggestionMemory';
import {
  applyPendingPwaUpdateOnNavigation,
  consumePendingViewAfterPwaUpdate,
  setPwaMutationBusy
} from '../utils/pwaUpdater';
import { DEFAULT_APP_VERSION } from '../utils/version';
import {
  mirrorPendingSyncToIdb,
  consumeSwBgSyncResults,
  registerBackgroundSync,
  triggerSwBackgroundSyncCheck,
  withTimeout,
  patchFirestoreDocDirect,
  deleteFirestoreDocDirect,
  getFirestoreDocDirect,
  listFirestoreCollectionDirect,
  ensureParentShopDocDirect,
  DirectRestResult
} from '../utils/bgSyncStore';
import firebaseConfig from '../../firebase-applet-config.json';
import { handleFirestoreError, OperationType } from '../firestoreErrorHandler';
import { encryptStaffPasswordForAdmin } from '../utils/staffPasswordVault';
import {
  sanitizeTextInput,
  validateAuthenticEmail,
  validateAuthenticName,
  validateAuthenticPhone,
  validateStrongPassword,
  generateSecurityRequestHeaders,
  verifyStoredUserRoleIntegrity
} from '../utils/securityShield';
import {
  User,
  UserRole,
  ShopProfile,
  StaffAccount,
  DailyTransaction,
  BackCashTransaction,
  WholesalerBill,
  CustomerBill,
  EasyloadRecord,
  BottleItem,
  StockTransaction,
  StockTransactionMeta,
  PosBillPaymentMethod,
  EditHistoryRecord,
  DeletedHistoryRecord,
  SystemSettings,
  CartItem,
  BackCashClosingBreakdown,
  BackCashClosingLedgerEntry,
  ShopReminder,
  ReminderType,
  ReminderDraftSeed
} from '../types/pos';
import {
  getCurrentReminderUserKey,
  loadLocalReminders,
  saveLocalReminders,
  saveReminderToCloud,
  deleteReminderFromCloud,
  subscribeToShopReminders
} from '../services/reminderService';
import {
  archivePermanentDeleteEntry,
  flushPendingPermanentDeleteArchives
} from '../superadmin/permanentDeleteArchiveService';
import {
  getTodayDateString,
  getYesterdayDateString,
  initialBottleItems,
  initialEasyloadRecords,
  initialDailyTransactions,
  initialBackCashTransactions,
  initialWholesalers,
  initialCustomers,
  initialStockTransactions,
  initialSystemSettings
} from '../data/initialData';
import {
  authorizeDeviceForEmail,
  isDeviceAuthorizedForEmail,
  getStoredAuthorizedEmail,
  checkOfflineRateLimit,
  recordOfflineAuthAttempt,
  syncOfflineAuthLogs,
  revokeDevice,
  persistSealedUserSession,
  verifySealedUserSession
} from '../utils/deviceSecurity';
import { authApi, isBannedDefaultPassword } from '../services/authApi';
import { showAppAlert, showAppNotice } from '../components/AppDialogHost';
import {
  OrphanedTransactionException,
  buildOrphanedAuthAuditPayload,
  buildOrphanedEditHistoryPayload,
  executeWithPreReversalGuard,
  validateParentKhataExists
} from '../utils/khataReversalGuard';
import { superAdminService, MASTER_SUPER_ADMIN_EMAILS } from '../superadmin/superAdminService';
import { StaffPermissionActionId, MaintenanceConfig } from '../superadmin/types';
import {
  DEFAULT_DEMO_RESET_MINUTES,
  DemoTemplatePayload,
  PublishDemoTemplateResult,
  fetchCloudDemoTemplate,
  getLocalCachedDemoTemplate,
  publishCloudDemoTemplate
} from '../utils/demoTemplateService';
import {
  CommissionRateKey,
  DEFAULT_SHOP_CASH_COMMISSION_PERCENT,
  EasyloadCommissionApplyMode,
  EasyloadCommissionConfig,
  EasyloadCommissionRates,
  EasyloadNetwork,
  applyCommissionConfigChange,
  applyEasyloadPurchaseDelta,
  calculateEasyloadPurchaseBreakdown,
  createDefaultEasyloadCommissionConfig,
  formatEasyloadPurchaseDescription,
  normalizeEasyloadCommissionConfig,
  parseEasyloadPurchaseFromTransaction,
  recalculateEasyloadTransactionsForCommissionChange,
  resolveCommissionRateForDate,
  resolveCommissionRatesForDate,
  round2,
  sanitizeRatePercent
} from '../core/easyloadPurchaseEngine';

export type ActiveView =
  | 'dashboard'
  | 'daily_cash'
  | 'back_cash'
  | 'easyload'
  | 'bottle_stock'
  | 'items_price'
  | 'wholesaler'
  | 'customer'
  | 'pos'
  | 'monthly_summary'
  | 'deleted_history'
  | 'edit_logs'
  | 'staff_management'
  | 'permissions'
  | 'google_drive_vault'
  | 'reminders'
  | 'reports'
  | 'expenses'
  | 'user_guide'
  | 'video_guide'
  | 'packages_info'
  | 'super_admin';

export interface BachatSummary {
  dayBeforeLoadSale: number;
  calculatedLoadBachat: number;
  effectiveLoadCommissionPercent: number;
  calculatedShopSale: number;
  calculatedShopBachat: number;
  shopCommissionPercent: number;
  dayBeforeCommission: number;
  commissionBachat: number;
  totalNetBachat: number;
}

interface EasyloadSaleSummary {
  jazz: number;
  telenor: number;
  zong: number;
  ufone: number;
  total: number;
}

interface POSContextType {
  // Auth & Roles (Multi-Tenant SaaS)
  currentUser: User | null;
  currentShop: ShopProfile | null;
  isNewShopSetupRequired: boolean;
  registerNewShop: (data: {
    shopName: string;
    ownerName: string;
    email: string;
    password: string;
    phone?: string;
    province: string;
    district: string;
    city?: string;
    address?: string;
  }) => Promise<{ success: boolean; error?: string; alreadyRegistered?: boolean }>;
  completeShopSetup: (shopName: string, phone?: string, address?: string, ownerName?: string, password?: string) => Promise<boolean>;
  updateShopProfile: (profile: Partial<ShopProfile>) => Promise<void>;
  showAdminProfileModal: boolean;
  setShowAdminProfileModal: (show: boolean) => void;
  login: (username: string, role?: UserRole) => boolean;
  loginWithGoogle: () => Promise<{ success: boolean; requiresOtp?: boolean; otpCode?: string; error?: string; redirecting?: boolean }>;
  resetPasswordWithGoogle: (expectedEmail?: string) => Promise<{ success: boolean; error?: string; redirecting?: boolean }>;
  loginWithGmail: (email: string, displayName?: string, skipOtp?: boolean, isGoogleVerified?: boolean, enteredPassword?: string, googleUid?: string) => Promise<{ success: boolean; requiresOtp?: boolean; otpCode?: string; error?: string }>;
  verifyGmailOTP: (email: string, enteredCode: string) => Promise<{ success: boolean; error?: string }>;
  resendGmailOTP: () => Promise<{ success: boolean; otp?: string; error?: string }>;
  cancelOtpVerification: () => void;
  isOtpVerificationRequired: boolean;
  pendingOtpEmail: string | null;
  pendingOtpCode: string | null;
  authRedirectError: string | null;
  setAuthRedirectError: (err: string | null) => void;
  loginStaff: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  loginAsOwnerDirect: (email?: string, ownerName?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  mustChangePassword: boolean;
  changeOwnerPassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;

  // Staff Management
  staffAccounts: StaffAccount[];
  addStaffAccount: (account: Omit<StaffAccount, 'id' | 'created_at' | 'created_by'>) => Promise<{ success: boolean; error?: string }>;
  updateStaffAccount: (account: StaffAccount) => Promise<{ success: boolean; error?: string }>;
  deleteStaffAccount: (id: string) => void;
  checkUsernameAvailability: (rawUsername: string, excludeStaffId?: string) => Promise<{ available: boolean; reason?: string; suggested?: string }>;

  // Clean Zero Store vs Demo Store
  isCleanStore: boolean;
  resetToCleanZeroData: () => void;
  loadDemoSampleData: () => void;

  // Interactive Demo Store Mode (Auto-resets every 30 minutes from Cloud Master Demo Template)
  isDemoMode: boolean;
  isSuperAdminDemoEditor: boolean;
  demoResetIntervalMinutes: number;
  loginDemoStore: () => void;
  enterSuperAdminDemoEditor: () => Promise<void>;
  exitSuperAdminDemoEditor: () => void;
  resetDemoData: (options?: { forceCloudRefresh?: boolean }) => Promise<void>;
  demoTimeLeft: number;
  saveCurrentAsDemoTemplate: (options?: { resetIntervalMinutes?: number }) => Promise<PublishDemoTemplateResult>;

  // Super Admin Direct Store Inspection / Support Mode (Read-Only by default until Changes toggle is turned ON)
  isSuperAdminSupportMode: boolean;
  superAdminSupportEditMode: boolean;
  isLoadingSupportStore: boolean;
  setSuperAdminSupportEditMode: (enabled: boolean) => void;
  enterStoreAsSuperAdmin: (shop: {
    id: string;
    shop_name: string;
    owner_name?: string;
    owner_email?: string;
    phone?: string;
    province?: string;
    district?: string;
    city?: string;
    address?: string;
    created_at?: string;
    package_type?: 'free' | 'basic' | 'pro';
  }) => Promise<void>;
  exitStoreAsSuperAdmin: (options?: { syncPendingBeforeExit?: boolean }) => Promise<void>;
  refreshSupportStoreFromCloud: () => Promise<void>;

  // View Navigation & Back Button Management
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  goBack: () => void;
  stepBackView: () => void;
  registerBackHandler: (handler: () => boolean) => () => void;
  executeTopBackHandler: () => boolean;

  // Global Date Filter & Privacy
  filterDate: string;
  setFilterDate: (date: string) => void;
  yesterdayDate: string;
  isPrivacyOn: boolean;
  togglePrivacy: () => void;

  // Maintenance & Independence Mode
  isMaintenanceMode: boolean;
  isMaintenanceActiveForUser: boolean;
  maintenanceMatchReason: string;
  maintenanceConfig: MaintenanceConfig;
  maintenanceCloudStatus: 'idle' | 'saving' | 'synced' | 'error';
  maintenanceNotice: string;
  setMaintenanceNotice: (msg: string) => void;
  toggleMaintenanceMode: () => void;
  updateMaintenanceConfig: (
    updater: Partial<MaintenanceConfig> | ((prev: MaintenanceConfig) => MaintenanceConfig)
  ) => Promise<boolean>;
  showIndependenceModal: boolean;
  setShowIndependenceModal: (show: boolean) => void;
  showWhatsNewModal: boolean;
  setShowWhatsNewModal: (show: boolean) => void;

  // Firebase Cloud Status & Offline Sync
  isFirebaseConnected: boolean;
  firebaseSyncStatus: 'connected' | 'syncing' | 'offline';
  lastSyncTime: Date | null;
  hasPendingChanges: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  nextSyncRemainingSec: number;
  isWaitingForOnlineSync: boolean;
  autoSyncIntervalMinutes: number;
  dailyBypassLimit: number;
  dailyBypassRemaining: number;
  activeShopPackageType: 'free' | 'basic' | 'pro';
  syncNow: (manual?: boolean) => Promise<{
    success: boolean;
    count?: number;
    noPendingData?: boolean;
    bypassLimitReached?: boolean;
    remainingBypasses?: number;
    message?: string;
    error?: string;
  }>;

  // Data Update Delayed Loading Wheel (Configurable by Super Admin, default 1000ms)
  mutationLoader: {
    active: boolean;
    actionType: 'add' | 'edit' | 'delete';
    labelUrdu: string;
    labelEn: string;
    durationMs: number;
  };
  triggerMutationLoader: (actionType?: 'add' | 'edit' | 'delete', labelUrdu?: string, labelEn?: string, customDurationMs?: number) => void;

  // PWA Installation
  isAppInstalled: boolean;
  installApp: () => Promise<boolean>;
  showTopInstallBanner: boolean;
  setShowTopInstallBanner: (show: boolean) => void;

  // Data Collections
  dailyTransactions: DailyTransaction[];
  backCashTransactions: BackCashTransaction[];
  wholesalers: WholesalerBill[];
  customers: CustomerBill[];
  easyloadRecords: Record<string, EasyloadRecord>;
  bottleItems: BottleItem[];
  stockTransactions: StockTransaction[];
  editHistory: EditHistoryRecord[];
  deletedHistory: DeletedHistoryRecord[];
  systemSettings: SystemSettings;
  setSystemSettings: React.Dispatch<React.SetStateAction<SystemSettings>>;

  // POS Cart
  cart: CartItem[];
  addToCart: (item: BottleItem) => void;
  updateCartQty: (id: string, qty: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  completeSale: () => { success: boolean; saleId?: string; total?: number; error?: string };

  // CRUD Actions
  addDailyTransaction: (tx: Omit<DailyTransaction, 'id' | 'created_by'> & { created_by?: string }) => void;
  updateDailyTransaction: (
    id: string,
    newAmount: number,
    newDesc: string,
    newType?: string,
    newDate?: string,
    extraFieldsPatch?: Record<string, any>
  ) => void;
  deleteDailyTransaction: (id: string) => void;

  addBackCash: (tx: Omit<BackCashTransaction, 'id' | 'created_by'> & { created_by?: string }) => void;
  updateBackCash: (
    id: string,
    newAmount: number,
    newNote: string,
    newType?: BackCashTransaction['type'],
    newDate?: string,
    extraFieldsPatch?: Record<string, any>
  ) => void;
  deleteBackCash: (id: string) => void;
  transferBetweenCashAccounts: (params: {
    from: 'shop' | 'back';
    to: 'shop' | 'back';
    amount: number;
    note?: string;
    transaction_date: string;
  }) => void;

  addWholesaler: (bill: Omit<WholesalerBill, 'id' | 'remaining_balance' | 'created_date' | 'status'>) => void;
  payWholesaler: (billId: string, amount: number) => void;
  addNewBillWholesaler: (billId: string, amount: number) => void;
  updateWholesaler: (bill: WholesalerBill) => void;
  deleteWholesaler: (id: string) => void;

  addCustomer: (bill: Omit<CustomerBill, 'id' | 'remaining_balance' | 'created_date' | 'status'>) => void;
  receiveCustomerPayment: (billId: string, amount: number) => void;
  payMoreCustomer: (billId: string, amount: number) => void;
  updateCustomer: (bill: CustomerBill) => void;
  deleteCustomer: (id: string) => void;

  saveEasyloadRecord: (dateStr: string, updates: Partial<EasyloadRecord>) => void;
  saveEasyloadPurchase: (network: 'jazz' | 'telenor' | 'zong' | 'ufone', amount: number, note?: string) => void;
  easyloadCommissionConfig: EasyloadCommissionConfig;
  getEasyloadCommissionRates: (dateStr?: string) => EasyloadCommissionRates;
  updateEasyloadCommissionConfig: (params: {
    dateStr: string;
    rates: Partial<Record<CommissionRateKey, unknown>>;
    mode: EasyloadCommissionApplyMode;
  }) => { success: boolean; error?: string };

  addBottleItem: (
    item: Omit<BottleItem, 'id' | 'total_stock'> & {
      initial_stock?: number;
      purchase_note?: string;
    }
  ) => boolean;
  updateBottleItem: (item: BottleItem) => boolean;
  deleteBottleItem: (id: string) => void;
  updateItemStock: (
    itemId: string,
    qty: number,
    type: 'add' | 'remove',
    note?: string,
    meta?: StockTransactionMeta
  ) => boolean;
  completeItemWisePosBill: (payload: {
    items: Array<{
      itemId: string;
      name: string;
      qty: number;
      unitRate: number;
      purchaseRate: number;
      unitLabel?: string;
    }>;
    customerName?: string;
    customerPhone?: string;
    paymentMethod?: PosBillPaymentMethod;
    discount?: number;
    cashReceived?: number;
    addToDailyCash?: boolean;
  }) => {
    success: boolean;
    error?: string;
    billId?: string;
    subtotal?: number;
    discount?: number;
    grandTotal?: number;
    cashReceived?: number;
    changeReturn?: number;
    createdAt?: string;
    customerName?: string;
    customerPhone?: string;
    paymentMethod?: PosBillPaymentMethod;
    items?: Array<{
      itemId: string;
      name: string;
      qty: number;
      unitRate: number;
      purchaseRate: number;
      unitLabel?: string;
      lineTotal: number;
    }>;
  };

  preValidateDeletedEntryRestore: (id: string) => boolean;
  restoreDeletedEntry: (id: string, targetDate?: string) => boolean;
  permanentDeleteEntry: (id: string) => void;
  markAllEditsAsRead: () => void;
  markEditLogsAsRead: (logIds: string[]) => void;

  // Reminders & Team Push Alert Actions
  reminders: ShopReminder[];
  reminderModalOpen: boolean;
  reminderModalSeed: ReminderDraftSeed | null;
  openReminderModal: (seed?: ReminderDraftSeed) => void;
  closeReminderModal: () => void;
  addReminder: (input: {
    type: ReminderType;
    message: string;
    send_mode: 'instant' | 'scheduled';
    scheduled_date: string;
    scheduled_time_12h: string;
    scheduled_at_ms: number;
    target_type: 'all' | 'user';
    target_user_key: string;
    target_user_name: string;
    linked_source?: 'daily_cash' | 'back_cash' | 'customer' | 'wholesaler' | 'manual';
    linked_tx_id?: string;
    linked_summary?: string;
    linked_amount?: number;
  }) => Promise<ShopReminder | null>;
  respondToReminder: (
    reminderId: string,
    status: 'completed' | 'incomplete',
    remarks?: string
  ) => Promise<void>;
  acknowledgeReminderResponse: (reminderId: string) => Promise<void>;
  deleteReminder: (reminderId: string) => Promise<void>;

  // Calculators
  getShopCashStats: (date: string) => { opening: number; cashIn: number; cashOut: number; balance: number };
  getBackCashTotal: (date: string) => number;
  getBackCashClosingDetails: (date: string) => BackCashClosingBreakdown;
  getYesterdayBackCashClosing: (date: string) => number;
  getLastBackCashClosingInfo: (date: string) => { amount: number; lastDate: string; hasPrior: boolean };
  getYesterdayClosingCash: (date: string) => number;
  getCalculatedYesterdaySale: (date: string) => number;
  getCommissionTotal: (date: string) => number;
  getCommissionStats: (date: string) => { daily: number; weekly: number; monthly: number };
  getEasyloadSaleSummary: (date: string) => EasyloadSaleSummary;
  getBachatProfit: (date: string) => BachatSummary;
  getRemainingPets: () => number;
  getTotalBottleSalesValue: () => number;
  getTotalPendingMarketBalance: () => number;
  getTotalWholesalerPayable: () => number;
  getTotalCustomerReceivable: () => number;

  // Export / Backup
  exportDataJSON: () => void;
  importDataJSON: (jsonString: string) => boolean;
  importDataJSONDetailed: (jsonString: string, fileName?: string) => JsonImportReport;
  importSqlData: (params: {
    targetEntity: 'bottle_items' | 'customers' | 'wholesalers' | 'daily_transactions';
    records: any[];
    mode: 'append' | 'replace';
  }) => { success: boolean; count: number; skippedCount?: number; totalInFile?: number; error?: string };
  resetToInitialData: () => void;
}

export interface JsonImportCategoryStat {
  key: string;
  label: string;
  kind: 'account' | 'entry';
  totalInFile: number;
  existingSkipped: number;
  newlyAdded: number;
}

export interface JsonImportReport {
  success: boolean;
  error?: string;
  fileName?: string;
  totalInFile: number;
  totalExistingSkipped: number;
  totalNewlyAdded: number;
  newAccountsCount: number;
  existingAccountsCount: number;
  newEntriesCount: number;
  existingEntriesCount: number;
  categories: JsonImportCategoryStat[];
}

// Username Formatter & Normalizer enforcing NH- prefix
export const formatNHUsername = (raw: string): string => {
  let val = (raw || '').trim().replace(/\s+/g, '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!val) return '';
  if (!val.toUpperCase().startsWith('NH')) {
    val = `NH-${val}`;
  } else if (/^nh[-_]/i.test(val)) {
    val = `NH-${val.slice(3)}`;
  } else {
    val = `NH-${val.slice(2)}`;
  }
  return val;
};

const ALLOWED_SHOP_SUBCOLLECTIONS = new Set<string>([
  'daily_transactions',
  'back_cash_transactions',
  'wholesaler_bills',
  'customer_bills',
  'easyload_records',
  'bottle_items',
  'stock_transactions',
  'staff_accounts',
  'edit_history',
  'deleted_history',
  'auth_audit_logs'
]);

const isValidFirestoreDocId = (id: unknown): id is string =>
  typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9._@-]+$/.test(id);

const sanitizeFirestoreValue = (val: any, depth = 0, insideArray = false): any => {
  if (depth > 16) return undefined;
  if (val === undefined || typeof val === 'function' || typeof val === 'symbol') return undefined;
  if (val === null) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'boolean' || typeof val === 'string') return val;
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) {
    if (insideArray) {
      try {
        return JSON.stringify(val);
      } catch {
        return '[]';
      }
    }
    const out: any[] = [];
    for (let i = 0; i < val.length; i++) {
      const cleaned = sanitizeFirestoreValue(val[i], depth + 1, true);
      if (cleaned !== undefined) out.push(cleaned);
    }
    return out;
  }
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const k of Object.keys(val)) {
      if (!k || k.trim() === '') continue;
      const cleaned = sanitizeFirestoreValue(val[k], depth + 1, false);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  return String(val);
};

// Helper to strip undefined/NaN/empty keys/nested arrays before writing to Firestore
const sanitizeForFirestore = <T,>(obj: T): T => {
  try {
    return sanitizeFirestoreValue(obj) as T;
  } catch {
    return JSON.parse(JSON.stringify(obj));
  }
};

// Ensures shop & subcollection payloads never carry accidental privilege-escalation fields
// that firestore.rules blocks when logged in via password/offline session (request.auth == null).
const sanitizeShopDocPayload = (obj: Record<string, any>): Record<string, any> => {
  const cleaned = sanitizeForFirestore(obj || {});
  if (cleaned && typeof cleaned === 'object' && !Array.isArray(cleaned)) {
    if (cleaned.role === 'super_admin') {
      cleaned.role = 'admin';
    }
    if (cleaned.isSuperAdmin === true) {
      delete cleaned.isSuperAdmin;
    }
  }
  return cleaned;
};

const POSContext = createContext<POSContextType | undefined>(undefined);

export const POSProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // 1. Initial State from LocalStorage (with strict Super Admin email & cryptographic seal verification)
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('taj_pos_user');
    if (!saved || saved === 'null') return null;
    try {
      const roleChecked = verifyStoredUserRoleIntegrity(JSON.parse(saved) as User);
      const parsed = verifySealedUserSession(roleChecked);
      if (!parsed) return null;
      if (parsed.role === 'super_admin' && !superAdminService.isMasterAdminEmail(parsed.email)) {
        parsed.role = 'admin';
      }
      if ('password' in parsed) {
        delete (parsed as any).password;
      }
      persistSealedUserSession(parsed);
      return parsed;
    } catch {
      return null;
    }
  });

  const [currentShop, setCurrentShop] = useState<ShopProfile | null>(() => {
    const saved = localStorage.getItem('taj_pos_shop');
    return saved ? JSON.parse(saved) : null;
  });

  const [isNewShopSetupRequired, setIsNewShopSetupRequired] = useState<boolean>(false);
  const [isOtpVerificationRequired, setIsOtpVerificationRequired] = useState<boolean>(false);
  const [pendingOtpEmail, setPendingOtpEmail] = useState<string | null>(null);
  const [pendingOtpCode, setPendingOtpCode] = useState<string | null>(null);
  const [pendingOtpChallengeToken, setPendingOtpChallengeToken] = useState<string | null>(null);
  const [showAdminProfileModal, setShowAdminProfileModal] = useState<boolean>(false);
  const [mustChangePassword, setMustChangePassword] = useState<boolean>(() => {
    try {
      if (localStorage.getItem('taj_pos_must_change_password') === 'true') {
        return true;
      }
      const savedShop = localStorage.getItem('taj_pos_shop');
      if (savedShop) {
        const s = JSON.parse(savedShop);
        return s.isLegacyPassword === true || s.password === '123456';
      }
    } catch {}
    return false;
  });

  const currentShopId = currentUser?.shopId;

  const [isCleanStore, setIsCleanStore] = useState<boolean>(() => {
    return localStorage.getItem('taj_pos_is_clean_store') === 'true';
  });

  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(() => {
    if (!currentShopId) return [];
    const key = `taj_pos_${currentShopId}_staff_accounts`;
    const saved = localStorage.getItem(key);
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (acc: any) => acc && (!acc.shop_id || acc.shop_id === currentShopId)
      );
    } catch {
      return [];
    }
  });

  // Interactive Demo Mode State (declared early so all cloud sync & reminder hooks can reference it safely)
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    return localStorage.getItem('taj_pos_is_demo') === 'true' || currentUser?.isDemo === true;
  });

  // Team & Transaction Reminders State (Real-Time Firestore + LocalStorage Offline Sync)
  const [reminders, setReminders] = useState<ShopReminder[]>(() =>
    currentShopId ? loadLocalReminders(currentShopId) : []
  );
  const remindersRef = useRef<ShopReminder[]>(reminders);
  remindersRef.current = reminders;

  const [reminderModalOpen, setReminderModalOpen] = useState<boolean>(false);
  const [reminderModalSeed, setReminderModalSeed] = useState<ReminderDraftSeed | null>(null);

  useEffect(() => {
    if (!currentShopId) {
      setReminders([]);
      return;
    }
    const localList = loadLocalReminders(currentShopId);
    setReminders(localList);

    if (isDemoMode) return;

    const unsub = subscribeToShopReminders(currentShopId, cloudList => {
      setReminders(cloudList);
      saveLocalReminders(currentShopId, cloudList);
    });
    return () => unsub();
  }, [currentShopId, isDemoMode]);

  const openReminderModal = useCallback(
    (seed?: ReminderDraftSeed) => {
      const isVerifiedSuper = Boolean(
        currentUser?.role === 'super_admin' &&
          superAdminService.isMasterAdminEmail(currentUser?.email)
      );
      if (!isVerifiedSuper && currentUser) {
        const lockCheck = superAdminService.isModuleUnlockedForUser('reminders', {
          ...currentUser,
          shopId: currentShopId || currentUser.shopId
        });
        if (!lockCheck.unlocked) {
          const msg =
            lockCheck.lockedBy === 'super_admin'
              ? '🔒 Reminders & Push Alerts آپشن سپر ایڈمن / پیکج پرمیشن کی طرف سے لاک (Locked) ہے۔'
              : '🔒 Reminders & Push Alerts آپشن شاپ ایڈمن کی طرف سے آپ کے اکاؤنٹ کیلئے لاک (Locked) ہے۔';
          showAppAlert(msg);
          return;
        }
      }
      setReminderModalSeed(seed || null);
      setReminderModalOpen(true);
    },
    [currentUser, currentShopId]
  );

  const closeReminderModal = useCallback(() => {
    setReminderModalOpen(false);
    setReminderModalSeed(null);
  }, []);

  const addReminder = useCallback(
    async (input: {
      type: ReminderType;
      message: string;
      send_mode: 'instant' | 'scheduled';
      scheduled_date: string;
      scheduled_time_12h: string;
      scheduled_at_ms: number;
      target_type: 'all' | 'user';
      target_user_key: string;
      target_user_name: string;
      linked_source?: 'daily_cash' | 'back_cash' | 'customer' | 'wholesaler' | 'manual';
      linked_tx_id?: string;
      linked_summary?: string;
      linked_amount?: number;
    }): Promise<ShopReminder | null> => {
      if (!assertSupportWriteAllowed()) return null;
      if (!currentShopId || !currentUser) return null;
      const myKey = getCurrentReminderUserKey(currentUser);
      const myName = currentUser.name || currentUser.username || 'User';
      const myRole = currentUser.role || (currentUser.isGoogleUser ? 'admin' : 'staff');
      const nowIso = new Date().toISOString();
      const newRem: ShopReminder = {
        id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        shop_id: currentShopId,
        type: input.type,
        message: input.message.trim(),
        send_mode: input.send_mode,
        scheduled_date: input.scheduled_date,
        scheduled_time_12h: input.scheduled_time_12h,
        scheduled_at_ms: input.send_mode === 'instant' ? Date.now() : input.scheduled_at_ms,
        created_by_key: myKey,
        created_by_name: myName,
        created_by_role: myRole,
        created_at: nowIso,
        target_type: input.target_type,
        target_user_key: input.target_type === 'all' ? 'all' : input.target_user_key.toLowerCase(),
        target_user_name: input.target_user_name,
        linked_source: input.linked_source || 'manual',
        linked_tx_id: input.linked_tx_id,
        linked_summary: input.linked_summary,
        linked_amount: input.linked_amount,
        status: 'pending',
        response_acked_by: []
      };

      setReminders(prev => {
        const next = [newRem, ...prev];
        saveLocalReminders(currentShopId, next);
        return next;
      });

      if (!isDemoMode) {
        await saveReminderToCloud(currentShopId, newRem);
      }
      return newRem;
    },
    [currentShopId, currentUser, isDemoMode]
  );

  const respondToReminder = useCallback(
    async (reminderId: string, status: 'completed' | 'incomplete', remarks?: string) => {
      if (!assertSupportWriteAllowed()) return;
      if (!currentShopId || !currentUser) return;
      const existing = remindersRef.current.find(r => r.id === reminderId);
      if (!existing) return;

      const myKey = getCurrentReminderUserKey(currentUser);
      const myName = currentUser.name || currentUser.username || 'User';
      const myRole = currentUser.role || (currentUser.isGoogleUser ? 'admin' : 'staff');
      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const updatedDoc: ShopReminder = {
        ...existing,
        status,
        responded_by_key: myKey,
        responded_by_name: myName,
        responded_by_role: myRole,
        responded_at: nowIso,
        responded_at_ms: nowMs,
        response_remarks: (remarks || '').trim() || undefined,
        response_acked_by: [myKey]
      };

      setReminders(prev => {
        const next = prev.map(r => (r.id === reminderId ? updatedDoc : r));
        saveLocalReminders(currentShopId, next);
        return next;
      });

      if (!isDemoMode) {
        await saveReminderToCloud(currentShopId, updatedDoc);
      }
    },
    [currentShopId, currentUser, isDemoMode]
  );

  const acknowledgeReminderResponse = useCallback(
    async (reminderId: string) => {
      if (!assertSupportWriteAllowed()) return;
      if (!currentShopId || !currentUser) return;
      const existing = remindersRef.current.find(r => r.id === reminderId);
      if (!existing) return;

      const myKey = getCurrentReminderUserKey(currentUser);
      const prevAcked = Array.isArray(existing.response_acked_by) ? existing.response_acked_by : [];
      if (prevAcked.includes(myKey)) return;

      const updatedDoc: ShopReminder = {
        ...existing,
        response_acked_by: [...prevAcked, myKey]
      };

      setReminders(prev => {
        const next = prev.map(r => (r.id === reminderId ? updatedDoc : r));
        saveLocalReminders(currentShopId, next);
        return next;
      });

      if (!isDemoMode) {
        await saveReminderToCloud(currentShopId, updatedDoc);
      }
    },
    [currentShopId, currentUser, isDemoMode]
  );

  // Flush any offline-queued 90-day Super Admin permanent delete archive records when online
  useEffect(() => {
    if (isDemoMode || !currentShopId || currentShopId === 'demo_shop_shared') return;
    void flushPendingPermanentDeleteArchives();
  }, [currentShopId, isDemoMode]);

  const deleteReminder = useCallback(
    async (reminderId: string) => {
      if (!assertSupportWriteAllowed()) return;
      if (!currentShopId) return;
      const targetReminder = remindersRef.current.find(r => r.id === reminderId);
      setReminders(prev => {
        const next = prev.filter(r => r.id !== reminderId);
        saveLocalReminders(currentShopId, next);
        return next;
      });
      if (!isDemoMode && currentShopId !== 'demo_shop_shared' && targetReminder) {
        archivePermanentDeleteEntry({
          shopId: currentShopId,
          shopName: currentShop?.shop_name || currentUser?.shopName || 'Shop',
          ownerName: currentShop?.owner_name || '',
          ownerEmail: currentShop?.owner_email || currentUser?.email || '',
          originalId: targetReminder.id,
          source: 'reminder',
          type: targetReminder.type || 'reminder',
          amount: Number(targetReminder.linked_amount || 0),
          note: targetReminder.message || targetReminder.linked_summary || 'Reminder deleted',
          transactionDate: targetReminder.scheduled_date || getTodayDateString(),
          originallyDeletedBy: currentUser?.name || currentUser?.username || 'admin',
          originallyDeletedAt: new Date().toISOString(),
          permanentlyDeletedBy: currentUser?.name || currentUser?.username || 'admin',
          permanentlyDeletedByRole: currentUser?.role || 'user',
          extraFields: {
            target_user: targetReminder.target_user_name,
            status: targetReminder.status,
            linked_summary: targetReminder.linked_summary || ''
          }
        });
      }
      if (!isDemoMode) {
        await deleteReminderFromCloud(currentShopId, reminderId);
      }
    },
    [currentShopId, currentShop, currentUser, isDemoMode]
  );

  const [activeView, setActiveViewState] = useState<ActiveView>(() => {
    try {
      const pendingDriveRaw = localStorage.getItem('nh_pos_drive_redirect_pending_v1');
      if (pendingDriveRaw) {
        const pending = JSON.parse(pendingDriveRaw);
        if (pending && Date.now() - Number(pending.ts || 0) < 5 * 60 * 1000) {
          return 'google_drive_vault';
        }
        localStorage.removeItem('nh_pos_drive_redirect_pending_v1');
      }
    } catch {}
    const restored = consumePendingViewAfterPwaUpdate();
    return (restored as ActiveView) || 'dashboard';
  });
  const activeViewRef = useRef<ActiveView>(activeView);
  activeViewRef.current = activeView;
  const viewHistoryRef = useRef<ActiveView[]>([]);
  const backHandlersRef = useRef<(() => boolean)[]>([]);

  const registerBackHandler = useCallback((handler: () => boolean) => {
    backHandlersRef.current.push(handler);
    return () => {
      backHandlersRef.current = backHandlersRef.current.filter(h => h !== handler);
    };
  }, []);

  const executeTopBackHandler = useCallback(() => {
    if (backHandlersRef.current.length > 0) {
      const top = backHandlersRef.current[backHandlersRef.current.length - 1];
      return top();
    }
    return false;
  }, []);

  const stepBackView = useCallback(() => {
    const current = activeViewRef.current;
    let nextView: ActiveView = 'dashboard';
    if (current === 'edit_logs' || current === 'deleted_history') {
      let found: ActiveView | null = null;
      while (viewHistoryRef.current.length > 0) {
        const candidate = viewHistoryRef.current.pop()!;
        if (candidate !== current && candidate !== 'edit_logs' && candidate !== 'deleted_history') {
          found = candidate;
          break;
        }
      }
      nextView = found || (current === 'edit_logs' ? 'back_cash' : 'dashboard');
    } else {
      viewHistoryRef.current = [];
      nextView = 'dashboard';
    }

    if (nextView !== current && applyPendingPwaUpdateOnNavigation(nextView)) {
      return;
    }
    setActiveViewState(nextView);
  }, []);

  const setActiveView = useCallback((newView: ActiveView) => {
    const prev = activeViewRef.current;
    if (prev === newView) return;
    if (applyPendingPwaUpdateOnNavigation(newView)) {
      return;
    }
    if (newView === 'dashboard') {
      viewHistoryRef.current = [];
    } else if (
      viewHistoryRef.current.length > 0 &&
      viewHistoryRef.current[viewHistoryRef.current.length - 1] === newView
    ) {
      viewHistoryRef.current.pop();
    } else if (prev !== 'edit_logs' && prev !== 'deleted_history') {
      viewHistoryRef.current.push(prev);
    }
    if (typeof window !== 'undefined' && window.history) {
      window.history.pushState({ appView: newView }, '', window.location.href);
    }
    setActiveViewState(newView);
  }, []);

  const goBack = useCallback(() => {
    if (executeTopBackHandler()) {
      return;
    }
    stepBackView();
  }, [executeTopBackHandler, stepBackView]);
  const [filterDate, setFilterDate] = useState<string>(getTodayDateString());
  const [isPrivacyOn, setIsPrivacyOn] = useState<boolean>(true);
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig>(() =>
    superAdminService.getMaintenanceConfig()
  );
  const [maintenanceCloudStatus, setMaintenanceCloudStatus] = useState<'idle' | 'saving' | 'synced' | 'error'>('idle');
  const [maintenanceEvalTick, setMaintenanceEvalTick] = useState<number>(0);
  const isMaintenanceMode = maintenanceConfig.enabled;
  const maintenanceNotice = maintenanceConfig.notice;
  const [showIndependenceModal, setShowIndependenceModal] = useState<boolean>(false);
  const [showWhatsNewModal, setShowWhatsNewModal] = useState<boolean>(false);

  // Interactive Demo Mode, Super Admin Demo Editor & 30-Minute Auto-Restore
  const [isSuperAdminDemoEditor, setIsSuperAdminDemoEditor] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('taj_pos_demo_editor_mode') === 'true';
    } catch {
      return false;
    }
  });

  // Super Admin Direct Store Inspection / Support Mode (Strictly Read-Only by Default!)
  const [isSuperAdminSupportMode, setIsSuperAdminSupportMode] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('taj_pos_support_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [superAdminSupportEditMode, setSuperAdminSupportEditModeState] = useState<boolean>(false);
  const [isLoadingSupportStore, setIsLoadingSupportStore] = useState<boolean>(false);
  const isSuperAdminSupportModeRef = useRef<boolean>(isSuperAdminSupportMode);
  const superAdminSupportEditModeRef = useRef<boolean>(superAdminSupportEditMode);

  useEffect(() => {
    isSuperAdminSupportModeRef.current = isSuperAdminSupportMode;
  }, [isSuperAdminSupportMode]);

  useEffect(() => {
    superAdminSupportEditModeRef.current = superAdminSupportEditMode;
  }, [superAdminSupportEditMode]);

  const setSuperAdminSupportEditMode = useCallback((enabled: boolean) => {
    if (!isSuperAdminSupportModeRef.current) {
      superAdminSupportEditModeRef.current = false;
      setSuperAdminSupportEditModeState(false);
      return;
    }
    superAdminSupportEditModeRef.current = Boolean(enabled);
    setSuperAdminSupportEditModeState(Boolean(enabled));
  }, []);

  const isSupportReadOnlyBlocked = (): boolean =>
    Boolean(isSuperAdminSupportModeRef.current && !superAdminSupportEditModeRef.current);

  const assertSupportWriteAllowed = (silent: boolean = false): boolean => {
    if (isSupportReadOnlyBlocked()) {
      if (!silent) {
        showAppAlert(
          '🔒 View-Only Mode Active — Is store mein koi tabdeeli nahi ho sakti. Changes karne ke liye upar banner se "Changes: ON" karein.'
        );
      }
      return false;
    }
    return true;
  };
  const [demoResetIntervalMinutes, setDemoResetIntervalMinutes] = useState<number>(() => {
    const cached = getLocalCachedDemoTemplate();
    return cached.meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES;
  });
  const [demoTimeLeft, setDemoTimeLeft] = useState<number>(() => {
    const cached = getLocalCachedDemoTemplate();
    const totalSec = (cached.meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES) * 60;
    const lastReset = Number(localStorage.getItem('taj_pos_demo_last_reset') || Date.now());
    const elapsed = Math.floor((Date.now() - lastReset) / 1000);
    return Math.max(0, totalSec - elapsed);
  });

  // Firebase Auth State Tracking
  const [firebaseAuthUser, setFirebaseAuthUser] = useState<any>(auth.currentUser);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);

  useEffect(() => {
    const unsubAuth = auth.onAuthStateChanged((user) => {
      setFirebaseAuthUser(user);
      setIsAuthReady(true);
    });
    return () => unsubAuth();
  }, []);

  // Firebase Cloud State
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true;
  });
  const [firebaseSyncStatus, setFirebaseSyncStatus] = useState<'connected' | 'syncing' | 'offline'>(() => {
    return typeof navigator !== 'undefined' && navigator.onLine ? 'connected' : 'offline';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateConnection = (online: boolean) => {
      setIsFirebaseConnected(online);
      setFirebaseSyncStatus(online ? 'connected' : 'offline');
    };

    updateConnection(Boolean(navigator.onLine));

    const handleOnline = () => {
      updateConnection(true);
      if (currentShopId) {
        syncOfflineAuthLogs(currentShopId);
      }
    };
    const handleOffline = () => updateConnection(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Helper to check if currently running as installed PWA (standalone window)
  const isRunningStandalone = (): boolean => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      (window.navigator as any).standalone === true ||
      (typeof document !== 'undefined' && document.referrer.includes('android-app://'))
    );
  };

  // PWA State: strictly true only when running inside installed standalone window
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() => {
    return isRunningStandalone();
  });

  const [installPromptEvent, setInstallPromptEvent] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      return (window as any).deferredInstallPrompt || null;
    }
    return null;
  });

  const [showTopInstallBanner, setShowTopInstallBanner] = useState<boolean>(() => {
    return !isRunningStandalone();
  });

  useEffect(() => {
    // 1. Initial check: If currently running in standalone mode
    if (isRunningStandalone()) {
      setIsAppInstalled(true);
      setShowTopInstallBanner(false);
      const banner = document.getElementById('pwa-install-btn');
      if (banner) banner.style.display = 'none';
    } else {
      setIsAppInstalled(false);
      setShowTopInstallBanner(true);
    }

    // 2. Sync if early script captured prompt before React mounted
    if ((window as any).deferredInstallPrompt) {
      setInstallPromptEvent((window as any).deferredInstallPrompt);
      if (isRunningStandalone()) {
        setIsAppInstalled(true);
        setShowTopInstallBanner(false);
        const banner = document.getElementById('pwa-install-btn');
        if (banner) banner.style.display = 'none';
      } else {
        setIsAppInstalled(false);
        setShowTopInstallBanner(true);
      }
    }

    const handlePromptReady = (e: any) => {
      const prompt = e.detail || (window as any).deferredInstallPrompt;
      setInstallPromptEvent(prompt);
      if (isRunningStandalone()) {
        setIsAppInstalled(true);
        setShowTopInstallBanner(false);
        const banner = document.getElementById('pwa-install-btn');
        if (banner) banner.style.display = 'none';
      } else {
        setIsAppInstalled(false);
        setShowTopInstallBanner(true);
      }
    };

    // 3. Listen to beforeinstallprompt event (fires on Android/Chrome/Edge)
    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      (window as any).deferredInstallPrompt = e;
      setInstallPromptEvent(e);
      if (isRunningStandalone()) {
        setIsAppInstalled(true);
        setShowTopInstallBanner(false);
        const banner = document.getElementById('pwa-install-btn');
        if (banner) banner.style.display = 'none';
      } else {
        setIsAppInstalled(false);
        setShowTopInstallBanner(true);
      }
    };

    // 4. Listen to appinstalled event
    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setShowTopInstallBanner(false);
      setInstallPromptEvent(null);
      (window as any).deferredInstallPrompt = null;
      try { localStorage.setItem('taj_pos_installed', 'true'); } catch {}
      const banner = document.getElementById('pwa-install-btn');
      if (banner) banner.style.display = 'none';
    };

    // 6. Listen to display-mode changes (e.g. user launches from home screen)
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsAppInstalled(true);
        setShowTopInstallBanner(false);
        try { localStorage.setItem('taj_pos_installed', 'true'); } catch {}
        const banner = document.getElementById('pwa-install-btn');
        if (banner) banner.style.display = 'none';
      }
    };

    window.addEventListener('taj_pwa_prompt_ready', handlePromptReady);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('taj_pwa_app_installed', handleAppInstalled);
    mediaQuery.addEventListener('change', handleDisplayChange);

    return () => {
      window.removeEventListener('taj_pwa_prompt_ready', handlePromptReady);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('taj_pwa_app_installed', handleAppInstalled);
      mediaQuery.removeEventListener('change', handleDisplayChange);
    };
  }, []);

  const installApp = async (): Promise<boolean> => {
    let promptToUse = installPromptEvent || (window as any).deferredInstallPrompt;
    if (promptToUse && typeof promptToUse.prompt === 'function') {
      try {
        await promptToUse.prompt();
        const choice = await promptToUse.userChoice;
        (window as any).deferredInstallPrompt = null;
        setInstallPromptEvent(null);
        if (choice?.outcome === 'accepted') {
          setIsAppInstalled(true);
          setShowTopInstallBanner(false);
          try { localStorage.setItem('taj_pos_installed', 'true'); } catch {}
          const banner = document.getElementById('pwa-install-btn');
          if (banner) banner.style.display = 'none';
          return true;
        }
        return false;
      } catch (err) {
        (window as any).deferredInstallPrompt = null;
        setInstallPromptEvent(null);
        console.warn('Install prompt error:', err);
      }
    }

    if (typeof (window as any).triggerPwaInstall === 'function' && (window as any).deferredInstallPrompt) {
      try {
        const installed = await (window as any).triggerPwaInstall();
        if (installed) {
          setIsAppInstalled(true);
          setShowTopInstallBanner(false);
          setInstallPromptEvent(null);
          return true;
        }
        return false;
      } catch (e) {
        return false;
      }
    }

    return false;
  };

  const yesterdayDate = getYesterdayDateString(filterDate);

  // Core Data Stores & Offline Sync Management
  interface PendingSyncItem {
    id: string;
    type: 'save' | 'delete';
    collection: string;
    docId: string;
    data?: any;
    timestamp: number;
  }

  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(() => {
    try {
      const stored = localStorage.getItem(`taj_pos_last_sync_${currentShopId || 'default'}`);
      return stored ? new Date(stored) : new Date();
    } catch {
      return new Date();
    }
  });

  const [pendingSyncQueue, setPendingSyncQueue] = useState<PendingSyncItem[]>(() => {
    try {
      const stored = localStorage.getItem(`taj_pos_pending_queue_${currentShopId || 'default'}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const pendingSyncQueueRef = useRef<PendingSyncItem[]>(pendingSyncQueue);

  const [shopBypassStatus, setShopBypassStatus] = useState(() =>
    superAdminService.getShopDailyBypassStatus(currentShopId || undefined)
  );

  const autoSyncIntervalMinutes = shopBypassStatus.autoSyncIntervalMinutes || 30;
  const dailyBypassLimit = shopBypassStatus.dailyLimit;
  const dailyBypassRemaining = shopBypassStatus.remainingCount;
  const activeShopPackageType = shopBypassStatus.packageType;
  const AUTO_SYNC_DURATION_MS = autoSyncIntervalMinutes * 60 * 1000;

  useEffect(() => {
    const refreshBypassAndPolicy = () => {
      const nextStatus = superAdminService.getShopDailyBypassStatus(currentShopId || undefined);
      setShopBypassStatus(nextStatus);
      // If Super Admin or package upgrade shortened the auto-sync interval (e.g. 30m -> 15m),
      // clamp any longer countdown immediately so the timer matches the active package!
      const nextIntervalMs = Math.max(1, nextStatus.autoSyncIntervalMinutes || 30) * 60 * 1000;
      const nowMs = Date.now();
      if (nextSyncAtRef.current > nowMs + nextIntervalMs) {
        const clamped = nowMs + nextIntervalMs;
        nextSyncAtRef.current = clamped;
        setNextSyncRemainingSec(Math.max(0, Math.ceil((clamped - nowMs) / 1000)));
        try {
          if (currentShopId) {
            localStorage.setItem(`taj_pos_next_sync_${currentShopId}`, String(clamped));
          }
          localStorage.setItem('taj_pos_next_sync_global', String(clamped));
        } catch {}
      }
    };
    refreshBypassAndPolicy();
    window.addEventListener('taj_module_control_updated', refreshBypassAndPolicy);
    window.addEventListener('taj_shop_bypass_updated', refreshBypassAndPolicy);
    return () => {
      window.removeEventListener('taj_module_control_updated', refreshBypassAndPolicy);
      window.removeEventListener('taj_shop_bypass_updated', refreshBypassAndPolicy);
    };
  }, [currentShopId]);

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const isSyncingRef = useRef<boolean>(false);
  const syncStartedAtRef = useRef<number>(0);

  const nextSyncAtRef = useRef<number>((() => {
    const now = Date.now();
    try {
      const shopKey = `taj_pos_next_sync_${currentShopId || 'default'}`;
      const stored = localStorage.getItem(shopKey) || localStorage.getItem('taj_pos_next_sync_global');
      const parsed = stored ? parseInt(stored, 10) : 0;
      if (parsed > 0 && parsed <= now + AUTO_SYNC_DURATION_MS) {
        try {
          localStorage.setItem(shopKey, String(parsed));
          localStorage.setItem('taj_pos_next_sync_global', String(parsed));
        } catch {}
        return parsed;
      }
    } catch {}
    const initialTarget = now + AUTO_SYNC_DURATION_MS;
    try {
      localStorage.setItem(`taj_pos_next_sync_${currentShopId || 'default'}`, String(initialTarget));
      localStorage.setItem('taj_pos_next_sync_global', String(initialTarget));
    } catch {}
    return initialTarget;
  })());

  const waitingForOnlineSyncRef = useRef<boolean>((() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
    try {
      return localStorage.getItem(`taj_pos_waiting_online_${currentShopId || 'default'}`) === 'true';
    } catch {
      return false;
    }
  })());

  const [nextSyncRemainingSec, setNextSyncRemainingSec] = useState<number>(() =>
    Math.max(0, Math.ceil((nextSyncAtRef.current - Date.now()) / 1000))
  );
  const [isWaitingForOnlineSync, setIsWaitingForOnlineSync] = useState<boolean>(() =>
    waitingForOnlineSyncRef.current
  );

  const syncStateToBgIdb = useCallback(
    (
      queueOverride?: PendingSyncItem[],
      waitingOverride?: boolean,
      nextSyncOverride?: number
    ) => {
      if (!currentShopId || isDemoMode) return;
      const queueToSave = queueOverride !== undefined ? queueOverride : pendingSyncQueueRef.current;
      const waitingToSave =
        waitingOverride !== undefined ? waitingOverride : waitingForOnlineSyncRef.current;
      const nextSyncToSave =
        nextSyncOverride !== undefined ? nextSyncOverride : nextSyncAtRef.current;

      const currentPolicy = superAdminService.getShopEffectiveSyncPolicy(currentShopId || undefined);
      const intervalMins = Math.max(1, currentPolicy.autoSyncIntervalMinutes || 30);

      let lastKnownPulse = 0;
      try {
        lastKnownPulse = Number(localStorage.getItem(`taj_pos_last_cloud_pulse_${currentShopId}`)) || 0;
      } catch {}

      void mirrorPendingSyncToIdb({
        shopId: currentShopId,
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        apiKey: firebaseConfig.apiKey,
        syncBy: currentUser?.name || currentUser?.username || currentUser?.role || 'user',
        shopName: currentShop?.shop_name || currentUser?.shopName || 'NH POS Shop',
        ownerName: currentShop?.owner_name || currentUser?.name || 'Admin',
        queue: queueToSave,
        nextSyncAt: nextSyncToSave,
        autoSyncIntervalMinutes: intervalMins,
        waitingForOnline: waitingToSave,
        lastRemotePulse: lastKnownPulse
      });
    },
    [
      currentShopId,
      isDemoMode,
      currentUser?.name,
      currentUser?.username,
      currentUser?.role,
      currentUser?.shopName,
      currentShop?.shop_name,
      currentShop?.owner_name
    ]
  );

  const reconcileSwBackgroundSync = useCallback(async (): Promise<number> => {
    if (!currentShopId || isDemoMode) return 0;
    const swResult = await consumeSwBgSyncResults(currentShopId);
    if (!swResult || swResult.flushedIds.length === 0) return 0;

    const flushedSet = new Set(swResult.flushedIds);
    const flushedAtMap = swResult.flushedAtMap || {};
    const bgSyncedAt = swResult.lastBgSyncAt || Date.now();

    const filtered = pendingSyncQueueRef.current.filter(item => {
      if (!item || !item.id) return false;
      if (!flushedSet.has(item.id)) return true;
      const flushedTs = flushedAtMap[item.id] || bgSyncedAt;
      // Keep item only if the user edited it again AFTER the background sync uploaded it
      return Number(item.timestamp || 0) > flushedTs;
    });
    const remainingCount = filtered.length;
    pendingSyncQueueRef.current = filtered;
    try {
      localStorage.setItem(`taj_pos_pending_queue_${currentShopId}`, JSON.stringify(filtered));
    } catch {}
    setPendingSyncQueue(filtered);

    const syncedDate = new Date(bgSyncedAt);
    setLastSyncTime(syncedDate);
    try {
      localStorage.setItem(`taj_pos_last_sync_${currentShopId}`, syncedDate.toISOString());
    } catch {}

    if (swResult.nextSyncAt && swResult.nextSyncAt > nextSyncAtRef.current) {
      nextSyncAtRef.current = swResult.nextSyncAt;
      setNextSyncRemainingSec(Math.max(0, Math.ceil((swResult.nextSyncAt - Date.now()) / 1000)));
      try {
        localStorage.setItem(`taj_pos_next_sync_${currentShopId}`, String(swResult.nextSyncAt));
        localStorage.setItem('taj_pos_next_sync_global', String(swResult.nextSyncAt));
      } catch {}
    }

    if (remainingCount === 0 && typeof navigator !== 'undefined' && navigator.onLine) {
      waitingForOnlineSyncRef.current = false;
      setIsWaitingForOnlineSync(false);
      setIsFirebaseConnected(true);
      setFirebaseSyncStatus('connected');
      try {
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
      } catch {}
    }

    return swResult.flushedIds.length;
  }, [currentShopId, isDemoMode]);

  const shortRetryTimerRef = useRef<any>(null);
  const shortRetryDueRef = useRef<boolean>(false);

  const resetSyncTimer30m = useCallback(() => {
    if (shortRetryTimerRef.current) {
      clearTimeout(shortRetryTimerRef.current);
      shortRetryTimerRef.current = null;
    }
    shortRetryDueRef.current = false;
    const currentPolicy = superAdminService.getShopEffectiveSyncPolicy(currentShopId || undefined);
    const intervalMins = Math.max(1, currentPolicy.autoSyncIntervalMinutes || 30);
    const durationMs = intervalMins * 60 * 1000;
    const nextTarget = Date.now() + durationMs;
    nextSyncAtRef.current = nextTarget;
    waitingForOnlineSyncRef.current = false;
    setIsWaitingForOnlineSync(false);
    setNextSyncRemainingSec(intervalMins * 60);
    try {
      if (currentShopId) {
        localStorage.setItem(`taj_pos_next_sync_${currentShopId}`, String(nextTarget));
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
      }
      localStorage.setItem('taj_pos_next_sync_global', String(nextTarget));
    } catch {}
    syncStateToBgIdb(undefined, false, nextTarget);
  }, [currentShopId, syncStateToBgIdb]);

  // If a sync fails or partially fails while online, schedule a quiet background retry in 30s
  // WITHOUT overwriting the main 15m (Pro) / 20m (Basic) / 30m (Free) package timer in the UI!
  // Also keeps waitingForOnline = true in IndexedDB when pending entries remain so locking/closing
  // the phone still lets the Service Worker flush them automatically as soon as internet stabilizes!
  const scheduleShortRetrySync = useCallback(
    (delayMs: number = 30000) => {
      const nowMs = Date.now();
      // If the main package timer already reached 00:00, restart the full package timer cycle (15m/20m/30m)
      // so the UI timer always displays the shop's real package interval instead of getting stuck on 0m 30s!
      if (nowMs >= nextSyncAtRef.current || nextSyncAtRef.current - nowMs <= 35000) {
        const currentPolicy = superAdminService.getShopEffectiveSyncPolicy(currentShopId || undefined);
        const intervalMins = Math.max(1, currentPolicy.autoSyncIntervalMinutes || 30);
        const fullTarget = nowMs + intervalMins * 60 * 1000;
        nextSyncAtRef.current = fullTarget;
        setNextSyncRemainingSec(intervalMins * 60);
        try {
          if (currentShopId) {
            localStorage.setItem(`taj_pos_next_sync_${currentShopId}`, String(fullTarget));
          }
          localStorage.setItem('taj_pos_next_sync_global', String(fullTarget));
        } catch {}
      }

      const hasRemaining = pendingSyncQueueRef.current.length > 0;
      try {
        if (currentShopId && hasRemaining) {
          localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
        }
      } catch {}
      syncStateToBgIdb(undefined, hasRemaining, nextSyncAtRef.current);

      if (shortRetryTimerRef.current) {
        clearTimeout(shortRetryTimerRef.current);
      }
      shortRetryTimerRef.current = setTimeout(() => {
        shortRetryTimerRef.current = null;
        let hasPendingMeta = false;
        try {
          if (currentShopId) {
            hasPendingMeta =
              localStorage.getItem(`taj_pos_pending_pulse_${currentShopId}`) === 'true' ||
              Boolean(localStorage.getItem(`taj_pos_pending_profile_${currentShopId}`)) ||
              Boolean(localStorage.getItem(`taj_pos_pending_easyload_comm_${currentShopId}`));
          }
        } catch {}
        if (
          typeof navigator !== 'undefined' &&
          navigator.onLine &&
          !isSyncingRef.current &&
          (pendingSyncQueueRef.current.length > 0 || hasPendingMeta)
        ) {
          shortRetryDueRef.current = true;
          void syncNowRef.current(false);
        }
      }, delayMs);
    },
    [currentShopId, syncStateToBgIdb]
  );

  // Global Data Update Delayed Loading Wheel State (Super Admin Controlled, Default 1000ms = 1 sec)
  const [mutationLoader, setMutationLoader] = useState<{
    active: boolean;
    actionType: 'add' | 'edit' | 'delete';
    labelUrdu: string;
    labelEn: string;
    durationMs: number;
  }>({
    active: false,
    actionType: 'add',
    labelUrdu: 'ڈیٹا اپڈیٹ کیا جا رہا ہے...',
    labelEn: 'Updating Data...',
    durationMs: 1000
  });
  const mutationLoaderTimerRef = useRef<any>(null);
  const isExecutingScheduledMutationRef = useRef<boolean>(false);

  const triggerMutationLoader = useCallback(
    (
      actionType: 'add' | 'edit' | 'delete' = 'add',
      labelUrdu?: string,
      labelEn?: string,
      customDurationMs?: number
    ) => {
      const delayMs =
        typeof customDurationMs === 'number'
          ? customDurationMs
          : superAdminService.getDataUpdateDelayMs();
      if (delayMs <= 0) return;

      const defaultUrdu =
        actionType === 'add'
          ? 'نیا ریکارڈ شامل کیا جا رہا ہے...'
          : actionType === 'edit'
          ? 'ریکارڈ اپڈیٹ کیا جا رہا ہے...'
          : 'ریکارڈ حذف کیا جا رہا ہے...';
      const defaultEn =
        actionType === 'add'
          ? 'Adding New Entry...'
          : actionType === 'edit'
          ? 'Updating Entry...'
          : 'Deleting Entry...';

      if (mutationLoaderTimerRef.current) {
        clearTimeout(mutationLoaderTimerRef.current);
      }

      setMutationLoader({
        active: true,
        actionType,
        labelUrdu: labelUrdu || defaultUrdu,
        labelEn: labelEn || defaultEn,
        durationMs: delayMs
      });

      mutationLoaderTimerRef.current = setTimeout(() => {
        setMutationLoader(prev => ({ ...prev, active: false }));
      }, delayMs);
    },
    []
  );

  const scheduleDataMutation = useCallback(
    (
      actionType: 'add' | 'edit' | 'delete',
      labelUrdu: string,
      labelEn: string,
      mutateFn: () => void
    ) => {
      if (isSuperAdminSupportModeRef.current && !superAdminSupportEditModeRef.current) {
        showAppAlert(
          '🔒 View-Only Mode Active — Is store mein koi tabdeeli nahi ho sakti. Changes karne ke liye upar banner se "Changes: ON" karein.'
        );
        return;
      }

      // If called inside another scheduled mutation (e.g. payWholesaler -> addDailyTransaction), execute immediately
      if (isExecutingScheduledMutationRef.current) {
        mutateFn();
        return;
      }

      const delayMs = superAdminService.getDataUpdateDelayMs();
      if (delayMs <= 0) {
        isExecutingScheduledMutationRef.current = true;
        setPwaMutationBusy(true);
        try {
          mutateFn();
        } finally {
          isExecutingScheduledMutationRef.current = false;
          setPwaMutationBusy(false);
        }
        return;
      }

      if (mutationLoaderTimerRef.current) {
        clearTimeout(mutationLoaderTimerRef.current);
      }

      setPwaMutationBusy(true);
      setMutationLoader({
        active: true,
        actionType,
        labelUrdu,
        labelEn,
        durationMs: delayMs
      });

      setTimeout(() => {
        isExecutingScheduledMutationRef.current = true;
        try {
          mutateFn();
        } finally {
          isExecutingScheduledMutationRef.current = false;
          setPwaMutationBusy(false);
        }
        setMutationLoader(prev => ({ ...prev, active: false }));
      }, delayMs);
    },
    []
  );

  // Note: Continuous platform_settings onSnapshot removed to prevent automatic network requests on every app open.

  // Sync pendingSyncQueue to localStorage & IndexedDB (for SW background sync) whenever it changes
  useEffect(() => {
    pendingSyncQueueRef.current = pendingSyncQueue;
    if (!currentShopId || isDemoMode) return;
    try {
      localStorage.setItem(`taj_pos_pending_queue_${currentShopId}`, JSON.stringify(pendingSyncQueue));
    } catch {}
    syncStateToBgIdb(pendingSyncQueue);
    if (
      pendingSyncQueue.length > 0 &&
      (typeof navigator !== 'undefined' && (!navigator.onLine || Date.now() >= nextSyncAtRef.current))
    ) {
      void registerBackgroundSync({ registerOneShot: true, registerPeriodic: true });
    }
  }, [pendingSyncQueue, currentShopId, isDemoMode, syncStateToBgIdb]);

  // Strictly true only if there is at least one unsynced pending entry
  const hasPendingChanges = pendingSyncQueue.length > 0;
  const pendingSyncCount = pendingSyncQueue.length;

  // Helper to persist to local queue scoped by shop (batched for 30m auto-sync, manual Sync Now, or online/background reconnect)
  const saveDocToShop = async (collectionName: string, docId: string, data: any) => {
    if (!currentShopId || isDemoMode) return;
    if (isSuperAdminSupportModeRef.current && !superAdminSupportEditModeRef.current) return;

    const opId = `${collectionName}_${docId}`;
    const pendingItem: PendingSyncItem = {
      id: opId,
      type: 'save',
      collection: collectionName,
      docId,
      data,
      timestamp: Date.now()
    };

    const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOfflineNow) {
      setFirebaseSyncStatus('offline');
      waitingForOnlineSyncRef.current = true;
      setIsWaitingForOnlineSync(true);
      try {
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
      } catch {}
    }

    // Queue operation locally AND mirror to IndexedDB so SW can upload automatically even if app is closed
    setPendingSyncQueue(prev => {
      const filtered = prev.filter(
        p => !(p.collection === collectionName && p.docId === docId) && p.id !== opId
      );
      const nextQueue = [...filtered, pendingItem];
      pendingSyncQueueRef.current = nextQueue;
      try {
        localStorage.setItem(`taj_pos_pending_queue_${currentShopId}`, JSON.stringify(nextQueue));
      } catch {}
      syncStateToBgIdb(nextQueue, isOfflineNow ? true : undefined);
      if (isOfflineNow || Date.now() >= nextSyncAtRef.current) {
        void registerBackgroundSync({ registerOneShot: true, registerPeriodic: true });
      }
      return nextQueue;
    });
  };

  const deleteDocFromShop = async (collectionName: string, docId: string) => {
    if (!currentShopId || isDemoMode) return;
    if (isSuperAdminSupportModeRef.current && !superAdminSupportEditModeRef.current) return;

    const opId = `del_${collectionName}_${docId}`;
    const pendingItem: PendingSyncItem = {
      id: opId,
      type: 'delete',
      collection: collectionName,
      docId,
      timestamp: Date.now()
    };

    const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOfflineNow) {
      setFirebaseSyncStatus('offline');
      waitingForOnlineSyncRef.current = true;
      setIsWaitingForOnlineSync(true);
      try {
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
      } catch {}
    }

    // Queue delete operation locally AND mirror to IndexedDB so SW can sync even if app is closed
    setPendingSyncQueue(prev => {
      const filtered = prev.filter(
        p => !(p.collection === collectionName && p.docId === docId) && p.id !== opId
      );
      const nextQueue = [...filtered, pendingItem];
      pendingSyncQueueRef.current = nextQueue;
      try {
        localStorage.setItem(`taj_pos_pending_queue_${currentShopId}`, JSON.stringify(nextQueue));
      } catch {}
      syncStateToBgIdb(nextQueue, isOfflineNow ? true : undefined);
      if (isOfflineNow || Date.now() >= nextSyncAtRef.current) {
        void registerBackgroundSync({ registerOneShot: true, registerPeriodic: true });
      }
      return nextQueue;
    });
  };

  // Helper to preserve any local pending items that haven't flushed yet
  const mergeCollectionWithPending = <T extends { id: string }>(
    remoteList: T[],
    collectionName: string
  ): T[] => {
    try {
      const rawQ = localStorage.getItem(`taj_pos_pending_queue_${currentShopId}`);
      if (!rawQ) return remoteList;
      const queue: PendingSyncItem[] = JSON.parse(rawQ);
      if (!Array.isArray(queue) || queue.length === 0) return remoteList;

      const deletedIds = new Set(
        queue.filter(q => q.collection === collectionName && q.type === 'delete').map(q => q.docId)
      );
      const pendingSaves = queue.filter(
        q => q.collection === collectionName && q.type === 'save' && q.data
      );

      const map = new Map<string, T>();
      for (const item of remoteList) {
        if (item && item.id && !deletedIds.has(item.id)) {
          map.set(item.id, item);
        }
      }
      for (const p of pendingSaves) {
        map.set(p.docId, p.data as T);
      }
      return Array.from(map.values());
    } catch {
      return remoteList;
    }
  };

  // Check if local store has any unsynced pending items for currentShopId
  const getPendingWorkForShop = useCallback(
    (shopId?: string) => {
      if (!shopId || isDemoMode) {
        return { queue: [] as PendingSyncItem[], hasPendingProfile: false, needsInitialHydration: false, hasAnyWork: false };
      }

      let storedQueue: PendingSyncItem[] = [];
      try {
        const rawQ = localStorage.getItem(`taj_pos_pending_queue_${shopId}`);
        if (rawQ) storedQueue = JSON.parse(rawQ);
      } catch {}

      const mergedQueueMap = new Map<string, PendingSyncItem>();
      for (const item of storedQueue) {
        if (item && item.id) mergedQueueMap.set(item.id, item);
      }
      for (const item of pendingSyncQueueRef.current) {
        if (item && item.id) mergedQueueMap.set(item.id, item);
      }
      const queue = Array.from(mergedQueueMap.values());

      let hasPendingProfile = false;
      try {
        hasPendingProfile = Boolean(
          localStorage.getItem(`taj_pos_pending_profile_${shopId}`) ||
          localStorage.getItem(`taj_pos_pending_easyload_comm_${shopId}`)
        );
      } catch {}

      // Only true once on a brand-new device that has never hydrated local storage for this shop
      let needsInitialHydration = false;
      try {
        const alreadyHydrated = localStorage.getItem(`taj_pos_initial_hydrated_${shopId}`) === 'true';
        const hasLocalData =
          localStorage.getItem(`taj_pos_${shopId}_daily_tx`) !== null ||
          localStorage.getItem(`taj_pos_${shopId}_back_tx`) !== null;
        if (hasLocalData && !alreadyHydrated) {
          localStorage.setItem(`taj_pos_initial_hydrated_${shopId}`, 'true');
        } else if (!alreadyHydrated && !hasLocalData) {
          needsInitialHydration = true;
        }
      } catch {}

      return {
        queue,
        hasPendingProfile,
        needsInitialHydration,
        hasAnyWork: queue.length > 0 || hasPendingProfile || needsInitialHydration
      };
    },
    [pendingSyncQueue, isDemoMode]
  );

  const remoteCloudPulseRef = useRef<number>(0);
  const remoteColSyncMapRef = useRef<Record<string, number>>({});
  const isPullingRemoteRef = useRef<boolean>(false);

  const getLocalCalendarDateKey = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Determines whether this device should perform a safe background cloud reconciliation pull:
  // - Never hydrated under v4 pulse engine
  // - App was just upgraded to a new version (e.g. v18.5.3 -> v18.6.0)
  // - Calendar date changed since last verified full cloud pull (prevents yesterday's stale cache!)
  // - Last verified full cloud pull is older than the shop's sync interval (catches any missed cross-device pulse!)
  const needsCloudReconciliation = useCallback(
    (shopId?: string): boolean => {
      if (!shopId || isDemoMode) return false;
      try {
        if (localStorage.getItem(`taj_pos_pulse_v4_${shopId}`) !== 'true') return true;
        if (localStorage.getItem(`taj_pos_synced_app_version_${shopId}`) !== DEFAULT_APP_VERSION) return true;
        if (localStorage.getItem(`taj_pos_last_full_pull_date_${shopId}`) !== getLocalCalendarDateKey()) return true;
        const lastFullPullAt = Number(localStorage.getItem(`taj_pos_last_full_pull_at_${shopId}`)) || 0;
        const policyMins = Math.max(
          15,
          superAdminService.getShopEffectiveSyncPolicy(shopId).autoSyncIntervalMinutes || 30
        );
        if (!lastFullPullAt || Date.now() - lastFullPullAt >= policyMins * 60 * 1000) {
          return true;
        }
      } catch {
        return true;
      }
      return false;
    },
    [isDemoMode]
  );

  // Pulls updated collections from Firestore (either specific changed collections or all collections)
  // using Firestore SDK with a strict timeout + automatic Direct REST fallback,
  // and merges them with any local pending items so no unsynced local work is ever lost.
  const pullCollectionsFromCloud = useCallback(
    async (
      shopId: string,
      targetCollections?: string[]
    ): Promise<{ pulledColsCount: number; allSucceeded: boolean; succeededCols: string[] }> => {
      if (!shopId || isDemoMode || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return { pulledColsCount: 0, allSucceeded: false, succeededCols: [] };
      }
      const isFullPull = !targetCollections || targetCollections.length === 0;
      const shouldPull = (colName: string) =>
        isFullPull || targetCollections.includes(colName);

      const requestedCols = [
        'shop_profile',
        'daily_transactions',
        'back_cash_transactions',
        'wholesaler_bills',
        'customer_bills',
        'easyload_records',
        'bottle_items',
        'stock_transactions',
        'staff_accounts',
        'edit_history',
        'deleted_history'
      ].filter(shouldPull);

      let authToken: string | null = null;
      try {
        if (auth.currentUser) {
          authToken = await withTimeout(auth.currentUser.getIdToken(), 2200, 'pullGetIdToken');
        }
      } catch {
        authToken = null;
      }

      const restTarget = {
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        apiKey: firebaseConfig.apiKey,
        authToken
      };

      const fetchShopDocResilient = async (): Promise<Record<string, any> | null> => {
        try {
          const snap = await withTimeout(getDoc(doc(db, 'shops', shopId)), 2500, `pullShop:${shopId}`);
          if (snap && snap.exists()) {
            return snap.data() as Record<string, any>;
          }
        } catch {}
        try {
          const restRes = await getFirestoreDocDirect(restTarget, `shops/${encodeURIComponent(shopId)}`, 5500);
          if (restRes.ok && restRes.exists && restRes.data) {
            return restRes.data as Record<string, any>;
          }
        } catch {}
        return null;
      };

      const fetchSubcolResilient = async <T extends Record<string, any>>(colName: string): Promise<T[] | null> => {
        try {
          const snap = await withTimeout(
            getDocs(collection(db, 'shops', shopId, colName)),
            2800,
            `pullCol:${colName}`
          );
          if (snap) {
            const list: T[] = [];
            snap.forEach(d => {
              const raw = d.data() as any;
              list.push({ id: d.id, ...raw } as T);
            });
            return list;
          }
        } catch {}
        try {
          const restCol = await listFirestoreCollectionDirect<T>(
            restTarget,
            `shops/${encodeURIComponent(shopId)}/${encodeURIComponent(colName)}`,
            6500
          );
          if (restCol.ok) {
            return restCol.items;
          }
        } catch {}
        return null;
      };

      const succeededCols: string[] = [];
      let pulledColsCount = 0;
      try {
        const [
          sData,
          dailyList,
          backCashList,
          wholesalersList,
          customersList,
          easyloadList,
          bottlesList,
          stockList,
          staffList,
          editList,
          delList
        ] = await Promise.all([
          shouldPull('shop_profile') ? fetchShopDocResilient() : Promise.resolve(null),
          shouldPull('daily_transactions') ? fetchSubcolResilient<DailyTransaction>('daily_transactions') : Promise.resolve(null),
          shouldPull('back_cash_transactions') ? fetchSubcolResilient<BackCashTransaction>('back_cash_transactions') : Promise.resolve(null),
          shouldPull('wholesaler_bills') ? fetchSubcolResilient<WholesalerBill>('wholesaler_bills') : Promise.resolve(null),
          shouldPull('customer_bills') ? fetchSubcolResilient<CustomerBill>('customer_bills') : Promise.resolve(null),
          shouldPull('easyload_records') ? fetchSubcolResilient<EasyloadRecord>('easyload_records') : Promise.resolve(null),
          shouldPull('bottle_items') ? fetchSubcolResilient<BottleItem>('bottle_items') : Promise.resolve(null),
          shouldPull('stock_transactions') ? fetchSubcolResilient<StockTransaction>('stock_transactions') : Promise.resolve(null),
          shouldPull('staff_accounts') ? fetchSubcolResilient<StaffAccount>('staff_accounts') : Promise.resolve(null),
          shouldPull('edit_history') ? fetchSubcolResilient<EditHistoryRecord>('edit_history') : Promise.resolve(null),
          shouldPull('deleted_history') ? fetchSubcolResilient<DeletedHistoryRecord>('deleted_history') : Promise.resolve(null)
        ]);

        if (sData) {
          if (sData.usage_telemetry) {
            mergeShopUsageTelemetry(shopId, sData.usage_telemetry);
          }
          if (sData.staff_permissions_config && typeof sData.staff_permissions_config === 'object') {
            try {
              const prevRaw = localStorage.getItem(`taj_shop_staff_perms_${shopId}`);
              const nextRaw = JSON.stringify(sData.staff_permissions_config);
              if (prevRaw !== nextRaw) {
                localStorage.setItem(`taj_shop_staff_perms_${shopId}`, nextRaw);
                window.dispatchEvent(
                  new CustomEvent('taj_module_control_updated', { detail: sData.staff_permissions_config })
                );
              }
            } catch {}
          }
          if (typeof sData.is_active === 'boolean') {
            try {
              const nextStatus = sData.is_active ? 'active' : 'suspended';
              const prevStatus = localStorage.getItem(`taj_shop_status_${shopId}`);
              if (prevStatus !== nextStatus) {
                localStorage.setItem(`taj_shop_status_${shopId}`, nextStatus);
                window.dispatchEvent(
                  new CustomEvent('taj_shop_status_changed', { detail: { shopId, isActive: sData.is_active } })
                );
              }
            } catch {}
          }
          if (typeof sData.last_data_sync_at === 'number') {
            remoteCloudPulseRef.current = Math.max(remoteCloudPulseRef.current, Number(sData.last_data_sync_at));
          }
          if (sData.collection_sync_at && typeof sData.collection_sync_at === 'object') {
            remoteColSyncMapRef.current = { ...remoteColSyncMapRef.current, ...sData.collection_sync_at };
          }
          if (sData.easyload_commission_config && typeof sData.easyload_commission_config === 'object') {
            try {
              const hasLocalPendingComm = Boolean(localStorage.getItem(`taj_pos_pending_easyload_comm_${shopId}`));
              if (!hasLocalPendingComm) {
                const normalizedComm = normalizeEasyloadCommissionConfig(sData.easyload_commission_config);
                setEasyloadCommissionConfig(normalizedComm);
                localStorage.setItem(`taj_pos_${shopId}_easyload_commissions`, JSON.stringify(normalizedComm));
              }
            } catch {}
          }
          setCurrentShop(prev => (prev ? { ...prev, ...(sData as any) } : (sData as any)));
          succeededCols.push('shop_profile');
          pulledColsCount++;
        }
        if (dailyList) {
          const merged = mergeCollectionWithPending(dailyList, 'daily_transactions');
          setDailyTransactions(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_daily_tx`, JSON.stringify(merged)); } catch {}
          succeededCols.push('daily_transactions');
          pulledColsCount++;
        }
        if (backCashList) {
          const merged = mergeCollectionWithPending(backCashList, 'back_cash_transactions');
          setBackCashTransactions(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_back_tx`, JSON.stringify(merged)); } catch {}
          succeededCols.push('back_cash_transactions');
          pulledColsCount++;
        }
        if (wholesalersList) {
          const merged = mergeCollectionWithPending(wholesalersList, 'wholesaler_bills');
          setWholesalers(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_wholesalers`, JSON.stringify(merged)); } catch {}
          succeededCols.push('wholesaler_bills');
          pulledColsCount++;
        }
        if (customersList) {
          const merged = mergeCollectionWithPending(customersList, 'customer_bills');
          setCustomers(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_customers`, JSON.stringify(merged)); } catch {}
          succeededCols.push('customer_bills');
          pulledColsCount++;
        }
        if (easyloadList) {
          const map: Record<string, EasyloadRecord> = {};
          for (const item of easyloadList) {
            const key = item.date_recorded || (item as any).id;
            if (key) map[key] = { ...item, date_recorded: item.date_recorded || key };
          }
          // Preserve any local unsynced EasyLoad edits/deletes from pending queue
          try {
            const rawQ = localStorage.getItem(`taj_pos_pending_queue_${shopId}`);
            if (rawQ) {
              const queue: PendingSyncItem[] = JSON.parse(rawQ);
              if (Array.isArray(queue)) {
                for (const q of queue) {
                  if (q && q.collection === 'easyload_records') {
                    if (q.type === 'delete') {
                      delete map[q.docId];
                    } else if (q.type === 'save' && q.data) {
                      const key = q.data.date_recorded || q.docId;
                      if (key) map[key] = { ...q.data, date_recorded: q.data.date_recorded || key };
                    }
                  }
                }
              }
            }
          } catch {}
          setEasyloadRecords(map);
          try { localStorage.setItem(`taj_pos_${shopId}_easyload`, JSON.stringify(map)); } catch {}
          succeededCols.push('easyload_records');
          pulledColsCount++;
        }
        if (bottlesList) {
          const merged = mergeCollectionWithPending(bottlesList, 'bottle_items');
          setBottleItems(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_bottles`, JSON.stringify(merged)); } catch {}
          succeededCols.push('bottle_items');
          pulledColsCount++;
        }
        if (stockList) {
          const merged = mergeCollectionWithPending(stockList, 'stock_transactions');
          setStockTransactions(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_stock_tx`, JSON.stringify(merged)); } catch {}
          succeededCols.push('stock_transactions');
          pulledColsCount++;
        }
        if (staffList) {
          const merged = mergeCollectionWithPending(staffList, 'staff_accounts');
          setStaffAccounts(merged);
          try {
            localStorage.setItem(`taj_pos_${shopId}_staff_accounts`, JSON.stringify(merged));
            const existingGlobal = JSON.parse(localStorage.getItem('taj_pos_staff_accounts') || '[]');
            const globalList: StaffAccount[] = Array.isArray(existingGlobal)
              ? existingGlobal.filter((e: any) => e && e.shop_id !== shopId && !merged.some(s => s.id === e.id))
              : [];
            localStorage.setItem('taj_pos_staff_accounts', JSON.stringify([...globalList, ...merged]));
          } catch {}
          succeededCols.push('staff_accounts');
          pulledColsCount++;
        }
        if (editList) {
          const merged = mergeCollectionWithPending(editList, 'edit_history');
          setEditHistory(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_edit_history`, JSON.stringify(merged)); } catch {}
          succeededCols.push('edit_history');
          pulledColsCount++;
        }
        if (delList) {
          const merged = mergeCollectionWithPending(delList, 'deleted_history').sort((a, b) => {
            const tA = a.deleted_at ? new Date(a.deleted_at).getTime() : 0;
            const tB = b.deleted_at ? new Date(b.deleted_at).getTime() : 0;
            if (!Number.isNaN(tA) && !Number.isNaN(tB) && tB !== tA) return tB - tA;
            return String(b.id || '').localeCompare(String(a.id || ''));
          });
          setDeletedHistory(merged);
          try { localStorage.setItem(`taj_pos_${shopId}_deleted_history`, JSON.stringify(merged)); } catch {}
          succeededCols.push('deleted_history');
          pulledColsCount++;
        }

        const allSucceeded =
          requestedCols.length > 0 &&
          requestedCols.every(col => succeededCols.includes(col));

        if (pulledColsCount > 0) {
          try {
            localStorage.setItem(`taj_pos_initial_hydrated_${shopId}`, 'true');
            if (isFullPull && allSucceeded) {
              localStorage.setItem(`taj_pos_last_full_pull_at_${shopId}`, String(Date.now()));
              localStorage.setItem(`taj_pos_last_full_pull_date_${shopId}`, getLocalCalendarDateKey());
              localStorage.setItem(`taj_pos_synced_app_version_${shopId}`, DEFAULT_APP_VERSION);
            }
          } catch {}
        }

        return { pulledColsCount, allSucceeded, succeededCols };
      } catch (fetchErr) {
        console.warn('Cloud pull note:', fetchErr);
        const allSucceeded =
          requestedCols.length > 0 &&
          requestedCols.every(col => succeededCols.includes(col));
        return { pulledColsCount, allSucceeded, succeededCols };
      }
    },
    [isDemoMode, currentShopId]
  );

  // Real-time 1-Document Super Admin Module & Feature Permission Listener:
  // Listens ONLY to doc(db, 'platform_settings', 'module_control') (1 single doc, 0 collection scans).
  // Whenever Super Admin locks/unlocks ANY module or feature permission, all Shop Admin & Staff devices update in 1-2s!
  useEffect(() => {
    if (isDemoMode) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const moduleControlRef = doc(db, 'platform_settings', 'module_control');
    const unsubscribe = onSnapshot(
      moduleControlRef,
      snap => {
        if (!snap.exists()) return;
        const cloudData = snap.data() as any;
        superAdminService.applyCloudModuleControlConfig(cloudData);
      },
      err => {
        console.warn('Platform module_control listener note:', err);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [isDemoMode, currentUser?.shopId]);

  // Real-time 1-Document Targeted System Maintenance Listener (`system_settings/maintenance`)
  // Evaluates per-shop, package-wise, and role-wise targeting on client devices while ALWAYS exempting Super Admin.
  useEffect(() => {
    const unsubMaintenance = superAdminService.subscribeMaintenanceFromCloud(cfg => {
      setMaintenanceConfig(cfg);
    });
    const handlePolicyTick = () => {
      setMaintenanceEvalTick(t => t + 1);
    };
    window.addEventListener('taj_module_control_updated', handlePolicyTick);
    return () => {
      unsubMaintenance();
      window.removeEventListener('taj_module_control_updated', handlePolicyTick);
    };
  }, []);

  // Real-time 1-Document Cross-Device Sync Pulse Listener:
  // Listens ONLY to doc(db, 'shops', currentShopId) (1 single doc, 0 collection scans).
  // Whenever ANY user or Admin completes their 30m timer OR presses "Update Now",
  // `last_data_sync_at` updates on this shop doc and all other devices immediately pull ONLY the updated collection(s)!
  useEffect(() => {
    if (!currentShopId || isDemoMode) return;

    setActiveTelemetryShopId(currentShopId, currentShop?.shop_name);

    // Immediate non-blocking hydration & version/date reconciliation on shop load (independent of WebChannel onSnapshot!):
    // Guarantees that all entries in taj-pos-sadiqabad (default) (Daily Cash, Back Cash, Easy Load, Khata, etc.)
    // are pulled via SDK or Direct REST within ~1-2s on first open, version upgrade, new day, or stale cache.
    if (typeof navigator === 'undefined' || navigator.onLine) {
      const shouldReconcileNow = needsCloudReconciliation(currentShopId);
      if (shouldReconcileNow && !isPullingRemoteRef.current) {
        isPullingRemoteRef.current = true;
        void (async () => {
          try {
            const pullRes = await pullCollectionsFromCloud(currentShopId);
            if (pullRes.pulledColsCount > 0) {
              try {
                let prevColMap: Record<string, number> = {};
                try {
                  prevColMap = JSON.parse(localStorage.getItem(`taj_pos_col_sync_at_${currentShopId}`) || '{}');
                } catch {}
                const nextColMap = { ...prevColMap };
                for (const col of pullRes.succeededCols) {
                  if (remoteColSyncMapRef.current[col]) {
                    nextColMap[col] = remoteColSyncMapRef.current[col];
                  }
                }
                localStorage.setItem(`taj_pos_col_sync_at_${currentShopId}`, JSON.stringify(nextColMap));
                if (pullRes.allSucceeded) {
                  const nowTs = remoteCloudPulseRef.current || Date.now();
                  localStorage.setItem(`taj_pos_last_cloud_pulse_${currentShopId}`, String(nowTs));
                  localStorage.setItem(`taj_pos_pulse_v4_${currentShopId}`, 'true');
                }
              } catch {}
              setLastSyncTime(new Date());
            }
          } finally {
            isPullingRemoteRef.current = false;
          }
        })();
      }
    }

    const shopDocRef = doc(db, 'shops', currentShopId);
    const unsubscribe = onSnapshot(
      shopDocRef,
      async snap => {
        if (!snap.exists()) return;
        const sData = snap.data() as any;
        if (sData.usage_telemetry) {
          mergeShopUsageTelemetry(currentShopId, sData.usage_telemetry);
        }

        // Sync Store Admin's Staff/Manager Lock/Unlock Permissions in real time across devices
        if (sData.staff_permissions_config && typeof sData.staff_permissions_config === 'object') {
          try {
            const prevRaw = localStorage.getItem(`taj_shop_staff_perms_${currentShopId}`);
            const nextRaw = JSON.stringify(sData.staff_permissions_config);
            if (prevRaw !== nextRaw) {
              localStorage.setItem(`taj_shop_staff_perms_${currentShopId}`, nextRaw);
              window.dispatchEvent(
                new CustomEvent('taj_module_control_updated', { detail: sData.staff_permissions_config })
              );
            }
          } catch {}
        }

        // Sync EasyLoad Commission % settings across Admin & Staff devices in real time
        if (sData.easyload_commission_config && typeof sData.easyload_commission_config === 'object') {
          try {
            const hasLocalPendingComm = Boolean(
              localStorage.getItem(`taj_pos_pending_easyload_comm_${currentShopId}`)
            );
            if (!hasLocalPendingComm) {
              const normalizedComm = normalizeEasyloadCommissionConfig(sData.easyload_commission_config);
              const nextRaw = JSON.stringify(normalizedComm);
              const prevRaw = localStorage.getItem(`taj_pos_${currentShopId}_easyload_commissions`);
              if (prevRaw !== nextRaw) {
                setEasyloadCommissionConfig(normalizedComm);
                localStorage.setItem(`taj_pos_${currentShopId}_easyload_commissions`, nextRaw);
              }
            }
          } catch {}
        }

        // Sync Super Admin's Store Active/Suspended Status in real time across devices
        if (typeof sData.is_active === 'boolean') {
          try {
            const nextStatus = sData.is_active ? 'active' : 'suspended';
            const prevStatus = localStorage.getItem(`taj_shop_status_${currentShopId}`);
            if (prevStatus !== nextStatus) {
              localStorage.setItem(`taj_shop_status_${currentShopId}`, nextStatus);
              window.dispatchEvent(
                new CustomEvent('taj_shop_status_changed', {
                  detail: { shopId: currentShopId, isActive: sData.is_active }
                })
              );
            }
          } catch {}
        }

        // Sync Shared Shop-Wide Daily Manual Bypass Counter & Package Sync Policy across Admin + all Staff in real time!
        if (
          sData.daily_bypass_state ||
          sData.package_type ||
          typeof sData.auto_sync_interval_minutes === 'number' ||
          typeof sData.daily_manual_bypass_limit === 'number' ||
          typeof sData.max_staff_users === 'number' ||
          sData.package_activated_at ||
          'package_expires_at' in sData
        ) {
          superAdminService.applyIncomingShopBypassState(currentShopId, sData.daily_bypass_state, {
            package_type: sData.package_type,
            auto_sync_interval_minutes: sData.auto_sync_interval_minutes,
            daily_manual_bypass_limit: sData.daily_manual_bypass_limit,
            max_staff_users: sData.max_staff_users,
            package_activated_at: sData.package_activated_at,
            package_expires_at: sData.package_expires_at,
            package_duration_preset: sData.package_duration_preset,
            package_duration_label: sData.package_duration_label,
            package_is_trial: sData.package_is_trial
          });
        }

        const remotePulse = Number(sData.last_data_sync_at) || 0;
        const remoteColMap: Record<string, number> =
          sData.collection_sync_at && typeof sData.collection_sync_at === 'object'
            ? sData.collection_sync_at
            : {};

        remoteCloudPulseRef.current = remotePulse;
        remoteColSyncMapRef.current = remoteColMap;

        let localPulse = 0;
        let localColMap: Record<string, number> = {};
        let pulseV4Initialized = false;
        try {
          localPulse = Number(localStorage.getItem(`taj_pos_last_cloud_pulse_${currentShopId}`)) || 0;
          localColMap = JSON.parse(localStorage.getItem(`taj_pos_col_sync_at_${currentShopId}`) || '{}');
          pulseV4Initialized = localStorage.getItem(`taj_pos_pulse_v4_${currentShopId}`) === 'true';
        } catch {}

        // Update shop profile metadata if changed
        setCurrentShop(prev => {
          if (!prev) return sData as ShopProfile;
          if (
            prev.shop_name !== sData.shop_name ||
            prev.owner_name !== sData.owner_name ||
            prev.owner_name_updated_date !== sData.owner_name_updated_date
          ) {
            const mergedShop = { ...prev, ...sData };
            try {
              localStorage.setItem('taj_pos_shop', JSON.stringify(mergedShop));
              localStorage.setItem(`taj_pos_shop_${currentShopId}`, JSON.stringify(mergedShop));
            } catch {}
            return mergedShop;
          }
          return prev;
        });

        // 1. One-time initial v4 sync / version-upgrade / new-day reconciliation so any cloud entry is immediately pulled
        const needsFullReconcile = !pulseV4Initialized || needsCloudReconciliation(currentShopId);
        if (needsFullReconcile && !isPullingRemoteRef.current) {
          isPullingRemoteRef.current = true;
          try {
            const pullRes = await pullCollectionsFromCloud(currentShopId);
            if (pullRes.pulledColsCount > 0) {
              const nextColMap = { ...localColMap };
              for (const col of pullRes.succeededCols) {
                if (remoteColMap[col]) nextColMap[col] = remoteColMap[col];
              }
              try {
                localStorage.setItem(`taj_pos_col_sync_at_${currentShopId}`, JSON.stringify(nextColMap));
                if (pullRes.allSucceeded) {
                  const nowTs = remotePulse || Date.now();
                  localStorage.setItem(`taj_pos_last_cloud_pulse_${currentShopId}`, String(nowTs));
                  localStorage.setItem(`taj_pos_pulse_v4_${currentShopId}`, 'true');
                }
              } catch {}
              setLastSyncTime(new Date());
            }
          } finally {
            isPullingRemoteRef.current = false;
          }
          return;
        }

        // 2. Another user or Admin just flushed data (via 30m timer or "Update Now" button)!
        // Check BOTH global last_data_sync_at AND per-collection collection_sync_at timestamps!
        const changedCols = Object.keys(remoteColMap).filter(
          col => (Number(remoteColMap[col]) || 0) > (Number(localColMap[col]) || 0)
        );
        if ((remotePulse > localPulse || changedCols.length > 0) && !isPullingRemoteRef.current) {
          isPullingRemoteRef.current = true;
          try {
            const pullRes = await pullCollectionsFromCloud(
              currentShopId,
              changedCols.length > 0 ? changedCols : undefined
            );
            const mergedColMap = { ...localColMap };
            for (const col of pullRes.succeededCols) {
              if (remoteColMap[col]) mergedColMap[col] = remoteColMap[col];
            }
            try {
              localStorage.setItem(`taj_pos_col_sync_at_${currentShopId}`, JSON.stringify(mergedColMap));
              if (pullRes.allSucceeded && remotePulse > localPulse) {
                localStorage.setItem(`taj_pos_last_cloud_pulse_${currentShopId}`, String(remotePulse));
              }
            } catch {}
            if (pullRes.pulledColsCount > 0) {
              const now = new Date();
              setLastSyncTime(now);
              try {
                localStorage.setItem(`taj_pos_last_sync_${currentShopId}`, now.toISOString());
              } catch {}
            }
          } finally {
            isPullingRemoteRef.current = false;
          }
        }
      },
      err => {
        console.warn('Shop sync pulse listener note:', err);
      }
    );

    return () => unsubscribe();
  }, [currentShopId, isDemoMode, pullCollectionsFromCloud, needsCloudReconciliation]);

  // Smart Request-Saving & Bulletproof Sync Now trigger:
  // - Never hangs on stalled mobile Firestore WebChannel sockets (strict SDK timeout + automatic direct REST fallback).
  // - Never resets the 15m/30m timer or deducts a manual bypass count unless sync actually succeeds.
  // - Never wipes unsynced items if a write fails; schedules a 30s auto-retry instead.
  const syncNow = async (
    manual: boolean = false
  ): Promise<{
    success: boolean;
    count?: number;
    noPendingData?: boolean;
    bypassLimitReached?: boolean;
    remainingBypasses?: number;
    message?: string;
    error?: string;
  }> => {
    if (!currentShopId || isDemoMode) {
      resetSyncTimer30m();
      return { success: true, count: 0, noPendingData: true, message: 'No Pending Data' };
    }

    // In Super Admin Support Read-Only Mode, NEVER push writes or deduct store bypass quota — pull cloud data only!
    if (isSuperAdminSupportModeRef.current && !superAdminSupportEditModeRef.current) {
      if (!manual) {
        return { success: true, count: 0, noPendingData: true, message: 'Read-Only Support View (No Writes)' };
      }
      if (!navigator.onLine) {
        return { success: false, error: 'انٹرنیٹ کنکشن موجود نہیں ہے۔' };
      }
      setIsSyncing(true);
      setFirebaseSyncStatus('syncing');
      try {
        await withTimeout(pullCollectionsFromCloud(currentShopId), 12000, 'supportReadOnlyPull');
        setLastSyncTime(new Date());
        setFirebaseSyncStatus('connected');
        setIsFirebaseConnected(true);
        return {
          success: true,
          count: 0,
          noPendingData: true,
          message: '✓ Store ka taza data Cloud se load ho gaya (Read-Only View)'
        };
      } catch {
        setFirebaseSyncStatus('connected');
        return { success: false, error: 'Store data refresh nahi ho saka.' };
      } finally {
        setIsSyncing(false);
      }
    }

    // Self-healing guard: if a previous sync somehow exceeded 45s without progress, release the lock
    if (isSyncingRef.current) {
      const elapsedMs = Date.now() - (syncStartedAtRef.current || 0);
      if (elapsedMs > 45000) {
        isSyncingRef.current = false;
        syncStartedAtRef.current = 0;
        setIsSyncing(false);
      } else {
        return {
          success: false,
          error: 'سنک پہلے سے جاری ہے، براہ کرم چند سیکنڈ انتظار کریں...'
        };
      }
    }

    if (!navigator.onLine) {
      setFirebaseSyncStatus('offline');
      waitingForOnlineSyncRef.current = true;
      setIsWaitingForOnlineSync(true);
      try {
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
      } catch {}
      syncStateToBgIdb(undefined, true);
      void registerBackgroundSync({
        registerOneShot: true,
        registerPeriodic: true,
        intervalMinutes: autoSyncIntervalMinutes
      });
      return { success: false, error: 'انٹرنیٹ کنکشن موجود نہیں ہے — آن لائن ہوتے ہی خودکار اپڈیٹ ہو جائے گا' };
    }

    // First reconcile anything already uploaded by the Service Worker in the background (strict 3.5s timeout guard)
    try {
      await withTimeout(reconcileSwBackgroundSync(), 3500, 'reconcileSw');
    } catch {
      // Never block foreground sync if IDB is slow
    }

    const work = getPendingWorkForShop(currentShopId);

    let localPulse = 0;
    let localColMap: Record<string, number> = {};
    let pulseV4Initialized = false;
    let hasPendingPulseRetry = false;
    try {
      localPulse = Number(localStorage.getItem(`taj_pos_last_cloud_pulse_${currentShopId}`)) || 0;
      localColMap = JSON.parse(localStorage.getItem(`taj_pos_col_sync_at_${currentShopId}`) || '{}');
      pulseV4Initialized = localStorage.getItem(`taj_pos_pulse_v4_${currentShopId}`) === 'true';
      hasPendingPulseRetry = localStorage.getItem(`taj_pos_pending_pulse_${currentShopId}`) === 'true';
    } catch {}

    const changedRemoteColsNow = Object.keys(remoteColSyncMapRef.current).filter(
      col => (Number(remoteColSyncMapRef.current[col]) || 0) > (Number(localColMap[col]) || 0)
    );
    const needsPeriodicReconcile = needsCloudReconciliation(currentShopId);
    const hasRemoteUpdatesWaiting =
      !pulseV4Initialized ||
      remoteCloudPulseRef.current > localPulse ||
      changedRemoteColsNow.length > 0 ||
      needsPeriodicReconcile;
    const isTimerExpired = Date.now() >= nextSyncAtRef.current;
    const isShortRetryRun = shortRetryDueRef.current;
    shortRetryDueRef.current = false;

    // STRICT SUPER ADMIN COUNTDOWN TIMER GUARD:
    // If this is an automatic trigger (!manual) and the Super Admin countdown timer has NOT finished yet
    // (!isTimerExpired) and initial login hydration is already done (!work.needsInitialHydration && !isShortRetryRun),
    // do NOT run early Firebase reads/writes and NEVER reset the running countdown timer when net turns off/on!
    if (!manual && !isTimerExpired && !work.needsInitialHydration && !isShortRetryRun) {
      setIsFirebaseConnected(true);
      setFirebaseSyncStatus('connected');
      waitingForOnlineSyncRef.current = false;
      setIsWaitingForOnlineSync(false);
      try {
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
      } catch {}
      syncStateToBgIdb(undefined, false, nextSyncAtRef.current);
      const currentBypass = superAdminService.getShopDailyBypassStatus(currentShopId);
      return {
        success: true,
        count: 0,
        noPendingData: true,
        remainingBypasses: currentBypass.remainingCount,
        message: 'Timer running — auto-sync will execute when countdown finishes'
      };
    }

    // SMART REQUEST SAVER (ZERO WASTED READS/WRITES & ZERO WASTED BYPASS COUNTS):
    // If there are NO local pending entries, NO pending pulse retry, AND no unpulled remote updates:
    // - On automatic timer checks (!manual), send 0 requests.
    // - On manual "Sync Now" click (manual === true), pull latest cloud records (in case entries were added via older versions or another device) while preserving the shop's bypass counter!
    if (!work.hasAnyWork && !hasRemoteUpdatesWaiting && !hasPendingPulseRetry) {
      if (manual) {
        setIsSyncing(true);
        setFirebaseSyncStatus('syncing');
        try {
          const manualPull = await withTimeout(pullCollectionsFromCloud(currentShopId), 10000, 'manualPullCloud');
          if (manualPull.allSucceeded) {
            try {
              const latestPulse = remoteCloudPulseRef.current || Date.now();
              localStorage.setItem(`taj_pos_last_cloud_pulse_${currentShopId}`, String(latestPulse));
              localStorage.setItem(
                `taj_pos_col_sync_at_${currentShopId}`,
                JSON.stringify({ ...localColMap, ...remoteColSyncMapRef.current })
              );
              localStorage.setItem(`taj_pos_pulse_v4_${currentShopId}`, 'true');
            } catch {}
          }
        } catch {}
        setIsSyncing(false);
      }
      const now = new Date();
      setLastSyncTime(now);
      setIsFirebaseConnected(true);
      setFirebaseSyncStatus('connected');
      waitingForOnlineSyncRef.current = false;
      setIsWaitingForOnlineSync(false);
      try {
        localStorage.setItem(`taj_pos_last_sync_${currentShopId}`, now.toISOString());
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
      } catch {}
      if (manual || isTimerExpired) {
        resetSyncTimer30m();
      }
      const currentBypass = superAdminService.getShopDailyBypassStatus(currentShopId);
      return {
        success: true,
        count: 0,
        noPendingData: true,
        remainingBypasses: currentBypass.remainingCount,
        message: manual
          ? `کلاؤڈ سے تازہ ترین ڈیٹا سنک ہو گیا! (بائی پاس کاؤنٹ محفوظ رہا: ${currentBypass.remainingCount}/${currentBypass.dailyLimit})`
          : `No Pending Data — کوئی پینڈنگ ڈیٹا نہیں ہے! (0 Requests Used · بائی پاس کاؤنٹ محفوظ رہا: ${currentBypass.remainingCount}/${currentBypass.dailyLimit})`
      };
    }

    // Pre-check Shared Shop-Wide Daily Manual Bypass Limit BEFORE starting sync.
    // Note: We do NOT deduct the bypass count until the sync actually succeeds!
    if (manual) {
      const bypassPreCheck = superAdminService.getShopDailyBypassStatus(currentShopId);
      setShopBypassStatus(bypassPreCheck);
      if (bypassPreCheck.remainingCount <= 0) {
        return {
          success: false,
          bypassLimitReached: true,
          remainingBypasses: 0,
          error: `آج کے مینوئل بائی پاس کاؤنٹس (${bypassPreCheck.dailyLimit}/${bypassPreCheck.dailyLimit}) مکمل ہو چکے ہیں! آٹو ٹائمر (${autoSyncIntervalMinutes}m) بغیر کسی لمٹ کے خودکار سنک کرے گا۔`
        };
      }
    }

    isSyncingRef.current = true;
    syncStartedAtRef.current = Date.now();
    setIsSyncing(true);
    setFirebaseSyncStatus('syncing');

    try {
      // Optional Firebase Auth ID token for direct Firestore REST fallback (non-blocking, 2.5s cap)
      let authToken: string | null = null;
      try {
        if (auth.currentUser) {
          authToken = await withTimeout(auth.currentUser.getIdToken(), 2500, 'getIdToken');
        }
      } catch {
        authToken = null;
      }

      const restTarget = {
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        apiKey: firebaseConfig.apiKey,
        authToken,
        refreshAuthToken: async () => {
          try {
            if (auth.currentUser) {
              return await withTimeout(auth.currentUser.getIdToken(true), 2500, 'getIdTokenForce');
            }
          } catch {}
          return null;
        }
      };

      // If Firestore SDK WebChannel times out once in this sync run, immediately route all remaining
      // operations via Direct REST API so multi-batch sync finishes in ~1-2s instead of stalling!
      let preferDirectRest = false;
      let parentShopBootstrapped = false;
      let lastFailureCode: string | undefined;
      let lastFailureStatus: number | undefined;

      const isTimeoutErr = (err: any): boolean => {
        const msg = String(err?.message || '').toLowerCase();
        return msg.includes('timeout') || msg.includes('aborted');
      };

      const isPermissionDeniedErr = (err: any): boolean => {
        const txt = String(err?.code || err?.message || '').toLowerCase();
        return txt.includes('permission-denied') || txt.includes('permission_denied') || txt.includes('missing or insufficient permissions');
      };

      const ensureParentShopDocExists = async (): Promise<boolean> => {
        if (parentShopBootstrapped) return true;
        parentShopBootstrapped = true;
        const safeShopPayload = sanitizeShopDocPayload({
          shop_name: String(currentShop?.shop_name || currentUser?.shopName || 'NH POS Shop').trim().slice(0, 120) || 'NH POS Shop',
          owner_name: String(currentShop?.owner_name || currentUser?.name || 'Admin').trim().slice(0, 120) || 'Admin',
          last_login: new Date().toISOString()
        });
        if (!preferDirectRest) {
          try {
            await withTimeout(
              setDoc(doc(db, 'shops', currentShopId), safeShopPayload, { merge: true }),
              5500,
              `bootstrapShop:${currentShopId}`
            );
            return true;
          } catch (bootSdkErr) {
            if (isTimeoutErr(bootSdkErr)) preferDirectRest = true;
          }
        }
        const bootRest = await ensureParentShopDocDirect(
          restTarget,
          currentShopId,
          {
            shopName: safeShopPayload.shop_name,
            ownerName: safeShopPayload.owner_name,
            syncBy: currentUser?.name || currentUser?.username || 'Admin'
          },
          8000
        );
        return bootRest.ok;
      };

      // Helper: Write doc via Firestore SDK (6.5s timeout), automatically falling back to Direct REST API
      // AND automatically bootstrapping `shops/{currentShopId}` if `parentShopExists(shopId)` rejected with 403!
      const writeDocResilient = async (
        collectionName: string,
        docId: string,
        cleanData: Record<string, any>
      ): Promise<DirectRestResult> => {
        const restPath = `shops/${encodeURIComponent(currentShopId)}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
        // Enforce zero plaintext passwords on staff_accounts and full-doc overwrite to erase legacy plaintext fields
        const isStaffAccountsCol = collectionName === 'staff_accounts';
        const safeWriteData = isStaffAccountsCol
          ? (() => {
              const copy: Record<string, any> = { ...cleanData };
              delete copy.password;
              return copy;
            })()
          : cleanData;

        if (!preferDirectRest) {
          try {
            await withTimeout(
              isStaffAccountsCol
                ? setDoc(doc(db, 'shops', currentShopId, collectionName, docId), safeWriteData)
                : setDoc(doc(db, 'shops', currentShopId, collectionName, docId), safeWriteData, { merge: true }),
              6500,
              `setDoc:${collectionName}/${docId}`
            );
            return { ok: true, status: 200, transient: false };
          } catch (sdkErr: any) {
            if (isTimeoutErr(sdkErr)) {
              preferDirectRest = true;
            }
            if (isPermissionDeniedErr(sdkErr) && !parentShopBootstrapped) {
              const createdParent = await ensureParentShopDocExists();
              if (createdParent && !preferDirectRest) {
                try {
                  await withTimeout(
                    isStaffAccountsCol
                      ? setDoc(doc(db, 'shops', currentShopId, collectionName, docId), safeWriteData)
                      : setDoc(doc(db, 'shops', currentShopId, collectionName, docId), safeWriteData, { merge: true }),
                    6500,
                    `setDocRetry:${collectionName}/${docId}`
                  );
                  return { ok: true, status: 200, transient: false };
                } catch {}
              }
            }
            console.warn(`SDK setDoc failed (${collectionName}/${docId}), trying direct REST:`, sdkErr?.code || sdkErr?.message || sdkErr);
          }
        }

        let restRes = await patchFirestoreDocDirect(restTarget, restPath, safeWriteData, 8500);
        if (!restRes.ok && restRes.status === 403 && !parentShopBootstrapped) {
          const createdParent = await ensureParentShopDocExists();
          if (createdParent) {
            restRes = await patchFirestoreDocDirect(restTarget, restPath, safeWriteData, 8500);
          }
        }
        if (!restRes.ok) {
          lastFailureCode = restRes.code || lastFailureCode;
          lastFailureStatus = restRes.status || lastFailureStatus;
          console.warn(`Direct REST write failed (${collectionName}/${docId}):`, restRes.status, restRes.code, restRes.error);
        }
        return restRes;
      };

      const deleteDocResilient = async (
        collectionName: string,
        docId: string
      ): Promise<DirectRestResult> => {
        const restPath = `shops/${encodeURIComponent(currentShopId)}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;

        if (!preferDirectRest) {
          try {
            await withTimeout(
              deleteDoc(doc(db, 'shops', currentShopId, collectionName, docId)),
              6500,
              `deleteDoc:${collectionName}/${docId}`
            );
            return { ok: true, status: 200, transient: false };
          } catch (sdkErr: any) {
            if (isTimeoutErr(sdkErr)) {
              preferDirectRest = true;
            }
            if (isPermissionDeniedErr(sdkErr) && !parentShopBootstrapped) {
              const createdParent = await ensureParentShopDocExists();
              if (createdParent && !preferDirectRest) {
                try {
                  await withTimeout(
                    deleteDoc(doc(db, 'shops', currentShopId, collectionName, docId)),
                    6500,
                    `deleteDocRetry:${collectionName}/${docId}`
                  );
                  return { ok: true, status: 200, transient: false };
                } catch {}
              }
            }
            console.warn(`SDK deleteDoc failed (${collectionName}/${docId}), trying direct REST:`, sdkErr?.code || sdkErr?.message || sdkErr);
          }
        }

        let restRes = await deleteFirestoreDocDirect(restTarget, restPath, 8500);
        if (!restRes.ok && restRes.status === 403 && !parentShopBootstrapped) {
          const createdParent = await ensureParentShopDocExists();
          if (createdParent) {
            restRes = await deleteFirestoreDocDirect(restTarget, restPath, 8500);
          }
        }
        if (!restRes.ok) {
          lastFailureCode = restRes.code || lastFailureCode;
          lastFailureStatus = restRes.status || lastFailureStatus;
          console.warn(`Direct REST delete failed (${collectionName}/${docId}):`, restRes.status, restRes.code, restRes.error);
        }
        return restRes;
      };

      const patchRootDocResilient = async (
        rootCollection: string,
        docId: string,
        cleanData: Record<string, any>
      ): Promise<DirectRestResult> => {
        const safePayload = rootCollection === 'shops' ? sanitizeShopDocPayload(cleanData) : sanitizeForFirestore(cleanData);
        const restPath = `${encodeURIComponent(rootCollection)}/${encodeURIComponent(docId)}`;

        if (!preferDirectRest) {
          try {
            await withTimeout(
              setDoc(doc(db, rootCollection, docId), safePayload, { merge: true }),
              6500,
              `setDoc:${rootCollection}/${docId}`
            );
            return { ok: true, status: 200, transient: false };
          } catch (sdkErr: any) {
            if (isTimeoutErr(sdkErr)) {
              preferDirectRest = true;
            }
            console.warn(`SDK root setDoc failed (${rootCollection}/${docId}), trying direct REST:`, sdkErr?.code || sdkErr?.message || sdkErr);
          }
        }

        const restRes = await patchFirestoreDocDirect(restTarget, restPath, safePayload, 8500);
        if (!restRes.ok) {
          lastFailureCode = restRes.code || lastFailureCode;
          lastFailureStatus = restRes.status || lastFailureStatus;
          console.warn(`Direct REST root write failed (${rootCollection}/${docId}):`, restRes.status, restRes.code, restRes.error);
        }
        return restRes;
      };

      // 1. Flush pending queue items in fast parallel batches (chunks of 5)
      const currentQueue = work.queue;
      const hadLocalUploadWork = currentQueue.length > 0 || work.hasPendingProfile;
      const flushedIds = new Set<string>();
      const flushedAtMap: Record<string, number> = {};
      const touchedCollections = new Set<string>();
      let flushedCount = 0;

      const BATCH_SIZE = 5;
      for (let i = 0; i < currentQueue.length; i += BATCH_SIZE) {
        // Refresh watchdog timestamp as each batch advances so slow connections never prematurely unlock
        syncStartedAtRef.current = Date.now();
        const chunk = currentQueue.slice(i, i + BATCH_SIZE);
        await Promise.all(
          chunk.map(async (item) => {
            // Auto-prune malformed/poisoned queue entries so they can NEVER block valid entries forever
            if (
              !item ||
              !item.id ||
              !item.collection ||
              !item.docId ||
              !ALLOWED_SHOP_SUBCOLLECTIONS.has(item.collection) ||
              (item.type === 'save' && (!item.data || typeof item.data !== 'object'))
            ) {
              if (item?.id) {
                flushedIds.add(item.id);
                flushedAtMap[item.id] = Number(item.timestamp || Date.now());
              }
              return;
            }

            const normalizedDocId = isValidFirestoreDocId(item.docId)
              ? item.docId
              : String(item.docId).replace(/[^a-zA-Z0-9._@-]/g, '_').slice(0, 128);
            if (!isValidFirestoreDocId(normalizedDocId)) {
              flushedIds.add(item.id);
              flushedAtMap[item.id] = Number(item.timestamp || Date.now());
              return;
            }

            let res: DirectRestResult = { ok: false };
            if (item.type === 'save' && item.data) {
              const cleanData = sanitizeShopDocPayload({
                ...item.data,
                id: item.data.id || normalizedDocId,
                shop_id: currentShopId
              });
              res = await writeDocResilient(item.collection, normalizedDocId, cleanData);
            } else if (item.type === 'delete') {
              res = await deleteDocResilient(item.collection, normalizedDocId);
            } else {
              res = { ok: true };
            }

            if (res.ok) {
              flushedIds.add(item.id);
              flushedAtMap[item.id] = Number(item.timestamp || Date.now());
              touchedCollections.add(item.collection);
              flushedCount++;
            }
          })
        );
      }

      // Safely remove ONLY items that actually succeeded (preserving failed items & any new edits added mid-sync)
      const mergedPostFlushMap = new Map<string, PendingSyncItem>();
      for (const qItem of currentQueue) {
        if (qItem && qItem.id) mergedPostFlushMap.set(qItem.id, qItem);
      }
      for (const liveItem of pendingSyncQueueRef.current) {
        if (liveItem && liveItem.id) mergedPostFlushMap.set(liveItem.id, liveItem);
      }
      const nextQueueAfterFlush = Array.from(mergedPostFlushMap.values()).filter(p => {
        if (!p || !p.id) return false;
        if (!flushedIds.has(p.id)) return true;
        const flushedTs = flushedAtMap[p.id] || 0;
        return Number(p.timestamp || 0) > flushedTs;
      });
      const remainingUnsyncedCount = nextQueueAfterFlush.length;
      pendingSyncQueueRef.current = nextQueueAfterFlush;
      try {
        localStorage.setItem(`taj_pos_pending_queue_${currentShopId}`, JSON.stringify(nextQueueAfterFlush));
      } catch {}
      setPendingSyncQueue(nextQueueAfterFlush);
      // Preserve waitingForOnline = true in IndexedDB whenever items remain unsynced so SW flushes if phone locks!
      syncStateToBgIdb(nextQueueAfterFlush, remainingUnsyncedCount > 0);

      // 1b. Flush any pending offline Admin Profile changes (Shop Name, Owner Name, Phone, Address)
      let profileStillPending = false;
      try {
        const rawPendingProfile = localStorage.getItem(`taj_pos_pending_profile_${currentShopId}`);
        if (rawPendingProfile) {
          const pendingProfile = JSON.parse(rawPendingProfile);
          if (pendingProfile && typeof pendingProfile === 'object') {
            const shopRes = await patchRootDocResilient(
              'shops',
              currentShopId,
              sanitizeShopDocPayload({
                shop_name: String(pendingProfile.shop_name || '').slice(0, 120),
                owner_name: String(pendingProfile.owner_name || '').slice(0, 120),
                owner_name_updated_date: pendingProfile.owner_name_updated_date,
                phone: String(pendingProfile.phone || '').slice(0, 32),
                address: String(pendingProfile.address || '').slice(0, 240),
                last_login: new Date().toISOString()
              })
            );

            if (shopRes.ok) {
              const cleanEmail = (pendingProfile.owner_email || currentShop?.owner_email || currentUser?.email || '').toLowerCase().trim();
              const cleanEmailKey = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
              if (cleanEmailKey) {
                await patchRootDocResilient(
                  'account_registry',
                  cleanEmailKey,
                  sanitizeShopDocPayload({
                    shop_name: pendingProfile.shop_name,
                    owner_name: pendingProfile.owner_name
                  })
                );
              }

              await patchRootDocResilient(
                'users',
                currentShopId,
                sanitizeShopDocPayload({
                  displayName: pendingProfile.owner_name,
                  shopName: pendingProfile.shop_name,
                  updatedAt: new Date().toISOString()
                })
              );

              localStorage.removeItem(`taj_pos_pending_profile_${currentShopId}`);
              touchedCollections.add('shop_profile');
              flushedCount++;
            } else {
              profileStillPending = true;
            }
          }
        }
      } catch (profErr) {
        console.warn('Pending profile sync error:', profErr);
        profileStillPending = true;
      }

      // 1c. Flush any pending offline EasyLoad Commission % configuration
      try {
        const rawPendingComm = localStorage.getItem(`taj_pos_pending_easyload_comm_${currentShopId}`);
        if (rawPendingComm) {
          const parsedComm = normalizeEasyloadCommissionConfig(JSON.parse(rawPendingComm));
          const commRes = await patchRootDocResilient(
            'shops',
            currentShopId,
            sanitizeShopDocPayload({
              easyload_commission_config: parsedComm
            })
          );
          if (commRes.ok) {
            localStorage.removeItem(`taj_pos_pending_easyload_comm_${currentShopId}`);
            touchedCollections.add('shop_profile');
            flushedCount++;
          } else {
            profileStillPending = true;
          }
        }
      } catch (commErr) {
        console.warn('Pending easyload commission sync error:', commErr);
        profileStillPending = true;
      }

      // 2. If another user uploaded newer data to Cloud (or initial hydration / reconciliation is needed), pull those updates (10s guard)
      let pulledRemoteCols = 0;
      let pullAllSucceeded = false;
      let pulledSucceededCols: string[] = [];
      if (work.needsInitialHydration || hasRemoteUpdatesWaiting) {
        const remoteColMap = remoteColSyncMapRef.current;
        const changedCols = Object.keys(remoteColMap).filter(
          col => (Number(remoteColMap[col]) || 0) > (Number(localColMap[col]) || 0)
        );
        try {
          const pullRes = await withTimeout(
            pullCollectionsFromCloud(
              currentShopId,
              work.needsInitialHydration || !pulseV4Initialized || needsPeriodicReconcile || changedCols.length === 0
                ? undefined
                : changedCols
            ),
            10000,
            'pullCollectionsFromCloud'
          );
          pulledRemoteCols = pullRes.pulledColsCount;
          pullAllSucceeded = pullRes.allSucceeded;
          pulledSucceededCols = pullRes.succeededCols;
        } catch (pullErr) {
          console.warn('Remote pull timed out/skipped:', pullErr);
        }
      }

      // 2b. Check if ALL local uploads failed:
      // Do NOT deduct bypass count, do NOT update lastSyncTime, keep waitingForOnline armed for SW,
      // schedule a 30s retry, and show an accurate diagnostic message!
      if (hadLocalUploadWork && flushedCount === 0 && (remainingUnsyncedCount > 0 || profileStillPending)) {
        setFirebaseSyncStatus('offline');
        scheduleShortRetrySync(30000);
        void registerBackgroundSync({
          registerOneShot: true,
          registerPeriodic: true,
          intervalMinutes: autoSyncIntervalMinutes
        });

        let diagnosticUrdu =
          'نیٹ ورک سست ہونے کی وجہ سے سنک مکمل نہ ہو سکا — 30 سیکنڈ بعد خودکار دوبارہ کوشش ہوگی (بائی پاس کاؤنٹ محفوظ رہا)';
        if (lastFailureStatus === 403 || lastFailureCode === 'PERMISSION_DENIED') {
          diagnosticUrdu =
            'کلاؤڈ پرمیشن ایرر (403) کی وجہ سے سنک رکا ہوا ہے — براہ کرم گوگل اکاؤنٹ سے دوبارہ لاگ ان کر کے کوشش کریں (بائی پاس کاؤنٹ محفوظ رہا)';
        } else if (lastFailureStatus === 401 || lastFailureCode === 'UNAUTHENTICATED') {
          diagnosticUrdu =
            'سیشن کی مدت ختم ہونے (401) کی وجہ سے سنک نہ ہو سکا — 30 سیکنڈ میں دوبارہ کوشش ہوگی (بائی پاس کاؤنٹ محفوظ رہا)';
        } else if (lastFailureStatus === 429 || lastFailureCode === 'RESOURCE_EXHAUSTED') {
          diagnosticUrdu =
            'کلاؤڈ کوٹہ عارضی طور پر مصروف ہے (429) — 30 سیکنڈ بعد خودکار دوبارہ کوشش ہوگی (بائی پاس کاؤنٹ محفوظ رہا)';
        } else if (lastFailureStatus === 400 || lastFailureCode === 'INVALID_ARGUMENT') {
          diagnosticUrdu =
            'ڈیٹا فارمیٹ ایرر (400) — براہ کرم انٹری چیک کر کے دوبارہ سنک کریں (بائی پاس کاؤنٹ محفوظ رہا)';
        }

        return {
          success: false,
          count: 0,
          error: diagnosticUrdu
        };
      }

      // 3. Deduct 1 manual bypass count ONLY NOW that real data actually synced!
      let consumedBypassRemaining: number | undefined;
      let pendingBypassCloudState: any = null;
      if (manual && (flushedCount > 0 || pulledRemoteCols > 0 || hasRemoteUpdatesWaiting)) {
        const bypassCheck = await superAdminService.consumeShopManualBypass(
          currentShopId,
          currentUser?.name || currentUser?.username || currentUser?.role || 'User',
          { skipCloudWrite: true }
        );
        const latestBypass = superAdminService.getShopDailyBypassStatus(currentShopId);
        setShopBypassStatus(latestBypass);
        consumedBypassRemaining = bypassCheck.remainingCount;
        pendingBypassCloudState = bypassCheck.nextState;
      }

      // 4. Broadcast Cross-Device Sync Pulse + Daily Bypass State on `shops/{currentShopId}`
      //    Guarantees monotonic `last_data_sync_at` with automatic isolated fallback so telemetry/bypass drift
      //    can NEVER silently drop cross-device sync notifications!
      let pulseStillPending = false;
      if (flushedCount > 0 || touchedCollections.size > 0 || hasPendingPulseRetry) {
        let pulseTs = Math.max(Date.now(), remoteCloudPulseRef.current + 1);
        const syncByLabel = currentUser?.name || currentUser?.username || currentUser?.role || 'user';
        const buildColMap = (ts: number): Record<string, number> => {
          const map: Record<string, number> = {
            ...remoteColSyncMapRef.current,
            ...localColMap
          };
          touchedCollections.forEach(c => {
            map[c] = ts;
          });
          return map;
        };

        let nextColMap = buildColMap(pulseTs);
        let pulseRes = await patchRootDocResilient(
          'shops',
          currentShopId,
          sanitizeShopDocPayload({
            last_data_sync_at: pulseTs,
            last_data_sync_by: syncByLabel,
            collection_sync_at: nextColMap,
            usage_telemetry: loadShopTelemetry(currentShopId),
            ...(pendingBypassCloudState ? { daily_bypass_state: pendingBypassCloudState } : {})
          })
        );

        // Fallback 1: If combined payload failed (e.g. telemetry/bypass payload issue or clock skew),
        // broadcast a minimal pulse-only update so other devices NEVER miss the sync signal!
        if (!pulseRes.ok) {
          if (pulseRes.status === 403 || pulseRes.status === 400) {
            try {
              const srvDoc = await getFirestoreDocDirect(
                restTarget,
                `shops/${encodeURIComponent(currentShopId)}`,
                4500
              );
              const srvPulse = Number(srvDoc.data?.last_data_sync_at) || 0;
              if (srvPulse >= pulseTs) {
                pulseTs = Math.max(Date.now(), srvPulse + 1);
                nextColMap = buildColMap(pulseTs);
              }
            } catch {}
          }
          pulseRes = await patchRootDocResilient(
            'shops',
            currentShopId,
            sanitizeShopDocPayload({
              last_data_sync_at: pulseTs,
              last_data_sync_by: syncByLabel,
              collection_sync_at: nextColMap
            })
          );
          if (pendingBypassCloudState) {
            void patchRootDocResilient(
              'shops',
              currentShopId,
              sanitizeShopDocPayload({ daily_bypass_state: pendingBypassCloudState })
            );
          }
        }

        if (pulseRes.ok) {
          remoteCloudPulseRef.current = pulseTs;
          remoteColSyncMapRef.current = nextColMap;
          try {
            localStorage.setItem(`taj_pos_last_cloud_pulse_${currentShopId}`, String(pulseTs));
            localStorage.setItem(`taj_pos_col_sync_at_${currentShopId}`, JSON.stringify(nextColMap));
            localStorage.setItem(`taj_pos_pulse_v4_${currentShopId}`, 'true');
            localStorage.removeItem(`taj_pos_pending_pulse_${currentShopId}`);
          } catch {}
        } else {
          pulseStillPending = true;
          try {
            localStorage.setItem(`taj_pos_pending_pulse_${currentShopId}`, 'true');
          } catch {}
        }
      } else if (hasRemoteUpdatesWaiting) {
        const mergedColMap = { ...localColMap };
        for (const col of pulledSucceededCols) {
          if (remoteColSyncMapRef.current[col]) {
            mergedColMap[col] = remoteColSyncMapRef.current[col];
          }
        }
        try {
          localStorage.setItem(`taj_pos_col_sync_at_${currentShopId}`, JSON.stringify(mergedColMap));
          if (pullAllSucceeded) {
            const latestPulse = remoteCloudPulseRef.current || Date.now();
            localStorage.setItem(`taj_pos_last_cloud_pulse_${currentShopId}`, String(latestPulse));
            localStorage.setItem(`taj_pos_pulse_v4_${currentShopId}`, 'true');
          }
        } catch {}
        if (pendingBypassCloudState) {
          await patchRootDocResilient(
            'shops',
            currentShopId,
            sanitizeShopDocPayload({ daily_bypass_state: pendingBypassCloudState })
          );
        }
      }

      const now = new Date();
      setLastSyncTime(now);
      setIsFirebaseConnected(true);
      setFirebaseSyncStatus('connected');
      try {
        localStorage.setItem(`taj_pos_last_sync_${currentShopId}`, now.toISOString());
        localStorage.setItem(`taj_pos_initial_hydrated_${currentShopId}`, 'true');
      } catch {}

      // Reset full package timer ONLY when all pending items & pulse are cleared; otherwise retry in 30s!
      if (remainingUnsyncedCount > 0 || profileStillPending || pulseStillPending) {
        scheduleShortRetrySync(30000);
        void registerBackgroundSync({
          registerOneShot: true,
          registerPeriodic: true,
          intervalMinutes: autoSyncIntervalMinutes
        });
      } else {
        waitingForOnlineSyncRef.current = false;
        setIsWaitingForOnlineSync(false);
        try {
          localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
        } catch {}
        if (manual || isTimerExpired) {
          resetSyncTimer30m();
        } else {
          syncStateToBgIdb(nextQueueAfterFlush, false, nextSyncAtRef.current);
        }
      }

      return {
        success: true,
        count: flushedCount,
        noPendingData: false,
        remainingBypasses: consumedBypassRemaining,
        message:
          remainingUnsyncedCount > 0
            ? `✓ ${flushedCount} انٹریز سنک ہو گئیں — باقی ${remainingUnsyncedCount} انٹریز 30 سیکنڈ میں خودکار اپڈیٹ ہوں گی`
            : flushedCount > 0
            ? `✓ ${flushedCount} پینڈنگ انٹریز کلاؤڈ اور تمام صارفین کے پاس اپڈیٹ ہو گئیں!${typeof consumedBypassRemaining === 'number' ? ` (باقی بائی پاس: ${consumedBypassRemaining})` : ''}`
            : `✓ تمام ریکارڈز کلاؤڈ سے اپڈیٹ ہو گئے!${typeof consumedBypassRemaining === 'number' ? ` (باقی بائی پاس: ${consumedBypassRemaining})` : ''}`
      };
    } catch (err: any) {
      console.error('syncNow error:', err);
      setFirebaseSyncStatus('offline');
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        scheduleShortRetrySync(30000);
      } else {
        waitingForOnlineSyncRef.current = true;
        setIsWaitingForOnlineSync(true);
        try {
          localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
        } catch {}
        syncStateToBgIdb(undefined, true);
      }
      void registerBackgroundSync({
        registerOneShot: true,
        registerPeriodic: true,
        intervalMinutes: autoSyncIntervalMinutes
      });
      return { success: false, error: err?.message || 'Sync failed' };
    } finally {
      // Guaranteed release so the Sync Now button can NEVER remain stuck on "Syncing..."
      isSyncingRef.current = false;
      syncStartedAtRef.current = 0;
      setIsSyncing(false);
    }
  };

  // Always-fresh ref to syncNow so timers & event listeners NEVER invoke a stale closure!
  const syncNowRef = useRef(syncNow);
  syncNowRef.current = syncNow;

  // Smart Package-Timer Online Auto-Sync, Offline-Wait-for-Online Instant Sync & True SW Background Sync Watcher
  useEffect(() => {
    if (!currentShopId || isDemoMode) return;

    // 0. Restore persistent timer target for this shop without resetting an active countdown
    try {
      const currentPolicy = superAdminService.getShopEffectiveSyncPolicy(currentShopId);
      const currentDurationMs = Math.max(1, currentPolicy.autoSyncIntervalMinutes || 30) * 60 * 1000;
      const savedNext =
        localStorage.getItem(`taj_pos_next_sync_${currentShopId}`) ||
        localStorage.getItem('taj_pos_next_sync_global');
      const parsed = savedNext ? Number(savedNext) : 0;
      const nowMs = Date.now();
      if (parsed > 0 && parsed <= nowMs + currentDurationMs) {
        nextSyncAtRef.current = parsed;
        try {
          localStorage.setItem(`taj_pos_next_sync_${currentShopId}`, String(parsed));
          localStorage.setItem('taj_pos_next_sync_global', String(parsed));
        } catch {}
        setNextSyncRemainingSec(Math.max(0, Math.ceil((parsed - nowMs) / 1000)));
      } else {
        resetSyncTimer30m();
      }
    } catch {}

    // Mirror current queue & timer to IndexedDB and register Periodic Background Sync for closed-app sync
    syncStateToBgIdb();
    void registerBackgroundSync({
      registerPeriodic: true,
      registerOneShot: pendingSyncQueueRef.current.length > 0 && (!navigator.onLine || Date.now() >= nextSyncAtRef.current),
      intervalMinutes: superAdminService.getShopEffectiveSyncPolicy(currentShopId).autoSyncIntervalMinutes
    });

    // 1. On initial app open / mount:
    //    First reconcile any entries already uploaded by Service Worker in the background while app was closed.
    //    Then trigger sync if timer expired or recovering from offline with pending work.
    void (async () => {
      try {
        await withTimeout(reconcileSwBackgroundSync(), 3500, 'initReconcileSw');
      } catch {}
      if (navigator.onLine) {
        setIsFirebaseConnected(true);
        setFirebaseSyncStatus('connected');
        const initialWork = getPendingWorkForShop(currentShopId);
        const timerExpiredOnOpen = Date.now() >= nextSyncAtRef.current;
        const needsReconcileOnOpen = needsCloudReconciliation(currentShopId);
        let hasPendingPulseOnOpen = false;
        try {
          hasPendingPulseOnOpen = localStorage.getItem(`taj_pos_pending_pulse_${currentShopId}`) === 'true';
        } catch {}

        if (timerExpiredOnOpen) {
          if (initialWork.hasAnyWork || needsReconcileOnOpen || hasPendingPulseOnOpen) {
            void syncNowRef.current(false);
          } else {
            waitingForOnlineSyncRef.current = false;
            setIsWaitingForOnlineSync(false);
            resetSyncTimer30m();
          }
        } else if (initialWork.needsInitialHydration) {
          void syncNowRef.current(false);
        } else {
          waitingForOnlineSyncRef.current = false;
          setIsWaitingForOnlineSync(false);
          try {
            localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
          } catch {}
        }
      } else {
        waitingForOnlineSyncRef.current = true;
        setIsWaitingForOnlineSync(true);
        setFirebaseSyncStatus('offline');
        try {
          localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
        } catch {}
        syncStateToBgIdb(undefined, true);
        if (pendingSyncQueueRef.current.length > 0 && Date.now() >= nextSyncAtRef.current) {
          void registerBackgroundSync({ registerOneShot: true, registerPeriodic: true });
        }
      }
    })();

    // 2. When device goes offline: mark offline status WITHOUT altering or resetting the countdown timer!
    const handleOfflineEvent = () => {
      waitingForOnlineSyncRef.current = true;
      setIsWaitingForOnlineSync(true);
      setFirebaseSyncStatus('offline');
      try {
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
      } catch {}
      syncStateToBgIdb(undefined, true, nextSyncAtRef.current);
      if (pendingSyncQueueRef.current.length > 0 && Date.now() >= nextSyncAtRef.current) {
        void registerBackgroundSync({ registerOneShot: true, registerPeriodic: true });
      }
    };

    // 3. When device comes back online (WiFi or SIM mobile data):
    //    NEVER reset the countdown timer or fire early Firebase requests if the timer is still counting down!
    //    Only trigger auto-sync if the countdown timer has actually reached 00:00 (Date.now() >= nextSyncAtRef.current).
    const handleOnlineEvent = () => {
      waitingForOnlineSyncRef.current = false;
      setIsWaitingForOnlineSync(false);
      setIsFirebaseConnected(true);
      setFirebaseSyncStatus('connected');
      try {
        localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
      } catch {}
      syncStateToBgIdb(undefined, false, nextSyncAtRef.current);
      if (Date.now() >= nextSyncAtRef.current && !isSyncingRef.current) {
        void syncNowRef.current(false);
      }
    };

    // 3b. Detect WiFi <-> SIM mobile data switches (navigator.connection change)
    const handleConnectionChange = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        waitingForOnlineSyncRef.current = false;
        setIsWaitingForOnlineSync(false);
        setIsFirebaseConnected(true);
        setFirebaseSyncStatus('connected');
        if (Date.now() >= nextSyncAtRef.current && !isSyncingRef.current) {
          void syncNowRef.current(false);
        }
      }
    };

    // 3c. When user leaves/minimizes/locks phone: persist latest queue to IDB, arm OS Background Sync
    //     ONLY if the countdown timer has expired.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const hasPending = pendingSyncQueueRef.current.length > 0;
        const timerExpired = Date.now() >= nextSyncAtRef.current;
        const shouldWaitFlag = hasPending && timerExpired;
        syncStateToBgIdb(undefined, shouldWaitFlag, nextSyncAtRef.current);
        if (hasPending) {
          void registerBackgroundSync({
            registerOneShot: timerExpired,
            registerPeriodic: true,
            intervalMinutes: superAdminService.getShopEffectiveSyncPolicy(currentShopId).autoSyncIntervalMinutes
          });
          if (navigator.onLine && shouldWaitFlag) {
            triggerSwBackgroundSyncCheck(currentShopId);
          }
        }
      } else if (document.visibilityState === 'visible') {
        void (async () => {
          try {
            await withTimeout(reconcileSwBackgroundSync(), 3500, 'visReconcileSw');
          } catch {}
          if (
            navigator.onLine &&
            !isSyncingRef.current &&
            Date.now() >= nextSyncAtRef.current
          ) {
            waitingForOnlineSyncRef.current = false;
            setIsWaitingForOnlineSync(false);
            void syncNowRef.current(false);
          }
        })();
      }
    };

    const handlePageHide = () => {
      const hasPending = pendingSyncQueueRef.current.length > 0;
      const timerExpired = Date.now() >= nextSyncAtRef.current;
      const shouldWaitFlag = hasPending && timerExpired;
      syncStateToBgIdb(undefined, shouldWaitFlag, nextSyncAtRef.current);
      if (hasPending) {
        void registerBackgroundSync({
          registerOneShot: timerExpired,
          registerPeriodic: true,
          intervalMinutes: superAdminService.getShopEffectiveSyncPolicy(currentShopId).autoSyncIntervalMinutes
        });
        if (navigator.onLine && shouldWaitFlag) {
          triggerSwBackgroundSyncCheck(currentShopId);
        }
      }
    };

    const handleWakeCheck = () => {
      void (async () => {
        try {
          await withTimeout(reconcileSwBackgroundSync(), 3500, 'wakeReconcileSw');
        } catch {}
        if (
          navigator.onLine &&
          !isSyncingRef.current &&
          Date.now() >= nextSyncAtRef.current
        ) {
          waitingForOnlineSyncRef.current = false;
          setIsWaitingForOnlineSync(false);
          void syncNowRef.current(false);
        }
      })();
    };

    // 3d. Listen to Service Worker background sync completion & foreground delegation messages
    const handleSwMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.shopId && msg.shopId !== currentShopId) return;

      if (msg.type === 'BG_SYNC_COMPLETED') {
        void reconcileSwBackgroundSync();
      } else if (msg.type === 'SW_TRIGGER_FOREGROUND_SYNC') {
        if (navigator.onLine && !isSyncingRef.current && Date.now() >= nextSyncAtRef.current) {
          void syncNowRef.current(false);
        }
      }
    };

    window.addEventListener('offline', handleOfflineEvent);
    window.addEventListener('online', handleOnlineEvent);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handleWakeCheck);
    window.addEventListener('focus', handleWakeCheck);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const netConnection: any =
      typeof navigator !== 'undefined'
        ? (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection
        : null;
    if (netConnection && typeof netConnection.addEventListener === 'function') {
      netConnection.addEventListener('change', handleConnectionChange);
    }

    const hasSwMessaging = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    if (hasSwMessaging) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    // 4. 1-Second Heartbeat Watcher + Stuck-Sync Watchdog:
    //    - Auto-recovers if any sync lock exceeds 45s without progress
    //    - Always ticks the countdown timer whether online or offline
    //    - Only triggers auto-sync when online AND the countdown timer has actually reached 00:00 (nowMs >= nextSyncAtRef.current)
    const watcherInterval = setInterval(() => {
      const nowMs = Date.now();

      // Stuck-Sync Watchdog: guarantee button never stays frozen on "Syncing..."
      if (isSyncingRef.current && syncStartedAtRef.current > 0 && nowMs - syncStartedAtRef.current > 45000) {
        isSyncingRef.current = false;
        syncStartedAtRef.current = 0;
        setIsSyncing(false);
      }

      const online = typeof navigator !== 'undefined' ? navigator.onLine : true;

      if (!online) {
        if (!waitingForOnlineSyncRef.current) {
          waitingForOnlineSyncRef.current = true;
          setIsWaitingForOnlineSync(true);
          setFirebaseSyncStatus('offline');
          try {
            localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'true');
          } catch {}
          syncStateToBgIdb(undefined, true, nextSyncAtRef.current);
        }
        const rem = Math.max(0, Math.ceil((nextSyncAtRef.current - nowMs) / 1000));
        setNextSyncRemainingSec(rem);
        return;
      }

      // Device is online! Clear offline waiting flag without resetting the running timer
      if (waitingForOnlineSyncRef.current) {
        waitingForOnlineSyncRef.current = false;
        setIsWaitingForOnlineSync(false);
        setIsFirebaseConnected(true);
        setFirebaseSyncStatus('connected');
        try {
          localStorage.setItem(`taj_pos_waiting_online_${currentShopId}`, 'false');
        } catch {}
        syncStateToBgIdb(undefined, false, nextSyncAtRef.current);
      }

      // Online and timer duration has completed -> run auto-sync via fresh syncNowRef!
      if (nowMs >= nextSyncAtRef.current) {
        setNextSyncRemainingSec(0);
        if (!isSyncingRef.current) {
          void syncNowRef.current(false);
        }
        return;
      }

      // Update live countdown seconds
      const remSec = Math.max(0, Math.ceil((nextSyncAtRef.current - nowMs) / 1000));
      setNextSyncRemainingSec(remSec);
    }, 1000);

    return () => {
      clearInterval(watcherInterval);
      if (shortRetryTimerRef.current) {
        clearTimeout(shortRetryTimerRef.current);
        shortRetryTimerRef.current = null;
      }
      window.removeEventListener('offline', handleOfflineEvent);
      window.removeEventListener('online', handleOnlineEvent);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handleWakeCheck);
      window.removeEventListener('focus', handleWakeCheck);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (netConnection && typeof netConnection.removeEventListener === 'function') {
        netConnection.removeEventListener('change', handleConnectionChange);
      }
      if (hasSwMessaging) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [currentShopId, currentUser?.username, isDemoMode]);

  // Core Data Stores - Multi-tenant isolated per shop
  const [dailyTransactions, setDailyTransactions] = useState<DailyTransaction[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_daily_tx`);
    return saved ? JSON.parse(saved) : [];
  });

  const [backCashTransactions, setBackCashTransactions] = useState<BackCashTransaction[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_back_tx`);
    return saved ? JSON.parse(saved) : [];
  });

  const [wholesalers, setWholesalers] = useState<WholesalerBill[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_wholesalers`);
    return saved ? JSON.parse(saved) : [];
  });

  const [customers, setCustomers] = useState<CustomerBill[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_customers`);
    return saved ? JSON.parse(saved) : [];
  });

  const [easyloadRecords, setEasyloadRecords] = useState<Record<string, EasyloadRecord>>(() => {
    if (!currentShopId) return {};
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_easyload`);
    return saved ? JSON.parse(saved) : {};
  });

  const [easyloadCommissionConfig, setEasyloadCommissionConfig] = useState<EasyloadCommissionConfig>(() => {
    if (!currentShopId) return createDefaultEasyloadCommissionConfig();
    try {
      const saved = localStorage.getItem(`taj_pos_${currentShopId}_easyload_commissions`);
      if (saved) return normalizeEasyloadCommissionConfig(JSON.parse(saved));
      if ((currentShop as any)?.easyload_commission_config) {
        return normalizeEasyloadCommissionConfig((currentShop as any).easyload_commission_config);
      }
    } catch {}
    return createDefaultEasyloadCommissionConfig();
  });

  const [bottleItems, setBottleItems] = useState<BottleItem[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_bottles`);
    return saved ? JSON.parse(saved) : [];
  });

  const [stockTransactions, setStockTransactions] = useState<StockTransaction[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_stock_tx`);
    return saved ? JSON.parse(saved) : [];
  });

  const [editHistory, setEditHistory] = useState<EditHistoryRecord[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_edit_history`);
    return saved ? JSON.parse(saved) : [];
  });

  const [deletedHistory, setDeletedHistory] = useState<DeletedHistoryRecord[]>(() => {
    if (!currentShopId) return [];
    const saved = localStorage.getItem(`taj_pos_${currentShopId}_deleted_history`);
    return saved ? JSON.parse(saved) : [];
  });

  const [systemSettings, setSystemSettings] = useState<SystemSettings>(() => {
    const saved = localStorage.getItem('taj_pos_settings');
    return saved ? JSON.parse(saved) : initialSystemSettings;
  });

  const [cart, setCart] = useState<CartItem[]>([]);
  const hydratedShopIdRef = useRef<string | undefined>(currentShopId);

  const hydrateShopDataFromLocal = useCallback((shopId: string) => {
    if (!shopId) return;
    try {
      const readList = <T,>(suffix: string, fallback: T): T => {
        const raw = localStorage.getItem(`taj_pos_${shopId}_${suffix}`);
        return raw ? JSON.parse(raw) : fallback;
      };
      setDailyTransactions(readList('daily_tx', []));
      setBackCashTransactions(readList('back_tx', []));
      setWholesalers(readList('wholesalers', []));
      setCustomers(readList('customers', []));
      setEasyloadRecords(readList('easyload', {}));
      const savedComm = localStorage.getItem(`taj_pos_${shopId}_easyload_commissions`);
      setEasyloadCommissionConfig(
        savedComm ? normalizeEasyloadCommissionConfig(JSON.parse(savedComm)) : createDefaultEasyloadCommissionConfig()
      );
      setBottleItems(readList('bottles', []));
      setStockTransactions(readList('stock_tx', []));
      setEditHistory(readList('edit_history', []));
      setDeletedHistory(readList('deleted_history', []));
      const rawStaffList = readList<StaffAccount[]>('staff_accounts', []);
      const isolatedStaffList = Array.isArray(rawStaffList)
        ? rawStaffList.filter(acc => acc && (!acc.shop_id || acc.shop_id === shopId))
        : [];
      setStaffAccounts(isolatedStaffList);

      const savedQueue = localStorage.getItem(`taj_pos_pending_queue_${shopId}`);
      const parsedQueue: PendingSyncItem[] = savedQueue ? JSON.parse(savedQueue) : [];
      pendingSyncQueueRef.current = Array.isArray(parsedQueue) ? parsedQueue : [];
      setPendingSyncQueue(pendingSyncQueueRef.current);

      const savedWaiting = localStorage.getItem(`taj_pos_waiting_online_${shopId}`) === 'true';
      const effectiveWaiting =
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        (savedWaiting && pendingSyncQueueRef.current.length > 0);
      waitingForOnlineSyncRef.current = effectiveWaiting;
      setIsWaitingForOnlineSync(effectiveWaiting);

      const savedSyncTime = localStorage.getItem(`taj_pos_last_sync_${shopId}`);
      if (savedSyncTime) {
        setLastSyncTime(new Date(savedSyncTime));
      }
      hydratedShopIdRef.current = shopId;
    } catch (e) {
      console.warn('Error hydrating shop data from localStorage:', e);
      hydratedShopIdRef.current = shopId;
    }
  }, []);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current !== currentShopId) {
      hydrateShopDataFromLocal(currentShopId);
    } else if (!currentShopId) {
      hydratedShopIdRef.current = undefined;
    }
  }, [currentShopId, hydrateShopDataFromLocal]);

  // Sync to localStorage with per-device cryptographic integrity seal
  useEffect(() => {
    persistSealedUserSession(currentUser);
  }, [currentUser]);

  // Real-time anti-tamper guard: if any external script or DevTools modifies taj_pos_user directly without a valid seal, immediately reject the tampered role/session
  useEffect(() => {
    const handleStorageTamperCheck = (e: StorageEvent) => {
      if (e.key === 'taj_pos_user' && e.newValue && e.newValue !== 'null') {
        try {
          const candidate = verifyStoredUserRoleIntegrity(JSON.parse(e.newValue) as User);
          const verified = verifySealedUserSession(candidate);
          if (!verified) {
            setCurrentUser(null);
          }
        } catch {
          setCurrentUser(null);
        }
      }
    };
    window.addEventListener('storage', handleStorageTamperCheck);
    return () => window.removeEventListener('storage', handleStorageTamperCheck);
  }, []);

  useEffect(() => {
    if (currentShop) {
      localStorage.setItem('taj_pos_shop', JSON.stringify(currentShop));
      if (currentShopId) {
        localStorage.setItem(`taj_pos_shop_${currentShopId}`, JSON.stringify(currentShop));
      }
    } else {
      localStorage.removeItem('taj_pos_shop');
    }
  }, [currentShop, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_daily_tx`, JSON.stringify(dailyTransactions));
    }
  }, [dailyTransactions, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_back_tx`, JSON.stringify(backCashTransactions));
    }
  }, [backCashTransactions, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_wholesalers`, JSON.stringify(wholesalers));
    }
  }, [wholesalers, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_customers`, JSON.stringify(customers));
    }
  }, [customers, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_easyload`, JSON.stringify(easyloadRecords));
    }
  }, [easyloadRecords, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      try {
        localStorage.setItem(
          `taj_pos_${currentShopId}_easyload_commissions`,
          JSON.stringify(easyloadCommissionConfig)
        );
      } catch {}
    }
  }, [easyloadCommissionConfig, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_bottles`, JSON.stringify(bottleItems));
    }
  }, [bottleItems, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_stock_tx`, JSON.stringify(stockTransactions));
    }
  }, [stockTransactions, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_edit_history`, JSON.stringify(editHistory));
    }
  }, [editHistory, currentShopId]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_deleted_history`, JSON.stringify(deletedHistory));
    }
  }, [deletedHistory, currentShopId]);

  useEffect(() => {
    localStorage.setItem('taj_pos_settings', JSON.stringify(systemSettings));
  }, [systemSettings]);

  useEffect(() => {
    if (currentShopId && hydratedShopIdRef.current === currentShopId) {
      const isolated = staffAccounts.filter(
        acc => acc && (!acc.shop_id || acc.shop_id === currentShopId)
      );
      localStorage.setItem(`taj_pos_${currentShopId}_staff_accounts`, JSON.stringify(isolated));
    }
  }, [staffAccounts, currentShopId]);

  // Note: Continuous collection onSnapshot streams removed to minimize network requests;
  // all data syncs on 30-minute online cycle, manual Sync Now click, or instant reconnect from offline.

  // Auth Functions (Multi-Tenant SaaS with Real Google Accounts)
  const login = (username: string, role: UserRole = 'user') => {
    const userRole = username.toLowerCase() === 'admin' ? 'admin' : role;
    const userObj: User = {
      username,
      role: userRole,
      shopId: currentShopId || 'default',
      shopName: currentShop?.shop_name || 'My Shop'
    };
    setCurrentUser(userObj);
    return true;
  };

  const loginWithGmail = async (
    email: string,
    displayName?: string,
    _skipOtp: boolean = true,
    isGoogleVerified: boolean = false,
    enteredPassword?: string,
    googleUid?: string
  ): Promise<{ success: boolean; requiresOtp?: boolean; otpCode?: string; error?: string }> => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return { success: false, error: 'براہِ کرم درست Gmail ایڈریس درج کریں۔' };
      }

      // If verified via Google OAuth, establish device trust immediately
      if (isGoogleVerified) {
        await authorizeDeviceForEmail(cleanEmail, 'google_oauth');
      }

      const cleanEmailKey = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
      const shopId = 'shop_' + cleanEmailKey;
      const legacyShopId = 'owner_' + cleanEmailKey;
      const isSuperAdminUser = MASTER_SUPER_ADMIN_EMAILS.includes(cleanEmail);

      let existingShop: ShopProfile | null = null;
      let matchedShopId: string = shopId;
      let serverRegistryData: any = null;

      // 1. FAST LOCAL STORAGE LOOKUP (Instant 5ms execution!)
      // Check localStorage first so the user is never blocked by network latency
      try {
        const regLocal = localStorage.getItem('taj_pos_registry');
        if (regLocal) {
          const regMap = JSON.parse(regLocal);
          const mappedId = regMap[cleanEmail];
          if (mappedId && mappedId !== 'demo_shop_shared') {
            const localShop = localStorage.getItem(`taj_pos_shop_${mappedId}`);
            if (localShop) {
              const parsed = JSON.parse(localShop);
              if (
                parsed &&
                parsed.id !== 'demo_shop_shared' &&
                (!parsed.owner_email || parsed.owner_email.toLowerCase() === cleanEmail)
              ) {
                existingShop = parsed;
                matchedShopId = mappedId;
              }
            }
          }
        }
      } catch {}

      if (!existingShop) {
        const local =
          localStorage.getItem(`taj_pos_shop_${shopId}`) ||
          localStorage.getItem(`taj_pos_shop_${legacyShopId}`) ||
          localStorage.getItem('taj_pos_shop');
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (
              parsed &&
              parsed.id !== 'demo_shop_shared' &&
              parsed.owner_email &&
              parsed.owner_email.toLowerCase() === cleanEmail
            ) {
              existingShop = parsed;
              matchedShopId = parsed.id || shopId;
            }
          } catch {}
        }
      }

      const authRestTarget = {
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        apiKey: firebaseConfig.apiKey,
        authToken: null as string | null
      };

      // Resilient single-doc reader: tries Firestore SDK (2.2s timeout), then falls back to Direct REST GET (4.5s timeout)
      const fetchDocResilient = async (colName: string, docKey: string): Promise<Record<string, any> | null> => {
        if (!docKey) return null;
        try {
          const snap = await withTimeout(
            getDoc(doc(db, colName, docKey)),
            2200,
            `getDoc:${colName}/${docKey}`
          );
          if (snap && snap.exists()) {
            return snap.data() as Record<string, any>;
          }
          if (snap && !snap.exists()) {
            return null;
          }
        } catch {
          // SDK WebChannel stalled or errored — fall back to Direct REST GET immediately
        }
        try {
          const restRes = await getFirestoreDocDirect(
            authRestTarget,
            `${encodeURIComponent(colName)}/${encodeURIComponent(docKey)}`,
            4500
          );
          if (restRes.ok && restRes.exists && restRes.data) {
            return restRes.data;
          }
        } catch {}
        return null;
      };

      const mergeShopWithRegistry = (
        shopData: Partial<ShopProfile> | null | undefined,
        regData: Record<string, any> | null | undefined,
        fallbackId: string
      ): ShopProfile => {
        const finalId = shopData?.id || regData?.shop_id || fallbackId;
        const mergedHash =
          shopData?.passwordHash ||
          (shopData as any)?.password_hash ||
          regData?.password_hash ||
          regData?.passwordHash;
        const mergedSalt =
          shopData?.passwordSalt ||
          (shopData as any)?.password_salt ||
          regData?.password_salt ||
          regData?.passwordSalt;
        const mergedPlain = shopData?.password || regData?.password;
        return {
          ...(shopData as ShopProfile),
          id: finalId,
          shop_name: shopData?.shop_name || regData?.shop_name || '',
          owner_name:
            shopData?.owner_name ||
            regData?.owner_name ||
            displayName ||
            cleanEmail.split('@')[0],
          owner_email: shopData?.owner_email || regData?.email || cleanEmail,
          owner_uid: shopData?.owner_uid || finalId,
          google_uid: shopData?.google_uid || regData?.google_uid || googleUid,
          google_verified: shopData?.google_verified ?? regData?.google_verified ?? false,
          google_verified_at: shopData?.google_verified_at || regData?.google_verified_at,
          passwordHash: mergedHash,
          passwordSalt: mergedSalt,
          password: mergedPlain,
          password_configured: Boolean(
            mergedHash ||
              shopData?.password_configured ||
              regData?.password_configured ||
              (mergedPlain && mergedPlain !== '123456')
          ),
          phone: shopData?.phone || regData?.phone || '',
          province: shopData?.province || regData?.province || '',
          district: shopData?.district || regData?.district || '',
          city: shopData?.city || regData?.city || '',
          address: shopData?.address || regData?.address || '',
          package_type: shopData?.package_type || regData?.package_type,
          auto_sync_interval_minutes:
            shopData?.auto_sync_interval_minutes ?? regData?.auto_sync_interval_minutes,
          daily_manual_bypass_limit:
            shopData?.daily_manual_bypass_limit ?? regData?.daily_manual_bypass_limit,
          created_at:
            shopData?.created_at ||
            regData?.account_created_at ||
            regData?.created_at ||
            new Date().toISOString()
        };
      };

      // 2. FIRESTORE PERSISTENT SERVER DATABASE LOOKUP (SDK + Direct REST Fallback!)
      const firestoreLookup = async (): Promise<ShopProfile | null> => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

        // A. Fetch account_registry/{cleanEmailKey} and shops/{shopId} in parallel for instant lookup
        const [regDataDirect, shopDataDirect] = await Promise.all([
          fetchDocResilient('account_registry', cleanEmailKey),
          fetchDocResilient('shops', shopId)
        ]);

        if (regDataDirect) {
          serverRegistryData = regDataDirect;
          const targetId = regDataDirect.shop_id || shopId;
          let targetShopData = targetId === shopId ? shopDataDirect : null;
          if (!targetShopData && targetId) {
            targetShopData = await fetchDocResilient('shops', targetId);
          }
          if (targetShopData || regDataDirect.shop_name) {
            matchedShopId = targetId;
            return mergeShopWithRegistry(targetShopData as ShopProfile, regDataDirect, targetId);
          }
        }

        if (shopDataDirect && shopDataDirect.shop_name) {
          matchedShopId = shopId;
          return mergeShopWithRegistry(shopDataDirect as ShopProfile, serverRegistryData, shopId);
        }

        // B. Check legacy shop ID (owner_<emailKey>)
        const legacyShopData = await fetchDocResilient('shops', legacyShopId);
        if (legacyShopData && legacyShopData.shop_name) {
          matchedShopId = legacyShopId;
          return mergeShopWithRegistry(legacyShopData as ShopProfile, serverRegistryData, legacyShopId);
        }

        // C. Also check account_registry by google_uid if available
        if (googleUid) {
          try {
            const uidQuery = query(collection(db, 'account_registry'), where('google_uid', '==', googleUid));
            const uidSnap = await withTimeout(getDocs(uidQuery), 2500, 'uidQuery');
            if (uidSnap && !uidSnap.empty) {
              const regData = uidSnap.docs[0].data();
              serverRegistryData = regData;
              if (regData?.shop_id) {
                const sData = await fetchDocResilient('shops', regData.shop_id);
                matchedShopId = regData.shop_id;
                return mergeShopWithRegistry(sData as ShopProfile, regData, regData.shop_id);
              }
            }
          } catch {}
        }

        // D. Query shops collection by owner_email in case shopId was saved under another key
        try {
          const emailShopQuery = query(collection(db, 'shops'), where('owner_email', '==', cleanEmail));
          const emailShopSnap = await withTimeout(getDocs(emailShopQuery), 2500, 'emailShopQuery');
          if (emailShopSnap && !emailShopSnap.empty) {
            const foundDoc = emailShopSnap.docs[0];
            matchedShopId = foundDoc.id;
            return mergeShopWithRegistry(foundDoc.data() as ShopProfile, serverRegistryData, foundDoc.id);
          }
        } catch {}

        // E. Query account_registry by email in case cleanEmailKey differed
        try {
          const emailRegQuery = query(collection(db, 'account_registry'), where('email', '==', cleanEmail));
          const emailRegSnap = await withTimeout(getDocs(emailRegQuery), 2500, 'emailRegQuery');
          if (emailRegSnap && !emailRegSnap.empty) {
            const regData = emailRegSnap.docs[0].data();
            serverRegistryData = regData;
            const targetId = regData?.shop_id || shopId;
            const sData = await fetchDocResilient('shops', targetId);
            matchedShopId = targetId;
            return mergeShopWithRegistry(sData as ShopProfile, regData, targetId);
          }
        } catch {}

        return null;
      };

      if (
        (!existingShop ||
          !existingShop.shop_name ||
          existingShop.shop_name.trim() === '' ||
          (!existingShop.passwordHash && (!existingShop.password || existingShop.password === '123456'))) &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        try {
          const cloudShop = await withTimeout(firestoreLookup(), 7500, 'loginFirestoreLookup');
          if (cloudShop && cloudShop.shop_name) {
            existingShop = existingShop ? mergeShopWithRegistry(existingShop, cloudShop as any, cloudShop.id || matchedShopId) : cloudShop;
          }
        } catch (e) {
          console.warn('Firestore lookup note:', e);
        }
      }

      // 3. SPECIAL PROVISION FOR SUPER ADMIN (helpgoodforyouofficial@gmail.com, aliimtiaz1126@gmail.com)
      if (isSuperAdminUser) {
        if (!existingShop || !existingShop.shop_name || existingShop.shop_name.trim() === '' || existingShop.shop_name === 'My Shop' || existingShop.shop_name === 'New Shop') {
          existingShop = {
            id: matchedShopId || shopId,
            shop_name: 'Taj Karyana and Mobile Shop',
            owner_name: displayName || existingShop?.owner_name || 'Ali Imtiaz',
            owner_email: cleanEmail,
            owner_uid: matchedShopId || shopId,
            google_uid: googleUid || existingShop?.google_uid,
            google_verified: true,
            passwordHash: existingShop?.passwordHash || serverRegistryData?.password_hash,
            passwordSalt: existingShop?.passwordSalt || serverRegistryData?.password_salt,
            password_configured: Boolean(existingShop?.passwordHash || serverRegistryData?.password_hash),
            phone: existingShop?.phone || '03001234567',
            address: existingShop?.address || 'Main Bazar, Sadiqabad',
            created_at: existingShop?.created_at || '2024-01-01T00:00:00.000Z'
          };
        } else {
          existingShop = {
            ...existingShop,
            shop_name: existingShop.shop_name || 'Taj Karyana and Mobile Shop',
            owner_name: existingShop.owner_name || displayName || 'Ali Imtiaz',
            owner_email: existingShop.owner_email || cleanEmail,
            google_uid: googleUid || existingShop.google_uid,
            google_verified: true,
            passwordHash: existingShop.passwordHash || serverRegistryData?.password_hash,
            passwordSalt: existingShop.passwordSalt || serverRegistryData?.password_salt
          };
          if (existingShop.passwordHash && existingShop.passwordSalt) {
            delete existingShop.password;
          }
        }
      }

      // 4. GOOGLE PASSWORD RESET VERIFICATION:
      // If user clicked "Continue with Google" inside Forgot Password / Reset Page:
      let isGooglePasswordResetFlow = false;
      try {
        isGooglePasswordResetFlow =
          Boolean(isGoogleVerified) &&
          (sessionStorage.getItem('taj_pos_google_password_reset') === 'true' ||
            localStorage.getItem('taj_pos_password_reset_mode') === 'google_verified' ||
            localStorage.getItem('taj_pos_must_change_password') === 'true');
      } catch {}

      if (isGooglePasswordResetFlow) {
        let expectedResetEmail = '';
        try {
          expectedResetEmail = (
            sessionStorage.getItem('taj_pos_google_reset_email') ||
            localStorage.getItem('taj_pos_google_reset_email') ||
            ''
          ).trim().toLowerCase();
          sessionStorage.removeItem('taj_pos_google_password_reset');
          sessionStorage.removeItem('taj_pos_google_reset_email');
          localStorage.removeItem('taj_pos_google_reset_email');
        } catch {}

        // If no shop exists for the selected Google email, inform the user clearly
        if (!existingShop || !existingShop.shop_name || existingShop.shop_name.trim() === '') {
          if (expectedResetEmail && expectedResetEmail.includes('@') && expectedResetEmail !== cleanEmail) {
            await signOut(auth).catch(() => {});
            return {
              success: false,
              error: `منتخب کردہ گوگل ای میل (${cleanEmail}) آپ کے درج کردہ ای میل (${expectedResetEmail}) سے میل نہیں کھاتا اور اس پر کوئی دکان رجسٹرڈ نہیں ہے! براہِ کرم اپنی دکان والے گوگل اکاؤنٹ سے لاگ ان کریں۔`
            };
          }
          await signOut(auth).catch(() => {});
          return {
            success: false,
            error: `اس گوگل ای میل (${cleanEmail}) پر کوئی دکان رجسٹرڈ نہیں ہے! براہِ کرم اپنی دکان والے درست گوگل ای میل سے کوشش کریں۔ (No registered shop found for this Google email)`
          };
        }
      }

      // 4B. DUPLICATE & UNREGISTERED PROTECTION (Email & Password Login):
      // If user is logging in with Email + Password, but the account does not exist in local cache or server database
      if (!isGoogleVerified && (!existingShop || !existingShop.shop_name || existingShop.shop_name.trim() === '')) {
        return {
          success: false,
          error: 'یہ اکاؤنٹ یا ای میل سسٹم میں نہیں ملا۔ اگر آپ پہلی بار آئے ہیں تو برائے مہربانی "نیا اکاؤنٹ (Sign Up)" پر کلک کر کے اپنی دکان رجسٹر کریں۔ (Account not found. Please click Sign Up to register your shop)'
        };
      }

      // 5. PASSWORD & AUTHENTICATION ENFORCEMENT (Option B: Email & Password):
      let needsPasswordChange = false;
      if (!isGoogleVerified) {
        if (enteredPassword !== undefined && enteredPassword !== '') {
          const cleanEnteredPass = enteredPassword.trim();
          if (cleanEnteredPass === '123456') {
            recordOfflineAuthAttempt(cleanEmail, false);
            return {
              success: false,
              error: 'عارضی پاس ورڈ (123456) اب سیکیورٹی کی وجہ سے بند کر دیا گیا ہے۔ برائے مہربانی اوپر "Continue with Google" یا "پاس ورڈ بھول گئے" پر کلک کر کے نیا مضبوط پاس ورڈ سیٹ کریں۔ (Default password 123456 is disabled for security. Sign in with Google to set a new strong password.)'
            };
          }

          const checkShopPassword = async (shopTarget: ShopProfile | null) => {
            const storedHash =
              shopTarget?.passwordHash ||
              (shopTarget as any)?.password_hash ||
              serverRegistryData?.password_hash ||
              serverRegistryData?.passwordHash;
            const salt =
              shopTarget?.passwordSalt ||
              (shopTarget as any)?.password_salt ||
              serverRegistryData?.password_salt ||
              serverRegistryData?.passwordSalt;

            if (storedHash && salt) {
              return await authApi.verifyOwnerPassword(cleanEmail, cleanEnteredPass, storedHash, salt);
            }

            // Backward compatibility ONLY for older shops with a non-'123456' custom plaintext password
            // (immediately auto-upgraded to 120k PBKDF2-SHA256 upon verification)
            const plainStored = (shopTarget?.password || serverRegistryData?.password || '').trim();
            if (plainStored && plainStored !== '123456' && plainStored.length >= 6) {
              if (plainStored.length === cleanEnteredPass.length) {
                let diff = 0;
                for (let i = 0; i < plainStored.length; i++) {
                  diff |= plainStored.charCodeAt(i) ^ cleanEnteredPass.charCodeAt(i);
                }
                if (diff === 0) {
                  // Auto-upgrade legacy owner plaintext password to 120k PBKDF2-SHA256
                  try {
                    const upgraded = await authApi.hashPassword(cleanEnteredPass, { minLength: 4 });
                    if (upgraded.success && upgraded.hash && upgraded.salt && shopTarget) {
                      shopTarget.passwordHash = upgraded.hash;
                      shopTarget.passwordSalt = upgraded.salt;
                      delete shopTarget.password;
                    }
                  } catch {}
                  return {
                    success: true,
                    mustChangePassword: isBannedDefaultPassword(cleanEnteredPass),
                    isLegacy: true
                  };
                }
              }
            }

            return {
              success: false,
              error:
                !storedHash && !plainStored
                  ? 'اس اکاؤنٹ کا محفوظ پاس ورڈ سیٹ نہیں ہے۔ برائے مہربانی اوپر "Continue with Google" سے لاگ ان کر کے اپنا نیا پاس ورڈ بنائیں۔ (No password configured. Please sign in with Google to set one.)'
                  : 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔ (Incorrect password)'
            };
          };

          let verifyResult = await checkShopPassword(existingShop);

          // If local cached password failed and we are online, fetch latest cloud record in case password was updated on another device
          if (!verifyResult.success && (typeof navigator === 'undefined' || navigator.onLine)) {
            try {
              const latestCloudShop = await withTimeout(firestoreLookup(), 6500, 'retryCloudPasswordLookup');
              if (latestCloudShop) {
                const cloudVerify = await checkShopPassword(latestCloudShop);
                if (cloudVerify.success) {
                  existingShop = latestCloudShop;
                  verifyResult = cloudVerify;
                }
              }
            } catch {}
          }

          if (!verifyResult.success) {
            recordOfflineAuthAttempt(cleanEmail, false);
            return {
              success: false,
              error: verifyResult.error || 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔ (Incorrect password)'
            };
          }

          recordOfflineAuthAttempt(cleanEmail, true);

          if (verifyResult.mustChangePassword || existingShop?.isLegacyPassword) {
            needsPasswordChange = true;
          }

          // Password matched! Re-authorize device for this owner email (supports cache-cleared devices)
          await authorizeDeviceForEmail(cleanEmail, 'password_auth');
        } else {
          // If no password entered, check if device was previously authorized
          const checkResult = await isDeviceAuthorizedForEmail(cleanEmail);
          if (!checkResult.isAuthorized) {
            return {
              success: false,
              error: checkResult.reason || 'براہِ کرم دکان کا پاس ورڈ درج کریں یا اوپر Google سے لاگ ان کریں۔'
            };
          }
        }
      } else {
        // Logged in with Google: ONLY open New Password modal when:
        // 1) User explicitly came through "Forgot Password -> Continue with Google", OR
        // 2) Account still has legacy/temporary password (123456) or has no shop password saved yet.
        // Normal Google Sign-In for an existing shop with a password MUST NOT trigger Forgot Password!
        let hasPendingResetFlag = false;
        try {
          hasPendingResetFlag =
            sessionStorage.getItem('taj_pos_google_password_reset') === 'true' ||
            localStorage.getItem('taj_pos_password_reset_mode') === 'google_verified';
        } catch {}

        if (
          isGooglePasswordResetFlow ||
          hasPendingResetFlag ||
          existingShop?.isLegacyPassword ||
          existingShop?.password === '123456' ||
          (!existingShop?.passwordHash && !existingShop?.password)
        ) {
          needsPasswordChange = true;
        }
      }

      if (needsPasswordChange) {
        setMustChangePassword(true);
        try {
          localStorage.setItem('taj_pos_must_change_password', 'true');
          if (isGoogleVerified || isGooglePasswordResetFlow) {
            localStorage.setItem('taj_pos_password_reset_mode', 'google_verified');
          }
        } catch {}
      } else {
        // Only clear if not already flagged for Google password reset
        let keepResetOpen = false;
        try {
          keepResetOpen = localStorage.getItem('taj_pos_password_reset_mode') === 'google_verified';
        } catch {}
        if (!keepResetOpen) {
          setMustChangePassword(false);
          try {
            localStorage.removeItem('taj_pos_must_change_password');
          } catch {}
        }
      }

      // Ensure any OTP state is completely cleared (Zero OTP required for Google/Gmail password login!)
      setIsOtpVerificationRequired(false);
      setPendingOtpEmail(null);
      setPendingOtpCode(null);

      // CASE A: EXISTING REGISTERED SHOP! (Welcome back! Direct entry, restore store, no OTP, no overwrite)
      if (existingShop && existingShop.shop_name && existingShop.shop_name.trim() !== '') {
        const activeShopId = existingShop.id || matchedShopId || shopId;
        if (typeof (existingShop as any).is_active === 'boolean') {
          try {
            localStorage.setItem(
              `taj_shop_status_${activeShopId}`,
              (existingShop as any).is_active ? 'active' : 'suspended'
            );
          } catch {}
        }
        if ((existingShop as any).staff_permissions_config && typeof (existingShop as any).staff_permissions_config === 'object') {
          try {
            localStorage.setItem(
              `taj_shop_staff_perms_${activeShopId}`,
              JSON.stringify((existingShop as any).staff_permissions_config)
            );
          } catch {}
        }
        if (!isSuperAdminUser && superAdminService.isShopSuspended(activeShopId)) {
          return {
            success: false,
            error: 'یہ دکان عارضی طور پر سپر ایڈمن کی جانب سے معطل (Suspended) ہے۔ برائے مہربانی ایڈمنسٹریٹر سے رابطہ کریں۔'
          };
        }
        const effectiveGoogleUid = googleUid || existingShop.google_uid || serverRegistryData?.google_uid || null;
        const isGoogleStatusVerified = isGoogleVerified || existingShop.google_verified || serverRegistryData?.google_verified || false;

        existingShop.id = activeShopId;
        existingShop.owner_uid = activeShopId;
        existingShop.google_uid = effectiveGoogleUid || undefined;
        existingShop.google_verified = isGoogleStatusVerified;
        if (isGoogleVerified && !existingShop.google_verified_at) {
          existingShop.google_verified_at = new Date().toISOString();
        }
        existingShop.passwordHash =
          existingShop.passwordHash ||
          (existingShop as any).password_hash ||
          serverRegistryData?.password_hash;
        existingShop.passwordSalt =
          existingShop.passwordSalt ||
          (existingShop as any).password_salt ||
          serverRegistryData?.password_salt;
        // SECURITY: Never default to '123456' and never keep plaintext password alongside PBKDF2 hash
        if (existingShop.passwordHash && existingShop.passwordSalt) {
          delete existingShop.password;
        } else if (existingShop.password === '123456') {
          delete existingShop.password;
        }
        existingShop.password_configured = Boolean(
          (existingShop.passwordHash && existingShop.passwordSalt) ||
          (serverRegistryData?.password_hash && serverRegistryData?.password_salt)
        );

        const assignedRole: UserRole = isSuperAdminUser ? 'super_admin' : 'admin';
        const assignedName = displayName || existingShop.owner_name || (isSuperAdminUser ? 'Ali Imtiaz' : cleanEmail.split('@')[0]);

        const userObj: User = {
          username: cleanEmail.split('@')[0] || (isSuperAdminUser ? 'aliimtiaz' : 'Admin'),
          name: assignedName,
          email: cleanEmail,
          role: assignedRole,
          isGoogleUser: true,
          shopId: activeShopId,
          shopName: existingShop.shop_name
        };

        hydrateShopDataFromLocal(activeShopId);
        setCurrentShop(existingShop);
        setCurrentUser(userObj);
        setIsNewShopSetupRequired(false);

        // Update localStorage
        localStorage.setItem('taj_pos_user', JSON.stringify(userObj));
        localStorage.setItem('taj_pos_shop', JSON.stringify(existingShop));
        localStorage.setItem(`taj_pos_shop_${activeShopId}`, JSON.stringify(existingShop));
        if (cleanEmail && cleanEmail !== 'demo@tajpos.com') {
          try {
            localStorage.setItem('taj_pos_saved_login_email', cleanEmail);
          } catch {}
        }

        if (isSuperAdminUser && isGoogleVerified) {
          try {
            const issuedToken = localStorage.getItem('taj_pos_session_token') || undefined;
            localStorage.setItem('taj_super_admin_session', JSON.stringify({
              isAuthenticated: true,
              masterEmail: cleanEmail,
              loginTime: new Date().toISOString(),
              ...(issuedToken ? { token: issuedToken } : {})
            }));
          } catch {}
        }

        // Update persistent local registry so future logins immediately find this shop
        try {
          const reg = JSON.parse(localStorage.getItem('taj_pos_registry') || '{}');
          reg[cleanEmail] = activeShopId;
          localStorage.setItem('taj_pos_registry', JSON.stringify(reg));
        } catch {}

        // 3. PERSISTENT SERVER DATABASE RECORD (Firestore SDK + Direct REST Backup):
        // Save permanent verification record & account link in Firestore
        const nowIso = new Date().toISOString();
        const registryRecord = {
          owner_id: activeShopId,
          shop_id: activeShopId,
          shop_name: existingShop.shop_name,
          owner_name: existingShop.owner_name,
          google_uid: effectiveGoogleUid,
          verified_gmail: cleanEmail,
          email: cleanEmail,
          google_verified: isGoogleStatusVerified,
          google_verified_at: existingShop.google_verified_at || nowIso,
          password_configured: existingShop.password_configured,
          password_hash: existingShop.passwordHash || serverRegistryData?.password_hash || null,
          password_salt: existingShop.passwordSalt || serverRegistryData?.password_salt || null,
          role: assignedRole,
          account_created_at: existingShop.created_at || nowIso,
          last_login: nowIso,
          last_login_method: isGoogleVerified ? 'google_oauth' : 'password'
        };

        const rawShopPayload: Record<string, any> = { ...sanitizeForFirestore(existingShop) };
        if (!isSuperAdminUser) {
          delete rawShopPayload.is_active;
          delete rawShopPayload.package_type;
          delete rawShopPayload.max_staff_users;
          delete rawShopPayload.auto_sync_interval_minutes;
          delete rawShopPayload.daily_manual_bypass_limit;
          delete rawShopPayload.role;
          delete rawShopPayload.isSuperAdmin;
          delete rawShopPayload.is_super_admin;
          delete rawShopPayload.daily_bypass_state;
        }
        const cleanShopPayload = rawShopPayload;
        const cleanRegPayload: Record<string, any> = { ...sanitizeForFirestore(registryRecord) };
        if (!isSuperAdminUser) {
          delete cleanRegPayload.package_type;
          delete cleanRegPayload.is_active;
          delete cleanRegPayload.max_staff_users;
          delete cleanRegPayload.auto_sync_interval_minutes;
          delete cleanRegPayload.daily_manual_bypass_limit;
        }
        const cleanUserPayload = sanitizeForFirestore({
          uid: activeShopId,
          email: cleanEmail,
          displayName: userObj.name,
          role: assignedRole,
          shopId: activeShopId,
          shopName: existingShop.shop_name,
          lastLogin: nowIso
        });

        void (async () => {
          try {
            await withTimeout(
              Promise.all([
                setDoc(doc(db, 'shops', activeShopId), cleanShopPayload, { merge: true }),
                setDoc(doc(db, 'account_registry', cleanEmailKey), cleanRegPayload, { merge: true }),
                setDoc(doc(db, 'users', activeShopId), cleanUserPayload, { merge: true })
              ]),
              3500,
              'loginPersistCloud'
            );
          } catch {
            void patchFirestoreDocDirect(authRestTarget, `shops/${encodeURIComponent(activeShopId)}`, cleanShopPayload, 6000);
            void patchFirestoreDocDirect(authRestTarget, `account_registry/${encodeURIComponent(cleanEmailKey)}`, cleanRegPayload, 6000);
            void patchFirestoreDocDirect(authRestTarget, `users/${encodeURIComponent(activeShopId)}`, cleanUserPayload, 6000);
          }
        })();

        return { success: true, requiresOtp: false };
      }

      // CASE B: GOOGLE / GMAIL SIGN-IN FOR A GENUINELY BRAND-NEW SHOP
      // NO OTP REQUIRED! Seamlessly open Shop Setup Modal once so user can name shop & set up details!
      const initialShop: ShopProfile = {
        id: shopId,
        shop_name: '',
        owner_name: displayName || cleanEmail.split('@')[0],
        owner_email: cleanEmail,
        owner_uid: shopId,
        google_uid: googleUid || undefined,
        google_verified: true,
        google_verified_at: new Date().toISOString(),
        password_configured: false,
        password: enteredPassword?.trim() || '',
        phone: '',
        address: '',
        created_at: new Date().toISOString()
      };

      const userObj: User = {
        username: cleanEmail.split('@')[0] || 'Admin',
        name: displayName || cleanEmail.split('@')[0],
        email: cleanEmail,
        password: initialShop.password,
        role: isSuperAdminUser ? 'super_admin' : 'admin',
        isGoogleUser: true,
        shopId: shopId,
        shopName: 'New Shop'
      };

      setCurrentShop(initialShop);
      setCurrentUser(userObj);
      setIsNewShopSetupRequired(true);

      // Save initial permanent Google verification record to server database
      setDoc(doc(db, 'account_registry', cleanEmailKey), {
        owner_id: shopId,
        shop_id: shopId,
        shop_name: 'New Shop',
        owner_name: initialShop.owner_name,
        google_uid: googleUid || null,
        verified_gmail: cleanEmail,
        email: cleanEmail,
        google_verified: true,
        google_verified_at: initialShop.google_verified_at,
        password_configured: false,
        role: isSuperAdminUser ? 'super_admin' : 'admin',
        account_created_at: initialShop.created_at,
        last_login: new Date().toISOString(),
        last_login_method: 'google_oauth'
      }, { merge: true }).catch(() => {});

      // Reset data arrays for completely fresh 0 store
      setDailyTransactions([]);
      setBackCashTransactions([]);
      setWholesalers([]);
      setCustomers([]);
      setEasyloadRecords({});
      setBottleItems([]);
      setStockTransactions([]);
      setStaffAccounts([]);
      setEditHistory([]);
      setDeletedHistory([]);
      setIsCleanStore(true);

      localStorage.setItem('taj_pos_user', JSON.stringify(userObj));
      localStorage.setItem('taj_pos_shop', JSON.stringify(initialShop));
      localStorage.setItem(`taj_pos_shop_${shopId}`, JSON.stringify(initialShop));

      return { success: true, requiresOtp: false };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Login failed. Please try again.' };
    }
  };

  const verifyGmailOTP = async (
    email: string,
    enteredCode: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) {
        return { success: false, error: 'Email address missing.' };
      }

      // 1. Server-backed HMAC OTP Challenge verification via Netlify Functions
      if (pendingOtpChallengeToken) {
        const serverCheck = await authApi.verifyOtpChallenge(cleanEmail, enteredCode.trim(), pendingOtpChallengeToken);
        if (!serverCheck.success) {
          return {
            success: false,
            error: serverCheck.error || 'درج کردہ OTP کوڈ غلط ہے۔ برائے مہربانی اپنا Gmail ان باکس چیک کر کے درست کوڈ لکھیں۔'
          };
        }
      } else if (!enteredCode || enteredCode.trim() !== pendingOtpCode?.trim()) {
        return { success: false, error: 'درج کردہ OTP کوڈ غلط ہے۔ برائے مہربانی اپنا Gmail ان باکس چیک کر کے درست کوڈ لکھیں۔' };
      }

      // Code is valid! Proceed to Setup Shop step
      const shopId = 'shop_' + cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');

      const initialShop: ShopProfile = {
        id: shopId,
        shop_name: '',
        owner_name: cleanEmail.split('@')[0],
        owner_email: cleanEmail,
        owner_uid: shopId,
        phone: '',
        address: '',
        created_at: new Date().toISOString()
      };

      const userObj: User = {
        username: cleanEmail.split('@')[0] || 'Admin',
        name: cleanEmail.split('@')[0],
        email: cleanEmail,
        role: MASTER_SUPER_ADMIN_EMAILS.includes(cleanEmail) ? 'super_admin' : 'admin',
        isGoogleUser: true,
        shopId: shopId,
        shopName: 'New Shop'
      };

      setCurrentShop(initialShop);
      setCurrentUser(userObj);
      setIsOtpVerificationRequired(false);
      setPendingOtpCode(null);
      setPendingOtpChallengeToken(null);
      setIsNewShopSetupRequired(true);

      // Reset data arrays for completely fresh 0 store
      setDailyTransactions([]);
      setBackCashTransactions([]);
      setWholesalers([]);
      setCustomers([]);
      setEasyloadRecords({});
      setBottleItems([]);
      setStockTransactions([]);
      setStaffAccounts([]);
      setEditHistory([]);
      setDeletedHistory([]);
      setIsCleanStore(true);

      localStorage.setItem('taj_pos_user', JSON.stringify(userObj));
      localStorage.setItem('taj_pos_shop', JSON.stringify(initialShop));
      localStorage.setItem(`taj_pos_shop_${shopId}`, JSON.stringify(initialShop));

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Verification failed.' };
    }
  };

  const resendGmailOTP = async (): Promise<{ success: boolean; otp?: string; error?: string }> => {
    if (!pendingOtpEmail) {
      return { success: false, error: 'No pending email found.' };
    }
    setPendingOtpCode(null);

    try {
      const powHeaders = await generateSecurityRequestHeaders('send-otp');
      trackNetlifyFunctionCall(850);
      const res = await fetch('/.netlify/functions/send-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...powHeaders
        },
        body: JSON.stringify({ email: pendingOtpEmail })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.challengeToken) {
        return {
          success: false,
          error: data?.error || 'Failed to dispatch verification OTP.'
        };
      }
      setPendingOtpChallengeToken(data.challengeToken);
      return { success: true };
    } catch (err: any) {
      console.warn('Resend email dispatch note:', err);
      return { success: false, error: err?.message || 'Failed to dispatch verification OTP.' };
    }
  };

  const cancelOtpVerification = () => {
    setIsOtpVerificationRequired(false);
    setPendingOtpEmail(null);
    setPendingOtpCode(null);
    setPendingOtpChallengeToken(null);
  };

  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const isGooglePopupInProgressRef = useRef<boolean>(false);

  const runGoogleAuthFlow = async (options?: {
    isPasswordReset?: boolean;
    loginHint?: string;
  }): Promise<{ success: boolean; requiresOtp?: boolean; otpCode?: string; error?: string; redirecting?: boolean }> => {
    isGooglePopupInProgressRef.current = true;
    const isPasswordReset = Boolean(options?.isPasswordReset);
    try {
      // Clear previous error states
      setIsOtpVerificationRequired(false);
      setPendingOtpEmail(null);
      setPendingOtpCode(null);
      setAuthRedirectError(null);

      // Strictly separate Normal "Continue with Google" from "Forgot Password -> Continue with Google"
      if (!isPasswordReset) {
        try {
          sessionStorage.removeItem('taj_pos_google_password_reset');
          sessionStorage.removeItem('taj_pos_google_reset_email');
          localStorage.removeItem('taj_pos_password_reset_mode');
          localStorage.removeItem('taj_pos_must_change_password');
          localStorage.removeItem('taj_pos_google_reset_email');
        } catch {}
      }

      // Always build a fresh provider so login_hint from Forgot Password NEVER leaks into normal login
      const freshProvider = new GoogleAuthProvider();
      const providerParams: Record<string, string> = { prompt: 'select_account' };
      if (options?.loginHint && options.loginHint.includes('@')) {
        providerParams.login_hint = options.loginHint;
      }
      freshProvider.setCustomParameters(providerParams);

      let result: any = null;

      // Prefer signInWithPopup first across all platforms (Android Chrome, desktop, PWA).
      try {
        result = await signInWithPopup(auth, freshProvider);
      } catch (popupErr: any) {
        console.warn('Google sign-in popup notice:', popupErr?.code, popupErr?.message);

        // 1. User closed popup or cancelled
        if (popupErr?.code === 'auth/cancelled-popup-request' || popupErr?.code === 'auth/popup-closed-by-user') {
          try {
            sessionStorage.removeItem('taj_pos_google_password_reset');
            sessionStorage.removeItem('taj_pos_google_reset_email');
          } catch {}
          return {
            success: false,
            error: 'گوگل لاگ ان ونڈو بند کر دی گئی (Sign-in cancelled).'
          };
        }

        // 2. Unauthorized domain in Firebase Console
        if (popupErr?.code === 'auth/unauthorized-domain' || popupErr?.message?.includes('unauthorized-domain')) {
          const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'jamali68.github.io';
          const domainMsg = `Firebase Domain Error: براہِ کرم Firebase Console میں جا کر Authentication > Settings > Authorized Domains میں "${currentHost}" کو شامل کریں۔`;
          setAuthRedirectError(domainMsg);
          return { success: false, error: domainMsg };
        }

        // 3. If popup is strictly blocked by browser policy, fall back to redirect
        if (
          popupErr?.code === 'auth/popup-blocked' ||
          popupErr?.code === 'auth/operation-not-supported-in-this-environment'
        ) {
          try {
            if (typeof window !== 'undefined') {
              sessionStorage.setItem('taj_pos_google_redirecting', 'true');
            }
            await signInWithRedirect(auth, freshProvider);
            return { success: true, redirecting: true };
          } catch (redirErr: any) {
            if (redirErr?.code === 'auth/unauthorized-domain' || redirErr?.message?.includes('unauthorized-domain')) {
              const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'jamali68.github.io';
              const domainMsg = `Firebase Domain Error: براہِ کرم Firebase Console میں جا کر Authentication > Settings > Authorized Domains میں "${currentHost}" کو شامل کریں۔`;
              setAuthRedirectError(domainMsg);
              return { success: false, error: domainMsg };
            }
            throw redirErr;
          }
        }

        throw popupErr;
      }

      const googleUser = result?.user;
      if (!googleUser || !googleUser.email) {
        return { success: false, error: 'گوگل اکاؤنٹ کی ای میل موصول نہیں ہو سکی۔ (No email returned)' };
      }

      const cleanEmail = googleUser.email.toLowerCase().trim();

      // Step 2 & 3: BACKEND VERIFICATION OF GOOGLE ID TOKEN (Phase 1 Integration)
      try {
        const oauthIdToken = (result as any)?._tokenResponse?.oauthIdToken;
        const idToken = oauthIdToken || (await googleUser.getIdToken(true));
        if (idToken) {
          const backendVerify = await authApi.verifyGoogleIdToken(idToken);
          if (backendVerify?.sessionToken) {
            localStorage.setItem('taj_pos_session_token', backendVerify.sessionToken);
          }
        }
      } catch (tokenErr) {
        console.warn('Google ID token verification notice:', tokenErr);
      }

      // Step 4: Authorize device for this verified Google account
      await authorizeDeviceForEmail(cleanEmail, 'google_oauth');

      // Step 5: Complete login / account retrieval with permanent google_uid
      return await loginWithGmail(cleanEmail, googleUser.displayName || undefined, true, true, undefined, googleUser.uid);
    } catch (err: any) {
      console.warn('Google sign-in error:', err?.code, err?.message);
      try {
        sessionStorage.removeItem('taj_pos_google_password_reset');
        sessionStorage.removeItem('taj_pos_google_reset_email');
      } catch {}
      if (err?.code === 'auth/unauthorized-domain' || err?.message?.includes('unauthorized-domain')) {
        const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'jamali68.github.io';
        const domainMsg = `Firebase Domain Error: براہِ کرم Firebase Console میں جا کر Authentication > Settings > Authorized Domains میں "${currentHost}" کو شامل کریں۔`;
        setAuthRedirectError(domainMsg);
        return { success: false, error: domainMsg };
      }
      return {
        success: false,
        error: err?.message || 'Google sign in failed. Please try again.'
      };
    } finally {
      isGooglePopupInProgressRef.current = false;
    }
  };

  const loginWithGoogle = async () => {
    return runGoogleAuthFlow({ isPasswordReset: false });
  };

  const resetPasswordWithGoogle = async (
    expectedEmail?: string
  ): Promise<{ success: boolean; error?: string; redirecting?: boolean }> => {
    const cleanExpected = (expectedEmail || '').trim().toLowerCase();
    try {
      sessionStorage.setItem('taj_pos_google_password_reset', 'true');
      localStorage.setItem('taj_pos_password_reset_mode', 'google_verified');
      localStorage.setItem('taj_pos_must_change_password', 'true');
      if (cleanExpected && cleanExpected.includes('@')) {
        sessionStorage.setItem('taj_pos_google_reset_email', cleanExpected);
        localStorage.setItem('taj_pos_google_reset_email', cleanExpected);
      } else {
        sessionStorage.removeItem('taj_pos_google_reset_email');
        localStorage.removeItem('taj_pos_google_reset_email');
      }
    } catch {}

    const res = await runGoogleAuthFlow({
      isPasswordReset: true,
      loginHint: cleanExpected && cleanExpected.includes('@') ? cleanExpected : undefined
    });
    if (res.success && !res.redirecting) {
      setMustChangePassword(true);
      try {
        localStorage.setItem('taj_pos_must_change_password', 'true');
        localStorage.setItem('taj_pos_password_reset_mode', 'google_verified');
      } catch {}
    } else if (!res.success) {
      setMustChangePassword(false);
      try {
        localStorage.removeItem('taj_pos_must_change_password');
        localStorage.removeItem('taj_pos_password_reset_mode');
        localStorage.removeItem('taj_pos_google_reset_email');
        sessionStorage.removeItem('taj_pos_google_password_reset');
        sessionStorage.removeItem('taj_pos_google_reset_email');
      } catch {}
    }
    return {
      success: res.success,
      error: res.error,
      redirecting: res.redirecting
    };
  };

  // Listen ONLY for an explicit return from accounts.google.com redirect initiated by POS LoginView.
  // SECURITY & ISOLATION: NEVER blindly auto-login or auto-create a shop from a leftover `auth.currentUser`
  // when the user did not click "Continue with Google" on the Login screen!
  useEffect(() => {
    const wasExplicitPosRedirect =
      typeof window !== 'undefined' &&
      sessionStorage.getItem('taj_pos_google_redirecting') === 'true';

    if (!wasExplicitPosRedirect) {
      return;
    }

    getRedirectResult(auth)
      .then(async (result) => {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('taj_pos_google_redirecting');
        }
        if (result?.user?.email) {
          const googleUser = result.user;
          const rawEmail = googleUser.email;
          if (!rawEmail) return;
          const cleanEmail = rawEmail.toLowerCase().trim();
          try {
            const idToken = await googleUser.getIdToken(true);
            if (idToken) {
              const backendVerify = await authApi.verifyGoogleIdToken(idToken);
              if (backendVerify?.sessionToken) {
                localStorage.setItem('taj_pos_session_token', backendVerify.sessionToken);
              }
            }
          } catch (e) {
            console.warn('Redirect token verification notice:', e);
          }
          await authorizeDeviceForEmail(cleanEmail, 'google_oauth');
          const loginRes = await loginWithGmail(
            cleanEmail,
            googleUser.displayName || undefined,
            true,
            true,
            undefined,
            googleUser.uid
          );
          if (!loginRes.success && loginRes.error) {
            setAuthRedirectError(loginRes.error);
          }
        }
      })
      .catch((err) => {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('taj_pos_google_redirecting');
          sessionStorage.removeItem('taj_pos_google_password_reset');
          sessionStorage.removeItem('taj_pos_google_reset_email');
        }
        console.warn('Google redirect result check notice:', err);
        if (err?.code === 'auth/unauthorized-domain' || err?.message?.includes('unauthorized-domain')) {
          const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'jamali68.github.io';
          setAuthRedirectError(`Firebase Domain Error: براہِ کرم Firebase Console میں جا کر Authentication > Settings > Authorized Domains میں "${currentHost}" کو شامل کریں۔`);
        }
      });
  }, []);

  const loginAsOwnerDirect = async (
    _email: string = '',
    _ownerName: string = ''
  ): Promise<{ success: boolean; error?: string }> => {
    // SECURITY: Direct owner login without Google OAuth or PBKDF2 password verification is permanently disabled.
    return {
      success: false,
      error: 'Direct unverified login is disabled by NH POS Security Shield. Please sign in with Google or your verified password.'
    };
  };

  const registerNewShop = async (data: {
    shopName: string;
    ownerName: string;
    email: string;
    password: string;
    phone?: string;
    province: string;
    district: string;
    city?: string;
    address?: string;
  }): Promise<{ success: boolean; error?: string; alreadyRegistered?: boolean }> => {
    try {
      const cleanEmail = (data.email || '').trim().toLowerCase();
      const cleanShopName = sanitizeTextInput(data.shopName || '', 80);
      const cleanOwnerName = sanitizeTextInput(data.ownerName || '', 80) || cleanEmail.split('@')[0];
      const cleanPassword = (data.password || '').trim();
      const cleanPhone = sanitizeTextInput(data.phone || '', 25);
      const cleanProvince = sanitizeTextInput(data.province || '', 60);
      const cleanDistrict = sanitizeTextInput(data.district || '', 60);
      const cleanCity = sanitizeTextInput(data.city || '', 60);
      const cleanAddress = sanitizeTextInput(data.address || '', 140);

      if (!cleanProvince || !cleanDistrict) {
        return {
          success: false,
          error: 'صوبہ (Province) اور ضلع (District) منتخب کرنا لازمی ہے۔ (Please select both Province and District).'
        };
      }

      // Always check latest Cloud Super Admin permissions before allowing new shop signup
      if (typeof navigator === 'undefined' || navigator.onLine) {
        await superAdminService.syncModuleControlFromCloud();
      }
      const platformPerms = superAdminService.getModuleControlConfig().featurePermissions;
      if (!platformPerms.allowShopSignup && !MASTER_SUPER_ADMIN_EMAILS.includes(cleanEmail)) {
        return {
          success: false,
          error: 'نئی دکان کی رجسٹریشن (Sign Up) عارضی طور پر سپر ایڈمن کی جانب سے بند ہے۔ (New shop registration is currently disabled by Super Admin).'
        };
      }

      const emailCheck = validateAuthenticEmail(cleanEmail);
      if (!emailCheck.valid) {
        return { success: false, error: emailCheck.errorEn || emailCheck.errorUr };
      }
      const shopCheck = validateAuthenticName(cleanShopName, 'Shop Name', 'دکان کا نام');
      if (!shopCheck.valid) {
        return { success: false, error: shopCheck.errorEn || shopCheck.errorUr };
      }
      const ownerCheck = validateAuthenticName(cleanOwnerName, 'Owner Name', 'دکاندار کا نام');
      if (!ownerCheck.valid) {
        return { success: false, error: ownerCheck.errorEn || ownerCheck.errorUr };
      }
      const phoneCheck = validateAuthenticPhone(cleanPhone, { required: true });
      if (!phoneCheck.valid) {
        return { success: false, error: phoneCheck.errorEn || phoneCheck.errorUr };
      }
      if (platformPerms.requireStrongPasswords !== false) {
        const passCheck = validateStrongPassword(cleanPassword, cleanEmail, cleanOwnerName);
        if (!passCheck.valid) {
          return { success: false, error: passCheck.errorEn || passCheck.errorUr };
        }
      } else if (!cleanPassword || cleanPassword.length < 4) {
        return { success: false, error: 'Password must be at least 4 characters.' };
      }

      const cleanEmailKey = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
      const shopId = 'shop_' + cleanEmailKey;
      const legacyShopId = 'owner_' + cleanEmailKey;

      // STEP 1: STRICT UNIQUE EMAIL & DUPLICATE ACCOUNT CHECK
      // Check if this email is already registered in Local Storage or Firestore
      let existingShop: ShopProfile | null = null;
      let matchedShopId: string = shopId;

      // Check localStorage registry
      try {
        const regLocal = localStorage.getItem('taj_pos_registry');
        if (regLocal) {
          const regMap = JSON.parse(regLocal);
          const mappedId = regMap[cleanEmail];
          if (mappedId) {
            const localShop = localStorage.getItem(`taj_pos_shop_${mappedId}`);
            if (localShop) {
              const parsed = JSON.parse(localShop);
              if (parsed?.shop_name && parsed.shop_name.trim() !== '') {
                existingShop = parsed;
                matchedShopId = mappedId;
              }
            }
          }
        }
      } catch {}

      // Check localStorage direct keys
      if (!existingShop) {
        try {
          const local =
            localStorage.getItem(`taj_pos_shop_${shopId}`) ||
            localStorage.getItem(`taj_pos_shop_${legacyShopId}`) ||
            localStorage.getItem('taj_pos_shop');
          if (local) {
            const parsed = JSON.parse(local);
            if (
              parsed?.shop_name &&
              parsed.shop_name.trim() !== '' &&
              parsed.owner_email &&
              parsed.owner_email.toLowerCase() === cleanEmail
            ) {
              existingShop = parsed;
              matchedShopId = parsed.id || shopId;
            }
          }
        } catch {}
      }

      const regRestTarget = {
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        apiKey: firebaseConfig.apiKey,
        authToken: null as string | null
      };

      const fetchRegOrShopResilient = async (colName: string, docKey: string): Promise<Record<string, any> | null> => {
        if (!docKey) return null;
        try {
          const snap = await withTimeout(getDoc(doc(db, colName, docKey)), 2200, `regCheck:${colName}/${docKey}`);
          if (snap && snap.exists()) return snap.data() as Record<string, any>;
          if (snap && !snap.exists()) return null;
        } catch {}
        try {
          const restRes = await getFirestoreDocDirect(
            regRestTarget,
            `${encodeURIComponent(colName)}/${encodeURIComponent(docKey)}`,
            4500
          );
          if (restRes.ok && restRes.exists && restRes.data) return restRes.data;
        } catch {}
        return null;
      };

      // Check Firestore account_registry first (SDK + Direct REST fallback)
      if (!existingShop && navigator.onLine) {
        try {
          const regData = await fetchRegOrShopResilient('account_registry', cleanEmailKey);
          if (regData) {
            if (regData?.shop_name && String(regData.shop_name).trim() !== '') {
              matchedShopId = regData.shop_id || shopId;
              const sData = await fetchRegOrShopResilient('shops', matchedShopId);
              existingShop = {
                ...(sData as ShopProfile),
                id: matchedShopId,
                shop_name: sData?.shop_name || regData.shop_name,
                owner_name: sData?.owner_name || regData.owner_name || cleanOwnerName,
                owner_email: cleanEmail,
                owner_uid: matchedShopId,
                passwordHash: sData?.passwordHash || (sData as any)?.password_hash || regData.password_hash,
                passwordSalt: sData?.passwordSalt || (sData as any)?.password_salt || regData.password_salt,
                password_configured: Boolean(
                  sData?.passwordHash || (sData as any)?.password_hash || regData.password_hash
                ),
                created_at: sData?.created_at || regData.account_created_at || new Date().toISOString()
              } as ShopProfile;
            } else if (regData?.shop_id) {
              const sData = await fetchRegOrShopResilient('shops', regData.shop_id);
              if (sData?.shop_name && String(sData.shop_name).trim() !== '') {
                existingShop = {
                  ...(sData as ShopProfile),
                  passwordHash: sData.passwordHash || (sData as any).password_hash || regData.password_hash,
                  passwordSalt: sData.passwordSalt || (sData as any).password_salt || regData.password_salt
                };
                matchedShopId = regData.shop_id;
              }
            }
          } else {
            const sData = await fetchRegOrShopResilient('shops', shopId);
            if (sData?.shop_name && String(sData.shop_name).trim() !== '') {
              existingShop = sData as ShopProfile;
              matchedShopId = shopId;
            }
          }
        } catch (cloudCheckErr) {
          console.warn('Existing account cloud check notice:', cloudCheckErr);
        }
      }

      // IF AN ACCOUNT ALREADY EXISTS: PREVENT DUPLICATE OVERWRITE!
      if (existingShop && existingShop.shop_name && existingShop.shop_name.trim() !== '') {
        const storedHash =
          existingShop.passwordHash ||
          (existingShop as any).password_hash;
        const salt = existingShop.passwordSalt || (existingShop as any).password_salt;
        const verifyRes =
          storedHash && salt && cleanPassword !== '123456'
            ? await authApi.verifyOwnerPassword(cleanEmail, cleanPassword, storedHash, salt)
            : { success: false };

        if (verifyRes.success) {
          // Correct password! Safely restore and log into their existing shop WITHOUT resetting data!
          const loginRes = await loginWithGmail(cleanEmail, existingShop.owner_name, true, false, cleanPassword);
          if (loginRes.success) {
            return {
              success: true,
              alreadyRegistered: true
            };
          }
        }

        // Email exists, but password was wrong or duplicate creation attempted
        return {
          success: false,
          alreadyRegistered: true,
          error: 'یہ ای میل ایڈریس پہلے سے سسٹم میں رجسٹرڈ ہے! نئی دکان نہیں بنائی جا سکتی۔ برائے مہربانی "لاگ ان (Sign In)" ٹیب پر جا کر اپنے درست پاس ورڈ کے ذریعے داخل ہوں۔ (This email already has an account. Please Sign In).'
        };
      }

      // STEP 2: GENUINELY NEW SHOP REGISTRATION
      if (isBannedDefaultPassword(cleanPassword)) {
        return {
          success: false,
          error: 'عام یا عارضی پاس ورڈ (جیسے 123456) ممنوع ہے۔ برائے مہربانی ایک نیا مضبوط پاس ورڈ بنائیں۔ (Weak/default password like 123456 is not allowed.)'
        };
      }

      // Hash password using 120k PBKDF2-SHA256 (fail-closed: never persist plaintext password)
      const hashRes = await authApi.hashPassword(cleanPassword);
      if (!hashRes.success || !hashRes.hash || !hashRes.salt) {
        return {
          success: false,
          error: hashRes.error || 'پاس ورڈ انکرپٹ کرنے میں مسئلہ پیش آیا۔ برائے مہربانی دوبارہ کوشش کریں۔'
        };
      }
      const passwordHash = hashRes.hash;
      const passwordSalt = hashRes.salt;

      const isSuperAdminUser = MASTER_SUPER_ADMIN_EMAILS.includes(cleanEmail);
      const assignedRole: UserRole = isSuperAdminUser ? 'super_admin' : 'admin';
      const defaultFreePolicy = superAdminService.getShopEffectiveSyncPolicy();

      const newShop: ShopProfile = {
        id: shopId,
        shop_name: cleanShopName,
        owner_name: cleanOwnerName,
        owner_email: cleanEmail,
        owner_uid: shopId,
        google_verified: false,
        password_configured: true,
        passwordHash,
        passwordSalt,
        isLegacyPassword: false,
        phone: cleanPhone,
        province: cleanProvince,
        district: cleanDistrict,
        city: cleanCity,
        address: cleanAddress || [cleanCity, cleanDistrict, cleanProvince].filter(Boolean).join(', '),
        package_type: 'free',
        auto_sync_interval_minutes: defaultFreePolicy.autoSyncIntervalMinutes,
        daily_manual_bypass_limit: defaultFreePolicy.dailyManualBypassLimit,
        created_at: new Date().toISOString(),
        last_login: new Date().toISOString()
      };

      const userObj: User = {
        username: cleanEmail.split('@')[0] || (isSuperAdminUser ? 'aliimtiaz' : 'Admin'),
        name: cleanOwnerName,
        email: cleanEmail,
        role: assignedRole,
        isGoogleUser: false,
        shopId: shopId,
        shopName: cleanShopName
      };

      // Reset data stores to 0 for a brand new shop ONLY when it is genuinely new
      hydratedShopIdRef.current = shopId;
      setDailyTransactions([]);
      setBackCashTransactions([]);
      setWholesalers([]);
      setCustomers([]);
      setEasyloadRecords({});
      setBottleItems([]);
      setStockTransactions([]);
      setStaffAccounts([]);
      setEditHistory([]);
      setDeletedHistory([]);
      setIsCleanStore(true);

      // Log the user in directly!
      setCurrentShop(newShop);
      setCurrentUser(userObj);
      setIsNewShopSetupRequired(false);
      setIsOtpVerificationRequired(false);
      setPendingOtpEmail(null);
      setPendingOtpCode(null);
      setMustChangePassword(false);

      // Save to localStorage
      localStorage.setItem('taj_pos_user', JSON.stringify(userObj));
      localStorage.setItem('taj_pos_shop', JSON.stringify(newShop));
      localStorage.setItem(`taj_pos_shop_${shopId}`, JSON.stringify(newShop));
      try {
        localStorage.setItem('taj_pos_saved_login_email', cleanEmail);
      } catch {}

      // Register email to shopId
      try {
        const reg = JSON.parse(localStorage.getItem('taj_pos_registry') || '{}');
        reg[cleanEmail] = shopId;
        localStorage.setItem('taj_pos_registry', JSON.stringify(reg));
      } catch {}

      // Authorize this device for the owner email
      try {
        await authorizeDeviceForEmail(cleanEmail, 'password_auth');
      } catch {}

      // Save to Firestore collections reliably (SDK with 3.5s timeout + Direct REST PATCH guarantee!)
      try {
        const nowIso = new Date().toISOString();
        const registryRecord = {
          owner_id: shopId,
          shop_id: shopId,
          shop_name: cleanShopName,
          owner_name: cleanOwnerName,
          google_uid: null,
          verified_gmail: cleanEmail,
          email: cleanEmail,
          google_verified: false,
          password_configured: true,
          password_hash: passwordHash || null,
          password_salt: passwordSalt || null,
          role: assignedRole,
          package_type: 'free',
          auto_sync_interval_minutes: defaultFreePolicy.autoSyncIntervalMinutes,
          daily_manual_bypass_limit: defaultFreePolicy.dailyManualBypassLimit,
          account_created_at: nowIso,
          last_login: nowIso,
          last_login_method: 'password',
          phone: cleanPhone,
          province: cleanProvince,
          district: cleanDistrict,
          city: cleanCity,
          address: cleanAddress || [cleanCity, cleanDistrict, cleanProvince].filter(Boolean).join(', ')
        };

        const cleanShopPayload = sanitizeForFirestore(newShop);
        const cleanRegPayload = sanitizeForFirestore(registryRecord);
        const cleanUserPayload = sanitizeForFirestore({
          uid: shopId,
          email: cleanEmail,
          displayName: cleanOwnerName,
          role: assignedRole,
          shopId: shopId,
          shopName: cleanShopName,
          lastLogin: nowIso
        });

        try {
          await withTimeout(
            Promise.all([
              setDoc(doc(db, 'shops', shopId), cleanShopPayload, { merge: true }),
              setDoc(doc(db, 'account_registry', cleanEmailKey), cleanRegPayload, { merge: true }),
              setDoc(doc(db, 'users', shopId), cleanUserPayload, { merge: true })
            ]),
            3500,
            'registerNewShopCloud'
          );
        } catch {
          await Promise.allSettled([
            patchFirestoreDocDirect(regRestTarget, `shops/${encodeURIComponent(shopId)}`, cleanShopPayload, 6500),
            patchFirestoreDocDirect(regRestTarget, `account_registry/${encodeURIComponent(cleanEmailKey)}`, cleanRegPayload, 6500),
            patchFirestoreDocDirect(regRestTarget, `users/${encodeURIComponent(shopId)}`, cleanUserPayload, 6500)
          ]);
        }

        // Note: platform_settings/shop_directory_index is Super-Admin-only (Super Admin lists /shops directly).
      } catch (cloudErr) {
        console.warn('Register cloud sync note:', cloudErr);
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'رجسٹریشن میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔' };
    }
  };

  const completeShopSetup = async (
    shopName: string,
    phone?: string,
    address?: string,
    ownerName?: string,
    password?: string
  ): Promise<boolean> => {
    if (!currentUser?.shopId) return false;
    const shopId = currentUser.shopId;
    const cleanEmail = (currentUser.email || '').toLowerCase().trim();
    const cleanEmailKey = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
    const isSuperAdminUser = MASTER_SUPER_ADMIN_EMAILS.includes(cleanEmail);
    const assignedRole: UserRole = isSuperAdminUser ? 'super_admin' : (currentUser.role || 'admin');
    const requestedPassword = (password || '').trim();
    let passwordHash: string | undefined = currentShop?.passwordHash;
    let passwordSalt: string | undefined = currentShop?.passwordSalt;

    if (requestedPassword) {
      if (requestedPassword.length < 6 || isBannedDefaultPassword(requestedPassword)) {
        return false;
      }
      const hashRes = await authApi.hashPassword(requestedPassword);
      if (!hashRes.success || !hashRes.hash || !hashRes.salt) {
        return false;
      }
      passwordHash = hashRes.hash;
      passwordSalt = hashRes.salt;
    }

    const effectiveGoogleUid = currentShop?.google_uid || null;

    const newProfile: ShopProfile = {
      id: shopId,
      shop_name: shopName,
      owner_name: ownerName || currentUser.name || (isSuperAdminUser ? 'Ali Imtiaz' : 'Shopkeeper'),
      owner_email: cleanEmail,
      owner_uid: shopId,
      google_uid: effectiveGoogleUid || undefined,
      google_verified: true,
      google_verified_at: currentShop?.google_verified_at || new Date().toISOString(),
      password_configured: Boolean(passwordHash && passwordSalt),
      passwordHash,
      passwordSalt,
      isLegacyPassword: false,
      phone: phone || '',
      address: address || '',
      created_at: currentShop?.created_at || new Date().toISOString(),
      last_login: new Date().toISOString()
    };

    setCurrentShop(newProfile);
    setIsNewShopSetupRequired(false);

    const updatedUser: User = {
      ...currentUser,
      shopName: shopName,
      name: newProfile.owner_name,
      role: assignedRole
    };
    delete updatedUser.password;
    setCurrentUser(updatedUser);
    localStorage.setItem('taj_pos_user', JSON.stringify(updatedUser));
    localStorage.setItem('taj_pos_shop', JSON.stringify(newProfile));
    localStorage.setItem(`taj_pos_shop_${shopId}`, JSON.stringify(newProfile));

    // Register email to shopId permanently in local registry
    try {
      const reg = JSON.parse(localStorage.getItem('taj_pos_registry') || '{}');
      if (cleanEmail) reg[cleanEmail] = shopId;
      localStorage.setItem('taj_pos_registry', JSON.stringify(reg));
    } catch {}

    try {
      await setDoc(
        doc(db, 'shops', shopId),
        sanitizeForFirestore({ ...newProfile, password: null }),
        { merge: true }
      );
      if (cleanEmailKey) {
        await setDoc(doc(db, 'account_registry', cleanEmailKey), {
          owner_id: shopId,
          shop_id: shopId,
          shop_name: shopName,
          owner_name: newProfile.owner_name,
          google_uid: effectiveGoogleUid,
          verified_gmail: cleanEmail,
          email: cleanEmail,
          google_verified: true,
          google_verified_at: newProfile.google_verified_at,
          password: null,
          password_configured: newProfile.password_configured,
          password_hash: passwordHash || null,
          password_salt: passwordSalt || null,
          role: assignedRole,
          account_created_at: newProfile.created_at,
          last_login: new Date().toISOString(),
          last_login_method: 'google_oauth'
        }, { merge: true });
      }
      await setDoc(doc(db, 'users', shopId), {
        uid: shopId,
        email: cleanEmail,
        displayName: newProfile.owner_name,
        role: assignedRole,
        shopId: shopId,
        shopName: shopName,
        lastLogin: new Date().toISOString()
      }, { merge: true });
    } catch (e) {
      console.warn('Shop setup Firestore sync note:', e);
    }

    return true;
  };

  const updateShopProfile = async (profile: Partial<ShopProfile>): Promise<void> => {
    if (!assertSupportWriteAllowed()) return;
    if (!currentShopId || !currentShop) return;
    const isCurrentlyOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    const requestedPassword =
      isCurrentlyOnline && typeof profile.password === 'string' ? profile.password.trim() : '';

    let passwordHash: string | undefined = currentShop.passwordHash;
    let passwordSalt: string | undefined = currentShop.passwordSalt;
    let passwordChanged = false;

    if (requestedPassword.length > 0) {
      if (requestedPassword.length < 6) {
        throw new Error('پاس ورڈ کم از کم 6 ہندسوں کا ہونا ضروری ہے۔ (Password must be at least 6 characters)');
      }
      if (isBannedDefaultPassword(requestedPassword)) {
        throw new Error('عام یا عارضی پاس ورڈ (جیسے 123456) ممنوع ہے۔ برائے مہربانی ایک نیا مضبوط پاس ورڈ بنائیں۔ (Default/weak password like 123456 is not allowed)');
      }
      const hashRes = await authApi.hashPassword(requestedPassword);
      if (!hashRes.success || !hashRes.hash || !hashRes.salt) {
        throw new Error(hashRes.error || 'پاس ورڈ انکرپٹ کرنے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔');
      }
      passwordHash = hashRes.hash;
      passwordSalt = hashRes.salt;
      passwordChanged = true;
    }

    const prevOwnerName = (currentShop.owner_name || '').trim();
    const nextOwnerName = (profile.owner_name || currentShop.owner_name || '').trim();
    const todayIso = new Date().toISOString().split('T')[0];
    const effectiveChangeDate =
      prevOwnerName && nextOwnerName && prevOwnerName !== nextOwnerName
        ? (filterDate && filterDate <= todayIso ? filterDate : todayIso)
        : (currentShop.owner_name_updated_date || '2026-11-08');

    const { password: _ignoredPlainPassword, ...safeProfileUpdates } = profile;
    const updated: ShopProfile = {
      ...currentShop,
      ...safeProfileUpdates,
      owner_name: nextOwnerName || currentShop.owner_name,
      owner_name_updated_date: effectiveChangeDate,
      passwordHash: passwordHash || currentShop.passwordHash,
      passwordSalt: passwordSalt || currentShop.passwordSalt,
      password_configured: Boolean(passwordHash && passwordSalt),
      isLegacyPassword: false,
      last_login: new Date().toISOString()
    };
    delete updated.password;
    setCurrentShop(updated);

    if (currentUser) {
      const updatedUser: User = {
        ...currentUser,
        shopName: profile.shop_name || currentUser.shopName,
        name: nextOwnerName || currentUser.name
      };
      delete updatedUser.password;
      setCurrentUser(updatedUser);
      localStorage.setItem('taj_pos_user', JSON.stringify(updatedUser));
    }

    // Propagate updated Admin name to transactions from effectiveChangeDate onward (leaving older dates untouched)
    if (nextOwnerName) {
      setBackCashTransactions(prev =>
        prev.map(tx => {
          const isAdminTx =
            tx.created_by === 'admin' ||
            tx.created_by_role === 'admin' ||
            tx.created_by_role === 'super_admin';
          if (isAdminTx && tx.transaction_date && tx.transaction_date >= effectiveChangeDate) {
            const oldTxName = (tx.created_by_name || prevOwnerName || '').trim();
            let updatedNote = tx.note || '';
            if (oldTxName && oldTxName !== nextOwnerName && updatedNote.includes(oldTxName)) {
              updatedNote = updatedNote.replace(oldTxName, nextOwnerName);
            }
            if (tx.created_by_name !== nextOwnerName || updatedNote !== tx.note) {
              const updatedTx = { ...tx, created_by_name: nextOwnerName, note: updatedNote };
              saveDocToShop('back_cash_transactions', updatedTx.id, updatedTx);
              return updatedTx;
            }
          }
          return tx;
        })
      );

      setDailyTransactions(prev =>
        prev.map(tx => {
          const isAdminTx = tx.created_by === 'admin' || tx.created_by === 'super_admin';
          if (isAdminTx && tx.transaction_date && tx.transaction_date >= effectiveChangeDate) {
            const oldTxName = (tx.created_by_name || prevOwnerName || '').trim();
            let updatedDesc = tx.description || '';
            if (oldTxName && oldTxName !== nextOwnerName && updatedDesc.includes(oldTxName)) {
              updatedDesc = updatedDesc.replace(oldTxName, nextOwnerName);
            }
            const nextExtra = tx.extra_fields?.user_name
              ? { ...tx.extra_fields, user_name: nextOwnerName }
              : tx.extra_fields;
            if (tx.created_by_name !== nextOwnerName || updatedDesc !== tx.description) {
              const updatedTx = {
                ...tx,
                created_by_name: nextOwnerName,
                description: updatedDesc,
                ...(nextExtra ? { extra_fields: nextExtra } : {})
              };
              saveDocToShop('daily_transactions', updatedTx.id, updatedTx);
              return updatedTx;
            }
          }
          return tx;
        })
      );
    }

    localStorage.setItem('taj_pos_shop', JSON.stringify(updated));
    localStorage.setItem(`taj_pos_shop_${currentShopId}`, JSON.stringify(updated));

    const cleanEmail = (updated.owner_email || currentUser?.email || '').toLowerCase().trim();
    const cleanEmailKey = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');

    // Store in pending profile queue first so if offline (or connection drops), it auto-syncs when online
    try {
      localStorage.setItem(
        `taj_pos_pending_profile_${currentShopId}`,
        JSON.stringify({
          shop_name: updated.shop_name,
          owner_name: updated.owner_name,
          owner_name_updated_date: updated.owner_name_updated_date,
          phone: updated.phone || '',
          province: updated.province || '',
          district: updated.district || '',
          city: updated.city || '',
          address: updated.address || '',
          owner_email: cleanEmail,
          updated_at: new Date().toISOString()
        })
      );
    } catch {}

    if (!isCurrentlyOnline) {
      return;
    }

    try {
      await Promise.race([
        (async () => {
          const shopUpdatePayload: Record<string, any> = {
            ...sanitizeForFirestore(updated),
            password: null
          };
          const isSuperAdminProfile = MASTER_SUPER_ADMIN_EMAILS.includes(cleanEmail);
          if (!isSuperAdminProfile) {
            delete shopUpdatePayload.is_active;
            delete shopUpdatePayload.package_type;
            delete shopUpdatePayload.max_staff_users;
            delete shopUpdatePayload.auto_sync_interval_minutes;
            delete shopUpdatePayload.daily_manual_bypass_limit;
            delete shopUpdatePayload.role;
            delete shopUpdatePayload.isSuperAdmin;
            delete shopUpdatePayload.is_super_admin;
            delete shopUpdatePayload.daily_bypass_state;
          }
          await setDoc(doc(db, 'shops', currentShopId), shopUpdatePayload, { merge: true });
          if (cleanEmailKey) {
            await setDoc(doc(db, 'account_registry', cleanEmailKey), sanitizeForFirestore({
              shop_name: updated.shop_name,
              owner_name: updated.owner_name,
              password: null,
              password_configured: updated.password_configured,
              password_hash: updated.passwordHash || null,
              password_salt: updated.passwordSalt || null,
              ...(passwordChanged ? { last_password_updated_at: new Date().toISOString() } : {})
            }), { merge: true });
          }
          await setDoc(doc(db, 'users', currentShopId), sanitizeForFirestore({
            displayName: updated.owner_name,
            shopName: updated.shop_name,
            updatedAt: new Date().toISOString()
          }), { merge: true });
          localStorage.removeItem(`taj_pos_pending_profile_${currentShopId}`);
        })(),
        new Promise<void>((resolve) => setTimeout(resolve, 4000))
      ]);
    } catch (e) {
      console.warn('updateShopProfile sync note:', e);
    }
  };

  const changeOwnerPassword = async (newPassword: string): Promise<{ success: boolean; error?: string }> => {
    if (!assertSupportWriteAllowed()) {
      return { success: false, error: '🔒 View-Only Mode Active — Password change karne ke liye upar se "Changes: ON" karein.' };
    }
    const cleanPass = newPassword.trim();
    if (cleanPass.length < 6) {
      return { success: false, error: 'پاس ورڈ کم از کم 6 ہندسوں یا حروف کا ہونا لازمی ہے۔' };
    }
    if (isBannedDefaultPassword(cleanPass)) {
      return { success: false, error: 'عام یا عارضی پاس ورڈ (جیسے 123456) کا استعمال ممنوع ہے۔ نیا مضبوط پاس ورڈ بنائیں۔' };
    }
    if (!currentShopId || !currentShop) {
      return { success: false, error: 'فعال دکان نہیں مل سکی۔' };
    }

    try {
      const hashRes = await authApi.hashPassword(cleanPass);
      if (!hashRes.success || !hashRes.hash || !hashRes.salt) {
        return {
          success: false,
          error: hashRes.error || 'پاس ورڈ انکرپٹ کرنے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔'
        };
      }
      const passwordHash = hashRes.hash;
      const passwordSalt = hashRes.salt;

      const updatedShop: ShopProfile = {
        ...currentShop,
        passwordHash,
        passwordSalt,
        password_configured: true,
        isLegacyPassword: false,
        last_login: new Date().toISOString()
      };
      delete updatedShop.password;

      setCurrentShop(updatedShop);
      setMustChangePassword(false);
      try {
        localStorage.removeItem('taj_pos_must_change_password');
        localStorage.removeItem('taj_pos_password_reset_mode');
      } catch {}

      if (currentUser) {
        const updatedUser: User = {
          ...currentUser
        };
        delete updatedUser.password;
        setCurrentUser(updatedUser);
        localStorage.setItem('taj_pos_user', JSON.stringify(updatedUser));
      }

      localStorage.setItem('taj_pos_shop', JSON.stringify(updatedShop));
      localStorage.setItem(`taj_pos_shop_${currentShopId}`, JSON.stringify(updatedShop));

      const cleanEmail = (updatedShop.owner_email || currentUser?.email || '').toLowerCase().trim();
      const cleanEmailKey = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');

      // Persist to Firestore (SDK with 3.5s timeout + Direct REST PATCH fallback)
      if (navigator.onLine) {
        const pwdRestTarget = {
          projectId: firebaseConfig.projectId,
          databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
          apiKey: firebaseConfig.apiKey,
          authToken: null as string | null
        };
        const cleanShopPayload = sanitizeForFirestore({ ...updatedShop, password: null });
        const cleanRegPayload = sanitizeForFirestore({
          password: null,
          password_configured: true,
          password_hash: passwordHash,
          password_salt: passwordSalt,
          last_password_updated_at: new Date().toISOString()
        });
        try {
          await withTimeout(
            Promise.all([
              setDoc(doc(db, 'shops', currentShopId), cleanShopPayload, { merge: true }),
              ...(cleanEmailKey
                ? [setDoc(doc(db, 'account_registry', cleanEmailKey), cleanRegPayload, { merge: true })]
                : [])
            ]),
            3500,
            'changeOwnerPasswordCloud'
          );
        } catch {
          await Promise.allSettled([
            patchFirestoreDocDirect(pwdRestTarget, `shops/${encodeURIComponent(currentShopId)}`, cleanShopPayload, 6000),
            ...(cleanEmailKey
              ? [patchFirestoreDocDirect(pwdRestTarget, `account_registry/${encodeURIComponent(cleanEmailKey)}`, cleanRegPayload, 6000)]
              : [])
          ]);
        }
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'پاس ورڈ تبدیل نہیں ہو سکا۔' };
    }
  };

  const loginStaff = async (username: string, password: string): Promise<{ success: boolean; error?: string }> => {
    const raw = username.trim().toLowerCase().replace(/\s+/g, '');
    const cleanPass = password.trim();
    if (!raw) {
      return { success: false, error: 'برائے مہربانی یوزر نیم درج کریں۔' };
    }
    if (!cleanPass) {
      return { success: false, error: 'برائے مہربانی پاس ورڈ درج کریں۔' };
    }

    const cleanSuffix = raw.replace(/^nh[-_]?/i, '');
    const canonicalKey = `nh-${cleanSuffix}`;

    // STEP 0: Brute-Force Rate Limit Guard on Staff Login
    const staffRateCheck = checkOfflineRateLimit(canonicalKey);
    if (!staffRateCheck.allowed) {
      return {
        success: false,
        error: `بہت زیادہ غلط کوششیں! برائے مہربانی ${staffRateCheck.remainingLockoutSeconds} سیکنڈ بعد دوبارہ کوشش کریں۔`
      };
    }

    // Helper: Persist hashed staff record locally without ever storing plaintext password
    const persistHashedStaffLocally = (shopIdKey: string, staffObj: StaffAccount) => {
      const cleanObj: StaffAccount = { ...staffObj };
      delete cleanObj.password;
      try {
        const globalRaw = localStorage.getItem('taj_pos_staff_accounts');
        const globalArr: StaffAccount[] = globalRaw ? JSON.parse(globalRaw) : [];
        const nextGlobal = globalArr.filter(
          s => s && s.username?.toLowerCase() !== cleanObj.username.toLowerCase()
        );
        nextGlobal.push(cleanObj);
        localStorage.setItem('taj_pos_staff_accounts', JSON.stringify(nextGlobal));

        const shopStaffRaw = localStorage.getItem(`taj_pos_${shopIdKey}_staff_accounts`);
        const shopStaffArr: StaffAccount[] = shopStaffRaw ? JSON.parse(shopStaffRaw) : [];
        const nextShopStaff = shopStaffArr.filter(
          s => s && s.username?.toLowerCase() !== cleanObj.username.toLowerCase()
        );
        nextShopStaff.push(cleanObj);
        localStorage.setItem(`taj_pos_${shopIdKey}_staff_accounts`, JSON.stringify(nextShopStaff));
      } catch {}
    };

    // Helper: Silently migrate a legacy plaintext staff account to 120k PBKDF2-SHA256 and erase plaintext password
    const migrateLegacyStaffToHashed = async (
      shopIdKey: string,
      record: {
        id: string;
        username: string;
        role: UserRole;
        name: string;
        phone?: string;
        is_active: boolean;
        created_at?: string;
        created_by?: string;
      },
      plainPassword: string
    ): Promise<{ hash?: string; salt?: string }> => {
      try {
        const hashRes = await authApi.hashPassword(plainPassword, { minLength: 4 });
        if (!hashRes.success || !hashRes.hash || !hashRes.salt) return {};

        const finalUsername = formatNHUsername(record.username);
        const dirKey = finalUsername.toLowerCase();
        const nowIso = new Date().toISOString();
        const adminCipher = await encryptStaffPasswordForAdmin(plainPassword, shopIdKey);

        const hashedStaffObj: StaffAccount = {
          id: record.id,
          shop_id: shopIdKey,
          username: finalUsername,
          passwordHash: hashRes.hash,
          passwordSalt: hashRes.salt,
          passwordCipher: adminCipher || undefined,
          role: record.role || 'cashier',
          name: record.name || cleanSuffix,
          phone: record.phone || undefined,
          is_active: record.is_active !== false,
          created_at: record.created_at || nowIso,
          created_by: record.created_by || 'Admin'
        };

        persistHashedStaffLocally(shopIdKey, hashedStaffObj);

        if (typeof navigator === 'undefined' || navigator.onLine) {
          // Full-document setDoc (no merge) permanently removes any legacy plaintext `password` field!
          const dirDoc = sanitizeForFirestore({
            username: finalUsername,
            password_hash: hashRes.hash,
            password_salt: hashRes.salt,
            shop_id: shopIdKey,
            staff_id: hashedStaffObj.id,
            role: hashedStaffObj.role,
            name: hashedStaffObj.name,
            phone: hashedStaffObj.phone || null,
            is_active: hashedStaffObj.is_active,
            created_at: hashedStaffObj.created_at,
            created_by: hashedStaffObj.created_by,
            updated_at: nowIso
          });
          const shopStaffDoc = sanitizeForFirestore(hashedStaffObj);
          await Promise.allSettled([
            setDoc(doc(db, 'staff_directory', dirKey), dirDoc),
            setDoc(doc(db, 'shops', shopIdKey, 'staff_accounts', hashedStaffObj.id), shopStaffDoc)
          ]);
        }

        return { hash: hashRes.hash, salt: hashRes.salt };
      } catch {
        return {};
      }
    };

    // STEP 1: FAST LOCAL LOOKUP (Instant 0ms execution!)
    const allLocalStaff: StaffAccount[] = [...staffAccounts];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.includes('staff_accounts') || k === 'taj_pos_staff_accounts')) {
          const val = localStorage.getItem(k);
          if (val) {
            const parsed = JSON.parse(val);
            if (Array.isArray(parsed)) {
              for (const s of parsed) {
                if (s && s.username && !allLocalStaff.some(e => e.id === s.id)) {
                  allLocalStaff.push(s);
                }
              }
            }
          }
        }
      }
    } catch {}

    const localMatched = allLocalStaff.find(acc => {
      const accClean = acc.username.toLowerCase().replace(/\s+/g, '').replace(/^nh[-_]?/i, '');
      return accClean === cleanSuffix;
    });

    if (localMatched) {
      if (!localMatched.is_active) {
        return { success: false, error: 'یہ اسٹاف اکاؤنٹ غیر فعال (Deactivated) ہے۔ دکان کے مالک سے رابطہ کریں۔' };
      }
      const targetShopId = localMatched.shop_id || currentShopId || 'default';
      if (superAdminService.isShopSuspended(targetShopId)) {
        return { success: false, error: 'اس دکان کا اکاؤنٹ سپر ایڈمن کی جانب سے معطل (Suspended) ہے۔' };
      }

      const localHash =
        localMatched.passwordHash ||
        (localMatched as any).password_hash ||
        localMatched.password;
      const localSalt =
        localMatched.passwordSalt ||
        (localMatched as any).password_salt;

      let isPassValid = false;
      if (localHash) {
        const verifyRes = await authApi.verifyOwnerPassword(
          localMatched.username,
          cleanPass,
          localHash,
          localSalt
        );
        isPassValid = verifyRes.success;
      }

      if (isPassValid) {
        recordOfflineAuthAttempt(canonicalKey, true);

        // Silently upgrade any legacy unhashed local staff record or backfill missing Admin AES-256-GCM passwordCipher
        if (!localMatched.passwordHash || !localMatched.passwordSalt || localMatched.password || !localMatched.passwordCipher) {
          void migrateLegacyStaffToHashed(targetShopId, localMatched, cleanPass);
        }

        let shopName = 'Shop';
        try {
          const sData = localStorage.getItem(`taj_pos_shop_${targetShopId}`) || localStorage.getItem('taj_pos_shop');
          if (sData) {
            const parsed = JSON.parse(sData);
            shopName = parsed.shop_name || 'Shop';
            setCurrentShop(parsed);
          }
        } catch {}

        const userObj: User = {
          username: localMatched.username,
          name: localMatched.name,
          role: localMatched.role,
          isGoogleUser: false,
          shopId: targetShopId,
          shopName: shopName
        };

        hydrateShopDataFromLocal(targetShopId);
        setCurrentUser(userObj);
        localStorage.setItem('taj_pos_user', JSON.stringify(userObj));
        // Immediately fetch latest Admin Lock/Unlock permissions from Firestore in background
        superAdminService.syncShopStaffPermissionsFromCloud(targetShopId).catch(() => {});
        return { success: true };
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        recordOfflineAuthAttempt(canonicalKey, false);
        return { success: false, error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔' };
      }
      // If online and local password did not match, fall through to Step 2 to check if Admin updated the password in Firestore!
    }

    // STEP 2: IF NOT LOCAL (OR PASSWORD UPDATED IN CLOUD), CHECK GLOBAL FIRESTORE staff_directory (SDK + Direct REST GET fallback)
    if (typeof navigator === 'undefined' || navigator.onLine) {
      const staffRestTarget = {
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
        apiKey: firebaseConfig.apiKey,
        authToken: null as string | null
      };

      const fetchStaffDocResilient = async (colName: string, docKey: string): Promise<Record<string, any> | null> => {
        if (!docKey) return null;
        try {
          const snap = await withTimeout(getDoc(doc(db, colName, docKey)), 2200, `staffGet:${colName}/${docKey}`);
          if (snap && snap.exists()) return snap.data() as Record<string, any>;
          if (snap && !snap.exists()) return null;
        } catch {}
        try {
          const restRes = await getFirestoreDocDirect(
            staffRestTarget,
            `${encodeURIComponent(colName)}/${encodeURIComponent(docKey)}`,
            4500
          );
          if (restRes.ok && restRes.exists && restRes.data) return restRes.data;
        } catch {}
        return null;
      };

      try {
        let staffData = await fetchStaffDocResilient('staff_directory', canonicalKey);
        if (!staffData) {
          staffData = await fetchStaffDocResilient('staff_directory', cleanSuffix);
        }

        if (staffData) {
          if (!staffData.is_active) {
            return { success: false, error: 'یہ اسٹاف اکاؤنٹ غیر فعال (Deactivated) ہے۔ دکان کے مالک سے رابطہ کریں۔' };
          }
          const shopId = staffData.shop_id;
          if (superAdminService.isShopSuspended(shopId)) {
            return { success: false, error: 'اس دکان کا اکاؤنٹ سپر ایڈمن کی جانب سے معطل (Suspended) ہے۔' };
          }

          const cloudHash =
            staffData.password_hash ||
            staffData.passwordHash ||
            staffData.password;
          const cloudSalt =
            staffData.password_salt ||
            staffData.passwordSalt;

          let isCloudPassValid = false;
          if (cloudHash) {
            const vRes = await authApi.verifyOwnerPassword(
              staffData.username || canonicalKey,
              cleanPass,
              cloudHash,
              cloudSalt
            );
            isCloudPassValid = vRes.success;
          }

          if (!isCloudPassValid) {
            recordOfflineAuthAttempt(canonicalKey, false);
            return { success: false, error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔' };
          }

          recordOfflineAuthAttempt(canonicalKey, true);

          let shopName = 'Shop';
          try {
            const sDataRaw = await fetchStaffDocResilient('shops', shopId);
            if (sDataRaw) {
              const sData = sDataRaw as ShopProfile & { staff_permissions_config?: any };
              shopName = sData.shop_name || 'Shop';
              setCurrentShop(sData);
              localStorage.setItem(`taj_pos_shop_${shopId}`, JSON.stringify(sData));
              localStorage.setItem('taj_pos_shop', JSON.stringify(sData));
              if (sData.staff_permissions_config && typeof sData.staff_permissions_config === 'object') {
                localStorage.setItem(
                  `taj_shop_staff_perms_${shopId}`,
                  JSON.stringify(sData.staff_permissions_config)
                );
                window.dispatchEvent(
                  new CustomEvent('taj_module_control_updated', { detail: sData.staff_permissions_config })
                );
              }
              if (typeof (sData as any).is_active === 'boolean') {
                const isActive = (sData as any).is_active;
                localStorage.setItem(`taj_shop_status_${shopId}`, isActive ? 'active' : 'suspended');
                window.dispatchEvent(
                  new CustomEvent('taj_shop_status_changed', { detail: { shopId, isActive } })
                );
                if (!isActive) {
                  return { success: false, error: 'اس دکان کا اکاؤنٹ سپر ایڈمن کی جانب سے معطل (Suspended) ہے۔' };
                }
              }
            }
          } catch {}

          // Ensure credentials are stored strictly as PBKDF2-SHA256 hash + salt (silently migrate legacy plaintext records)
          let effectiveHash = staffData.password_hash || staffData.passwordHash;
          let effectiveSalt = staffData.password_salt || staffData.passwordSalt;
          const needsMigration = !effectiveHash || !effectiveSalt || Boolean(staffData.password);

          if (needsMigration) {
            const migrated = await migrateLegacyStaffToHashed(
              shopId,
              {
                id: staffData.staff_id || `staff-${cleanSuffix}`,
                username: staffData.username || canonicalKey.toUpperCase(),
                role: staffData.role || 'cashier',
                name: staffData.name || cleanSuffix,
                phone: staffData.phone || undefined,
                is_active: true,
                created_at: staffData.created_at,
                created_by: staffData.created_by
              },
              cleanPass
            );
            if (migrated.hash && migrated.salt) {
              effectiveHash = migrated.hash;
              effectiveSalt = migrated.salt;
            }
          }

          // Cache hashed staff credentials locally so offline logins work in 0ms without storing plaintext password!
          const loginAdminCipher = await encryptStaffPasswordForAdmin(cleanPass, shopId);
          const cachedStaffObj: StaffAccount = {
            id: staffData.staff_id || `staff-${cleanSuffix}`,
            username: staffData.username || canonicalKey.toUpperCase(),
            passwordHash: effectiveHash,
            passwordSalt: effectiveSalt,
            passwordCipher: loginAdminCipher || undefined,
            role: staffData.role || 'cashier',
            name: staffData.name || cleanSuffix,
            phone: staffData.phone || '',
            shop_id: shopId,
            is_active: true,
            created_at: staffData.created_at || new Date().toISOString(),
            created_by: staffData.created_by || 'Admin'
          };
          persistHashedStaffLocally(shopId, cachedStaffObj);

          // Immediately backfill passwordCipher to Firestore shops/{shopId}/staff_accounts so Admin can view it on any device
          if (loginAdminCipher && (typeof navigator === 'undefined' || navigator.onLine)) {
            const cleanCloudStaff = sanitizeForFirestore({ ...cachedStaffObj });
            delete cleanCloudStaff.password;
            setDoc(
              doc(db, 'shops', shopId, 'staff_accounts', cachedStaffObj.id),
              cleanCloudStaff
            ).catch(() => {});
          }

          const userObj: User = {
            username: staffData.username,
            name: staffData.name,
            role: staffData.role,
            isGoogleUser: false,
            shopId: shopId,
            shopName: shopName
          };

          hydrateShopDataFromLocal(shopId);
          setCurrentUser(userObj);
          localStorage.setItem('taj_pos_user', JSON.stringify(userObj));
          return { success: true };
        }
      } catch (e) {
        console.warn('Firestore staff_directory lookup error:', e);
      }
    }

    if (localMatched) {
      recordOfflineAuthAttempt(canonicalKey, false);
      return { success: false, error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔' };
    }

    recordOfflineAuthAttempt(canonicalKey, false);
    return {
      success: false,
      error: 'اکاؤنٹ نہیں ملا یا یوزر نیم غلط ہے۔ برائے مہربانی درست یوزر نیم اور پاس ورڈ درج کریں۔'
    };
  };

  const logout = () => {
    signOut(auth).catch(() => {});
    signOutFromDriveVault().catch(() => {});
    hydratedShopIdRef.current = undefined;
    setCurrentUser(null);
    setCurrentShop(null);
    setStaffAccounts([]);
    setDailyTransactions([]);
    setBackCashTransactions([]);
    setWholesalers([]);
    setCustomers([]);
    setEasyloadRecords({});
    setBottleItems([]);
    setStockTransactions([]);
    setEditHistory([]);
    setDeletedHistory([]);
    setCart([]);
    setIsDemoMode(false);
    setIsSuperAdminDemoEditor(false);
    setIsSuperAdminSupportMode(false);
    setSuperAdminSupportEditModeState(false);
    isSuperAdminSupportModeRef.current = false;
    superAdminSupportEditModeRef.current = false;
    setMustChangePassword(false);
    persistSealedUserSession(null);
    superAdminService.logoutSession();
    localStorage.removeItem('taj_pos_shop');
    localStorage.removeItem('taj_pos_is_demo');
    localStorage.removeItem('taj_pos_session_token');
    localStorage.removeItem('taj_pos_must_change_password');
    localStorage.removeItem('taj_pos_password_reset_mode');
    try {
      sessionStorage.removeItem('taj_pos_demo_editor_mode');
      sessionStorage.removeItem('taj_pos_saved_superadmin_user');
      sessionStorage.removeItem('taj_pos_saved_superadmin_shop');
      sessionStorage.removeItem('taj_pos_support_mode');
      sessionStorage.removeItem('taj_pos_support_saved_user');
      sessionStorage.removeItem('taj_pos_support_saved_shop');
      sessionStorage.removeItem('taj_pos_google_redirecting');
      sessionStorage.removeItem('taj_pos_google_password_reset');
      sessionStorage.removeItem('taj_pos_google_reset_email');
    } catch {}
  };

  // Smart 5-Minute Username Availability Cache:
  // Prevents duplicate Firestore `staff_directory` reads during live typing AND skips the redundant
  // cloud check on Submit when the exact username was already verified moments ago!
  const staffUsernameCacheRef = useRef<
    Map<string, { available: boolean; checkedAt: number; shopId?: string; staffId?: string }>
  >(new Map());
  const USERNAME_CACHE_TTL_MS = 5 * 60 * 1000;

  const findLocalDuplicateStaff = (cleanKey: string, excludeStaffId?: string): StaffAccount | undefined => {
    const inState = staffAccounts.find(a => a.username.toLowerCase() === cleanKey && a.id !== excludeStaffId);
    if (inState) return inState;
    try {
      const globalRaw = localStorage.getItem('taj_pos_staff_accounts');
      if (globalRaw) {
        const parsed = JSON.parse(globalRaw);
        if (Array.isArray(parsed)) {
          const inGlobal = parsed.find(
            (a: any) => a && typeof a.username === 'string' && a.username.toLowerCase() === cleanKey && a.id !== excludeStaffId
          );
          if (inGlobal) return inGlobal as StaffAccount;
        }
      }
    } catch {}
    return undefined;
  };

  const checkUsernameAvailability = async (
    rawUsername: string,
    excludeStaffId?: string
  ): Promise<{ available: boolean; reason?: string; suggested?: string }> => {
    const clean = rawUsername.trim().replace(/^nh[-_]?/i, '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!clean || clean.length < 2) {
      return { available: false, reason: 'Username must have at least 2 characters after NH-' };
    }
    const full = `NH-${clean}`;
    const cleanKey = full.toLowerCase();

    // 1. FAST Local uniqueness check across current shop & cached localStorage (0ms, 0 Firestore Reads!)
    const localDup = findLocalDuplicateStaff(cleanKey, excludeStaffId);
    if (localDup) {
      const suggested = `NH-${clean}${Math.floor(10 + Math.random() * 90)}`;
      return { available: false, reason: `Username "${full}" is already in use locally.`, suggested };
    }

    // 2. Smart 5-Minute In-Memory Cache check (0ms, 0 Firestore Reads for repeated/re-typed checks!)
    const cached = staffUsernameCacheRef.current.get(cleanKey);
    if (cached && Date.now() - cached.checkedAt < USERNAME_CACHE_TTL_MS) {
      if (cached.available) {
        return { available: true };
      }
      if (!excludeStaffId || cached.staffId !== excludeStaffId) {
        const suggested = `NH-${clean}${Math.floor(100 + Math.random() * 900)}`;
        return { available: false, reason: `Username "${full}" is already taken.`, suggested };
      }
      return { available: true };
    }

    // 3. Single Global Firestore uniqueness check with 1.5s timeout (cached immediately for 5 minutes!)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const queryPromise = getDoc(doc(db, 'staff_directory', cleanKey));
        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
        const dirDoc = await Promise.race([queryPromise, timeoutPromise]);

        if (dirDoc) {
          if (dirDoc.exists()) {
            const data = dirDoc.data() as any;
            staffUsernameCacheRef.current.set(cleanKey, {
              available: false,
              checkedAt: Date.now(),
              shopId: data.shop_id,
              staffId: data.staff_id
            });
            if (!excludeStaffId || data.staff_id !== excludeStaffId) {
              const suggested = `NH-${clean}${Math.floor(100 + Math.random() * 900)}`;
              return { available: false, reason: `Username "${full}" is already taken.`, suggested };
            }
          } else {
            staffUsernameCacheRef.current.set(cleanKey, {
              available: true,
              checkedAt: Date.now()
            });
          }
        }
      } catch (e) {
        console.warn('Live username check note:', e);
      }
    }

    return { available: true };
  };

  const addStaffAccount = async (
    accountData: Omit<StaffAccount, 'id' | 'created_at' | 'created_by'>
  ): Promise<{ success: boolean; error?: string }> => {
    // 0. Strict Online Check: Staff & User can only be created while online
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        error: 'You are currently offline. Please connect to the internet first to verify username uniqueness and create staff accounts.'
      };
    }

    if (!assertSupportWriteAllowed()) {
      return {
        success: false,
        error: '🔒 View-Only Mode Active — Staff add karne ke liye upar se "Changes: ON" karein.'
      };
    }

    if (!currentShopId) {
      return {
        success: false,
        error: 'Please sign in with your Google account as store owner first.'
      };
    }

    const isStoreAdmin = Boolean(currentUser?.isGoogleUser || currentUser?.role === 'admin' || currentUser?.role === 'super_admin');
    if (!isStoreAdmin) {
      return {
        success: false,
        error: 'صرف دکان کے اصل ایڈمن / مالک کو نیا اسٹاف بنانے کی اجازت ہے۔ کوئی بھی اسٹاف اکاؤنٹ نیا اسٹاف نہیں بنا سکتا۔'
      };
    }

    const platformPerms = superAdminService.getModuleControlConfig().featurePermissions;
    const isMasterSuperAdmin = Boolean(
      currentUser?.role === 'super_admin' &&
      superAdminService.isMasterAdminEmail(currentUser?.email)
    );
    if (platformPerms.allowStaffCreation === false && !isMasterSuperAdmin) {
      return {
        success: false,
        error: 'نیا اسٹاف اکاؤنٹ بنانے کی سہولت عارضی طور پر سپر ایڈمن کی جانب سے لاک (Locked) ہے۔'
      };
    }

    // 0B. Package-Wise Max Staff / Users Limit Enforcement (Free: 0, Basic: 5, Pro: 20 — customizable by Super Admin)
    const effectiveSyncPolicy = superAdminService.getShopEffectiveSyncPolicy(currentShopId);
    if (!isMasterSuperAdmin && staffAccounts.length >= effectiveSyncPolicy.maxStaffUsers) {
      return {
        success: false,
        error:
          effectiveSyncPolicy.maxStaffUsers === 0
            ? `آپ کے ${effectiveSyncPolicy.packageLabel} میں اسٹاف یوزر بنانے کی لمٹ 0 ہے۔ مزید اسٹاف شامل کرنے کیلئے اپنا پیکج اپگریڈ کریں یا سپر ایڈمن سے رابطہ کریں۔`
            : `آپ کے ${effectiveSyncPolicy.packageLabel} کی اسٹاف یوزرز لمٹ (${staffAccounts.length}/${effectiveSyncPolicy.maxStaffUsers}) مکمل ہو چکی ہے۔ مزید اسٹاف بنانے کیلئے اپنا پیکج اپگریڈ کریں یا سپر ایڈمن سے لمٹ بڑھوائیں۔`
      };
    }

    // 1. Password check: Honors Super Admin Strong Password policy (6+ chars when ON, 4+ chars when OFF)
    const minPassLen = platformPerms.requireStrongPasswords !== false ? 6 : 4;
    if (!accountData.password || accountData.password.trim().length < minPassLen) {
      return {
        success: false,
        error: `پاس ورڈ کم از کم ${minPassLen} ہندسوں یا حروف کا ہونا لازمی ہے (Password must be at least ${minPassLen} characters)`
      };
    }

    // 2. Format username: Enforce NH- prefix
    const rawUser = accountData.username.trim().replace(/\s+/g, '');
    if (!rawUser) {
      return { success: false, error: 'برائے مہربانی یوزر نیم درج کریں۔' };
    }

    const finalUsername = formatNHUsername(rawUser);
    const suffix = finalUsername.slice(3).trim();
    if (!suffix || suffix.length < 2) {
      return {
        success: false,
        error: 'یوزر نیم میں NH- کے بعد کم از کم 2 حروف یا ہندسے لکھنا ضروری ہیں (مثلاً: NH-ali یا NH-01)'
      };
    }

    const cleanKey = finalUsername.toLowerCase();

    // 3. Fast Local uniqueness check (0 Firestore Reads!)
    if (findLocalDuplicateStaff(cleanKey)) {
      const suggested = `${finalUsername}${Math.floor(10 + Math.random() * 90)}`;
      return {
        success: false,
        error: `یہ یوزر نیم (${finalUsername}) پہلے سے اس دکان میں موجود ہے! برائے مہربانی کوئی دوسرا منفرد یوزر نیم منتخب کریں (تجویز: ${suggested})۔`
      };
    }

    // 4. Smart Cached Global Uniqueness Check:
    // If `checkUsernameAvailability` ALREADY verified this username within the last 5 minutes,
    // SKIP the duplicate Firestore `getDoc(staff_directory)` read completely (Saves 1 Read per signup)!
    const cachedCheck = staffUsernameCacheRef.current.get(cleanKey);
    const hasFreshCache = Boolean(cachedCheck && Date.now() - cachedCheck.checkedAt < USERNAME_CACHE_TTL_MS);

    if (hasFreshCache && cachedCheck && !cachedCheck.available && cachedCheck.shopId !== currentShopId) {
      const suggested = `${finalUsername}${Math.floor(100 + Math.random() * 900)}`;
      return {
        success: false,
        error: `Username "${finalUsername}" is already taken in the system! Each username must be unique (Suggestion: ${suggested}).`
      };
    }

    if (!hasFreshCache) {
      try {
        const checkPromise = getDoc(doc(db, 'staff_directory', cleanKey));
        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500));
        const dirDoc = await Promise.race([checkPromise, timeoutPromise]);

        if (dirDoc && dirDoc.exists()) {
          const dirData = dirDoc.data() as any;
          staffUsernameCacheRef.current.set(cleanKey, {
            available: false,
            checkedAt: Date.now(),
            shopId: dirData.shop_id,
            staffId: dirData.staff_id
          });
          if (dirData.shop_id !== currentShopId) {
            const suggested = `${finalUsername}${Math.floor(100 + Math.random() * 900)}`;
            return {
              success: false,
              error: `Username "${finalUsername}" is already taken in the system! Each username must be unique (Suggestion: ${suggested}).`
            };
          }
        }
      } catch (netErr) {
        console.warn('Global username check note:', netErr);
      }
    }

    // Hash staff password with 120,000-iteration PBKDF2-SHA256 + random salt (NEVER store plaintext!)
    const rawStaffPass = (accountData.password || '').trim();
    const hashRes = await authApi.hashPassword(rawStaffPass, { minLength: minPassLen });
    if (!hashRes.success || !hashRes.hash || !hashRes.salt) {
      return {
        success: false,
        error: hashRes.error || 'پاس ورڈ کو انکرپٹ کرنے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔'
      };
    }

    const nowIso = new Date().toISOString();
    const adminPasswordCipher = await encryptStaffPasswordForAdmin(rawStaffPass, currentShopId);
    const newStaff: StaffAccount = {
      id: `staff-${Date.now()}`,
      shop_id: currentShopId,
      username: finalUsername,
      passwordHash: hashRes.hash,
      passwordSalt: hashRes.salt,
      passwordCipher: adminPasswordCipher || undefined,
      name: accountData.name.trim(),
      role: accountData.role,
      phone: accountData.phone?.trim() || undefined,
      created_at: nowIso,
      created_by: currentUser?.email || currentUser?.username || 'Admin',
      is_active: true
    };
    triggerMutationLoader('add', 'نیا اسٹاف اکاؤنٹ شامل کیا جا رہا ہے...', 'Creating Staff Account...');
    const delayMs = superAdminService.getDataUpdateDelayMs();
    if (delayMs > 0) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }

    // Mark username as taken in local smart cache immediately
    staffUsernameCacheRef.current.set(cleanKey, {
      available: false,
      checkedAt: Date.now(),
      shopId: currentShopId,
      staffId: newStaff.id
    });

    setStaffAccounts(prev => [newStaff, ...prev]);

    if (isDemoMode || currentShopId === 'demo_shop_shared') {
      return { success: true };
    }

    // Save in shop subcollection (strictly hashed, zero plaintext password!)
    saveDocToShop('staff_accounts', newStaff.id, newStaff);

    // Also persist hashed staff credentials in global local staff storage for instant offline login
    try {
      const existingGlobal = JSON.parse(localStorage.getItem('taj_pos_staff_accounts') || '[]');
      if (Array.isArray(existingGlobal)) {
        const filtered = existingGlobal.filter(e => e.id !== newStaff.id);
        filtered.push(newStaff);
        localStorage.setItem('taj_pos_staff_accounts', JSON.stringify(filtered));
      }
    } catch {}

    // Save strictly hashed credentials in global staff_directory (ZERO plaintext password!)
    // AND immediately sync staff_accounts (with AES-256-GCM passwordCipher) to Firestore so Admin can view on any device
    try {
      const cleanShopStaffDoc = sanitizeForFirestore({ ...newStaff });
      delete cleanShopStaffDoc.password;
      const savePromise = Promise.allSettled([
        setDoc(doc(db, 'staff_directory', cleanKey), sanitizeForFirestore({
          username: finalUsername,
          password_hash: hashRes.hash,
          password_salt: hashRes.salt,
          shop_id: currentShopId,
          staff_id: newStaff.id,
          role: accountData.role,
          name: accountData.name.trim(),
          phone: accountData.phone?.trim() || null,
          is_active: true,
          created_at: nowIso,
          created_by: currentUser?.email || currentUser?.username || 'Admin'
        })),
        setDoc(doc(db, 'shops', currentShopId, 'staff_accounts', newStaff.id), cleanShopStaffDoc)
      ]);
      await Promise.race([savePromise, new Promise((resolve) => setTimeout(resolve, 2500))]);
    } catch (err) {
      console.warn('staff_directory sync note:', err);
    }

    return { success: true };
  };

  const updateStaffAccount = async (
    updated: StaffAccount
  ): Promise<{ success: boolean; error?: string }> => {
    if (!assertSupportWriteAllowed()) {
      return {
        success: false,
        error: '🔒 View-Only Mode Active — Staff edit karne ke liye upar se "Changes: ON" karein.'
      };
    }
    // 0. Strict Online Check
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        error: 'You are currently offline. Please connect to the internet first to update staff accounts.'
      };
    }

    const isStoreAdmin = Boolean(currentUser?.isGoogleUser || currentUser?.role === 'admin' || currentUser?.role === 'super_admin');
    if (!isStoreAdmin) {
      return {
        success: false,
        error: 'صرف دکان کے اصل ایڈمن / مالک کو اسٹاف اکاؤنٹ تبدیل کرنے کی اجازت ہے۔'
      };
    }

    // 1. Password check if a NEW password is provided (blank preserves existing salted hash)
    const platformPerms = superAdminService.getModuleControlConfig().featurePermissions;
    const minPassLen = platformPerms.requireStrongPasswords !== false ? 6 : 4;
    const incomingNewPass = (updated.password || '').trim();
    if (incomingNewPass.length > 0 && incomingNewPass.length < minPassLen) {
      return {
        success: false,
        error: `پاس ورڈ کم از کم ${minPassLen} ہندسوں یا حروف کا ہونا لازمی ہے (Password must be at least ${minPassLen} characters)`
      };
    }

    const oldAccount = staffAccounts.find(a => a.id === updated.id);
    const finalUsername = formatNHUsername(updated.username || oldAccount?.username || '');
    const cleanKey = finalUsername.toLowerCase();
    const oldKey = oldAccount ? oldAccount.username.toLowerCase() : '';

    // Resolve salted PBKDF2 hash/salt & Shop-Admin-only AES-256-GCM cipher
    const effectiveShopId = updated.shop_id || oldAccount?.shop_id || currentShopId;
    let nextPasswordHash = updated.passwordHash || oldAccount?.passwordHash;
    let nextPasswordSalt = updated.passwordSalt || oldAccount?.passwordSalt;
    let nextPasswordCipher =
      updated.passwordCipher ||
      oldAccount?.passwordCipher ||
      (oldAccount as any)?.password_cipher;

    if (incomingNewPass.length > 0) {
      const hashRes = await authApi.hashPassword(incomingNewPass, { minLength: minPassLen });
      if (!hashRes.success || !hashRes.hash || !hashRes.salt) {
        return {
          success: false,
          error: hashRes.error || 'پاس ورڈ کو انکرپٹ کرنے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔'
        };
      }
      nextPasswordHash = hashRes.hash;
      nextPasswordSalt = hashRes.salt;
      nextPasswordCipher = await encryptStaffPasswordForAdmin(incomingNewPass, effectiveShopId);
    } else if ((!nextPasswordHash || !nextPasswordSalt) && oldAccount?.password) {
      const migratedRes = await authApi.hashPassword(oldAccount.password.trim(), { minLength: 4 });
      if (migratedRes.success && migratedRes.hash && migratedRes.salt) {
        nextPasswordHash = migratedRes.hash;
        nextPasswordSalt = migratedRes.salt;
      }
      if (!nextPasswordCipher) {
        nextPasswordCipher = await encryptStaffPasswordForAdmin(oldAccount.password.trim(), effectiveShopId);
      }
    }

    if (!nextPasswordHash || !nextPasswordSalt) {
      return {
        success: false,
        error: 'اس اکاؤنٹ کا پاس ورڈ سیٹ نہیں ہے۔ برائے مہربانی نیا پاس ورڈ درج کریں۔'
      };
    }

    // If username changed, check uniqueness (with Smart 5-Minute Cache to skip duplicate Firestore Read!)
    if (oldKey && oldKey !== cleanKey) {
      if (findLocalDuplicateStaff(cleanKey, updated.id)) {
        return {
          success: false,
          error: `یہ یوزر نیم (${finalUsername}) پہلے سے موجود ہے۔ مختلف منتخب کریں۔`
        };
      }

      const cachedCheck = staffUsernameCacheRef.current.get(cleanKey);
      const hasFreshCache = Boolean(cachedCheck && Date.now() - cachedCheck.checkedAt < USERNAME_CACHE_TTL_MS);

      if (hasFreshCache && cachedCheck && !cachedCheck.available) {
        if (cachedCheck.shopId !== currentShopId || cachedCheck.staffId !== updated.id) {
          return {
            success: false,
            error: `یہ یوزر نیم "${finalUsername}" پہلے سے کسی دوسرے صارف کے پاس موجود ہے۔`
          };
        }
      } else if (!hasFreshCache) {
        try {
          const checkPromise = getDoc(doc(db, 'staff_directory', cleanKey));
          const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500));
          const dirDoc = await Promise.race([checkPromise, timeoutPromise]);
          if (dirDoc && dirDoc.exists()) {
            const dirData = dirDoc.data() as any;
            staffUsernameCacheRef.current.set(cleanKey, {
              available: false,
              checkedAt: Date.now(),
              shopId: dirData.shop_id,
              staffId: dirData.staff_id
            });
            if (dirData.shop_id !== currentShopId || dirData.staff_id !== updated.id) {
              return {
                success: false,
                error: `یہ یوزر نیم "${finalUsername}" پہلے سے کسی دوسرے صارف کے پاس موجود ہے۔`
              };
            }
          }
        } catch (e) {}
      }

      // Free old username in cache and delete old doc from staff_directory
      staffUsernameCacheRef.current.set(oldKey, { available: true, checkedAt: Date.now() });
      deleteDoc(doc(db, 'staff_directory', oldKey)).catch(() => {});
    }

    const merged: StaffAccount = {
      id: updated.id,
      shop_id: effectiveShopId,
      username: finalUsername,
      passwordHash: nextPasswordHash,
      passwordSalt: nextPasswordSalt,
      passwordCipher: nextPasswordCipher || undefined,
      name: updated.name.trim(),
      role: updated.role,
      phone: updated.phone?.trim() || undefined,
      name_updated_date: updated.name_updated_date || oldAccount?.name_updated_date,
      created_at: updated.created_at || oldAccount?.created_at || new Date().toISOString(),
      created_by: updated.created_by || oldAccount?.created_by || 'Admin',
      is_active: updated.is_active
    };

    triggerMutationLoader('edit', 'اسٹاف اکاؤنٹ اپڈیٹ کیا جا رہا ہے...', 'Updating Staff Account...');
    const delayMs = superAdminService.getDataUpdateDelayMs();
    if (delayMs > 0) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }

    staffUsernameCacheRef.current.set(cleanKey, {
      available: false,
      checkedAt: Date.now(),
      shopId: merged.shop_id || currentShopId,
      staffId: merged.id
    });

    setStaffAccounts(prev => prev.map(a => a.id === updated.id ? merged : a));
    saveDocToShop('staff_accounts', updated.id, merged);

    try {
      const existingGlobal = JSON.parse(localStorage.getItem('taj_pos_staff_accounts') || '[]');
      if (Array.isArray(existingGlobal)) {
        const filtered = existingGlobal.filter((e: any) => e.id !== merged.id);
        filtered.push(merged);
        localStorage.setItem('taj_pos_staff_accounts', JSON.stringify(filtered));
      }
    } catch {}

    // Full-doc setDoc (no merge) permanently removes any legacy plaintext `password` field in Firestore
    // AND immediately persists AES-256-GCM passwordCipher to shops/{shopId}/staff_accounts!
    try {
      const cleanShopStaffDoc = sanitizeForFirestore({ ...merged });
      delete cleanShopStaffDoc.password;
      await Promise.allSettled([
        setDoc(doc(db, 'staff_directory', cleanKey), sanitizeForFirestore({
          username: finalUsername,
          password_hash: nextPasswordHash,
          password_salt: nextPasswordSalt,
          shop_id: merged.shop_id || currentShopId,
          staff_id: merged.id,
          role: merged.role,
          name: merged.name,
          phone: merged.phone || null,
          is_active: merged.is_active,
          created_at: merged.created_at,
          created_by: merged.created_by,
          updated_at: new Date().toISOString()
        })),
        ...(merged.shop_id || currentShopId
          ? [
              setDoc(
                doc(db, 'shops', String(merged.shop_id || currentShopId), 'staff_accounts', merged.id),
                cleanShopStaffDoc
              )
            ]
          : [])
      ]);
    } catch (err) {
      console.warn('staff_directory update note:', err);
    }

    return { success: true };
  };

  // Automatic Background Migration: Whenever a Store Admin is online and any legacy staff record
  // still carries a plaintext `password`, silently upgrade it to 120k PBKDF2-SHA256 & wipe plaintext!
  const migratedLegacyStaffIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const isStoreAdmin = Boolean(
      currentUser?.isGoogleUser || currentUser?.role === 'admin' || currentUser?.role === 'super_admin'
    );
    if (!isStoreAdmin || !currentShopId || isDemoMode) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const legacyRecords = staffAccounts.filter(
      acc =>
        acc &&
        acc.id &&
        acc.password &&
        (!acc.passwordHash || !acc.passwordSalt || Boolean(acc.password)) &&
        !migratedLegacyStaffIdsRef.current.has(acc.id)
    );
    if (legacyRecords.length === 0) return;

    legacyRecords.forEach(acc => migratedLegacyStaffIdsRef.current.add(acc.id));

    void (async () => {
      const upgradedMap = new Map<string, StaffAccount>();
      for (const acc of legacyRecords) {
        try {
          let hash = acc.passwordHash;
          let salt = acc.passwordSalt;
          let cipher = acc.passwordCipher || (acc as any).password_cipher;
          if ((!hash || !salt) && acc.password) {
            const hashRes = await authApi.hashPassword(acc.password.trim(), { minLength: 4 });
            if (hashRes.success && hashRes.hash && hashRes.salt) {
              hash = hashRes.hash;
              salt = hashRes.salt;
            }
          }
          if (!cipher && acc.password) {
            cipher = await encryptStaffPasswordForAdmin(acc.password.trim(), acc.shop_id || currentShopId);
          }
          if (!hash || !salt) continue;

          const finalUsername = formatNHUsername(acc.username);
          const cleanKey = finalUsername.toLowerCase();
          const cleanAcc: StaffAccount = {
            id: acc.id,
            shop_id: acc.shop_id || currentShopId,
            username: finalUsername,
            passwordHash: hash,
            passwordSalt: salt,
            passwordCipher: cipher || undefined,
            name: acc.name,
            role: acc.role,
            phone: acc.phone,
            name_updated_date: acc.name_updated_date,
            created_at: acc.created_at || new Date().toISOString(),
            created_by: acc.created_by || 'Admin',
            is_active: acc.is_active !== false
          };
          upgradedMap.set(acc.id, cleanAcc);

          await Promise.allSettled([
            setDoc(doc(db, 'staff_directory', cleanKey), sanitizeForFirestore({
              username: finalUsername,
              password_hash: hash,
              password_salt: salt,
              shop_id: cleanAcc.shop_id || currentShopId,
              staff_id: cleanAcc.id,
              role: cleanAcc.role,
              name: cleanAcc.name,
              phone: cleanAcc.phone || null,
              is_active: cleanAcc.is_active,
              created_at: cleanAcc.created_at,
              created_by: cleanAcc.created_by,
              updated_at: new Date().toISOString()
            })),
            setDoc(doc(db, 'shops', currentShopId, 'staff_accounts', cleanAcc.id), sanitizeForFirestore(cleanAcc))
          ]);
        } catch {}
      }

      if (upgradedMap.size > 0) {
        setStaffAccounts(prev => prev.map(a => upgradedMap.get(a.id) || a));
        try {
          const existingGlobal = JSON.parse(localStorage.getItem('taj_pos_staff_accounts') || '[]');
          if (Array.isArray(existingGlobal)) {
            const nextGlobal = existingGlobal.map((e: any) => (e?.id && upgradedMap.get(e.id)) || e);
            localStorage.setItem('taj_pos_staff_accounts', JSON.stringify(nextGlobal));
          }
        } catch {}
      }
    })();
  }, [staffAccounts, currentShopId, currentUser, isDemoMode]);

  const deleteStaffAccount = (id: string) => {
    if (!assertSupportWriteAllowed()) return;
    const isStoreAdmin = Boolean(currentUser?.isGoogleUser || currentUser?.role === 'admin' || currentUser?.role === 'super_admin');
    if (!isStoreAdmin) return;

    const staff = staffAccounts.find(s => s.id === id);
    scheduleDataMutation(
      'delete',
      'اسٹاف اکاؤنٹ حذف کیا جا رہا ہے...',
      'Deleting Staff Account...',
      () => {
        setStaffAccounts(prev => prev.filter(a => a.id !== id));
        if (isDemoMode || currentShopId === 'demo_shop_shared') {
          return;
        }
        if (staff && currentShopId) {
          archivePermanentDeleteEntry({
            shopId: currentShopId,
            shopName: currentShop?.shop_name || currentUser?.shopName || 'Shop',
            ownerName: currentShop?.owner_name || '',
            ownerEmail: currentShop?.owner_email || currentUser?.email || '',
            originalId: staff.id,
            source: 'staff_account',
            type: 'staff_delete',
            amount: 0,
            note: `Staff Account: ${staff.name} (@${staff.username}) — Role: ${staff.role}`,
            transactionDate: getTodayDateString(),
            originallyDeletedBy: currentUser?.name || currentUser?.username || 'admin',
            originallyDeletedAt: new Date().toISOString(),
            permanentlyDeletedBy: currentUser?.name || currentUser?.username || 'admin',
            permanentlyDeletedByRole: currentUser?.role || 'admin',
            extraFields: {
              username: staff.username,
              staff_role: staff.role,
              phone: staff.phone || ''
            }
          });
        }
        deleteDocFromShop('staff_accounts', id);
        try {
          const existingGlobal = JSON.parse(localStorage.getItem('taj_pos_staff_accounts') || '[]');
          if (Array.isArray(existingGlobal)) {
            localStorage.setItem('taj_pos_staff_accounts', JSON.stringify(existingGlobal.filter((e: any) => e.id !== id)));
          }
        } catch {}
        if (staff?.username) {
          const cleanKey = staff.username.toLowerCase();
          staffUsernameCacheRef.current.set(cleanKey, { available: true, checkedAt: Date.now() });
          // Single targeted deleteDoc (saves 50% deletes compared to blind dual deletes)
          deleteDoc(doc(db, 'staff_directory', cleanKey)).catch(() => {});
        }
      }
    );
  };

  // Clean Zero Store vs Demo Store
  const resetToCleanZeroData = () => {
    if (!assertSupportWriteAllowed()) return;
    setDailyTransactions([]);
    setBackCashTransactions([]);
    setWholesalers([]);
    setCustomers([]);
    setEasyloadRecords({});
    setEasyloadCommissionConfig(createDefaultEasyloadCommissionConfig());
    setBottleItems([]);
    setStockTransactions([]);
    setEditHistory([]);
    setDeletedHistory([]);
    setIsCleanStore(true);
    localStorage.setItem('taj_pos_is_clean_store', 'true');
    localStorage.setItem('taj_pos_daily_tx', JSON.stringify([]));
    localStorage.setItem('taj_pos_back_tx', JSON.stringify([]));
    localStorage.setItem('taj_pos_wholesalers', JSON.stringify([]));
    localStorage.setItem('taj_pos_customers', JSON.stringify([]));
    localStorage.setItem('taj_pos_easyload', JSON.stringify({}));
    localStorage.setItem('taj_pos_bottles', JSON.stringify([]));
    localStorage.setItem('taj_pos_stock_tx', JSON.stringify([]));
    localStorage.setItem('taj_pos_edit_history', JSON.stringify([]));
    localStorage.setItem('taj_pos_deleted_history', JSON.stringify([]));
    if (currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_daily_tx`, JSON.stringify([]));
      localStorage.setItem(`taj_pos_${currentShopId}_back_tx`, JSON.stringify([]));
      localStorage.setItem(`taj_pos_${currentShopId}_wholesalers`, JSON.stringify([]));
      localStorage.setItem(`taj_pos_${currentShopId}_customers`, JSON.stringify([]));
      localStorage.setItem(`taj_pos_${currentShopId}_easyload`, JSON.stringify({}));
      localStorage.removeItem(`taj_pos_${currentShopId}_easyload_commissions`);
      localStorage.removeItem(`taj_pos_pending_easyload_comm_${currentShopId}`);
      localStorage.setItem(`taj_pos_${currentShopId}_bottles`, JSON.stringify([]));
      localStorage.setItem(`taj_pos_${currentShopId}_stock_tx`, JSON.stringify([]));
      localStorage.setItem(`taj_pos_${currentShopId}_edit_history`, JSON.stringify([]));
      localStorage.setItem(`taj_pos_${currentShopId}_deleted_history`, JSON.stringify([]));
    }
  };

  const loadDemoSampleData = () => {
    if (!assertSupportWriteAllowed()) return;
    setDailyTransactions(initialDailyTransactions);
    setBackCashTransactions(initialBackCashTransactions);
    setWholesalers(initialWholesalers);
    setCustomers(initialCustomers);
    setEasyloadRecords(initialEasyloadRecords);
    setBottleItems(initialBottleItems);
    setStockTransactions(initialStockTransactions);
    setIsCleanStore(false);
    localStorage.setItem('taj_pos_is_clean_store', 'false');
    localStorage.setItem('taj_pos_daily_tx', JSON.stringify(initialDailyTransactions));
    localStorage.setItem('taj_pos_back_tx', JSON.stringify(initialBackCashTransactions));
    localStorage.setItem('taj_pos_wholesalers', JSON.stringify(initialWholesalers));
    localStorage.setItem('taj_pos_customers', JSON.stringify(initialCustomers));
    localStorage.setItem('taj_pos_easyload', JSON.stringify(initialEasyloadRecords));
    localStorage.setItem('taj_pos_bottles', JSON.stringify(initialBottleItems));
    localStorage.setItem('taj_pos_stock_tx', JSON.stringify(initialStockTransactions));
    if (currentShopId) {
      localStorage.setItem(`taj_pos_${currentShopId}_daily_tx`, JSON.stringify(initialDailyTransactions));
      localStorage.setItem(`taj_pos_${currentShopId}_back_tx`, JSON.stringify(initialBackCashTransactions));
      localStorage.setItem(`taj_pos_${currentShopId}_wholesalers`, JSON.stringify(initialWholesalers));
      localStorage.setItem(`taj_pos_${currentShopId}_customers`, JSON.stringify(initialCustomers));
      localStorage.setItem(`taj_pos_${currentShopId}_easyload`, JSON.stringify(initialEasyloadRecords));
      localStorage.setItem(`taj_pos_${currentShopId}_bottles`, JSON.stringify(initialBottleItems));
      localStorage.setItem(`taj_pos_${currentShopId}_stock_tx`, JSON.stringify(initialStockTransactions));
    }
  };

  const applyDemoPayloadToState = useCallback((payload: DemoTemplatePayload, resetMinutes?: number) => {
    const mins = Math.max(1, Math.min(240, Math.round(Number(resetMinutes) || DEFAULT_DEMO_RESET_MINUTES)));
    hydratedShopIdRef.current = 'demo_shop_shared';
    setDailyTransactions(payload.daily || []);
    setBackCashTransactions(payload.backCash || []);
    setWholesalers(payload.wholesalers || []);
    setCustomers(payload.customers || []);
    setEasyloadRecords(payload.easyload || {});
    setBottleItems(payload.bottles || []);
    setStockTransactions(payload.stockTx || []);
    setStaffAccounts([]);
    setEditHistory([]);
    setDeletedHistory([]);
    setCart([]);
    setDemoResetIntervalMinutes(mins);

    try {
      localStorage.setItem('taj_pos_demo_shop_shared_daily_tx', JSON.stringify(payload.daily || []));
      localStorage.setItem('taj_pos_demo_shop_shared_back_tx', JSON.stringify(payload.backCash || []));
      localStorage.setItem('taj_pos_demo_shop_shared_wholesalers', JSON.stringify(payload.wholesalers || []));
      localStorage.setItem('taj_pos_demo_shop_shared_customers', JSON.stringify(payload.customers || []));
      localStorage.setItem('taj_pos_demo_shop_shared_easyload', JSON.stringify(payload.easyload || {}));
      localStorage.setItem('taj_pos_demo_shop_shared_bottles', JSON.stringify(payload.bottles || []));
      localStorage.setItem('taj_pos_demo_shop_shared_stock_tx', JSON.stringify(payload.stockTx || []));
      localStorage.setItem('taj_pos_demo_shop_shared_staff_accounts', JSON.stringify([]));
    } catch {}
  }, []);

  const buildDemoSessionObjects = (isEditor: boolean) => {
    const demoUser: User = {
      username: isEditor ? 'super_admin_demo_editor' : 'demo_store',
      name: isEditor ? 'Super Admin (Demo Editor)' : 'تاج ڈیمو سپر سٹور (Demo)',
      email: isEditor ? (currentUser?.email || auth.currentUser?.email || 'demo@tajpos.com') : 'demo@tajpos.com',
      role: isEditor ? 'super_admin' : 'admin',
      isDemo: true,
      shopId: 'demo_shop_shared',
      shopName: 'تاج ڈیمو سپر سٹور'
    };

    const demoShop: ShopProfile = {
      id: 'demo_shop_shared',
      shop_name: 'تاج ڈیمو سپر سٹور',
      owner_name: isEditor ? 'Super Admin Demo Editor' : 'ڈیمو ایڈمن (Demo Admin)',
      owner_email: 'demo@tajpos.com',
      owner_uid: 'demo_shop_shared',
      phone: '0300-1234567',
      address: 'مین مارکیٹ، لاہور',
      created_at: new Date().toISOString()
    };

    return { demoUser, demoShop };
  };

  const loginDemoStore = () => {
    try {
      sessionStorage.removeItem('taj_pos_demo_editor_mode');
      sessionStorage.removeItem('taj_pos_saved_superadmin_user');
      sessionStorage.removeItem('taj_pos_saved_superadmin_shop');
    } catch {}

    const { demoUser, demoShop } = buildDemoSessionObjects(false);
    const localCached = getLocalCachedDemoTemplate();
    const totalSec = (localCached.meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES) * 60;

    setIsSuperAdminDemoEditor(false);
    setCurrentUser(demoUser);
    setCurrentShop(demoShop);
    setIsDemoMode(true);
    setIsCleanStore(false);
    setIsNewShopSetupRequired(false);
    setFilterDate(getTodayDateString());
    setActiveView('dashboard');

    localStorage.setItem('taj_pos_user', JSON.stringify(demoUser));
    localStorage.setItem('taj_pos_shop', JSON.stringify(demoShop));
    localStorage.setItem('taj_pos_is_demo', 'true');
    localStorage.setItem('taj_pos_demo_last_reset', String(Date.now()));

    applyDemoPayloadToState(localCached.data, localCached.meta.resetIntervalMinutes);
    setDemoTimeLeft(totalSec);

    // Fetch Super Admin's published Cloud Demo Template at most ONCE per browser session (1 single read, 0 Netlify calls).
    // All subsequent demo usage, edits, manual resets, and 30m auto-resets run 100% locally with ZERO cloud/Netlify usage!
    let alreadyFetchedInSession = false;
    try {
      alreadyFetchedInSession =
        sessionStorage.getItem('taj_pos_demo_cloud_fetched') === '1' &&
        localCached.source === 'local';
    } catch {}

    if (!alreadyFetchedInSession) {
      fetchCloudDemoTemplate({ rebaseToToday: true })
        .then(cloudRes => {
          try {
            sessionStorage.setItem('taj_pos_demo_cloud_fetched', '1');
          } catch {}
          if (localStorage.getItem('taj_pos_is_demo') !== 'true') return;
          if (cloudRes.source === 'cloud') {
            applyDemoPayloadToState(cloudRes.data, cloudRes.meta.resetIntervalMinutes);
            const freshSec = (cloudRes.meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES) * 60;
            localStorage.setItem('taj_pos_demo_last_reset', String(Date.now()));
            setDemoTimeLeft(freshSec);
          }
        })
        .catch(() => {});
    }
  };

  const enterSuperAdminDemoEditor = async () => {
    const isMaster =
      currentUser?.role === 'super_admin' ||
      superAdminService.isMasterAdminEmail(currentUser?.email) ||
      superAdminService.isMasterAdminEmail(auth.currentUser?.email);
    if (!isMaster) return;

    // Preserve Super Admin's real session in sessionStorage so returning never logs them out
    try {
      if (currentUser && !currentUser.isDemo) {
        sessionStorage.setItem('taj_pos_saved_superadmin_user', JSON.stringify(currentUser));
      }
      if (currentShop && currentShop.id !== 'demo_shop_shared') {
        sessionStorage.setItem('taj_pos_saved_superadmin_shop', JSON.stringify(currentShop));
      }
      sessionStorage.setItem('taj_pos_demo_editor_mode', 'true');
    } catch {}

    const { demoUser, demoShop } = buildDemoSessionObjects(true);
    setIsSuperAdminDemoEditor(true);
    setCurrentUser(demoUser);
    setCurrentShop(demoShop);
    setIsDemoMode(true);
    setIsCleanStore(false);
    setIsNewShopSetupRequired(false);
    setFilterDate(getTodayDateString());
    setActiveView('dashboard');

    localStorage.setItem('taj_pos_user', JSON.stringify(demoUser));
    localStorage.setItem('taj_pos_shop', JSON.stringify(demoShop));
    localStorage.setItem('taj_pos_is_demo', 'true');

    // Load cached first for instant open, then hydrate latest published cloud template
    const cached = getLocalCachedDemoTemplate();
    applyDemoPayloadToState(cached.data, cached.meta.resetIntervalMinutes);

    try {
      const cloudRes = await fetchCloudDemoTemplate({ rebaseToToday: true });
      if (cloudRes.source === 'cloud') {
        applyDemoPayloadToState(cloudRes.data, cloudRes.meta.resetIntervalMinutes);
      }
    } catch {}
  };

  const exitSuperAdminDemoEditor = () => {
    let restoredUser: User | null = null;
    let restoredShop: ShopProfile | null = null;
    try {
      const rawU = sessionStorage.getItem('taj_pos_saved_superadmin_user');
      const rawS = sessionStorage.getItem('taj_pos_saved_superadmin_shop');
      if (rawU) restoredUser = JSON.parse(rawU);
      if (rawS) restoredShop = JSON.parse(rawS);
      sessionStorage.removeItem('taj_pos_demo_editor_mode');
      sessionStorage.removeItem('taj_pos_saved_superadmin_user');
      sessionStorage.removeItem('taj_pos_saved_superadmin_shop');
    } catch {}

    setIsSuperAdminDemoEditor(false);
    setIsDemoMode(false);
    localStorage.removeItem('taj_pos_is_demo');

    if (restoredUser && restoredShop) {
      hydratedShopIdRef.current = undefined;
      setCurrentUser(restoredUser);
      setCurrentShop(restoredShop);
      localStorage.setItem('taj_pos_user', JSON.stringify(restoredUser));
      localStorage.setItem('taj_pos_shop', JSON.stringify(restoredShop));
      setActiveView('super_admin');
    } else {
      logout();
    }
  };

  // Super Admin Direct Store Entry (Read-Only by default; Changes strictly blocked until explicitly toggled ON)
  const enterStoreAsSuperAdmin = async (targetShop: {
    id: string;
    shop_name: string;
    owner_name?: string;
    owner_email?: string;
    phone?: string;
    province?: string;
    district?: string;
    city?: string;
    address?: string;
    created_at?: string;
    package_type?: 'free' | 'basic' | 'pro';
  }) => {
    const isMaster = Boolean(
      (currentUser?.role === 'super_admin' && superAdminService.isMasterAdminEmail(currentUser?.email)) ||
      superAdminService.isMasterAdminEmail(auth.currentUser?.email)
    );
    if (!isMaster || !targetShop?.id) {
      showAppAlert('🔒 Sirf verified Super Admin hi kisi store mein direct enter ho sakta hai.');
      return;
    }

    // Preserve Super Admin's real session ONLY if not already in support mode
    try {
      if (!isSuperAdminSupportModeRef.current) {
        if (currentUser && !currentUser.isDemo) {
          sessionStorage.setItem('taj_pos_support_saved_user', JSON.stringify(currentUser));
        }
        if (currentShop && currentShop.id !== 'demo_shop_shared') {
          sessionStorage.setItem('taj_pos_support_saved_shop', JSON.stringify(currentShop));
        }
      }
      sessionStorage.setItem('taj_pos_support_mode', 'true');
    } catch {}

    // Always start strictly in READ-ONLY mode (Edit Mode OFF)
    isSuperAdminSupportModeRef.current = true;
    superAdminSupportEditModeRef.current = false;
    setIsSuperAdminSupportMode(true);
    setSuperAdminSupportEditModeState(false);
    setIsDemoMode(false);
    setIsSuperAdminDemoEditor(false);
    setIsCleanStore(false);
    setIsNewShopSetupRequired(false);
    setMustChangePassword(false);
    setIsLoadingSupportStore(true);

    const masterEmail =
      currentUser?.email || auth.currentUser?.email || 'helpgoodforyouofficial@gmail.com';
    const supportUser: User = {
      username: currentUser?.username || 'super_admin',
      name: currentUser?.name || 'Super Admin',
      email: masterEmail,
      role: 'super_admin',
      isGoogleUser: true,
      shopId: targetShop.id,
      shopName: targetShop.shop_name
    };

    const supportShop: ShopProfile = {
      id: targetShop.id,
      shop_name: targetShop.shop_name,
      owner_name: targetShop.owner_name || 'Store Owner',
      owner_email: targetShop.owner_email || '',
      owner_uid: targetShop.id,
      phone: targetShop.phone,
      province: targetShop.province,
      district: targetShop.district,
      city: targetShop.city,
      address: targetShop.address,
      created_at: targetShop.created_at || new Date().toISOString(),
      package_type: targetShop.package_type
    };

    hydratedShopIdRef.current = undefined;
    setCurrentUser(supportUser);
    setCurrentShop(supportShop);
    persistSealedUserSession(supportUser);
    localStorage.setItem('taj_pos_shop', JSON.stringify(supportShop));
    localStorage.removeItem('taj_pos_is_demo');
    setFilterDate(getTodayDateString());
    setActiveView('dashboard');

    // Immediately pull the target store's latest live data from Firestore (Read-Only!)
    try {
      await withTimeout(pullCollectionsFromCloud(targetShop.id), 14000, 'enterStorePullCloud');
      setLastSyncTime(new Date());
      setIsFirebaseConnected(true);
      setFirebaseSyncStatus('connected');
    } catch {
      // Fall back to whatever cached data exists if offline or slow
    } finally {
      setIsLoadingSupportStore(false);
    }
  };

  const refreshSupportStoreFromCloud = async () => {
    if (!isSuperAdminSupportModeRef.current || !currentShopId) return;
    setIsLoadingSupportStore(true);
    try {
      await withTimeout(pullCollectionsFromCloud(currentShopId), 14000, 'refreshSupportStorePull');
      setLastSyncTime(new Date());
      setIsFirebaseConnected(true);
      setFirebaseSyncStatus('connected');
    } finally {
      setIsLoadingSupportStore(false);
    }
  };

  const exitStoreAsSuperAdmin = async (options?: { syncPendingBeforeExit?: boolean }) => {
    if (
      options?.syncPendingBeforeExit &&
      superAdminSupportEditModeRef.current &&
      pendingSyncQueueRef.current.length > 0
    ) {
      try {
        await syncNow(true);
      } catch {}
    }

    let restoredUser: User | null = null;
    let restoredShop: ShopProfile | null = null;
    try {
      const rawU = sessionStorage.getItem('taj_pos_support_saved_user');
      const rawS = sessionStorage.getItem('taj_pos_support_saved_shop');
      if (rawU) restoredUser = JSON.parse(rawU);
      if (rawS) restoredShop = JSON.parse(rawS);
      sessionStorage.removeItem('taj_pos_support_mode');
      sessionStorage.removeItem('taj_pos_support_saved_user');
      sessionStorage.removeItem('taj_pos_support_saved_shop');
    } catch {}

    isSuperAdminSupportModeRef.current = false;
    superAdminSupportEditModeRef.current = false;
    setIsSuperAdminSupportMode(false);
    setSuperAdminSupportEditModeState(false);
    setIsLoadingSupportStore(false);

    if (restoredUser && restoredShop) {
      hydratedShopIdRef.current = undefined;
      setCurrentUser(restoredUser);
      setCurrentShop(restoredShop);
      persistSealedUserSession(restoredUser);
      localStorage.setItem('taj_pos_shop', JSON.stringify(restoredShop));
      setActiveView('super_admin');
    } else {
      setActiveView('super_admin');
    }
  };

  const saveCurrentAsDemoTemplate = async (options?: {
    resetIntervalMinutes?: number;
  }): Promise<PublishDemoTemplateResult> => {
    const payload: DemoTemplatePayload = {
      daily: dailyTransactions,
      backCash: backCashTransactions,
      wholesalers,
      customers,
      easyload: easyloadRecords,
      bottles: bottleItems,
      stockTx: stockTransactions
    };
    const minutes = options?.resetIntervalMinutes || demoResetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES;
    const res = await publishCloudDemoTemplate(payload, {
      updatedBy: auth.currentUser?.email?.toLowerCase() || currentUser?.email || 'Super Admin',
      resetIntervalMinutes: minutes,
      autoShiftDatesToToday: true
    });
    if (res.ok && res.meta) {
      setDemoResetIntervalMinutes(res.meta.resetIntervalMinutes);
    }
    return res;
  };

  const resetDemoData = useCallback(
    async (options?: { forceCloudRefresh?: boolean }) => {
      // 100% LOCAL reset by default (0 Firestore reads, 0 Firestore writes, 0 Netlify requests!)
      // Both 30-minute auto-reset and customer "Reset Demo Now" restore purely from localStorage cache.
      const localCached = getLocalCachedDemoTemplate();
      let activeData = localCached.data;
      let activeMinutes = localCached.meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES;

      // Only pull from Firestore when Super Admin explicitly clicks "Reload Saved" inside Demo Editor
      if (options?.forceCloudRefresh) {
        try {
          const cloudRes = await fetchCloudDemoTemplate({ rebaseToToday: true });
          if (cloudRes.source === 'cloud') {
            activeData = cloudRes.data;
            activeMinutes = cloudRes.meta.resetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES;
          }
        } catch {}
      }

      applyDemoPayloadToState(activeData, activeMinutes);
      setFilterDate(getTodayDateString());
      localStorage.setItem('taj_pos_demo_last_reset', String(Date.now()));
      setDemoTimeLeft(activeMinutes * 60);
    },
    [applyDemoPayloadToState]
  );

  // 30-Minute Auto-Restore Mechanism for Customer Demo Store (Paused while Super Admin is editing!)
  const isResettingDemoRef = useRef<boolean>(false);
  useEffect(() => {
    if (!isDemoMode || isSuperAdminDemoEditor) return;

    const totalSec = Math.max(60, (demoResetIntervalMinutes || DEFAULT_DEMO_RESET_MINUTES) * 60);

    const tick = () => {
      const lastReset = Number(localStorage.getItem('taj_pos_demo_last_reset') || Date.now());
      const elapsed = Math.floor((Date.now() - lastReset) / 1000);
      const remaining = totalSec - elapsed;

      if (remaining <= 0) {
        if (!isResettingDemoRef.current) {
          isResettingDemoRef.current = true;
          resetDemoData().finally(() => {
            isResettingDemoRef.current = false;
          });
        }
      } else {
        setDemoTimeLeft(remaining);
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [isDemoMode, isSuperAdminDemoEditor, demoResetIntervalMinutes, resetDemoData]);

  const togglePrivacy = () => setIsPrivacyOn(prev => !prev);

  const isCallerMasterAdmin = (): boolean => {
    const callerEmail = (currentUser?.email || auth.currentUser?.email || '').toLowerCase().trim();
    return Boolean(
      (currentUser?.role === 'super_admin' && MASTER_SUPER_ADMIN_EMAILS.includes(callerEmail)) ||
      MASTER_SUPER_ADMIN_EMAILS.includes(callerEmail)
    );
  };

  const updateMaintenanceConfig = useCallback(
    async (
      updater: Partial<MaintenanceConfig> | ((prev: MaintenanceConfig) => MaintenanceConfig)
    ): Promise<boolean> => {
      const callerEmail = (currentUser?.email || auth.currentUser?.email || '').toLowerCase().trim();
      const allowed = Boolean(
        (currentUser?.role === 'super_admin' && MASTER_SUPER_ADMIN_EMAILS.includes(callerEmail)) ||
        MASTER_SUPER_ADMIN_EMAILS.includes(callerEmail)
      );
      if (!allowed) return false;

      const prevCfg = maintenanceConfig;
      const rawNext =
        typeof updater === 'function' ? updater(prevCfg) : { ...prevCfg, ...updater };

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      let startedAt = rawNext.startedAt;
      let endsAt = rawNext.endsAt;

      const enabledJustTurnedOn = !prevCfg.enabled && rawNext.enabled;
      const enabledTurnedOff = !rawNext.enabled;
      const durationChangedWhileOn =
        rawNext.enabled &&
        typeof updater !== 'function' &&
        updater.durationMinutes !== undefined &&
        updater.durationMinutes !== prevCfg.durationMinutes;

      if (enabledTurnedOff) {
        startedAt = null;
        endsAt = null;
      } else if (enabledJustTurnedOn || durationChangedWhileOn) {
        startedAt = startedAt || nowIso;
        endsAt =
          rawNext.durationMinutes > 0
            ? new Date(nowMs + rawNext.durationMinutes * 60000).toISOString()
            : null;
      } else if (rawNext.enabled && !startedAt) {
        startedAt = nowIso;
        if (!endsAt && rawNext.durationMinutes > 0) {
          endsAt = new Date(nowMs + rawNext.durationMinutes * 60000).toISOString();
        }
      }

      const normalizedNext = superAdminService.normalizeMaintenanceConfig({
        ...rawNext,
        startedAt,
        endsAt,
        updatedAt: nowIso,
        updatedBy: callerEmail || MASTER_SUPER_ADMIN_EMAILS[0]
      });

      setMaintenanceConfig(normalizedNext);
      setMaintenanceCloudStatus('saving');
      const ok = await superAdminService.saveMaintenanceConfig(normalizedNext);
      setMaintenanceCloudStatus(ok ? 'synced' : 'error');
      return ok;
    },
    [currentUser?.email, currentUser?.role, maintenanceConfig]
  );

  const toggleMaintenanceMode = () => {
    if (!isCallerMasterAdmin()) return;
    void updateMaintenanceConfig(prev => ({
      ...prev,
      enabled: !prev.enabled
    }));
  };

  const updateMaintenanceNotice = (msg: string) => {
    if (!isCallerMasterAdmin()) return;
    void updateMaintenanceConfig({ notice: msg });
  };

  // Evaluate whether the CURRENT logged-in user is targeted by active maintenance.
  // Super Admin is strictly exempt (`isMaintenanceActiveForUser` is ALWAYS false for Super Admin).
  void maintenanceEvalTick;
  const maintenanceEvaluation = superAdminService.evaluateMaintenanceForUser(maintenanceConfig, {
    currentUser,
    currentShop,
    isAuthorizedSuperAdmin: Boolean(
      currentUser?.role === 'super_admin' &&
      superAdminService.isMasterAdminEmail(currentUser?.email)
    ),
    isSuperAdminDemoEditor,
    isDemoMode
  });
  const isMaintenanceActiveForUser = maintenanceEvaluation.isBlocked;
  const maintenanceMatchReason = maintenanceEvaluation.matchReason;

  // --- CALCULATORS ---
  const getShopCashStats = (date: string) => {
    const txs = dailyTransactions.filter(t => t.transaction_date === date);
    let opening = 0;
    let cashIn = 0;
    let cashOut = 0;

    txs.forEach(t => {
      const type = t.type.toLowerCase();
      if (type === 'opening') opening += t.amount;
      else if (type === 'in') cashIn += t.amount;
      else if (type === 'out') cashOut += t.amount;
    });

    const balance = (opening + cashIn) - cashOut;
    return { opening, cashIn, cashOut, balance };
  };

  // Automatically reconcile Admin / Staff transactions on or after their profile name update date
  // while strictly preserving historical names on older dates (e.g. <= 2026-11-07).
  const effectiveAdminNameDate = currentShop?.owner_name_updated_date || '2026-11-08';
  const currentOwnerName = (currentShop?.owner_name || '').trim();

  const resolveEffectiveTxUserName = (
    txDate: string | undefined,
    roleOrCreatedBy: string | undefined,
    storedName: string | undefined
  ): string => {
    const r = (roleOrCreatedBy || 'admin').toLowerCase();
    const isAdmin = r === 'admin' || r === 'super_admin';
    if (isAdmin && txDate && txDate >= effectiveAdminNameDate && currentOwnerName) {
      return currentOwnerName;
    }
    if (!isAdmin && txDate && staffAccounts.length > 0) {
      const matchedStaff = staffAccounts.find(
        s =>
          s.username.toLowerCase() === r ||
          (storedName && s.name.toLowerCase() === storedName.toLowerCase())
      );
      if (matchedStaff && matchedStaff.name_updated_date && txDate >= matchedStaff.name_updated_date) {
        return matchedStaff.name;
      }
    }
    return storedName || (isAdmin ? currentOwnerName || 'Admin' : r === 'cashier' ? 'Cashier' : 'Staff');
  };

  useEffect(() => {
    if (!currentOwnerName) return;

    let hasBackCashUpdates = false;
    const nextBackCash = backCashTransactions.map(tx => {
      const isAdminTx =
        tx.created_by === 'admin' ||
        tx.created_by_role === 'admin' ||
        tx.created_by_role === 'super_admin' ||
        (!tx.created_by_role && tx.created_by === 'admin');
      if (isAdminTx && tx.transaction_date && tx.transaction_date >= effectiveAdminNameDate) {
        const oldName = (tx.created_by_name || '').trim();
        let updatedNote = tx.note || '';
        if (oldName && oldName !== currentOwnerName && updatedNote.includes(oldName)) {
          updatedNote = updatedNote.replace(oldName, currentOwnerName);
        }
        if (oldName !== currentOwnerName || updatedNote !== tx.note) {
          hasBackCashUpdates = true;
          const updatedTx = { ...tx, created_by_name: currentOwnerName, note: updatedNote };
          saveDocToShop('back_cash_transactions', updatedTx.id, updatedTx);
          return updatedTx;
        }
      }
      return tx;
    });

    if (hasBackCashUpdates) {
      setBackCashTransactions(nextBackCash);
    }

    let hasDailyUpdates = false;
    const nextDaily = dailyTransactions.map(tx => {
      const isAdminTx = tx.created_by === 'admin' || tx.created_by === 'super_admin';
      if (isAdminTx && tx.transaction_date && tx.transaction_date >= effectiveAdminNameDate) {
        const oldName = (tx.created_by_name || '').trim();
        let updatedDesc = tx.description || '';
        if (oldName && oldName !== currentOwnerName && updatedDesc.includes(oldName)) {
          updatedDesc = updatedDesc.replace(oldName, currentOwnerName);
        }
        if (oldName !== currentOwnerName || updatedDesc !== tx.description) {
          hasDailyUpdates = true;
          const nextExtra = tx.extra_fields?.user_name
            ? { ...tx.extra_fields, user_name: currentOwnerName }
            : tx.extra_fields;
          const updatedTx = {
            ...tx,
            created_by_name: currentOwnerName,
            description: updatedDesc,
            ...(nextExtra ? { extra_fields: nextExtra } : {})
          };
          saveDocToShop('daily_transactions', updatedTx.id, updatedTx);
          return updatedTx;
        }
      }
      return tx;
    });

    if (hasDailyUpdates) {
      setDailyTransactions(nextDaily);
    }
  }, [currentOwnerName, effectiveAdminNameDate, backCashTransactions, dailyTransactions]);

  const computeBackCashStateForDate = (targetDate: string) => {
    const upToTxs = backCashTransactions.filter(t => t.transaction_date <= targetDate);
    const allDates = Array.from(new Set(upToTxs.map(t => t.transaction_date))).sort((a, b) => a.localeCompare(b));
    if (!allDates.includes(targetDate)) {
      allDates.push(targetDate);
      allDates.sort((a, b) => a.localeCompare(b));
    }

    const getTxChronoTimestamp = (tx: { id?: string; created_at?: string }): number => {
      if (tx.created_at) {
        const parsed = Date.parse(tx.created_at);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
      if (tx.id) {
        const parts = tx.id.split('-');
        if (parts.length >= 2) {
          const ts = parseInt(parts[1], 10);
          if (!isNaN(ts) && ts > 1500000000000) return ts;
        }
      }
      return 0;
    };

    const deductFromUserClosingMap = (
      map: { [key: string]: { userId: string; userName: string; userRole: string; amount: number } },
      preferredKey: string,
      amountToDeduct: number
    ) => {
      let rem = amountToDeduct;
      if (rem <= 0) return;
      if (map[preferredKey] && map[preferredKey].amount > 0) {
        const d = Math.min(map[preferredKey].amount, rem);
        map[preferredKey].amount -= d;
        rem -= d;
      }
      if (rem > 0) {
        for (const k of Object.keys(map)) {
          if (rem <= 0) break;
          if (map[k].amount > 0) {
            const d = Math.min(map[k].amount, rem);
            map[k].amount -= d;
            rem -= d;
          }
        }
      }
    };

    // Running state at the end of each day:
    // - runningPendingBalance: The Blue Box amount (Pending Hard Cash Balance left at end of day)
    // - runningActiveClosing: The User/Admin Account Closing Balance left at end of day
    let runningPendingBalance = 0;
    let runningActiveClosing = 0;
    let runningUserMap: { [key: string]: { userId: string; userName: string; userRole: string; amount: number } } = {};

    let carriedPendingBeforeTarget = 0;
    let carriedInitialClosingBeforeTarget = 0;
    let carriedRemainingClosingBeforeTarget = 0;
    let carriedMinusDeductedOnTarget = 0;
    let carriedUserClosingsBeforeTarget: { userId: string; userName: string; userRole: string; amount: number }[] = [];
    let carriedPriorMinusEntriesOnTarget: BackCashClosingLedgerEntry[] = [];
    let targetTodayInitialClosing = 0;
    let targetTodayMinusDeducted = 0;
    let targetTodayClosingEntries: BackCashClosingLedgerEntry[] = [];
    let targetTotalBalance = 0;
    let targetActiveClosing = 0;
    let targetUserClosings: { userId: string; userName: string; userRole: string; amount: number }[] = [];
    let lastActiveDateBeforeTarget = getYesterdayDateString(targetDate);
    let hasPriorBeforeTarget = false;

    for (const d of allDates) {
      const dayPriorPending = runningPendingBalance;
      const dayPriorInitialClosing = runningActiveClosing;
      let dayPriorRemainingClosing = runningActiveClosing;
      let dayPriorMinusDeducted = 0;
      const dayPriorMinusEntries: BackCashClosingLedgerEntry[] = [];
      const dayPriorUserMap: { [key: string]: { userId: string; userName: string; userRole: string; amount: number } } = {};
      Object.keys(runningUserMap).forEach(k => {
        dayPriorUserMap[k] = { ...runningUserMap[k] };
      });

      const rawDayTxs = upToTxs.filter(t => t.transaction_date === d);
      if (d < targetDate && rawDayTxs.length > 0) {
        lastActiveDateBeforeTarget = d;
        hasPriorBeforeTarget = true;
      }

      // Sort day's transactions chronologically (oldest first -> newest last)
      const sortedDayTxs = rawDayTxs
        .map((tx, idx) => ({ tx, idx, time: getTxChronoTimestamp(tx) }))
        .sort((a, b) => {
          if (a.time !== 0 && b.time !== 0 && a.time !== b.time) {
            return a.time - b.time;
          }
          return b.idx - a.idx;
        })
        .map(item => item.tx);

      let dayNetFlows = 0;
      let dayInitialClosing = 0;
      let dayActiveClosing = 0;
      let dayTodayMinusDeducted = 0;
      const dayTodayClosingEntries: BackCashClosingLedgerEntry[] = [];
      let dayUserMap: { [key: string]: { userId: string; userName: string; userRole: string; amount: number } } = {};
      let hasNewClosingOnDay = false;
      let unappliedSameDayMinus = 0;

      sortedDayTxs.forEach(t => {
        const amt = Number(t.amount) || 0;
        const role = t.created_by_role || t.created_by || 'admin';
        const name = resolveEffectiveTxUserName(t.transaction_date, role, t.created_by_name);
        const key = `${role}_${name}`;

        if (t.type === 'out' || t.type === 'transfer_to_shop') {
          dayNetFlows -= amt;
        } else if (t.type === 'commission') {
          // commission is tracked separately as 100% profit
        } else if (t.type === 'closing') {
          hasNewClosingOnDay = true;
          dayNetFlows -= amt;
          dayInitialClosing += amt;
          dayActiveClosing += amt;

          dayTodayClosingEntries.push({
            id: t.id,
            amount: amt,
            note: t.note || `${name} Closing Balance`,
            userName: name,
            userRole: role,
            createdAt: t.created_at,
            date: t.transaction_date,
            type: 'closing'
          });

          if (!dayUserMap[key]) {
            dayUserMap[key] = { userId: t.created_by, userName: name, userRole: role, amount: 0 };
          }
          dayUserMap[key].amount += amt;

          if (unappliedSameDayMinus > 0 && dayActiveClosing > 0) {
            const deductNow = Math.min(dayActiveClosing, unappliedSameDayMinus);
            dayActiveClosing -= deductNow;
            dayTodayMinusDeducted += deductNow;
            unappliedSameDayMinus -= deductNow;
            deductFromUserClosingMap(dayUserMap, key, deductNow);
          }
        } else if (t.type === 'closing_minus') {
          if (!hasNewClosingOnDay) {
            // Before any new Closing Balance is added on day 'd',
            // Closing Minis (-) deducts from Yesterday's Carried Closing Balance!
            if (dayPriorRemainingClosing > 0) {
              const deductFromPrior = Math.min(dayPriorRemainingClosing, amt);
              dayPriorRemainingClosing -= deductFromPrior;
              dayPriorMinusDeducted += deductFromPrior;
              deductFromUserClosingMap(dayPriorUserMap, key, deductFromPrior);

              dayPriorMinusEntries.push({
                id: t.id,
                amount: deductFromPrior,
                note: t.note || `${name} Closing Minus (-)`,
                userName: name,
                userRole: role,
                createdAt: t.created_at,
                date: t.transaction_date,
                type: 'closing_minus'
              });

              const leftover = amt - deductFromPrior;
              if (leftover > 0) {
                unappliedSameDayMinus += leftover;
                dayTodayClosingEntries.push({
                  id: `${t.id}-today`,
                  amount: leftover,
                  note: t.note || `${name} Closing Minus (-)`,
                  userName: name,
                  userRole: role,
                  createdAt: t.created_at,
                  date: t.transaction_date,
                  type: 'closing_minus'
                });
              }
            } else {
              unappliedSameDayMinus += amt;
              dayTodayClosingEntries.push({
                id: t.id,
                amount: amt,
                note: t.note || `${name} Closing Minus (-)`,
                userName: name,
                userRole: role,
                createdAt: t.created_at,
                date: t.transaction_date,
                type: 'closing_minus'
              });
            }
          } else {
            // After a new Closing Balance has been added on day 'd',
            // Closing Minis (-) deducts from Today's new Closing Balance!
            if (dayActiveClosing > 0) {
              const deductFromToday = Math.min(dayActiveClosing, amt);
              dayActiveClosing -= deductFromToday;
              dayTodayMinusDeducted += deductFromToday;
              deductFromUserClosingMap(dayUserMap, key, deductFromToday);

              dayTodayClosingEntries.push({
                id: t.id,
                amount: deductFromToday,
                note: t.note || `${name} Closing Minus (-)`,
                userName: name,
                userRole: role,
                createdAt: t.created_at,
                date: t.transaction_date,
                type: 'closing_minus'
              });

              const leftover = amt - deductFromToday;
              if (leftover > 0 && dayPriorRemainingClosing > 0) {
                const deductFromPrior = Math.min(dayPriorRemainingClosing, leftover);
                dayPriorRemainingClosing -= deductFromPrior;
                dayPriorMinusDeducted += deductFromPrior;
                deductFromUserClosingMap(dayPriorUserMap, key, deductFromPrior);
                dayPriorMinusEntries.push({
                  id: `${t.id}-prior`,
                  amount: deductFromPrior,
                  note: t.note || `${name} Closing Minus (-)`,
                  userName: name,
                  userRole: role,
                  createdAt: t.created_at,
                  date: t.transaction_date,
                  type: 'closing_minus'
                });
              }
            } else if (dayPriorRemainingClosing > 0) {
              const deductFromPrior = Math.min(dayPriorRemainingClosing, amt);
              dayPriorRemainingClosing -= deductFromPrior;
              dayPriorMinusDeducted += deductFromPrior;
              deductFromUserClosingMap(dayPriorUserMap, key, deductFromPrior);
              dayPriorMinusEntries.push({
                id: t.id,
                amount: deductFromPrior,
                note: t.note || `${name} Closing Minus (-)`,
                userName: name,
                userRole: role,
                createdAt: t.created_at,
                date: t.transaction_date,
                type: 'closing_minus'
              });
            }
          }
        } else {
          // opening, receiving, transfer_from_shop
          dayNetFlows += amt;
        }
      });

      // Today's carried total is Yesterday's Pending + Yesterday's Remaining Closing (after any pre-closing minus on day 'd')
      const effectiveCarriedFromYesterday = dayPriorPending + dayPriorRemainingClosing;
      const dayPendingBalance = effectiveCarriedFromYesterday + dayNetFlows;

      if (d === targetDate) {
        carriedPendingBeforeTarget = dayPriorPending;
        carriedInitialClosingBeforeTarget = dayPriorInitialClosing;
        carriedRemainingClosingBeforeTarget = dayPriorRemainingClosing;
        carriedMinusDeductedOnTarget = dayPriorMinusDeducted;
        carriedPriorMinusEntriesOnTarget = dayPriorMinusEntries;
        targetTodayInitialClosing = dayInitialClosing;
        targetTodayMinusDeducted = dayTodayMinusDeducted;
        targetTodayClosingEntries = dayTodayClosingEntries;
        targetTotalBalance = dayPendingBalance;
        targetActiveClosing = dayActiveClosing;
        const activeTodayUsers = Object.values(dayUserMap).filter(u => u.amount > 0);
        const allTodayUsers = Object.values(dayUserMap);
        targetUserClosings = activeTodayUsers.length > 0 ? activeTodayUsers : allTodayUsers;
        // Keep user entries even if amount became 0 after minus so we still know whose yesterday closing it was
        const activePriorUsers = Object.values(dayPriorUserMap).filter(u => u.amount > 0);
        const allPriorUsers = Object.values(dayPriorUserMap);
        carriedUserClosingsBeforeTarget = activePriorUsers.length > 0 ? activePriorUsers : allPriorUsers;
      }

      if (hasNewClosingOnDay) {
        runningPendingBalance = dayPendingBalance;
        runningActiveClosing = dayActiveClosing;
        runningUserMap = dayUserMap;
      } else {
        runningPendingBalance = dayPriorPending + dayNetFlows;
        runningActiveClosing = dayPriorRemainingClosing;
        runningUserMap = dayPriorUserMap;
      }
    }

    return {
      totalBalance: targetTotalBalance,
      activeClosing: targetActiveClosing,
      remainingCounter: targetTotalBalance,
      userClosings: targetUserClosings,
      priorPending: carriedPendingBeforeTarget,
      priorClosing: carriedRemainingClosingBeforeTarget,
      priorInitialClosing: carriedInitialClosingBeforeTarget,
      priorMinusDeducted: carriedMinusDeductedOnTarget,
      priorTotal: carriedPendingBeforeTarget + carriedRemainingClosingBeforeTarget,
      priorUserClosings: carriedUserClosingsBeforeTarget,
      priorMinusEntries: carriedPriorMinusEntriesOnTarget,
      todayInitialClosing: targetTodayInitialClosing,
      todayMinusDeducted: targetTodayMinusDeducted,
      todayClosingEntries: targetTodayClosingEntries,
      lastActiveDate: lastActiveDateBeforeTarget,
      hasPrior: hasPriorBeforeTarget
    };
  };

  const getLastBackCashClosingInfo = (date: string) => {
    const state = computeBackCashStateForDate(date);
    return {
      amount: state.priorTotal,
      lastDate: state.lastActiveDate,
      hasPrior: state.hasPrior
    };
  };

  const getYesterdayBackCashClosing = (date: string) => {
    return computeBackCashStateForDate(date).priorTotal;
  };

  const getBackCashTotal = (date: string) => {
    return computeBackCashStateForDate(date).totalBalance;
  };

  const getBackCashClosingDetails = (date: string): BackCashClosingBreakdown => {
    const state = computeBackCashStateForDate(date);
    return {
      totalBalance: state.totalBalance,
      activeClosing: state.activeClosing,
      remainingCounter: state.remainingCounter,
      userClosings: state.userClosings,
      priorPending: state.priorPending,
      priorClosing: state.priorClosing,
      priorInitialClosing: state.priorInitialClosing,
      priorMinusDeducted: state.priorMinusDeducted,
      priorTotal: state.priorTotal,
      priorUserClosings: state.priorUserClosings,
      priorMinusEntries: state.priorMinusEntries,
      todayInitialClosing: state.todayInitialClosing,
      todayMinusDeducted: state.todayMinusDeducted,
      todayClosingEntries: state.todayClosingEntries
    };
  };

  const getYesterdayClosingCash = (date: string) => {
    const yDate = getYesterdayDateString(date);
    return getShopCashStats(yDate).balance;
  };

  const getCommissionTotal = (date: string): number => {
    return backCashTransactions
      .filter(t => t.transaction_date === date && t.type === 'commission')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  };

  const getCommissionStats = (date: string) => {
    const daily = getCommissionTotal(date);

    // Weekly: last 7 days ending on date
    const dObj = new Date(date);
    const dayMs = 24 * 60 * 60 * 1000;
    let weekly = 0;
    for (let i = 0; i < 7; i++) {
      const pastDateStr = new Date(dObj.getTime() - i * dayMs).toISOString().split('T')[0];
      weekly += getCommissionTotal(pastDateStr);
    }

    // Monthly: full month
    const monthPrefix = date.substring(0, 7);
    const monthly = backCashTransactions
      .filter(t => t.transaction_date && t.transaction_date.startsWith(monthPrefix) && t.type === 'commission')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    return { daily, weekly, monthly };
  };

  const getCalculatedYesterdaySale = (date: string) => {
    const todayStats = getShopCashStats(date);
    const yDate = getYesterdayDateString(date);
    const yClosing = getShopCashStats(yDate).balance;
    const baseSale = todayStats.opening - yClosing;
    // Add yesterday's Sending & Receiving Commission into total calculated yesterday sale
    const dayBeforeCommission = getCommissionTotal(yDate);
    return baseSale + dayBeforeCommission;
  };

  const calculateLoadSaleVal = (open: number, purch: number, close: number) => {
    if (close <= 0) return 0;
    return (open + purch) - close;
  };

  const getEasyloadSaleSummary = (date: string): EasyloadSaleSummary => {
    const rec = easyloadRecords[date];
    if (!rec) {
      return { jazz: 0, telenor: 0, zong: 0, ufone: 0, total: 0 };
    }
    const jazz = calculateLoadSaleVal(rec.jazz_opening, rec.jazz_purchase, rec.jazz_closing);
    const telenor = calculateLoadSaleVal(rec.telenor_opening, rec.telenor_purchase, rec.telenor_closing);
    const zong = calculateLoadSaleVal(rec.zong_opening, rec.zong_purchase, rec.zong_closing);
    const ufone = calculateLoadSaleVal(rec.ufone_opening, rec.ufone_purchase, rec.ufone_closing);
    const total = jazz + telenor + zong + ufone;
    return { jazz, telenor, zong, ufone, total };
  };

  const getBachatProfit = (date: string): BachatSummary => {
    const yDate = getYesterdayDateString(date);
    const yLoadSummary = getEasyloadSaleSummary(yDate);
    const dayBeforeLoadSale = yLoadSummary.total;
    const dayBeforeCommission = getCommissionTotal(yDate);
    const calculatedYesterdaySale = getCalculatedYesterdaySale(date);

    const yRates = resolveCommissionRatesForDate(easyloadCommissionConfig, yDate);
    const shopCommissionPercent = sanitizeRatePercent(
      yRates.shopCash,
      DEFAULT_SHOP_CASH_COMMISSION_PERCENT
    );
    const shopCommissionRate = shopCommissionPercent / 100;

    const calculatedLoadBachat =
      yLoadSummary.jazz * (yRates.jazz / 100) +
      yLoadSummary.telenor * (yRates.telenor / 100) +
      yLoadSummary.zong * (yRates.zong / 100) +
      yLoadSummary.ufone * (yRates.ufone / 100);
    const avgConfiguredRate = round2((yRates.jazz + yRates.telenor + yRates.zong + yRates.ufone) / 4);
    const effectiveLoadCommissionPercent =
      dayBeforeLoadSale > 0 ? round2((calculatedLoadBachat / dayBeforeLoadSale) * 100) : avgConfiguredRate;

    const calculatedShopSale = calculatedYesterdaySale - dayBeforeLoadSale - dayBeforeCommission;
    const calculatedShopBachat = calculatedShopSale * shopCommissionRate;
    // 100% profit for Sending & Receiving Commission
    const commissionBachat = dayBeforeCommission;
    const totalNetBachat = calculatedLoadBachat + calculatedShopBachat + commissionBachat;

    return {
      dayBeforeLoadSale,
      calculatedLoadBachat,
      effectiveLoadCommissionPercent,
      calculatedShopSale,
      calculatedShopBachat,
      shopCommissionPercent,
      dayBeforeCommission,
      commissionBachat,
      totalNetBachat
    };
  };

  const getRemainingPets = () => {
    return bottleItems.reduce((acc, item) => acc + (item.total_stock || 0), 0);
  };

  const getTotalBottleSalesValue = () => {
    return stockTransactions
      .filter(t => t.action_type === 'remove')
      .reduce((acc, t) => {
        const item = bottleItems.find(b => b.id === t.item_id);
        if (!item) return acc;
        return acc + t.quantity * (item.unit_price + item.commission_per_unit);
      }, 0);
  };

  const getTotalPendingMarketBalance = () => {
    return getTotalCustomerReceivable();
  };

  const getTotalWholesalerPayable = () => {
    return wholesalers.reduce((acc, w) => acc + (w.remaining_balance || 0), 0);
  };

  const getTotalCustomerReceivable = () => {
    return customers
      .filter(c => c.status === 'pending')
      .reduce((acc, c) => acc + (c.remaining_balance || 0), 0);
  };

  // --- CRUD ACTIONS (Protected by Super Admin & Store Admin Lock/Unlock Permissions + Configurable Delay) ---
  const ensureStaffActionUnlocked = (
    actionId: StaffPermissionActionId,
    lockedMsg: string
  ): boolean => {
    const allowed = superAdminService.isActionUnlockedForUser(actionId, {
      ...currentUser,
      shopId: currentShopId || currentUser?.shopId
    });
    if (!allowed) {
      showAppAlert(lockedMsg);
      return false;
    }
    return true;
  };

  // Daily Cash (Shop Galla)
  const addDailyTransaction = (tx: Omit<DailyTransaction, 'id' | 'created_by'> & { created_by?: string }) => {
    if (
      !isExecutingScheduledMutationRef.current &&
      !ensureStaffActionUnlocked('allowAddEntry', '🔒 نئی انٹری شامل کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return;
    }
    rememberTextSuggestion(tx.description, 'note');
    const newTx: DailyTransaction = {
      ...tx,
      id: `dt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      created_by: tx.created_by || currentUser?.role || 'user',
      created_by_name: tx.created_by_name || currentUser?.name || currentUser?.username || (currentUser?.role === 'admin' ? 'Admin' : 'Staff'),
      created_at: tx.created_at || new Date().toISOString()
    };
    scheduleDataMutation(
      'add',
      'نیا کیش ریکارڈ شامل کیا جا رہا ہے...',
      'Adding Cash Entry...',
      () => {
        setDailyTransactions(prev => [newTx, ...prev]);
        saveDocToShop('daily_transactions', newTx.id, newTx);
      }
    );
  };

  const updateDailyTransaction = (
    id: string,
    newAmount: number,
    newDesc: string,
    newType?: string,
    newDate?: string,
    extraFieldsPatch?: Record<string, any>
  ) => {
    if (
      !isExecutingScheduledMutationRef.current &&
      !ensureStaffActionUnlocked('allowEditEntry', '🔒 انٹری ایڈٹ / تبدیل کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return;
    }
    rememberTextSuggestion(newDesc, 'note');
    const cleanNewDate = newDate && /^\d{4}-\d{2}-\d{2}$/.test(newDate) ? newDate : undefined;
    const editorRole = currentUser?.role || 'user';
    const editorName = currentUser?.name || currentUser?.username || (editorRole.charAt(0).toUpperCase() + editorRole.slice(1));
    scheduleDataMutation(
      'edit',
      'کیش ریکارڈ اپڈیٹ کیا جا رہا ہے...',
      'Updating Cash Entry...',
      () => {
        setDailyTransactions(prev =>
          prev.map(tx => {
            if (tx.id === id) {
              const targetDate = cleanNewDate || tx.transaction_date;
              const dateChanged = targetDate !== tx.transaction_date;
              const descChanged = (newDesc || '').trim() !== (tx.description || '').trim();
              const effectiveNewType = (newType as any) || tx.type;
              const typeChanged = effectiveNewType !== tx.type;
              const expenseTypeChanged = Boolean(
                extraFieldsPatch?.expense_type &&
                  extraFieldsPatch.expense_type !== tx.extra_fields?.expense_type
              );
              if (tx.amount !== newAmount || dateChanged || descChanged || typeChanged || expenseTypeChanged) {
                const changeDetails: string[] = [];
                if (typeChanged) changeDetails.push(`Type: ${tx.type} → ${effectiveNewType}`);
                if (expenseTypeChanged) {
                  changeDetails.push(`Category: ${tx.extra_fields?.expense_type || 'General'} → ${extraFieldsPatch?.expense_type}`);
                }
                if (dateChanged) changeDetails.push(`Date: ${tx.transaction_date} → ${targetDate}`);
                const baseNote = newDesc || tx.description || '';
                const logNote = changeDetails.length > 0 ? `${baseNote} (${changeDetails.join(', ')})` : baseNote;
                const log: EditHistoryRecord = {
                  id: `eh-${Date.now()}`,
                  transaction_id: id,
                  source: 'shop',
                  old_amount: tx.amount,
                  new_amount: newAmount,
                  edited_by: `${editorRole.toUpperCase()}${editorName ? ` (${editorName})` : ''}`,
                  edited_at: new Date().toISOString(),
                  is_read: false,
                  note: logNote,
                  transaction_date: targetDate
                };
                setEditHistory(h => [log, ...h]);
                saveDocToShop('edit_history', log.id, log);
              }
              if (tx.linked_transfer_id && (newAmount !== tx.amount || dateChanged)) {
                setBackCashTransactions(prevBack =>
                  prevBack.map(b => {
                    if (b.id === tx.linked_transfer_id || b.linked_transfer_id === id) {
                      const updatedBc = {
                        ...b,
                        amount: newAmount,
                        transaction_date: targetDate
                      };
                      saveDocToShop('back_cash_transactions', updatedBc.id, updatedBc);
                      return updatedBc;
                    }
                    return b;
                  })
                );
              }
              const oldEasyloadPurchase = parseEasyloadPurchaseFromTransaction(tx);
              let finalDescription = newDesc;
              let nextExtraFields = tx.extra_fields;

              if (oldEasyloadPurchase && (newAmount !== tx.amount || dateChanged)) {
                const newBreakdown = calculateEasyloadPurchaseBreakdown(
                  newAmount,
                  oldEasyloadPurchase.commissionPercent
                );
                const parsedNewDesc = parseEasyloadPurchaseFromTransaction({
                  type: (newType as any) || tx.type,
                  amount: newAmount,
                  description: newDesc
                });
                const preservedNote = parsedNewDesc?.note ?? oldEasyloadPurchase.note;
                finalDescription = formatEasyloadPurchaseDescription(
                  oldEasyloadPurchase.network,
                  newBreakdown.paidAmount,
                  newBreakdown.simBalanceAdded,
                  preservedNote
                );
                nextExtraFields = {
                  ...(tx.extra_fields || {}),
                  easyload_purchase: {
                    network: oldEasyloadPurchase.network,
                    paidAmount: newBreakdown.paidAmount,
                    commissionPercent: newBreakdown.commissionPercent,
                    commissionEarned: newBreakdown.commissionEarned,
                    simBalanceAdded: newBreakdown.simBalanceAdded,
                    ...(preservedNote ? { note: preservedNote } : {})
                  }
                };

                setEasyloadRecords(prevLoad => {
                  const reversed = applyEasyloadPurchaseDelta(
                    prevLoad,
                    tx.transaction_date,
                    oldEasyloadPurchase.network,
                    -oldEasyloadPurchase.simBalanceAdded,
                    -oldEasyloadPurchase.commissionEarned
                  );
                  const reapplied = applyEasyloadPurchaseDelta(
                    reversed.nextRecords,
                    targetDate,
                    oldEasyloadPurchase.network,
                    newBreakdown.simBalanceAdded,
                    newBreakdown.commissionEarned
                  );
                  saveDocToShop('easyload_records', tx.transaction_date, reversed.updatedRecord);
                  if (targetDate !== tx.transaction_date) {
                    saveDocToShop('easyload_records', targetDate, reapplied.updatedRecord);
                  } else {
                    saveDocToShop('easyload_records', targetDate, reapplied.updatedRecord);
                  }
                  return reapplied.nextRecords;
                });
              }

              const mergedExtraFields = extraFieldsPatch
                ? { ...(nextExtraFields || tx.extra_fields || {}), ...extraFieldsPatch }
                : nextExtraFields;

              const updated: DailyTransaction = {
                ...tx,
                amount: newAmount,
                description: finalDescription,
                type: (newType as any) || tx.type,
                transaction_date: targetDate,
                edited_by: currentUser?.username || editorRole,
                edited_by_role: editorRole,
                edited_by_name: editorName,
                edited_at: new Date().toISOString(),
                ...(mergedExtraFields ? { extra_fields: mergedExtraFields } : {})
              };
              saveDocToShop('daily_transactions', updated.id, updated);
              return updated;
            }
            return tx;
          })
        );
      }
    );
  };

  const handleOrphanedReversalException = (exception: OrphanedTransactionException) => {
    const role = currentUser?.role || 'user';
    const name = currentUser?.name || currentUser?.username || '';
    const actor = `${role.toUpperCase()}${name ? ` (${name})` : ''}`;

    const authAuditDoc = buildOrphanedAuthAuditPayload(exception, actor);
    saveDocToShop('auth_audit_logs', authAuditDoc.id, authAuditDoc);

    const editAuditDoc = buildOrphanedEditHistoryPayload(exception, actor);
    setEditHistory(prev => [editAuditDoc, ...prev]);
    saveDocToShop('edit_history', editAuditDoc.id, editAuditDoc);

    console.warn('[NH POS][OrphanedTransactionException]', {
      code: exception.code,
      partyType: exception.partyType,
      billId: exception.billId,
      transactionId: exception.transactionId,
      operation: exception.operation,
      amount: exception.amount,
      message: exception.userMessage
    });

    showAppNotice({
      title: 'Reversal Aborted',
      message: exception.userMessage,
      detail:
        'The associated account does not exist anymore. Reversal has been cancelled and no cash drawer or ledger balance was modified.',
      entrySummary: `${exception.description || 'Ledger Entry'} — Rs. ${exception.amount.toLocaleString()}`,
      buttonText: 'OK',
      variant: 'danger'
    });
  };

  const deleteDailyTransaction = (id: string) => {
    if (!ensureStaffActionUnlocked('allowDeleteEntry', '🔒 انٹری ڈیلیٹ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const tx = dailyTransactions.find(t => t.id === id);
    if (!tx) return;

    executeWithPreReversalGuard({
      target: {
        id: tx.id,
        billId: tx.bill_id,
        partyType: tx.party_type,
        transactionType: tx.type,
        amount: tx.amount,
        description: tx.description,
        transactionDate: tx.transaction_date
      },
      operation: 'delete_daily_transaction',
      store: { customers, wholesalers },
      onOrphanedException: handleOrphanedReversalException,
      onExecute: () => {
        scheduleDataMutation(
          'delete',
          'کیش ریکارڈ حذف کیا جا رہا ہے...',
          'Deleting Cash Entry...',
          () => {
            let khataReversalExtra: Record<string, any> | undefined;

            if (tx.party_type === 'wholesaler' && tx.bill_id) {
              if (tx.type === 'out') {
                setWholesalers(prev =>
                  prev.map(w => {
                    if (w.id === tx.bill_id) {
                      const prevTotal = Math.max(0, Number(w.total_bill) || 0);
                      const prevRem = Math.max(0, Number(w.remaining_balance) || 0);
                      const prevPaid =
                        typeof w.total_paid === 'number'
                          ? Math.max(0, w.total_paid)
                          : Math.max(0, prevTotal - prevRem);
                      const nextRem = prevRem + tx.amount;
                      const nextPaid = Math.max(0, prevPaid - tx.amount);
                      const nextTotal = Math.max(prevTotal, nextPaid + nextRem);
                      const updated = {
                        ...w,
                        total_bill: nextTotal,
                        total_paid: nextPaid,
                        remaining_balance: nextRem,
                        status: (nextRem <= 0 ? 'paid' : 'pending') as 'paid' | 'pending'
                      };
                      saveDocToShop('wholesaler_bills', updated.id, updated);
                      return updated;
                    }
                    return w;
                  })
                );
              } else if (tx.type === 'bill_add') {
                const targetW = wholesalers.find(w => w.id === tx.bill_id);
                if (targetW) {
                  const prevTotal = Math.max(0, Number(targetW.total_bill) || 0);
                  const prevRem = Math.max(0, Number(targetW.remaining_balance) || 0);
                  const prevPaid =
                    typeof targetW.total_paid === 'number'
                      ? Math.max(0, targetW.total_paid)
                      : Math.max(0, prevTotal - prevRem);
                  const nextRem = Math.max(0, prevRem - tx.amount);
                  const nextTotal = Math.max(prevPaid + nextRem, prevTotal - tx.amount);
                  khataReversalExtra = {
                    khata_reversed_on_delete: true,
                    khata_reversed_rem_delta: prevRem - nextRem,
                    khata_reversed_total_delta: prevTotal - nextTotal
                  };
                  setWholesalers(prev =>
                    prev.map(w => {
                      if (w.id === tx.bill_id) {
                        const pTotal = Math.max(0, Number(w.total_bill) || 0);
                        const pRem = Math.max(0, Number(w.remaining_balance) || 0);
                        const pPaid =
                          typeof w.total_paid === 'number'
                            ? Math.max(0, w.total_paid)
                            : Math.max(0, pTotal - pRem);
                        const nRem = Math.max(0, pRem - tx.amount);
                        const nTotal = Math.max(pPaid + nRem, pTotal - tx.amount);
                        const updated = {
                          ...w,
                          total_bill: nTotal,
                          total_paid: pPaid,
                          remaining_balance: nRem,
                          status: (nRem <= 0 ? 'paid' : 'pending') as 'paid' | 'pending'
                        };
                        saveDocToShop('wholesaler_bills', updated.id, updated);
                        return updated;
                      }
                      return w;
                    })
                  );
                }
              }
            } else if (tx.party_type === 'customer' && tx.bill_id) {
              if (tx.type === 'in') {
                setCustomers(prev =>
                  prev.map(c => {
                    if (c.id === tx.bill_id) {
                      const prevTotal = Math.max(0, Number(c.total_bill) || 0);
                      const prevRem = Math.max(0, Number(c.remaining_balance) || 0);
                      const prevRec =
                        typeof c.total_received === 'number'
                          ? Math.max(0, c.total_received)
                          : Math.max(0, prevTotal - prevRem);
                      const nextRem = prevRem + tx.amount;
                      const nextRec = Math.max(0, prevRec - tx.amount);
                      const nextTotal = Math.max(prevTotal, nextRec + nextRem);
                      const updated = {
                        ...c,
                        total_bill: nextTotal,
                        total_received: nextRec,
                        remaining_balance: nextRem,
                        status: (nextRem <= 0 ? 'paid' : 'pending') as 'paid' | 'pending'
                      };
                      saveDocToShop('customer_bills', updated.id, updated);
                      return updated;
                    }
                    return c;
                  })
                );
              } else if (tx.type === 'out' || tx.type === 'bill_add') {
                const targetC = customers.find(c => c.id === tx.bill_id);
                if (targetC) {
                  const prevTotal = Math.max(0, Number(targetC.total_bill) || 0);
                  const prevRem = Math.max(0, Number(targetC.remaining_balance) || 0);
                  const prevRec =
                    typeof targetC.total_received === 'number'
                      ? Math.max(0, targetC.total_received)
                      : Math.max(0, prevTotal - prevRem);
                  const nextRem = Math.max(0, prevRem - tx.amount);
                  const nextTotal = Math.max(prevRec + nextRem, prevTotal - tx.amount);
                  khataReversalExtra = {
                    khata_reversed_on_delete: true,
                    khata_reversed_rem_delta: prevRem - nextRem,
                    khata_reversed_total_delta: prevTotal - nextTotal
                  };
                  setCustomers(prev =>
                    prev.map(c => {
                      if (c.id === tx.bill_id) {
                        const pTotal = Math.max(0, Number(c.total_bill) || 0);
                        const pRem = Math.max(0, Number(c.remaining_balance) || 0);
                        const pRec =
                          typeof c.total_received === 'number'
                            ? Math.max(0, c.total_received)
                            : Math.max(0, pTotal - pRem);
                        const nRem = Math.max(0, pRem - tx.amount);
                        const nTotal = Math.max(pRec + nRem, pTotal - tx.amount);
                        const updated = {
                          ...c,
                          total_bill: nTotal,
                          total_received: pRec,
                          remaining_balance: nRem,
                          status: (nRem <= 0 ? 'paid' : 'pending') as 'paid' | 'pending'
                        };
                        saveDocToShop('customer_bills', updated.id, updated);
                        return updated;
                      }
                      return c;
                    })
                  );
                }
              }
            }

            const mergedExtraFields =
              tx.extra_fields || khataReversalExtra
                ? { ...(tx.extra_fields || {}), ...(khataReversalExtra || {}) }
                : undefined;

            const deleterRole = currentUser?.role || 'user';
            const deleterName =
              currentUser?.name ||
              currentUser?.username ||
              (deleterRole === 'admin' ? 'Admin' : deleterRole.charAt(0).toUpperCase() + deleterRole.slice(1));
            const origCreatorRole = tx.created_by || 'user';
            const origCreatorName =
              tx.created_by_name ||
              (origCreatorRole === 'admin'
                ? 'Admin'
                : origCreatorRole.charAt(0).toUpperCase() + origCreatorRole.slice(1));

            const delRecord: DeletedHistoryRecord = {
              id: `del-${Date.now()}`,
              original_id: id,
              source: tx.party_type === 'customer' ? 'customer_khata' : tx.party_type === 'wholesaler' ? 'wholesaler_khata' : 'shop_cash',
              type: tx.type,
              amount: tx.amount,
              note: tx.description,
              transaction_date: tx.transaction_date,
              created_by: origCreatorRole,
              created_by_role: origCreatorRole,
              created_by_name: origCreatorName,
              ...(tx.created_at ? { created_at: tx.created_at } : {}),
              deleted_by: deleterRole,
              deleted_by_name: deleterName,
              deleted_at: new Date().toISOString(),
              bill_id: tx.bill_id,
              party_type: tx.party_type,
              ...(mergedExtraFields ? { extra_fields: mergedExtraFields } : {})
            };
            setDeletedHistory(prev => [delRecord, ...prev]);
            saveDocToShop('deleted_history', delRecord.id, delRecord);

            // Automatically reverse EasyLoad Purchase & Commission on Dashboard & EasyLoad Ledger
            const easyloadPurchaseMeta = parseEasyloadPurchaseFromTransaction(tx);
            if (easyloadPurchaseMeta) {
              setEasyloadRecords(prevLoad => {
                const { nextRecords, updatedRecord } = applyEasyloadPurchaseDelta(
                  prevLoad,
                  tx.transaction_date,
                  easyloadPurchaseMeta.network,
                  -easyloadPurchaseMeta.simBalanceAdded,
                  -easyloadPurchaseMeta.commissionEarned
                );
                saveDocToShop('easyload_records', tx.transaction_date, updatedRecord);
                return nextRecords;
              });
            }

            if (tx.linked_transfer_id) {
              setBackCashTransactions(prev => prev.filter(b => b.id !== tx.linked_transfer_id && b.linked_transfer_id !== id));
              deleteDocFromShop('back_cash_transactions', tx.linked_transfer_id);
            }

            setDailyTransactions(prev => prev.filter(t => t.id !== id));
            deleteDocFromShop('daily_transactions', id);
          }
        );
      }
    });
  };

  // Back Cash
  const addBackCash = (tx: Omit<BackCashTransaction, 'id' | 'created_by'> & { created_by?: string }) => {
    if (
      !isExecutingScheduledMutationRef.current &&
      !ensureStaffActionUnlocked('allowAddEntry', '🔒 نئی انٹری شامل کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return;
    }
    rememberTextSuggestion(tx.note, 'note');
    const role = currentUser?.role || 'user';
    const name = currentUser?.name || currentUser?.username || (role.charAt(0).toUpperCase() + role.slice(1));
    const resolvedRole = tx.created_by_role || role;
    const designation = tx.created_by_designation || (resolvedRole.charAt(0).toUpperCase() + resolvedRole.slice(1));

    const newTx: BackCashTransaction = {
      ...tx,
      id: `bc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      created_by: tx.created_by || currentUser?.username || role,
      created_by_role: resolvedRole,
      created_by_name: tx.created_by_name || name,
      created_by_designation: designation,
      created_at: tx.created_at || new Date().toISOString()
    };
    scheduleDataMutation(
      'add',
      'بیک کیش ریکارڈ شامل کیا جا رہا ہے...',
      'Adding Back Cash Entry...',
      () => {
        setBackCashTransactions(prev => [newTx, ...prev]);
        saveDocToShop('back_cash_transactions', newTx.id, newTx);
      }
    );
  };

  const updateBackCash = (
    id: string,
    newAmount: number,
    newNote: string,
    newType?: BackCashTransaction['type'],
    newDate?: string,
    extraFieldsPatch?: Record<string, any>
  ) => {
    if (
      !isExecutingScheduledMutationRef.current &&
      !ensureStaffActionUnlocked('allowEditEntry', '🔒 انٹری ایڈٹ / تبدیل کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return;
    }
    rememberTextSuggestion(newNote, 'note');
    const cleanNewDate = newDate && /^\d{4}-\d{2}-\d{2}$/.test(newDate) ? newDate : undefined;
    const editorRole = currentUser?.role || 'user';
    const editorName = currentUser?.name || currentUser?.username || (editorRole.charAt(0).toUpperCase() + editorRole.slice(1));

    scheduleDataMutation(
      'edit',
      'بیک کیش ریکارڈ اپڈیٹ کیا جا رہا ہے...',
      'Updating Back Cash Entry...',
      () => {
        setBackCashTransactions(prev =>
          prev.map(tx => {
            if (tx.id === id) {
              const targetDate = cleanNewDate || tx.transaction_date;
              const dateChanged = targetDate !== tx.transaction_date;
              const noteChanged = (newNote || '').trim() !== (tx.note || '').trim();
              const effectiveNewType = newType || tx.type;
              const typeChanged = effectiveNewType !== tx.type;
              const expenseTypeChanged = Boolean(
                extraFieldsPatch?.expense_type &&
                  extraFieldsPatch.expense_type !== tx.extra_fields?.expense_type
              );
              if (tx.amount !== newAmount || dateChanged || noteChanged || typeChanged || expenseTypeChanged) {
                const changeDetails: string[] = [];
                if (typeChanged) changeDetails.push(`Type: ${tx.type} → ${effectiveNewType}`);
                if (expenseTypeChanged) {
                  changeDetails.push(`Category: ${tx.extra_fields?.expense_type || 'General'} → ${extraFieldsPatch?.expense_type}`);
                }
                if (dateChanged) changeDetails.push(`Date: ${tx.transaction_date} → ${targetDate}`);
                const baseNote = newNote || tx.note || '';
                const logNote = changeDetails.length > 0 ? `${baseNote} (${changeDetails.join(', ')})` : baseNote;
                const log: EditHistoryRecord = {
                  id: `eh-${Date.now()}`,
                  transaction_id: id,
                  source: 'back',
                  old_amount: tx.amount,
                  new_amount: newAmount,
                  edited_by: `${editorRole.toUpperCase()}${editorName ? ` (${editorName})` : ''}`,
                  edited_at: new Date().toISOString(),
                  is_read: false,
                  note: logNote,
                  transaction_date: targetDate
                };
                setEditHistory(h => [log, ...h]);
                saveDocToShop('edit_history', log.id, log);
              }

              if (tx.linked_transfer_id && (newAmount !== tx.amount || dateChanged)) {
                setDailyTransactions(prevDaily =>
                  prevDaily.map(d => {
                    if (d.id === tx.linked_transfer_id || d.linked_transfer_id === id) {
                      const updatedDt = {
                        ...d,
                        amount: newAmount,
                        transaction_date: targetDate
                      };
                      saveDocToShop('daily_transactions', updatedDt.id, updatedDt);
                      return updatedDt;
                    }
                    return d;
                  })
                );
              }

              const mergedExtraFields = extraFieldsPatch
                ? { ...(tx.extra_fields || {}), ...extraFieldsPatch }
                : tx.extra_fields;

              const updated: BackCashTransaction = {
                ...tx,
                amount: newAmount,
                note: newNote,
                type: newType || tx.type,
                transaction_date: targetDate,
                edited_by: currentUser?.username || editorRole,
                edited_by_role: editorRole,
                edited_by_name: editorName,
                edited_at: new Date().toISOString(),
                ...(mergedExtraFields ? { extra_fields: mergedExtraFields } : {})
              };
              saveDocToShop('back_cash_transactions', updated.id, updated);
              return updated;
            }
            return tx;
          })
        );
      }
    );
  };

  const deleteBackCash = (id: string) => {
    if (!ensureStaffActionUnlocked('allowDeleteEntry', '🔒 انٹری ڈیلیٹ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const tx = backCashTransactions.find(t => t.id === id);
    if (!tx) return;

    scheduleDataMutation(
      'delete',
      'بیک کیش ریکارڈ حذف کیا جا رہا ہے...',
      'Deleting Back Cash Entry...',
      () => {
        const deleterRole = currentUser?.role || 'user';
        const deleterName =
          currentUser?.name ||
          currentUser?.username ||
          (deleterRole === 'admin' ? 'Admin' : deleterRole.charAt(0).toUpperCase() + deleterRole.slice(1));
        const origCreator = tx.created_by || tx.created_by_role || 'user';
        const origCreatorRole = tx.created_by_role || tx.created_by || 'user';
        const origCreatorName =
          tx.created_by_name ||
          tx.created_by_designation ||
          (origCreatorRole === 'admin' ? 'Admin' : origCreator);

        const delRecord: DeletedHistoryRecord = {
          id: `del-${Date.now()}`,
          original_id: id,
          source: 'back_cash',
          type: tx.type,
          amount: tx.amount,
          note: tx.note,
          transaction_date: tx.transaction_date,
          created_by: origCreator,
          created_by_role: origCreatorRole,
          created_by_name: origCreatorName,
          ...(tx.created_by_designation ? { created_by_designation: tx.created_by_designation } : {}),
          ...(tx.created_at ? { created_at: tx.created_at } : {}),
          deleted_by: deleterRole,
          deleted_by_name: deleterName,
          deleted_at: new Date().toISOString(),
          ...(tx.extra_fields ? { extra_fields: tx.extra_fields } : {})
        };
        setDeletedHistory(prev => [delRecord, ...prev]);
        saveDocToShop('deleted_history', delRecord.id, delRecord);

        if (tx.linked_transfer_id) {
          setDailyTransactions(prev => prev.filter(d => d.id !== tx.linked_transfer_id && d.linked_transfer_id !== id));
          deleteDocFromShop('daily_transactions', tx.linked_transfer_id);
        }

        setBackCashTransactions(prev => prev.filter(t => t.id !== id));
        deleteDocFromShop('back_cash_transactions', id);
      }
    );
  };

  const transferBetweenCashAccounts = (params: {
    from: 'shop' | 'back';
    to: 'shop' | 'back';
    amount: number;
    note?: string;
    transaction_date: string;
  }) => {
    const role = currentUser?.role || 'user';
    const name = currentUser?.name || currentUser?.username || (role.charAt(0).toUpperCase() + role.slice(1));
    const designation = role.charAt(0).toUpperCase() + role.slice(1);
    const ts = Date.now();
    const dtId = `dt-${ts}`;
    const bcId = `bc-${ts}`;
    const userNote = params.note?.trim();
    if (userNote) {
      rememberTextSuggestion(userNote, 'note');
    }

    scheduleDataMutation(
      'add',
      'کیش ٹرانسفر ریکارڈ محفوظ کیا جا رہا ہے...',
      'Processing Cash Transfer...',
      () => {
        if (params.from === 'back' && params.to === 'shop') {
          const shopNote = userNote ? `[Back Cash se Liya] ${userNote}` : '[Back Cash se Liya] Counter Cash Transfer';
          const backNote = userNote ? `[Shop Counter ko Diya] ${userNote}` : '[Shop Counter ko Diya] Shop Transfer';

          const bcTx: BackCashTransaction = {
            id: bcId,
            type: 'transfer_to_shop',
            amount: params.amount,
            note: backNote,
            transaction_date: params.transaction_date,
            created_by: currentUser?.username || role,
            created_by_role: role,
            created_by_name: name,
            created_by_designation: designation,
            linked_transfer_id: dtId,
            transfer_direction: 'to_shop'
          };

          const dtTx: DailyTransaction = {
            id: dtId,
            type: 'in',
            amount: params.amount,
            description: shopNote,
            transaction_date: params.transaction_date,
            created_by: currentUser?.role || 'user',
            created_by_name: name,
            linked_transfer_id: bcId,
            transfer_direction: 'from_back_cash'
          };

          setBackCashTransactions(prev => [bcTx, ...prev]);
          saveDocToShop('back_cash_transactions', bcTx.id, bcTx);
          setDailyTransactions(prev => [dtTx, ...prev]);
          saveDocToShop('daily_transactions', dtTx.id, dtTx);
        } else if (params.from === 'shop' && params.to === 'back') {
          const shopNote = userNote ? `[Back Cash ko Diya] ${userNote}` : '[Back Cash ko Diya] Counter Transfer';
          const backNote = userNote ? `[Shop Counter se Liya] ${userNote}` : '[Shop Counter se Liya] Shop Cash Received';

          const dtTx: DailyTransaction = {
            id: dtId,
            type: 'out',
            amount: params.amount,
            description: shopNote,
            transaction_date: params.transaction_date,
            created_by: currentUser?.role || 'user',
            created_by_name: name,
            linked_transfer_id: bcId,
            transfer_direction: 'to_back_cash'
          };

          const bcTx: BackCashTransaction = {
            id: bcId,
            type: 'transfer_from_shop',
            amount: params.amount,
            note: backNote,
            transaction_date: params.transaction_date,
            created_by: currentUser?.username || role,
            created_by_role: role,
            created_by_name: name,
            created_by_designation: designation,
            linked_transfer_id: dtId,
            transfer_direction: 'from_shop'
          };

          setDailyTransactions(prev => [dtTx, ...prev]);
          saveDocToShop('daily_transactions', dtTx.id, dtTx);
          setBackCashTransactions(prev => [bcTx, ...prev]);
          saveDocToShop('back_cash_transactions', bcTx.id, bcTx);
        }
      }
    );
  };

  // Wholesalers Khata
  const addWholesaler = (bill: Omit<WholesalerBill, 'id' | 'remaining_balance' | 'created_date' | 'status'>) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 نیا بل یا کھاتہ بنانے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    rememberTextSuggestion(bill.customer_name, 'wholesaler');
    rememberTextSuggestion(bill.customer_name, 'note');
    const openingAmt = Number(bill.total_bill) || 0;
    const isZero = openingAmt <= 0;
    const creatorRole = currentUser?.role || 'user';
    const creatorName =
      currentUser?.name ||
      currentUser?.username ||
      (creatorRole === 'admin' ? 'Admin' : creatorRole.charAt(0).toUpperCase() + creatorRole.slice(1));
    const newBill: WholesalerBill = {
      ...bill,
      total_bill: openingAmt,
      total_paid: 0,
      id: `w-${Date.now()}`,
      remaining_balance: openingAmt,
      created_date: filterDate,
      status: isZero ? 'paid' : 'pending',
      created_by: bill.created_by || creatorRole,
      created_by_name: bill.created_by_name || creatorName
    };
    scheduleDataMutation(
      'add',
      'نیا ہول سیلر کھاتہ شامل کیا جا رہا ہے...',
      'Adding Wholesaler Account...',
      () => {
        setWholesalers(prev => [newBill, ...prev]);
        saveDocToShop('wholesaler_bills', newBill.id, newBill);
      }
    );
  };

  const payWholesaler = (billId: string, amount: number) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 ہول سیلر کھاتہ اپڈیٹ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const target = wholesalers.find(w => w.id === billId);
    if (!target || amount <= 0) return;

    const newRem = Math.max(0, (Number(target.remaining_balance) || 0) - amount);
    const newStatus = newRem <= 0 ? 'paid' : 'pending';

    scheduleDataMutation(
      'edit',
      'ہول سیلر ادائیگی اپڈیٹ کی جا رہی ہے...',
      'Recording Wholesaler Payment...',
      () => {
        setWholesalers(prev =>
          prev.map(w => {
            if (w.id === billId) {
              const prevTotalBill = Number(w.total_bill) || 0;
              const prevRem = Number(w.remaining_balance) || 0;
              const prevPaid = Number(w.total_paid) || Math.max(0, prevTotalBill - prevRem);
              const nextPaid = prevPaid + amount;
              const nextTotalBill = Math.max(prevTotalBill, nextPaid + newRem);
              const upd = {
                ...w,
                total_bill: nextTotalBill,
                total_paid: nextPaid,
                remaining_balance: newRem,
                status: newStatus as any
              };
              saveDocToShop('wholesaler_bills', upd.id, upd);
              return upd;
            }
            return w;
          })
        );

        addDailyTransaction({
          type: 'out',
          amount,
          description: `Payment to Wholesaler: ${target.customer_name}`,
          transaction_date: filterDate,
          party_type: 'wholesaler',
          bill_id: billId
        });
      }
    );
  };

  const addNewBillWholesaler = (billId: string, amount: number) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 نیا بل شامل کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const target = wholesalers.find(w => w.id === billId);
    if (!target || amount <= 0) return;

    scheduleDataMutation(
      'add',
      'ہول سیلر کا نیا بل شامل کیا جا رہا ہے...',
      'Adding Wholesaler Bill...',
      () => {
        setWholesalers(prev =>
          prev.map(w => {
            if (w.id === billId) {
              const prevTotalBill = Number(w.total_bill) || 0;
              const prevRem = Number(w.remaining_balance) || 0;
              const prevPaid = Number(w.total_paid) || Math.max(0, prevTotalBill - prevRem);
              const nextRem = prevRem + amount;
              const nextTotalBill = Math.max(prevTotalBill + amount, prevPaid + nextRem);
              const upd = {
                ...w,
                total_bill: nextTotalBill,
                total_paid: prevPaid,
                remaining_balance: nextRem,
                status: 'pending' as const
              };
              saveDocToShop('wholesaler_bills', upd.id, upd);
              return upd;
            }
            return w;
          })
        );

        addDailyTransaction({
          type: 'bill_add',
          amount,
          description: `Naya Bill Added: ${target.customer_name}`,
          transaction_date: filterDate,
          party_type: 'wholesaler',
          bill_id: billId
        });
      }
    );
  };

  const updateWholesaler = (bill: WholesalerBill) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 کھاتہ ایڈٹ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    rememberTextSuggestion(bill.customer_name, 'wholesaler');
    rememberTextSuggestion(bill.customer_name, 'note');
    scheduleDataMutation(
      'edit',
      'ہول سیلر کھاتہ اپڈیٹ کیا جا رہا ہے...',
      'Updating Wholesaler Account...',
      () => {
        setWholesalers(prev => prev.map(w => (w.id === bill.id ? bill : w)));
        saveDocToShop('wholesaler_bills', bill.id, bill);
      }
    );
  };

  const deleteWholesaler = (id: string) => {
    if (!ensureStaffActionUnlocked('allowDeleteEntry', '🔒 ہول سیلر کھاتہ ڈیلیٹ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const target = wholesalers.find(w => w.id === id);
    if (!target) return;

    scheduleDataMutation(
      'delete',
      'ہول سیلر کھاتہ حذف کیا جا رہا ہے...',
      'Deleting Wholesaler Account...',
      () => {
        const deleterRole = currentUser?.role || 'user';
        const deleterName =
          currentUser?.name ||
          currentUser?.username ||
          (deleterRole === 'admin' ? 'Admin' : deleterRole.charAt(0).toUpperCase() + deleterRole.slice(1));
        const delRecord: DeletedHistoryRecord = {
          id: `del-${Date.now()}`,
          original_id: target.id,
          source: 'wholesaler_khata',
          type: 'khata_account',
          amount: Math.max(0, Number(target.remaining_balance) || 0),
          note: `Khata Deleted (Wholesaler): ${target.customer_name}`,
          transaction_date: target.created_date || filterDate,
          ...(target.created_by ? { created_by: target.created_by, created_by_role: target.created_by } : {}),
          ...(target.created_by_name ? { created_by_name: target.created_by_name } : {}),
          deleted_by: deleterRole,
          deleted_by_name: deleterName,
          deleted_at: new Date().toISOString(),
          bill_id: target.id,
          party_type: 'wholesaler',
          extra_fields: {
            deleted_khata_snapshot: { ...target }
          }
        };
        setDeletedHistory(prev => [delRecord, ...prev]);
        saveDocToShop('deleted_history', delRecord.id, delRecord);

        setWholesalers(prev => prev.filter(w => w.id !== id));
        deleteDocFromShop('wholesaler_bills', id);
      }
    );
  };

  // Customers Khata (Udhaar)
  const addCustomer = (bill: Omit<CustomerBill, 'id' | 'remaining_balance' | 'created_date' | 'status'>) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 نیا کسٹمر کھاتہ بنانے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    rememberTextSuggestion(bill.customer_name, 'customer');
    rememberTextSuggestion(bill.customer_name, 'note');
    const openingAmt = Math.max(0, Number(bill.total_bill) || 0);
    const isZero = openingAmt <= 0;
    const creatorRole = currentUser?.role || 'user';
    const creatorName =
      currentUser?.name ||
      currentUser?.username ||
      (creatorRole === 'admin' ? 'Admin' : creatorRole.charAt(0).toUpperCase() + creatorRole.slice(1));
    const newBill: CustomerBill = {
      ...bill,
      total_bill: openingAmt,
      total_received: 0,
      id: `c-${Date.now()}`,
      remaining_balance: openingAmt,
      created_date: filterDate,
      status: isZero ? 'paid' : 'pending',
      created_by: bill.created_by || creatorRole,
      created_by_name: bill.created_by_name || creatorName
    };
    scheduleDataMutation(
      'add',
      'نیا کسٹمر کھاتہ شامل کیا جا رہا ہے...',
      'Adding Customer Account...',
      () => {
        setCustomers(prev => [newBill, ...prev]);
        saveDocToShop('customer_bills', newBill.id, newBill);

        addDailyTransaction({
          type: 'out',
          amount: openingAmt,
          description: isZero
            ? `Khata Started (Opening Balance: Rs. 0): ${bill.customer_name}`
            : `Credit given to Customer: ${bill.customer_name}`,
          transaction_date: filterDate,
          party_type: 'customer',
          bill_id: newBill.id
        });
      }
    );
  };

  const receiveCustomerPayment = (billId: string, amount: number) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 کسٹمر وصولی ریکارڈ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const target = customers.find(c => c.id === billId);
    if (!target || amount <= 0) return;

    const prevRem = Math.max(0, Number(target.remaining_balance) || 0);
    const prevTotalBill = Math.max(0, Number(target.total_bill) || 0);
    const prevReceived =
      typeof target.total_received === 'number'
        ? Math.max(0, target.total_received)
        : Math.max(0, prevTotalBill - prevRem);

    const newRem = Math.max(0, prevRem - amount);
    const nextReceived = prevReceived + amount;
    // Always preserve & accumulate total credit ever given so Total Di Gayi Rakam never drops to 0 on payment!
    const nextTotalBill = Math.max(prevTotalBill, nextReceived + newRem);
    const newStatus = newRem <= 0 ? 'paid' : 'pending';

    scheduleDataMutation(
      'edit',
      'کسٹمر وصولی ریکارڈ کی جا رہی ہے...',
      'Recording Customer Payment...',
      () => {
        setCustomers(prev =>
          prev.map(c => {
            if (c.id === billId) {
              const upd: CustomerBill = {
                ...c,
                total_bill: nextTotalBill,
                total_received: nextReceived,
                remaining_balance: newRem,
                status: newStatus as any
              };
              saveDocToShop('customer_bills', upd.id, upd);
              return upd;
            }
            return c;
          })
        );

        addDailyTransaction({
          type: 'in',
          amount,
          description: `Payment Received from Customer: ${target.customer_name}`,
          transaction_date: filterDate,
          party_type: 'customer',
          bill_id: billId
        });
      }
    );
  };

  const payMoreCustomer = (billId: string, amount: number) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 نیا ادھار شامل کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const target = customers.find(c => c.id === billId);
    if (!target || amount <= 0) return;

    scheduleDataMutation(
      'add',
      'کسٹمر کے کھاتے میں نیا ادھار شامل کیا جا رہا ہے...',
      'Adding Customer Credit...',
      () => {
        setCustomers(prev =>
          prev.map(c => {
            if (c.id === billId) {
              const prevRem = Math.max(0, Number(c.remaining_balance) || 0);
              const prevTotal = Math.max(0, Number(c.total_bill) || 0);
              const prevReceived =
                typeof c.total_received === 'number'
                  ? Math.max(0, c.total_received)
                  : Math.max(0, prevTotal - prevRem);
              const nextRem = prevRem + amount;
              const nextTotal = Math.max(prevTotal + amount, prevReceived + nextRem);
              const upd: CustomerBill = {
                ...c,
                total_bill: nextTotal,
                total_received: prevReceived,
                remaining_balance: nextRem,
                status: 'pending' as const
              };
              saveDocToShop('customer_bills', upd.id, upd);
              return upd;
            }
            return c;
          })
        );

        addDailyTransaction({
          type: 'out',
          amount,
          description: `Additional Cash given to Customer: ${target.customer_name}`,
          transaction_date: filterDate,
          party_type: 'customer',
          bill_id: billId
        });
      }
    );
  };

  const updateCustomer = (bill: CustomerBill) => {
    if (!ensureStaffActionUnlocked('allowManageBills', '🔒 کسٹمر کھاتہ ایڈٹ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    rememberTextSuggestion(bill.customer_name, 'customer');
    rememberTextSuggestion(bill.customer_name, 'note');
    scheduleDataMutation(
      'edit',
      'کسٹمر کھاتہ اپڈیٹ کیا جا رہا ہے...',
      'Updating Customer Account...',
      () => {
        setCustomers(prev => prev.map(c => (c.id === bill.id ? bill : c)));
        saveDocToShop('customer_bills', bill.id, bill);
      }
    );
  };

  const deleteCustomer = (id: string) => {
    if (!ensureStaffActionUnlocked('allowDeleteEntry', '🔒 کسٹمر کھاتہ ڈیلیٹ کرنے کی اجازت لاک (Locked) ہے۔')) {
      return;
    }
    const target = customers.find(c => c.id === id);
    if (!target) return;

    scheduleDataMutation(
      'delete',
      'کسٹمر کھاتہ حذف کیا جا رہا ہے...',
      'Deleting Customer Account...',
      () => {
        const deleterRole = currentUser?.role || 'user';
        const deleterName =
          currentUser?.name ||
          currentUser?.username ||
          (deleterRole === 'admin' ? 'Admin' : deleterRole.charAt(0).toUpperCase() + deleterRole.slice(1));
        const delRecord: DeletedHistoryRecord = {
          id: `del-${Date.now()}`,
          original_id: target.id,
          source: 'customer_khata',
          type: 'khata_account',
          amount: Math.max(0, Number(target.remaining_balance) || 0),
          note: `Khata Deleted (Customer): ${target.customer_name}`,
          transaction_date: target.created_date || filterDate,
          ...(target.created_by ? { created_by: target.created_by, created_by_role: target.created_by } : {}),
          ...(target.created_by_name ? { created_by_name: target.created_by_name } : {}),
          deleted_by: deleterRole,
          deleted_by_name: deleterName,
          deleted_at: new Date().toISOString(),
          bill_id: target.id,
          party_type: 'customer',
          extra_fields: {
            deleted_khata_snapshot: { ...target }
          }
        };
        setDeletedHistory(prev => [delRecord, ...prev]);
        saveDocToShop('deleted_history', delRecord.id, delRecord);

        setCustomers(prev => prev.filter(c => c.id !== id));
        deleteDocFromShop('customer_bills', id);
      }
    );
  };

  // Easyload Ledger
  const saveEasyloadRecord = (dateStr: string, updates: Partial<EasyloadRecord>) => {
    if (
      !isExecutingScheduledMutationRef.current &&
      !ensureStaffActionUnlocked('allowEditEntry', '🔒 ایزی لوڈ ریکارڈ محفوظ / تبدیل کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return;
    }
    scheduleDataMutation(
      'edit',
      'ایزی لوڈ ریکارڈ محفوظ کیا جا رہا ہے...',
      'Saving Easyload Record...',
      () => {
        setEasyloadRecords(prev => {
          const existing = prev[dateStr] || {
            date_recorded: dateStr,
            jazz_opening: 0,
            jazz_purchase: 0,
            jazz_closing: 0,
            telenor_opening: 0,
            telenor_purchase: 0,
            telenor_closing: 0,
            zong_opening: 0,
            zong_purchase: 0,
            zong_closing: 0,
            ufone_opening: 0,
            ufone_purchase: 0,
            ufone_closing: 0,
            total_commission_earned: 0
          };
          const merged = {
            ...existing,
            ...updates
          };
          saveDocToShop('easyload_records', dateStr, merged);
          return {
            ...prev,
            [dateStr]: merged
          };
        });
      }
    );
  };

  const getEasyloadCommissionRates = useCallback(
    (dateStr?: string): EasyloadCommissionRates =>
      resolveCommissionRatesForDate(easyloadCommissionConfig, dateStr || filterDate),
    [easyloadCommissionConfig, filterDate]
  );

  const updateEasyloadCommissionConfig = (params: {
    dateStr: string;
    rates: Partial<Record<CommissionRateKey, unknown>>;
    mode: EasyloadCommissionApplyMode;
  }): { success: boolean; error?: string } => {
    const isAdminAccount = Boolean(
      currentUser?.isGoogleUser ||
      currentUser?.role === 'admin' ||
      currentUser?.role === 'super_admin'
    );
    if (!isAdminAccount) {
      return {
        success: false,
        error: '🔒 کمیشن % صرف دکان کا مالک (Admin) تبدیل کر سکتا ہے۔'
      };
    }

    const updatedBy = currentUser?.name || currentUser?.username || 'Admin';
    const nextConfig = applyCommissionConfigChange(easyloadCommissionConfig, {
      dateStr: params.dateStr,
      rates: params.rates,
      mode: params.mode,
      updatedBy
    });

    scheduleDataMutation(
      'edit',
      'ایزی لوڈ کمیشن % محفوظ کیا جا رہا ہے...',
      'Saving EasyLoad Commissions...',
      () => {
        setEasyloadCommissionConfig(nextConfig);

        const recalc = recalculateEasyloadTransactionsForCommissionChange({
          dailyTransactions,
          easyloadRecords,
          nextConfig,
          mode: params.mode,
          targetDate: params.dateStr
        });

        if (recalc.updatedDailyTransactions.length > 0) {
          setDailyTransactions(recalc.nextDailyTransactions);
          for (const updatedTx of recalc.updatedDailyTransactions) {
            saveDocToShop('daily_transactions', updatedTx.id, updatedTx);
          }
        }
        if (recalc.updatedRecordDates.length > 0) {
          setEasyloadRecords(recalc.nextEasyloadRecords);
          for (const recDate of recalc.updatedRecordDates) {
            const rec = recalc.nextEasyloadRecords[recDate];
            if (rec) {
              saveDocToShop('easyload_records', recDate, rec);
            }
          }
        }

        if (currentShopId && !isDemoMode) {
          try {
            localStorage.setItem(
              `taj_pos_${currentShopId}_easyload_commissions`,
              JSON.stringify(nextConfig)
            );
            localStorage.setItem(
              `taj_pos_pending_easyload_comm_${currentShopId}`,
              JSON.stringify(nextConfig)
            );
          } catch {}

          setCurrentShop(prev => (prev ? { ...prev, easyload_commission_config: nextConfig } : prev));

          if (typeof navigator === 'undefined' || navigator.onLine) {
            const cleanCommPayload = sanitizeForFirestore({
              easyload_commission_config: nextConfig
            });
            void (async () => {
              let synced = false;
              try {
                await withTimeout(
                  setDoc(doc(db, 'shops', currentShopId), cleanCommPayload, { merge: true }),
                  4500,
                  'saveCommissionConfigCloud'
                );
                synced = true;
              } catch {
                try {
                  let authToken: string | null = null;
                  try {
                    if (auth.currentUser) {
                      authToken = await auth.currentUser.getIdToken();
                    }
                  } catch {}
                  const restTarget = {
                    projectId: firebaseConfig.projectId,
                    databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
                    apiKey: firebaseConfig.apiKey,
                    authToken
                  };
                  const restRes = await patchFirestoreDocDirect(
                    restTarget,
                    `shops/${encodeURIComponent(currentShopId)}`,
                    cleanCommPayload,
                    6500
                  );
                  synced = restRes.ok;
                } catch {}
              }
              if (synced) {
                try {
                  localStorage.removeItem(`taj_pos_pending_easyload_comm_${currentShopId}`);
                } catch {}
              }
            })();
          }
        }
      }
    );

    return { success: true };
  };

  const saveEasyloadPurchase = (
    network: 'jazz' | 'telenor' | 'zong' | 'ufone',
    amount: number,
    note?: string
  ) => {
    if (
      !isExecutingScheduledMutationRef.current &&
      !ensureStaffActionUnlocked('allowAddEntry', '🔒 ایزی لوڈ انٹری شامل کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return;
    }
    if (amount <= 0) return;
    if (note) {
      rememberTextSuggestion(note, 'note');
    }
    const activeCommissionRate = resolveCommissionRateForDate(
      easyloadCommissionConfig,
      filterDate,
      network
    );
    const breakdown = calculateEasyloadPurchaseBreakdown(amount, activeCommissionRate);
    const cleanNote = note?.trim() || '';
    const finalDesc = formatEasyloadPurchaseDescription(
      network,
      breakdown.paidAmount,
      breakdown.simBalanceAdded,
      cleanNote
    );

    scheduleDataMutation(
      'add',
      'ایزی لوڈ خریداری ریکارڈ کی جا رہی ہے...',
      'Recording Easyload Purchase...',
      () => {
        addDailyTransaction({
          type: 'out',
          amount: breakdown.paidAmount,
          description: finalDesc,
          transaction_date: filterDate,
          extra_fields: {
            easyload_purchase: {
              network,
              paidAmount: breakdown.paidAmount,
              commissionPercent: breakdown.commissionPercent,
              commissionEarned: breakdown.commissionEarned,
              simBalanceAdded: breakdown.simBalanceAdded,
              ...(cleanNote ? { note: cleanNote } : {})
            }
          }
        });

        setEasyloadRecords(prev => {
          const { nextRecords, updatedRecord } = applyEasyloadPurchaseDelta(
            prev,
            filterDate,
            network,
            breakdown.simBalanceAdded,
            breakdown.commissionEarned
          );
          saveDocToShop('easyload_records', filterDate, updatedRecord);
          return nextRecords;
        });
      }
    );
  };

  // Bottle / POS Stock Inventory
  const addBottleItem = (
    item: Omit<BottleItem, 'id' | 'total_stock'> & {
      initial_stock?: number;
      purchase_note?: string;
    }
  ) => {
    if (!ensureStaffActionUnlocked('allowManagePrices', '🔒 ریٹ لسٹ میں نیا آئٹم شامل کرنے کی اجازت لاک (Locked) ہے۔')) {
      return false;
    }
    const exists = bottleItems.some(b => b.item_name.toLowerCase().trim() === item.item_name.toLowerCase().trim());
    if (exists) return false;
    rememberTextSuggestion(item.item_name, 'item');

    const { initial_stock, purchase_note, ...cleanItem } = item;
    const openingQty = Math.max(0, Math.round((Number(initial_stock) || 0) * 1000) / 1000);
    const itemId = `b-${Date.now()}`;
    const newItem: BottleItem = {
      ...cleanItem,
      id: itemId,
      total_stock: openingQty
    };

    const openingRate =
      typeof newItem.purchase_rate === 'number' && Number.isFinite(newItem.purchase_rate)
        ? newItem.purchase_rate
        : Number(newItem.commission_per_unit || 0);
    const openingTx: StockTransaction | null =
      openingQty > 0
        ? {
            id: `st-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            item_id: itemId,
            item_name: newItem.item_name,
            user_name: currentUser?.name || currentUser?.username || 'Admin',
            action_type: 'add',
            movement_type: 'purchase',
            quantity: openingQty,
            purchase_rate: openingRate,
            total_amount: Math.round(openingQty * openingRate * 100) / 100,
            ...(newItem.unit ? { unit_label: newItem.unit } : {}),
            note:
              (purchase_note || '').trim() ||
              (openingRate > 0 ? `Opening Stock @ Rs. ${openingRate}` : 'Opening Stock Added'),
            created_at: new Date().toISOString()
          }
        : null;

    scheduleDataMutation(
      'add',
      'نیا آئٹم شامل کیا جا رہا ہے...',
      'Adding New Item...',
      () => {
        setBottleItems(prev => [...prev, newItem]);
        saveDocToShop('bottle_items', newItem.id, newItem);
        if (openingTx) {
          setStockTransactions(prev => [openingTx, ...prev]);
          saveDocToShop('stock_transactions', openingTx.id, openingTx);
        }
      }
    );
    return true;
  };

  const updateBottleItem = (item: BottleItem) => {
    if (!ensureStaffActionUnlocked('allowManagePrices', '🔒 ریٹ لسٹ میں تبدیلی کرنے کی اجازت لاک (Locked) ہے۔')) {
      return false;
    }
    const dup = bottleItems.some(b => b.id !== item.id && b.item_name.toLowerCase().trim() === item.item_name.toLowerCase().trim());
    if (dup) return false;
    rememberTextSuggestion(item.item_name, 'item');

    scheduleDataMutation(
      'edit',
      'آئٹم کی تفصیلات اپڈیٹ کی جا رہی ہیں...',
      'Updating Item Details...',
      () => {
        setBottleItems(prev => prev.map(b => (b.id === item.id ? item : b)));
        saveDocToShop('bottle_items', item.id, item);
      }
    );
    return true;
  };

  const deleteBottleItem = (id: string) => {
    if (
      !ensureStaffActionUnlocked('allowDeleteEntry', '🔒 آئٹم ڈیلیٹ کرنے کی اجازت لاک (Locked) ہے۔') ||
      !ensureStaffActionUnlocked('allowManagePrices', '🔒 ریٹ لسٹ میں تبدیلی کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return;
    }
    const targetItem = bottleItems.find(b => b.id === id);
    scheduleDataMutation(
      'delete',
      'آئٹم حذف کیا جا رہا ہے...',
      'Deleting Item...',
      () => {
        if (!isDemoMode && currentShopId && currentShopId !== 'demo_shop_shared' && targetItem) {
          archivePermanentDeleteEntry({
            shopId: currentShopId,
            shopName: currentShop?.shop_name || currentUser?.shopName || 'Shop',
            ownerName: currentShop?.owner_name || '',
            ownerEmail: currentShop?.owner_email || currentUser?.email || '',
            originalId: targetItem.id,
            source: 'bottle_item',
            type: 'item_delete',
            amount: Number(targetItem.unit_price || 0),
            note: `Item: ${targetItem.item_name} (${targetItem.category || 'General'}) — Stock: ${targetItem.total_stock}, Retail: Rs.${targetItem.unit_price}, Wholesale: Rs.${targetItem.commission_per_unit}`,
            transactionDate: getTodayDateString(),
            originallyDeletedBy: currentUser?.name || currentUser?.username || 'admin',
            originallyDeletedAt: new Date().toISOString(),
            permanentlyDeletedBy: currentUser?.name || currentUser?.username || 'admin',
            permanentlyDeletedByRole: currentUser?.role || 'user',
            extraFields: {
              category: targetItem.category,
              total_stock: targetItem.total_stock,
              unit_price: targetItem.unit_price,
              wholesale_price: targetItem.commission_per_unit,
              salesman_price: targetItem.salesman_price
            }
          });
        }
        setBottleItems(prev => prev.filter(b => b.id !== id));
        deleteDocFromShop('bottle_items', id);
      }
    );
  };

  const updateItemStock = (
    itemId: string,
    qty: number,
    type: 'add' | 'remove',
    note?: string,
    meta?: StockTransactionMeta
  ) => {
    if (
      !isExecutingScheduledMutationRef.current &&
      !ensureStaffActionUnlocked('allowManageStock', '🔒 اسٹاک جمع یا کم کرنے کی اجازت لاک (Locked) ہے۔')
    ) {
      return false;
    }
    const item = bottleItems.find(b => b.id === itemId);
    if (!item) return false;
    if (note) {
      rememberTextSuggestion(note, 'note');
    }

    if (type === 'remove' && qty > item.total_stock) {
      return false; // Insufficient stock
    }

    const newStock = Math.round(
      (type === 'add' ? item.total_stock + qty : item.total_stock - qty) * 1000
    ) / 1000;
    const resolvedMovementType =
      meta?.movement_type || (type === 'add' ? 'purchase' : 'sale');
    const shouldUpdatePurchaseRate =
      type === 'add' &&
      resolvedMovementType === 'purchase' &&
      meta?.updateItemPurchaseRate !== false &&
      typeof meta?.purchase_rate === 'number' &&
      Number.isFinite(meta.purchase_rate) &&
      meta.purchase_rate >= 0;

    const updatedItem: BottleItem = {
      ...item,
      total_stock: newStock,
      ...(shouldUpdatePurchaseRate ? { purchase_rate: meta!.purchase_rate } : {})
    };

    const resolvedRate =
      resolvedMovementType === 'purchase' ||
      resolvedMovementType === 'damage' ||
      resolvedMovementType === 'supplier_return'
        ? meta?.purchase_rate ?? item.purchase_rate ?? item.commission_per_unit
        : meta?.unit_rate ?? item.unit_price;
    const resolvedTotal =
      typeof meta?.total_amount === 'number' && Number.isFinite(meta.total_amount)
        ? meta.total_amount
        : Math.round(qty * Number(resolvedRate || 0) * 100) / 100;

    const newTx: StockTransaction = {
      id: `st-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      item_id: itemId,
      item_name: item.item_name,
      user_name: currentUser?.name || currentUser?.username || 'Staff',
      action_type: type,
      movement_type: resolvedMovementType,
      quantity: qty,
      note: note || (type === 'add' ? 'Stock Added' : 'Stock Out'),
      created_at: new Date().toISOString(),
      ...(typeof meta?.purchase_rate === 'number' && Number.isFinite(meta.purchase_rate)
        ? { purchase_rate: meta.purchase_rate }
        : typeof item.purchase_rate === 'number' && Number.isFinite(item.purchase_rate)
        ? { purchase_rate: item.purchase_rate }
        : {}),
      ...(typeof meta?.unit_rate === 'number' && Number.isFinite(meta.unit_rate)
        ? { unit_rate: meta.unit_rate }
        : type === 'remove'
        ? { unit_rate: item.unit_price }
        : {}),
      ...(Number.isFinite(resolvedTotal) ? { total_amount: resolvedTotal } : {}),
      ...(meta?.bill_id ? { bill_id: meta.bill_id } : {}),
      ...(meta?.customer_name ? { customer_name: meta.customer_name } : {}),
      ...(typeof meta?.bill_discount === 'number' ? { bill_discount: meta.bill_discount } : {}),
      ...(typeof meta?.bill_paid === 'number' ? { bill_paid: meta.bill_paid } : {}),
      ...(meta?.unit_label || item.unit ? { unit_label: meta?.unit_label || item.unit } : {})
    };

    scheduleDataMutation(
      type === 'add' ? 'add' : 'edit',
      'اسٹاک ریکارڈ اپڈیٹ کیا جا رہا ہے...',
      'Updating Stock Inventory...',
      () => {
        setBottleItems(prev =>
          prev.map(b => (b.id === itemId ? updatedItem : b))
        );
        saveDocToShop('bottle_items', itemId, updatedItem);
        setStockTransactions(prev => [newTx, ...prev]);
        saveDocToShop('stock_transactions', newTx.id, newTx);
      }
    );
    return true;
  };

  // Trash & Audit
  const preValidateDeletedEntryRestore = (id: string): boolean => {
    const item = deletedHistory.find(d => d.id === id);
    if (!item) return false;

    const validation = validateParentKhataExists(
      {
        id: item.id,
        billId: item.bill_id,
        partyType: item.party_type,
        source: item.source,
        transactionType: item.type,
        amount: item.amount,
        description: item.note,
        transactionDate: item.transaction_date
      },
      'restore_deleted_entry',
      { customers, wholesalers }
    );

    if (!validation.valid) {
      handleOrphanedReversalException(validation.exception);
      return false;
    }

    return true;
  };

  const restoreDeletedEntry = (id: string, targetDate?: string): boolean => {
    const item = deletedHistory.find(d => d.id === id);
    if (!item) return false;

    const restoreDate =
      targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)
        ? targetDate
        : item.transaction_date;

    const guardResult = executeWithPreReversalGuard({
      target: {
        id: item.id,
        billId: item.bill_id,
        partyType: item.party_type,
        source: item.source,
        transactionType: item.type,
        amount: item.amount,
        description: item.note,
        transactionDate: restoreDate
      },
      operation: 'restore_deleted_entry',
      store: { customers, wholesalers },
      onOrphanedException: handleOrphanedReversalException,
      onExecute: () => {
        scheduleDataMutation(
          'edit',
          'ڈیلیٹ شدہ ریکارڈ بحال کیا جا رہا ہے...',
          'Restoring Deleted Entry...',
          () => {
            const restorerRole = currentUser?.role || 'user';
            const restorerName =
              currentUser?.name ||
              currentUser?.username ||
              (restorerRole === 'admin'
                ? 'Admin'
                : restorerRole.charAt(0).toUpperCase() + restorerRole.slice(1));
            const restoredAtIso = new Date().toISOString();

            // Always preserve the original creator who originally added this entry
            const origCreatedBy = item.created_by || item.created_by_role || item.deleted_by || 'user';
            const origCreatedByRole = item.created_by_role || item.created_by || 'user';
            const origCreatedByName =
              item.created_by_name ||
              item.created_by_designation ||
              (origCreatedBy === 'admin'
                ? 'Admin'
                : origCreatedBy.charAt(0).toUpperCase() + origCreatedBy.slice(1));
            const origDeletedBy = item.deleted_by || 'user';
            const origDeletedByName =
              item.deleted_by_name ||
              (origDeletedBy === 'admin'
                ? 'Admin'
                : origDeletedBy.charAt(0).toUpperCase() + origDeletedBy.slice(1));

            const restoreAuditMeta = {
              deleted_by: origDeletedBy,
              deleted_by_name: origDeletedByName,
              deleted_at: item.deleted_at,
              restored_by: restorerRole,
              restored_by_name: restorerName,
              restored_at: restoredAtIso
            };

            if (item.source === 'shop_cash') {
              addDailyTransaction({
                type: item.type as any,
                amount: item.amount,
                description: item.note,
                transaction_date: restoreDate,
                bill_id: item.bill_id,
                party_type: item.party_type,
                created_by: origCreatedBy,
                created_by_name: origCreatedByName,
                ...(item.created_at ? { created_at: item.created_at } : {}),
                ...restoreAuditMeta,
                ...(item.extra_fields ? { extra_fields: item.extra_fields } : {})
              });

              // If restoring a deleted EasyLoad Purchase, re-apply its SIM balance & commission cleanly
              const restoredLoadMeta = parseEasyloadPurchaseFromTransaction({
                type: item.type,
                amount: item.amount,
                note: item.note,
                extra_fields: item.extra_fields
              });
              if (restoredLoadMeta) {
                setEasyloadRecords(prevLoad => {
                  const { nextRecords, updatedRecord } = applyEasyloadPurchaseDelta(
                    prevLoad,
                    restoreDate,
                    restoredLoadMeta.network,
                    restoredLoadMeta.simBalanceAdded,
                    restoredLoadMeta.commissionEarned
                  );
                  saveDocToShop('easyload_records', restoreDate, updatedRecord);
                  return nextRecords;
                });
              }
            } else if (item.source === 'back_cash') {
              addBackCash({
                type: item.type as any,
                amount: item.amount,
                note: item.note,
                transaction_date: restoreDate,
                created_by: origCreatedBy,
                created_by_role: origCreatedByRole,
                created_by_name: origCreatedByName,
                ...(item.created_by_designation ? { created_by_designation: item.created_by_designation } : {}),
                ...(item.created_at ? { created_at: item.created_at } : {}),
                ...restoreAuditMeta,
                ...(item.extra_fields ? { extra_fields: item.extra_fields } : {})
              });
            } else if (item.source === 'customer_khata') {
              if (item.type === 'khata_account') {
                const snap = item.extra_fields?.deleted_khata_snapshot as Partial<CustomerBill> | undefined;
                const restoredId = snap?.id || item.bill_id || item.original_id || `c-${Date.now()}`;
                const restoredRem = Math.max(0, Number(snap?.remaining_balance ?? item.amount) || 0);
                const restoredRec = Math.max(0, Number(snap?.total_received) || 0);
                const restoredTotal = Math.max(
                  Number(snap?.total_bill) || 0,
                  restoredRec + restoredRem
                );
                const fallbackName =
                  (item.note || '').replace(/^Khata Deleted \(Customer\):\s*/i, '').trim() || 'Restored Customer';
                const restoredCustomer: CustomerBill = {
                  ...(snap || {}),
                  id: restoredId,
                  customer_name: snap?.customer_name || fallbackName,
                  total_bill: restoredTotal,
                  total_received: restoredRec,
                  remaining_balance: restoredRem,
                  created_date: snap?.created_date || restoreDate,
                  status: restoredRem <= 0 ? 'paid' : 'pending',
                  created_by: snap?.created_by || item.created_by || origCreatedBy,
                  created_by_name: snap?.created_by_name || item.created_by_name || origCreatedByName
                };
                setCustomers(prev =>
                  prev.some(c => c.id === restoredCustomer.id)
                    ? prev.map(c => (c.id === restoredCustomer.id ? restoredCustomer : c))
                    : [restoredCustomer, ...prev]
                );
                saveDocToShop('customer_bills', restoredCustomer.id, restoredCustomer);
              } else {
                const stripKhataReversalMeta = (extra?: Record<string, any>) => {
                  if (!extra) return undefined;
                  const {
                    khata_reversed_on_delete: _rev,
                    khata_reversed_rem_delta: _remDelta,
                    khata_reversed_total_delta: _totalDelta,
                    ...rest
                  } = extra;
                  return Object.keys(rest).length > 0 ? rest : undefined;
                };
                const cleanedExtra = stripKhataReversalMeta(item.extra_fields);

                addDailyTransaction({
                  type: item.type as any,
                  amount: item.amount,
                  description: item.note,
                  transaction_date: restoreDate,
                  bill_id: item.bill_id,
                  party_type: item.party_type || 'customer',
                  created_by: origCreatedBy,
                  created_by_name: origCreatedByName,
                  ...(item.created_at ? { created_at: item.created_at } : {}),
                  ...restoreAuditMeta,
                  ...(cleanedExtra ? { extra_fields: cleanedExtra } : {})
                });
                if (item.bill_id && item.type === 'in') {
                  setCustomers(prev =>
                    prev.map(c => {
                      if (c.id === item.bill_id) {
                        const prevTotal = Math.max(0, Number(c.total_bill) || 0);
                        const prevRem = Math.max(0, Number(c.remaining_balance) || 0);
                        const prevRec =
                          typeof c.total_received === 'number'
                            ? Math.max(0, c.total_received)
                            : Math.max(0, prevTotal - prevRem);
                        const newRem = Math.max(0, prevRem - item.amount);
                        const nextRec = prevRec + item.amount;
                        const nextTotal = Math.max(prevTotal, nextRec + newRem);
                        const newStatus = newRem <= 0 ? ('paid' as const) : ('pending' as const);
                        const updated = {
                          ...c,
                          total_bill: nextTotal,
                          total_received: nextRec,
                          remaining_balance: newRem,
                          status: newStatus
                        };
                        saveDocToShop('customer_bills', updated.id, updated);
                        return updated;
                      }
                      return c;
                    })
                  );
                } else if (
                  item.bill_id &&
                  (item.type === 'out' || item.type === 'bill_add') &&
                  item.extra_fields?.khata_reversed_on_delete === true
                ) {
                  const remRestore =
                    typeof item.extra_fields?.khata_reversed_rem_delta === 'number'
                      ? Math.max(0, item.extra_fields.khata_reversed_rem_delta)
                      : item.amount;
                  const totalRestore =
                    typeof item.extra_fields?.khata_reversed_total_delta === 'number'
                      ? Math.max(0, item.extra_fields.khata_reversed_total_delta)
                      : item.amount;
                  setCustomers(prev =>
                    prev.map(c => {
                      if (c.id === item.bill_id) {
                        const prevTotal = Math.max(0, Number(c.total_bill) || 0);
                        const prevRem = Math.max(0, Number(c.remaining_balance) || 0);
                        const prevRec =
                          typeof c.total_received === 'number'
                            ? Math.max(0, c.total_received)
                            : Math.max(0, prevTotal - prevRem);
                        const nextRem = prevRem + remRestore;
                        const nextTotal = Math.max(prevTotal + totalRestore, prevRec + nextRem);
                        const newStatus = nextRem <= 0 ? ('paid' as const) : ('pending' as const);
                        const updated = {
                          ...c,
                          total_bill: nextTotal,
                          total_received: prevRec,
                          remaining_balance: nextRem,
                          status: newStatus
                        };
                        saveDocToShop('customer_bills', updated.id, updated);
                        return updated;
                      }
                      return c;
                    })
                  );
                }
              }
            } else if (item.source === 'wholesaler_khata') {
              if (item.type === 'khata_account') {
                const snap = item.extra_fields?.deleted_khata_snapshot as Partial<WholesalerBill> | undefined;
                const restoredId = snap?.id || item.bill_id || item.original_id || `w-${Date.now()}`;
                const restoredRem = Math.max(0, Number(snap?.remaining_balance ?? item.amount) || 0);
                const restoredPaid = Math.max(0, Number(snap?.total_paid) || 0);
                const restoredTotal = Math.max(
                  Number(snap?.total_bill) || 0,
                  restoredPaid + restoredRem
                );
                const fallbackName =
                  (item.note || '').replace(/^Khata Deleted \(Wholesaler\):\s*/i, '').trim() || 'Restored Wholesaler';
                const restoredWholesaler: WholesalerBill = {
                  ...(snap || {}),
                  id: restoredId,
                  customer_name: snap?.customer_name || fallbackName,
                  total_bill: restoredTotal,
                  total_paid: restoredPaid,
                  remaining_balance: restoredRem,
                  created_date: snap?.created_date || restoreDate,
                  status: restoredRem <= 0 ? 'paid' : 'pending',
                  created_by: snap?.created_by || item.created_by || origCreatedBy,
                  created_by_name: snap?.created_by_name || item.created_by_name || origCreatedByName
                };
                setWholesalers(prev =>
                  prev.some(w => w.id === restoredWholesaler.id)
                    ? prev.map(w => (w.id === restoredWholesaler.id ? restoredWholesaler : w))
                    : [restoredWholesaler, ...prev]
                );
                saveDocToShop('wholesaler_bills', restoredWholesaler.id, restoredWholesaler);
              } else {
                const stripKhataReversalMeta = (extra?: Record<string, any>) => {
                  if (!extra) return undefined;
                  const {
                    khata_reversed_on_delete: _rev,
                    khata_reversed_rem_delta: _remDelta,
                    khata_reversed_total_delta: _totalDelta,
                    ...rest
                  } = extra;
                  return Object.keys(rest).length > 0 ? rest : undefined;
                };
                const cleanedExtra = stripKhataReversalMeta(item.extra_fields);

                addDailyTransaction({
                  type: item.type as any,
                  amount: item.amount,
                  description: item.note,
                  transaction_date: restoreDate,
                  bill_id: item.bill_id,
                  party_type: item.party_type || 'wholesaler',
                  created_by: origCreatedBy,
                  created_by_name: origCreatedByName,
                  ...(item.created_at ? { created_at: item.created_at } : {}),
                  ...restoreAuditMeta,
                  ...(cleanedExtra ? { extra_fields: cleanedExtra } : {})
                });
                if (item.bill_id && item.type === 'out') {
                  setWholesalers(prev =>
                    prev.map(w => {
                      if (w.id === item.bill_id) {
                        const prevTotal = Math.max(0, Number(w.total_bill) || 0);
                        const prevRem = Math.max(0, Number(w.remaining_balance) || 0);
                        const prevPaid =
                          typeof w.total_paid === 'number'
                            ? Math.max(0, w.total_paid)
                            : Math.max(0, prevTotal - prevRem);
                        const newRem = Math.max(0, prevRem - item.amount);
                        const nextPaid = prevPaid + item.amount;
                        const nextTotal = Math.max(prevTotal, nextPaid + newRem);
                        const newStatus = newRem <= 0 ? ('paid' as const) : ('pending' as const);
                        const updated = {
                          ...w,
                          total_bill: nextTotal,
                          total_paid: nextPaid,
                          remaining_balance: newRem,
                          status: newStatus
                        };
                        saveDocToShop('wholesaler_bills', updated.id, updated);
                        return updated;
                      }
                      return w;
                    })
                  );
                } else if (
                  item.bill_id &&
                  item.type === 'bill_add' &&
                  item.extra_fields?.khata_reversed_on_delete === true
                ) {
                  const remRestore =
                    typeof item.extra_fields?.khata_reversed_rem_delta === 'number'
                      ? Math.max(0, item.extra_fields.khata_reversed_rem_delta)
                      : item.amount;
                  const totalRestore =
                    typeof item.extra_fields?.khata_reversed_total_delta === 'number'
                      ? Math.max(0, item.extra_fields.khata_reversed_total_delta)
                      : item.amount;
                  setWholesalers(prev =>
                    prev.map(w => {
                      if (w.id === item.bill_id) {
                        const prevTotal = Math.max(0, Number(w.total_bill) || 0);
                        const prevRem = Math.max(0, Number(w.remaining_balance) || 0);
                        const prevPaid =
                          typeof w.total_paid === 'number'
                            ? Math.max(0, w.total_paid)
                            : Math.max(0, prevTotal - prevRem);
                        const nextRem = prevRem + remRestore;
                        const nextTotal = Math.max(prevTotal + totalRestore, prevPaid + nextRem);
                        const newStatus = nextRem <= 0 ? ('paid' as const) : ('pending' as const);
                        const updated = {
                          ...w,
                          total_bill: nextTotal,
                          total_paid: prevPaid,
                          remaining_balance: nextRem,
                          status: newStatus
                        };
                        saveDocToShop('wholesaler_bills', updated.id, updated);
                        return updated;
                      }
                      return w;
                    })
                  );
                }
              }
            }

            setDeletedHistory(prev => prev.filter(d => d.id !== id));
            deleteDocFromShop('deleted_history', id);
          }
        );
      }
    });

    return guardResult.executed;
  };

  const permanentDeleteEntry = (id: string) => {
    const targetDeleted = deletedHistory.find(d => d.id === id);
    scheduleDataMutation(
      'delete',
      'ریکارڈ مستقل طور پر حذف کیا جا رہا ہے...',
      'Permanently Deleting Entry...',
      () => {
        if (!isDemoMode && currentShopId && currentShopId !== 'demo_shop_shared' && targetDeleted) {
          archivePermanentDeleteEntry({
            shopId: currentShopId,
            shopName: currentShop?.shop_name || currentUser?.shopName || 'Shop',
            ownerName: currentShop?.owner_name || '',
            ownerEmail: currentShop?.owner_email || currentUser?.email || '',
            originalId: targetDeleted.original_id || targetDeleted.id,
            deletedLogId: targetDeleted.id,
            source: targetDeleted.source,
            type: targetDeleted.type,
            amount: Number(targetDeleted.amount || 0),
            note: targetDeleted.note || 'No Description',
            transactionDate: targetDeleted.transaction_date || getTodayDateString(),
            partyType: targetDeleted.party_type || 'none',
            billId: targetDeleted.bill_id || '',
            originallyDeletedBy: targetDeleted.deleted_by || 'unknown',
            originallyDeletedAt: targetDeleted.deleted_at || '',
            permanentlyDeletedBy: currentUser?.name || currentUser?.username || 'admin',
            permanentlyDeletedByRole: currentUser?.role || 'admin',
            extraFields: targetDeleted.extra_fields || null
          });
        }
        setDeletedHistory(prev => prev.filter(d => d.id !== id));
        deleteDocFromShop('deleted_history', id);
      }
    );
  };

  const markAllEditsAsRead = () => {
    const logsToPersist = editHistory.filter(e => !e.is_read);
    setEditHistory(prev => prev.map(e => ({ ...e, is_read: true })));
    logsToPersist.forEach(e => {
      saveDocToShop('edit_history', e.id, { ...e, is_read: true });
    });
  };

  const markEditLogsAsRead = (logIds: string[]) => {
    if (!Array.isArray(logIds) || logIds.length === 0) return;
    const idSet = new Set(logIds);
    const logsToPersist = editHistory.filter(e => idSet.has(e.id) && !e.is_read);
    setEditHistory(prev => prev.map(e => (idSet.has(e.id) ? { ...e, is_read: true } : e)));
    logsToPersist.forEach(e => {
      saveDocToShop('edit_history', e.id, { ...e, is_read: true });
    });
  };

  // Cart / POS billing
  const addToCart = (item: BottleItem) => {
    const liveProduct = bottleItems.find(b => b.id === item.id);
    const availableStock = liveProduct ? liveProduct.total_stock : item.total_stock;
    if (availableStock <= 0) return;

    setCart(prev => {
      const existing = prev.find(i => i.id === item.id);
      if (existing) {
        if (existing.qty >= availableStock) {
          return prev;
        }
        return prev.map(i => (i.id === item.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { id: item.id, name: item.item_name, price: item.unit_price, qty: 1 }];
    });
  };

  const updateCartQty = (id: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(id);
      return;
    }
    const liveProduct = bottleItems.find(b => b.id === id);
    const maxStock = liveProduct ? liveProduct.total_stock : Infinity;
    if (maxStock <= 0) {
      removeFromCart(id);
      return;
    }
    const safeQty = Math.min(qty, maxStock);
    setCart(prev => prev.map(i => (i.id === id ? { ...i, qty: safeQty } : i)));
  };

  const removeFromCart = (id: string) => {
    setCart(prev => prev.filter(i => i.id !== id));
  };

  const clearCart = () => setCart([]);

  const completeSale = () => {
    if (cart.length === 0) {
      return { success: false, error: 'Cart khali hai! Pehle items add karein.' };
    }

    // Strict stock verification before touching inventory or Shop Cash
    for (const cartItem of cart) {
      const product = bottleItems.find(b => b.id === cartItem.id);
      if (!product) {
        return {
          success: false,
          error: `"${cartItem.name}" inventory mein maujood nahi hai.`
        };
      }
      if (cartItem.qty > product.total_stock) {
        return {
          success: false,
          error: `"${cartItem.name}" ka sirf ${product.total_stock} stock maujood hai (Cart mein ${cartItem.qty} hain).`
        };
      }
    }

    const cartSnapshot = [...cart];
    const total = cartSnapshot.reduce((acc, item) => acc + item.price * item.qty, 0);
    const saleId = `SALE-${Date.now().toString().slice(-6)}`;

    clearCart();

    scheduleDataMutation(
      'add',
      'بل اور سیل ریکارڈ محفوظ کیا جا رہا ہے...',
      'Completing Sale & Updating Cash...',
      () => {
        cartSnapshot.forEach(item => {
          updateItemStock(item.id, item.qty, 'remove', `Sale Bill #${saleId}`);
        });

        addDailyTransaction({
          type: 'in',
          amount: total,
          description: `Sale: Bill #${saleId} (${cartSnapshot.map(c => `${c.name} x${c.qty}`).join(', ')})`,
          transaction_date: filterDate
        });
      }
    );

    return { success: true, saleId, total };
  };

  const completeItemWisePosBill: POSContextType['completeItemWisePosBill'] = payload => {
    if (!payload.items || payload.items.length === 0) {
      return { success: false, error: 'Bill khali hai! Pehle kam az kam 1 item add karein.' };
    }

    // Aggregate quantities per itemId for strict stock verification
    const qtyByItemId = new Map<string, number>();
    for (const line of payload.items) {
      const safeQty = Math.round((Number(line.qty) || 0) * 1000) / 1000;
      if (!Number.isFinite(safeQty) || safeQty <= 0) {
        return { success: false, error: `"${line.name}" ki quantity 0 se zyada honi chahiye.` };
      }
      qtyByItemId.set(
        line.itemId,
        Math.round(((qtyByItemId.get(line.itemId) || 0) + safeQty) * 1000) / 1000
      );
    }

    for (const [itemId, neededQty] of qtyByItemId.entries()) {
      const product = bottleItems.find(b => b.id === itemId);
      if (!product) {
        return { success: false, error: 'Selected item stock list mein maujood nahi hai.' };
      }
      if (neededQty > product.total_stock) {
        return {
          success: false,
          error: `"${product.item_name}" ka sirf ${product.total_stock} stock maujood hai (Bill mein ${neededQty} hain).`
        };
      }
    }

    const billId = `POS-${Date.now().toString().slice(-6)}`;
    const createdAt = new Date().toISOString();
    const cleanCustomer = (payload.customerName || '').trim().slice(0, 80) || 'Walk-in Customer';
    const cleanPhone = (payload.customerPhone || '').trim().slice(0, 32);
    const paymentMethod: PosBillPaymentMethod = payload.paymentMethod || 'cash';
    const paymentLabel =
      paymentMethod === 'jazzcash'
        ? 'JazzCash'
        : paymentMethod === 'easypaisa'
        ? 'EasyPaisa'
        : paymentMethod === 'bank'
        ? 'Bank'
        : paymentMethod === 'udhar'
        ? 'Udhar'
        : 'Cash';
    const normalizedLines = payload.items.map(line => {
      const qty = Math.round((Number(line.qty) || 0) * 1000) / 1000;
      const unitRate = Math.max(0, Math.round((Number(line.unitRate) || 0) * 100) / 100);
      const purchaseRate = Math.max(0, Math.round((Number(line.purchaseRate) || 0) * 100) / 100);
      return {
        itemId: line.itemId,
        name: line.name,
        qty,
        unitRate,
        purchaseRate,
        unitLabel: line.unitLabel,
        lineTotal: Math.round(qty * unitRate * 100) / 100
      };
    });

    const subtotal = Math.round(
      normalizedLines.reduce((acc, l) => acc + l.lineTotal, 0) * 100
    ) / 100;
    const discount = Math.min(
      subtotal,
      Math.max(0, Math.round((Number(payload.discount) || 0) * 100) / 100)
    );
    const grandTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
    const cashReceived =
      payload.cashReceived !== undefined && Number.isFinite(Number(payload.cashReceived))
        ? Math.max(0, Math.round(Number(payload.cashReceived) * 100) / 100)
        : paymentMethod === 'udhar'
        ? 0
        : grandTotal;
    const changeReturn = Math.max(0, Math.round((cashReceived - grandTotal) * 100) / 100);
    const cashierName = currentUser?.name || currentUser?.username || 'Staff';

    // Prepare updated items & item-wise stock transactions atomically
    const updatedItemsMap = new Map<string, BottleItem>();
    for (const [itemId, deductedQty] of qtyByItemId.entries()) {
      const product = bottleItems.find(b => b.id === itemId)!;
      updatedItemsMap.set(itemId, {
        ...product,
        total_stock: Math.max(0, Math.round((product.total_stock - deductedQty) * 1000) / 1000)
      });
    }

    const newStockTxs: StockTransaction[] = normalizedLines.map((line, idx) => ({
      id: `st-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      item_id: line.itemId,
      item_name: line.name,
      user_name: cashierName,
      action_type: 'remove',
      movement_type: 'sale',
      quantity: line.qty,
      unit_rate: line.unitRate,
      purchase_rate: line.purchaseRate,
      total_amount: line.lineTotal,
      bill_id: billId,
      customer_name: cleanCustomer,
      ...(cleanPhone ? { customer_phone: cleanPhone } : {}),
      payment_method: paymentMethod,
      ...(discount > 0 ? { bill_discount: discount } : {}),
      bill_paid: cashReceived,
      ...(line.unitLabel ? { unit_label: line.unitLabel } : {}),
      note: `POS Bill #${billId} · ${cleanCustomer} · ${paymentLabel} (${line.qty} x Rs.${line.unitRate})`,
      created_at: createdAt
    }));

    scheduleDataMutation(
      'add',
      'آئٹم وائز POS بل محفوظ کیا جا رہا ہے...',
      'Completing Item-Wise POS Bill...',
      () => {
        setBottleItems(prev => prev.map(b => updatedItemsMap.get(b.id) || b));
        updatedItemsMap.forEach((updatedItem, id) => {
          saveDocToShop('bottle_items', id, updatedItem);
        });

        setStockTransactions(prev => [...newStockTxs, ...prev]);
        newStockTxs.forEach(tx => {
          saveDocToShop('stock_transactions', tx.id, tx);
        });

        if (payload.addToDailyCash !== false && grandTotal > 0) {
          addDailyTransaction({
            type: 'in',
            amount: grandTotal,
            description: `POS Bill #${billId} (${cleanCustomer} · ${paymentLabel}): ${normalizedLines
              .map(l => `${l.name} x${l.qty}`)
              .join(', ')}`,
            transaction_date: filterDate
          });
        }
      }
    );

    return {
      success: true,
      billId,
      subtotal,
      discount,
      grandTotal,
      cashReceived,
      changeReturn,
      createdAt,
      customerName: cleanCustomer,
      customerPhone: cleanPhone || undefined,
      paymentMethod,
      items: normalizedLines
    };
  };

  // Export / Backup
  const exportDataJSON = () => {
    const isMasterSuper = Boolean(
      currentUser?.role === 'super_admin' &&
      superAdminService.isMasterAdminEmail(currentUser?.email)
    );
    if (!isMasterSuper && superAdminService.getModuleControlConfig().featurePermissions.allowDataExport === false) {
      showAppAlert('🔒 JSON Data Backup / Export سپر ایڈمن کی جانب سے لاک (Locked) ہے۔');
      return;
    }
    const safeStoreSlug = (currentShop?.shop_name || 'Shop')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'Shop';
    const data = {
      shopMeta: currentShop
        ? {
            id: currentShop.id,
            shop_name: currentShop.shop_name,
            owner_name: currentShop.owner_name,
            owner_email: currentShop.owner_email,
            phone: currentShop.phone || ''
          }
        : undefined,
      dailyTransactions,
      backCashTransactions,
      wholesalers,
      customers,
      easyloadRecords,
      easyloadCommissionConfig,
      bottleItems,
      stockTransactions,
      editHistory,
      deletedHistory,
      systemSettings,
      exportedAt: new Date().toISOString(),
      appName: 'NH POS Shop'
    };
    const jsonPayload = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonPayload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    downloadAnchor.download = `NH_POS_${safeStoreSlug}_Backup_${filterDate}.json`;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const importDataJSONDetailed = (jsonString: string, fileName?: string): JsonImportReport => {
    const emptyReport = (error: string): JsonImportReport => ({
      success: false,
      error,
      fileName,
      totalInFile: 0,
      totalExistingSkipped: 0,
      totalNewlyAdded: 0,
      newAccountsCount: 0,
      existingAccountsCount: 0,
      newEntriesCount: 0,
      existingEntriesCount: 0,
      categories: []
    });

    if (!assertSupportWriteAllowed()) {
      return emptyReport('View-Only Mode is active. Enable "Changes: ON" at the top before uploading data.');
    }

    try {
      const cleaned = String(jsonString || '').replace(/^\uFEFF/, '').trim();
      if (!cleaned) {
        return emptyReport('The selected file is empty. Please choose a valid JSON backup file.');
      }
      const raw = JSON.parse(cleaned);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return emptyReport('Invalid JSON structure. Please select an NH POS store backup JSON file.');
      }

      // Support BOTH standard exportDataJSON format AND Super Admin exportShopBackup ({ collections: { ... } }) format
      const collections =
        raw.collections && typeof raw.collections === 'object' && !Array.isArray(raw.collections)
          ? raw.collections
          : null;

      const dailyTx: DailyTransaction[] | undefined = Array.isArray(raw.dailyTransactions)
        ? raw.dailyTransactions
        : Array.isArray(collections?.daily_tx)
        ? collections.daily_tx
        : undefined;
      const backTx: BackCashTransaction[] | undefined = Array.isArray(raw.backCashTransactions)
        ? raw.backCashTransactions
        : Array.isArray(collections?.back_tx)
        ? collections.back_tx
        : undefined;
      const wholesaleList: WholesalerBill[] | undefined = Array.isArray(raw.wholesalers)
        ? raw.wholesalers
        : Array.isArray(collections?.wholesalers)
        ? collections.wholesalers
        : undefined;
      const customerList: CustomerBill[] | undefined = Array.isArray(raw.customers)
        ? raw.customers
        : Array.isArray(collections?.customers)
        ? collections.customers
        : undefined;
      const easyloadMap: Record<string, EasyloadRecord> | undefined =
        raw.easyloadRecords && typeof raw.easyloadRecords === 'object' && !Array.isArray(raw.easyloadRecords)
          ? raw.easyloadRecords
          : collections?.easyload && typeof collections.easyload === 'object' && !Array.isArray(collections.easyload)
          ? collections.easyload
          : undefined;
      const easyloadComm =
        raw.easyloadCommissionConfig && typeof raw.easyloadCommissionConfig === 'object'
          ? raw.easyloadCommissionConfig
          : undefined;
      const bottlesList: BottleItem[] | undefined = Array.isArray(raw.bottleItems)
        ? raw.bottleItems
        : Array.isArray(collections?.bottles)
        ? collections.bottles
        : undefined;
      const stockTx: StockTransaction[] | undefined = Array.isArray(raw.stockTransactions)
        ? raw.stockTransactions
        : Array.isArray(collections?.stock_tx)
        ? collections.stock_tx
        : undefined;
      const editLogs: EditHistoryRecord[] | undefined = Array.isArray(raw.editHistory)
        ? raw.editHistory
        : Array.isArray(collections?.edit_history)
        ? collections.edit_history
        : undefined;
      const deletedLogs: DeletedHistoryRecord[] | undefined = Array.isArray(raw.deletedHistory)
        ? raw.deletedHistory
        : Array.isArray(collections?.deleted_history)
        ? collections.deleted_history
        : undefined;
      const importedSettings =
        raw.systemSettings && typeof raw.systemSettings === 'object' && !Array.isArray(raw.systemSettings)
          ? raw.systemSettings
          : undefined;

      const hasAnyRecognizedData =
        dailyTx !== undefined ||
        backTx !== undefined ||
        wholesaleList !== undefined ||
        customerList !== undefined ||
        easyloadMap !== undefined ||
        easyloadComm !== undefined ||
        bottlesList !== undefined ||
        stockTx !== undefined ||
        editLogs !== undefined ||
        deletedLogs !== undefined ||
        importedSettings !== undefined;

      if (!hasAnyRecognizedData) {
        return emptyReport('No recognized NH POS backup collections were found in this JSON file.');
      }

      const norm = (val: unknown) => String(val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

      const mergeUnique = <T,>(
        existing: T[],
        incoming: T[],
        getId: (item: T) => string,
        getSig: (item: T) => string
      ) => {
        const seenIds = new Set<string>();
        const seenSigs = new Set<string>();
        existing.forEach(item => {
          const id = getId(item);
          const sig = getSig(item);
          if (id) seenIds.add(id);
          if (sig) seenSigs.add(sig);
        });
        const toAdd: T[] = [];
        let existingSkipped = 0;
        incoming.forEach(item => {
          if (!item || typeof item !== 'object') return;
          const id = getId(item);
          const sig = getSig(item);
          if ((id && seenIds.has(id)) || (sig && seenSigs.has(sig))) {
            existingSkipped += 1;
            return;
          }
          if (id) seenIds.add(id);
          if (sig) seenSigs.add(sig);
          toAdd.push(item);
        });
        return {
          merged: toAdd.length > 0 ? [...existing, ...toAdd] : existing,
          newlyAdded: toAdd.length,
          existingSkipped,
          totalInFile: incoming.length
        };
      };

      const writeLocal = (suffix: string, value: unknown) => {
        try {
          if (currentShopId) {
            localStorage.setItem(`taj_pos_${currentShopId}_${suffix}`, JSON.stringify(value));
          }
        } catch {}
      };

      const categories: JsonImportCategoryStat[] = [];

      if (customerList !== undefined) {
        const res = mergeUnique(
          customers,
          customerList,
          c => norm(c.id),
          c => `${norm(c.customer_name)}|${norm(c.phone_number)}`
        );
        if (res.newlyAdded > 0) {
          setCustomers(res.merged);
          writeLocal('customers', res.merged);
        }
        categories.push({
          key: 'customers',
          label: 'Customer Accounts (Khata)',
          kind: 'account',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (wholesaleList !== undefined) {
        const res = mergeUnique(
          wholesalers,
          wholesaleList,
          w => norm(w.id),
          w => `${norm(w.customer_name)}|${norm(w.supplier_number)}`
        );
        if (res.newlyAdded > 0) {
          setWholesalers(res.merged);
          writeLocal('wholesalers', res.merged);
        }
        categories.push({
          key: 'wholesalers',
          label: 'Wholesaler / Supplier Accounts',
          kind: 'account',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (bottlesList !== undefined) {
        const res = mergeUnique(
          bottleItems,
          bottlesList,
          b => norm(b.id),
          b => `${norm(b.item_name)}|${norm(b.category)}`
        );
        if (res.newlyAdded > 0) {
          setBottleItems(res.merged);
          writeLocal('bottles', res.merged);
        }
        categories.push({
          key: 'bottles',
          label: 'Inventory Items & Prices',
          kind: 'account',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (dailyTx !== undefined) {
        const res = mergeUnique(
          dailyTransactions,
          dailyTx,
          t => norm(t.id),
          t => `${norm(t.transaction_date)}|${norm(t.type)}|${Number(t.amount || 0)}|${norm(t.description)}|${norm(t.created_at)}`
        );
        if (res.newlyAdded > 0) {
          setDailyTransactions(res.merged);
          writeLocal('daily_tx', res.merged);
        }
        categories.push({
          key: 'daily_tx',
          label: 'Daily Cash Entries',
          kind: 'entry',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (backTx !== undefined) {
        const res = mergeUnique(
          backCashTransactions,
          backTx,
          t => norm(t.id),
          t => `${norm(t.transaction_date)}|${norm(t.type)}|${Number(t.amount || 0)}|${norm(t.note)}|${norm(t.created_at)}`
        );
        if (res.newlyAdded > 0) {
          setBackCashTransactions(res.merged);
          writeLocal('back_tx', res.merged);
        }
        categories.push({
          key: 'back_tx',
          label: 'Back Cash Entries',
          kind: 'entry',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (stockTx !== undefined) {
        const res = mergeUnique(
          stockTransactions,
          stockTx,
          s => norm(s.id),
          s => `${norm(s.created_at)}|${norm(s.item_id || s.item_name)}|${norm(s.action_type)}|${Number(s.quantity || 0)}|${norm(s.note)}`
        );
        if (res.newlyAdded > 0) {
          setStockTransactions(res.merged);
          writeLocal('stock_tx', res.merged);
        }
        categories.push({
          key: 'stock_tx',
          label: 'Stock History Entries',
          kind: 'entry',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (easyloadMap !== undefined) {
        const incomingKeys = Object.keys(easyloadMap);
        let newlyAdded = 0;
        let existingSkipped = 0;
        const mergedEasyload: Record<string, EasyloadRecord> = { ...easyloadRecords };
        incomingKeys.forEach(dateKey => {
          if (Object.prototype.hasOwnProperty.call(easyloadRecords, dateKey)) {
            existingSkipped += 1;
          } else {
            mergedEasyload[dateKey] = easyloadMap[dateKey];
            newlyAdded += 1;
          }
        });
        if (newlyAdded > 0) {
          setEasyloadRecords(mergedEasyload);
          writeLocal('easyload', mergedEasyload);
        }
        categories.push({
          key: 'easyload',
          label: 'EasyLoad Daily Records',
          kind: 'entry',
          totalInFile: incomingKeys.length,
          existingSkipped,
          newlyAdded
        });
      }

      if (editLogs !== undefined) {
        const res = mergeUnique(
          editHistory,
          editLogs,
          e => norm(e.id),
          e => `${norm(e.edited_at)}|${norm(e.transaction_id)}|${norm(e.source)}`
        );
        if (res.newlyAdded > 0) {
          setEditHistory(res.merged);
          writeLocal('edit_history', res.merged);
        }
        categories.push({
          key: 'edit_history',
          label: 'Edit Audit Logs',
          kind: 'entry',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (deletedLogs !== undefined) {
        const res = mergeUnique(
          deletedHistory,
          deletedLogs,
          d => norm(d.id),
          d => `${norm(d.deleted_at)}|${norm(d.original_id)}|${norm(d.source)}`
        );
        if (res.newlyAdded > 0) {
          setDeletedHistory(res.merged);
          writeLocal('deleted_history', res.merged);
        }
        categories.push({
          key: 'deleted_history',
          label: 'Deleted Trash Logs',
          kind: 'entry',
          totalInFile: res.totalInFile,
          existingSkipped: res.existingSkipped,
          newlyAdded: res.newlyAdded
        });
      }

      if (easyloadComm !== undefined) {
        const normalizedComm = normalizeEasyloadCommissionConfig(easyloadComm);
        setEasyloadCommissionConfig(normalizedComm);
        writeLocal('easyload_commissions', normalizedComm);
      }

      if (importedSettings !== undefined) {
        setSystemSettings(prev => ({ ...prev, ...importedSettings }));
      }

      const totalInFile = categories.reduce((sum, c) => sum + c.totalInFile, 0);
      const totalExistingSkipped = categories.reduce((sum, c) => sum + c.existingSkipped, 0);
      const totalNewlyAdded = categories.reduce((sum, c) => sum + c.newlyAdded, 0);
      const newAccountsCount = categories
        .filter(c => c.kind === 'account')
        .reduce((sum, c) => sum + c.newlyAdded, 0);
      const existingAccountsCount = categories
        .filter(c => c.kind === 'account')
        .reduce((sum, c) => sum + c.existingSkipped, 0);
      const newEntriesCount = categories
        .filter(c => c.kind === 'entry')
        .reduce((sum, c) => sum + c.newlyAdded, 0);
      const existingEntriesCount = categories
        .filter(c => c.kind === 'entry')
        .reduce((sum, c) => sum + c.existingSkipped, 0);

      return {
        success: true,
        fileName,
        totalInFile,
        totalExistingSkipped,
        totalNewlyAdded,
        newAccountsCount,
        existingAccountsCount,
        newEntriesCount,
        existingEntriesCount,
        categories
      };
    } catch {
      return emptyReport('Failed to parse JSON file. Please verify the file is not corrupted.');
    }
  };

  const importDataJSON = (jsonString: string): boolean => {
    return importDataJSONDetailed(jsonString).success;
  };

  const importSqlData = (params: {
    targetEntity: 'bottle_items' | 'customers' | 'wholesalers' | 'daily_transactions';
    records: any[];
    mode: 'append' | 'replace';
  }): { success: boolean; count: number; skippedCount?: number; totalInFile?: number; error?: string } => {
    if (!assertSupportWriteAllowed()) {
      return {
        success: false,
        count: 0,
        error: 'View-Only Mode is active. Enable "Changes: ON" at the top before importing.'
      };
    }
    const isMasterSuper = Boolean(
      currentUser?.role === 'super_admin' &&
      superAdminService.isMasterAdminEmail(currentUser?.email)
    );
    if (!isMasterSuper && superAdminService.getModuleControlConfig().featurePermissions.allowSqlImport === false) {
      return { success: false, count: 0, error: 'Smart SQL / JSON Import is currently locked by Super Admin.' };
    }
    const isStoreAdminUser = Boolean(currentUser?.isGoogleUser || currentUser?.role === 'admin' || currentUser?.role === 'super_admin');
    if (!isStoreAdminUser) {
      return { success: false, count: 0, error: 'Only the Store Admin is authorized to import data.' };
    }

    const { targetEntity, records, mode } = params;
    if (!records || records.length === 0) {
      return { success: false, count: 0, error: 'No importable records found in this table.' };
    }

    const norm = (val: unknown) => String(val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

    const dedupeAppend = <T,>(
      existing: T[],
      incoming: T[],
      getId: (x: T) => string,
      getSig: (x: T) => string
    ) => {
      if (mode === 'replace') {
        return { toAdd: incoming, skippedCount: 0, updated: [...incoming] };
      }
      const seenIds = new Set<string>();
      const seenSigs = new Set<string>();
      existing.forEach(item => {
        const id = getId(item);
        const sig = getSig(item);
        if (id) seenIds.add(id);
        if (sig) seenSigs.add(sig);
      });
      const toAdd: T[] = [];
      let skippedCount = 0;
      incoming.forEach(item => {
        const id = getId(item);
        const sig = getSig(item);
        if ((id && seenIds.has(id)) || (sig && seenSigs.has(sig))) {
          skippedCount += 1;
          return;
        }
        if (id) seenIds.add(id);
        if (sig) seenSigs.add(sig);
        toAdd.push(item);
      });
      return {
        toAdd,
        skippedCount,
        updated: toAdd.length > 0 ? [...existing, ...toAdd] : existing
      };
    };

    try {
      if (targetEntity === 'bottle_items') {
        const newItems: BottleItem[] = records;
        const { toAdd, skippedCount, updated } = dedupeAppend(
          bottleItems,
          newItems,
          b => norm(b.id),
          b => `${norm(b.item_name)}|${norm(b.category)}`
        );
        if (toAdd.length > 0 || mode === 'replace') {
          setBottleItems(updated);
          try {
            if (currentShopId) localStorage.setItem(`taj_pos_${currentShopId}_bottles`, JSON.stringify(updated));
          } catch {}
          toAdd.forEach(item => {
            saveDocToShop('bottle_items', item.id, item);
          });
        }
        return { success: true, count: toAdd.length, skippedCount, totalInFile: newItems.length };
      }

      if (targetEntity === 'customers') {
        const newCusts: CustomerBill[] = records;
        const { toAdd, skippedCount, updated } = dedupeAppend(
          customers,
          newCusts,
          c => norm(c.id),
          c => `${norm(c.customer_name)}|${norm(c.phone_number)}`
        );
        if (toAdd.length > 0 || mode === 'replace') {
          setCustomers(updated);
          try {
            if (currentShopId) localStorage.setItem(`taj_pos_${currentShopId}_customers`, JSON.stringify(updated));
          } catch {}
          toAdd.forEach(c => {
            saveDocToShop('customer_bills', c.id, c);
          });
        }
        return { success: true, count: toAdd.length, skippedCount, totalInFile: newCusts.length };
      }

      if (targetEntity === 'wholesalers') {
        const newWholesale: WholesalerBill[] = records;
        const { toAdd, skippedCount, updated } = dedupeAppend(
          wholesalers,
          newWholesale,
          w => norm(w.id),
          w => `${norm(w.customer_name)}|${norm(w.supplier_number)}`
        );
        if (toAdd.length > 0 || mode === 'replace') {
          setWholesalers(updated);
          try {
            if (currentShopId) localStorage.setItem(`taj_pos_${currentShopId}_wholesalers`, JSON.stringify(updated));
          } catch {}
          toAdd.forEach(w => {
            saveDocToShop('wholesaler_bills', w.id, w);
          });
        }
        return { success: true, count: toAdd.length, skippedCount, totalInFile: newWholesale.length };
      }

      if (targetEntity === 'daily_transactions') {
        const newTxs: DailyTransaction[] = records;
        const { toAdd, skippedCount, updated } = dedupeAppend(
          dailyTransactions,
          newTxs,
          t => norm(t.id),
          t => `${norm(t.transaction_date)}|${norm(t.type)}|${Number(t.amount || 0)}|${norm(t.description)}`
        );
        if (toAdd.length > 0 || mode === 'replace') {
          setDailyTransactions(updated);
          try {
            if (currentShopId) localStorage.setItem(`taj_pos_${currentShopId}_daily_tx`, JSON.stringify(updated));
          } catch {}
          toAdd.forEach(t => {
            saveDocToShop('daily_transactions', t.id, t);
          });
        }
        return { success: true, count: toAdd.length, skippedCount, totalInFile: newTxs.length };
      }

      return { success: false, count: 0, error: 'Unknown target category.' };
    } catch (err: any) {
      return { success: false, count: 0, error: err?.message || 'An error occurred while importing records.' };
    }
  };

  const resetToInitialData = () => {
    setDailyTransactions(initialDailyTransactions);
    setBackCashTransactions(initialBackCashTransactions);
    setWholesalers(initialWholesalers);
    setCustomers(initialCustomers);
    setEasyloadRecords(initialEasyloadRecords);
    setBottleItems(initialBottleItems);
    setStockTransactions(initialStockTransactions);
    setEditHistory([]);
    setDeletedHistory([]);
  };

  // Local Word/Phrase Suggestion Memory (HTML5 <datalist> for Native Keyboard Suggestions)
  const [, setSuggestionTick] = useState(0);
  useEffect(() => {
    const handleSuggestionsUpdated = () => setSuggestionTick(t => t + 1);
    window.addEventListener('taj_suggestions_updated', handleSuggestionsUpdated);
    return () => window.removeEventListener('taj_suggestions_updated', handleSuggestionsUpdated);
  }, []);

  const noteSuggestions = getCombinedSuggestions('note', [
    ...backCashTransactions.map(t => t.note),
    ...dailyTransactions.map(t => t.description),
    ...stockTransactions.map(t => t.note),
    ...customers.map(c => c.customer_name),
    ...wholesalers.map(w => w.customer_name)
  ]);
  const customerSuggestions = getCombinedSuggestions('customer', customers.map(c => c.customer_name));
  const wholesalerSuggestions = getCombinedSuggestions('wholesaler', wholesalers.map(w => w.customer_name));
  const itemSuggestions = getCombinedSuggestions('item', bottleItems.map(b => b.item_name));

  return (
    <POSContext.Provider
      value={{
        currentUser,
        currentShop,
        isNewShopSetupRequired,
        registerNewShop,
        completeShopSetup,
        updateShopProfile,
        showAdminProfileModal,
        setShowAdminProfileModal,
        login,
        loginWithGoogle,
        resetPasswordWithGoogle,
        loginWithGmail,
        verifyGmailOTP,
        resendGmailOTP,
        cancelOtpVerification,
        isOtpVerificationRequired,
        pendingOtpEmail,
        pendingOtpCode,
        authRedirectError,
        setAuthRedirectError,
        loginStaff,
        loginAsOwnerDirect,
        logout,
        mustChangePassword,
        changeOwnerPassword,
        staffAccounts,
        addStaffAccount,
        updateStaffAccount,
        deleteStaffAccount,
        checkUsernameAvailability,
        isCleanStore,
        resetToCleanZeroData,
        loadDemoSampleData,
        isDemoMode,
        isSuperAdminDemoEditor,
        demoResetIntervalMinutes,
        loginDemoStore,
        enterSuperAdminDemoEditor,
        exitSuperAdminDemoEditor,
        resetDemoData,
        demoTimeLeft,
        saveCurrentAsDemoTemplate,
        isSuperAdminSupportMode,
        superAdminSupportEditMode,
        isLoadingSupportStore,
        setSuperAdminSupportEditMode,
        enterStoreAsSuperAdmin,
        exitStoreAsSuperAdmin,
        refreshSupportStoreFromCloud,
        activeView,
        setActiveView,
        goBack,
        stepBackView,
        registerBackHandler,
        executeTopBackHandler,
        filterDate,
        setFilterDate,
        yesterdayDate,
        isPrivacyOn,
        togglePrivacy,
        isMaintenanceMode,
        isMaintenanceActiveForUser,
        maintenanceMatchReason,
        maintenanceConfig,
        maintenanceCloudStatus,
        maintenanceNotice,
        setMaintenanceNotice: updateMaintenanceNotice,
        toggleMaintenanceMode,
        updateMaintenanceConfig,
        showIndependenceModal,
        setShowIndependenceModal,
        showWhatsNewModal,
        setShowWhatsNewModal,
        isFirebaseConnected,
        firebaseSyncStatus,
        lastSyncTime,
        hasPendingChanges,
        pendingSyncCount,
        isSyncing,
        nextSyncRemainingSec,
        isWaitingForOnlineSync,
        autoSyncIntervalMinutes,
        dailyBypassLimit,
        dailyBypassRemaining,
        activeShopPackageType,
        syncNow,
        mutationLoader,
        triggerMutationLoader,
        isAppInstalled,
        installApp,
        showTopInstallBanner,
        setShowTopInstallBanner,
        dailyTransactions,
        backCashTransactions,
        wholesalers,
        customers,
        easyloadRecords,
        bottleItems,
        stockTransactions,
        editHistory,
        deletedHistory,
        systemSettings,
        setSystemSettings,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        completeSale,
        addDailyTransaction,
        updateDailyTransaction,
        deleteDailyTransaction,
        addBackCash,
        updateBackCash,
        deleteBackCash,
        transferBetweenCashAccounts,
        addWholesaler,
        payWholesaler,
        addNewBillWholesaler,
        updateWholesaler,
        deleteWholesaler,
        addCustomer,
        receiveCustomerPayment,
        payMoreCustomer,
        updateCustomer,
        deleteCustomer,
        saveEasyloadRecord,
        saveEasyloadPurchase,
        easyloadCommissionConfig,
        getEasyloadCommissionRates,
        updateEasyloadCommissionConfig,
        addBottleItem,
        updateBottleItem,
        deleteBottleItem,
        updateItemStock,
        completeItemWisePosBill,
        preValidateDeletedEntryRestore,
        restoreDeletedEntry,
        permanentDeleteEntry,
        markAllEditsAsRead,
        markEditLogsAsRead,
        reminders,
        reminderModalOpen,
        reminderModalSeed,
        openReminderModal,
        closeReminderModal,
        addReminder,
        respondToReminder,
        acknowledgeReminderResponse,
        deleteReminder,
        getShopCashStats,
        getBackCashTotal,
        getBackCashClosingDetails,
        getYesterdayBackCashClosing,
        getLastBackCashClosingInfo,
        getYesterdayClosingCash,
        getCalculatedYesterdaySale,
        getCommissionTotal,
        getCommissionStats,
        getEasyloadSaleSummary,
        getBachatProfit,
        getRemainingPets,
        getTotalBottleSalesValue,
        getTotalPendingMarketBalance,
        getTotalWholesalerPayable,
        getTotalCustomerReceivable,
        exportDataJSON,
        importDataJSON,
        importDataJSONDetailed,
        importSqlData,
        resetToInitialData
      }}
    >
      {children}
      <datalist id="nh-note-suggestions">
        {noteSuggestions.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="nh-customer-suggestions">
        {customerSuggestions.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="nh-wholesaler-suggestions">
        {wholesalerSuggestions.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="nh-item-suggestions">
        {itemSuggestions.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
    </POSContext.Provider>
  );
};

export const usePOS = (): POSContextType => {
  const context = useContext(POSContext);
  if (!context) {
    throw new Error('usePOS must be used within a POSProvider');
  }
  return context;
};
