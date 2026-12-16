/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { BottleItem, CustomerBill, StockTransaction, WholesalerBill } from '../types/pos';
import type { SafeGuideActionView } from '../guide/types';
import { AssistantLangMode, pickTri } from './smartAssistantDictionary';
import {
  ResolvedOfflineShopData,
  SmartAssistantWhatsAppReminder,
  fuzzyTextMatch,
  normalizeDigitsAscii
} from './smartAssistantAdvanced';
import type {
  SmartAssistantAccountChoice,
  SmartAssistantReply,
  SmartAssistantRow
} from './localSmartAssistant';

/* -------------------------------------------------------------------------- */
/* Types for Confirmed Ledger Payment Actions & Pinned Queries                */
/* -------------------------------------------------------------------------- */

export interface SmartAssistantBillAllocation {
  billId: string;
  amount: number;
  invoiceNumber?: string;
}

export interface SmartAssistantPendingPaymentAction {
  kind: 'customer_recovery' | 'wholesaler_payment';
  partyName: string;
  totalAmount: number;
  previousBalance: number;
  newBalance: number;
  allocations: SmartAssistantBillAllocation[];
}

export interface SmartAssistantPinnedQuery {
  id: string;
  label: string;
  query: string;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function fmtPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

function fmtNum(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const rounded = Math.round(val * 100) / 100;
  return rounded.toLocaleString('en-PK', { maximumFractionDigits: 2 });
}

function getBillRem(bill: CustomerBill | WholesalerBill): number {
  const rawRem = bill.remaining_balance;
  if (rawRem !== undefined && rawRem !== null && Number.isFinite(Number(rawRem))) {
    return Math.max(0, Number(rawRem));
  }
  const total = Math.max(0, Number(bill.total_bill) || 0);
  const settled =
    'total_paid' in bill
      ? Math.max(0, Number(bill.total_paid) || 0)
      : Math.max(0, Number((bill as CustomerBill).total_received) || 0);
  return Math.max(0, total - settled);
}

function daysBetweenYmd(olderYmd: string, todayYmd: string): number {
  if (!olderYmd || !todayYmd) return 0;
  const a = Date.parse(`${olderYmd.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${todayYmd.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.floor((b - a) / 86400000));
}

/* -------------------------------------------------------------------------- */
/* Feature 1: Safe Built-In Retail Calculator & Profit Simulator (NO eval)    */
/* -------------------------------------------------------------------------- */

/**
 * Safe recursive-descent arithmetic evaluator supporting +, -, *, /, () and decimals.
 * Never calls eval or Function constructor.
 */
function evaluateSafeArithmetic(expr: string): number | null {
  const tokens = expr.match(/\d+(?:\.\d+)?|[()+\-*/]/g);
  if (!tokens || tokens.length === 0) return null;
  // Ensure the stripped expression contains ONLY valid math characters
  if (expr.replace(/[\d.\s()+\-*/]/g, '').length > 0) return null;

  let pos = 0;

  const parseExpression = (): number => {
    let left = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const right = parseFactor();
      if (op === '/') {
        if (right === 0) return Number.NaN;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parseFactor = (): number => {
    if (tokens[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (tokens[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (tokens[pos] === '(') {
      pos++;
      const val = parseExpression();
      if (tokens[pos] !== ')') return Number.NaN;
      pos++;
      return val;
    }
    const numTok = tokens[pos++];
    if (numTok === undefined) return Number.NaN;
    const parsed = Number(numTok);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  };

  const result = parseExpression();
  if (pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

export function tryBuildCalculatorReply(params: {
  rawQuery: string;
  mode: AssistantLangMode;
  greetingLead: string;
  verifiedLabel: string;
}): SmartAssistantReply | null {
  const { rawQuery, mode, greetingLead, verifiedLabel } = params;
  const norm = normalizeDigitsAscii(rawQuery || '').trim();
  const lower = norm.toLowerCase();

  // Do NOT hijack date ranges ("1 se 15 tareekh") or quick actions ("500 kharcha add")
  if (/\b(tareekh|tarikh|date|kharcha|expense|reminder|remind|wasool|pay|udhar|bill\s*#)\b|تاریخ|خرچہ|ریمائنڈر/i.test(lower)) {
    return null;
  }

  // A) Buy/Sell Profit Simulator:
  // "180 mein khareeda 210 mein becha", "cost 180 sale 210", "buy 180 sell 210"
  const buySellRoman = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:rs\.?|rupay|rupees?|pkr)?\s*(?:mein|main|me|ka|ki|per|par)?\s*(?:khareed\w*|kharid\w*|liya|lia|cost|purchase|buy)\b.*?(\d+(?:\.\d+)?)\s*(?:rs\.?|rupay|rupees?|pkr)?\s*(?:mein|main|me|ka|ki|per|par)?\s*(?:bech\w*|farokht|sale|sell|sold)\b/i
  );
  const buySellEn =
    !buySellRoman &&
    lower.match(
      /\b(?:cost|purchase|buy|khareed\w*)\s*(?:price|rate)?\s*[:=]?\s*(\d+(?:\.\d+)?)\b.*?\b(?:sale|sell|selling|bech\w*)\s*(?:price|rate)?\s*[:=]?\s*(\d+(?:\.\d+)?)\b/i
    );
  const buySellMatch = buySellRoman || buySellEn;

  if (buySellMatch) {
    const cost = Number(buySellMatch[1]);
    const sale = Number(buySellMatch[2]);
    if (cost > 0 && sale > 0) {
      const profit = sale - cost;
      const marginOnSale = Math.round((profit / sale) * 1000) / 10;
      const markupOnCost = Math.round((profit / cost) * 1000) / 10;

      return {
        intent: 'retail_profit_calculator',
        langMode: mode,
        title: pickTri(mode, {
          ur: 'منافع اور مارجن کیلکولیٹر',
          roman_ur: 'Munafa aur Margin Calculator',
          en: 'Profit & Margin Calculator'
        }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `${fmtPkr(cost)} خرید اور ${fmtPkr(sale)} فروخت کا مکمل منافع حساب:`,
          roman_ur: `${fmtPkr(cost)} khareed aur ${fmtPkr(sale)} farokht ka mukammal bachat hisab:`,
          en: `Profit & margin breakdown for Cost ${fmtPkr(cost)} → Sale ${fmtPkr(sale)}:`
        })}`,
        rows: [
          {
            label: pickTri(mode, { ur: 'خرید قیمت (Cost)', roman_ur: 'Khareed (Cost)', en: 'Purchase Cost' }),
            value: fmtPkr(cost)
          },
          {
            label: pickTri(mode, { ur: 'فروخت قیمت (Sale)', roman_ur: 'Farokht (Sale)', en: 'Sale Price' }),
            value: fmtPkr(sale)
          },
          {
            label: pickTri(mode, { ur: 'فی یونٹ بچت / منافع', roman_ur: 'Bachat / Profit', en: 'Net Profit' }),
            value: fmtPkr(profit),
            emphasis: profit > 0 ? 'positive' : profit < 0 ? 'danger' : 'neutral'
          },
          {
            label: pickTri(mode, { ur: 'سیل پر مارجن %', roman_ur: 'Sale par Margin %', en: 'Profit Margin (% of Sale)' }),
            value: `${marginOnSale}%`,
            emphasis: marginOnSale > 0 ? 'positive' : marginOnSale < 0 ? 'danger' : 'neutral'
          },
          {
            label: pickTri(mode, { ur: 'لاگت پر مارک اپ %', roman_ur: 'Cost par Markup %', en: 'Markup (% of Cost)' }),
            value: `${markupOnCost}%`
          }
        ],
        verifiedLabel
      };
    }
  }

  // B) Percentage / Discount Calculator:
  // "2500 ka 12% kitna bana?", "12% of 2500", "2500 par 10% discount"
  const pctRoman = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:rs\.?|rupay|rupees?|pkr)?\s*(?:ka|ki|ke|par|per|mein|کا|پر)\s*(\d+(?:\.\d+)?)\s*(?:%|percent|fisad|feesad|فیصد)/i
  );
  const pctEn: RegExpMatchArray | null = pctRoman
    ? null
    : lower.match(
        /(\d+(?:\.\d+)?)\s*(?:%|percent|fisad|feesad|فیصد)\s*(?:of|discount\s+on|margin\s+on|on|ka|ki|کا)\s*(\d+(?:\.\d+)?)/i
      );

  if (pctRoman || pctEn) {
    const base = Number(pctRoman ? pctRoman[1] : pctEn ? pctEn[2] : 0);
    const pct = Number(pctRoman ? pctRoman[2] : pctEn ? pctEn[1] : 0);
    if (Number.isFinite(base) && Number.isFinite(pct) && base > 0) {
      const part = (base * pct) / 100;
      const afterDiscount = base - part;
      const afterAdd = base + part;

      return {
        intent: 'retail_percent_calculator',
        langMode: mode,
        title: pickTri(mode, {
          ur: `فیصد کیلکولیٹر (${pct}% از ${fmtNum(base)})`,
          roman_ur: `Percentage Calculator (${pct}% of ${fmtNum(base)})`,
          en: `Percentage Calculator (${pct}% of ${fmtNum(base)})`
        }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `${fmtPkr(base)} کا ${pct}% حساب:`,
          roman_ur: `${fmtPkr(base)} ka ${pct}% mukammal hisab:`,
          en: `Exact percentage calculation for ${pct}% of ${fmtPkr(base)}:`
        })}`,
        rows: [
          {
            label: pickTri(mode, { ur: `${pct}% رقم`, roman_ur: `${pct}% Raqam`, en: `${pct}% Value` }),
            value: fmtPkr(part),
            emphasis: 'positive'
          },
          {
            label: pickTri(mode, { ur: 'ڈسکاؤنٹ کے بعد (Minus)', roman_ur: 'Discount ke Baad (-)', en: 'After Discount (-)' }),
            value: fmtPkr(afterDiscount),
            emphasis: 'neutral'
          },
          {
            label: pickTri(mode, { ur: 'اضافہ کے بعد (Plus)', roman_ur: 'Izafa / Markup ke Baad (+)', en: 'After Markup (+)' }),
            value: fmtPkr(afterAdd),
            emphasis: 'neutral'
          }
        ],
        verifiedLabel
      };
    }
  }

  // C) Retail Multiply / Arithmetic Expression:
  // e.g. "12 pack x 450 kitna hoga?", "12 x 450", "(250 + 180) * 6", "5000 / 12"
  const multiplyPhrase = lower.match(
    /^.*?(\d+(?:\.\d+)?)\s*(?:packs?|pcs?|pieces?|boxes?|cartons?|pet|bottles?|kg|liters?|dozen|darjan|items?|units?)?\s*(?:x|×|\*|zarb|multiply\s+by)\s*(\d+(?:\.\d+)?)\s*(?:rs\.?|rupay|rupees?|pkr|each|per|ka|ki|kitna|hoga|hota|bana|banay|banta|hai|\?|\s)*$/i
  );

  let exprToEval: string | null = null;
  let displayExpr = '';

  if (multiplyPhrase) {
    const a = multiplyPhrase[1];
    const b = multiplyPhrase[2];
    exprToEval = `${a}*${b}`;
    displayExpr = `${a} × ${b}`;
  } else if (/[+\-*/×÷]/.test(norm) && /\d/.test(norm)) {
    // Strip trailing/leading question words while preserving math expression
    const candidate = lower
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/\b(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\b/gi, '$1*$2')
      .replace(
        /\b(calculate|calc|what\s+is|kitna|kitne|hoga|hota|bana|banta|hai|hain|equal|equals|rs\.?|pkr|rupay|rupees?|pack|packs|pcs|box|boxes|kg|کتنا|ہوگا|بنا|بنتا|ہے)\b/gi,
        ' '
      )
      .replace(/[?=]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (/^[\d.\s()+\-*/]+$/.test(candidate) && /[+\-*/]/.test(candidate)) {
      exprToEval = candidate;
      displayExpr = candidate.replace(/\*/g, '×').replace(/\//g, '÷');
    }
  }

  if (exprToEval) {
    const val = evaluateSafeArithmetic(exprToEval);
    if (val !== null) {
      return {
        intent: 'retail_arithmetic_calculator',
        langMode: mode,
        title: pickTri(mode, {
          ur: 'فوری کیلکولیٹر جواب',
          roman_ur: 'Quick Calculator Jawab',
          en: 'Quick Calculator Result'
        }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `${displayExpr} کا درست حساب:`,
          roman_ur: `${displayExpr} ka durust hisab:`,
          en: `Calculated result for ${displayExpr}:`
        })}`,
        rows: [
          {
            label: pickTri(mode, { ur: 'حساب', roman_ur: 'Expression', en: 'Expression' }),
            value: displayExpr
          },
          {
            label: pickTri(mode, { ur: 'کل جواب', roman_ur: 'Kul Jawab (Total)', en: 'Result' }),
            value: `${fmtNum(val)} (${fmtPkr(val)})`,
            emphasis: 'positive'
          }
        ],
        verifiedLabel
      };
    }
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Feature 2: Business Intelligence (Top Sellers, Top Profit, Dead Stock,     */
/*            Overdue Aging Udhar / Payables)                                 */
/* -------------------------------------------------------------------------- */

export function tryBuildBusinessInsightsReply(params: {
  query: string;
  rawQuery: string;
  data: ResolvedOfflineShopData;
  mode: AssistantLangMode;
  isOwner: boolean;
  greetingLead: string;
  verifiedLabel: string;
  safeAction: (view: SafeGuideActionView) => SafeGuideActionView | undefined;
  unlocked: {
    stock: boolean;
    customer: boolean;
    wholesaler: boolean;
  };
}): SmartAssistantReply | null {
  const { query, rawQuery, data, mode, isOwner, greetingLead, verifiedLabel, safeAction, unlocked } = params;
  const combined = normalizeDigitsAscii(`${rawQuery} ${query}`).toLowerCase();

  // 2A. Top Selling Items
  if (
    /\b(top\s*selling|best\s*sell\w*|most\s*sold|zyada\s*bikn\w*|ziyada\s*bikn\w*|fast\s*moving|top\s*items|sab\s*se\s*zyada\s*bik)\b|سب\s*سے\s*زیادہ\s*بکنے|ٹاپ\s*سیلنگ/i.test(
      combined
    )
  ) {
    if (!unlocked.stock) return null;

    const salesTx = data.stockTransactions.filter(
      tx => tx.movement_type === 'sale' || (tx.action_type === 'remove' && !tx.movement_type)
    );

    const agg = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const tx of salesTx) {
      const key = tx.item_id || tx.item_name;
      const qty = Math.abs(Number(tx.quantity) || 0);
      const rev = Number(tx.total_amount) || qty * (Number(tx.unit_rate) || 0);
      const prev = agg.get(key);
      if (!prev) {
        agg.set(key, { name: tx.item_name || 'Item', qty, revenue: rev });
      } else {
        prev.qty += qty;
        prev.revenue += rev;
      }
    }

    const ranked = Array.from(agg.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 6);

    if (ranked.length === 0) {
      return {
        intent: 'bi_top_selling',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'ٹاپ سیلنگ آئٹمز', roman_ur: 'Top Selling Items', en: 'Top Selling Items' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: 'ابھی تک POS یا اسٹاک سیل ٹرانزیکشنز ریکارڈ نہیں ہوئیں۔ بلنگ شروع کرتے ہی ٹاپ آئٹمز یہاں نظر آئیں گے۔',
          roman_ur: 'Abhi tak POS ya stock sale transactions record nahi huin. Billing shuru hote hi top selling items yahan show honge.',
          en: 'No item sale movements recorded yet. Once sales are logged, your top-selling items will appear here.'
        })}`,
        actionView: safeAction('dashboard'),
        actionLabel: pickTri(mode, { ur: 'ڈیش بورڈ کھولیں ←', roman_ur: 'Dashboard Kholein →', en: 'Open Dashboard →' }),
        verifiedLabel
      };
    }

    return {
      intent: 'bi_top_selling',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `سب سے زیادہ بکنے والے ${ranked.length} آئٹمز`,
        roman_ur: `Sab se Zyada Biknay Walay Top ${ranked.length} Items`,
        en: `Top ${ranked.length} Best-Selling Items`
      }),
      body: `${greetingLead}${pickTri(mode, {
        ur: 'فروخت کی مقدار کے لحاظ سے آپ کی دکان کے سرفہرست آئٹمز:',
        roman_ur: 'Sale quantity ke hisab se aap ki dukan ke sab se zyada biknay walay items:',
        en: 'Your fastest-selling shop items ranked by units sold:'
      })}`,
      rows: ranked.map((r, i) => ({
        label: `${i + 1}. ${r.name}`,
        value: `${r.qty} sold${r.revenue > 0 ? ` · ${fmtPkr(r.revenue)}` : ''}`,
        emphasis: i === 0 ? 'positive' : 'neutral'
      })),
      actionView: safeAction('dashboard'),
      actionLabel: pickTri(mode, { ur: 'انوینٹری ڈیش بورڈ کھولیں ←', roman_ur: 'Inventory Dashboard Kholein →', en: 'Open Inventory Dashboard →' }),
      verifiedLabel
    };
  }

  // 2B. Highest Profit / Margin Items (Owner-only RBAC)
  if (
    /\b(top\s*profit\w*|highest\s*margin|best\s*margin|most\s*profitable|zyada\s*munafa|zyada\s*bachat|sab\s*se\s*zyada\s*(?:munafa|bachat|profit))\b|سب\s*سے\s*زیادہ\s*(?:منافع|بچت)/i.test(
      combined
    )
  ) {
    if (!unlocked.stock || !isOwner) return null;

    const scored = data.bottleItems
      .filter(i => Number(i.unit_price) > 0 && Number(i.purchase_rate) > 0)
      .map(i => {
        const sale = Number(i.unit_price) || 0;
        const cost = Number(i.purchase_rate) || 0;
        const profit = sale - cost;
        const pct = sale > 0 ? Math.round((profit / sale) * 1000) / 10 : 0;
        return { name: i.item_name, profit, pct, sale };
      })
      .sort((a, b) => b.pct - a.pct || b.profit - a.profit)
      .slice(0, 6);

    if (scored.length === 0) {
      return {
        intent: 'bi_top_margin',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'سب سے زیادہ منافع والے آئٹمز', roman_ur: 'Top Profit Margin Items', en: 'Highest Margin Items' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: 'آئٹمز کی خرید قیمت (Purchase Rate) درج کریں تاکہ AI بوٹ سب سے زیادہ منافع والے آئٹمز نکال سکے۔',
          roman_ur: 'Items ka Purchase Rate darj karein taake AI Bot sab se zyada munafa dene walay items calculate kar sake.',
          en: 'Add Purchase Rates to your catalog items so I can rank your highest-margin products.'
        })}`,
        actionView: safeAction('items_price'),
        actionLabel: pickTri(mode, { ur: 'پرائس لسٹ کھولیں ←', roman_ur: 'Price List Kholein →', en: 'Open Items Price List →' }),
        verifiedLabel
      };
    }

    return {
      intent: 'bi_top_margin',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `سب سے زیادہ منافع دینے والے ${scored.length} آئٹمز`,
        roman_ur: `Sab se Zyada Munafa Dene Walay ${scored.length} Items`,
        en: `Top ${scored.length} Highest-Margin Items`
      }),
      body: `${greetingLead}${pickTri(mode, {
        ur: 'خرید اور فروخت کے فرق (Margin %) کے مطابق سرفہرست منافع بخش آئٹمز:',
        roman_ur: 'Purchase aur Sale farq (Margin %) ke mutabiq sab se zyada bachat dene walay items:',
        en: 'Highest-margin products based on your actual Sale − Purchase difference:'
      })}`,
      rows: scored.map((item, idx) => ({
        label: `${idx + 1}. ${item.name}`,
        value: `${fmtPkr(item.profit)}/u (${item.pct}%)`,
        emphasis: item.profit > 0 ? 'positive' : 'danger'
      })),
      actionView: safeAction('items_price'),
      actionLabel: pickTri(mode, { ur: 'پرائس لسٹ کھولیں ←', roman_ur: 'Price List Kholein →', en: 'Open Items Price List →' }),
      verifiedLabel
    };
  }

  // 2C. Dead Stock / Slow-Moving Items (No sales in last 30 days while stock > 0)
  if (
    /\b(dead\s*stock|slow\s*moving|nahi\s*bik\w*|na\s*bik\w*|not\s*sold|unsold\s*stock|30\s*din\s*se\s*nahi)\b|ڈیڈ\s*اسٹاک|نہ\s*بکنے\s*والے/i.test(
      combined
    )
  ) {
    if (!unlocked.stock) return null;

    const recentSoldItemIds = new Set<string>();
    const recentSoldNames = new Set<string>();
    for (const tx of data.stockTransactions) {
      const isSale = tx.movement_type === 'sale' || (tx.action_type === 'remove' && !tx.movement_type);
      if (!isSale) continue;
      const age = daysBetweenYmd((tx.created_at || '').slice(0, 10), data.todayDate);
      if (age <= 30) {
        if (tx.item_id) recentSoldItemIds.add(tx.item_id);
        if (tx.item_name) recentSoldNames.add(tx.item_name.toLowerCase().trim());
      }
    }

    const deadItems = data.bottleItems
      .filter(
        i =>
          (Number(i.total_stock) || 0) > 0 &&
          !recentSoldItemIds.has(i.id) &&
          !recentSoldNames.has((i.item_name || '').toLowerCase().trim())
      )
      .map(i => {
        const qty = Number(i.total_stock) || 0;
        const unitCost = Number(i.purchase_rate) || Number(i.unit_price) || 0;
        return { item: i, qty, tiedValue: qty * unitCost };
      })
      .sort((a, b) => b.tiedValue - a.tiedValue);

    const totalTiedValue = deadItems.reduce((s, x) => s + x.tiedValue, 0);

    if (deadItems.length === 0) {
      return {
        intent: 'bi_dead_stock',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'کوئی ڈیڈ اسٹاک نہیں', roman_ur: 'Koi Dead Stock Nahi', en: 'No Dead Stock Found' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: 'ماشاءاللہ! آپ کے تمام موجود اسٹاک آئٹمز گزشتہ 30 دنوں میں حرکت/سیل میں رہے ہیں۔',
          roman_ur: 'MashaAllah! Aap ke tamam stock items pichlay 30 din mein sell hue hain — koi dead stock nahi.',
          en: 'Great news — all stocked items have recorded sales in the last 30 days.'
        })}`,
        actionView: safeAction('bottle_stock'),
        actionLabel: pickTri(mode, { ur: 'اسٹاک کھولیں ←', roman_ur: 'Stock Kholein →', en: 'Open Stock →' }),
        verifiedLabel
      };
    }

    const rows: SmartAssistantRow[] = [
      {
        label: pickTri(mode, { ur: 'کل ڈیڈ اسٹاک آئٹمز', roman_ur: 'Kul Dead Stock Items', en: 'Total Slow/Dead Items' }),
        value: `${deadItems.length}${isOwner ? ` (${fmtPkr(totalTiedValue)})` : ''}`,
        emphasis: 'warning'
      },
      ...deadItems.slice(0, 6).map(d => ({
        label: d.item.item_name,
        value: `Stock ${d.qty}${isOwner ? ` · ${fmtPkr(d.tiedValue)}` : ''}`,
        emphasis: 'neutral' as const
      }))
    ];

    return {
      intent: 'bi_dead_stock',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `ڈیڈ اسٹاک / 30 دن سے نہ بکنے والے آئٹمز (${deadItems.length})`,
        roman_ur: `Dead Stock — 30 Din se Nahi Bikay (${deadItems.length})`,
        en: `Dead / Slow-Moving Stock (${deadItems.length})`
      }),
      body: `${greetingLead}${pickTri(mode, {
        ur: 'ان آئٹمز کا اسٹاک موجود ہے مگر گزشتہ 30 دنوں میں کوئی سیل درج نہیں ہوئی:',
        roman_ur: 'In items ka stock dukan mein pada hai magar pichlay 30 din mein koi sale record nahi hui:',
        en: 'Items currently in stock with zero recorded sales over the past 30 days:'
      })}`,
      rows,
      actionView: safeAction('bottle_stock'),
      actionLabel: pickTri(mode, { ur: 'اسٹاک مینجمنٹ کھولیں ←', roman_ur: 'Stock Kholein →', en: 'Open Stock Inventory →' }),
      verifiedLabel
    };
  }

  // 2D. Oldest Overdue Udhar / Payables (Aging Analysis)
  if (
    /\b(overdue|purana\s*udhar|puranay?\s*udhar|oldest\s*(?:udhar|khata|pending|debt|payable|bill)|30\s*din\s*se\s*puran|aging\s*report|sab\s*se\s*purana\s*(?:udhar|baqaya|khata))\b|سب\s*سے\s*پرانا\s*ادھار|پرانا\s*ادھار/i.test(
      combined
    )
  ) {
    const wantsWholesaler = /\b(wholesaler|dealer|supplier|payable)\b|ہول\s*سیلر/i.test(combined);
    if (wantsWholesaler && !unlocked.wholesaler) return null;
    if (!wantsWholesaler && !unlocked.customer) return null;

    const sourceBills: Array<CustomerBill | WholesalerBill> = wantsWholesaler
      ? data.wholesalerBills
      : data.customerBills;

    const aged = sourceBills
      .filter(b => getBillRem(b) > 0)
      .map(b => ({
        bill: b,
        rem: getBillRem(b),
        daysOld: daysBetweenYmd(b.created_date || data.todayDate, data.todayDate)
      }))
      .sort((a, b) => b.daysOld - a.daysOld || b.rem - a.rem);

    if (aged.length === 0) {
      return {
        intent: 'bi_overdue_aging',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'کوئی پرانا بقایا نہیں', roman_ur: 'Koi Purana Baqaya Nahi', en: 'No Overdue Balances' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: 'اس وقت کوئی پرانا بقایا یا ادھار موجود نہیں ہے۔',
          roman_ur: 'Is waqt koi purana baqaya ya overdue udhar maujood nahi hai.',
          en: 'All accounts are currently clear — zero overdue bills.'
        })}`,
        actionView: safeAction(wantsWholesaler ? 'wholesaler' : 'customer'),
        actionLabel: wantsWholesaler
          ? pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' })
          : pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
        verifiedLabel
      };
    }

    const over30Count = aged.filter(a => a.daysOld >= 30).length;
    const rows: SmartAssistantRow[] = [
      {
        label: pickTri(mode, { ur: '30+ دن پرانے بل', roman_ur: '30+ Din Purane Bills', en: '30+ Days Overdue' }),
        value: `${over30Count} / ${aged.length}`,
        emphasis: over30Count > 0 ? 'danger' : 'warning'
      },
      ...aged.slice(0, 6).map(entry => ({
        label: `${entry.bill.customer_name} (${entry.daysOld}d)`,
        value: fmtPkr(entry.rem),
        emphasis: (entry.daysOld >= 30 ? 'danger' : 'warning') as 'danger' | 'warning'
      }))
    ];

    return {
      intent: 'bi_overdue_aging',
      langMode: mode,
      usesRecords: true,
      title: wantsWholesaler
        ? pickTri(mode, { ur: 'سب سے پرانے ہول سیلر بقایاجات', roman_ur: 'Sab se Purane Wholesaler Baqaya', en: 'Oldest Overdue Wholesaler Payables' })
        : pickTri(mode, { ur: 'سب سے پرانا کسٹمر ادھار (Overdue)', roman_ur: 'Sab se Purana Customer Udhar (Overdue)', en: 'Oldest Overdue Customer Khata' }),
      body: `${greetingLead}${pickTri(mode, {
        ur: 'تاریخ کے لحاظ سے سب سے پرانے باقی بل (دنوں کی تعداد کے ساتھ):',
        roman_ur: 'Tareekh ke hisab se sab se purane baqi bills (kitne din guzar chukay hain):',
        en: 'Oldest pending bills ranked by days overdue:'
      })}`,
      rows,
      actionView: safeAction(wantsWholesaler ? 'wholesaler' : 'customer'),
      actionLabel: wantsWholesaler
        ? pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' })
        : pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
      verifiedLabel
    };
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Feature 3: Smart Reorder / Purchase List Generator + WhatsApp Order Slip   */
/* -------------------------------------------------------------------------- */

export function tryBuildSmartReorderReply(params: {
  query: string;
  rawQuery: string;
  data: ResolvedOfflineShopData;
  mode: AssistantLangMode;
  isOwner: boolean;
  greetingLead: string;
  verifiedLabel: string;
  safeAction: (view: SafeGuideActionView) => SafeGuideActionView | undefined;
  stockUnlocked: boolean;
}): SmartAssistantReply | null {
  const { query, rawQuery, data, mode, isOwner, greetingLead, verifiedLabel, safeAction, stockUnlocked } = params;
  const combined = normalizeDigitsAscii(`${rawQuery} ${query}`).toLowerCase();

  const wantsReorder =
    /\b(reorder|re-order|purchase\s*list|order\s*list|saman\s*mangwana|saaman\s*mangwana|kya\s*mangwana|kia\s*mangwana|kya\s*order\s*kar|restock|khatam\s*hone\s*wala\s*saman|supplier\s*order)\b|سامان\s*منگوانا|آرڈر\s*لسٹ|خریداری\s*لسٹ/i.test(
      combined
    );

  if (!wantsReorder || !stockUnlocked) return null;

  const lowItems = data.bottleItems
    .filter(i => {
      const stock = Number(i.total_stock) || 0;
      const min = Number(i.min_stock) || 5;
      return stock <= min;
    })
    .map(i => {
      const stock = Math.max(0, Number(i.total_stock) || 0);
      const min = Math.max(1, Number(i.min_stock) || 5);
      const suggestedOrder = Math.max(5, min * 3 - stock);
      const estCost = (Number(i.purchase_rate) || 0) * suggestedOrder;
      return {
        item: i,
        supplier: (i.supplier_name || '').trim() || 'General Supplier',
        stock,
        suggestedOrder,
        estCost
      };
    })
    .sort((a, b) => a.stock - b.stock || a.supplier.localeCompare(b.supplier));

  if (lowItems.length === 0) {
    return {
      intent: 'smart_reorder_list',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, { ur: 'اسٹاک مکمل ہے — ری آرڈر کی ضرورت نہیں', roman_ur: 'Stock Mukammal Hai — Koi Reorder Nahi', en: 'Stock Healthy — No Reorder Needed' }),
      body: `${greetingLead}${pickTri(mode, {
        ur: 'اس وقت کوئی آئٹم کم اسٹاک یا ختم نہیں ہے۔ تمام آئٹمز محفوظ حد سے اوپر ہیں۔',
        roman_ur: 'Is waqt koi item low-stock ya khatam nahi hai. Tamam items safe limit se upar hain.',
        en: 'All tracked items are currently above their minimum stock threshold.'
      })}`,
      actionView: safeAction('bottle_stock'),
      actionLabel: pickTri(mode, { ur: 'اسٹاک کھولیں ←', roman_ur: 'Stock Kholein →', en: 'Open Stock →' }),
      verifiedLabel
    };
  }

  // Group by Supplier for crisp WhatsApp order message
  const bySupplier = new Map<string, typeof lowItems>();
  for (const entry of lowItems) {
    const arr = bySupplier.get(entry.supplier) || [];
    arr.push(entry);
    bySupplier.set(entry.supplier, arr);
  }

  const totalEstCost = lowItems.reduce((s, x) => s + x.estCost, 0);
  const rows: SmartAssistantRow[] = [
    {
      label: pickTri(mode, { ur: 'منگوانے والے آئٹمز / سپلائرز', roman_ur: 'Reorder Items / Suppliers', en: 'Items to Reorder / Suppliers' }),
      value: `${lowItems.length} items · ${bySupplier.size} supplier(s)`,
      emphasis: 'warning'
    },
    ...(isOwner && totalEstCost > 0
      ? [
          {
            label: pickTri(mode, { ur: 'اندازاً خریداری لاگت', roman_ur: 'Andazan Purchase Cost', en: 'Est. Purchase Cost' }),
            value: fmtPkr(totalEstCost),
            emphasis: 'neutral' as const
          }
        ]
      : []),
    ...lowItems.slice(0, 7).map(entry => ({
      label: `${entry.item.item_name} (${entry.supplier})`,
      value: `Stock ${entry.stock} → Order +${entry.suggestedOrder}${entry.item.unit ? ` ${entry.item.unit}` : ''}`,
      emphasis: (entry.stock <= 0 ? 'danger' : 'warning') as 'danger' | 'warning'
    }))
  ];

  // Build ready-to-send WhatsApp Purchase Order text
  const lines: string[] = [
    pickTri(mode, {
      ur: `السلام علیکم، ${data.shopName} — سامان آرڈر لسٹ (${data.todayDate}):`,
      roman_ur: `Assalam-o-Alaikum, ${data.shopName} — Saman Order List (${data.todayDate}):`,
      en: `Assalam-o-Alaikum, ${data.shopName} — Purchase Order List (${data.todayDate}):`
    })
  ];

  for (const [sup, supItems] of bySupplier.entries()) {
    lines.push(`\n*${sup}*`);
    supItems.slice(0, 12).forEach((entry, i) => {
      const unitStr = entry.item.unit ? ` ${entry.item.unit}` : '';
      lines.push(`${i + 1}. ${entry.item.item_name} — Qty: ${entry.suggestedOrder}${unitStr} (Left: ${entry.stock})`);
    });
  }
  lines.push(
    pickTri(mode, {
      ur: '\nبراہِ کرم جلد فراہمی کنفرم کر دیں۔ شکریہ!',
      roman_ur: '\nBarah-e-karam jald supply confirm kar dein. Shukriya!',
      en: '\nPlease confirm availability and delivery. Thank you!'
    })
  );

  const orderMessage = lines.join('\n');
  const whatsappReminder: SmartAssistantWhatsAppReminder = {
    partyName: 'Supplier Order List',
    accountType: 'wholesaler',
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(orderMessage)}`,
    messageText: orderMessage
  };

  return {
    intent: 'smart_reorder_list',
    langMode: mode,
    usesRecords: true,
    title: pickTri(mode, {
      ur: `آج کی خریداری / ری آرڈر لسٹ (${lowItems.length} آئٹمز)`,
      roman_ur: `Aaj ki Reorder / Saman List (${lowItems.length} Items)`,
      en: `Smart Reorder List (${lowItems.length} Items)`
    }),
    body: `${greetingLead}${pickTri(mode, {
      ur: 'کم یا ختم اسٹاک والے آئٹمز سپلائر کے حساب سے تیار کر دیے گئے ہیں—نیچے سے واٹس ایپ آرڈر کاپی یا بھیجیں:',
      roman_ur: 'Kam ya khatam stock items supplier ke hisab se group kar diye gaye hain — neeche se WhatsApp order list copy ya send karein:',
      en: 'Low and out-of-stock items grouped by supplier with suggested order quantities — copy or share directly on WhatsApp:'
    })}`,
    rows,
    whatsappReminder,
    actionView: safeAction('bottle_stock'),
    actionLabel: pickTri(mode, { ur: 'اسٹاک کھولیں ←', roman_ur: 'Stock Kholein →', en: 'Open Stock Inventory →' }),
    verifiedLabel
  };
}

/* -------------------------------------------------------------------------- */
/* Feature 4: Confirmed Customer Recovery & Wholesaler Payment Quick-Actions  */
/* -------------------------------------------------------------------------- */

export function tryBuildPaymentActionProposal(params: {
  rawQuery: string;
  query: string;
  data: ResolvedOfflineShopData;
  lastViewedAccount?: SmartAssistantAccountChoice;
  mode: AssistantLangMode;
  greetingLead: string;
  verifiedLabel: string;
  unlocked: {
    customer: boolean;
    wholesaler: boolean;
  };
}): SmartAssistantReply | null {
  const { rawQuery, query, data, lastViewedAccount, mode, greetingLead, verifiedLabel, unlocked } = params;
  const norm = normalizeDigitsAscii(rawQuery).trim();
  const lower = `${norm} ${query}`.toLowerCase();

  // Do NOT trigger on "how to", "kitna", "show", "reminder", "kharcha"
  if (
    /\b(kaise|kesay|how\s+to|tareeqa|kitna|kitne|show|dikhao|batao|reminder|remind|kharcha|expense)\b|کیسے|کتنا|دکھائیں|ریمائنڈر|خرچہ/i.test(
      lower
    )
  ) {
    return null;
  }

  const wantsRecovery =
    /\b(wasool|vasool|receive|received|jama|recover|recovery)\b|وصول|جمع/i.test(lower) &&
    /\b(kar\s*do|kar\s*dein|karo|kr\s*do|kardo|log|add|save|enter|receive|received|jama|wasool)\b|کر\s*دو|کر\s*دیں|وصول|جمع/i.test(
      lower
    );

  const wantsWholesalerPay =
    /\b(pay|paid|ada|adaiygi|payment\s+kar|paise\s+de\s*do|de\s*do|day\s*do|dene)\b|ادائیگی|ادا\s*کر|پے\s*کر/i.test(
      lower
    ) &&
    /\b(kar\s*do|kar\s*dein|karo|kr\s*do|kardo|pay|paid|ada|de\s*do|day\s*do|log|add|save)\b|کر\s*دو|کر\s*دیں|ادا/i.test(
      lower
    );

  if (!wantsRecovery && !wantsWholesalerPay) return null;

  // Must contain a positive numeric amount
  const amountMatch = norm.match(/\b(\d{1,7}(?:\.\d{1,2})?)\b/);
  const numericAmount = amountMatch ? Number(amountMatch[1]) : 0;
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return null;

  const isRecovery = wantsRecovery && !wantsWholesalerPay;
  const targetLedger: 'customer' | 'wholesaler' = isRecovery ? 'customer' : 'wholesaler';
  if (targetLedger === 'customer' && !unlocked.customer) return null;
  if (targetLedger === 'wholesaler' && !unlocked.wholesaler) return null;

  // Extract party name OR fallback to lastViewedAccount when pronoun is used ("is se 1000 wasool kar do", "isko 1500 pay kar do")
  const hasPronoun = /\b(is\s*se|isse|isko|is\s*ko|us\s*se|usse|usko|us\s*ko|un\s*se|unko|in\s*se|inko|them|him|her|same)\b|اس\s*سے|اس\s*کو|ان\s*کو/i.test(
    lower
  );

  const strippedParty = norm
    .toLowerCase()
    .replace(
      /\b(please|plz|yaar|rs\.?|pkr|rupees?|rupay|rupaiy|wasool|vasool|receive|received|from|to|jama|recover|recovery|pay|paid|ada|adaiygi|payment|paise|paisay|kar\s*do|kar\s*dein|kardo|kr\s*do|karo|de\s*do|day\s*do|log|add|save|enter|customer|wholesaler|dealer|supplier|khata|udhar|bill|se|say|ko|ka|ki|ke|mein|main|is|us|un|in|کو|سے|کا|کی|وصول|جمع|ادا|ادائیگی|کر\s*دو|کر\s*دیں)\b/gi,
      ' '
    )
    .replace(/\b\d{1,7}(?:\.\d{1,2})?\b/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let searchName = strippedParty;
  if (searchName.length < 2 && hasPronoun && lastViewedAccount && lastViewedAccount.accountType === targetLedger) {
    searchName = lastViewedAccount.displayName;
  }
  if (searchName.length < 2) return null;

  // Find distinct pending accounts matching searchName in target ledger
  const billsPool: Array<CustomerBill | WholesalerBill> =
    targetLedger === 'customer' ? data.customerBills : data.wholesalerBills;

  const grouped = new Map<string, { displayName: string; bills: Array<CustomerBill | WholesalerBill>; totalRem: number }>();
  for (const bill of billsPool) {
    const rem = getBillRem(bill);
    if (rem <= 0) continue;
    const cleanName = (bill.customer_name || '').trim();
    if (!cleanName || !fuzzyTextMatch(cleanName, searchName)) continue;
    const key = cleanName.toLowerCase().replace(/\s+/g, ' ');
    const prev = grouped.get(key);
    if (!prev) {
      grouped.set(key, { displayName: cleanName, bills: [bill], totalRem: rem });
    } else {
      prev.bills.push(bill);
      prev.totalRem += rem;
    }
  }

  const matchedGroups = Array.from(grouped.values()).sort((a, b) => b.totalRem - a.totalRem);

  if (matchedGroups.length === 0) {
    return {
      intent: 'quick_action_payment_not_found',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: 'باقی بل نہیں ملا',
        roman_ur: 'Pending Account Nahi Mila',
        en: 'No Pending Balance Found'
      }),
      body: `${greetingLead}${pickTri(mode, {
        ur: `"${searchName}" کے نام پر ${targetLedger === 'wholesaler' ? 'ہول سیلر' : 'کسٹمر'} کھاتہ میں کوئی باقی رقم نہیں ملی۔ براہ کرم درست نام چیک کریں۔`,
        roman_ur: `"${searchName}" ke naam par ${targetLedger === 'wholesaler' ? 'Wholesaler' : 'Customer'} khata mein koi pending balance nahi mila. Durust naam check karein.`,
        en: `No pending ${targetLedger} balance was found matching "${searchName}". Please verify the account name.`
      })}`,
      verifiedLabel
    };
  }

  if (matchedGroups.length > 1) {
    // Safety: NEVER guess when multiple pending accounts match! Ask user to specify exact full name.
    return {
      intent: 'quick_action_payment_ambiguous',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: 'ایک سے زیادہ اکاؤنٹس ملے — پورا نام لکھیں',
        roman_ur: 'Ek se Zyada Pending Accounts Milay — Poora Naam Likhein',
        en: 'Multiple Pending Accounts Matched'
      }),
      body: `${greetingLead}${pickTri(mode, {
        ur: `"${searchName}" سے ملتے جلتے ${matchedGroups.length} باقی اکاؤنٹس ملے۔ حفاظت کے لیے براہ کرم پورا نام لکھ کر دوبارہ کمانڈ دیں:`,
        roman_ur: `"${searchName}" ke ${matchedGroups.length} pending accounts milay. Hifazat ke liye poora naam likh kar dubara batayein:`,
        en: `Found ${matchedGroups.length} pending accounts matching "${searchName}". For safety, please repeat the command using the exact full name:`
      })}`,
      rows: matchedGroups.slice(0, 6).map((g, idx) => ({
        label: `${idx + 1}. ${g.displayName}`,
        value: fmtPkr(g.totalRem),
        emphasis: targetLedger === 'wholesaler' ? 'warning' : 'danger'
      })),
      verifiedLabel
    };
  }

  // Exact single pending party matched! Allocate payment across oldest pending bills first (FIFO)
  const target = matchedGroups[0];
  const appliedAmount = Math.min(numericAmount, target.totalRem);
  const capped = numericAmount > target.totalRem;
  const oldestFirst = [...target.bills].sort((a, b) =>
    (a.created_date || '').localeCompare(b.created_date || '')
  );

  let leftToAllocate = appliedAmount;
  const allocations: SmartAssistantBillAllocation[] = [];
  for (const bill of oldestFirst) {
    if (leftToAllocate <= 0) break;
    const rem = getBillRem(bill);
    if (rem <= 0) continue;
    const take = Math.min(rem, leftToAllocate);
    allocations.push({
      billId: bill.id,
      amount: take,
      invoiceNumber: bill.invoice_number
    });
    leftToAllocate -= take;
  }

  const newBalance = Math.max(0, target.totalRem - appliedAmount);
  const pendingAction: SmartAssistantPendingPaymentAction = {
    kind: targetLedger === 'customer' ? 'customer_recovery' : 'wholesaler_payment',
    partyName: target.displayName,
    totalAmount: appliedAmount,
    previousBalance: target.totalRem,
    newBalance,
    allocations
  };

  return {
    intent: targetLedger === 'customer' ? 'quick_action_customer_recovery' : 'quick_action_wholesaler_payment',
    langMode: mode,
    usesRecords: true,
    title:
      targetLedger === 'customer'
        ? pickTri(mode, {
            ur: `ادھار وصولی کی تصدیق: ${target.displayName}`,
            roman_ur: `Udhar Wasooli Confirm Karein: ${target.displayName}`,
            en: `Confirm Customer Recovery: ${target.displayName}`
          })
        : pickTri(mode, {
            ur: `ہول سیلر ادائیگی کی تصدیق: ${target.displayName}`,
            roman_ur: `Wholesaler Payment Confirm Karein: ${target.displayName}`,
            en: `Confirm Wholesaler Payment: ${target.displayName}`
          }),
    body: `${greetingLead}${
      capped
        ? pickTri(mode, {
            ur: `کل بقایا ${fmtPkr(target.totalRem)} ہے، اس لیے رقم ${fmtPkr(appliedAmount)} تک محدود کی گئی ہے۔ کھاتہ اور کیش بک اپ ڈیٹ کرنے کے لیے "Confirm & Save" دبائیں:`,
            roman_ur: `Kul baqaya ${fmtPkr(target.totalRem)} hai, is liye raqam ${fmtPkr(appliedAmount)} set ki gayi hai. Khata aur Cash Book update karne ke liye "Confirm & Save" dabayein:`,
            en: `Amount was capped to the exact remaining balance (${fmtPkr(appliedAmount)}). Tap "Confirm & Save" to update both the Ledger and Cash Book:`
          })
        : pickTri(mode, {
            ur: 'تفصیل چیک کر لیں۔ "Confirm & Save" دباتے ہی کھاتہ اور روزانہ کیش بک دونوں اپ ڈیٹ ہو جائیں گے:',
            roman_ur: 'Tafseel check kar lein. "Confirm & Save" dabate hi Khata aur Daily Cash Book dono update ho jayenge:',
            en: 'Review the details below. Tapping "Confirm & Save" updates both the Ledger and Daily Cash Book:'
          })
    }`,
    rows: [
      {
        label: pickTri(mode, { ur: 'اکاؤنٹ', roman_ur: 'Party Name', en: 'Account' }),
        value: `${target.displayName} (${targetLedger === 'wholesaler' ? 'Wholesaler' : 'Customer'})`
      },
      {
        label:
          targetLedger === 'customer'
            ? pickTri(mode, { ur: 'وصولی رقم', roman_ur: 'Wasooli Raqam', en: 'Amount to Receive' })
            : pickTri(mode, { ur: 'ادائیگی رقم', roman_ur: 'Adaiygi Raqam', en: 'Amount to Pay' }),
        value: fmtPkr(appliedAmount),
        emphasis: 'positive'
      },
      {
        label: pickTri(mode, { ur: 'پہلے کا بقایا → نیا بقایا', roman_ur: 'Pehla Balance → Naya Balance', en: 'Previous → New Balance' }),
        value: `${fmtPkr(target.totalRem)} → ${fmtPkr(newBalance)}`,
        emphasis: newBalance === 0 ? 'positive' : 'warning'
      },
      {
        label: pickTri(mode, { ur: 'متاثرہ بل', roman_ur: 'Bills Updated', en: 'Bills Applied' }),
        value: String(allocations.length)
      }
    ],
    pendingAction,
    verifiedLabel
  };
}
