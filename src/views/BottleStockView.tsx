/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Boxes,
  Plus,
  Minus,
  Search,
  ShoppingCart,
  Receipt,
  History,
  Edit2,
  Printer,
  X,
  CheckCircle2,
  AlertTriangle,
  PackagePlus,
  Trash2,
  ArrowUpRight,
  ArrowDownLeft,
  BarChart3,
  RotateCcw,
  Barcode,
  Copy,
  PauseCircle,
  PlayCircle,
  Calendar
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { usePOS } from '../context/POSContext';
import {
  BottleItem,
  PosBillPaymentMethod,
  StockMovementType,
  StockTransaction
} from '../types/pos';
import { showAppAlert } from '../components/AppDialogHost';
import { AmountInput } from '../components/AmountInput';
import { superAdminService } from '../superadmin/superAdminService';
import { TajLogo } from '../components/TajLogo';
import {
  PosStockReportsPanel,
  resolveStockMovementType
} from '../components/PosStockReportsPanel';
import {
  CustomPaperConfig,
  POS_PRINT_SETTINGS_UPDATED_EVENT,
  ThermalPaperSize,
  buildWhatsAppBillText,
  clampCustomPaperConfig,
  evaluateItemExpiry,
  getPaperSizeDisplayLabel,
  getPaymentMethodLabel,
  getSavedCustomPaperConfig,
  getSavedThermalPaperSize,
  playPosScanBeep,
  printThermalPosReceipt,
  resolveShopPrintSettings,
  saveCustomPaperConfig,
  saveThermalPaperSize
} from '../utils/posThermalPrint';

type WorkspaceTab = 'inventory' | 'pos_bill' | 'near_expiry' | 'history' | 'reports';
type HistorySubTab = 'bills' | 'stock_log';
type NearExpiryFilter = 'alerts' | 'expired' | 'expiring_soon' | 'all_tracked';
type NearExpiryWindow = 'default' | '7' | '15' | '30' | '60' | '90';

interface PosBillLine {
  itemId: string;
  name: string;
  unitLabel: string;
  qty: number;
  unitRate: number;
  purchaseRate: number;
}

interface HeldPosBill {
  id: string;
  savedAt: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PosBillPaymentMethod;
  discountStr: string;
  lines: PosBillLine[];
}

interface PrintableBillData {
  billId: string;
  customerName: string;
  customerPhone?: string;
  paymentMethod?: PosBillPaymentMethod;
  cashierName: string;
  createdAt: string;
  items: Array<{
    name: string;
    unitLabel?: string;
    qty: number;
    unitRate: number;
    lineTotal: number;
  }>;
  subtotal: number;
  discount: number;
  grandTotal: number;
  cashReceived: number;
  changeReturn: number;
}

interface GroupedBillRecord extends PrintableBillData {
  totalQty: number;
  estimatedProfit: number;
}

const DEFAULT_CATEGORIES = [
  'Cold Drinks',
  'Grocery / Kiryana',
  'Snacks & Bakery',
  'Mobile Accessories',
  'Dairy & Water',
  'General'
];

const UNIT_OPTIONS = [
  'Pcs',
  'Pet',
  'Pack',
  'Box',
  'Bottle',
  'Kg',
  'Dozen',
  'Liter',
  'Ml',
  'Gram',
  'Maund',
  'Paao',
  'Bag',
  'Bori',
  'Carton',
  'Crate',
  'Tin',
  'Can',
  'Jar',
  'Pouch',
  'Sachet',
  'Tray',
  'Bundle',
  'Pair',
  'Set',
  'Roll',
  'Meter',
  'Foot',
  'Yard',
  'Gaz',
  'Gallon',
  'Bucket',
  'Drum',
  'Sheet',
  'Strip',
  'Tola'
];

const PAYMENT_METHOD_OPTIONS: Array<{ id: PosBillPaymentMethod; label: string }> = [
  { id: 'cash', label: 'Cash' },
  { id: 'jazzcash', label: 'JazzCash' },
  { id: 'easypaisa', label: 'EasyPaisa' },
  { id: 'bank', label: 'Bank' },
  { id: 'udhar', label: 'Udhar' }
];

const PAPER_SIZE_OPTIONS: Array<{ id: ThermalPaperSize; label: string; hint: string }> = [
  { id: '58mm', label: '58mm', hint: 'Small Thermal Roll' },
  { id: '63mm', label: '63mm', hint: 'Medium Thermal Roll' },
  { id: '80mm', label: '80mm', hint: 'Wide Thermal Roll' },
  { id: 'a4', label: 'A4', hint: 'Standard Invoice' },
  { id: 'custom', label: 'Custom', hint: 'Custom Width (mm) from Admin / Print' }
];

const getPurchaseRate = (item: BottleItem): number => {
  if (typeof item.purchase_rate === 'number' && Number.isFinite(item.purchase_rate)) {
    return item.purchase_rate;
  }
  const extraRate = Number(item.extra_fields?.purchase_rate);
  if (Number.isFinite(extraRate) && extraRate > 0) return extraRate;
  return Number(item.commission_per_unit || 0);
};

const getItemUnit = (item: BottleItem): string => {
  const u = (item.unit || item.extra_fields?.unit || '').toString().trim();
  return u || 'Pcs';
};

const getMinStock = (item: BottleItem): number => {
  if (typeof item.min_stock === 'number' && Number.isFinite(item.min_stock) && item.min_stock >= 0) {
    return item.min_stock;
  }
  const extra = Number(item.extra_fields?.min_stock);
  if (Number.isFinite(extra) && extra >= 0) return extra;
  return 5;
};

const getItemBarcode = (item: BottleItem): string => {
  return (item.barcode || item.sku || item.extra_fields?.barcode || '').toString().trim();
};

const getItemSupplier = (item: BottleItem): string => {
  return (item.supplier_name || item.extra_fields?.supplier_name || '').toString().trim();
};

const getItemExpiryDate = (item: BottleItem): string => {
  return (item.expiry_date || item.extra_fields?.expiry_date || '').toString().trim();
};

const getItemExpiryAlertDays = (item: BottleItem): number => {
  if (
    typeof item.expiry_alert_days === 'number' &&
    Number.isFinite(item.expiry_alert_days) &&
    item.expiry_alert_days >= 0
  ) {
    return Math.floor(item.expiry_alert_days);
  }
  const extra = Number(item.extra_fields?.expiry_alert_days);
  if (Number.isFinite(extra) && extra >= 0) return Math.floor(extra);
  return 15;
};

const formatExpiryDateShort = (ymd: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return ymd;
  return dt.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const formatDateTimeShort = (iso?: string): string => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

export const BottleStockView: React.FC = () => {
  const {
    currentUser,
    currentShop,
    bottleItems,
    stockTransactions,
    addBottleItem,
    updateBottleItem,
    updateItemStock,
    completeItemWisePosBill,
    setActiveView
  } = usePOS();

  // Workspace navigation
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('inventory');
  const [historySubTab, setHistorySubTab] = useState<HistorySubTab>('bills');
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Inventory tab filters
  const [invSearch, setInvSearch] = useState('');
  const [invCategory, setInvCategory] = useState('All');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [showExpiryAlertOnly, setShowExpiryAlertOnly] = useState(false);

  // Near Expiry tab filters
  const [nearExpiryFilter, setNearExpiryFilter] = useState<NearExpiryFilter>('alerts');
  const [nearExpiryWindow, setNearExpiryWindow] = useState<NearExpiryWindow>('default');
  const [nearExpirySearch, setNearExpirySearch] = useState('');
  const [nearExpiryInStockOnly, setNearExpiryInStockOnly] = useState(false);

  // POS Counter & Item-Wise Bill state
  const [posSearch, setPosSearch] = useState('');
  const [posCategory, setPosCategory] = useState('All');
  const [billLines, setBillLines] = useState<PosBillLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PosBillPaymentMethod>('cash');
  const [discountStr, setDiscountStr] = useState('');
  const [cashReceivedStr, setCashReceivedStr] = useState('');
  const [addToDailyCash, setAddToDailyCash] = useState(true);
  const [heldBills, setHeldBills] = useState<HeldPosBill[]>([]);
  const posSearchRef = useRef<HTMLInputElement>(null);

  // Thermal Printer paper preference & custom paper config (synced with Admin Print Settings)
  const [paperSize, setPaperSize] = useState<ThermalPaperSize>(
    () => resolveShopPrintSettings(currentShop?.pos_print_settings).paperSize
  );
  const [customPaper, setCustomPaper] = useState<CustomPaperConfig>(
    () => resolveShopPrintSettings(currentShop?.pos_print_settings).customConfig
  );
  const [copiedBill, setCopiedBill] = useState(false);

  // Stock Log filter
  const [logFilter, setLogFilter] = useState<
    'all' | 'purchase' | 'sale' | 'damage' | 'customer_return' | 'supplier_return'
  >('all');
  const [logSearch, setLogSearch] = useState('');

  // Add / Edit Item Modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BottleItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('General');
  const [formCustomCategory, setFormCustomCategory] = useState('');
  const [formUnit, setFormUnit] = useState('Pcs');
  const [formBarcode, setFormBarcode] = useState('');
  const [formMinStock, setFormMinStock] = useState('5');
  const [formSupplier, setFormSupplier] = useState('');
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [formExpiryAlertDays, setFormExpiryAlertDays] = useState('15');
  const [formPurchaseRate, setFormPurchaseRate] = useState('');
  const [formSaleRate, setFormSaleRate] = useState('');
  const [formWholesaleRate, setFormWholesaleRate] = useState('');
  const [formOpeningStock, setFormOpeningStock] = useState('');
  const [formOpeningNote, setFormOpeningNote] = useState('');

  // Stock In (Purchase) / Damage / Return / Out Modal state
  const [managingItemId, setManagingItemId] = useState<string | null>(null);
  const [stockMovementMode, setStockMovementMode] = useState<StockMovementType>('purchase');
  const [stockQty, setStockQty] = useState('');
  const [stockRate, setStockRate] = useState('');
  const [stockNote, setStockNote] = useState('');

  // Printable Item-Wise Bill Modal state
  const [printableBill, setPrintableBill] = useState<PrintableBillData | null>(null);

  // Keep paper size & custom paper dimensions synced with Admin Print Settings
  useEffect(() => {
    if (currentShop?.pos_print_settings) {
      const resolved = resolveShopPrintSettings(currentShop.pos_print_settings);
      setPaperSize(resolved.paperSize);
      setCustomPaper(resolved.customConfig);
    }
  }, [currentShop?.pos_print_settings]);

  useEffect(() => {
    const handlePrintSettingsSync = () => {
      setPaperSize(getSavedThermalPaperSize());
      setCustomPaper(getSavedCustomPaperConfig());
    };
    window.addEventListener(POS_PRINT_SETTINGS_UPDATED_EVENT, handlePrintSettingsSync);
    return () => window.removeEventListener(POS_PRINT_SETTINGS_UPDATED_EVENT, handlePrintSettingsSync);
  }, []);

  const heldBillsStorageKey = `nh_pos_held_bills_${currentShop?.id || 'default'}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(heldBillsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setHeldBills(parsed);
      } else {
        setHeldBills([]);
      }
    } catch {
      setHeldBills([]);
    }
  }, [heldBillsStorageKey]);

  const persistHeldBills = (next: HeldPosBill[]) => {
    setHeldBills(next);
    try {
      localStorage.setItem(heldBillsStorageKey, JSON.stringify(next));
    } catch {}
  };

  // F2 keyboard shortcut to focus POS barcode/item search box rapidly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2' && activeTab === 'pos_bill' && !itemModalOpen && !managingItemId && !printableBill) {
        e.preventDefault();
        posSearchRef.current?.focus();
        posSearchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, itemModalOpen, managingItemId, printableBill]);

  const managingItem = useMemo(
    () => (managingItemId ? bottleItems.find(b => b.id === managingItemId) || null : null),
    [bottleItems, managingItemId]
  );

  const showNotice = (ok: boolean, text: string) => {
    setBanner({ ok, text });
    setTimeout(() => {
      setBanner(prev => (prev && prev.text === text ? null : prev));
    }, 4500);
  };

  // Per-item aggregated statistics: Added Qty (Purchase), Sold Qty, Damage, Returns
  const itemStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        addedQty: number;
        soldQty: number;
        damageQty: number;
        returnQty: number;
        totalPurchaseSpend: number;
        totalSaleRevenue: number;
        lastPurchaseRate?: number;
      }
    >();

    for (const tx of stockTransactions) {
      const movement = resolveStockMovementType(tx);
      const cur = map.get(tx.item_id) || {
        addedQty: 0,
        soldQty: 0,
        damageQty: 0,
        returnQty: 0,
        totalPurchaseSpend: 0,
        totalSaleRevenue: 0
      };
      const itemRef = bottleItems.find(b => b.id === tx.item_id);
      if (movement === 'purchase') {
        const rate =
          typeof tx.purchase_rate === 'number' && Number.isFinite(tx.purchase_rate)
            ? tx.purchase_rate
            : itemRef
            ? getPurchaseRate(itemRef)
            : 0;
        const spend =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : tx.quantity * rate;
        cur.addedQty += tx.quantity;
        cur.totalPurchaseSpend += spend;
        if (cur.lastPurchaseRate === undefined && rate > 0) {
          cur.lastPurchaseRate = rate;
        }
      } else if (movement === 'sale') {
        const rate =
          typeof tx.unit_rate === 'number' && Number.isFinite(tx.unit_rate)
            ? tx.unit_rate
            : itemRef
            ? itemRef.unit_price
            : 0;
        const rev =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : tx.quantity * rate;
        cur.soldQty += tx.quantity;
        cur.totalSaleRevenue += rev;
      } else if (movement === 'damage') {
        cur.damageQty += tx.quantity;
      } else if (movement === 'customer_return' || movement === 'supplier_return') {
        cur.returnQty += tx.quantity;
      }
      map.set(tx.item_id, cur);
    }

    return map;
  }, [stockTransactions, bottleItems]);

  // Overall KPI metrics (accounting accurately for Purchases, Sales, Customer Returns & Damage Loss)
  const kpis = useMemo(() => {
    let totalAddedQty = 0;
    let totalPurchaseSpend = 0;
    let totalSoldQty = 0;
    let totalSaleRevenue = 0;
    let totalCostOfSold = 0;
    let totalDamageLoss = 0;
    let totalCustomerReturnVal = 0;
    let totalCustomerReturnCost = 0;

    for (const tx of stockTransactions) {
      const movement = resolveStockMovementType(tx);
      const itemRef = bottleItems.find(b => b.id === tx.item_id);
      const pRate =
        typeof tx.purchase_rate === 'number' && Number.isFinite(tx.purchase_rate)
          ? tx.purchase_rate
          : itemRef
          ? getPurchaseRate(itemRef)
          : 0;
      const sRate =
        typeof tx.unit_rate === 'number' && Number.isFinite(tx.unit_rate)
          ? tx.unit_rate
          : itemRef
          ? itemRef.unit_price
          : 0;

      if (movement === 'purchase') {
        totalAddedQty += tx.quantity;
        totalPurchaseSpend +=
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : tx.quantity * pRate;
      } else if (movement === 'sale') {
        const rev =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : tx.quantity * sRate;
        totalSoldQty += tx.quantity;
        totalSaleRevenue += rev;
        totalCostOfSold += tx.quantity * pRate;
      } else if (movement === 'damage') {
        totalDamageLoss +=
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : tx.quantity * pRate;
      } else if (movement === 'customer_return') {
        totalCustomerReturnVal +=
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : tx.quantity * sRate;
        totalCustomerReturnCost += tx.quantity * pRate;
      }
    }

    const totalRemainingQty = bottleItems.reduce((acc, it) => acc + (it.total_stock || 0), 0);
    const stockValueAtCost = bottleItems.reduce(
      (acc, it) => acc + (it.total_stock || 0) * getPurchaseRate(it),
      0
    );
    const stockValueAtSale = bottleItems.reduce(
      (acc, it) => acc + (it.total_stock || 0) * (it.unit_price || 0),
      0
    );
    const netSaleRevenue = Math.max(0, totalSaleRevenue - totalCustomerReturnVal);
    const netCostOfSold = Math.max(0, totalCostOfSold - totalCustomerReturnCost);
    const estimatedSoldProfit = Math.round((netSaleRevenue - netCostOfSold - totalDamageLoss) * 100) / 100;

    return {
      totalAddedQty,
      totalPurchaseSpend: Math.round(totalPurchaseSpend),
      totalSoldQty,
      totalSaleRevenue: Math.round(netSaleRevenue),
      totalRemainingQty,
      stockValueAtCost: Math.round(stockValueAtCost),
      stockValueAtSale: Math.round(stockValueAtSale),
      estimatedSoldProfit: Math.round(estimatedSoldProfit)
    };
  }, [bottleItems, stockTransactions]);

  // Distinct categories
  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    bottleItems.forEach(b => {
      if (b.category && b.category.trim()) set.add(b.category.trim());
    });
    return Array.from(set);
  }, [bottleItems]);

  // Count of items at or below their low-stock threshold
  const lowStockCount = useMemo(
    () => bottleItems.filter(it => it.total_stock <= getMinStock(it)).length,
    [bottleItems]
  );

  // Expiry alerts summary across all items (expired or within configured alert-before days)
  const expiryAlertSummary = useMemo(() => {
    let expiredCount = 0;
    let expiringSoonCount = 0;
    const statusMap = new Map<string, ReturnType<typeof evaluateItemExpiry>>();

    for (const it of bottleItems) {
      const info = evaluateItemExpiry(getItemExpiryDate(it), getItemExpiryAlertDays(it));
      statusMap.set(it.id, info);
      if (info.status === 'expired') expiredCount += 1;
      else if (info.status === 'expiring_soon') expiringSoonCount += 1;
    }

    return {
      expiredCount,
      expiringSoonCount,
      total: expiredCount + expiringSoonCount,
      statusMap
    };
  }, [bottleItems]);

  // Dedicated Near Expiry workspace dataset (supports per-item alert days or custom horizon override)
  const nearExpiryData = useMemo(() => {
    const windowOverrideDays = nearExpiryWindow === 'default' ? null : Number(nearExpiryWindow);
    const q = nearExpirySearch.trim().toLowerCase();

    const allTracked: Array<{
      item: BottleItem;
      info: ReturnType<typeof evaluateItemExpiry>;
      configuredAlertDays: number;
      stockValueAtCost: number;
    }> = [];

    let expiredCount = 0;
    let expiringSoonCount = 0;
    let safeCount = 0;
    let atRiskQty = 0;
    let atRiskValue = 0;

    for (const item of bottleItems) {
      const expDate = getItemExpiryDate(item);
      if (!expDate) continue;
      const configuredAlertDays = getItemExpiryAlertDays(item);
      const effectiveWindow = windowOverrideDays !== null ? windowOverrideDays : configuredAlertDays;
      const info = evaluateItemExpiry(expDate, effectiveWindow);
      if (info.status === 'none') continue;

      const stockValueAtCost = Math.round(Math.max(0, item.total_stock) * getPurchaseRate(item));
      if (info.status === 'expired') {
        expiredCount += 1;
        atRiskQty += Math.max(0, item.total_stock);
        atRiskValue += stockValueAtCost;
      } else if (info.status === 'expiring_soon') {
        expiringSoonCount += 1;
        atRiskQty += Math.max(0, item.total_stock);
        atRiskValue += stockValueAtCost;
      } else {
        safeCount += 1;
      }

      allTracked.push({
        item,
        info,
        configuredAlertDays,
        stockValueAtCost
      });
    }

    // Sort soonest / most expired first
    allTracked.sort((a, b) => {
      const da = a.info.daysLeft ?? Number.POSITIVE_INFINITY;
      const db = b.info.daysLeft ?? Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return a.item.item_name.localeCompare(b.item.item_name);
    });

    const filtered = allTracked.filter(entry => {
      if (nearExpiryInStockOnly && entry.item.total_stock <= 0) return false;
      if (nearExpiryFilter === 'alerts') {
        if (entry.info.status !== 'expired' && entry.info.status !== 'expiring_soon') return false;
      } else if (nearExpiryFilter === 'expired') {
        if (entry.info.status !== 'expired') return false;
      } else if (nearExpiryFilter === 'expiring_soon') {
        if (entry.info.status !== 'expiring_soon') return false;
      }
      if (!q) return true;
      return (
        entry.item.item_name.toLowerCase().includes(q) ||
        (entry.item.category || '').toLowerCase().includes(q) ||
        getItemBarcode(entry.item).toLowerCase().includes(q) ||
        getItemSupplier(entry.item).toLowerCase().includes(q) ||
        entry.info.expiryDate.toLowerCase().includes(q)
      );
    });

    return {
      expiredCount,
      expiringSoonCount,
      safeCount,
      totalTrackedCount: allTracked.length,
      alertTotal: expiredCount + expiringSoonCount,
      atRiskQty,
      atRiskValue,
      filtered
    };
  }, [bottleItems, nearExpiryWindow, nearExpiryFilter, nearExpirySearch, nearExpiryInStockOnly]);

  // Filtered inventory items
  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return bottleItems.filter(it => {
      if (invCategory !== 'All' && (it.category || 'General') !== invCategory) return false;
      if (showLowStockOnly && it.total_stock > getMinStock(it)) return false;
      if (showExpiryAlertOnly) {
        const expInfo = expiryAlertSummary.statusMap.get(it.id);
        if (!expInfo || (expInfo.status !== 'expired' && expInfo.status !== 'expiring_soon')) {
          return false;
        }
      }
      if (!q) return true;
      return (
        it.item_name.toLowerCase().includes(q) ||
        (it.category || '').toLowerCase().includes(q) ||
        getItemUnit(it).toLowerCase().includes(q) ||
        getItemBarcode(it).toLowerCase().includes(q) ||
        getItemSupplier(it).toLowerCase().includes(q) ||
        getItemExpiryDate(it).toLowerCase().includes(q)
      );
    });
  }, [bottleItems, invCategory, showLowStockOnly, showExpiryAlertOnly, expiryAlertSummary, invSearch]);

  // Filtered POS catalog items
  const filteredPosCatalog = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    return bottleItems.filter(it => {
      if (posCategory !== 'All' && (it.category || 'General') !== posCategory) return false;
      if (!q) return true;
      return (
        it.item_name.toLowerCase().includes(q) ||
        (it.category || '').toLowerCase().includes(q) ||
        getItemBarcode(it).toLowerCase().includes(q)
      );
    });
  }, [bottleItems, posCategory, posSearch]);

  // Reconstruct Item-Wise Bills from stockTransactions (grouped by bill_id or legacy "Sale Bill #SALE-...")
  const itemWiseBills = useMemo<GroupedBillRecord[]>(() => {
    const groups = new Map<string, StockTransaction[]>();
    for (const tx of stockTransactions) {
      if (tx.action_type !== 'remove') continue;
      let bId = tx.bill_id;
      if (!bId && tx.note) {
        const match = tx.note.match(/Bill\s*#([A-Za-z0-9_-]+)/i);
        if (match) bId = match[1];
      }
      if (!bId) continue;
      const list = groups.get(bId) || [];
      list.push(tx);
      groups.set(bId, list);
    }

    const result: GroupedBillRecord[] = [];
    groups.forEach((txs, billId) => {
      const first = txs[0];
      let subtotal = 0;
      let totalCost = 0;
      let totalQty = 0;

      const items = txs.map(tx => {
        const itemRef = bottleItems.find(b => b.id === tx.item_id);
        const unitRate =
          typeof tx.unit_rate === 'number' && Number.isFinite(tx.unit_rate)
            ? tx.unit_rate
            : itemRef
            ? itemRef.unit_price
            : 0;
        const purchaseRate =
          typeof tx.purchase_rate === 'number' && Number.isFinite(tx.purchase_rate)
            ? tx.purchase_rate
            : itemRef
            ? getPurchaseRate(itemRef)
            : 0;
        const lineTotal =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : Math.round(tx.quantity * unitRate * 100) / 100;
        subtotal += lineTotal;
        totalCost += tx.quantity * purchaseRate;
        totalQty += tx.quantity;
        return {
          name: tx.item_name,
          unitLabel: tx.unit_label || (itemRef ? getItemUnit(itemRef) : 'Pcs'),
          qty: tx.quantity,
          unitRate,
          lineTotal
        };
      });

      const discount = Math.max(0, Number(first.bill_discount || 0));
      const grandTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
      const cashReceived =
        typeof first.bill_paid === 'number' && Number.isFinite(first.bill_paid)
          ? first.bill_paid
          : grandTotal;
      const changeReturn = Math.max(0, Math.round((cashReceived - grandTotal) * 100) / 100);

      result.push({
        billId,
        customerName: first.customer_name || 'Walk-in Customer',
        customerPhone: first.customer_phone || undefined,
        paymentMethod: first.payment_method || 'cash',
        cashierName: first.user_name || 'Staff',
        createdAt: first.created_at,
        items,
        subtotal: Math.round(subtotal * 100) / 100,
        discount,
        grandTotal,
        cashReceived,
        changeReturn,
        totalQty,
        estimatedProfit: Math.round((grandTotal - totalCost) * 100) / 100
      });
    });

    return result.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [stockTransactions, bottleItems]);

  // Filtered Stock In / Out / Damage / Return Log
  const filteredStockLog = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return stockTransactions.filter(tx => {
      if (logFilter !== 'all' && resolveStockMovementType(tx) !== logFilter) return false;
      if (!q) return true;
      return (
        tx.item_name.toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q) ||
        (tx.bill_id || '').toLowerCase().includes(q) ||
        (tx.customer_name || '').toLowerCase().includes(q) ||
        (tx.user_name || '').toLowerCase().includes(q)
      );
    });
  }, [stockTransactions, logFilter, logSearch]);

  // POS Bill Live Totals
  const billSubtotal = useMemo(
    () => Math.round(billLines.reduce((acc, l) => acc + l.qty * l.unitRate, 0) * 100) / 100,
    [billLines]
  );
  const billDiscount = useMemo(() => {
    const d = Number(discountStr);
    if (!Number.isFinite(d) || d <= 0) return 0;
    return Math.min(billSubtotal, Math.round(d * 100) / 100);
  }, [discountStr, billSubtotal]);
  const billGrandTotal = Math.max(0, Math.round((billSubtotal - billDiscount) * 100) / 100);
  const cashReceivedNum = useMemo(() => {
    if (!cashReceivedStr.trim()) return billGrandTotal;
    const n = Number(cashReceivedStr);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }, [cashReceivedStr, billGrandTotal]);
  const changeReturnNum = Math.max(0, Math.round((cashReceivedNum - billGrandTotal) * 100) / 100);
  const totalBillItemsCount = billLines.reduce((acc, l) => acc + l.qty, 0);

  // Handlers: Add / Edit Item
  const openAddItemModal = () => {
    setEditingItem(null);
    setFormName('');
    setFormCategory('General');
    setFormCustomCategory('');
    setFormUnit('Pcs');
    setFormBarcode('');
    setFormMinStock('5');
    setFormSupplier('');
    setFormExpiryDate('');
    setFormExpiryAlertDays('15');
    setFormPurchaseRate('');
    setFormSaleRate('');
    setFormWholesaleRate('');
    setFormOpeningStock('');
    setFormOpeningNote('');
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: BottleItem) => {
    setEditingItem(item);
    setFormName(item.item_name);
    const cat = item.category || 'General';
    if (DEFAULT_CATEGORIES.includes(cat)) {
      setFormCategory(cat);
      setFormCustomCategory('');
    } else {
      setFormCategory('__custom__');
      setFormCustomCategory(cat);
    }
    setFormUnit(getItemUnit(item));
    setFormBarcode(getItemBarcode(item));
    setFormMinStock(String(getMinStock(item)));
    setFormSupplier(getItemSupplier(item));
    setFormExpiryDate(getItemExpiryDate(item));
    setFormExpiryAlertDays(String(getItemExpiryAlertDays(item)));
    setFormPurchaseRate(String(getPurchaseRate(item) || ''));
    setFormSaleRate(String(item.unit_price || ''));
    setFormWholesaleRate(item.commission_per_unit ? String(item.commission_per_unit) : '');
    setFormOpeningStock('');
    setFormOpeningNote('');
    setItemModalOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    const saleRate = Number(formSaleRate);
    const purchaseRate = formPurchaseRate.trim() ? Number(formPurchaseRate) : 0;
    const wholesaleRate = formWholesaleRate.trim() ? Number(formWholesaleRate) : purchaseRate;
    const openingQty = formOpeningStock.trim()
      ? Math.round(Number(formOpeningStock) * 1000) / 1000
      : 0;
    const minStockNum = formMinStock.trim()
      ? Math.max(0, Math.round(Number(formMinStock) * 1000) / 1000)
      : 5;
    const expiryAlertDaysNum = formExpiryAlertDays.trim()
      ? Math.max(0, Math.min(365, Math.floor(Number(formExpiryAlertDays))))
      : 15;
    const cleanBarcode = formBarcode.trim();
    const cleanSupplier = formSupplier.trim();
    const cleanExpiryDate = formExpiryDate.trim();
    const finalCategory =
      formCategory === '__custom__'
        ? formCustomCategory.trim() || 'General'
        : formCategory;

    if (!cleanName) {
      showAppAlert('Item ka naam likhna zaroori hai.');
      return;
    }
    if (!Number.isFinite(saleRate) || saleRate < 0) {
      showAppAlert('Sahi Sale Rate (Rs.) darj karein.');
      return;
    }
    if (!Number.isFinite(purchaseRate) || purchaseRate < 0) {
      showAppAlert('Sahi Purchase Rate (Rs.) darj karein.');
      return;
    }
    if (openingQty < 0 || !Number.isFinite(openingQty)) {
      showAppAlert('Opening Stock sahi number likhein.');
      return;
    }
    if (!Number.isFinite(minStockNum) || minStockNum < 0) {
      showAppAlert('Low Stock Alert quantity sahi likhein.');
      return;
    }
    if (cleanExpiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanExpiryDate)) {
      showAppAlert('Expiry date sahi format mein select karein.');
      return;
    }
    if (!Number.isFinite(expiryAlertDaysNum) || expiryAlertDaysNum < 0) {
      showAppAlert('Expiry alert ke din (days) sahi number likhein.');
      return;
    }

    if (editingItem) {
      const ok = updateBottleItem({
        ...editingItem,
        item_name: cleanName,
        category: finalCategory,
        unit: formUnit,
        barcode: cleanBarcode || undefined,
        sku: cleanBarcode || editingItem.sku,
        min_stock: minStockNum,
        supplier_name: cleanSupplier || undefined,
        expiry_date: cleanExpiryDate || undefined,
        expiry_alert_days: cleanExpiryDate ? expiryAlertDaysNum : undefined,
        purchase_rate: purchaseRate,
        unit_price: saleRate,
        commission_per_unit: Number.isFinite(wholesaleRate) ? wholesaleRate : purchaseRate,
        extra_fields: {
          ...(editingItem.extra_fields || {}),
          purchase_rate: purchaseRate,
          unit: formUnit,
          barcode: cleanBarcode,
          min_stock: minStockNum,
          supplier_name: cleanSupplier,
          expiry_date: cleanExpiryDate,
          expiry_alert_days: expiryAlertDaysNum
        }
      });
      if (!ok) {
        showAppAlert('Is naam ka item pehle se maujood hai ya permission locked hai.');
        return;
      }
      setItemModalOpen(false);
      showNotice(true, `"${cleanName}" ki details, expiry aur rates update ho gaye hain.`);
      return;
    }

    const ok = addBottleItem({
      item_name: cleanName,
      category: finalCategory,
      unit: formUnit,
      barcode: cleanBarcode || undefined,
      sku: cleanBarcode || undefined,
      min_stock: minStockNum,
      supplier_name: cleanSupplier || undefined,
      expiry_date: cleanExpiryDate || undefined,
      expiry_alert_days: cleanExpiryDate ? expiryAlertDaysNum : undefined,
      purchase_rate: purchaseRate,
      unit_price: saleRate,
      commission_per_unit: Number.isFinite(wholesaleRate) ? wholesaleRate : purchaseRate,
      salesman_price: saleRate,
      initial_stock: openingQty,
      purchase_note: formOpeningNote.trim() || cleanSupplier || undefined,
      extra_fields: {
        purchase_rate: purchaseRate,
        unit: formUnit,
        barcode: cleanBarcode,
        min_stock: minStockNum,
        supplier_name: cleanSupplier,
        expiry_date: cleanExpiryDate,
        expiry_alert_days: expiryAlertDaysNum
      }
    });

    if (!ok) {
      showAppAlert('Is naam ka item pehle se maujood hai ya permission locked hai.');
      return;
    }

    setItemModalOpen(false);
    showNotice(
      true,
      openingQty > 0
        ? `"${cleanName}" add ho gaya hai — ${openingQty} ${formUnit} stock @ Rs. ${purchaseRate} ke sath!`
        : `"${cleanName}" item list mein add ho gaya hai.`
    );
  };

  // Handlers: Stock In (Purchase) / Damage / Customer Return / Supplier Return / Out
  const defaultRateForMovement = (item: BottleItem, mode: StockMovementType): number => {
    if (mode === 'purchase' || mode === 'damage' || mode === 'supplier_return') {
      return getPurchaseRate(item);
    }
    return item.unit_price || 0;
  };

  const openStockModal = (item: BottleItem, mode: StockMovementType = 'purchase') => {
    setManagingItemId(item.id);
    setStockMovementMode(mode);
    setStockQty('');
    const defRate = defaultRateForMovement(item, mode);
    setStockRate(defRate ? String(defRate) : '');
    setStockNote('');
  };

  const handleStockAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingItem) return;

    const canManageStock = superAdminService.isActionUnlockedForUser('allowManageStock', {
      ...currentUser,
      shopId: currentShop?.id || currentUser?.shopId
    });
    if (!canManageStock) {
      showAppAlert('🔒 اسٹاک جمع یا کم کرنے کی اجازت فی الحال لاک (Locked) ہے۔');
      return;
    }

    const qtyNum = Math.round(Number(stockQty) * 1000) / 1000;
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      showAppAlert('Sahi quantity (0 se zyada) darj karein.');
      return;
    }

    const fallbackRate = defaultRateForMovement(managingItem, stockMovementMode);
    const rateNum = stockRate.trim() ? Number(stockRate) : fallbackRate;
    if (!Number.isFinite(rateNum) || rateNum < 0) {
      showAppAlert('Sahi rate (Rs.) darj karein.');
      return;
    }

    const unitLabel = getItemUnit(managingItem);
    const totalAmt = Math.round(qtyNum * rateNum * 100) / 100;
    const isStockAdd = stockMovementMode === 'purchase' || stockMovementMode === 'customer_return';
    const actionType: 'add' | 'remove' = isStockAdd ? 'add' : 'remove';

    const defaultNoteByMode: Record<StockMovementType, string> = {
      purchase: `Purchase Stock In @ Rs. ${rateNum}/${unitLabel}`,
      damage: `Damage / Expired Loss @ Rs. ${rateNum}/${unitLabel}`,
      customer_return: `Customer Return @ Rs. ${rateNum}/${unitLabel}`,
      supplier_return: `Supplier Return @ Rs. ${rateNum}/${unitLabel}`,
      sale: `Manual Sale Out @ Rs. ${rateNum}/${unitLabel}`
    };

    const cleanNote = stockNote.trim() || defaultNoteByMode[stockMovementMode];

    const ok = updateItemStock(managingItem.id, qtyNum, actionType, cleanNote, {
      movement_type: stockMovementMode,
      ...(stockMovementMode === 'purchase'
        ? { purchase_rate: rateNum, updateItemPurchaseRate: true }
        : stockMovementMode === 'damage' || stockMovementMode === 'supplier_return'
        ? { purchase_rate: rateNum, updateItemPurchaseRate: false }
        : { unit_rate: rateNum, purchase_rate: getPurchaseRate(managingItem) }),
      total_amount: totalAmt,
      unit_label: unitLabel
    });

    if (!ok) {
      showAppAlert('Available stock se zyada deduction nahi ho sakti.');
      return;
    }

    setStockQty('');
    setStockNote('');
    const successTextByMode: Record<StockMovementType, string> = {
      purchase: `${qtyNum} ${unitLabel} "${managingItem.item_name}" @ Rs. ${rateNum} purchase stock mein add ho gaya!`,
      damage: `${qtyNum} ${unitLabel} "${managingItem.item_name}" Damage / Loss (Rs. ${totalAmt.toLocaleString()}) mein record ho gaya.`,
      customer_return: `${qtyNum} ${unitLabel} "${managingItem.item_name}" Customer Return stock mein wapas add ho gaya.`,
      supplier_return: `${qtyNum} ${unitLabel} "${managingItem.item_name}" Supplier Return stock se minus ho gaya.`,
      sale: `${qtyNum} ${unitLabel} "${managingItem.item_name}" manual stock out record ho gaya.`
    };
    showNotice(true, successTextByMode[stockMovementMode]);
  };

  // Handlers: POS Bill Cart
  const handleAddItemToBill = (item: BottleItem, switchToPos = false, withBeep = false) => {
    if (item.total_stock <= 0) {
      showNotice(false, `"${item.item_name}" ka stock khatam hai (0 ${getItemUnit(item)}). Pehle Stock In karein.`);
      return;
    }

    const existing = billLines.find(l => l.itemId === item.id);
    if (existing && existing.qty >= item.total_stock) {
      showNotice(false, `"${item.item_name}" ka sirf ${item.total_stock} ${getItemUnit(item)} stock maujood hai.`);
      return;
    }

    setBillLines(prev => {
      const found = prev.find(l => l.itemId === item.id);
      if (found) {
        return prev.map(l =>
          l.itemId === item.id ? { ...l, qty: Math.min(item.total_stock, l.qty + 1) } : l
        );
      }
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.item_name,
          unitLabel: getItemUnit(item),
          qty: 1,
          unitRate: item.unit_price,
          purchaseRate: getPurchaseRate(item)
        }
      ];
    });

    if (withBeep) {
      playPosScanBeep();
    }

    const expInfo = expiryAlertSummary.statusMap.get(item.id);
    if (expInfo?.status === 'expired') {
      showNotice(
        false,
        `Warning: "${item.item_name}" expire ho chuka hai (Exp: ${formatExpiryDateShort(expInfo.expiryDate)}) — sell karne se pehle check karein!`
      );
    } else if (switchToPos) {
      setActiveTab('pos_bill');
    } else if (activeTab !== 'pos_bill') {
      showNotice(true, `"${item.item_name}" POS Bill mein shamil ho gaya hai.`);
    }
  };

  const handleUpdateBillLineQty = (itemId: string, nextQty: number) => {
    const cleanQty = Math.round(nextQty * 1000) / 1000;
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      setBillLines(prev => prev.filter(l => l.itemId !== itemId));
      return;
    }
    const liveItem = bottleItems.find(b => b.id === itemId);
    const maxStock = liveItem ? liveItem.total_stock : Infinity;
    if (cleanQty > maxStock) {
      showNotice(false, `Sirf ${maxStock} stock available hai.`);
      return;
    }
    setBillLines(prev => prev.map(l => (l.itemId === itemId ? { ...l, qty: cleanQty } : l)));
  };

  const handleUpdateBillLineRate = (itemId: string, rawRate: string) => {
    const parsed = Number(rawRate);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setBillLines(prev => prev.map(l => (l.itemId === itemId ? { ...l, unitRate: parsed } : l)));
  };

  const handleRemoveBillLine = (itemId: string) => {
    setBillLines(prev => prev.filter(l => l.itemId !== itemId));
  };

  const handleClearBill = () => {
    setBillLines([]);
    setCustomerName('');
    setCustomerPhone('');
    setPaymentMethod('cash');
    setAddToDailyCash(true);
    setDiscountStr('');
    setCashReceivedStr('');
  };

  const handleSelectPaymentMethod = (method: PosBillPaymentMethod) => {
    setPaymentMethod(method);
    if (method === 'udhar') {
      setAddToDailyCash(false);
      setCashReceivedStr('0');
    } else {
      setAddToDailyCash(true);
      if (cashReceivedStr === '0') {
        setCashReceivedStr('');
      }
    }
  };

  const handleHoldCurrentBill = () => {
    if (billLines.length === 0) return;
    const held: HeldPosBill = {
      id: `HOLD-${Date.now().toString().slice(-4)}`,
      savedAt: new Date().toISOString(),
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim(),
      paymentMethod,
      discountStr,
      lines: billLines
    };
    persistHeldBills([held, ...heldBills].slice(0, 12));
    handleClearBill();
    showNotice(true, `Bill (${held.customerName}) hold kar diya gaya hai — baad mein 1 click se resume karein.`);
  };

  const handleResumeHeldBill = (held: HeldPosBill) => {
    const validLines: PosBillLine[] = [];
    for (const line of held.lines) {
      const liveItem = bottleItems.find(b => b.id === line.itemId);
      if (!liveItem || liveItem.total_stock <= 0) continue;
      validLines.push({
        ...line,
        qty: Math.min(line.qty, liveItem.total_stock)
      });
    }
    if (validLines.length === 0) {
      persistHeldBills(heldBills.filter(h => h.id !== held.id));
      showNotice(false, 'Is held bill ke items ab stock mein available nahi hain.');
      return;
    }
    setBillLines(validLines);
    setCustomerName(held.customerName === 'Walk-in Customer' ? '' : held.customerName);
    setCustomerPhone(held.customerPhone || '');
    setPaymentMethod(held.paymentMethod || 'cash');
    setAddToDailyCash(held.paymentMethod !== 'udhar');
    setDiscountStr(held.discountStr || '');
    setCashReceivedStr(held.paymentMethod === 'udhar' ? '0' : '');
    persistHeldBills(heldBills.filter(h => h.id !== held.id));
    showNotice(true, `Held bill (${held.customerName}) resume ho gaya hai.`);
  };

  const handleDiscardHeldBill = (heldId: string) => {
    persistHeldBills(heldBills.filter(h => h.id !== heldId));
  };

  const handlePosSearchEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const raw = posSearch.trim();
    if (!raw) return;
    e.preventDefault();
    const q = raw.toLowerCase();

    // 1) Exact barcode / SKU match across entire catalog (supports USB/Bluetooth barcode scanners)
    const exactBarcode = bottleItems.find(it => getItemBarcode(it).toLowerCase() === q);
    if (exactBarcode) {
      handleAddItemToBill(exactBarcode, false, true);
      setPosSearch('');
      return;
    }

    // 2) Single filtered match fallback
    if (filteredPosCatalog.length === 1) {
      handleAddItemToBill(filteredPosCatalog[0], false, true);
      setPosSearch('');
    }
  };

  const handleSelectPaperSize = (size: ThermalPaperSize) => {
    setPaperSize(size);
    saveThermalPaperSize(size);
  };

  const handleUpdateCustomPaper = (patch: Partial<CustomPaperConfig>) => {
    const next = saveCustomPaperConfig({ ...customPaper, ...patch });
    setCustomPaper(next);
  };

  const handlePrintThermalBill = (bill: PrintableBillData, size: ThermalPaperSize = paperSize) => {
    printThermalPosReceipt(
      {
        shopName: currentShop?.shop_name || 'NH POS Shop',
        shopCity: currentShop?.city,
        shopPhone: currentShop?.phone,
        billId: bill.billId,
        customerName: bill.customerName,
        customerPhone: bill.customerPhone,
        cashierName: bill.cashierName,
        paymentMethod: bill.paymentMethod,
        createdAt: bill.createdAt,
        items: bill.items,
        subtotal: bill.subtotal,
        discount: bill.discount,
        grandTotal: bill.grandTotal,
        cashReceived: bill.cashReceived,
        changeReturn: bill.changeReturn,
        footerNote: customPaper.footerNote || undefined
      },
      size,
      customPaper
    );
  };

  const handleCopyWhatsAppBill = async (bill: PrintableBillData) => {
    const text = buildWhatsAppBillText({
      shopName: currentShop?.shop_name || 'NH POS Shop',
      shopCity: currentShop?.city,
      shopPhone: currentShop?.phone,
      billId: bill.billId,
      customerName: bill.customerName,
      customerPhone: bill.customerPhone,
      cashierName: bill.cashierName,
      paymentMethod: bill.paymentMethod,
      createdAt: bill.createdAt,
      items: bill.items,
      subtotal: bill.subtotal,
      discount: bill.discount,
      grandTotal: bill.grandTotal,
      cashReceived: bill.cashReceived,
      changeReturn: bill.changeReturn,
      footerNote: customPaper.footerNote || undefined
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBill(true);
      setTimeout(() => setCopiedBill(false), 2500);
    } catch {
      showNotice(false, 'Clipboard copy failed — browser permission check karein.');
    }
  };

  const handleCompletePosBill = () => {
    if (billLines.length === 0) {
      showNotice(false, 'Bill khali hai — pehle items add karein.');
      return;
    }

    const res = completeItemWisePosBill({
      items: billLines,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim() || undefined,
      paymentMethod,
      discount: billDiscount,
      cashReceived: cashReceivedNum,
      addToDailyCash
    });

    if (!res.success || !res.billId || !res.items) {
      showNotice(false, res.error || 'Bill complete nahi ho saka.');
      return;
    }

    confetti({
      particleCount: 70,
      spread: 55,
      origin: { y: 0.7 }
    });

    setPrintableBill({
      billId: res.billId,
      customerName: res.customerName || 'Walk-in Customer',
      customerPhone: res.customerPhone,
      paymentMethod: res.paymentMethod || paymentMethod,
      cashierName: currentUser?.name || currentUser?.username || 'Staff',
      createdAt: res.createdAt || new Date().toISOString(),
      items: res.items.map(l => ({
        name: l.name,
        unitLabel: l.unitLabel,
        qty: l.qty,
        unitRate: l.unitRate,
        lineTotal: l.lineTotal
      })),
      subtotal: res.subtotal || 0,
      discount: res.discount || 0,
      grandTotal: res.grandTotal || 0,
      cashReceived: res.cashReceived || 0,
      changeReturn: res.changeReturn || 0
    });

    handleClearBill();
    showNotice(
      true,
      `Item-Wise Bill #${res.billId} (Rs. ${(res.grandTotal || 0).toLocaleString()}) save aur stock update ho gaya hai!`
    );
  };

  const itemHistoryForModal = useMemo(() => {
    if (!managingItem) return [];
    return stockTransactions.filter(t => t.item_id === managingItem.id).slice(0, 6);
  }, [managingItem, stockTransactions]);

  const formProfitPreview = useMemo(() => {
    const p = Number(formPurchaseRate) || 0;
    const s = Number(formSaleRate) || 0;
    return Math.round((s - p) * 100) / 100;
  }, [formPurchaseRate, formSaleRate]);

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-14 animate-in fade-in duration-150">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{currentShop?.shop_name || 'NH POS Shop'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{bottleItems.length} Items</span>
            </div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate flex items-center gap-2">
              <Boxes className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>POS Stock &amp; Item Billing</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('pos_bill')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>
              POS Bill{totalBillItemsCount > 0 ? ` (${totalBillItemsCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={openAddItemModal}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <div className="text-xs text-slate-500 font-medium">Total Added (Purchase In)</div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            +{kpis.totalAddedQty.toLocaleString()}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            Purchase: Rs. {kpis.totalPurchaseSpend.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <div className="text-xs text-slate-500 font-medium">Total Sold (Bill &amp; Out)</div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {kpis.totalSoldQty.toLocaleString()}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            Sale: Rs. {kpis.totalSaleRevenue.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <div className="text-xs text-slate-500 font-medium">Remaining Stock</div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {kpis.totalRemainingQty.toLocaleString()}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            Cost Value: Rs. {kpis.stockValueAtCost.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <div className="text-xs text-slate-500 font-medium">Est. Sale Profit</div>
          <div
            className={`text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 ${
              kpis.estimatedSoldProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            Rs. {kpis.estimatedSoldProfit.toLocaleString()}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            {itemWiseBills.length} Item-Wise Bills
          </div>
        </div>
      </div>

      {/* Proactive Expiry Alert Banner (Expired or Expiring Within Configured Alert Days) */}
      {expiryAlertSummary.total > 0 && (
        <div
          className={`px-4 py-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
            expiryAlertSummary.expiredCount > 0
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Calendar
              className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                expiryAlertSummary.expiredCount > 0 ? 'text-rose-600' : 'text-amber-600'
              }`}
            />
            <div className="min-w-0">
              <span className="font-bold">Expiry Alert: </span>
              {expiryAlertSummary.expiredCount > 0 && (
                <span className="font-bold text-rose-700">
                  {expiryAlertSummary.expiredCount} item(s) expire ho chuke hain
                </span>
              )}
              {expiryAlertSummary.expiredCount > 0 && expiryAlertSummary.expiringSoonCount > 0 && (
                <span> · </span>
              )}
              {expiryAlertSummary.expiringSoonCount > 0 && (
                <span className="font-semibold text-amber-800">
                  {expiryAlertSummary.expiringSoonCount} item(s) jald expire hone wale hain
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setNearExpiryFilter('alerts');
              setNearExpiryWindow('default');
              setActiveTab('near_expiry');
            }}
            className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto ${
              expiryAlertSummary.expiredCount > 0
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
            }`}
          >
            Open Near Expiry ({expiryAlertSummary.total})
          </button>
        </div>
      )}

      {/* Feedback Notice */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 border ${
            banner.ok
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {banner.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span className="break-words">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
            aria-label="Close notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className={`flex-1 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'inventory'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Boxes className="w-3.5 h-3.5" />
          <span>Items &amp; Stock ({bottleItems.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pos_bill')}
          className={`flex-1 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'pos_bill'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>
            POS Bill Counter{totalBillItemsCount > 0 ? ` (${totalBillItemsCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('near_expiry')}
          className={`flex-1 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'near_expiry'
              ? 'bg-white text-slate-900 shadow-xs'
              : expiryAlertSummary.expiredCount > 0
              ? 'text-rose-700 hover:text-rose-900'
              : expiryAlertSummary.expiringSoonCount > 0
              ? 'text-amber-700 hover:text-amber-900'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>
            Near Expiry
            {expiryAlertSummary.total > 0 ? ` (${expiryAlertSummary.total})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex-1 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'history'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Bills &amp; Log ({itemWiseBills.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`flex-1 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'reports'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Reports &amp; Profit</span>
        </button>
      </div>

      {/* ================= TAB 1: ITEMS & STOCK LEDGER ================= */}
      {activeTab === 'inventory' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={invSearch}
                onChange={e => setInvSearch(e.target.value)}
                placeholder="Item naam, barcode, category ya supplier search karein..."
                className="w-full min-h-[40px] pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
              {invSearch && (
                <button
                  type="button"
                  onClick={() => setInvSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={invCategory}
                onChange={e => setInvCategory(e.target.value)}
                className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowLowStockOnly(prev => !prev)}
                className={`min-h-[40px] px-3 py-2 text-xs font-bold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                  showLowStockOnly
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : lowStockCount > 0
                    ? 'bg-amber-50/40 border-amber-200 text-amber-800 hover:bg-amber-50'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Low Stock ({lowStockCount})
              </button>

              <button
                type="button"
                onClick={() => setShowExpiryAlertOnly(prev => !prev)}
                className={`min-h-[40px] px-3 py-2 text-xs font-bold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                  showExpiryAlertOnly
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : expiryAlertSummary.total > 0
                    ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Expiry Alert ({expiryAlertSummary.total})
              </button>
            </div>
          </div>

          {filteredInventory.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Boxes className="w-9 h-9 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800">
                  {bottleItems.length === 0
                    ? 'Abhi koi item add nahi kiya gaya'
                    : 'Search ya filter ke mutabiq koi item nahi mila'}
                </p>
                <p className="text-xs text-slate-500">
                  Naya item add karein, purchase rate aur opening stock likhein, aur POS bill banayein.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddItemModal}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Item</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredInventory.map(item => {
                const stats = itemStatsMap.get(item.id);
                const purchaseRate = getPurchaseRate(item);
                const unitLabel = getItemUnit(item);
                const minStock = getMinStock(item);
                const itemBarcode = getItemBarcode(item);
                const itemSupplier = getItemSupplier(item);
                const expInfo = expiryAlertSummary.statusMap.get(item.id);
                const profitPerUnit = Math.round((item.unit_price - purchaseRate) * 100) / 100;
                const addedQty = stats?.addedQty ?? item.total_stock;
                const soldQty = stats?.soldQty ?? 0;
                const inBillQty = billLines.find(l => l.itemId === item.id)?.qty || 0;
                const isOut = item.total_stock <= 0;
                const isLow = item.total_stock > 0 && item.total_stock <= minStock;

                return (
                  <div
                    key={item.id}
                    className="px-4 py-3.5 sm:px-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    {/* Left: Item Name + Rates */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {item.category || 'General'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Unit: {unitLabel}</span>
                        {itemBarcode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-slate-600">
                              SKU: {itemBarcode}
                            </span>
                          </>
                        )}
                        {itemSupplier && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[11px] text-slate-500 truncate max-w-[160px]">
                              {itemSupplier}
                            </span>
                          </>
                        )}
                        {expInfo && expInfo.status !== 'none' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-mono text-[11px] font-bold ${
                                expInfo.status === 'expired'
                                  ? 'text-rose-600'
                                  : expInfo.status === 'expiring_soon'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {expInfo.status === 'expired'
                                ? `Expired ${Math.abs(expInfo.daysLeft || 0)}d ago (${formatExpiryDateShort(expInfo.expiryDate)})`
                                : expInfo.status === 'expiring_soon'
                                ? expInfo.daysLeft === 0
                                  ? `Expires Today (${formatExpiryDateShort(expInfo.expiryDate)})`
                                  : `Exp in ${expInfo.daysLeft}d (${formatExpiryDateShort(expInfo.expiryDate)})`
                                : `Exp: ${formatExpiryDateShort(expInfo.expiryDate)}`}
                            </span>
                          </>
                        )}
                        {isOut && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-rose-600">Out of Stock</span>
                          </>
                        )}
                        {isLow && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-amber-700">
                              Low Stock (≤{minStock})
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 break-words">
                        {item.item_name}
                      </h3>

                      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs font-mono tabular-nums">
                        <span className="text-slate-600">
                          Purchase:{' '}
                          <strong className="text-slate-900">
                            Rs. {purchaseRate.toLocaleString()}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          |
                        </span>
                        <span className="text-slate-600">
                          Sale:{' '}
                          <strong className="text-emerald-700">
                            Rs. {item.unit_price.toLocaleString()}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          |
                        </span>
                        <span
                          className={
                            profitPerUnit >= 0
                              ? 'text-emerald-700 font-semibold'
                              : 'text-rose-600 font-semibold'
                          }
                        >
                          Profit: {profitPerUnit >= 0 ? '+' : ''}Rs. {profitPerUnit.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Middle: Added / Sold / Remaining Breakdown */}
                    <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 shrink-0">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Added</span>
                        <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-slate-800">
                          +{addedQty.toLocaleString()}
                        </span>
                      </div>
                      <div className="border-x border-slate-200 px-2">
                        <span className="text-[10px] text-slate-500 block">Sold</span>
                        <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-emerald-700">
                          {soldQty.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">In Stock</span>
                        <span
                          className={`text-xs sm:text-sm font-bold font-mono tabular-nums ${
                            isOut
                              ? 'text-rose-600'
                              : isLow
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {item.total_stock.toLocaleString()} {unitLabel}
                        </span>
                      </div>
                    </div>

                    {/* Right: Fast POS Actions */}
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => openStockModal(item, 'purchase')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>Stock In</span>
                      </button>

                      <button
                        type="button"
                        disabled={isOut}
                        onClick={() => handleAddItemToBill(item, false)}
                        className={`inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                          isOut
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                        }`}
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>{inBillQty > 0 ? `In Bill (${inBillQty})` : '+ Bill'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openStockModal(item, 'damage')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                        title="Record Damage or Customer/Supplier Return"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Dmg/Ret</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditItemModal(item)}
                        className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        title="Edit item & rates"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: POS BILL COUNTER (ITEM-WISE SALE) ================= */}
      {activeTab === 'pos_bill' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 7 cols: Fast Tap Product Catalog */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Barcode className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={posSearchRef}
                  type="text"
                  value={posSearch}
                  onChange={e => setPosSearch(e.target.value)}
                  onKeyDown={handlePosSearchEnter}
                  placeholder="Barcode scan karein ya item search karein (F2)..."
                  className="w-full min-h-[42px] pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600 text-slate-900"
                />
                {posSearch && (
                  <button
                    type="button"
                    onClick={() => setPosSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <select
                value={posCategory}
                onChange={e => setPosCategory(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            {filteredPosCatalog.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 space-y-2">
                <p className="font-semibold text-slate-700">Koi item nahi mila.</p>
                <button
                  type="button"
                  onClick={openAddItemModal}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Item</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
                {filteredPosCatalog.map(item => {
                  const unitLabel = getItemUnit(item);
                  const purchaseRate = getPurchaseRate(item);
                  const itemBarcode = getItemBarcode(item);
                  const minStock = getMinStock(item);
                  const expInfo = expiryAlertSummary.statusMap.get(item.id);
                  const inBillQty = billLines.find(l => l.itemId === item.id)?.qty || 0;
                  const isOut = item.total_stock <= 0;
                  const atLimit = !isOut && inBillQty >= item.total_stock;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isOut || atLimit}
                      onClick={() => handleAddItemToBill(item, false, false)}
                      className={`text-left p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                        isOut
                          ? 'bg-slate-50 border-slate-200 opacity-55 cursor-not-allowed'
                          : atLimit
                          ? 'bg-amber-50/60 border-amber-300 cursor-not-allowed'
                          : inBillQty > 0
                          ? 'bg-emerald-50/40 border-emerald-500 cursor-pointer'
                          : expInfo?.status === 'expired'
                          ? 'bg-rose-50/40 border-rose-300 hover:border-rose-500 cursor-pointer'
                          : 'bg-white border-slate-200 hover:border-slate-900 hover:bg-slate-50/70 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] text-slate-500 block truncate">
                            {item.category || 'General'} · {unitLabel}
                            {itemBarcode ? ` · ${itemBarcode}` : ''}
                          </span>
                          <span className="text-sm font-bold text-slate-900 block break-words mt-0.5">
                            {item.item_name}
                          </span>
                          {expInfo && (expInfo.status === 'expired' || expInfo.status === 'expiring_soon') && (
                            <span
                              className={`text-[10px] font-mono font-bold block mt-0.5 ${
                                expInfo.status === 'expired' ? 'text-rose-600' : 'text-amber-700'
                              }`}
                            >
                              {expInfo.status === 'expired'
                                ? `Expired (${formatExpiryDateShort(expInfo.expiryDate)})`
                                : expInfo.daysLeft === 0
                                ? 'Expires Today'
                                : `Exp in ${expInfo.daysLeft}d`}
                            </span>
                          )}
                        </div>
                        {inBillQty > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-mono font-bold shrink-0">
                            x{inBillQty}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs font-mono tabular-nums">
                        <div>
                          <span className="font-bold text-emerald-700 text-sm">
                            Rs. {item.unit_price.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            Cost Rs. {purchaseRate.toLocaleString()}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            isOut
                              ? 'text-rose-600'
                              : item.total_stock <= minStock
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {isOut ? 'Out of stock' : `Stock: ${item.total_stock}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 5 cols: Live Item-Wise POS Bill Register */}
          <div className="lg:col-span-5 lg:sticky lg:top-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-600" />
                <span className="text-sm font-bold text-slate-900">Item-Wise POS Bill</span>
              </div>
              {billLines.length > 0 && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleHoldCurrentBill}
                    className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:text-amber-800 cursor-pointer whitespace-nowrap"
                    title="Bill hold karein aur doosre customer ka bill banayein"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    <span>Hold</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearBill}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Held Bills Strip */}
            {heldBills.length > 0 && (
              <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200 space-y-1.5">
                <div className="text-[11px] font-bold text-amber-900 flex items-center justify-between">
                  <span>Held / Parked Bills ({heldBills.length})</span>
                  <span className="font-normal text-amber-700">1-click resume</span>
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {heldBills.map(hb => {
                    const hbTotal = hb.lines.reduce((s, l) => s + l.qty * l.unitRate, 0);
                    return (
                      <div
                        key={hb.id}
                        className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-slate-900">{hb.customerName}</span>
                          <span className="text-slate-500 font-mono ml-1.5">
                            ({hb.lines.length} items · Rs. {hbTotal.toLocaleString()})
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleResumeHeldBill(hb)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            <PlayCircle className="w-3 h-3" />
                            <span>Resume</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDiscardHeldBill(hb.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label="Discard held bill"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-4 space-y-3.5">
              {/* Customer Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Customer Name <span className="font-normal text-slate-400">(Opt)</span>
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    placeholder="Walk-in Customer"
                    maxLength={80}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Phone <span className="font-normal text-slate-400">(Opt)</span>
                  </label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={e => setCustomerPhone(e.target.value)}
                    placeholder="03XX-XXXXXXX"
                    maxLength={20}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Payment Mode
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {PAYMENT_METHOD_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectPaymentMethod(opt.id)}
                      className={`min-h-[34px] px-1.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        paymentMethod === opt.id
                          ? opt.id === 'udhar'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bill Line Items */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="grid grid-cols-12 gap-1 px-3 py-2 bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500">
                  <span className="col-span-5">Item</span>
                  <span className="col-span-3 text-center">Qty</span>
                  <span className="col-span-4 text-right">Amount</span>
                </div>

                {billLines.length === 0 ? (
                  <div className="py-9 px-4 text-center text-xs text-slate-400 space-y-1.5">
                    <ShoppingCart className="w-7 h-7 mx-auto opacity-30" />
                    <p className="font-semibold text-slate-600">Bill abhi khali hai</p>
                    <p>Barcode scan karein ya left side se items par tap karein.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {billLines.map(line => {
                      const liveStock =
                        bottleItems.find(b => b.id === line.itemId)?.total_stock ?? 0;
                      const lineTotal = Math.round(line.qty * line.unitRate * 100) / 100;

                      return (
                        <div
                          key={line.itemId}
                          className="p-2.5 grid grid-cols-12 gap-1 items-center text-xs"
                        >
                          <div className="col-span-5 min-w-0">
                            <p className="font-bold text-slate-900 truncate">{line.name}</p>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className="text-[10px] text-slate-400">Rs.</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={line.unitRate}
                                onChange={e =>
                                  handleUpdateBillLineRate(line.itemId, e.target.value)
                                }
                                aria-label={`${line.name} sale rate`}
                                className="w-16 px-1.5 py-0.5 text-[11px] font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-slate-900 text-slate-800"
                              />
                              <span className="text-[10px] text-slate-400">
                                /{line.unitLabel}
                              </span>
                            </div>
                          </div>

                          <div className="col-span-3 flex items-center justify-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateBillLineQty(line.itemId, line.qty - 1)}
                              className="w-6 h-7 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min="0.001"
                              step="any"
                              max={liveStock}
                              value={line.qty}
                              onChange={e => {
                                const v = parseFloat(e.target.value);
                                if (Number.isFinite(v) && v > 0) {
                                  handleUpdateBillLineQty(line.itemId, Math.min(liveStock, v));
                                }
                              }}
                              aria-label={`${line.name} quantity`}
                              className="w-9 h-7 text-center text-xs font-mono font-bold tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-900 text-slate-900"
                            />
                            <button
                              type="button"
                              disabled={line.qty >= liveStock}
                              onClick={() => handleUpdateBillLineQty(line.itemId, line.qty + 1)}
                              className={`w-6 h-7 rounded-md flex items-center justify-center shrink-0 ${
                                line.qty >= liveStock
                                  ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer'
                              }`}
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="col-span-4 flex items-center justify-end gap-1">
                            <span className="font-mono font-bold tabular-nums text-slate-900">
                              {lineTotal.toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBillLine(line.itemId)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              aria-label="Remove item"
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

              {/* Totals, Discount, Cash Received & Quick Denominations */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Subtotal ({totalBillItemsCount} items)</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    Rs. {billSubtotal.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Discount (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={discountStr}
                      onChange={e => setDiscountStr(e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-600">
                        Paid ({getPaymentMethodLabel(paymentMethod)})
                      </label>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={cashReceivedStr}
                      onChange={e => setCashReceivedStr(e.target.value)}
                      placeholder={String(billGrandTotal)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                    />
                  </div>
                </div>

                {/* Quick Cash Denominations */}
                {billGrandTotal > 0 && paymentMethod !== 'udhar' && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setCashReceivedStr(String(billGrandTotal))}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold font-mono cursor-pointer"
                    >
                      Exact
                    </button>
                    {[500, 1000, 5000].map(note => (
                      <button
                        key={note}
                        type="button"
                        onClick={() => setCashReceivedStr(String(note))}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold font-mono cursor-pointer"
                      >
                        Rs. {note.toLocaleString()}
                      </button>
                    ))}
                  </div>
                )}

                <div className="rounded-xl bg-slate-900 text-white px-3.5 py-3 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-300 block">
                      Grand Total ({getPaymentMethodLabel(paymentMethod)})
                    </span>
                    {cashReceivedStr.trim() !== '' && changeReturnNum > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-emerald-300">
                        Change Return: Rs. {changeReturnNum.toLocaleString()}
                      </span>
                    )}
                    {cashReceivedStr.trim() !== '' && cashReceivedNum < billGrandTotal && (
                      <span className="text-[11px] font-mono tabular-nums text-amber-300">
                        Remaining Due: Rs. {(billGrandTotal - cashReceivedNum).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <span className="text-xl font-bold font-mono tabular-nums">
                    Rs. {billGrandTotal.toLocaleString()}
                  </span>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={addToDailyCash}
                    onChange={e => setAddToDailyCash(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
                  />
                  <span>Add bill cash automatically to Daily Cash Book</span>
                </label>

                <button
                  type="button"
                  disabled={billLines.length === 0}
                  onClick={handleCompletePosBill}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    billLines.length > 0
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Printer className="w-4 h-4" />
                  <span>Complete &amp; Print ({getPaperSizeDisplayLabel(paperSize, customPaper)})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: BILLS & STOCK IN/OUT LOG ================= */}
      {activeTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
              <button
                type="button"
                onClick={() => setHistorySubTab('bills')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  historySubTab === 'bills'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Item-Wise Bills ({itemWiseBills.length})
              </button>
              <button
                type="button"
                onClick={() => setHistorySubTab('stock_log')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  historySubTab === 'stock_log'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Stock In / Out Log ({stockTransactions.length})
              </button>
            </div>

            {historySubTab === 'stock_log' && (
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={logSearch}
                  onChange={e => setLogSearch(e.target.value)}
                  placeholder="Search item, bill #, note..."
                  className="min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
                />
                <select
                  value={logFilter}
                  onChange={e =>
                    setLogFilter(
                      e.target.value as
                        | 'all'
                        | 'purchase'
                        | 'sale'
                        | 'damage'
                        | 'customer_return'
                        | 'supplier_return'
                    )
                  }
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
                >
                  <option value="all">All Movements</option>
                  <option value="purchase">Purchase / Stock In</option>
                  <option value="sale">Bill &amp; Sale Out</option>
                  <option value="damage">Damage / Loss</option>
                  <option value="customer_return">Customer Return</option>
                  <option value="supplier_return">Supplier Return</option>
                </select>
              </div>
            )}
          </div>

          {historySubTab === 'bills' ? (
            itemWiseBills.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 space-y-2">
                <Receipt className="w-8 h-8 mx-auto text-slate-300" />
                <p className="font-semibold text-slate-700">Abhi koi item-wise bill nahi bana.</p>
                <p>POS Bill Counter se pehla bill complete karein — yahan hamesha print ke liye save rahega.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {itemWiseBills.map(bill => (
                  <div
                    key={bill.billId}
                    className="p-4 sm:px-5 hover:bg-slate-50/70 transition-colors space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
                          <span className="font-mono font-bold text-slate-900">
                            #{bill.billId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateTimeShort(bill.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-700">
                            {getPaymentMethodLabel(bill.paymentMethod)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Cashier: {bill.cashierName}</span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          {bill.customerName}
                          {bill.customerPhone && (
                            <span className="text-xs font-mono font-normal text-slate-500 ml-2">
                              {bill.customerPhone}
                            </span>
                          )}
                          <span className="text-xs font-normal text-slate-500 ml-2">
                            ({bill.items.length} items · {bill.totalQty} qty)
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3">
                        <div className="sm:text-right font-mono tabular-nums">
                          <p className="text-sm sm:text-base font-bold text-slate-900">
                            Rs. {bill.grandTotal.toLocaleString()}
                          </p>
                          <p className="text-[11px] text-emerald-700 font-semibold">
                            Est. Profit: Rs. {bill.estimatedProfit.toLocaleString()}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPrintableBill(bill)}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>View / Print</span>
                        </button>
                      </div>
                    </div>

                    {/* Item-wise summary lines */}
                    <div className="bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2 space-y-1">
                      {bill.items.map((line, idx) => (
                        <div
                          key={`${bill.billId}-${idx}`}
                          className="flex items-center justify-between text-xs gap-2"
                        >
                          <span className="text-slate-800 font-medium truncate">
                            {line.name}{' '}
                            <span className="text-slate-500 font-mono">
                              × {line.qty} {line.unitLabel || ''} @ Rs. {line.unitRate.toLocaleString()}
                            </span>
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                            Rs. {line.lineTotal.toLocaleString()}
                          </span>
                        </div>
                      ))}
                      {bill.discount > 0 && (
                        <div className="flex items-center justify-between text-[11px] text-amber-700 pt-1 border-t border-slate-200/70 font-mono tabular-nums">
                          <span>Discount</span>
                          <span>- Rs. {bill.discount.toLocaleString()}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : filteredStockLog.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Koi stock movement record nahi mila.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredStockLog.map(tx => {
                const movement = resolveStockMovementType(tx);
                const isAdd = tx.action_type === 'add';
                const itemRef = bottleItems.find(b => b.id === tx.item_id);
                const rate =
                  movement === 'purchase' || movement === 'damage' || movement === 'supplier_return'
                    ? tx.purchase_rate ?? (itemRef ? getPurchaseRate(itemRef) : 0)
                    : tx.unit_rate ?? (itemRef ? itemRef.unit_price : 0);
                const totalAmt =
                  typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
                    ? tx.total_amount
                    : Math.round(tx.quantity * rate * 100) / 100;
                const unitLabel = tx.unit_label || (itemRef ? getItemUnit(itemRef) : 'Pcs');

                const labelMap: Record<StockMovementType, string> = {
                  purchase: 'Purchase / Stock In',
                  sale: tx.bill_id ? `Bill #${tx.bill_id}` : 'Sale Out',
                  damage: 'Damage / Loss',
                  customer_return: 'Customer Return',
                  supplier_return: 'Supplier Return'
                };
                const colorClass =
                  movement === 'purchase'
                    ? 'text-emerald-700'
                    : movement === 'damage'
                    ? 'text-rose-600'
                    : movement === 'customer_return' || movement === 'supplier_return'
                    ? 'text-amber-700'
                    : 'text-slate-800';

                return (
                  <div
                    key={tx.id}
                    className="px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 text-xs"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          movement === 'damage'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : isAdd
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {isAdd ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                          <span className={`font-bold ${colorClass}`}>{labelMap[movement]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateTimeShort(tx.created_at)}</span>
                          <span aria-hidden="true">·</span>
                          <span>By {tx.user_name}</span>
                        </div>
                        <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                          {tx.item_name}
                        </p>
                        {tx.note && (
                          <p className="text-[11px] text-slate-500 break-words">{tx.note}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 font-mono tabular-nums shrink-0 pl-10 sm:pl-0">
                      <div className="sm:text-right">
                        <span
                          className={`text-sm font-bold block ${
                            movement === 'damage'
                              ? 'text-rose-600'
                              : isAdd
                              ? 'text-emerald-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {isAdd ? '+' : '-'}
                          {tx.quantity} {unitLabel}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          @ Rs. {rate.toLocaleString()}
                        </span>
                      </div>
                      <div className="text-right min-w-[84px]">
                        <span className="text-sm font-bold text-slate-900 block">
                          Rs. {totalAmt.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-400">Total</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: POS REPORTS (DAILY/MONTHLY/YEARLY/CUSTOM) ================= */}
      {activeTab === 'reports' && (
        <PosStockReportsPanel
          shopName={currentShop?.shop_name || 'NH POS Shop'}
          bottleItems={bottleItems}
          stockTransactions={stockTransactions}
          onViewBill={bill => setPrintableBill(bill)}
          onQuickOpenDamageReturn={(item, mode) => openStockModal(item, mode)}
        />
      )}

      {/* ================= TAB 5: NEAR EXPIRY & EXPIRED TRACKER ================= */}
      {activeTab === 'near_expiry' && (
        <div className="space-y-4">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-rose-200 rounded-2xl p-3.5 sm:p-4">
              <span className="text-[11px] font-bold text-rose-700 block">Expired Items</span>
              <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-rose-700 mt-1 block">
                {nearExpiryData.expiredCount}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5 block">
                Date guzar chuki hai
              </span>
            </div>

            <div className="bg-white border border-amber-200 rounded-2xl p-3.5 sm:p-4">
              <span className="text-[11px] font-bold text-amber-800 block">Near Expiry</span>
              <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-amber-700 mt-1 block">
                {nearExpiryData.expiringSoonCount}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5 block">
                {nearExpiryWindow === 'default'
                  ? 'Item alert days ke andar'
                  : `Agle ${nearExpiryWindow} din ke andar`}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <span className="text-[11px] font-bold text-slate-600 block">At-Risk Stock Value</span>
              <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1 block">
                Rs. {nearExpiryData.atRiskValue.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5 block">
                {nearExpiryData.atRiskQty.toLocaleString()} units in stock
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <span className="text-[11px] font-bold text-emerald-700 block">Safe / Dated Items</span>
              <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1 block">
                {nearExpiryData.safeCount}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5 block">
                Total tracked: {nearExpiryData.totalTrackedCount} / {bottleItems.length}
              </span>
            </div>
          </div>

          {/* Main Near Expiry Panel */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {/* Toolbar */}
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Status Filter Buttons */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      {
                        id: 'alerts',
                        label: `Alerts (${nearExpiryData.alertTotal})`
                      },
                      {
                        id: 'expired',
                        label: `Expired (${nearExpiryData.expiredCount})`
                      },
                      {
                        id: 'expiring_soon',
                        label: `Near Expiry (${nearExpiryData.expiringSoonCount})`
                      },
                      {
                        id: 'all_tracked',
                        label: `All Dated (${nearExpiryData.totalTrackedCount})`
                      }
                    ] as Array<{ id: NearExpiryFilter; label: string }>
                  ).map(btn => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setNearExpiryFilter(btn.id)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        nearExpiryFilter === btn.id
                          ? btn.id === 'expired'
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : btn.id === 'expiring_soon'
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                {/* Window Selector + In Stock Toggle */}
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={nearExpiryWindow}
                    onChange={e => setNearExpiryWindow(e.target.value as NearExpiryWindow)}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
                    title="Near Expiry check range"
                  >
                    <option value="default">Alert Rule: Item Default Days</option>
                    <option value="7">Check Next 7 Days</option>
                    <option value="15">Check Next 15 Days</option>
                    <option value="30">Check Next 30 Days</option>
                    <option value="60">Check Next 60 Days</option>
                    <option value="90">Check Next 90 Days</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setNearExpiryInStockOnly(prev => !prev)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      nearExpiryInStockOnly
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    In Stock Only
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={nearExpirySearch}
                  onChange={e => setNearExpirySearch(e.target.value)}
                  placeholder="Item naam, barcode, supplier ya expiry date (YYYY-MM-DD) search karein..."
                  className="w-full min-h-[38px] pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
                {nearExpirySearch && (
                  <button
                    type="button"
                    onClick={() => setNearExpirySearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* List / Empty State */}
            {nearExpiryData.filtered.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Calendar className="w-9 h-9 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-800">
                    {nearExpiryData.totalTrackedCount === 0
                      ? 'Abhi kisi item par Expiry Date set nahi ki gayi'
                      : nearExpiryFilter === 'alerts'
                      ? 'Koi bhi item is range mein expire ya near-expiry nahi hai'
                      : 'Is filter ke mutabiq koi item nahi mila'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {nearExpiryData.totalTrackedCount === 0
                      ? 'Naya item add karte waqt ya kisi bhi existing item ko Edit karke Expiry Date aur Alert Before Days set karein.'
                      : 'Aap upar "All Dated" ya "Check Next 30 / 60 / 90 Days" select karke aane wali tamam expiry dates kisi bhi waqt dekh sakte hain.'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {nearExpiryData.totalTrackedCount > 0 && nearExpiryFilter !== 'all_tracked' && (
                    <button
                      type="button"
                      onClick={() => setNearExpiryFilter('all_tracked')}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Show All Dated Items ({nearExpiryData.totalTrackedCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('inventory')}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Boxes className="w-3.5 h-3.5" />
                    <span>Open Items &amp; Stock</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {nearExpiryData.filtered.map(({ item, info, configuredAlertDays, stockValueAtCost }) => {
                  const unitLabel = getItemUnit(item);
                  const itemBarcode = getItemBarcode(item);
                  const itemSupplier = getItemSupplier(item);
                  const isExpired = info.status === 'expired';
                  const isSoon = info.status === 'expiring_soon';
                  const daysLeft = info.daysLeft ?? 0;

                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
                        isExpired
                          ? 'bg-rose-50/40 hover:bg-rose-50/70'
                          : isSoon
                          ? 'bg-amber-50/30 hover:bg-amber-50/60'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Left: Item & Expiry Status */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span
                            className={`font-bold font-mono ${
                              isExpired
                                ? 'text-rose-700'
                                : isSoon
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {isExpired
                              ? `EXPIRED (${Math.abs(daysLeft)}d ago)`
                              : daysLeft === 0
                              ? 'EXPIRES TODAY'
                              : isSoon
                              ? `NEAR EXPIRY (${daysLeft}d left)`
                              : `SAFE (${daysLeft}d left)`}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-semibold text-slate-700">
                            {item.category || 'General'}
                          </span>
                          {itemBarcode && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="font-mono text-[11px] text-slate-600">
                                SKU: {itemBarcode}
                              </span>
                            </>
                          )}
                          {itemSupplier && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-[11px] text-slate-500 truncate max-w-[160px]">
                                Supplier: {itemSupplier}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 break-words">
                          {item.item_name}
                        </h3>

                        <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs font-mono tabular-nums text-slate-600">
                          <span>
                            Expiry Date:{' '}
                            <strong
                              className={
                                isExpired
                                  ? 'text-rose-700'
                                  : isSoon
                                  ? 'text-amber-800'
                                  : 'text-slate-900'
                              }
                            >
                              {formatExpiryDateShort(info.expiryDate)}
                            </strong>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            |
                          </span>
                          <span>
                            Alert Before:{' '}
                            <strong className="text-slate-800">{configuredAlertDays}d</strong>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            |
                          </span>
                          <span>
                            Stock:{' '}
                            <strong
                              className={
                                item.total_stock <= 0 ? 'text-slate-400' : 'text-slate-900'
                              }
                            >
                              {item.total_stock.toLocaleString()} {unitLabel}
                            </strong>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            |
                          </span>
                          <span>
                            Cost Value:{' '}
                            <strong className="text-slate-900">
                              Rs. {stockValueAtCost.toLocaleString()}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* Right: Action Buttons */}
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditItemModal(item)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit Expiry</span>
                        </button>

                        <button
                          type="button"
                          disabled={item.total_stock <= 0}
                          onClick={() => openStockModal(item, 'supplier_return')}
                          className={`inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                            item.total_stock <= 0
                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800 cursor-pointer'
                          }`}
                          title="Near-expiry stock supplier ko wapas bhejein"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Supplier Return</span>
                        </button>

                        <button
                          type="button"
                          disabled={item.total_stock <= 0}
                          onClick={() => openStockModal(item, 'damage')}
                          className={`inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                            item.total_stock <= 0
                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700 cursor-pointer'
                          }`}
                          title="Expired stock ko Damage / Loss mein out karein"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Write-off Loss</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL 1: ADD / EDIT ITEM ================= */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white text-slate-900 w-full max-w-lg rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingItem ? 'Edit Item & Rates' : 'Add New POS Item'}
                </h2>
                <p className="text-xs text-slate-500">
                  Item ka naam, purchase rate, sale rate aur opening stock darj karein.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-4 overflow-y-auto text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Item Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="e.g. Pepsi 1.5L, Sugar 1Kg, Handsfree..."
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Category</label>
                  <select
                    value={formCategory}
                    onChange={e => setFormCategory(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  >
                    {DEFAULT_CATEGORIES.map(c => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom__">+ Custom Category...</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Unit</label>
                  <select
                    value={formUnit}
                    onChange={e => setFormUnit(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  >
                    {UNIT_OPTIONS.map(u => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                    {formUnit && !UNIT_OPTIONS.includes(formUnit) && (
                      <option key={formUnit} value={formUnit}>
                        {formUnit}
                      </option>
                    )}
                  </select>
                </div>

                {formCategory === '__custom__' && (
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Custom Category Name
                    </label>
                    <input
                      type="text"
                      value={formCustomCategory}
                      onChange={e => setFormCustomCategory(e.target.value)}
                      placeholder="e.g. Cosmetics, Stationery..."
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Barcode / SKU, Low Stock Threshold, Default Supplier */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Barcode / SKU <span className="font-normal text-slate-400">(Opt)</span>
                  </label>
                  <input
                    type="text"
                    value={formBarcode}
                    onChange={e => setFormBarcode(e.target.value)}
                    placeholder="Scan or type code"
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Low Stock Alert
                  </label>
                  <AmountInput
                    value={formMinStock}
                    onValueChange={setFormMinStock}
                    allowDecimal={true}
                    placeholder="5"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Supplier <span className="font-normal text-slate-400">(Opt)</span>
                  </label>
                  <input
                    type="text"
                    value={formSupplier}
                    onChange={e => setFormSupplier(e.target.value)}
                    placeholder="Distributor name"
                    className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              {/* Expiry Date & Alert Before (Days) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Expiry Date <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="date"
                    value={formExpiryDate}
                    onChange={e => setFormExpiryDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Expiry Alert Before (Days)
                  </label>
                  <AmountInput
                    value={formExpiryAlertDays}
                    onValueChange={setFormExpiryAlertDays}
                    allowDecimal={false}
                    placeholder="15"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Expiry se kitne din pehle alert show ho (e.g. 7, 15, 30 din)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Purchase Rate (Rs.) <span className="text-rose-600">*</span>
                  </label>
                  <AmountInput
                    value={formPurchaseRate}
                    onValueChange={setFormPurchaseRate}
                    allowDecimal={true}
                    placeholder="e.g. 150"
                    required
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Sale Rate (Rs.) <span className="text-rose-600">*</span>
                  </label>
                  <AmountInput
                    value={formSaleRate}
                    onValueChange={setFormSaleRate}
                    allowDecimal={true}
                    placeholder="e.g. 180"
                    required
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Wholesale <span className="font-normal text-slate-400">(Opt)</span>
                  </label>
                  <AmountInput
                    value={formWholesaleRate}
                    onValueChange={setFormWholesaleRate}
                    allowDecimal={true}
                    placeholder="Optional"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              {/* Live Margin Preview */}
              {(formPurchaseRate || formSaleRate) && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-slate-600 font-sans">Profit per {formUnit}:</span>
                  <strong
                    className={
                      formProfitPreview >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }
                  >
                    {formProfitPreview >= 0 ? '+' : ''}Rs. {formProfitPreview.toLocaleString()}
                  </strong>
                </div>
              )}

              {/* Opening Stock (Only when creating new item) */}
              {!editingItem && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Opening Stock ({formUnit})
                    </label>
                    <AmountInput
                      value={formOpeningStock}
                      onValueChange={setFormOpeningStock}
                      allowDecimal={true}
                      placeholder="e.g. 20"
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Supplier / Purchase Note
                    </label>
                    <input
                      type="text"
                      value={formOpeningNote}
                      onChange={e => setFormOpeningNote(e.target.value)}
                      placeholder="e.g. Wholesaler / Fresh Batch"
                      className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  {editingItem ? 'Save Changes' : 'Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: STOCK IN (PURCHASE) / STOCK OUT ================= */}
      {managingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white text-slate-900 w-full max-w-md rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 block">
                  Stock &amp; Purchase Rate Entry
                </span>
                <h2 className="text-base font-bold text-slate-900 truncate">
                  {managingItem.item_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setManagingItemId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                aria-label="Close stock modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              {/* Current Balance Strip */}
              <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono tabular-nums">
                <div>
                  <span className="text-[10px] font-sans text-slate-500 block">In Stock</span>
                  <strong className="text-base text-slate-900">
                    {managingItem.total_stock} {getItemUnit(managingItem)}
                  </strong>
                </div>
                <div className="border-x border-slate-200">
                  <span className="text-[10px] font-sans text-slate-500 block">Purchase Rate</span>
                  <strong className="text-sm text-slate-800">
                    Rs. {getPurchaseRate(managingItem).toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-sans text-slate-500 block">Sale Rate</span>
                  <strong className="text-sm text-emerald-700">
                    Rs. {managingItem.unit_price.toLocaleString()}
                  </strong>
                </div>
              </div>

              {/* Mode Switcher: Purchase In / Damage / Customer Return / Supplier Return / Manual Out */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'purchase', label: '+ Purchase In', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                    { id: 'damage', label: '- Damage / Loss', activeCls: 'bg-rose-600 text-white border-rose-600' },
                    { id: 'customer_return', label: '+ Cust. Return', activeCls: 'bg-amber-600 text-white border-amber-600' },
                    { id: 'supplier_return', label: '- Supp. Return', activeCls: 'bg-slate-900 text-white border-slate-900' },
                    { id: 'sale', label: '- Manual Out', activeCls: 'bg-slate-700 text-white border-slate-700' }
                  ] as Array<{ id: StockMovementType; label: string; activeCls: string }>
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setStockMovementMode(opt.id);
                      const def = defaultRateForMovement(managingItem, opt.id);
                      setStockRate(def ? String(def) : '');
                    }}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      stockMovementMode === opt.id
                        ? opt.activeCls
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleStockAdjustSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Quantity ({getItemUnit(managingItem)}) *
                    </label>
                    <AmountInput
                      value={stockQty}
                      onValueChange={setStockQty}
                      allowDecimal={true}
                      placeholder="e.g. 10"
                      required
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {stockMovementMode === 'purchase'
                        ? 'Purchase Rate (Rs.)'
                        : stockMovementMode === 'damage'
                        ? 'Cost / Loss Rate (Rs.)'
                        : stockMovementMode === 'customer_return'
                        ? 'Refund Sale Rate (Rs.)'
                        : stockMovementMode === 'supplier_return'
                        ? 'Return Cost Rate (Rs.)'
                        : 'Sale Rate (Rs.)'}
                    </label>
                    <AmountInput
                      value={stockRate}
                      onValueChange={setStockRate}
                      allowDecimal={true}
                      placeholder="Rs."
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>

                {Number(stockQty) > 0 && Number(stockRate) >= 0 && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between font-mono tabular-nums">
                    <span className="font-sans text-slate-600">
                      {stockMovementMode === 'purchase'
                        ? 'Total Purchase Cost:'
                        : stockMovementMode === 'damage'
                        ? 'Total Damage Loss:'
                        : stockMovementMode === 'customer_return'
                        ? 'Total Refund Value:'
                        : stockMovementMode === 'supplier_return'
                        ? 'Supplier Return Value:'
                        : 'Total Out Value:'}
                    </span>
                    <strong className="text-slate-900">
                      Rs. {(Number(stockQty) * Number(stockRate || 0)).toLocaleString()}
                    </strong>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Reason / Supplier / Note{' '}
                    <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={stockNote}
                    onChange={e => setStockNote(e.target.value)}
                    placeholder={
                      stockMovementMode === 'purchase'
                        ? 'e.g. Bought from Ali Distributors'
                        : stockMovementMode === 'damage'
                        ? 'e.g. Broken bottle / Expired stock'
                        : stockMovementMode === 'customer_return'
                        ? 'e.g. Returned by customer in good condition'
                        : stockMovementMode === 'supplier_return'
                        ? 'e.g. Defective batch returned to supplier'
                        : 'e.g. Direct Counter Out'
                    }
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  className={`w-full min-h-[42px] rounded-xl text-white text-xs font-bold cursor-pointer ${
                    stockMovementMode === 'damage'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : stockMovementMode === 'customer_return'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-slate-900 hover:bg-slate-800'
                  }`}
                >
                  {stockMovementMode === 'purchase'
                    ? 'Save Purchase Stock In'
                    : stockMovementMode === 'damage'
                    ? 'Save Damage / Loss Entry'
                    : stockMovementMode === 'customer_return'
                    ? 'Save Customer Return (+ Stock)'
                    : stockMovementMode === 'supplier_return'
                    ? 'Save Supplier Return (- Stock)'
                    : 'Save Manual Stock Out'}
                </button>
              </form>

              {/* Recent Activity for this item */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <h4 className="font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-400" />
                  <span>Recent Activity for {managingItem.item_name}</span>
                </h4>
                {itemHistoryForModal.length === 0 ? (
                  <p className="text-[11px] text-slate-400 text-center py-2">
                    Abhi koi stock entry nahi hui.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {itemHistoryForModal.map(h => {
                      const isAdd = h.action_type === 'add';
                      const rate = isAdd
                        ? h.purchase_rate ?? getPurchaseRate(managingItem)
                        : h.unit_rate ?? managingItem.unit_price;
                      return (
                        <div
                          key={h.id}
                          className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <span
                              className={`font-bold ${
                                isAdd ? 'text-emerald-700' : 'text-amber-800'
                              }`}
                            >
                              {isAdd ? `+${h.quantity} In` : `-${h.quantity} Out`}
                            </span>
                            <span className="text-slate-500 font-mono ml-1.5">
                              @ Rs. {rate.toLocaleString()}
                            </span>
                            {h.note && (
                              <p className="text-[10px] text-slate-400 truncate">{h.note}</p>
                            )}
                          </div>
                          <span className="font-mono font-semibold text-slate-700 shrink-0">
                            Rs. {(h.total_amount ?? h.quantity * rate).toLocaleString()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: PRINTABLE ITEM-WISE POS BILL RECEIPT (58mm / 63mm / 80mm / A4 / Custom) ================= */}
      {printableBill && (() => {
        const useTwoLineItems =
          paperSize === '58mm' || (paperSize === 'custom' && customPaper.widthMm <= 60);
        const customPreviewPx = Math.max(210, Math.min(540, Math.round(customPaper.widthMm * 4.2)));
        const activePaperLabel = getPaperSizeDisplayLabel(paperSize, customPaper);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white text-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[94vh]">
              {/* Top Action Bar */}
              <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold block">Thermal POS Bill Print Preview</span>
                  <span className="text-[11px] text-slate-400">
                    Accurate layout for 58mm, 63mm, 80mm, A4 &amp; Custom paper sizes
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintableBill(null)}
                  className="text-slate-400 hover:text-white p-1.5 rounded-lg cursor-pointer shrink-0"
                  aria-label="Close receipt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Paper Size Selector + Print / WhatsApp Copy Controls */}
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl self-start flex-wrap">
                    {PAPER_SIZE_OPTIONS.map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectPaperSize(opt.id)}
                        title={opt.hint}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          paperSize === opt.id
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        {opt.id === 'custom' ? `Custom (${customPaper.widthMm}mm)` : opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyWhatsAppBill(printableBill)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedBill ? 'Copied!' : 'WhatsApp Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintThermalBill(printableBill, paperSize)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print {activePaperLabel}</span>
                    </button>
                  </div>
                </div>

                {/* Live Custom Paper Size Adjuster when Custom is active */}
                {paperSize === 'custom' && (
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Width (40–210 mm)
                      </label>
                      <input
                        type="number"
                        min="40"
                        max="210"
                        step="1"
                        value={customPaper.widthMm}
                        onChange={e => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) handleUpdateCustomPaper({ widthMm: v });
                        }}
                        className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Margin (0–15 mm)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="15"
                        step="0.5"
                        value={customPaper.marginMm}
                        onChange={e => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) handleUpdateCustomPaper({ marginMm: v });
                        }}
                        className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Font (8–16 px)
                      </label>
                      <input
                        type="number"
                        min="8"
                        max="16"
                        step="0.5"
                        value={customPaper.fontSizePx}
                        onChange={e => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) handleUpdateCustomPaper({ fontSizePx: v });
                        }}
                        className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Live Width-Accurate Paper Preview Stage */}
              <div className="p-4 sm:p-5 bg-slate-100 overflow-y-auto flex justify-center">
                <div
                  style={
                    paperSize === 'custom'
                      ? { maxWidth: `${customPreviewPx}px`, fontSize: `${customPaper.fontSizePx}px` }
                      : undefined
                  }
                  className={`w-full bg-white border border-slate-300 shadow-sm font-mono text-slate-900 space-y-3 transition-all ${
                    paperSize === '58mm'
                      ? 'max-w-[245px] p-3 text-[11px]'
                      : paperSize === '63mm'
                      ? 'max-w-[275px] p-3.5 text-[11px]'
                      : paperSize === '80mm'
                      ? 'max-w-[340px] p-4 text-xs'
                      : paperSize === 'custom'
                      ? customPaper.widthMm >= 140
                        ? 'p-5 font-sans'
                        : 'p-3.5'
                      : 'max-w-[500px] p-6 text-xs font-sans'
                  }`}
                >
                  <div className="text-center space-y-1 pb-2.5 border-b border-dashed border-slate-400">
                    <TajLogo size="sm" className="mx-auto mb-1" />
                    <h2
                      className={`font-bold font-sans text-slate-900 leading-tight ${
                        useTwoLineItems
                          ? 'text-sm'
                          : paperSize === 'a4'
                          ? 'text-lg'
                          : 'text-base'
                      }`}
                    >
                      {currentShop?.shop_name || 'NH POS Shop'}
                    </h2>
                    {currentShop?.city && (
                      <p className="text-[10px] text-slate-600 font-sans">{currentShop.city}</p>
                    )}
                    {currentShop?.phone && (
                      <p className="text-[10px] text-slate-500">Tel: {currentShop.phone}</p>
                    )}
                  </div>

                  <div className="text-[10.5px] space-y-1 pb-2 border-b border-dashed border-slate-400">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Bill No:</span>
                      <span className="font-bold">#{printableBill.billId}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Date:</span>
                      <span className="text-right">{formatDateTimeShort(printableBill.createdAt)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Customer:</span>
                      <span className="font-bold text-right truncate">{printableBill.customerName}</span>
                    </div>
                    {printableBill.customerPhone && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Phone:</span>
                        <span>{printableBill.customerPhone}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Payment:</span>
                      <span className="font-bold">
                        {getPaymentMethodLabel(printableBill.paymentMethod)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Cashier:</span>
                      <span>{printableBill.cashierName}</span>
                    </div>
                  </div>

                  {/* Item-Wise Breakdown: 2-line anti-clip layout for <=60mm, 4-col table for wider sizes */}
                  <div className="space-y-1.5 pb-2.5 border-b border-dashed border-slate-400">
                    {useTwoLineItems ? (
                      <div className="divide-y divide-dotted divide-slate-300">
                        {printableBill.items.map((it, idx) => (
                          <div key={idx} className="py-1.5 first:pt-0 last:pb-0 tabular-nums">
                            <div className="font-bold text-slate-900 break-words">
                              {idx + 1}. {it.name}
                            </div>
                            <div className="flex items-center justify-between text-[10.5px] text-slate-700 mt-0.5">
                              <span>
                                {it.qty} {it.unitLabel || ''} × {it.unitRate.toLocaleString()}
                              </span>
                              <strong className="text-slate-900">
                                {it.lineTotal.toLocaleString()}
                              </strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-12 gap-1 font-bold text-[10px] text-slate-600 pb-1 border-b border-slate-300">
                          <span className="col-span-5">ITEM</span>
                          <span className="col-span-2 text-center">QTY</span>
                          <span className="col-span-2 text-right">RATE</span>
                          <span className="col-span-3 text-right">TOTAL</span>
                        </div>

                        {printableBill.items.map((it, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-12 gap-1 text-[11px] items-start tabular-nums"
                          >
                            <span className="col-span-5 font-medium break-words">{it.name}</span>
                            <span className="col-span-2 text-center">{it.qty}</span>
                            <span className="col-span-2 text-right">
                              {it.unitRate.toLocaleString()}
                            </span>
                            <span className="col-span-3 text-right font-bold">
                              {it.lineTotal.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>

                  {/* Totals */}
                  <div className="space-y-1 tabular-nums">
                    <div className="flex justify-between text-slate-600">
                      <span>
                        Subtotal ({printableBill.items.reduce((a, b) => a + b.qty, 0)} qty):
                      </span>
                      <span>Rs. {printableBill.subtotal.toLocaleString()}</span>
                    </div>
                    {printableBill.discount > 0 && (
                      <div className="flex justify-between text-amber-700">
                        <span>Discount:</span>
                        <span>- Rs. {printableBill.discount.toLocaleString()}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-extrabold border-y border-slate-900 py-1.5 my-1">
                      <span>GRAND TOTAL</span>
                      <span>Rs. {printableBill.grandTotal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>Paid ({getPaymentMethodLabel(printableBill.paymentMethod)}):</span>
                      <span>Rs. {printableBill.cashReceived.toLocaleString()}</span>
                    </div>
                    {printableBill.changeReturn > 0 && (
                      <div className="flex justify-between font-bold text-emerald-700">
                        <span>Change Return:</span>
                        <span>Rs. {printableBill.changeReturn.toLocaleString()}</span>
                      </div>
                    )}
                    {printableBill.cashReceived < printableBill.grandTotal && (
                      <div className="flex justify-between font-bold text-amber-700">
                        <span>Remaining Due:</span>
                        <span>
                          Rs. {(printableBill.grandTotal - printableBill.cashReceived).toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 text-center border-t border-dashed border-slate-400 space-y-1">
                    <div className="text-[10px] tracking-widest text-slate-600">
                      *{printableBill.billId}*
                    </div>
                    <p className="text-[10px] text-slate-700 font-sans font-semibold">
                      {customPaper.footerNote || 'Shukriya! Dobara tashreef laayein.'}
                    </p>
                    <p className="text-[9px] text-slate-400">
                      Paper Size: {activePaperLabel}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
