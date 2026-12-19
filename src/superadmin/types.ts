/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SuperAdminSession {
  isAuthenticated: boolean;
  masterEmail: string;
  loginTime: string;
  token?: string;
}

export type ControllableModuleId =
  | 'daily_cash'
  | 'back_cash'
  | 'easyload'
  | 'bottle_stock'
  | 'items_price'
  | 'wholesaler'
  | 'customer'
  | 'pos'
  | 'monthly_summary'
  | 'staff_management'
  | 'deleted_history'
  | 'google_drive_vault'
  | 'reminders'
  | 'expenses'
  | 'sql_import'
  | 'backup_restore';

export type ShopPackageType = 'free' | 'basic' | 'pro';

export interface ShopPackagePolicy {
  packageType: ShopPackageType;
  label: string;
  urduLabel: string;
  autoSyncIntervalMinutes: number; // Default 30m (Super Admin can set lower or higher, e.g. 5m, 10m, 15m, 30m, 60m)
  dailyManualBypassLimit: number; // Daily shared shop-wide manual "Update Now" bypass button clicks across all users of a shop
  maxStaffUsers: number; // Max staff/user accounts allowed in this package (Default: Free = 0, Basic = 5, Pro = 20)
  allowGoogleDriveVault: boolean; // 15GB Free Google Drive Receipt & Bill Screenshot Vault permission
  packageModules?: Record<string, boolean>; // Per-package tier default module & feature lock/unlock map (e.g. pos, monthly_summary, staff_management, sql_import, data_export, google_drive_vault)
  originalPricePkr: number; // Default: Free = 0, Basic = 500, Pro = 1000
  isSpecialOfferActive?: boolean; // When true, originalPricePkr is shown crossed-out (line-through) and specialOfferPricePkr is highlighted
  specialOfferPricePkr?: number; // Discounted sale price in PKR
  specialOfferLabel?: string; // e.g. "Special Offer", "Limited Time Sale"
}

export interface ShopCustomSyncOverrides {
  packageType?: ShopPackageType;
  autoSyncIntervalMinutes?: number;
  dailyManualBypassLimit?: number;
  maxStaffUsers?: number;
  allowGoogleDriveVault?: boolean;
  originalPricePkr?: number;
  isSpecialOfferActive?: boolean;
  specialOfferPricePkr?: number;
  specialOfferLabel?: string;
  packageActivatedAt?: string; // YYYY-MM-DD
  packageExpiresAt?: string; // YYYY-MM-DD (inclusive end of day)
  packageDurationPreset?: string; // 'trial' | '1m'..'24m' | 'manual'
  packageDurationLabel?: string; // 'Trial', '1 Month'..'24 Months', 'Manual Date'
  packageIsTrial?: boolean;
}

export interface ShopPackageSubscriptionStatus {
  configuredPackageType: ShopPackageType;
  effectivePackageType: ShopPackageType;
  activatedAt: string | null;
  expiresAt: string | null;
  formattedActivatedAt: string | null;
  formattedExpiresAt: string | null;
  remainingDays: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean; // true when 0..3 days remaining before expiry
  isTrial: boolean;
  durationPreset: string;
  durationLabel: string;
}

export interface ShopDailyBypassState {
  date: string; // YYYY-MM-DD (local date)
  usedCount: number; // Shared count across Admin + all Staff of the shop today
  dailyLimit?: number;
  autoSyncIntervalMinutes?: number;
  maxStaffUsers?: number;
  packageType?: ShopPackageType;
  packageActivatedAt?: string;
  packageExpiresAt?: string;
  packageDurationPreset?: string;
  packageDurationLabel?: string;
  packageIsTrial?: boolean;
  lastBypassedBy?: string;
  lastBypassedAt?: string;
}

export interface PlatformModuleControlConfig {
  globalModules: Record<string, boolean>; // moduleId -> enabled/disabled globally
  shopOverrides: Record<string, Record<string, boolean>>; // shopId -> { moduleId -> enabled/disabled }
  packageDefaults?: Record<ShopPackageType, ShopPackagePolicy>;
  shopPackageOverrides?: Record<string, ShopCustomSyncOverrides>; // shopId -> package & sync timer/bypass overrides
  featurePermissions: {
    allowShopSignup: boolean;
    allowStaffCreation: boolean;
    allowStaffDeleteTransactions: boolean;
    allowDataExport: boolean;
    allowSqlImport: boolean;
    allowGoogleDriveVault?: boolean;
    requireStrongPasswords: boolean;
    dataUpdateDelayMs?: number; // Default 1000ms (1 sec) loading wheel delay on add/edit/delete
  };
  videoGuides?: VideoGuideItem[];
  videoGuideCategories?: string[];
  showVideoGuidePublicStats?: boolean;
  allowShopAdminsAddSimPackages?: boolean;
  customSimNetworks?: CustomSimNetwork[];
  customSimCategories?: CustomSimOption[];
  customSimRegions?: CustomSimOption[];
  customSimValidities?: CustomSimOption[];
  customSimSocialApps?: CustomSimOption[];
  customSimGamingApps?: CustomSimOption[];
  customSimPackageFields?: CustomSimOption[];
  simPackageShareLinks?: string[];
  updatedAt: string;
  updatedBy: string;
}

import { ShopUsageTelemetry } from '../utils/usageTracker';
import type { ShopUsageActivitySummary } from '../services/userActivityService';
import type { VideoGuideItem } from '../services/videoGuideService';
import type { CustomSimNetwork, CustomSimOption } from '../services/simPackagesService';

export interface TenantShopInfo {
  id: string; // shop ID (usually owner UID)
  shop_name: string;
  owner_name: string;
  owner_email: string;
  phone?: string;
  province?: string;
  district?: string;
  city?: string;
  address?: string;
  created_at: string;
  is_active: boolean;
  package_type?: ShopPackageType;
  auto_sync_interval_minutes?: number;
  daily_manual_bypass_limit?: number;
  max_staff_users?: number;
  daily_bypass_state?: ShopDailyBypassState;
  total_transactions?: number;
  total_staff?: number;
  last_activity?: string;
  last_data_sync_at?: number;
  last_data_sync_by?: string;
  estimated_balance?: number;
  disabled_modules?: string[];
  usage_telemetry?: ShopUsageTelemetry;
  usage_activity_summary?: ShopUsageActivitySummary;
}

export type AuditSeverity = 'info' | 'warn' | 'alert';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  shop_id: string;
  shop_name: string;
  user_name: string;
  user_role: string;
  action: string;
  details: string;
  severity: AuditSeverity;
}

export interface PlatformMetrics {
  totalShops: number;
  activeShopsCount: number;
  suspendedShopsCount: number;
  totalPlatformStaff: number;
  totalTransactionsRecorded: number;
  systemSyncHealth: 'healthy' | 'degraded' | 'offline';
  lastHealthCheck: string;
}

export interface ModuleHealthTestResult {
  moduleId: string;
  moduleName: string;
  category: 'Auth & Security' | 'POS & Ledger' | 'Cloud & Sync' | 'SuperAdmin Control';
  status: 'passed' | 'warning' | 'failed';
  latencyMs: number;
  details: string;
}

export type StaffPermissionActionId =
  | 'allowAddEntry'
  | 'allowEditEntry'
  | 'allowDeleteEntry'
  | 'allowManageBills'
  | 'allowManageStock'
  | 'allowManagePrices';

export interface StaffTargetPermissions {
  modules: Record<string, boolean>; // moduleId -> true (Unlocked) / false (Locked)
  actions: Record<StaffPermissionActionId, boolean>; // actionId -> true (Unlocked) / false (Locked)
}

export interface ShopStaffPermissionsConfig {
  rolePermissions: {
    manager: StaffTargetPermissions;
    cashier: StaffTargetPermissions;
    salesman: StaffTargetPermissions;
  };
  userOverrides: Record<string, StaffTargetPermissions>; // key: lowercase username
  updatedAt: string;
  updatedBy?: string;
}

export type MaintenanceTargetMode = 'all' | 'package' | 'shops';
export type MaintenanceTargetRoleScope = 'all' | 'staff_only' | 'admin_only';

export interface MaintenanceConfig {
  enabled: boolean;
  targetMode: MaintenanceTargetMode;
  targetPackages: ShopPackageType[];
  targetShopIds: string[];
  excludedShopIds: string[];
  targetRoles: MaintenanceTargetRoleScope;
  includeTrialOnly?: boolean;
  notice: string;
  durationMinutes: number; // 0 = indefinite until turned off
  startedAt: string | null;
  endsAt: string | null;
  updatedAt: string;
  updatedBy: string;
}

