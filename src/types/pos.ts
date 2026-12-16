/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'super_admin' | 'admin' | 'manager' | 'cashier' | 'salesman' | 'user';

export type DashboardMode = 'jazz_karyana' | 'inventory';

export interface ShopProfile {
  id: string; // Shop ID (matches Owner UID)
  shop_name: string;
  owner_name: string;
  owner_email: string;
  owner_uid: string;
  google_uid?: string; // Google sub claim UID
  google_verified?: boolean; // Permanent Google verification status
  google_verified_at?: string;
  password_configured?: boolean;
  password?: string; // Owner password (legacy or display)
  passwordHash?: string; // Cryptographic PBKDF2 hash
  passwordSalt?: string; // Cryptographic salt
  isLegacyPassword?: boolean; // Flagged true when account uses temporary 123456 migration password
  phone?: string;
  province?: string;
  district?: string;
  city?: string;
  address?: string;
  owner_name_updated_date?: string; // YYYY-MM-DD from which updated owner_name applies
  package_type?: 'free' | 'basic' | 'pro';
  auto_sync_interval_minutes?: number;
  daily_manual_bypass_limit?: number;
  daily_bypass_state?: {
    date: string;
    usedCount: number;
    dailyLimit?: number;
    autoSyncIntervalMinutes?: number;
    packageType?: 'free' | 'basic' | 'pro';
    lastBypassedBy?: string;
    lastBypassedAt?: string;
  };
  easyload_commission_config?: import('../core/easyloadPurchaseEngine').EasyloadCommissionConfig;
  pos_print_settings?: PosPrintSettings;
  dashboard_mode?: DashboardMode;
  created_at: string;
  last_login?: string;
}

export interface PosPrintSettings {
  defaultPaperSize: '58mm' | '63mm' | '80mm' | 'a4' | 'custom';
  customWidthMm: number;
  customMarginMm?: number;
  customFontSizePx?: number;
  footerNote?: string;
}

export interface User {
  username: string;
  role: UserRole;
  name?: string;
  email?: string;
  password?: string;
  isGoogleUser?: boolean;
  photoURL?: string;
  shopId: string;
  shopName?: string;
  isDemo?: boolean;
}

export interface StaffAccount {
  id: string;
  shop_id?: string;
  username: string;
  password?: string; // Transient input only during create/reset — never persisted to Firestore or localStorage
  passwordHash?: string; // 120k-iteration PBKDF2-SHA256 salted hash
  passwordSalt?: string; // 128-bit random hex salt
  passwordCipher?: string; // Shop-Admin-only AES-256-GCM encrypted password for admin reveal (never in staff_directory)
  name: string;
  role: UserRole;
  phone?: string;
  name_updated_date?: string; // YYYY-MM-DD from which updated staff name applies
  created_at: string;
  created_by: string;
  is_active: boolean;
}

export type TransactionType = 'opening' | 'in' | 'out' | 'bill_add' | 'payment' | 'shift_closing';

export interface DailyTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  description: string;
  transaction_date: string; // YYYY-MM-DD
  created_by: string;
  created_by_name?: string;
  created_at?: string;
  edited_by?: string;
  edited_by_role?: string;
  edited_by_name?: string;
  edited_at?: string;
  deleted_by?: string;
  deleted_by_name?: string;
  deleted_at?: string;
  restored_by?: string;
  restored_by_name?: string;
  restored_at?: string;
  party_type?: 'customer' | 'wholesaler' | 'none';
  bill_id?: string;
  linked_transfer_id?: string;
  transfer_direction?: 'from_back_cash' | 'to_back_cash';
  extra_fields?: Record<string, any>;
}

export type BackCashType = 'receiving' | 'out' | 'opening' | 'closing' | 'closing_minus' | 'commission' | 'transfer_to_shop' | 'transfer_from_shop' | string;

export interface BackCashTransaction {
  id: string;
  type: 'receiving' | 'out' | 'opening' | 'closing' | 'closing_minus' | 'commission' | 'transfer_to_shop' | 'transfer_from_shop' | string;
  amount: number;
  note: string;
  transaction_date: string; // YYYY-MM-DD
  created_by: string;
  created_by_role?: string;
  created_by_name?: string;
  created_by_designation?: string;
  created_at?: string;
  edited_by?: string;
  edited_by_role?: string;
  edited_by_name?: string;
  edited_at?: string;
  deleted_by?: string;
  deleted_by_name?: string;
  deleted_at?: string;
  restored_by?: string;
  restored_by_name?: string;
  restored_at?: string;
  linked_transfer_id?: string;
  transfer_direction?: 'to_shop' | 'from_shop';
  extra_fields?: Record<string, any>;
}

export interface BackCashClosingLedgerEntry {
  id: string;
  amount: number;
  note: string;
  userName: string;
  userRole: string;
  createdAt?: string;
  date: string;
  type: 'closing' | 'closing_minus';
}

export interface BackCashClosingBreakdown {
  totalBalance: number;
  activeClosing: number;
  remainingCounter: number;
  userClosings: {
    userId: string;
    userName: string;
    userRole: string;
    amount: number;
  }[];
  priorPending?: number;
  priorClosing?: number;
  priorInitialClosing?: number;
  priorMinusDeducted?: number;
  priorTotal?: number;
  priorUserClosings?: {
    userId: string;
    userName: string;
    userRole: string;
    amount: number;
  }[];
  priorMinusEntries?: BackCashClosingLedgerEntry[];
  todayInitialClosing?: number;
  todayMinusDeducted?: number;
  todayClosingEntries?: BackCashClosingLedgerEntry[];
}

export interface WholesalerBill {
  id: string;
  customer_name: string;
  total_bill: number;
  total_paid?: number;
  remaining_balance: number;
  created_date: string;
  status: 'pending' | 'paid';
  invoice_number?: string;
  agency_dealer_number?: string;
  supplier_number?: string;
  order_day?: string;
  supply_day?: string;
  created_by?: string;
  created_by_name?: string;
  extra_fields?: Record<string, any>;
}

export interface CustomerBill {
  id: string;
  customer_name: string;
  total_bill: number;
  total_received?: number;
  remaining_balance: number;
  created_date: string;
  status: 'pending' | 'paid';
  invoice_number?: string;
  phone_number?: string;
  address?: string;
  order_day?: string;
  supply_day?: string;
  created_by?: string;
  created_by_name?: string;
  extra_fields?: Record<string, any>;
}

export interface EasyloadRecord {
  date_recorded: string; // YYYY-MM-DD
  jazz_opening: number;
  jazz_purchase: number;
  jazz_closing: number;
  telenor_opening: number;
  telenor_purchase: number;
  telenor_closing: number;
  zong_opening: number;
  zong_purchase: number;
  zong_closing: number;
  ufone_opening: number;
  ufone_purchase: number;
  ufone_closing: number;
  total_commission_earned: number;
}

export interface BottleItem {
  id: string;
  item_name: string;
  category: string;
  total_stock: number;
  unit_price: number; // Retail sale price
  purchase_rate?: number; // Purchase / Cost rate per unit
  unit?: string; // e.g., Pcs, Pet, Pack, Box, Bottle, Kg
  sku?: string;
  barcode?: string;
  min_stock?: number; // Low stock alert threshold (default 5)
  supplier_name?: string;
  expiry_date?: string; // YYYY-MM-DD optional expiry date
  expiry_alert_days?: number; // Days before expiry to trigger alert (default 15)
  commission_per_unit: number; // Wholesale price
  salesman_price: number;
  extra_fields?: Record<string, any>;
}

export type StockMovementType =
  | 'purchase'
  | 'sale'
  | 'damage'
  | 'customer_return'
  | 'supplier_return';

export type PosBillPaymentMethod = 'cash' | 'jazzcash' | 'easypaisa' | 'bank' | 'udhar';

export interface StockTransactionMeta {
  movement_type?: StockMovementType;
  purchase_rate?: number;
  unit_rate?: number;
  total_amount?: number;
  bill_id?: string;
  customer_name?: string;
  customer_phone?: string;
  payment_method?: PosBillPaymentMethod;
  bill_discount?: number;
  bill_paid?: number;
  unit_label?: string;
  updateItemPurchaseRate?: boolean;
}

export interface StockTransaction {
  id: string;
  item_id: string;
  item_name: string;
  user_name: string;
  action_type: 'add' | 'remove' | 'reverse';
  movement_type?: StockMovementType;
  quantity: number;
  note: string;
  created_at: string;
  purchase_rate?: number;
  unit_rate?: number;
  total_amount?: number;
  bill_id?: string;
  customer_name?: string;
  customer_phone?: string;
  payment_method?: PosBillPaymentMethod;
  bill_discount?: number;
  bill_paid?: number;
  unit_label?: string;
}

export interface EditHistoryRecord {
  id: string;
  transaction_id: string;
  source: 'shop' | 'back';
  old_amount: number;
  new_amount: number;
  edited_by: string;
  edited_at: string;
  is_read: boolean;
  note?: string;
  transaction_date?: string;
}

export interface DeletedHistoryRecord {
  id: string;
  original_id: string;
  source: 'shop_cash' | 'back_cash' | 'wholesaler_khata' | 'customer_khata';
  type: string;
  amount: number;
  note: string;
  transaction_date: string;
  created_by?: string;
  created_by_role?: string;
  created_by_name?: string;
  created_by_designation?: string;
  created_at?: string;
  deleted_by: string;
  deleted_by_name?: string;
  deleted_at: string;
  bill_id?: string;
  party_type?: 'customer' | 'wholesaler' | 'none';
  extra_fields?: Record<string, any>;
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  qty: number;
}

export interface SystemSettings {
  user_can_delete: boolean;
  maintenance_mode: boolean;
  maintenance_end_time?: string;
}

export type ReminderType =
  | 'recovery_amount'
  | 'expired_items'
  | 'returned_items'
  | 'damaged_item'
  | 'broken_items'
  | 'not_ordered'
  | 'over_order'
  | 'low_order'
  | 'others';

export interface ShopReminder {
  id: string;
  shop_id: string;
  type: ReminderType;
  message: string;
  send_mode: 'instant' | 'scheduled';
  scheduled_date: string; // YYYY-MM-DD
  scheduled_time_12h: string; // e.g. "04:30 PM"
  scheduled_at_ms: number; // Epoch ms when alert triggers

  created_by_key: string; // 'admin' or lowercase staff username ('nh-...')
  created_by_name: string;
  created_by_role: string;
  created_at: string;

  target_type: 'all' | 'user';
  target_user_key: string; // 'all', 'admin', or lowercase staff username
  target_user_name: string;

  linked_source?: 'daily_cash' | 'back_cash' | 'customer' | 'wholesaler' | 'manual';
  linked_tx_id?: string;
  linked_summary?: string;
  linked_amount?: number;

  status: 'pending' | 'completed' | 'incomplete';
  responded_by_key?: string;
  responded_by_name?: string;
  responded_by_role?: string;
  responded_at?: string;
  responded_at_ms?: number;
  response_remarks?: string;

  response_acked_by?: string[];
}

export interface ReminderDraftSeed {
  type?: ReminderType;
  message?: string;
  linked_source?: 'daily_cash' | 'back_cash' | 'customer' | 'wholesaler' | 'manual';
  linked_tx_id?: string;
  linked_summary?: string;
  linked_amount?: number;
}

