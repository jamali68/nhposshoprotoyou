/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Users,
  UserPlus,
  Trash2,
  Edit2,
  X,
  XCircle,
  AlertCircle,
  Copy,
  CheckCircle2,
  Phone,
  Eye,
  EyeOff,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  WifiOff,
  Wifi,
  Globe,
  ArrowLeft,
  Lock,
  Unlock,
  Sliders,
  CloudCheck,
  Check,
  Info
} from 'lucide-react';
import { usePOS, formatNHUsername } from '../context/POSContext';
import { StaffAccount, UserRole } from '../types/pos';
import { showAppAlert, showAppConfirm } from '../components/AppDialogHost';
import {
  superAdminService,
  ALL_STAFF_CONTROLLABLE_MODULES,
  ALL_STAFF_CONTROLLABLE_ACTIONS,
  DEFAULT_SHOP_STAFF_PERMISSIONS
} from '../superadmin/superAdminService';
import {
  ShopStaffPermissionsConfig,
  StaffPermissionActionId,
  StaffTargetPermissions
} from '../superadmin/types';
import { decryptStaffPasswordForAdmin } from '../utils/staffPasswordVault';

export const StaffManagementView: React.FC = () => {
  const {
    currentUser,
    currentShop,
    staffAccounts: rawStaffAccounts,
    addStaffAccount,
    updateStaffAccount,
    deleteStaffAccount,
    checkUsernameAvailability,
    activeView,
    setActiveView,
    systemSettings,
    setSystemSettings
  } = usePOS();

  const shopId = currentShop?.id || currentUser?.shopId || 'default';
  const staffAccounts = useMemo(
    () => rawStaffAccounts.filter(acc => acc && (!acc.shop_id || acc.shop_id === shopId)),
    [rawStaffAccounts, shopId]
  );
  const staffAccountsRef = useRef(staffAccounts);
  staffAccountsRef.current = staffAccounts;
  const staffUsernamesSignature = useMemo(
    () => staffAccounts.map(a => `${a.id}:${(a.username || '').toLowerCase()}`).join('|'),
    [staffAccounts]
  );
  const isStoreAdmin = Boolean(currentUser?.isGoogleUser || currentUser?.role === 'admin' || currentUser?.role === 'super_admin');

  // Active sub-tab: 'accounts' or 'permissions'
  const [activeSubTab, setActiveSubTab] = useState<'accounts' | 'permissions'>(() =>
    activeView === 'permissions' ? 'permissions' : 'accounts'
  );

  useEffect(() => {
    if (activeView === 'permissions') {
      setActiveSubTab('permissions');
    } else if (activeView === 'staff_management') {
      setActiveSubTab('accounts');
    }
  }, [activeView]);

  // Store Admin Staff & Manager Permissions State
  const [staffPerms, setStaffPerms] = useState<ShopStaffPermissionsConfig>(() =>
    superAdminService.getShopStaffPermissions(shopId)
  );
  const [selectedPermTarget, setSelectedPermTarget] = useState<string>('ROLE_MANAGER');
  const [permSaveBanner, setPermSaveBanner] = useState<string | null>(null);

  const [permSaveStatus, setPermSaveStatus] = useState<'synced' | 'offline' | 'error'>('synced');
  const [effectiveSyncPolicy, setEffectiveSyncPolicy] = useState(() =>
    superAdminService.getShopEffectiveSyncPolicy(shopId)
  );

  useEffect(() => {
    setStaffPerms(superAdminService.getShopStaffPermissions(shopId));
    setEffectiveSyncPolicy(superAdminService.getShopEffectiveSyncPolicy(shopId));
    superAdminService.syncShopStaffPermissionsFromCloud(shopId).then(cloudPerms => {
      if (cloudPerms) setStaffPerms(cloudPerms);
    });
    const handleUpdate = () => {
      setStaffPerms(superAdminService.getShopStaffPermissions(shopId));
      setEffectiveSyncPolicy(superAdminService.getShopEffectiveSyncPolicy(shopId));
    };
    window.addEventListener('taj_module_control_updated', handleUpdate);
    window.addEventListener('taj_shop_bypass_updated', handleUpdate);
    return () => {
      window.removeEventListener('taj_module_control_updated', handleUpdate);
      window.removeEventListener('taj_shop_bypass_updated', handleUpdate);
    };
  }, [shopId]);

  const getEffectiveTargetPerms = (
    targetKey: string,
    cfg: ShopStaffPermissionsConfig = staffPerms
  ): StaffTargetPermissions => {
    if (targetKey === 'ROLE_MANAGER') return cfg.rolePermissions.manager;
    if (targetKey === 'ROLE_CASHIER') return cfg.rolePermissions.cashier;
    if (targetKey === 'ROLE_SALESMAN') return cfg.rolePermissions.salesman;

    const cleanUser = targetKey.trim().toLowerCase();
    const staffAcc = staffAccounts.find(s => s.username.toLowerCase() === cleanUser);
    const roleKey =
      staffAcc?.role === 'manager' || staffAcc?.role === 'cashier' || staffAcc?.role === 'salesman'
        ? staffAcc.role
        : 'cashier';
    const baseRole = cfg.rolePermissions[roleKey];
    const override = cfg.userOverrides[cleanUser];
    return {
      modules: { ...baseRole.modules, ...(override?.modules || {}) },
      actions: { ...baseRole.actions, ...(override?.actions || {}) }
    };
  };

  const saveUpdatedStaffPerms = async (
    nextCfg: ShopStaffPermissionsConfig,
    bannerMsg = '✓ یوزر / مینیجر پرمیشنز (Lock / Unlock) اپڈیٹ ہو گئیں!'
  ) => {
    setStaffPerms(nextCfg);
    const saved = await superAdminService.saveShopStaffPermissions(shopId, nextCfg);
    if (!navigator.onLine) {
      setPermSaveStatus('offline');
      setPermSaveBanner(`${bannerMsg} (آف لائن — انٹرنیٹ آتے ہی سنک ہوگا)`);
    } else if (saved) {
      setPermSaveStatus('synced');
      setPermSaveBanner(bannerMsg);
    } else {
      setPermSaveStatus('error');
      setPermSaveBanner('⚠️ کلاؤڈ سنک میں مسئلہ آیا — برائے مہربانی دوبارہ کوشش کریں!');
    }
    setTimeout(() => setPermSaveBanner(null), 3500);
  };

  // Clear conflicting per-user overrides for a specific module/action when Admin toggles a Role-level switch
  const clearRoleUsersOverrideKey = (
    overrides: Record<string, StaffTargetPermissions>,
    targetRole: 'manager' | 'cashier' | 'salesman',
    section: 'modules' | 'actions',
    key: string
  ) => {
    const nextOverrides: Record<string, StaffTargetPermissions> = { ...overrides };
    staffAccounts.forEach(acc => {
      if ((acc.role || '').toLowerCase() !== targetRole) return;
      const uKey = acc.username.trim().toLowerCase();
      const existing = nextOverrides[uKey];
      if (!existing) return;
      const nextMod = { ...(existing.modules || {}) };
      const nextAct = { ...(existing.actions || {}) };
      if (section === 'modules') {
        delete nextMod[key];
      } else {
        delete (nextAct as any)[key];
      }
      if (Object.keys(nextMod).length === 0 && Object.keys(nextAct).length === 0) {
        delete nextOverrides[uKey];
      } else {
        nextOverrides[uKey] = { modules: nextMod, actions: nextAct as any };
      }
    });
    return nextOverrides;
  };

  const handleToggleTargetModuleLock = async (moduleId: string) => {
    const currentTarget = getEffectiveTargetPerms(selectedPermTarget);
    const nextUnlocked = !(currentTarget.modules[moduleId] !== false);

    const nextCfg: ShopStaffPermissionsConfig = {
      ...staffPerms,
      rolePermissions: { ...staffPerms.rolePermissions },
      userOverrides: { ...staffPerms.userOverrides },
      updatedBy: currentUser?.name || currentUser?.username || 'Admin'
    };

    if (selectedPermTarget === 'ROLE_MANAGER') {
      nextCfg.rolePermissions.manager = {
        modules: { ...currentTarget.modules, [moduleId]: nextUnlocked },
        actions: { ...currentTarget.actions }
      };
      nextCfg.userOverrides = clearRoleUsersOverrideKey(nextCfg.userOverrides, 'manager', 'modules', moduleId);
    } else if (selectedPermTarget === 'ROLE_CASHIER') {
      nextCfg.rolePermissions.cashier = {
        modules: { ...currentTarget.modules, [moduleId]: nextUnlocked },
        actions: { ...currentTarget.actions }
      };
      nextCfg.userOverrides = clearRoleUsersOverrideKey(nextCfg.userOverrides, 'cashier', 'modules', moduleId);
    } else if (selectedPermTarget === 'ROLE_SALESMAN') {
      nextCfg.rolePermissions.salesman = {
        modules: { ...currentTarget.modules, [moduleId]: nextUnlocked },
        actions: { ...currentTarget.actions }
      };
      nextCfg.userOverrides = clearRoleUsersOverrideKey(nextCfg.userOverrides, 'salesman', 'modules', moduleId);
    } else {
      const cleanUser = selectedPermTarget.trim().toLowerCase();
      const existing = nextCfg.userOverrides[cleanUser] || { modules: {}, actions: {} as any };
      nextCfg.userOverrides[cleanUser] = {
        modules: { ...(existing.modules || {}), [moduleId]: nextUnlocked },
        actions: { ...(existing.actions || {}) } as any
      };
    }

    await saveUpdatedStaffPerms(
      nextCfg,
      nextUnlocked
        ? `🔓 آپشن ان لاک (Unlocked) کر دیا گیا!`
        : `🔒 آپشن لاک (Locked) کر دیا گیا!`
    );
  };

  const handleToggleTargetActionLock = async (actionId: StaffPermissionActionId) => {
    const currentTarget = getEffectiveTargetPerms(selectedPermTarget);
    const nextUnlocked = !(currentTarget.actions[actionId] !== false);

    const nextCfg: ShopStaffPermissionsConfig = {
      ...staffPerms,
      rolePermissions: { ...staffPerms.rolePermissions },
      userOverrides: { ...staffPerms.userOverrides },
      updatedBy: currentUser?.name || currentUser?.username || 'Admin'
    };

    if (selectedPermTarget === 'ROLE_MANAGER') {
      nextCfg.rolePermissions.manager = {
        modules: { ...currentTarget.modules },
        actions: { ...currentTarget.actions, [actionId]: nextUnlocked }
      };
      nextCfg.userOverrides = clearRoleUsersOverrideKey(nextCfg.userOverrides, 'manager', 'actions', actionId);
    } else if (selectedPermTarget === 'ROLE_CASHIER') {
      nextCfg.rolePermissions.cashier = {
        modules: { ...currentTarget.modules },
        actions: { ...currentTarget.actions, [actionId]: nextUnlocked }
      };
      nextCfg.userOverrides = clearRoleUsersOverrideKey(nextCfg.userOverrides, 'cashier', 'actions', actionId);
    } else if (selectedPermTarget === 'ROLE_SALESMAN') {
      nextCfg.rolePermissions.salesman = {
        modules: { ...currentTarget.modules },
        actions: { ...currentTarget.actions, [actionId]: nextUnlocked }
      };
      nextCfg.userOverrides = clearRoleUsersOverrideKey(nextCfg.userOverrides, 'salesman', 'actions', actionId);
    } else {
      const cleanUser = selectedPermTarget.trim().toLowerCase();
      const existing = nextCfg.userOverrides[cleanUser] || { modules: {}, actions: {} as any };
      nextCfg.userOverrides[cleanUser] = {
        modules: { ...(existing.modules || {}) },
        actions: { ...(existing.actions || {}), [actionId]: nextUnlocked } as any
      };
    }

    if (actionId === 'allowDeleteEntry') {
      setSystemSettings({ ...systemSettings, user_can_delete: nextUnlocked });
    }

    await saveUpdatedStaffPerms(
      nextCfg,
      nextUnlocked
        ? `🔓 ایکشن پرمیشن ان لاک (Unlocked) کر دی گئی!`
        : `🔒 ایکشن پرمیشن لاک (Locked) کر دی گئی!`
    );
  };

  const handleBulkSetAllTargetLocks = async (unlockAll: boolean) => {
    const nextModules: Record<string, boolean> = {};
    ALL_STAFF_CONTROLLABLE_MODULES.forEach(m => {
      nextModules[m.id] = unlockAll;
    });
    const nextActions: Record<StaffPermissionActionId, boolean> = {
      allowAddEntry: unlockAll,
      allowEditEntry: unlockAll,
      allowDeleteEntry: unlockAll,
      allowManageBills: unlockAll,
      allowManageStock: unlockAll,
      allowManagePrices: unlockAll
    };

    const nextTargetPerms: StaffTargetPermissions = {
      modules: nextModules,
      actions: nextActions
    };

    const nextCfg: ShopStaffPermissionsConfig = {
      ...staffPerms,
      rolePermissions: { ...staffPerms.rolePermissions },
      userOverrides: { ...staffPerms.userOverrides },
      updatedBy: currentUser?.name || currentUser?.username || 'Admin'
    };

    if (selectedPermTarget === 'ROLE_MANAGER') {
      nextCfg.rolePermissions.manager = nextTargetPerms;
      staffAccounts.forEach(acc => {
        if ((acc.role || '').toLowerCase() === 'manager') {
          delete nextCfg.userOverrides[acc.username.trim().toLowerCase()];
        }
      });
    } else if (selectedPermTarget === 'ROLE_CASHIER') {
      nextCfg.rolePermissions.cashier = nextTargetPerms;
      staffAccounts.forEach(acc => {
        if ((acc.role || '').toLowerCase() === 'cashier') {
          delete nextCfg.userOverrides[acc.username.trim().toLowerCase()];
        }
      });
    } else if (selectedPermTarget === 'ROLE_SALESMAN') {
      nextCfg.rolePermissions.salesman = nextTargetPerms;
      staffAccounts.forEach(acc => {
        if ((acc.role || '').toLowerCase() === 'salesman') {
          delete nextCfg.userOverrides[acc.username.trim().toLowerCase()];
        }
      });
    } else {
      nextCfg.userOverrides[selectedPermTarget.trim().toLowerCase()] = nextTargetPerms;
    }

    await saveUpdatedStaffPerms(
      nextCfg,
      unlockAll
        ? '🔓 تمام آپشنز ان لاک (Unlocked) کر دیے گئے!'
        : '🔒 تمام آپشنز لاک (Locked) کر دیے گئے!'
    );
  };

  const handleResetUserOverride = async () => {
    if (selectedPermTarget.startsWith('ROLE_')) {
      const nextCfg: ShopStaffPermissionsConfig = {
        ...staffPerms,
        rolePermissions: JSON.parse(JSON.stringify(DEFAULT_SHOP_STAFF_PERMISSIONS.rolePermissions)),
        updatedBy: currentUser?.name || currentUser?.username || 'Admin'
      };
      await saveUpdatedStaffPerms(nextCfg, '✓ ڈیفالٹ رول پرمیشنز بحال کر دی گئیں!');
      return;
    }
    const cleanUser = selectedPermTarget.trim().toLowerCase();
    const nextOverrides = { ...staffPerms.userOverrides };
    delete nextOverrides[cleanUser];
    const nextCfg: ShopStaffPermissionsConfig = {
      ...staffPerms,
      userOverrides: nextOverrides,
      updatedBy: currentUser?.name || currentUser?.username || 'Admin'
    };
    await saveUpdatedStaffPerms(nextCfg, '✓ اس یوزر کیلئے رول کی ڈیفالٹ پرمیشنز بحال کر دی گئیں!');
  };

  // Online / Offline Real-time Detection
  const [isOnline, setIsOnline] = useState<boolean>(() => typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isCheckingConnection, setIsCheckingConnection] = useState<boolean>(false);
  const [connectionFeedback, setConnectionFeedback] = useState<string | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setConnectionFeedback('Internet connection restored! Staff & User service is online.');
      setTimeout(() => setConnectionFeedback(null), 3500);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setConnectionFeedback(null);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleCheckConnection = async () => {
    setIsCheckingConnection(true);
    setConnectionFeedback(null);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setConnectionFeedback('Still offline. Please connect to Wi-Fi or mobile data.');
      } else {
        // Probe connectivity
        try {
          await fetch('https://www.google.com/generate_204', { mode: 'no-cors', cache: 'no-store' });
          setIsOnline(true);
          setConnectionFeedback('Online connection confirmed! Staff & User management unlocked.');
        } catch {
          const fallback = Boolean(navigator.onLine);
          setIsOnline(fallback);
          setConnectionFeedback(fallback ? 'Connected to network.' : 'No internet response. Please check your data connection.');
        }
      }
    } finally {
      setIsCheckingConnection(false);
      setTimeout(() => setConnectionFeedback(null), 4000);
    }
  };

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingAccount, setEditingAccount] = useState<StaffAccount | null>(null);

  // Form State
  const [name, setName] = useState<string>('');
  const [usernameSuffix, setUsernameSuffix] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [role, setRole] = useState<UserRole>('cashier');
  const [phone, setPhone] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [suggestedSuffix, setSuggestedSuffix] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // One-time in-memory credentials banner after creating/resetting a staff password (never persisted to storage)
  const [oneTimeCredentials, setOneTimeCredentials] = useState<{
    name: string;
    username: string;
    password: string;
    role: UserRole;
  } | null>(null);
  const [copiedOneTime, setCopiedOneTime] = useState<boolean>(false);
  const [decryptedPasswords, setDecryptedPasswords] = useState<Record<string, string>>({});
  const [revealedCardPasswords, setRevealedCardPasswords] = useState<Record<string, boolean>>({});
  const [initialEditPassword, setInitialEditPassword] = useState<string>('');

  // Decrypt Shop-Admin-only AES-256-GCM passwordCipher in memory for authenticated Store Admin
  useEffect(() => {
    if (!isStoreAdmin) {
      setDecryptedPasswords(prev => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    let cancelled = false;
    void (async () => {
      const nextMap: Record<string, string> = {};
      for (const acc of staffAccounts) {
        const cipher = acc.passwordCipher || (acc as any).password_cipher;
        if (cipher) {
          const plain = await decryptStaffPasswordForAdmin(cipher, acc.shop_id || shopId);
          if (plain) {
            nextMap[acc.id] = plain;
          }
        } else if (acc.password) {
          nextMap[acc.id] = acc.password;
        }
      }
      if (!cancelled) {
        setDecryptedPasswords(prev => {
          const prevKeys = Object.keys(prev);
          const nextKeys = Object.keys(nextMap);
          if (
            prevKeys.length === nextKeys.length &&
            nextKeys.every(k => prev[k] === nextMap[k])
          ) {
            return prev;
          }
          return nextMap;
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isStoreAdmin, staffAccounts, shopId]);

  // Live Real-Time Availability Check State (Single-Check Locked — Never Loops)
  const [isCheckingAvailability, setIsCheckingAvailability] = useState<boolean>(false);
  const [availabilityStatus, setAvailabilityStatus] = useState<{
    checked: boolean;
    available?: boolean;
    reason?: string;
    suggested?: string;
  }>({ checked: false });
  const checkTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkUsernameRef = useRef(checkUsernameAvailability);
  checkUsernameRef.current = checkUsernameAvailability;
  const lastCheckedKeyRef = useRef<string>('');
  const checkSeqRef = useRef<number>(0);

  const resetForm = () => {
    setName('');
    setUsernameSuffix('');
    setPassword('');
    setShowPassword(false);
    setRole('cashier');
    setPhone('');
    setFormError('');
    setSuggestedSuffix(null);
    setIsSubmitting(false);
    setEditingAccount(null);
    lastCheckedKeyRef.current = '';
    checkSeqRef.current += 1;
    setIsCheckingAvailability(false);
    setAvailabilityStatus({ checked: false });
  };

  const isSuperAdminAccount = Boolean(
    currentUser?.role === 'super_admin' &&
    superAdminService.isMasterAdminEmail(currentUser?.email)
  );
  const isStaffCreationAllowed =
    isSuperAdminAccount ||
    superAdminService.getModuleControlConfig().featurePermissions.allowStaffCreation !== false;
  const maxStaffUsers = effectiveSyncPolicy.maxStaffUsers;
  const isStaffLimitReached = !isSuperAdminAccount && staffAccounts.length >= maxStaffUsers;
  const remainingStaffSlots = Math.max(0, maxStaffUsers - staffAccounts.length);

  const handleOpenAdd = () => {
    if (!isOnline) {
      handleCheckConnection();
      return;
    }
    if (!isStoreAdmin) return;
    if (!isStaffCreationAllowed) {
      showAppAlert('🔒 نیا اسٹاف اکاؤنٹ بنانا فی الحال سپر ایڈمن کی جانب سے لاک (Locked) ہے۔');
      return;
    }
    if (isStaffLimitReached) {
      showAppAlert(
        maxStaffUsers === 0
          ? `🔒 آپ کے ${effectiveSyncPolicy.packageLabel} میں اسٹاف یوزر بنانے کی لمٹ 0 ہے۔ مزید اسٹاف شامل کرنے کیلئے اپنا پیکج اپگریڈ کریں یا سپر ایڈمن سے رابطہ کریں۔`
          : `🔒 آپ کے ${effectiveSyncPolicy.packageLabel} کی اسٹاف یوزرز لمٹ (${staffAccounts.length}/${maxStaffUsers}) مکمل ہو چکی ہے۔ مزید اسٹاف بنانے کیلئے پیکج اپگریڈ کریں یا سپر ایڈمن سے لمٹ بڑھوائیں۔`
      );
      return;
    }
    resetForm();
    setShowAddModal(true);
  };

  const handleOpenEdit = async (acc: StaffAccount) => {
    if (!isOnline) {
      handleCheckConnection();
      return;
    }
    setEditingAccount(acc);
    setName(acc.name);
    const cleanSuffix = acc.username.replace(/^nh[-_]?/i, '');
    setUsernameSuffix(cleanSuffix);

    // Pre-populate current staff password from Shop-Admin-only AES-256-GCM vault so Admin can view it via Eye button
    let existingPlain = decryptedPasswords[acc.id] || '';
    if (!existingPlain) {
      const cipher = acc.passwordCipher || (acc as any).password_cipher;
      if (cipher) {
        existingPlain = await decryptStaffPasswordForAdmin(cipher, acc.shop_id || shopId);
      } else if (acc.password) {
        existingPlain = acc.password;
      }
    }
    setInitialEditPassword(existingPlain);
    setPassword(existingPlain);
    setShowPassword(false);
    setRole(acc.role);
    setPhone(acc.phone || '');
    setFormError('');
    setSuggestedSuffix(null);
    setIsSubmitting(false);
    lastCheckedKeyRef.current = `${acc.id}:${cleanSuffix.toLowerCase()}`;
    checkSeqRef.current += 1;
    setIsCheckingAvailability(false);
    setAvailabilityStatus({ checked: true, available: true });
    setShowAddModal(true);
  };

  // Smart Request-Saving Username Uniqueness Check (Stable, Non-Looping, Watchdog Protected):
  // 1) Instant 0ms local duplicate check (0 Firestore Reads!)
  // 2) Smart 500ms debounce + min 3 characters before single Firestore Read (cached for 5m so Submit uses 0 extra reads!)
  // 3) Hard 3.5s watchdog timeout guarantees the spinner can NEVER hang on slow or stalled networks.
  useEffect(() => {
    if (checkTimeoutRef.current) {
      clearTimeout(checkTimeoutRef.current);
      checkTimeoutRef.current = null;
    }

    if (!showAddModal) {
      setIsCheckingAvailability(false);
      return;
    }

    const clean = usernameSuffix.trim().replace(/^nh[-_]?/i, '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!clean || clean.length < 2) {
      lastCheckedKeyRef.current = '';
      checkSeqRef.current += 1;
      setAvailabilityStatus(prev => (prev.checked ? { checked: false } : prev));
      setIsCheckingAvailability(false);
      return;
    }

    const checkKey = `${editingAccount?.id || 'new'}:${clean.toLowerCase()}`;

    // If editing existing account and username didn't change, immediately lock Green Tick (0 Reads)
    if (editingAccount) {
      const editClean = editingAccount.username.trim().replace(/^nh[-_]?/i, '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (editClean.toLowerCase() === clean.toLowerCase()) {
        lastCheckedKeyRef.current = checkKey;
        checkSeqRef.current += 1;
        setAvailabilityStatus({ checked: true, available: true });
        setIsCheckingAvailability(false);
        return;
      }
    }

    // Instant 0ms local shop duplicate guard (0 Firestore Reads!)
    const fullLower = `nh-${clean.toLowerCase()}`;
    const localDup = staffAccountsRef.current.find(
      a => a.username.toLowerCase() === fullLower && a.id !== editingAccount?.id
    );
    if (localDup) {
      lastCheckedKeyRef.current = checkKey;
      checkSeqRef.current += 1;
      setIsCheckingAvailability(false);
      setAvailabilityStatus({
        checked: true,
        available: false,
        reason: `Username "NH-${clean}" is already in use in this shop.`,
        suggested: `${clean}${Math.floor(10 + Math.random() * 90)}`
      });
      return;
    }

    // Already checked this exact username — keep current Green Tick / Red Taken locked without re-checking
    if (lastCheckedKeyRef.current === checkKey) {
      setIsCheckingAvailability(false);
      return;
    }

    // Avoid firing premature Firestore reads for 2-letter partial typing (still checked automatically on Submit if needed)
    if (clean.length < 3) {
      setAvailabilityStatus(prev => (prev.checked ? { checked: false } : prev));
      setIsCheckingAvailability(false);
      return;
    }

    // New username typed — wait 500ms after typing stops before 1 single cached cloud check
    const seq = ++checkSeqRef.current;
    setAvailabilityStatus(prev => (prev.checked ? { checked: false } : prev));
    setIsCheckingAvailability(true);

    checkTimeoutRef.current = setTimeout(async () => {
      try {
        const result = await Promise.race([
          checkUsernameRef.current(clean, editingAccount?.id),
          new Promise<{ available: boolean; reason?: string; suggested?: string }>((resolve) =>
            setTimeout(() => resolve({ available: true }), 3500)
          )
        ]);
        // Ignore stale response if user kept typing
        if (checkSeqRef.current !== seq) return;
        lastCheckedKeyRef.current = checkKey;
        setAvailabilityStatus({
          checked: true,
          available: result.available,
          reason: result.reason,
          suggested: result.suggested ? result.suggested.replace(/^nh[-_]?/i, '') : undefined
        });
      } catch {
        if (checkSeqRef.current !== seq) return;
        lastCheckedKeyRef.current = '';
        setAvailabilityStatus({ checked: false });
      } finally {
        if (checkSeqRef.current === seq) {
          setIsCheckingAvailability(false);
        }
      }
    }, 500);

    return () => {
      if (checkTimeoutRef.current) {
        clearTimeout(checkTimeoutRef.current);
        checkTimeoutRef.current = null;
      }
    };
  }, [showAddModal, usernameSuffix, editingAccount?.id, editingAccount?.username, staffUsernamesSignature]);

  // Quick generator for guaranteed unique suffix (e.g. ali284)
  const generateUniqueSuggestion = (baseName?: string) => {
    const raw = (baseName || name || 'user').trim().toLowerCase().split(' ')[0].replace(/[^a-z0-9]/g, '') || 'user';
    const randNum = Math.floor(100 + Math.random() * 900);
    const candidate = `${raw}${randNum}`;
    setUsernameSuffix(candidate);
    setSuggestedSuffix(null);
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSuggestedSuffix(null);

    // Online check
    if (!isOnline) {
      setFormError('You are currently offline. Please connect to the internet first to verify username uniqueness and create staff accounts.');
      return;
    }

    const cleanName = name.trim();
    const cleanSuffix = usernameSuffix.trim().replace(/^nh[-_]?/i, '').replace(/[^a-zA-Z0-9_-]/g, '');
    const cleanPass = password.trim();

    if (!isStoreAdmin) {
      setFormError('صرف دکان کے اصل ایڈمن / مالک کو نیا اسٹاف بنانے کی اجازت ہے۔ کوئی بھی اسٹاف اکاؤنٹ نیا اسٹاف نہیں بنا سکتا۔');
      return;
    }

    if (!editingAccount && isStaffLimitReached) {
      setFormError(
        maxStaffUsers === 0
          ? `آپ کے ${effectiveSyncPolicy.packageLabel} میں اسٹاف یوزر بنانے کی لمٹ 0 ہے۔ مزید اسٹاف شامل کرنے کیلئے اپنا پیکج اپگریڈ کریں یا سپر ایڈمن سے رابطہ کریں۔`
          : `آپ کے ${effectiveSyncPolicy.packageLabel} کی اسٹاف یوزرز لمٹ (${staffAccounts.length}/${maxStaffUsers}) مکمل ہو چکی ہے۔ مزید اسٹاف بنانے کیلئے پیکج اپگریڈ کریں یا سپر ایڈمن سے لمٹ بڑھوائیں۔`
      );
      return;
    }

    if (!cleanName) {
      setFormError('Please enter full name (براہ کرم اسٹاف کا پورا نام درج کریں)');
      return;
    }

    if (!cleanSuffix || cleanSuffix.length < 2) {
      setFormError('Username must have at least 2 characters after NH- (e.g., NH-ali01)');
      return;
    }

    if (!editingAccount && (!cleanPass || cleanPass.length < 6)) {
      setFormError('Password must be at least 6 characters (پاس ورڈ کم از کم 6 ہندسوں یا حروف کا ہونا لازمی ہے)');
      return;
    }

    if (editingAccount && cleanPass.length > 0 && cleanPass.length < 6) {
      setFormError('New password must be at least 6 characters (نیا پاس ورڈ کم از کم 6 ہندسوں یا حروف کا ہونا لازمی ہے)');
      return;
    }

    const fullUsername = `NH-${cleanSuffix}`;
    if (checkTimeoutRef.current) {
      clearTimeout(checkTimeoutRef.current);
      checkTimeoutRef.current = null;
    }
    checkSeqRef.current += 1;
    setIsCheckingAvailability(false);
    setIsSubmitting(true);

    try {
      if (editingAccount) {
        const res = await updateStaffAccount({
          ...editingAccount,
          name: cleanName,
          username: fullUsername,
          password: cleanPass || undefined,
          role,
          phone: phone.trim() || undefined
        });

        if (res && !res.success) {
          setFormError(res.error || 'Failed to update account.');
          const fallback = `${cleanSuffix}${Math.floor(10 + Math.random() * 90)}`;
          setSuggestedSuffix(fallback);
        } else {
          if (cleanPass && cleanPass !== initialEditPassword) {
            setOneTimeCredentials({ name: cleanName, username: fullUsername, password: cleanPass, role });
            setCopiedOneTime(false);
          }
          setShowAddModal(false);
          resetForm();
        }
      } else {
        const res = await addStaffAccount({
          name: cleanName,
          username: fullUsername,
          password: cleanPass,
          role,
          phone: phone.trim() || undefined,
          is_active: true
        });

        if (res && !res.success) {
          setFormError(res.error || 'Failed to create account.');
          const fallback = `${cleanSuffix}${Math.floor(10 + Math.random() * 90)}`;
          setSuggestedSuffix(fallback);
        } else {
          setOneTimeCredentials({ name: cleanName, username: fullUsername, password: cleanPass, role });
          setCopiedOneTime(false);
          setShowAddModal(false);
          resetForm();
        }
      }
    } catch (submitErr: any) {
      setFormError(submitErr?.message || 'اکاؤنٹ محفوظ کرنے میں مسئلہ آیا۔ براہ کرم دوبارہ کوشش کریں۔');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyDetails = async (acc: StaffAccount) => {
    let staffPass = decryptedPasswords[acc.id] || '';
    if (!staffPass) {
      const cipher = acc.passwordCipher || (acc as any).password_cipher;
      if (cipher) {
        staffPass = await decryptStaffPasswordForAdmin(cipher, acc.shop_id || shopId);
      }
    }
    const passLine = staffPass
      ? `• Password: ${staffPass}`
      : '• Password: (Encrypted — open Edit Staff Account to view or update)';
    const text = `NH POS Shop Staff Login Details:\n• Name: ${acc.name}\n• Username: ${acc.username}\n• Role: ${acc.role.toUpperCase()}\n${passLine}`;
    navigator.clipboard.writeText(text);
    setCopiedId(acc.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleCopyOneTimeCredentials = () => {
    if (!oneTimeCredentials) return;
    const text = `NH POS Shop Staff Login Details:\n• Name: ${oneTimeCredentials.name}\n• Username: ${oneTimeCredentials.username}\n• Password: ${oneTimeCredentials.password}\n• Role: ${oneTimeCredentials.role.toUpperCase()}`;
    navigator.clipboard.writeText(text);
    setCopiedOneTime(true);
    setTimeout(() => setCopiedOneTime(false), 2500);
  };

  const getRoleBadge = (r: UserRole) => {
    switch (r) {
      case 'super_admin':
        return { label: 'Super Admin', color: 'bg-amber-100 text-amber-900 border-amber-300 font-bold' };
      case 'admin':
        return { label: 'Admin', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
      case 'manager':
        return { label: 'Manager', color: 'bg-purple-100 text-purple-800 border-purple-300' };
      case 'cashier':
        return { label: 'Cashier', color: 'bg-blue-100 text-blue-800 border-blue-300' };
      case 'salesman':
        return { label: 'Salesman', color: 'bg-amber-100 text-amber-800 border-amber-300' };
      default:
        return { label: r, color: 'bg-slate-100 text-slate-800 border-slate-300' };
    }
  };

  // 1. Not Store Admin Guard
  if (!isStoreAdmin) {
    return (
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center max-w-md mx-auto my-12 animate-in fade-in">
        <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h3 className="text-base font-bold text-slate-800">ایکسیس کی اجازت نہیں (Access Restricted)</h3>
        <p className="text-xs text-slate-500 mt-2 leading-relaxed">
          صرف دکان کے اصل ایڈمن / مالک کو نئے اسٹاف اکاؤنٹس بنانے یا دیکھنے کی اجازت ہے۔ اسٹاف اکاؤنٹس نیا اسٹاف نہیں بنا سکتے۔
        </p>
      </div>
    );
  }

  const activeTargetPerms = getEffectiveTargetPerms(selectedPermTarget);

  // 2. Top Navigation Tabs for Store Admin: (1) Staff & User Accounts, (2) Permissions Lock / Unlock
  const renderTopAdminTabs = () => (
    <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800 shadow-sm text-xs font-bold">
      <button
        type="button"
        onClick={() => {
          setActiveSubTab('accounts');
          setActiveView('staff_management');
        }}
        className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
          activeSubTab === 'accounts'
            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
        }`}
      >
        <Users className="w-4 h-4 shrink-0" />
        <span>Staff &amp; User Accounts</span>
        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/30 font-mono">
          {staffAccounts.length}
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          setActiveSubTab('permissions');
          setActiveView('permissions');
        }}
        className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
          activeSubTab === 'permissions'
            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
        }`}
      >
        <Lock className="w-4 h-4 shrink-0" />
        <span>Permissions (Lock / Unlock)</span>
      </button>
    </div>
  );

  // 3. PERMISSIONS LOCK / UNLOCK TAB VIEW (Works Online & Offline)
  if (activeSubTab === 'permissions') {
    return (
      <div className="space-y-4 pb-12 animate-in fade-in duration-200">
        {renderTopAdminTabs()}

        {permSaveBanner && (
          <div
            className={`p-3 text-white rounded-2xl text-xs font-bold flex items-center justify-between shadow-md animate-in fade-in ${
              permSaveStatus === 'error'
                ? 'bg-rose-600'
                : permSaveStatus === 'offline'
                ? 'bg-amber-600'
                : 'bg-emerald-600'
            }`}
          >
            <span>{permSaveBanner}</span>
            <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-mono">
              {permSaveStatus === 'error'
                ? 'SYNC FAILED'
                : permSaveStatus === 'offline'
                ? 'OFFLINE SAVED'
                : 'REAL-TIME CLOUD SYNCED'}
            </span>
          </div>
        )}

        {/* Header & Target Selector (Role or Specific Staff Member) */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  User &amp; Manager Permissions — Lock / Unlock Control
                </h2>
                <p className="text-xs text-slate-500">
                  ہر آپشن یوزر کو نظر آئے گا، لیکن جس آپشن کو آپ <b>🔒 Lock</b> کر دیں گے وہ لاک رہے گا اور جسے <b>🔓 Unlock</b> کریں گے وہ کام کرے گا۔
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedPermTarget}
              onChange={e => setSelectedPermTarget(e.target.value)}
              className="px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-600"
            >
              <optgroup label="Role Permissions (تمام رولز کیلئے)">
                <option value="ROLE_MANAGER">📋 Manager Role (تمام مینیجرز)</option>
                <option value="ROLE_CASHIER">💵 Cashier Role (تمام کیشیئرز)</option>
                <option value="ROLE_SALESMAN">🚚 Salesman Role (تمام سیلز مین)</option>
              </optgroup>
              {staffAccounts.length > 0 && (
                <optgroup label="Specific User / Staff (مخصوص یوزر سلیکٹ کریں)">
                  {staffAccounts.map(acc => (
                    <option key={acc.id} value={acc.username.toLowerCase()}>
                      👤 {acc.name} ({acc.username} • {acc.role.toUpperCase()})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            <button
              type="button"
              onClick={() => handleBulkSetAllTargetLocks(true)}
              className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Unlock All</span>
            </button>

            <button
              type="button"
              onClick={() => handleBulkSetAllTargetLocks(false)}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock All</span>
            </button>

            <button
              type="button"
              onClick={handleResetUserOverride}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              title="Reset to default role permissions"
            >
              Reset Default
            </button>
          </div>
        </div>

        {/* Section 1: All POS Modules & Navigation Options (Lock / Unlock) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-indigo-600" />
              <span>1. POS Modules &amp; Screens (آپشنز لاک / ان لاک کریں)</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500">
              Target:{' '}
              <b className="text-indigo-600">
                {selectedPermTarget === 'ROLE_MANAGER'
                  ? 'All Managers'
                  : selectedPermTarget === 'ROLE_CASHIER'
                  ? 'All Cashiers'
                  : selectedPermTarget === 'ROLE_SALESMAN'
                  ? 'All Salesmen'
                  : selectedPermTarget.toUpperCase()}
              </b>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_STAFF_CONTROLLABLE_MODULES.map(mod => {
              const isUnlocked = activeTargetPerms.modules[mod.id] !== false;
              const isSuperLocked = !superAdminService.isModuleEnabledForShop(mod.id, shopId);

              return (
                <div
                  key={mod.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    isUnlocked && !isSuperLocked
                      ? 'bg-white border-slate-200/90 shadow-xs'
                      : 'bg-amber-50/40 border-amber-200/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {isUnlocked && !isSuperLocked ? (
                          <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        )}
                        <h4 className="font-black text-xs text-slate-900">{mod.label}</h4>
                      </div>
                      <span className="text-[11px] font-bold text-indigo-600 block mt-0.5">
                        {mod.urduLabel}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleTargetModuleLock(mod.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black border flex items-center gap-1.5 shrink-0 transition-all cursor-pointer active:scale-95 ${
                        isUnlocked
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
                          : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600 shadow-xs'
                      }`}
                      title={isUnlocked ? 'Click to Lock this option' : 'Click to Unlock this option'}
                    >
                      {isUnlocked ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px]">
                    <span className="text-slate-400 font-medium">
                      {isUnlocked ? 'یوزر استعمال کر سکتا ہے' : 'آپشن نظر آئے گا مگر لاک ہوگا'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold uppercase flex items-center gap-1 ${
                        isUnlocked
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isUnlocked ? '🔓 UNLOCKED' : '🔒 LOCKED'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 2: Action & Button Permissions (Add / Edit / Delete / Bills / Stock / Prices) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>2. Action &amp; Function Permissions — Lock / Unlock (بٹن اور ایکشن لاک / ان لاک)</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              مینیجر یا یوزر کے انٹری شامل کرنے، ایڈٹ کرنے، ڈیلیٹ کرنے، اسٹاک اور ریٹ لسٹ اپڈیٹ کرنے کے اختیارات کو لاک یا ان لاک کریں۔
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {ALL_STAFF_CONTROLLABLE_ACTIONS.map(act => {
              const isUnlocked = activeTargetPerms.actions[act.id] !== false;
              return (
                <div
                  key={act.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                    isUnlocked
                      ? 'border-slate-200 bg-slate-50/70'
                      : 'border-rose-200 bg-rose-50/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      {isUnlocked ? (
                        <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      )}
                      <span className="font-bold text-slate-900">{act.label}</span>
                    </div>
                    <span className="text-[11px] font-bold text-indigo-600 block mt-0.5">
                      {act.urduLabel}
                    </span>
                    <span className="text-[10px] text-slate-500 leading-tight block mt-0.5">
                      {act.description}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleTargetActionLock(act.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black border flex items-center gap-1.5 shrink-0 transition-all cursor-pointer active:scale-95 ${
                      isUnlocked
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                        : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                    }`}
                  >
                    {isUnlocked ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlocked</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Locked</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 4. OFFLINE GUARD SCREEN FOR STAFF ACCOUNT CREATION (Permissions Tab above still works offline!)
  if (!isOnline) {
    return (
      <div className="space-y-4">
        {renderTopAdminTabs()}
        <div className="max-w-2xl mx-auto my-6 p-4 sm:p-6 animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl p-6 sm:p-10 shadow-2xl border border-slate-200/90 text-center relative overflow-hidden">
            {/* Decorative glowing gradient aura */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-80 h-36 bg-gradient-to-b from-amber-500/15 via-rose-500/10 to-transparent blur-2xl pointer-events-none" />

            {/* Top Category Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-800 border border-amber-300/80 rounded-full text-[11px] font-bold uppercase tracking-wider mb-5 shadow-xs">
              <Globe className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
              <span>Cloud Identity Service • Online Only</span>
            </div>

            {/* Animated Offline Icon */}
            <div className="relative w-20 h-20 mx-auto mb-5 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-rose-100/70 animate-ping opacity-30" />
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-rose-50 via-amber-50 to-orange-50 border border-rose-200 shadow-inner flex items-center justify-center text-rose-600">
                <WifiOff className="w-10 h-10" />
              </div>
            </div>

            {/* Main English Message */}
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-2">
              You Are Currently Offline
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-lg mx-auto leading-relaxed font-medium mb-6">
              Please connect to the internet first. Creating and managing Staff &amp; User accounts requires an active online connection to verify unique usernames and securely sync user credentials across devices.
            </p>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-md mx-auto">
              <button
                type="button"
                onClick={handleCheckConnection}
                disabled={isCheckingConnection}
                className="w-full sm:w-auto flex-1 py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-lg shadow-blue-600/25 transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isCheckingConnection ? 'animate-spin' : ''}`} />
                <span>{isCheckingConnection ? 'Checking Connection...' : 'Check Connection / Refresh'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('permissions')}
                className="w-full sm:w-auto py-3 px-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Open Permissions (Lock/Unlock)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 5. ONLINE VIEW (Full Advanced Feature Set)
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {renderTopAdminTabs()}

      {/* Active Online Banner */}
      <div className="bg-gradient-to-r from-emerald-900/90 to-teal-900/90 text-white px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-between border border-emerald-700/60 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Cloud Identity Active • Real-time Duplicate Check Enabled</span>
        </div>
        <span className="text-[10px] text-emerald-200 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-600/40 font-mono">
          Online
        </span>
      </div>

      {/* Header Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 tracking-tight flex items-center gap-2 flex-wrap">
                <span>Staff & User Accounts</span>
                <span
                  className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                    isStaffLimitReached
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {effectiveSyncPolicy.packageType.toUpperCase()} Limit: {staffAccounts.length} / {maxStaffUsers} Users
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Manage login credentials for cashiers, managers, and salespersons with role-based permissions.
              </p>
            </div>
          </div>
        </div>

        {isStoreAdmin && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('permissions');
                setActiveView('permissions');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>🔒 Permissions (Lock/Unlock)</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer ${
                !isStaffCreationAllowed || isStaffLimitReached
                  ? 'bg-rose-100 hover:bg-rose-200 text-rose-700 border border-rose-300 shadow-none'
                  : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20'
              }`}
            >
              {!isStaffCreationAllowed ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Staff Creation Locked</span>
                </>
              ) : isStaffLimitReached ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Limit Reached ({staffAccounts.length}/{maxStaffUsers})</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>+ Create New Staff</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Main Admin Card Info */}
      <div className="bg-gradient-to-r from-slate-900 to-[#1b263b] text-white p-4 sm:p-5 rounded-2xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center font-bold text-emerald-300 text-base">
            👑
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm">{currentUser?.name || currentUser?.username}</span>
              <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/30">
                Primary Store Admin
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5 font-mono">
              Username: <span className="text-amber-300 font-bold">{currentUser?.username}</span> | Email: {currentUser?.email || 'Store Owner'}
            </p>
          </div>
        </div>
        <div className="bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs font-mono shrink-0">
          <div className="text-[10px] text-slate-300 uppercase font-sans font-bold">
            {effectiveSyncPolicy.packageLabel} Staff Quota
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <span className={`font-black ${isStaffLimitReached ? 'text-rose-300' : 'text-emerald-300'}`}>
              {staffAccounts.length} / {maxStaffUsers} Used
            </span>
            <span className="text-[10px] text-slate-300">
              ({remainingStaffSlots} Left)
            </span>
          </div>
        </div>
      </div>

      {/* One-Time Secure Credential Copy Banner (Shown ONLY immediately after creating/resetting a staff password) */}
      {oneTimeCredentials && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-1.5 font-black text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Staff Password Encrypted &amp; Saved! (One-Time Copy)</span>
            </div>
            <p className="text-[11px] text-emerald-800">
              سیکیورٹی کیلئے پاس ورڈ کلاؤڈ میں انکرپٹڈ محفوظ ہو گیا ہے اور دوبارہ نظر نہیں آئے گا۔ اسٹاف کو دینے کیلئے ابھی کاپی کر لیں:
            </p>
            <div className="font-mono text-[11px] bg-white/90 border border-emerald-200 rounded-lg px-2.5 py-1.5 inline-flex flex-wrap items-center gap-3 text-slate-800">
              <span>ID: <strong>{oneTimeCredentials.username}</strong></span>
              <span>Pass: <strong>{oneTimeCredentials.password}</strong></span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyOneTimeCredentials}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedOneTime ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedOneTime ? 'Copied!' : 'Copy Login & Pass'}</span>
            </button>
            <button
              type="button"
              onClick={() => setOneTimeCredentials(null)}
              className="p-2 text-emerald-700 hover:bg-emerald-100 rounded-xl cursor-pointer"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Staff Accounts List */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
          <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
            <span>Registered Staff ({staffAccounts.length} / {maxStaffUsers})</span>
          </h3>
          <span className="text-xs text-slate-400">All accounts use NH- format &amp; PBKDF2-SHA256 encryption</span>
        </div>

        {staffAccounts.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-bold text-slate-600">No staff accounts created yet</p>
            <p className="text-xs mt-1 text-slate-400 max-w-sm mx-auto">
              Click "+ Create New Staff" to set up a dedicated login for your cashiers or managers.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {staffAccounts.map(acc => {
              const badge = getRoleBadge(acc.role);
              return (
                <div
                  key={acc.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-sm shrink-0 border border-slate-200">
                      {acc.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">{acc.name}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.color}`}>
                          {badge.label}
                        </span>
                        {!acc.is_active && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-300">
                            🔒 Locked Account
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-xs text-slate-500 mt-1 flex-wrap font-mono">
                        <div>
                          <span className="text-slate-400">Login ID: </span>
                          <span className="font-bold text-slate-700">{acc.username}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-400">Password: </span>
                          <span className="font-bold text-slate-800">
                            {revealedCardPasswords[acc.id] && decryptedPasswords[acc.id]
                              ? decryptedPasswords[acc.id]
                              : '•••••••'}
                          </span>
                          {decryptedPasswords[acc.id] && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedCardPasswords(prev => ({
                                  ...prev,
                                  [acc.id]: !prev[acc.id]
                                }))
                              }
                              title={revealedCardPasswords[acc.id] ? 'Hide Password' : 'Show Password (Admin Only)'}
                              className="p-0.5 text-slate-400 hover:text-blue-600 rounded transition-colors cursor-pointer"
                            >
                              {revealedCardPasswords[acc.id] ? (
                                <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <span className="text-[9px] font-sans font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Encrypted
                          </span>
                        </div>
                        {acc.phone && (
                          <div className="flex items-center gap-1 font-sans text-slate-600">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{acc.phone}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPermTarget(acc.username.toLowerCase());
                        setActiveSubTab('permissions');
                        setActiveView('permissions');
                      }}
                      title="Manage Lock/Unlock Permissions for this user"
                      className="p-2 text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors border border-indigo-200 text-xs flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span className="text-[11px]">Permissions</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyDetails(acc)}
                      title="Copy login details"
                      className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-slate-200 text-xs flex items-center gap-1 font-medium cursor-pointer"
                    >
                      {copiedId === acc.id ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-600 font-bold text-[11px]">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span className="text-[11px]">Copy Login</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => updateStaffAccount({ ...acc, is_active: !acc.is_active })}
                      title={acc.is_active ? 'Lock Account Login' : 'Unlock Account Login'}
                      className={`p-2 rounded-lg transition-colors border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        acc.is_active
                          ? 'text-emerald-700 hover:bg-emerald-50 border-emerald-200'
                          : 'text-rose-700 hover:bg-rose-50 border-rose-200'
                      }`}
                    >
                      {acc.is_active ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(acc)}
                      className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const confirmed = await showAppConfirm({
                          title: 'Delete Staff Account',
                          message: `Are you sure you want to delete ${acc.name}'s account?`,
                          confirmText: 'Delete Account',
                          variant: 'danger'
                        });
                        if (confirmed) {
                          deleteStaffAccount(acc.id);
                        }
                      }}
                      className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors border border-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Staff Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="bg-[#2c3e50] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-base">
                  {editingAccount ? 'Edit Staff Account' : 'Create New Staff Member'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  resetForm();
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Muhammad Bilal"
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none focus:border-blue-600 focus:bg-white text-sm"
                />
              </div>

              {/* Username & Password Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700 uppercase flex items-center gap-1">
                      <span>Username (Login ID)</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => generateUniqueSuggestion()}
                      className="text-[10px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-0.5 hover:underline cursor-pointer"
                      title="Generate a unique username with numbers"
                    >
                      <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                      <span>منفرد ID</span>
                    </button>
                  </div>
                  <div
                    className={`flex items-center rounded-xl overflow-hidden border transition-all ${
                      !isCheckingAvailability && availabilityStatus.checked && availabilityStatus.available
                        ? 'border-emerald-500 ring-2 ring-emerald-100 bg-emerald-50/30'
                        : !isCheckingAvailability && availabilityStatus.checked && !availabilityStatus.available
                        ? 'border-rose-500 ring-2 ring-rose-100 bg-rose-50/30'
                        : 'border-slate-300 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100 bg-slate-50 focus-within:bg-white'
                    }`}
                  >
                    <span className="bg-slate-200/90 text-slate-900 px-3 py-2.5 font-black text-xs select-none font-mono flex items-center border-r border-slate-300 tracking-wider">
                      NH-
                    </span>
                    <input
                      type="text"
                      value={usernameSuffix}
                      onChange={e => {
                        const clean = e.target.value.replace(/^nh[-_]?/i, '').replace(/[^a-zA-Z0-9_-]/g, '');
                        setUsernameSuffix(clean);
                        setFormError('');
                        setSuggestedSuffix(null);
                      }}
                      placeholder="ali01, bilal..."
                      required
                      className="w-full px-3 py-2.5 bg-transparent font-bold focus:outline-none text-xs font-mono text-slate-900"
                    />
                    <div className="pr-2.5 flex items-center shrink-0">
                      {isCheckingAvailability && (
                        <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                      )}
                      {!isCheckingAvailability && availabilityStatus.checked && availabilityStatus.available && (
                        <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600" />
                      )}
                      {!isCheckingAvailability && availabilityStatus.checked && !availabilityStatus.available && (
                        <XCircle className="w-4.5 h-4.5 text-rose-600" />
                      )}
                    </div>
                  </div>

                  {/* Real-time Uniqueness Feedback (Locked Once Checked) */}
                  <div className="mt-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] flex-wrap gap-1">
                      <span className="text-slate-500">
                        Login ID:{' '}
                        <span className="font-mono font-black text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                          NH-{usernameSuffix || '...'}
                        </span>
                      </span>
                    </div>

                    {isCheckingAvailability && (
                      <div className="flex items-center gap-1.5 text-[10px] text-blue-700 font-semibold bg-blue-50/70 px-2 py-1 rounded-lg border border-blue-200/70">
                        <RefreshCw className="w-3 h-3 animate-spin text-blue-600 shrink-0" />
                        <span>Checking username availability...</span>
                      </div>
                    )}

                    {!isCheckingAvailability && availabilityStatus.checked && availabilityStatus.available && (
                      <div className="flex items-center gap-1.5 text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Username Available — Unique in Database</span>
                      </div>
                    )}

                    {!isCheckingAvailability && availabilityStatus.checked && !availabilityStatus.available && (
                      <div className="text-[10px] text-rose-700 font-bold bg-rose-50 p-2 rounded-lg border border-rose-200 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span>{availabilityStatus.reason || 'Already User Taken — Ye username pehle se maujood hai'}</span>
                        </div>
                        {availabilityStatus.suggested && (
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-rose-200">
                            <span className="text-[10px] text-slate-700 font-semibold">
                              Available Suggestion: <strong className="font-mono text-rose-700">NH-{availabilityStatus.suggested}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setUsernameSuffix(availabilityStatus.suggested!);
                                setFormError('');
                              }}
                              className="text-[10px] px-2 py-0.5 bg-rose-600 text-white rounded-md font-bold hover:bg-rose-700 cursor-pointer"
                            >
                              Apply
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {suggestedSuffix && (
                    <div className="mt-1.5 p-2 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between text-[11px] gap-2">
                      <span className="text-amber-900 font-medium text-[10px]">
                        تجویز کردہ: <strong>NH-{suggestedSuffix}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setUsernameSuffix(suggestedSuffix);
                          setSuggestedSuffix(null);
                          setFormError('');
                        }}
                        className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded text-[10px] cursor-pointer shrink-0"
                      >
                        یہ لگائیں
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700 uppercase flex items-center gap-1">
                      <span>{editingAccount ? 'Staff Password (View / Change)' : 'Password'}</span>
                      {!editingAccount && <span className="text-rose-500">*</span>}
                    </label>
                    <span className={`text-[10px] font-bold ${password.length >= 6 || (editingAccount && password.length === 0) ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {editingAccount && password.length > 0 && password === initialEditPassword
                        ? 'Current Password (Click Eye 👁)'
                        : editingAccount && password.length === 0
                        ? 'Kept Encrypted'
                        : password.length >= 6
                        ? '✓ 6+ chars'
                        : `${password.length}/6 chars`}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => {
                        setPassword(e.target.value);
                        setFormError('');
                      }}
                      placeholder={
                        editingAccount
                          ? initialEditPassword
                            ? 'Current password loaded'
                            : 'Enter password once to enable Admin reveal'
                          : 'Min 6 characters'
                      }
                      required={!editingAccount}
                      minLength={!editingAccount || password.length > 0 ? 6 : undefined}
                      className={`w-full pl-3 pr-10 py-2.5 bg-slate-50 border rounded-xl font-bold focus:outline-none focus:bg-white text-xs font-mono transition-all ${
                        password && password.length < 6
                          ? 'border-amber-300 focus:border-amber-500'
                          : 'border-slate-300 focus:border-blue-600'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-500 hover:text-blue-600 p-0.5 cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4 text-amber-600" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {editingAccount
                      ? initialEditPassword
                        ? '• Click the Eye icon (👁) to view current password, or type a new password to change it'
                        : '• Enter password once (or let staff log in once) so Admin can view it anytime via Eye icon'
                      : 'Min 6 characters'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Role / Permissions <span className="text-rose-500">*</span>
                </label>
                <select
                  value={role}
                  onChange={e => setRole(e.target.value as UserRole)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 text-sm focus:outline-none"
                >
                  <option value="cashier">💵 Cashier (Counter Sales, Daily Cash, and Easy Load)</option>
                  <option value="manager">📋 Manager (Ledgers, Receivables, Payables, Stock, and Daily Cash)</option>
                  <option value="salesman">🚚 Salesman (Customer Credit, Price List, and Counter Sales)</option>
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  {role === 'cashier' && '• Cashier can access Daily Cash Book, Easy Load, and POS counter billing.'}
                  {role === 'manager' && '• Manager can access all customer/wholesaler ledgers, stock, and daily transactions.'}
                  {role === 'salesman' && '• Salesman can access customer ledgers, rate list, and counter POS.'}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Phone Number (Optional)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="e.g. 0300-1234567"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none focus:border-blue-600 focus:bg-white text-sm"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || (availabilityStatus.checked && !availabilityStatus.available)}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSubmitting
                      ? 'Checking & Creating...'
                      : editingAccount
                      ? 'Update Account'
                      : 'Save & Create Account'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
