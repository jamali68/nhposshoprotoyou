/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  BottleItem,
  CustomerBill,
  DashboardMode,
  PosBillPaymentMethod,
  StockMovementType,
  StockTransaction,
  WholesalerBill
} from '../types/pos';

export const DASHBOARD_MODE_UPDATED_EVENT = 'nh_dashboard_mode_updated';
const DASHBOARD_MODE_STORAGE_PREFIX = 'nh_dashboard_mode_v1';

export function normalizeDashboardMode(raw?: unknown): DashboardMode {
  return raw === 'inventory' ? 'inventory' : 'jazz_karyana';
}

function getStorageKey(shopId?: string | null): string {
  const clean = String(shopId || '').trim();
  return clean ? `${DASHBOARD_MODE_STORAGE_PREFIX}_${clean}` : DASHBOARD_MODE_STORAGE_PREFIX;
}

export function getLocalDashboardMode(shopId?: string | null): DashboardMode | null {
  try {
    const specific = localStorage.getItem(getStorageKey(shopId));
    if (specific === 'inventory' || specific === 'jazz_karyana') return specific;
    const fallback = localStorage.getItem(DASHBOARD_MODE_STORAGE_PREFIX);
    if (fallback === 'inventory' || fallback === 'jazz_karyana') return fallback;
  } catch {}
  return null;
}

export function resolveDashboardMode(
  shopProfileMode?: unknown,
  shopId?: string | null
): DashboardMode {
  const local = getLocalDashboardMode(shopId);
  if (local) return local;
  if (shopProfileMode === 'inventory' || shopProfileMode === 'jazz_karyana') {
    return shopProfileMode;
  }
  return 'jazz_karyana';
}

export function saveLocalDashboardMode(mode: DashboardMode, shopId?: string | null): void {
  const safeMode = normalizeDashboardMode(mode);
  try {
    localStorage.setItem(getStorageKey(shopId), safeMode);
    localStorage.setItem(DASHBOARD_MODE_STORAGE_PREFIX, safeMode);
  } catch {}
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(DASHBOARD_MODE_UPDATED_EVENT, { detail: { mode: safeMode, shopId } })
    );
  }
}

export interface InventoryPeriodSummary {
  grossSales: number;
  totalDiscounts: number;
  customerReturnValue: number;
  customerReturnQty: number;
  netSales: number;
  totalSaleQty: number;
  billsCount: number;
  netCogs: number;
  grossProfit: number;
  damageLoss: number;
  damageQty: number;
  netProfit: number;
  profitMarginPct: number;
  purchaseSpend: number;
  purchaseQty: number;
  supplierReturnValue: number;
  netPurchaseSpend: number;
  cashSales: number;
  creditSales: number;
  digitalSales: number;
}

export interface InventoryExpiryItem {
  item: BottleItem;
  expiryDate: string;
  alertDays: number;
  daysRemaining: number;
  status: 'expired' | 'near_expiry';
}

export interface InventoryBillEntry {
  billId: string;
  customerName: string;
  paymentMethod: PosBillPaymentMethod;
  createdAt: string;
  itemCount: number;
  totalQty: number;
  grandTotal: number;
  profit: number;
}

export interface InventoryTrendPoint {
  date: string;
  shortLabel: string;
  dayLabel: string;
  sales: number;
  profit: number;
  purchases: number;
  bills: number;
}

export interface InventoryBreakdownBar {
  id: string;
  label: string;
  value: number;
  secondaryValue: number;
  qty: number;
  sharePct: number;
}

export interface InventoryDashboardMetrics {
  selectedDate: string;
  daily: InventoryPeriodSummary;
  yesterdaySales: number;
  yesterdayProfit: number;
  monthly: InventoryPeriodSummary;
  allTimeSales: number;
  allTimeProfit: number;
  // Stock Valuation & Health
  totalSkus: number;
  healthyStockCount: number;
  totalStockUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  potentialStockProfit: number;
  outOfStockItems: BottleItem[];
  lowStockItems: BottleItem[];
  // Expiry & Near Expiry
  expiredItems: InventoryExpiryItem[];
  nearExpiryItems: InventoryExpiryItem[];
  // Credit / Pending Recovery & Payables
  totalCustomerRecovery: number;
  pendingCustomerCount: number;
  totalWholesalerPayable: number;
  pendingWholesalerCount: number;
  // Visual Chart Data
  trend30Days: InventoryTrendPoint[];
  topProductsMonth: InventoryBreakdownBar[];
  categorySalesMonth: InventoryBreakdownBar[];
  categoryStockValue: InventoryBreakdownBar[];
  // Recent bills on selectedDate
  selectedDateBills: InventoryBillEntry[];
}

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractStockTxYmd(iso?: string): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return toLocalYmd(dt);
}

function resolveMovementType(tx: StockTransaction): StockMovementType {
  if (tx.movement_type) return tx.movement_type;
  const noteLower = (tx.note || '').toLowerCase();
  if (tx.action_type === 'remove') {
    if (
      noteLower.includes('damage') ||
      noteLower.includes('expired') ||
      noteLower.includes('broken')
    ) {
      return 'damage';
    }
    if (noteLower.includes('supplier return') || noteLower.includes('purchase return')) {
      return 'supplier_return';
    }
    return 'sale';
  }
  if (tx.action_type === 'add') {
    if (noteLower.includes('customer return') || noteLower.includes('sale return')) {
      return 'customer_return';
    }
    return 'purchase';
  }
  return 'sale';
}

function getItemPurchaseRate(item?: BottleItem): number {
  if (!item) return 0;
  if (typeof item.purchase_rate === 'number' && Number.isFinite(item.purchase_rate)) {
    return item.purchase_rate;
  }
  const extraRate = Number(item.extra_fields?.purchase_rate);
  if (Number.isFinite(extraRate) && extraRate > 0) return extraRate;
  return Number(item.commission_per_unit || 0);
}

function getMinStock(item: BottleItem): number {
  if (typeof item.min_stock === 'number' && Number.isFinite(item.min_stock) && item.min_stock >= 0) {
    return item.min_stock;
  }
  const extra = Number(item.extra_fields?.min_stock);
  if (Number.isFinite(extra) && extra >= 0) return extra;
  return 5;
}

function getItemExpiryDate(item: BottleItem): string {
  return String(item.expiry_date || item.extra_fields?.expiry_date || '').trim();
}

function getItemExpiryAlertDays(item: BottleItem): number {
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
}

function computeDaysUntilExpiry(expiryYmd: string, refYmd: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryYmd)) return null;
  const [ey, em, ed] = expiryYmd.split('-').map(Number);
  const [ry, rm, rd] = /^\d{4}-\d{2}-\d{2}$/.test(refYmd)
    ? refYmd.split('-').map(Number)
    : toLocalYmd(new Date()).split('-').map(Number);
  const expUtc = Date.UTC(ey, em - 1, ed);
  const refUtc = Date.UTC(ry, rm - 1, rd);
  if (Number.isNaN(expUtc) || Number.isNaN(refUtc)) return null;
  return Math.round((expUtc - refUtc) / 86_400_000);
}

function summarizeTransactions(
  txs: StockTransaction[],
  itemLookup: Map<string, BottleItem>
): { summary: InventoryPeriodSummary; bills: InventoryBillEntry[] } {
  let grossSales = 0;
  let totalSaleQty = 0;
  let totalCostOfSold = 0;
  let purchaseSpend = 0;
  let purchaseQty = 0;
  let damageQty = 0;
  let damageLoss = 0;
  let customerReturnQty = 0;
  let customerReturnValue = 0;
  let customerReturnCost = 0;
  let supplierReturnValue = 0;

  let cashSales = 0;
  let creditSales = 0;
  let digitalSales = 0;

  const billsGroup = new Map<string, StockTransaction[]>();
  let ungroupedSaleCount = 0;

  for (const tx of txs) {
    const movement = resolveMovementType(tx);
    const itemRef = itemLookup.get(tx.item_id);
    const pRate =
      typeof tx.purchase_rate === 'number' && Number.isFinite(tx.purchase_rate)
        ? tx.purchase_rate
        : getItemPurchaseRate(itemRef);
    const sRate =
      typeof tx.unit_rate === 'number' && Number.isFinite(tx.unit_rate)
        ? tx.unit_rate
        : itemRef
        ? itemRef.unit_price
        : 0;

    if (movement === 'purchase') {
      const total =
        typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
          ? tx.total_amount
          : Math.round(tx.quantity * pRate * 100) / 100;
      purchaseQty += tx.quantity;
      purchaseSpend += total;
    } else if (movement === 'sale') {
      const total =
        typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
          ? tx.total_amount
          : Math.round(tx.quantity * sRate * 100) / 100;
      const cost = Math.round(tx.quantity * pRate * 100) / 100;
      totalSaleQty += tx.quantity;
      grossSales += total;
      totalCostOfSold += cost;

      let bId = tx.bill_id;
      if (!bId && tx.note) {
        const m = tx.note.match(/Bill\s*#([A-Za-z0-9_-]+)/i);
        if (m) bId = m[1];
      }
      if (bId) {
        const list = billsGroup.get(bId) || [];
        list.push(tx);
        billsGroup.set(bId, list);
      } else {
        ungroupedSaleCount += 1;
        const pm: PosBillPaymentMethod = tx.payment_method || 'cash';
        if (pm === 'udhar') creditSales += total;
        else if (pm === 'cash') cashSales += total;
        else digitalSales += total;
      }
    } else if (movement === 'damage') {
      const loss =
        typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
          ? tx.total_amount
          : Math.round(tx.quantity * pRate * 100) / 100;
      damageQty += tx.quantity;
      damageLoss += loss;
    } else if (movement === 'customer_return') {
      const refund =
        typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
          ? tx.total_amount
          : Math.round(tx.quantity * sRate * 100) / 100;
      const retCost = Math.round(tx.quantity * pRate * 100) / 100;
      customerReturnQty += tx.quantity;
      customerReturnValue += refund;
      customerReturnCost += retCost;
    } else if (movement === 'supplier_return') {
      const val =
        typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
          ? tx.total_amount
          : Math.round(tx.quantity * pRate * 100) / 100;
      supplierReturnValue += val;
    }
  }

  let totalDiscounts = 0;
  const bills: InventoryBillEntry[] = [];

  billsGroup.forEach((groupTxs, billId) => {
    const first = groupTxs[0];
    const discount = Math.max(0, Number(first.bill_discount || 0));
    totalDiscounts += discount;

    let subtotal = 0;
    let cost = 0;
    let totalQty = 0;

    for (const tx of groupTxs) {
      const itemRef = itemLookup.get(tx.item_id);
      const sRate =
        typeof tx.unit_rate === 'number' && Number.isFinite(tx.unit_rate)
          ? tx.unit_rate
          : itemRef?.unit_price || 0;
      const pRate =
        typeof tx.purchase_rate === 'number' && Number.isFinite(tx.purchase_rate)
          ? tx.purchase_rate
          : getItemPurchaseRate(itemRef);
      const lineTotal =
        typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
          ? tx.total_amount
          : Math.round(tx.quantity * sRate * 100) / 100;
      subtotal += lineTotal;
      cost += tx.quantity * pRate;
      totalQty += tx.quantity;
    }

    const grandTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
    const pm: PosBillPaymentMethod = first.payment_method || 'cash';
    if (pm === 'udhar') creditSales += grandTotal;
    else if (pm === 'cash') cashSales += grandTotal;
    else digitalSales += grandTotal;

    bills.push({
      billId,
      customerName: first.customer_name || 'Walk-in Customer',
      paymentMethod: pm,
      createdAt: first.created_at || '',
      itemCount: groupTxs.length,
      totalQty,
      grandTotal,
      profit: Math.round((grandTotal - cost) * 100) / 100
    });
  });

  bills.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const netSales = Math.max(
    0,
    Math.round((grossSales - totalDiscounts - customerReturnValue) * 100) / 100
  );
  const netCogs = Math.max(0, Math.round((totalCostOfSold - customerReturnCost) * 100) / 100);
  const grossProfit = Math.round((netSales - netCogs) * 100) / 100;
  const netProfit = Math.round((grossProfit - damageLoss) * 100) / 100;
  const profitMarginPct = netSales > 0 ? Math.round((netProfit / netSales) * 1000) / 10 : 0;
  const netPurchaseSpend = Math.max(
    0,
    Math.round((purchaseSpend - supplierReturnValue) * 100) / 100
  );

  return {
    summary: {
      grossSales: Math.round(grossSales * 100) / 100,
      totalDiscounts: Math.round(totalDiscounts * 100) / 100,
      customerReturnValue: Math.round(customerReturnValue * 100) / 100,
      customerReturnQty,
      netSales,
      totalSaleQty,
      billsCount: bills.length + ungroupedSaleCount,
      netCogs,
      grossProfit,
      damageLoss: Math.round(damageLoss * 100) / 100,
      damageQty,
      netProfit,
      profitMarginPct,
      purchaseSpend: Math.round(purchaseSpend * 100) / 100,
      purchaseQty,
      supplierReturnValue: Math.round(supplierReturnValue * 100) / 100,
      netPurchaseSpend,
      cashSales: Math.round(cashSales * 100) / 100,
      creditSales: Math.round(creditSales * 100) / 100,
      digitalSales: Math.round(digitalSales * 100) / 100
    },
    bills
  };
}

function shiftYmd(baseYmd: string, deltaDays: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toLocalYmd(dt);
}

function formatTrendLabels(ymd: string): { shortLabel: string; dayLabel: string } {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return { shortLabel: ymd.slice(5), dayLabel: ymd.slice(8) };
  return {
    shortLabel: dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
    dayLabel: dt.toLocaleDateString('en-US', { weekday: 'short' })
  };
}

function finalizeBreakdownBars(
  entries: Array<{ id: string; label: string; value: number; secondaryValue: number; qty: number }>,
  limit = 6
): InventoryBreakdownBar[] {
  const sorted = entries
    .filter(e => e.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
  const total = sorted.reduce((acc, item) => acc + item.value, 0);
  return sorted.map(item => ({
    ...item,
    value: Math.round(item.value * 100) / 100,
    secondaryValue: Math.round(item.secondaryValue * 100) / 100,
    sharePct: total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0
  }));
}

export function computeInventoryDashboardMetrics(
  bottleItems: BottleItem[],
  stockTransactions: StockTransaction[],
  customers: CustomerBill[],
  wholesalers: WholesalerBill[],
  filterDate: string
): InventoryDashboardMetrics {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(filterDate) ? filterDate : toLocalYmd(new Date());
  const selectedMonth = safeDate.slice(0, 7);
  const yesterdayYmd = shiftYmd(safeDate, -1);

  const itemLookup = new Map<string, BottleItem>();
  let totalStockUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let healthyStockCount = 0;
  const outOfStockItems: BottleItem[] = [];
  const lowStockItems: BottleItem[] = [];
  const expiredItems: InventoryExpiryItem[] = [];
  const nearExpiryItems: InventoryExpiryItem[] = [];
  const categoryStockMap = new Map<
    string,
    { id: string; label: string; value: number; secondaryValue: number; qty: number }
  >();

  for (const item of bottleItems) {
    itemLookup.set(item.id, item);
    const qty = Math.max(0, Number(item.total_stock || 0));
    const pRate = getItemPurchaseRate(item);
    const sRate = Math.max(0, Number(item.unit_price || 0));
    const minStock = getMinStock(item);
    const cat = (item.category || 'General').trim() || 'General';

    totalStockUnits += qty;
    const itemCostVal = qty * pRate;
    const itemRetailVal = qty * sRate;
    totalCostValue += itemCostVal;
    totalRetailValue += itemRetailVal;

    const catRow = categoryStockMap.get(cat) || {
      id: cat.toLowerCase(),
      label: cat,
      value: 0,
      secondaryValue: 0,
      qty: 0
    };
    catRow.value += itemRetailVal > 0 ? itemRetailVal : itemCostVal;
    catRow.secondaryValue += itemCostVal;
    catRow.qty += qty;
    categoryStockMap.set(cat, catRow);

    if (qty <= 0) {
      outOfStockItems.push(item);
    } else if (qty <= minStock) {
      lowStockItems.push(item);
    } else {
      healthyStockCount += 1;
    }

    const expiryDate = getItemExpiryDate(item);
    if (expiryDate) {
      const daysRemaining = computeDaysUntilExpiry(expiryDate, safeDate);
      if (daysRemaining !== null) {
        const alertDays = getItemExpiryAlertDays(item);
        if (daysRemaining < 0) {
          expiredItems.push({
            item,
            expiryDate,
            alertDays,
            daysRemaining,
            status: 'expired'
          });
        } else if (daysRemaining <= alertDays) {
          nearExpiryItems.push({
            item,
            expiryDate,
            alertDays,
            daysRemaining,
            status: 'near_expiry'
          });
        }
      }
    }
  }

  expiredItems.sort((a, b) => a.daysRemaining - b.daysRemaining);
  nearExpiryItems.sort((a, b) => a.daysRemaining - b.daysRemaining);
  lowStockItems.sort((a, b) => a.total_stock - b.total_stock);

  // Build 30-day window ending on safeDate
  const windowDates: string[] = [];
  for (let offset = -29; offset <= 0; offset += 1) {
    windowDates.push(shiftYmd(safeDate, offset));
  }
  const windowStart = windowDates[0];
  const windowTxByDate = new Map<string, StockTransaction[]>();
  windowDates.forEach(d => windowTxByDate.set(d, []));

  const dailyTxs: StockTransaction[] = [];
  const yesterdayTxs: StockTransaction[] = [];
  const monthlyTxs: StockTransaction[] = [];

  for (const tx of stockTransactions) {
    const ymd = extractStockTxYmd(tx.created_at);
    if (!ymd) continue;
    if (ymd === safeDate) dailyTxs.push(tx);
    if (ymd === yesterdayYmd) yesterdayTxs.push(tx);
    if (ymd.slice(0, 7) === selectedMonth) monthlyTxs.push(tx);
    if (ymd >= windowStart && ymd <= safeDate) {
      const bucket = windowTxByDate.get(ymd);
      if (bucket) bucket.push(tx);
    }
  }

  const dailyResult = summarizeTransactions(dailyTxs, itemLookup);
  const yesterdayResult = summarizeTransactions(yesterdayTxs, itemLookup);
  const monthlyResult = summarizeTransactions(monthlyTxs, itemLookup);
  const allTimeResult = summarizeTransactions(stockTransactions, itemLookup);

  const trend30Days: InventoryTrendPoint[] = windowDates.map(ymd => {
    const dayTxs = windowTxByDate.get(ymd) || [];
    const { summary } = summarizeTransactions(dayTxs, itemLookup);
    const { shortLabel, dayLabel } = formatTrendLabels(ymd);
    return {
      date: ymd,
      shortLabel,
      dayLabel,
      sales: Math.round(summary.netSales),
      profit: Math.round(summary.netProfit),
      purchases: Math.round(summary.netPurchaseSpend),
      bills: summary.billsCount
    };
  });

  // Top Products & Categories by Monthly Sales Revenue (fallback to All-Time if current month has 0)
  const sourceTxsForBreakdown = monthlyTxs.length > 0 ? monthlyTxs : stockTransactions;
  const productSalesMap = new Map<
    string,
    { id: string; label: string; value: number; secondaryValue: number; qty: number }
  >();
  const categorySalesMap = new Map<
    string,
    { id: string; label: string; value: number; secondaryValue: number; qty: number }
  >();

  for (const tx of sourceTxsForBreakdown) {
    const movement = resolveMovementType(tx);
    if (movement !== 'sale' && movement !== 'customer_return') continue;
    const itemRef = itemLookup.get(tx.item_id);
    const sRate =
      typeof tx.unit_rate === 'number' && Number.isFinite(tx.unit_rate)
        ? tx.unit_rate
        : itemRef?.unit_price || 0;
    const pRate =
      typeof tx.purchase_rate === 'number' && Number.isFinite(tx.purchase_rate)
        ? tx.purchase_rate
        : getItemPurchaseRate(itemRef);
    const amount =
      typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
        ? tx.total_amount
        : Math.round(tx.quantity * sRate * 100) / 100;
    const cost = Math.round(tx.quantity * pRate * 100) / 100;
    const sign = movement === 'customer_return' ? -1 : 1;

    const itemLabel = (tx.item_name || itemRef?.item_name || 'Item').trim();
    const pRow = productSalesMap.get(tx.item_id) || {
      id: tx.item_id,
      label: itemLabel,
      value: 0,
      secondaryValue: 0,
      qty: 0
    };
    pRow.value += sign * amount;
    pRow.secondaryValue += sign * (amount - cost);
    pRow.qty += sign * tx.quantity;
    productSalesMap.set(tx.item_id, pRow);

    const catLabel = (itemRef?.category || 'General').trim() || 'General';
    const cRow = categorySalesMap.get(catLabel) || {
      id: catLabel.toLowerCase(),
      label: catLabel,
      value: 0,
      secondaryValue: 0,
      qty: 0
    };
    cRow.value += sign * amount;
    cRow.secondaryValue += sign * (amount - cost);
    cRow.qty += sign * tx.quantity;
    categorySalesMap.set(catLabel, cRow);
  }

  let totalCustomerRecovery = 0;
  let pendingCustomerCount = 0;
  for (const c of customers) {
    const rem = Number(c.remaining_balance || 0);
    if (rem > 0) {
      totalCustomerRecovery += rem;
      pendingCustomerCount += 1;
    }
  }

  let totalWholesalerPayable = 0;
  let pendingWholesalerCount = 0;
  for (const w of wholesalers) {
    const rem = Number(w.remaining_balance || 0);
    if (rem > 0) {
      totalWholesalerPayable += rem;
      pendingWholesalerCount += 1;
    }
  }

  return {
    selectedDate: safeDate,
    daily: dailyResult.summary,
    yesterdaySales: yesterdayResult.summary.netSales,
    yesterdayProfit: yesterdayResult.summary.netProfit,
    monthly: monthlyResult.summary,
    allTimeSales: allTimeResult.summary.netSales,
    allTimeProfit: allTimeResult.summary.netProfit,
    totalSkus: bottleItems.length,
    healthyStockCount,
    totalStockUnits: Math.round(totalStockUnits * 100) / 100,
    totalCostValue: Math.round(totalCostValue * 100) / 100,
    totalRetailValue: Math.round(totalRetailValue * 100) / 100,
    potentialStockProfit: Math.round((totalRetailValue - totalCostValue) * 100) / 100,
    outOfStockItems,
    lowStockItems,
    expiredItems,
    nearExpiryItems,
    totalCustomerRecovery: Math.round(totalCustomerRecovery * 100) / 100,
    pendingCustomerCount,
    totalWholesalerPayable: Math.round(totalWholesalerPayable * 100) / 100,
    pendingWholesalerCount,
    trend30Days,
    topProductsMonth: finalizeBreakdownBars(Array.from(productSalesMap.values()), 6),
    categorySalesMonth: finalizeBreakdownBars(Array.from(categorySalesMap.values()), 6),
    categoryStockValue: finalizeBreakdownBars(Array.from(categoryStockMap.values()), 6),
    selectedDateBills: dailyResult.bills
  };
}

