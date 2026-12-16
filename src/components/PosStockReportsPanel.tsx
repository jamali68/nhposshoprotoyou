/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  Printer,
  TrendingUp,
  ShoppingBag,
  PackagePlus,
  RotateCcw,
  AlertOctagon,
  Receipt
} from 'lucide-react';
import { BottleItem, PosBillPaymentMethod, StockMovementType, StockTransaction } from '../types/pos';

export type ReportPeriodMode = 'daily' | 'monthly' | 'yearly' | 'custom';
export type ReportTypeTab = 'profit' | 'sale' | 'purchase' | 'damage_return';

export interface PrintableBillSummary {
  billId: string;
  customerName: string;
  customerPhone?: string;
  cashierName: string;
  paymentMethod?: PosBillPaymentMethod;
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

interface PosStockReportsPanelProps {
  shopName: string;
  bottleItems: BottleItem[];
  stockTransactions: StockTransaction[];
  onViewBill: (bill: PrintableBillSummary) => void;
  onQuickOpenDamageReturn: (item: BottleItem, mode: 'damage' | 'customer_return' | 'supplier_return') => void;
}

export const resolveStockMovementType = (tx: StockTransaction): StockMovementType => {
  if (tx.movement_type) return tx.movement_type;
  const noteLower = (tx.note || '').toLowerCase();
  if (tx.action_type === 'remove') {
    if (noteLower.includes('damage') || noteLower.includes('expired') || noteLower.includes('broken')) {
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
};

const getItemPurchaseRate = (item?: BottleItem): number => {
  if (!item) return 0;
  if (typeof item.purchase_rate === 'number' && Number.isFinite(item.purchase_rate)) {
    return item.purchase_rate;
  }
  const extraRate = Number(item.extra_fields?.purchase_rate);
  if (Number.isFinite(extraRate) && extraRate > 0) return extraRate;
  return Number(item.commission_per_unit || 0);
};

const getItemUnitLabel = (item?: BottleItem, fallback?: string): string => {
  if (fallback && fallback.trim()) return fallback.trim();
  const u = (item?.unit || item?.extra_fields?.unit || '').toString().trim();
  return u || 'Pcs';
};

const toLocalYmd = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const extractTxLocalYmd = (iso?: string): string => {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return toLocalYmd(dt);
};

const formatDateTime = (iso?: string): string => {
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

const escapeCsv = (val: string | number): string => {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

export const PosStockReportsPanel: React.FC<PosStockReportsPanelProps> = ({
  shopName,
  bottleItems,
  stockTransactions,
  onViewBill,
  onQuickOpenDamageReturn
}) => {
  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
  const currentMonth = todayYmd.slice(0, 7);
  const currentYear = todayYmd.slice(0, 4);

  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const [customFrom, setCustomFrom] = useState<string>(`${currentMonth}-01`);
  const [customTo, setCustomTo] = useState<string>(todayYmd);

  const [reportTab, setReportTab] = useState<ReportTypeTab>('profit');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedItemId, setSelectedItemId] = useState<string>('all');
  const [damageReturnFilter, setDamageReturnFilter] = useState<
    'all' | 'damage' | 'customer_return' | 'supplier_return'
  >('all');
  const [quickItemId, setQuickItemId] = useState<string>('');

  const reportCategories = useMemo(() => {
    const set = new Set<string>(['All']);
    bottleItems.forEach(b => {
      if (b.category && b.category.trim()) set.add(b.category.trim());
    });
    return Array.from(set);
  }, [bottleItems]);

  const itemsForFilter = useMemo(() => {
    if (selectedCategory === 'All') return bottleItems;
    return bottleItems.filter(b => (b.category || 'General') === selectedCategory);
  }, [bottleItems, selectedCategory]);

  const availableYears = useMemo(() => {
    const set = new Set<string>([currentYear, String(Number(currentYear) - 1)]);
    stockTransactions.forEach(tx => {
      const y = extractTxLocalYmd(tx.created_at).slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [stockTransactions, currentYear]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'daily') return `Daily · ${selectedDate}`;
    if (periodMode === 'monthly') return `Monthly · ${selectedMonth}`;
    if (periodMode === 'yearly') return `Yearly · ${selectedYear}`;
    return `Custom · ${customFrom || 'Start'} to ${customTo || 'End'}`;
  }, [periodMode, selectedDate, selectedMonth, selectedYear, customFrom, customTo]);

  // Filter transactions within selected Daily / Monthly / Yearly / Custom range + Category / Item
  const periodTransactions = useMemo(() => {
    return stockTransactions.filter(tx => {
      const ymd = extractTxLocalYmd(tx.created_at);
      if (!ymd) return false;
      const inPeriod =
        periodMode === 'daily'
          ? ymd === selectedDate
          : periodMode === 'monthly'
          ? ymd.slice(0, 7) === selectedMonth
          : periodMode === 'yearly'
          ? ymd.slice(0, 4) === selectedYear
          : (!customFrom || ymd >= customFrom) && (!customTo || ymd <= customTo);
      if (!inPeriod) return false;

      if (selectedItemId !== 'all' && tx.item_id !== selectedItemId) return false;
      if (selectedCategory !== 'All') {
        const itemRef = bottleItems.find(b => b.id === tx.item_id);
        const cat = (itemRef?.category || 'General').trim();
        if (cat !== selectedCategory) return false;
      }
      return true;
    });
  }, [
    stockTransactions,
    bottleItems,
    periodMode,
    selectedDate,
    selectedMonth,
    selectedYear,
    customFrom,
    customTo,
    selectedCategory,
    selectedItemId
  ]);

  // Comprehensive Financial, Item-Wise, Bill-Wise & Chronological Analytics
  const analytics = useMemo(() => {
    let grossSaleRevenue = 0;
    let totalSaleQty = 0;
    let totalCostOfSold = 0;

    let totalPurchaseSpend = 0;
    let totalPurchaseQty = 0;
    let purchaseEntriesCount = 0;

    let totalDamageQty = 0;
    let totalDamageLoss = 0;

    let totalCustomerReturnQty = 0;
    let totalCustomerReturnValue = 0;
    let totalCustomerReturnCost = 0;

    let totalSupplierReturnQty = 0;
    let totalSupplierReturnValue = 0;

    const itemMap = new Map<
      string,
      {
        itemId: string;
        itemName: string;
        unitLabel: string;
        purchasedQty: number;
        purchaseSpend: number;
        lastPurchaseRate: number;
        soldQty: number;
        grossSale: number;
        soldCost: number;
        customerReturnQty: number;
        customerReturnValue: number;
        customerReturnCost: number;
        supplierReturnQty: number;
        supplierReturnValue: number;
        damageQty: number;
        damageLoss: number;
      }
    >();

    // Chronological buckets: YYYY-MM for Yearly mode, YYYY-MM-DD otherwise
    const timelineMap = new Map<
      string,
      {
        bucket: string;
        purchases: number;
        sales: number;
        customerReturns: number;
        damageLoss: number;
        soldCost: number;
        returnCost: number;
        discounts: number;
      }
    >();

    // Bill-wise grouping within period (discounts are per-bill, counted once!)
    const billsGroup = new Map<string, StockTransaction[]>();
    const purchaseTxs: Array<{
      tx: StockTransaction;
      rate: number;
      total: number;
      unitLabel: string;
    }> = [];
    const damageReturnTxs: Array<{
      tx: StockTransaction;
      movement: 'damage' | 'customer_return' | 'supplier_return';
      rate: number;
      total: number;
      unitLabel: string;
    }> = [];

    for (const tx of periodTransactions) {
      const movement = resolveStockMovementType(tx);
      const itemRef = bottleItems.find(b => b.id === tx.item_id);
      const unitLabel = getItemUnitLabel(itemRef, tx.unit_label);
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

      const row = itemMap.get(tx.item_id) || {
        itemId: tx.item_id,
        itemName: tx.item_name || itemRef?.item_name || 'Item',
        unitLabel,
        purchasedQty: 0,
        purchaseSpend: 0,
        lastPurchaseRate: pRate,
        soldQty: 0,
        grossSale: 0,
        soldCost: 0,
        customerReturnQty: 0,
        customerReturnValue: 0,
        customerReturnCost: 0,
        supplierReturnQty: 0,
        supplierReturnValue: 0,
        damageQty: 0,
        damageLoss: 0
      };

      const ymd = extractTxLocalYmd(tx.created_at);
      const bucketKey = periodMode === 'yearly' ? ymd.slice(0, 7) : ymd;
      const bucket = timelineMap.get(bucketKey) || {
        bucket: bucketKey,
        purchases: 0,
        sales: 0,
        customerReturns: 0,
        damageLoss: 0,
        soldCost: 0,
        returnCost: 0,
        discounts: 0
      };

      if (movement === 'purchase') {
        const total =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : Math.round(tx.quantity * pRate * 100) / 100;
        totalPurchaseQty += tx.quantity;
        totalPurchaseSpend += total;
        purchaseEntriesCount += 1;

        row.purchasedQty += tx.quantity;
        row.purchaseSpend += total;
        if (pRate > 0) row.lastPurchaseRate = pRate;

        bucket.purchases += total;
        purchaseTxs.push({ tx, rate: pRate, total, unitLabel });
      } else if (movement === 'sale') {
        const total =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : Math.round(tx.quantity * sRate * 100) / 100;
        const cost = Math.round(tx.quantity * pRate * 100) / 100;

        totalSaleQty += tx.quantity;
        grossSaleRevenue += total;
        totalCostOfSold += cost;

        row.soldQty += tx.quantity;
        row.grossSale += total;
        row.soldCost += cost;

        bucket.sales += total;
        bucket.soldCost += cost;

        let bId = tx.bill_id;
        if (!bId && tx.note) {
          const m = tx.note.match(/Bill\s*#([A-Za-z0-9_-]+)/i);
          if (m) bId = m[1];
        }
        if (bId) {
          const list = billsGroup.get(bId) || [];
          list.push(tx);
          billsGroup.set(bId, list);
        }
      } else if (movement === 'damage') {
        const loss =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : Math.round(tx.quantity * pRate * 100) / 100;

        totalDamageQty += tx.quantity;
        totalDamageLoss += loss;

        row.damageQty += tx.quantity;
        row.damageLoss += loss;
        bucket.damageLoss += loss;

        damageReturnTxs.push({ tx, movement: 'damage', rate: pRate, total: loss, unitLabel });
      } else if (movement === 'customer_return') {
        const refund =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : Math.round(tx.quantity * sRate * 100) / 100;
        const retCost = Math.round(tx.quantity * pRate * 100) / 100;

        totalCustomerReturnQty += tx.quantity;
        totalCustomerReturnValue += refund;
        totalCustomerReturnCost += retCost;

        row.customerReturnQty += tx.quantity;
        row.customerReturnValue += refund;
        row.customerReturnCost += retCost;

        bucket.customerReturns += refund;
        bucket.returnCost += retCost;

        damageReturnTxs.push({
          tx,
          movement: 'customer_return',
          rate: sRate,
          total: refund,
          unitLabel
        });
      } else if (movement === 'supplier_return') {
        const val =
          typeof tx.total_amount === 'number' && Number.isFinite(tx.total_amount)
            ? tx.total_amount
            : Math.round(tx.quantity * pRate * 100) / 100;

        totalSupplierReturnQty += tx.quantity;
        totalSupplierReturnValue += val;

        row.supplierReturnQty += tx.quantity;
        row.supplierReturnValue += val;

        damageReturnTxs.push({
          tx,
          movement: 'supplier_return',
          rate: pRate,
          total: val,
          unitLabel
        });
      }

      itemMap.set(tx.item_id, row);
      timelineMap.set(bucketKey, bucket);
    }

    // Build bill summaries & sum bill-level discounts exactly once per bill
    let totalBillDiscounts = 0;
    const periodBills: Array<PrintableBillSummary & { totalQty: number; profit: number }> = [];
    billsGroup.forEach((txs, billId) => {
      const first = txs[0];
      const discount = Math.max(0, Number(first.bill_discount || 0));
      totalBillDiscounts += discount;

      const ymd = extractTxLocalYmd(first.created_at);
      const bucketKey = periodMode === 'yearly' ? ymd.slice(0, 7) : ymd;
      const bkt = timelineMap.get(bucketKey);
      if (bkt) bkt.discounts += discount;

      let subtotal = 0;
      let cost = 0;
      let totalQty = 0;
      const items = txs.map(tx => {
        const itemRef = bottleItems.find(b => b.id === tx.item_id);
        const unitRate =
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
            : Math.round(tx.quantity * unitRate * 100) / 100;
        subtotal += lineTotal;
        cost += tx.quantity * pRate;
        totalQty += tx.quantity;
        return {
          name: tx.item_name,
          unitLabel: getItemUnitLabel(itemRef, tx.unit_label),
          qty: tx.quantity,
          unitRate,
          lineTotal
        };
      });

      const grandTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
      const cashReceived =
        typeof first.bill_paid === 'number' && Number.isFinite(first.bill_paid)
          ? first.bill_paid
          : grandTotal;
      const changeReturn = Math.max(0, Math.round((cashReceived - grandTotal) * 100) / 100);

      periodBills.push({
        billId,
        customerName: first.customer_name || 'Walk-in Customer',
        customerPhone: first.customer_phone,
        cashierName: first.user_name || 'Staff',
        paymentMethod: first.payment_method || 'cash',
        createdAt: first.created_at,
        items,
        subtotal: Math.round(subtotal * 100) / 100,
        discount,
        grandTotal,
        cashReceived,
        changeReturn,
        totalQty,
        profit: Math.round((grandTotal - cost) * 100) / 100
      });
    });

    periodBills.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const netSales = Math.max(
      0,
      Math.round((grossSaleRevenue - totalBillDiscounts - totalCustomerReturnValue) * 100) / 100
    );
    const netCogs = Math.max(
      0,
      Math.round((totalCostOfSold - totalCustomerReturnCost) * 100) / 100
    );
    const grossProfit = Math.round((netSales - netCogs) * 100) / 100;
    const netProfit = Math.round((grossProfit - totalDamageLoss) * 100) / 100;
    const profitMarginPct = netSales > 0 ? Math.round((netProfit / netSales) * 1000) / 10 : 0;
    const netPurchaseSpend = Math.max(
      0,
      Math.round((totalPurchaseSpend - totalSupplierReturnValue) * 100) / 100
    );

    const itemRows = Array.from(itemMap.values()).map(r => {
      const netItemSale = Math.max(0, Math.round((r.grossSale - r.customerReturnValue) * 100) / 100);
      const netItemCost = Math.max(0, Math.round((r.soldCost - r.customerReturnCost) * 100) / 100);
      const netItemProfit = Math.round((netItemSale - netItemCost - r.damageLoss) * 100) / 100;
      const avgSaleRate = r.soldQty > 0 ? Math.round((r.grossSale / r.soldQty) * 100) / 100 : 0;
      const avgPurchaseRate =
        r.purchasedQty > 0 ? Math.round((r.purchaseSpend / r.purchasedQty) * 100) / 100 : r.lastPurchaseRate;
      return {
        ...r,
        netItemSale,
        netItemCost,
        netItemProfit,
        avgSaleRate,
        avgPurchaseRate
      };
    });

    const timelineRows = Array.from(timelineMap.values())
      .map(b => {
        const bNetSales = Math.max(0, Math.round((b.sales - b.discounts - b.customerReturns) * 100) / 100);
        const bNetCost = Math.max(0, Math.round((b.soldCost - b.returnCost) * 100) / 100);
        const bNetProfit = Math.round((bNetSales - bNetCost - b.damageLoss) * 100) / 100;
        return {
          ...b,
          netSales: bNetSales,
          netProfit: bNetProfit
        };
      })
      .sort((a, b) => b.bucket.localeCompare(a.bucket));

    return {
      grossSaleRevenue: Math.round(grossSaleRevenue * 100) / 100,
      totalSaleQty,
      totalBillDiscounts: Math.round(totalBillDiscounts * 100) / 100,
      netSales,
      netCogs,
      grossProfit,
      netProfit,
      profitMarginPct,
      totalPurchaseQty,
      totalPurchaseSpend: Math.round(totalPurchaseSpend * 100) / 100,
      netPurchaseSpend,
      purchaseEntriesCount,
      totalDamageQty,
      totalDamageLoss: Math.round(totalDamageLoss * 100) / 100,
      totalCustomerReturnQty,
      totalCustomerReturnValue: Math.round(totalCustomerReturnValue * 100) / 100,
      totalSupplierReturnQty,
      totalSupplierReturnValue: Math.round(totalSupplierReturnValue * 100) / 100,
      itemRows,
      timelineRows,
      periodBills,
      purchaseTxs,
      damageReturnTxs
    };
  }, [periodTransactions, bottleItems, periodMode]);

  const filteredDamageReturnTxs = useMemo(() => {
    if (damageReturnFilter === 'all') return analytics.damageReturnTxs;
    return analytics.damageReturnTxs.filter(entry => entry.movement === damageReturnFilter);
  }, [analytics.damageReturnTxs, damageReturnFilter]);

  const saleItemRows = useMemo(
    () =>
      analytics.itemRows
        .filter(r => r.soldQty > 0 || r.customerReturnQty > 0)
        .sort((a, b) => b.netItemSale - a.netItemSale),
    [analytics.itemRows]
  );

  const purchaseItemRows = useMemo(
    () =>
      analytics.itemRows
        .filter(r => r.purchasedQty > 0 || r.supplierReturnQty > 0)
        .sort((a, b) => b.purchaseSpend - a.purchaseSpend),
    [analytics.itemRows]
  );

  const profitItemRows = useMemo(
    () =>
      analytics.itemRows
        .filter(r => r.soldQty > 0 || r.damageQty > 0 || r.customerReturnQty > 0)
        .sort((a, b) => b.netItemProfit - a.netItemProfit),
    [analytics.itemRows]
  );

  const handleExportCsv = () => {
    const lines: string[] = [];
    if (reportTab === 'profit') {
      lines.push(
        ['Item', 'Unit', 'Sold Qty', 'Return Qty', 'Damage Qty', 'Net Sale (Rs)', 'Cost (Rs)', 'Damage Loss (Rs)', 'Net Profit (Rs)']
          .map(escapeCsv)
          .join(',')
      );
      profitItemRows.forEach(r => {
        lines.push(
          [
            r.itemName,
            r.unitLabel,
            r.soldQty,
            r.customerReturnQty,
            r.damageQty,
            r.netItemSale,
            r.netItemCost,
            r.damageLoss,
            r.netItemProfit
          ]
            .map(escapeCsv)
            .join(',')
        );
      });
    } else if (reportTab === 'sale') {
      lines.push(
        ['Item', 'Unit', 'Sold Qty', 'Avg Sale Rate (Rs)', 'Gross Sale (Rs)', 'Customer Return (Rs)', 'Net Sale (Rs)']
          .map(escapeCsv)
          .join(',')
      );
      saleItemRows.forEach(r => {
        lines.push(
          [
            r.itemName,
            r.unitLabel,
            r.soldQty,
            r.avgSaleRate,
            r.grossSale,
            r.customerReturnValue,
            r.netItemSale
          ]
            .map(escapeCsv)
            .join(',')
        );
      });
    } else if (reportTab === 'purchase') {
      lines.push(
        ['Date', 'Item', 'Qty Purchased', 'Unit', 'Purchase Rate (Rs)', 'Total Spend (Rs)', 'Note', 'User']
          .map(escapeCsv)
          .join(',')
      );
      analytics.purchaseTxs.forEach(p => {
        lines.push(
          [
            formatDateTime(p.tx.created_at),
            p.tx.item_name,
            p.tx.quantity,
            p.unitLabel,
            p.rate,
            p.total,
            p.tx.note,
            p.tx.user_name
          ]
            .map(escapeCsv)
            .join(',')
        );
      });
    } else {
      lines.push(
        ['Date', 'Item', 'Type', 'Qty', 'Unit', 'Rate (Rs)', 'Total Value (Rs)', 'Note', 'User']
          .map(escapeCsv)
          .join(',')
      );
      filteredDamageReturnTxs.forEach(d => {
        lines.push(
          [
            formatDateTime(d.tx.created_at),
            d.tx.item_name,
            d.movement === 'damage'
              ? 'Damage / Loss'
              : d.movement === 'customer_return'
              ? 'Customer Return'
              : 'Supplier Return',
            d.tx.quantity,
            d.unitLabel,
            d.rate,
            d.total,
            d.tx.note,
            d.tx.user_name
          ]
            .map(escapeCsv)
            .join(',')
        );
      });
    }

    const csvBlob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(csvBlob);
    const a = document.createElement('a');
    a.href = url;
    const safeSlug = `${reportTab}_${periodMode}_${todayYmd}`;
    a.download = `POS_${safeSlug}_Report.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleQuickDamageReturnClick = (
    mode: 'damage' | 'customer_return' | 'supplier_return'
  ) => {
    const chosen =
      bottleItems.find(b => b.id === quickItemId) || bottleItems[0];
    if (!chosen) return;
    onQuickOpenDamageReturn(chosen, mode);
  };

  return (
    <div className="space-y-4">
      {/* Period & Export Control Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{shopName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-700">{periodLabel}</span>
            </div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5 mt-0.5">
              <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>POS Reports &amp; Profit / Loss Analytics</span>
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* Period Switcher + Date Inputs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2.5 border-t border-slate-100 print:hidden">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto self-start">
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'monthly', label: 'Monthly' },
                { id: 'yearly', label: 'Yearly' },
                { id: 'custom', label: 'Custom Range' }
              ] as Array<{ id: ReportPeriodMode; label: string }>
            ).map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodMode(p.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  periodMode === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
            {periodMode === 'daily' && (
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            )}
            {periodMode === 'monthly' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            )}
            {periodMode === 'yearly' && (
              <select
                value={selectedYear}
                onChange={e => setSelectedYear(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              >
                {availableYears.map(yr => (
                  <option key={yr} value={yr}>
                    Year {yr}
                  </option>
                ))}
              </select>
            )}
            {periodMode === 'custom' && (
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="date"
                  value={customFrom}
                  onChange={e => setCustomFrom(e.target.value)}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
                <span className="text-xs text-slate-400 font-semibold">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={e => setCustomTo(e.target.value)}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>
            )}

            <select
              value={selectedCategory}
              onChange={e => {
                setSelectedCategory(e.target.value);
                setSelectedItemId('all');
              }}
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800"
            >
              {reportCategories.map(cat => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            <select
              value={selectedItemId}
              onChange={e => setSelectedItemId(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800 max-w-[180px]"
            >
              <option value="all">All Items ({itemsForFilter.length})</option>
              {itemsForFilter.map(it => (
                <option key={it.id} value={it.id}>
                  {it.item_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Report Type Sub-Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 print:hidden">
          <button
            type="button"
            onClick={() => setReportTab('profit')}
            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              reportTab === 'profit'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Profit Report</span>
          </button>

          <button
            type="button"
            onClick={() => setReportTab('sale')}
            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              reportTab === 'sale'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Sale Report</span>
          </button>

          <button
            type="button"
            onClick={() => setReportTab('purchase')}
            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              reportTab === 'purchase'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>Purchase Report</span>
          </button>

          <button
            type="button"
            onClick={() => setReportTab('damage_return')}
            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              reportTab === 'damage_return'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Damage &amp; Return</span>
          </button>
        </div>
      </div>

      {/* ================= REPORT 1: PROFIT REPORT ================= */}
      {reportTab === 'profit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Net Sales</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rs. {analytics.netSales.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Gross {analytics.grossSaleRevenue.toLocaleString()} · Ret -{analytics.totalCustomerReturnValue.toLocaleString()}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Cost of Goods Sold</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rs. {analytics.netCogs.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Gross Profit: Rs. {analytics.grossProfit.toLocaleString()}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Damage / Loss</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-rose-600 mt-1">
                - Rs. {analytics.totalDamageLoss.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {analytics.totalDamageQty.toLocaleString()} damaged units
              </span>
            </div>

            <div className="bg-slate-900 text-white border border-slate-900 rounded-2xl p-4">
              <span className="text-xs text-slate-300">Net Profit ({periodMode})</span>
              <p
                className={`text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 ${
                  analytics.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                Rs. {analytics.netProfit.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-300">
                Margin: {analytics.profitMarginPct}%
              </span>
            </div>
          </div>

          {/* Formula Summary Strip */}
          <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="text-slate-600">
              Net Sales <strong className="text-slate-900">Rs. {analytics.netSales.toLocaleString()}</strong>
            </span>
            <span className="text-slate-400">−</span>
            <span className="text-slate-600">
              Purchase Cost <strong className="text-slate-900">Rs. {analytics.netCogs.toLocaleString()}</strong>
            </span>
            <span className="text-slate-400">−</span>
            <span className="text-slate-600">
              Damage Loss <strong className="text-rose-600">Rs. {analytics.totalDamageLoss.toLocaleString()}</strong>
            </span>
            <span className="text-slate-400">=</span>
            <span
              className={`font-bold ${
                analytics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              Net Profit Rs. {analytics.netProfit.toLocaleString()}
            </span>
          </div>

          {/* Item-Wise Profit Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Item-Wise Profit &amp; Loss Breakdown ({profitItemRows.length})
              </h3>
              <span className="text-[11px] text-slate-500">{periodLabel}</span>
            </div>

            {profitItemRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Is period ({periodLabel}) mein koi sale, return ya damage record nahi mila.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Item</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Sold</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Ret / Dmg</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Net Sale</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Cost</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Dmg Loss</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Net Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {profitItemRows.map(r => (
                      <tr key={r.itemId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-sans font-bold text-slate-900">
                          {r.itemName}
                          <span className="text-[10px] font-normal text-slate-400 ml-1.5">
                            ({r.unitLabel})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-800">{r.soldQty}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          {r.customerReturnQty}/{r.damageQty}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-900">
                          Rs. {r.netItemSale.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          Rs. {r.netItemCost.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-rose-600">
                          {r.damageLoss > 0 ? `-Rs. ${r.damageLoss.toLocaleString()}` : '—'}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-bold ${
                            r.netItemProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          Rs. {r.netItemProfit.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Date/Month Breakdown when viewing Monthly / Yearly / Custom */}
          {periodMode !== 'daily' && analytics.timelineRows.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  {periodMode === 'yearly' ? 'Month-Wise Summary' : 'Day-Wise Summary'}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">
                        {periodMode === 'yearly' ? 'Month' : 'Date'}
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right">Purchase</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Net Sale</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Cust. Ret</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Damage</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Net Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {analytics.timelineRows.map(t => (
                      <tr key={t.bucket} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-bold text-slate-900">{t.bucket}</td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          Rs. {Math.round(t.purchases).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-900 font-semibold">
                          Rs. {t.netSales.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-amber-700">
                          {t.customerReturns > 0
                            ? `Rs. ${Math.round(t.customerReturns).toLocaleString()}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-rose-600">
                          {t.damageLoss > 0
                            ? `Rs. ${Math.round(t.damageLoss).toLocaleString()}`
                            : '—'}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-bold ${
                            t.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          Rs. {t.netProfit.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= REPORT 2: SALE REPORT ================= */}
      {reportTab === 'sale' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Total Bills</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {analytics.periodBills.length}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Avg Rs.{' '}
                {analytics.periodBills.length > 0
                  ? Math.round(analytics.netSales / analytics.periodBills.length).toLocaleString()
                  : '0'}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Total Units Sold</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {analytics.totalSaleQty.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Returns: {analytics.totalCustomerReturnQty}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Discounts Given</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                Rs. {analytics.totalBillDiscounts.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Gross Rs. {analytics.grossSaleRevenue.toLocaleString()}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Net Sale Revenue</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                Rs. {analytics.netSales.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {periodLabel}
              </span>
            </div>
          </div>

          {/* Item-Wise Sales Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Item-Wise Sale Summary ({saleItemRows.length})
              </h3>
            </div>
            {saleItemRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Is period mein koi sale record nahi hui.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Item</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Qty Sold</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Avg Rate</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Gross Sale</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Cust. Return</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Net Sale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {saleItemRows.map(r => (
                      <tr key={r.itemId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-sans font-bold text-slate-900">
                          {r.itemName}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-800">
                          {r.soldQty} {r.unitLabel}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          Rs. {r.avgSaleRate.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-800">
                          Rs. {r.grossSale.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-amber-700">
                          {r.customerReturnValue > 0
                            ? `-Rs. ${r.customerReturnValue.toLocaleString()}`
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                          Rs. {r.netItemSale.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Period Bills List */}
          {analytics.periodBills.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Bills in Selected Period ({analytics.periodBills.length})</span>
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {analytics.periodBills.map(bill => (
                  <div
                    key={bill.billId}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-mono font-bold text-slate-900">#{bill.billId}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTime(bill.createdAt)}</span>
                      </div>
                      <p className="font-bold text-slate-800 truncate mt-0.5">
                        {bill.customerName} — {bill.items.map(i => `${i.name} x${i.qty}`).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        Rs. {bill.grandTotal.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onViewBill(bill)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap print:hidden"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Bill</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= REPORT 3: PURCHASE REPORT ================= */}
      {reportTab === 'purchase' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Purchase Entries</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {analytics.purchaseEntriesCount}
              </p>
              <span className="text-[11px] text-slate-500">{periodLabel}</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Total Qty Purchased</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                +{analytics.totalPurchaseQty.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Supp. Return: -{analytics.totalSupplierReturnQty}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Gross Purchase Cost</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rs. {analytics.totalPurchaseSpend.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Supp. Ret: -Rs. {analytics.totalSupplierReturnValue.toLocaleString()}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Net Purchase Spend</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rs. {analytics.netPurchaseSpend.toLocaleString()}
              </p>
              <span className="text-[11px] text-slate-500">After supplier returns</span>
            </div>
          </div>

          {/* Item-Wise Purchase Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Item-Wise Purchase Summary ({purchaseItemRows.length})
              </h3>
            </div>
            {purchaseItemRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Is period mein koi stock purchase record nahi hua.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Item</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Qty Added</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Avg Purchase Rate</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Supp. Return</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Total Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {purchaseItemRows.map(r => (
                      <tr key={r.itemId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-sans font-bold text-slate-900">
                          {r.itemName}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold">
                          +{r.purchasedQty} {r.unitLabel}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          Rs. {r.avgPurchaseRate.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-amber-700">
                          {r.supplierReturnQty > 0
                            ? `-${r.supplierReturnQty} (Rs. ${r.supplierReturnValue.toLocaleString()})`
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                          Rs. {r.purchaseSpend.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Purchase Entries Ledger */}
          {analytics.purchaseTxs.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Purchase Entries Log ({analytics.purchaseTxs.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {analytics.purchaseTxs.map(p => (
                  <div
                    key={p.tx.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-500">
                        <span>{formatDateTime(p.tx.created_at)}</span>
                        <span className="mx-1.5">·</span>
                        <span>By {p.tx.user_name}</span>
                      </div>
                      <p className="font-bold text-slate-900 mt-0.5">{p.tx.item_name}</p>
                      {p.tx.note && <p className="text-[11px] text-slate-500">{p.tx.note}</p>}
                    </div>
                    <div className="font-mono tabular-nums sm:text-right shrink-0">
                      <p className="font-bold text-emerald-700">
                        +{p.tx.quantity} {p.unitLabel} @ Rs. {p.rate.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-600 font-semibold">
                        Total: Rs. {p.total.toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= REPORT 4: DAMAGE & RETURN REPORT ================= */}
      {reportTab === 'damage_return' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Damage / Expired Loss</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-rose-600 mt-1">
                Rs. {analytics.totalDamageLoss.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {analytics.totalDamageQty.toLocaleString()} damaged units
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Customer Returns (Stock Back In)</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                Rs. {analytics.totalCustomerReturnValue.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {analytics.totalCustomerReturnQty.toLocaleString()} units returned
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Supplier Returns (Sent Back)</span>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rs. {analytics.totalSupplierReturnValue.toLocaleString()}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {analytics.totalSupplierReturnQty.toLocaleString()} units returned to supplier
              </span>
            </div>
          </div>

          {/* Quick Damage / Return Entry Bar */}
          {bottleItems.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
                <select
                  value={quickItemId || bottleItems[0]?.id || ''}
                  onChange={e => setQuickItemId(e.target.value)}
                  className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                >
                  {bottleItems.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.item_name} (Stock: {item.total_stock})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => handleQuickDamageReturnClick('damage')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  + Log Damage
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickDamageReturnClick('customer_return')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  + Customer Return
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickDamageReturnClick('supplier_return')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  + Supplier Return
                </button>
              </div>
            </div>
          )}

          {/* Filterable Damage & Return Ledger */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Damage &amp; Return Records ({filteredDamageReturnTxs.length})
              </h3>
              <select
                value={damageReturnFilter}
                onChange={e =>
                  setDamageReturnFilter(
                    e.target.value as 'all' | 'damage' | 'customer_return' | 'supplier_return'
                  )
                }
                className="min-h-[36px] px-3 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900 text-slate-800 print:hidden"
              >
                <option value="all">All Damage &amp; Returns</option>
                <option value="damage">Damage / Loss Only</option>
                <option value="customer_return">Customer Returns Only</option>
                <option value="supplier_return">Supplier Returns Only</option>
              </select>
            </div>

            {filteredDamageReturnTxs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Is period ({periodLabel}) mein koi damage ya return record nahi mila.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredDamageReturnTxs.map(entry => {
                  const typeLabel =
                    entry.movement === 'damage'
                      ? 'Damage / Loss (-)'
                      : entry.movement === 'customer_return'
                      ? 'Customer Return (+)'
                      : 'Supplier Return (-)';
                  const typeColor =
                    entry.movement === 'damage'
                      ? 'text-rose-600'
                      : entry.movement === 'customer_return'
                      ? 'text-amber-700'
                      : 'text-slate-700';

                  return (
                    <div
                      key={entry.tx.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                          <span className={`font-bold ${typeColor}`}>{typeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateTime(entry.tx.created_at)}</span>
                          <span aria-hidden="true">·</span>
                          <span>By {entry.tx.user_name}</span>
                        </div>
                        <p className="font-bold text-slate-900 mt-0.5">{entry.tx.item_name}</p>
                        {entry.tx.note && (
                          <p className="text-[11px] text-slate-500">{entry.tx.note}</p>
                        )}
                      </div>

                      <div className="font-mono tabular-nums sm:text-right shrink-0">
                        <p className={`font-bold ${typeColor}`}>
                          {entry.movement === 'customer_return' ? '+' : '-'}
                          {entry.tx.quantity} {entry.unitLabel} @ Rs. {entry.rate.toLocaleString()}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-700">
                          Value: Rs. {entry.total.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
