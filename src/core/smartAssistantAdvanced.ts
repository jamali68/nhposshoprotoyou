/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  BackCashTransaction,
  BottleItem,
  CustomerBill,
  DailyTransaction,
  EasyloadRecord,
  ShopReminder,
  StockTransaction,
  WholesalerBill
} from '../types/pos';
import type { SafeGuideActionView } from '../guide/types';
import { computeInventoryDashboardMetrics } from './inventoryDashboardEngine';
import { AssistantLangMode, pickTri } from './smartAssistantDictionary';
import type {
  SmartAssistantAccountChoice,
  SmartAssistantReply,
  SmartAssistantRow
} from './localSmartAssistant';
import type { SmartAssistantPendingPaymentAction } from './smartAssistantPro';

/* -------------------------------------------------------------------------- */
/* Types for Advanced Offline AI Bot Features                                 */
/* -------------------------------------------------------------------------- */

export interface SmartAssistantWhatsAppReminder {
  partyName: string;
  accountType: 'customer' | 'wholesaler';
  phone?: string;
  whatsappUrl?: string;
  messageText: string;
}

export interface SmartAssistantPendingExpenseAction {
  kind: 'add_expense';
  amount: number;
  expenseType: string;
  note: string;
  accountCategory: 'shop_cash' | 'back_cash';
  entryDate: string; // YYYY-MM-DD
}

export interface SmartAssistantPendingReminderAction {
  kind: 'add_reminder';
  message: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime12h: string; // e.g. "10:00 AM"
  scheduledAtMs: number;
}

export interface SmartAssistantPendingSuperAdminPackageAction {
  kind: 'sa_update_package';
  shopId: string;
  shopName: string;
  ownerName: string;
  targetPackage: 'free' | 'basic' | 'pro';
  durationPreset: string;
  durationLabel: string;
  activatedAt: string;
  expiresAt: string;
}

export interface SmartAssistantPendingSuperAdminStatusAction {
  kind: 'sa_set_shop_status';
  shopId: string;
  shopName: string;
  ownerName: string;
  nextActive: boolean;
}

export type SmartAssistantPendingAction =
  | SmartAssistantPendingExpenseAction
  | SmartAssistantPendingReminderAction
  | SmartAssistantPendingPaymentAction
  | SmartAssistantPendingSuperAdminPackageAction
  | SmartAssistantPendingSuperAdminStatusAction;

export interface SmartAssistantAutocompleteSuggestion {
  id: string;
  label: string;
  sublabel: string;
  query: string;
  badge: 'Customer' | 'Wholesaler' | 'Item' | 'Quick';
  badgeTone: 'sky' | 'amber' | 'emerald' | 'slate';
}

export interface ResolvedOfflineShopData {
  shopId: string;
  shopName: string;
  todayDate: string;
  yesterdayDate: string;
  monthPrefix: string;
  dailyTransactions: DailyTransaction[];
  backCashTransactions: BackCashTransaction[];
  customerBills: CustomerBill[];
  wholesalerBills: WholesalerBill[];
  easyloadRecords: EasyloadRecord[];
  bottleItems: BottleItem[];
  stockTransactions: StockTransaction[];
  reminders: ShopReminder[];
}

/* -------------------------------------------------------------------------- */
/* Helpers: Digits, Currency, Dates, Phone Normalization & Fuzzy Matching     */
/* -------------------------------------------------------------------------- */

export function normalizeDigitsAscii(input: string): string {
  return (input || '')
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660));
}

function fmtPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDate(base: Date, daysDelta: number): Date {
  const copy = new Date(base.getTime());
  copy.setDate(copy.getDate() + daysDelta);
  return copy;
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

function getBillSettled(bill: CustomerBill | WholesalerBill): number {
  const total = Math.max(0, Number(bill.total_bill) || 0);
  const rem = getBillRem(bill);
  const rawSettled =
    'total_paid' in bill
      ? Number(bill.total_paid)
      : Number((bill as CustomerBill).total_received);
  if (Number.isFinite(rawSettled) && rawSettled > 0) {
    return Math.max(0, rawSettled);
  }
  return Math.max(0, total - rem);
}

export function levenshteinDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;

  // Quick length pruning
  if (Math.abs(s.length - t.length) > 3) return Math.abs(s.length - t.length);

  const prev = new Array<number>(t.length + 1);
  const curr = new Array<number>(t.length + 1);
  for (let j = 0; j <= t.length; j++) prev[j] = j;

  for (let i = 1; i <= s.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j++) prev[j] = curr[j];
  }
  return prev[t.length];
}

/**
 * Smart offline fuzzy text match:
 * - Handles exact/substring matches
 * - Handles spaceless matches ("alirza" -> "ali raza traders")
 * - Handles token-level 1–2 edit typos ("suger" -> "sugar", "ali rza" -> "ali raza")
 */
export function fuzzyTextMatch(targetText: string, searchTerm: string): boolean {
  const target = (targetText || '').toLowerCase().trim().replace(/\s+/g, ' ');
  const query = (searchTerm || '').toLowerCase().trim().replace(/\s+/g, ' ');
  if (!target || !query || query.length < 2) return false;

  if (target.includes(query)) return true;

  const targetCompact = target.replace(/\s+/g, '');
  const queryCompact = query.replace(/\s+/g, '');
  if (queryCompact.length >= 4 && targetCompact.includes(queryCompact)) return true;

  // Allow 1-2 character typo against compact prefix/slice (e.g. "alirza" vs "aliraza")
  if (queryCompact.length >= 5) {
    const maxDist = queryCompact.length >= 7 ? 2 : 1;
    const prefixSlice = targetCompact.slice(0, queryCompact.length + 1);
    if (levenshteinDistance(queryCompact, prefixSlice) <= maxDist) return true;
    const exactLenSlice = targetCompact.slice(0, queryCompact.length);
    if (levenshteinDistance(queryCompact, exactLenSlice) <= maxDist) return true;
  }

  // Token-by-token fuzzy matching: every query token must match at least one target word
  const queryTokens = query.split(/\s+/).filter(Boolean);
  const targetTokens = target.split(/\s+/).filter(Boolean);
  if (queryTokens.length > 0 && targetTokens.length > 0) {
    const allTokensMatch = queryTokens.every(qTok => {
      if (qTok.length < 2) return target.includes(qTok);
      const allowedDist = qTok.length >= 6 ? 2 : qTok.length >= 4 ? 1 : 0;
      return targetTokens.some(tTok => {
        if (tTok.includes(qTok) || qTok.includes(tTok)) return true;
        if (allowedDist === 0) return false;
        return levenshteinDistance(qTok, tTok) <= allowedDist;
      });
    });
    if (allTokensMatch) return true;
  }

  return false;
}

export function normalizePhoneForWhatsApp(rawPhone?: string): string | undefined {
  if (!rawPhone) return undefined;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 10) return undefined;
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('03') && digits.length === 11) return `92${digits.slice(1)}`;
  if (digits.startsWith('3') && digits.length === 10) return `92${digits}`;
  return digits;
}

/* -------------------------------------------------------------------------- */
/* Feature 1: Instant WhatsApp Reminder & Payment Slip Generator              */
/* -------------------------------------------------------------------------- */

export function buildWhatsAppReminderPayload(params: {
  partyName: string;
  accountType: 'customer' | 'wholesaler';
  remainingBalance: number;
  totalBilled: number;
  totalSettled: number;
  pendingBillsCount: number;
  phone?: string;
  shopName?: string;
  mode: AssistantLangMode;
}): SmartAssistantWhatsAppReminder {
  const {
    partyName,
    accountType,
    remainingBalance,
    totalBilled,
    totalSettled,
    pendingBillsCount,
    phone,
    shopName,
    mode
  } = params;
  const shopLabel = (shopName || 'NH POS Shop').trim();
  const isWholesaler = accountType === 'wholesaler';

  let messageText: string;
  if (isWholesaler) {
    messageText =
      remainingBalance > 0
        ? pickTri(mode, {
            ur: `السلام علیکم ${partyName}،\n${shopLabel} کی طرف سے کھاتہ اپ ڈیٹ:\n• باقی واجب الادا رقم: ${fmtPkr(remainingBalance)}\n• باقی بل: ${pendingBillsCount}\n• کل بلنگ: ${fmtPkr(totalBilled)} | ادا شدہ: ${fmtPkr(totalSettled)}\nان شاء اللہ جلد ادائیگی کر دی جائے گی۔ شکریہ!`,
            roman_ur: `Assalam-o-Alaikum ${partyName},\n${shopLabel} ki taraf se khata update:\n• Baqi Payable Raqam: ${fmtPkr(remainingBalance)}\n• Pending Bills: ${pendingBillsCount}\n• Kul Billing: ${fmtPkr(totalBilled)} | Paid: ${fmtPkr(totalSettled)}\nInshaAllah jald adaiygi kar di jaye gi. Shukriya!`,
            en: `Assalam-o-Alaikum ${partyName},\nAccount update from ${shopLabel}:\n• Remaining Payable: ${fmtPkr(remainingBalance)}\n• Pending Bills: ${pendingBillsCount}\n• Total Billed: ${fmtPkr(totalBilled)} | Paid: ${fmtPkr(totalSettled)}\nPayment will be settled soon. Thank you!`
          })
        : pickTri(mode, {
            ur: `السلام علیکم ${partyName}،\n${shopLabel} کے ساتھ آپ کا ہول سیلر کھاتہ اس وقت بالکل کلیئر (Rs. 0) ہے۔ کل بلنگ: ${fmtPkr(totalBilled)}۔ شکریہ!`,
            roman_ur: `Assalam-o-Alaikum ${partyName},\n${shopLabel} ke sath aap ka wholesaler khata is waqt bilkul clear (Rs. 0) hai. Kul Billing: ${fmtPkr(totalBilled)}. Shukriya!`,
            en: `Assalam-o-Alaikum ${partyName},\nYour wholesaler ledger with ${shopLabel} is completely clear (Rs. 0). Total Billed: ${fmtPkr(totalBilled)}. Thank you!`
          });
  } else {
    messageText =
      remainingBalance > 0
        ? pickTri(mode, {
            ur: `السلام علیکم ${partyName}،\n${shopLabel} کی طرف سے ادھار کھاتہ ریمائنڈر:\n• باقی ادھار رقم: ${fmtPkr(remainingBalance)}\n• باقی بل: ${pendingBillsCount}\n• کل بلنگ: ${fmtPkr(totalBilled)} | وصول شدہ: ${fmtPkr(totalSettled)}\nبراہِ کرم اپنی سہولت کے مطابق بقایا رقم جمع کروا دیں۔ شکریہ!`,
            roman_ur: `Assalam-o-Alaikum ${partyName},\n${shopLabel} ki taraf se udhar khata reminder:\n• Baqi Udhar Raqam: ${fmtPkr(remainingBalance)}\n• Pending Bills: ${pendingBillsCount}\n• Kul Billing: ${fmtPkr(totalBilled)} | Wasool: ${fmtPkr(totalSettled)}\nBarah-e-karam apni sahulat ke mutabiq baqaya raqam jama karwa dein. Shukriya!`,
            en: `Assalam-o-Alaikum ${partyName},\nPolite khata reminder from ${shopLabel}:\n• Remaining Balance: ${fmtPkr(remainingBalance)}\n• Pending Bills: ${pendingBillsCount}\n• Total Billed: ${fmtPkr(totalBilled)} | Received: ${fmtPkr(totalSettled)}\nKindly arrange payment at your convenience. Thank you!`
          })
        : pickTri(mode, {
            ur: `السلام علیکم ${partyName}،\n${shopLabel} میں آپ کا کھاتہ اس وقت بالکل کلیئر (Rs. 0) ہے۔ خریداری کا شکریہ!`,
            roman_ur: `Assalam-o-Alaikum ${partyName},\n${shopLabel} mein aap ka khata is waqt bilkul clear (Rs. 0) hai. Khareedari ka shukriya!`,
            en: `Assalam-o-Alaikum ${partyName},\nYour khata balance with ${shopLabel} is clear (Rs. 0). Thank you for shopping with us!`
          });
  }

  const normalizedPhone = normalizePhoneForWhatsApp(phone);
  const whatsappUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(messageText)}`
    : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

  return {
    partyName,
    accountType,
    phone,
    whatsappUrl,
    messageText
  };
}

/* -------------------------------------------------------------------------- */
/* Feature 2: Smart Date & Range Comparison Engine                            */
/* -------------------------------------------------------------------------- */

function isExpenseDailyTx(tx: DailyTransaction): boolean {
  if (tx.type !== 'out') return false;
  if (tx.extra_fields?.is_expense === true) return true;
  if (tx.party_type === 'wholesaler' || tx.party_type === 'customer') return false;
  return /\b(expense|kharcha|bill|electricity|bijli|rent|kiraya|tea|chai|petrol|fuel|salary|tankhwah)\b|خرچہ|بجلی|کرایہ/i.test(
    tx.description || ''
  );
}

function isExpenseBackCashTx(tx: BackCashTransaction): boolean {
  return tx.type === 'out' && tx.extra_fields?.is_expense === true;
}

function summarizeDateRange(
  data: ResolvedOfflineShopData,
  startDate: string,
  endDate: string
): {
  sales: number;
  expenses: number;
  outflows: number;
  commission: number;
  netCashFlow: number;
  entriesCount: number;
} {
  const inRange = (d?: string) => Boolean(d && d >= startDate && d <= endDate);

  const daily = data.dailyTransactions.filter(t => inRange(t.transaction_date));
  const back = data.backCashTransactions.filter(t => inRange(t.transaction_date));
  const loads = data.easyloadRecords.filter(r => inRange(r.date_recorded));

  const sales = daily
    .filter(t => t.type === 'in' || t.type === 'bill_add' || t.type === 'payment')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const outflows = daily
    .filter(t => t.type === 'out')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const expenses =
    daily.filter(isExpenseDailyTx).reduce((s, t) => s + (Number(t.amount) || 0), 0) +
    back.filter(isExpenseBackCashTx).reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const commission =
    loads.reduce((s, r) => s + (Number(r.total_commission_earned) || 0), 0) +
    back
      .filter(t => t.type === 'commission')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);

  return {
    sales,
    expenses,
    outflows,
    commission,
    netCashFlow: sales - outflows,
    entriesCount: daily.length + back.filter(isExpenseBackCashTx).length
  };
}

function formatDeltaPct(current: number, previous: number): { text: string; emphasis: 'positive' | 'danger' | 'neutral' } {
  if (previous <= 0 && current <= 0) return { text: '0%', emphasis: 'neutral' };
  if (previous <= 0 && current > 0) return { text: '+100% ↑', emphasis: 'positive' };
  const pct = ((current - previous) / previous) * 100;
  const rounded = Math.round(pct * 10) / 10;
  if (rounded > 0) return { text: `+${rounded}% ↑`, emphasis: 'positive' };
  if (rounded < 0) return { text: `${rounded}% ↓`, emphasis: 'danger' };
  return { text: '0%', emphasis: 'neutral' };
}

export function tryBuildDateRangeComparisonReply(params: {
  query: string;
  rawQuery: string;
  data: ResolvedOfflineShopData;
  now: Date;
  mode: AssistantLangMode;
  isOwner: boolean;
  greetingLead: string;
  verifiedLabel: string;
  safeAction: (view: SafeGuideActionView) => SafeGuideActionView | undefined;
}): SmartAssistantReply | null {
  const { query, rawQuery, data, now, mode, isOwner, greetingLead, verifiedLabel, safeAction } = params;
  const norm = normalizeDigitsAscii(`${rawQuery} ${query}`).toLowerCase();

  // 1. Custom Explicit ISO Range: "2026-12-01 to 2026-12-15"
  const isoMatch = norm.match(/(\d{4}-\d{2}-\d{2})\s*(?:to|se|say|tak|-|تا|سے)\s*(\d{4}-\d{2}-\d{2})/i);
  // 2. Custom Day-of-Month Range: "1 se 15 tareekh", "1 to 15 sale", "5 se 20 tak ka kharcha"
  const dayRangeMatch: RegExpMatchArray | null = isoMatch
    ? null
    : norm.match(
        /\b(\d{1,2})\s*(?:se|say|to|tak|سے|تا)\s*(\d{1,2})\s*(?:tareekh|tarikh|date|din|tak|ki|ka|ke|sale|sales|kharcha|expense|expenses|hisab|report|summary|تاریخ)?\b/i
      );

  const isCustomRangeKeyword =
    Boolean(isoMatch) ||
    (Boolean(dayRangeMatch) &&
      /\b(tareekh|tarikh|date|sale|sales|kharcha|expense|expenses|hisab|report|summary|profit|bachat|munafa|cash)\b|تاریخ|سیل|خرچہ|حساب/i.test(
        norm
      ));

  if (isCustomRangeKeyword && (isoMatch || dayRangeMatch)) {
    let startYmd: string;
    let endYmd: string;
    if (isoMatch) {
      startYmd = isoMatch[1] <= isoMatch[2] ? isoMatch[1] : isoMatch[2];
      endYmd = isoMatch[1] <= isoMatch[2] ? isoMatch[2] : isoMatch[1];
    } else if (dayRangeMatch) {
      const d1 = Math.max(1, Math.min(31, Number.parseInt(dayRangeMatch[1], 10)));
      const d2 = Math.max(1, Math.min(31, Number.parseInt(dayRangeMatch[2], 10)));
      const low = Math.min(d1, d2);
      const high = Math.max(d1, d2);
      startYmd = `${data.monthPrefix}-${String(low).padStart(2, '0')}`;
      endYmd = `${data.monthPrefix}-${String(high).padStart(2, '0')}`;
    } else {
      return null;
    }

    const stats = summarizeDateRange(data, startYmd, endYmd);
    const focusExpense = /\b(kharcha|kharch|expense|expenses)\b|خرچہ|اخراجات/i.test(norm);

    const rows: SmartAssistantRow[] = [
      {
        label: pickTri(mode, { ur: 'تاریخ کی حد', roman_ur: 'Tareekh Range', en: 'Date Range' }),
        value: `${startYmd} → ${endYmd}`
      },
      {
        label: pickTri(mode, { ur: 'کل سیل / کیش ان', roman_ur: 'Kul Sale / Cash In', en: 'Total Sales / Cash In' }),
        value: fmtPkr(stats.sales),
        emphasis: 'positive'
      },
      {
        label: pickTri(mode, { ur: 'کل اخراجات (خرچہ)', roman_ur: 'Kul Kharcha (Expenses)', en: 'Total Expenses' }),
        value: fmtPkr(stats.expenses),
        emphasis: stats.expenses > 0 ? 'warning' : 'neutral'
      }
    ];

    if (isOwner) {
      rows.push({
        label: pickTri(mode, { ur: 'نیٹ کیش فلو', roman_ur: 'Net Cash Flow', en: 'Net Cash Flow' }),
        value: fmtPkr(stats.netCashFlow),
        emphasis: stats.netCashFlow >= 0 ? 'positive' : 'danger'
      });
      if (stats.commission > 0) {
        rows.push({
          label: pickTri(mode, { ur: 'کل کمیشن (لوڈ/والٹ)', roman_ur: 'Kul Commission', en: 'Total Commission' }),
          value: fmtPkr(stats.commission),
          emphasis: 'positive'
        });
      }
    }

    return {
      intent: 'custom_date_range_report',
      langMode: mode,
      usesRecords: true,
      title: focusExpense
        ? pickTri(mode, {
            ur: `اخراجات رپورٹ (${startYmd} تا ${endYmd})`,
            roman_ur: `Kharcha Report (${startYmd} se ${endYmd})`,
            en: `Expenses Report (${startYmd} to ${endYmd})`
          })
        : pickTri(mode, {
            ur: `مخصوص تاریخوں کا خلاصہ (${startYmd} تا ${endYmd})`,
            roman_ur: `Date Range Khulasa (${startYmd} se ${endYmd})`,
            en: `Date Range Summary (${startYmd} to ${endYmd})`
          }),
      body: `${greetingLead}${pickTri(mode, {
        ur: `${startYmd} سے ${endYmd} تک کل ${stats.entriesCount} انٹریز کا ریکارڈ:`,
        roman_ur: `${startYmd} se ${endYmd} tak kul ${stats.entriesCount} entries ka record:`,
        en: `Summary across ${stats.entriesCount} entries from ${startYmd} to ${endYmd}:`
      })}`,
      rows,
      actionView: safeAction(focusExpense ? 'expenses' : 'reports'),
      actionLabel: focusExpense
        ? pickTri(mode, { ur: 'اخراجات کھولیں ←', roman_ur: 'Expenses Kholein →', en: 'Open Expenses →' })
        : pickTri(mode, { ur: 'رپورٹس سینٹر کھولیں ←', roman_ur: 'Reports Center Kholein →', en: 'Open Reports Center →' }),
      verifiedLabel
    };
  }

  // 3. Period Comparisons: Today vs Yesterday | This Week vs Last Week | This Month vs Last Month
  const asksTodayVsYesterday =
    /\b(aaj\s*(?:vs|aur|versus|banam|or)\s*kal|today\s*(?:vs|versus|compared\s+to)\s*yesterday)\b|آج\s*(?:اور|بمقابلہ)\s*کل/i.test(
      norm
    );
  const asksWeekCompare =
    /\b(last\s*week|pichlay?\s*haft[ae]y?|pichle\s*haft[ae]y?|is\s*haft[ae]y?|this\s*week|weekly\s*(?:compare|comparison|sale|report|kharcha))\b|پچھلے\s*ہفتے|اس\s*ہفتے|ہفتہ\s*وار/i.test(
      norm
    );
  const asksMonthCompare =
    /\b(last\s*month|previous\s*month|pichlay?\s*mahin[ae]y?|pichle\s*mahin[ae]y?|month\s*(?:vs|versus|compare|comparison)|monthly\s*compar(?:e|ison)|is\s*mahin[ae]y?\s*(?:vs|aur)\s*pichl)/i.test(
      norm
    ) || /پچھلے\s*مہینے|گزشتہ\s*ماہ|ماہانہ\s*موازنہ/i.test(norm);

  if (!asksTodayVsYesterday && !asksWeekCompare && !asksMonthCompare) {
    return null;
  }

  let curStart: string;
  let curEnd: string;
  let prevStart: string;
  let prevEnd: string;
  let curLabel: { ur: string; roman_ur: string; en: string };
  let prevLabel: { ur: string; roman_ur: string; en: string };
  let heading: { ur: string; roman_ur: string; en: string };

  if (asksTodayVsYesterday) {
    curStart = data.todayDate;
    curEnd = data.todayDate;
    prevStart = data.yesterdayDate;
    prevEnd = data.yesterdayDate;
    curLabel = { ur: `آج (${data.todayDate})`, roman_ur: `Aaj (${data.todayDate})`, en: `Today (${data.todayDate})` };
    prevLabel = { ur: `کل (${data.yesterdayDate})`, roman_ur: `Kal (${data.yesterdayDate})`, en: `Yesterday (${data.yesterdayDate})` };
    heading = { ur: 'تقابلی خلاصہ: آج بمقابلہ کل', roman_ur: 'Comparison: Aaj vs Kal', en: 'Comparison: Today vs Yesterday' };
  } else if (asksWeekCompare) {
    curStart = toYmd(shiftDate(now, -6));
    curEnd = data.todayDate;
    prevStart = toYmd(shiftDate(now, -13));
    prevEnd = toYmd(shiftDate(now, -7));
    curLabel = { ur: 'یہ ہفتہ (آخری 7 دن)', roman_ur: 'Is Haftay (Aakhri 7 Din)', en: 'This Week (Last 7 Days)' };
    prevLabel = { ur: 'پچھلا ہفتہ (7 دن)', roman_ur: 'Pichla Hafta (Prev 7 Din)', en: 'Last Week (Prev 7 Days)' };
    heading = { ur: 'ہفتہ وار موازنہ (اس ہفتے vs پچھلا ہفتہ)', roman_ur: 'Weekly Comparison (Is Haftay vs Pichla Hafta)', en: 'Weekly Comparison (This Week vs Last Week)' };
  } else {
    const year = now.getFullYear();
    const monthIdx = now.getMonth();
    const prevMonthDate = new Date(year, monthIdx - 1, 1);
    const prevMonthLastDay = new Date(year, monthIdx, 0);
    curStart = `${data.monthPrefix}-01`;
    curEnd = data.todayDate;
    prevStart = toYmd(prevMonthDate);
    prevEnd = toYmd(prevMonthLastDay);
    curLabel = { ur: `اس ماہ (${data.monthPrefix})`, roman_ur: `Is Mahinay (${data.monthPrefix})`, en: `This Month (${data.monthPrefix})` };
    const prevPrefix = prevStart.slice(0, 7);
    prevLabel = { ur: `پچھلا ماہ (${prevPrefix})`, roman_ur: `Pichla Mahina (${prevPrefix})`, en: `Last Month (${prevPrefix})` };
    heading = { ur: 'ماہانہ موازنہ (اس ماہ vs پچھلا ماہ)', roman_ur: 'Monthly Comparison (Is Mahinay vs Pichla Mahina)', en: 'Monthly Comparison (This Month vs Last Month)' };
  }

  const curStats = summarizeDateRange(data, curStart, curEnd);
  const prevStats = summarizeDateRange(data, prevStart, prevEnd);
  const saleDelta = formatDeltaPct(curStats.sales, prevStats.sales);
  const expDelta = formatDeltaPct(curStats.expenses, prevStats.expenses);

  const rows: SmartAssistantRow[] = [
    {
      label: pickTri(mode, { ur: `${curLabel.ur} سیل`, roman_ur: `${curLabel.roman_ur} Sale`, en: `${curLabel.en} Sales` }),
      value: fmtPkr(curStats.sales),
      emphasis: 'positive'
    },
    {
      label: pickTri(mode, { ur: `${prevLabel.ur} سیل`, roman_ur: `${prevLabel.roman_ur} Sale`, en: `${prevLabel.en} Sales` }),
      value: fmtPkr(prevStats.sales)
    },
    {
      label: pickTri(mode, { ur: 'سیل میں فرق (%)', roman_ur: 'Sale Farq (%)', en: 'Sales Change (%)' }),
      value: saleDelta.text,
      emphasis: saleDelta.emphasis
    },
    {
      label: pickTri(mode, { ur: 'اخراجات (موجودہ / پچھلا)', roman_ur: 'Kharcha (Current / Prev)', en: 'Expenses (Current / Prev)' }),
      value: `${fmtPkr(curStats.expenses)} / ${fmtPkr(prevStats.expenses)} (${expDelta.text})`,
      emphasis: curStats.expenses > prevStats.expenses ? 'warning' : 'positive'
    }
  ];

  if (isOwner) {
    const netDelta = formatDeltaPct(Math.max(0, curStats.netCashFlow), Math.max(0, prevStats.netCashFlow));
    rows.push({
      label: pickTri(mode, { ur: 'نیٹ کیش فلو (موجودہ / پچھلا)', roman_ur: 'Net Cash Flow (Current / Prev)', en: 'Net Cash Flow (Current / Prev)' }),
      value: `${fmtPkr(curStats.netCashFlow)} / ${fmtPkr(prevStats.netCashFlow)} (${netDelta.text})`,
      emphasis: curStats.netCashFlow >= prevStats.netCashFlow ? 'positive' : 'warning'
    });
  }

  return {
    intent: 'compare_period_analytics',
    langMode: mode,
    usesRecords: true,
    title: pickTri(mode, heading),
    body: `${greetingLead}${pickTri(mode, {
      ur: `${curLabel.ur} اور ${prevLabel.ur} کا لائیو تقابلی حساب:`,
      roman_ur: `${curLabel.roman_ur} aur ${prevLabel.roman_ur} ka live taqabuli hisab:`,
      en: `Live performance comparison between ${curLabel.en} and ${prevLabel.en}:`
    })}`,
    rows,
    actionView: safeAction('reports'),
    actionLabel: pickTri(mode, { ur: 'رپورٹس سینٹر کھولیں ←', roman_ur: 'Reports Center Kholein →', en: 'Open Reports Center →' }),
    verifiedLabel
  };
}

/* -------------------------------------------------------------------------- */
/* Feature 3: Proactive Daily Briefing ("Aaj ka Khulasa" / Shop Health Check) */
/* -------------------------------------------------------------------------- */

export function buildDailyBriefingReply(params: {
  data: ResolvedOfflineShopData;
  mode: AssistantLangMode;
  isOwner: boolean;
  greetingLead: string;
  verifiedLabel: string;
  safeAction: (view: SafeGuideActionView) => SafeGuideActionView | undefined;
  unlocked: {
    dailyCash: boolean;
    customer: boolean;
    wholesaler: boolean;
    stock: boolean;
    reminders: boolean;
  };
}): SmartAssistantReply {
  const { data, mode, isOwner, greetingLead, verifiedLabel, safeAction, unlocked } = params;
  const rows: SmartAssistantRow[] = [];

  if (unlocked.dailyCash) {
    const todayTx = data.dailyTransactions.filter(t => t.transaction_date === data.todayDate);
    const todaySales = todayTx
      .filter(t => t.type === 'in' || t.type === 'bill_add' || t.type === 'payment')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const todayOut = todayTx
      .filter(t => t.type === 'out')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const todayOpening = todayTx
      .filter(t => t.type === 'opening')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const todayExpenses =
      todayTx.filter(isExpenseDailyTx).reduce((s, t) => s + (Number(t.amount) || 0), 0) +
      data.backCashTransactions
        .filter(t => t.transaction_date === data.todayDate && isExpenseBackCashTx(t))
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);

    rows.push({
      label: pickTri(mode, { ur: 'آج کی سیل / کیش ان', roman_ur: 'Aaj ki Sale / Cash In', en: "Today's Sales / Cash In" }),
      value: fmtPkr(todaySales),
      emphasis: 'positive'
    });
    rows.push({
      label: pickTri(mode, { ur: 'آج کا گلہ نیٹ بیلنس', roman_ur: 'Aaj Galla Net Balance', en: 'Drawer Net Balance' }),
      value: fmtPkr(todayOpening + todaySales - todayOut),
      emphasis: todayOpening + todaySales - todayOut >= 0 ? 'positive' : 'warning'
    });
    rows.push({
      label: pickTri(mode, { ur: 'آج کے اخراجات (خرچہ)', roman_ur: 'Aaj ke Kharchay (Expenses)', en: "Today's Expenses" }),
      value: fmtPkr(todayExpenses),
      emphasis: todayExpenses > 0 ? 'warning' : 'neutral'
    });
  }

  if (unlocked.customer) {
    const pendingCust = data.customerBills.filter(b => getBillRem(b) > 0);
    const totalCust = pendingCust.reduce((s, b) => s + getBillRem(b), 0);
    rows.push({
      label: pickTri(mode, { ur: 'باقی کسٹمر ادھار (لینا ہے)', roman_ur: 'Baqi Customer Udhar', en: 'Pending Customer Khata' }),
      value: `${fmtPkr(totalCust)} (${pendingCust.length})`,
      emphasis: totalCust > 0 ? 'danger' : 'positive'
    });
  }

  if (unlocked.wholesaler) {
    const pendingWhole = data.wholesalerBills.filter(b => getBillRem(b) > 0);
    const totalWhole = pendingWhole.reduce((s, b) => s + getBillRem(b), 0);
    rows.push({
      label: pickTri(mode, { ur: 'ہول سیلر بقایا (دینا ہے)', roman_ur: 'Wholesaler Baqaya (Payable)', en: 'Wholesaler Payables' }),
      value: `${fmtPkr(totalWhole)} (${pendingWhole.length})`,
      emphasis: totalWhole > 0 ? 'warning' : 'positive'
    });
  }

  if (unlocked.stock) {
    const metrics = computeInventoryDashboardMetrics(
      data.bottleItems,
      data.stockTransactions,
      data.customerBills,
      data.wholesalerBills,
      data.todayDate
    );
    const lowStockCount = data.bottleItems.filter(
      i => (Number(i.total_stock) || 0) <= (Number(i.min_stock) || 5)
    ).length;
    const expiryCount = metrics.expiredItems.length + metrics.nearExpiryItems.length;

    rows.push({
      label: pickTri(mode, { ur: 'کم اسٹاک / ایکسپائری الرٹ', roman_ur: 'Low Stock / Expiry Alerts', en: 'Low Stock / Expiry Alerts' }),
      value: `${lowStockCount} low · ${expiryCount} expiry`,
      emphasis: lowStockCount > 0 || expiryCount > 0 ? 'warning' : 'positive'
    });

    if (isOwner && metrics.daily.netSales > 0) {
      rows.push({
        label: pickTri(mode, {
          ur: `آج انوینٹری منافع (${metrics.daily.profitMarginPct}%)`,
          roman_ur: `Aaj Inventory Bachat (${metrics.daily.profitMarginPct}%)`,
          en: `Today Inventory Profit (${metrics.daily.profitMarginPct}%)`
        }),
        value: fmtPkr(metrics.daily.netProfit),
        emphasis: metrics.daily.netProfit >= 0 ? 'positive' : 'danger'
      });
    }
  }

  if (unlocked.reminders) {
    const dueReminders = data.reminders.filter(
      r => r.status === 'pending' && (r.scheduled_date || '') <= data.todayDate
    );
    const allPendingRem = data.reminders.filter(r => r.status === 'pending');
    rows.push({
      label: pickTri(mode, { ur: 'آج کے / کل پینڈنگ ریمائنڈرز', roman_ur: 'Aaj Due / Kul Reminders', en: 'Due Today / Pending Reminders' }),
      value: `${dueReminders.length} due · ${allPendingRem.length} total`,
      emphasis: dueReminders.length > 0 ? 'warning' : 'neutral'
    });
  }

  return {
    intent: 'daily_briefing',
    langMode: mode,
    usesRecords: true,
    title: pickTri(mode, {
      ur: `آج کا مکمل خلاصہ (${data.todayDate})`,
      roman_ur: `Aaj ka Mukammal Khulasa (${data.todayDate})`,
      en: `Daily Shop Briefing (${data.todayDate})`
    }),
    body: `${greetingLead}${pickTri(mode, {
      ur: `${data.shopName} کی آج کی مکمل صحت، کیش بک، ادھار، اسٹاک اور ریمائنڈرز ایک نظر میں:`,
      roman_ur: `${data.shopName} ki aaj ki mukammal report — Cash Book, Udhar, Wholesaler, Stock alerts aur Reminders aik nazar mein:`,
      en: `Complete daily health check for ${data.shopName} — sales, expenses, ledgers, stock alerts, and reminders at a glance:`
    })}`,
    rows,
    actionView: safeAction('dashboard'),
    actionLabel: pickTri(mode, { ur: 'ڈیش بورڈ کھولیں ←', roman_ur: 'Dashboard Kholein →', en: 'Open Dashboard →' }),
    verifiedLabel
  };
}

/* -------------------------------------------------------------------------- */
/* Feature 4: Follow-Up Conversation Memory (Active Account Context)          */
/* -------------------------------------------------------------------------- */

export function tryBuildAccountFollowUpReply(params: {
  query: string;
  rawQuery: string;
  lastAccount?: SmartAssistantAccountChoice;
  data: ResolvedOfflineShopData;
  mode: AssistantLangMode;
  verifiedLabel: string;
  safeAction: (view: SafeGuideActionView) => SafeGuideActionView | undefined;
}): SmartAssistantReply | null {
  const { query, rawQuery, lastAccount, data, mode, verifiedLabel, safeAction } = params;
  if (!lastAccount) return null;

  const combined = normalizeDigitsAscii(`${rawQuery} ${query}`).toLowerCase();

  // Detect pronoun / follow-up context cues referencing the previously opened account
  const hasPronounCue =
    /\b(iska|iski|iske|is\s+ka|is\s+ki|is\s+ke|uska|uski|uske|us\s+ka|us\s+ki|unka|unki|unke|un\s+ka|un\s+ki|their|his|her|its|same\s+account|this\s+account|last\s+account)\b|اس\s*کا|اس\s*کی|ان\s*کا|ان\s*کی/i.test(
      combined
    );
  const asksPhone = /\b(phone|mobile|number|contact|call|cell|whatsapp\s*number)\b|فون|موبائل|نمبر/i.test(combined);
  const asksLastBill =
    /\b(last\s*bill|pichla\s*bill|aakhri\s*bill|kab\s*bana|date|tareekh|invoice)\b|پچھلا\s*بل|آخری\s*بل|کب\s*بنا|انوائس/i.test(
      combined
    );
  const asksWhatsAppMsg =
    /\b(whatsapp|reminder\s*message|payment\s*message|message\s*banao|msg\s*banao|slip\s*banao|parchi\s*message|send\s*reminder)\b|واٹس\s*ایپ|میسج\s*بنائیں|ریمائنڈر\s*میسج/i.test(
      combined
    );
  const asksPaidOrBills =
    hasPronounCue &&
    /\b(total|kitna|kitne|paid|diya|wasool|received|bills?|baqi|balance|udhar|payable|hisab)\b|کتنا|کتنے|باقی|بل|ادائیگی/i.test(
      combined
    );

  // Trigger only if either a pronoun cue is present OR a concise direct follow-up (<= 6 words) asks phone/last-bill/whatsapp
  const wordCount = combined.split(/\s+/).filter(Boolean).length;
  const isDirectShortFollowUp = wordCount <= 6 && (asksPhone || asksLastBill || asksWhatsAppMsg);
  if (!hasPronounCue && !isDirectShortFollowUp) {
    return null;
  }

  const isWholesaler = lastAccount.accountType === 'wholesaler';
  const nameKey = lastAccount.displayName.toLowerCase().trim().replace(/\s+/g, ' ');
  const idSet = new Set(lastAccount.billIds);
  const liveBills: Array<CustomerBill | WholesalerBill> = isWholesaler
    ? data.wholesalerBills.filter(
        b =>
          idSet.has(b.id) ||
          (b.customer_name || '').toLowerCase().trim().replace(/\s+/g, ' ') === nameKey
      )
    : data.customerBills.filter(
        b =>
          idSet.has(b.id) ||
          (b.customer_name || '').toLowerCase().trim().replace(/\s+/g, ' ') === nameKey
      );

  const remainingBalance =
    liveBills.length > 0
      ? liveBills.reduce((s, b) => s + getBillRem(b), 0)
      : lastAccount.remainingBalance;
  const totalBilled =
    liveBills.length > 0
      ? liveBills.reduce((s, b) => s + Math.max(0, Number(b.total_bill) || 0), 0)
      : lastAccount.totalBilled;
  const totalSettled =
    liveBills.length > 0
      ? liveBills.reduce((s, b) => s + getBillSettled(b), 0)
      : lastAccount.totalSettled;
  const pendingBillsCount =
    liveBills.length > 0
      ? liveBills.filter(b => getBillRem(b) > 0).length
      : lastAccount.pendingBillsCount;

  const sortedByDate = [...liveBills].sort((a, b) =>
    (b.created_date || '').localeCompare(a.created_date || '')
  );
  const latestBill = sortedByDate[0];

  const phone =
    lastAccount.phone ||
    (isWholesaler
      ? (liveBills as WholesalerBill[]).find(b => b.agency_dealer_number || b.supplier_number)
          ?.agency_dealer_number ||
        (liveBills as WholesalerBill[]).find(b => b.supplier_number)?.supplier_number
      : (liveBills as CustomerBill[]).find(b => b.phone_number)?.phone_number);

  const whatsappReminder = buildWhatsAppReminderPayload({
    partyName: lastAccount.displayName,
    accountType: lastAccount.accountType,
    remainingBalance,
    totalBilled,
    totalSettled,
    pendingBillsCount,
    phone,
    shopName: data.shopName,
    mode
  });

  if (asksWhatsAppMsg) {
    return {
      intent: 'account_followup_whatsapp',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `واٹس ایپ میسج: ${lastAccount.displayName}`,
        roman_ur: `WhatsApp Reminder: ${lastAccount.displayName}`,
        en: `WhatsApp Message: ${lastAccount.displayName}`
      }),
      body: pickTri(mode, {
        ur: `${lastAccount.displayName} کے لیے تیار شدہ پیغام نیچے موجود ہے—آپ ایک کلک میں کاپی یا واٹس ایپ پر بھیج سکتے ہیں:`,
        roman_ur: `${lastAccount.displayName} ke liye tayyar shuda message neeche maujood hai — aik click mein Copy ya WhatsApp par bhej dein:`,
        en: `Ready-to-send WhatsApp message prepared for ${lastAccount.displayName}:`
      }),
      whatsappReminder,
      activeAccount: lastAccount,
      actionView: safeAction(isWholesaler ? 'wholesaler' : 'customer'),
      actionLabel: isWholesaler
        ? pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' })
        : pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
      verifiedLabel
    };
  }

  if (asksPhone) {
    return {
      intent: 'account_followup_phone',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `فون نمبر: ${lastAccount.displayName}`,
        roman_ur: `Phone Number: ${lastAccount.displayName}`,
        en: `Contact Info: ${lastAccount.displayName}`
      }),
      body: phone
        ? pickTri(mode, {
            ur: `${lastAccount.displayName} کا محفوظ شدہ رابطہ نمبر:`,
            roman_ur: `${lastAccount.displayName} ka mehfooz shuda phone number:`,
            en: `Saved phone number for ${lastAccount.displayName}:`
          })
        : pickTri(mode, {
            ur: `${lastAccount.displayName} کے کھاتہ میں ابھی کوئی فون نمبر درج نہیں ہے۔`,
            roman_ur: `${lastAccount.displayName} ke account mein abhi koi phone number save nahi hai.`,
            en: `No phone number is currently saved for ${lastAccount.displayName}.`
          }),
      rows: [
        {
          label: pickTri(mode, { ur: 'فون نمبر', roman_ur: 'Phone Number', en: 'Phone Number' }),
          value: phone || pickTri(mode, { ur: 'درج نہیں', roman_ur: 'Saved Nahi', en: 'Not saved' }),
          emphasis: phone ? 'positive' : 'neutral'
        },
        {
          label: isWholesaler
            ? pickTri(mode, { ur: 'باقی واجب الادا', roman_ur: 'Baqi Payable', en: 'Remaining Payable' })
            : pickTri(mode, { ur: 'باقی ادھار', roman_ur: 'Baqi Udhar', en: 'Remaining Balance' }),
          value: fmtPkr(remainingBalance),
          emphasis: remainingBalance > 0 ? (isWholesaler ? 'warning' : 'danger') : 'positive'
        }
      ],
      whatsappReminder,
      activeAccount: lastAccount,
      actionView: safeAction(isWholesaler ? 'wholesaler' : 'customer'),
      actionLabel: isWholesaler
        ? pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' })
        : pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
      verifiedLabel
    };
  }

  if (asksLastBill) {
    return {
      intent: 'account_followup_last_bill',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `آخری بل: ${lastAccount.displayName}`,
        roman_ur: `Aakhri Bill: ${lastAccount.displayName}`,
        en: `Latest Bill: ${lastAccount.displayName}`
      }),
      body: latestBill
        ? pickTri(mode, {
            ur: `${lastAccount.displayName} کے تازہ ترین بل کی تفصیل:`,
            roman_ur: `${lastAccount.displayName} ke taza tareen bill ki tafseel:`,
            en: `Latest recorded bill for ${lastAccount.displayName}:`
          })
        : pickTri(mode, {
            ur: `${lastAccount.displayName} کا کوئی بل ریکارڈ نہیں ملا۔`,
            roman_ur: `${lastAccount.displayName} ka koi bill record nahi mila.`,
            en: `No bill record found for ${lastAccount.displayName}.`
          }),
      rows: latestBill
        ? [
            {
              label: pickTri(mode, { ur: 'تاریخ', roman_ur: 'Bill Tareekh', en: 'Bill Date' }),
              value: (latestBill.created_date || '').slice(0, 10) || '—'
            },
            ...(latestBill.invoice_number
              ? [{ label: pickTri(mode, { ur: 'انوائس نمبر', roman_ur: 'Invoice #', en: 'Invoice #' }), value: `#${latestBill.invoice_number}` }]
              : []),
            {
              label: pickTri(mode, { ur: 'بل رقم', roman_ur: 'Bill Amount', en: 'Bill Amount' }),
              value: fmtPkr(Number(latestBill.total_bill) || 0)
            },
            {
              label: pickTri(mode, { ur: 'اس بل کا بقایا', roman_ur: 'Is Bill ka Baqaya', en: 'Bill Remaining' }),
              value: fmtPkr(getBillRem(latestBill)),
              emphasis: getBillRem(latestBill) > 0 ? (isWholesaler ? 'warning' : 'danger') : 'positive'
            }
          ]
        : [],
      whatsappReminder,
      activeAccount: lastAccount,
      actionView: safeAction(isWholesaler ? 'wholesaler' : 'customer'),
      actionLabel: isWholesaler
        ? pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' })
        : pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
      verifiedLabel
    };
  }

  if (asksPaidOrBills) {
    return {
      intent: 'account_followup_summary',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `کھاتہ خلاصہ: ${lastAccount.displayName}`,
        roman_ur: `Khata Khulasa: ${lastAccount.displayName}`,
        en: `Account Summary: ${lastAccount.displayName}`
      }),
      body: pickTri(mode, {
        ur: `${lastAccount.displayName} (${isWholesaler ? 'ہول سیلر' : 'کسٹمر'}) کا تازہ حساب:`,
        roman_ur: `${lastAccount.displayName} (${isWholesaler ? 'Wholesaler' : 'Customer'}) ka taza hisab:`,
        en: `Latest summary for ${lastAccount.displayName} (${isWholesaler ? 'Wholesaler' : 'Customer'}):`
      }),
      rows: [
        {
          label: isWholesaler
            ? pickTri(mode, { ur: 'باقی واجب الادا', roman_ur: 'Baqi Payable', en: 'Remaining Payable' })
            : pickTri(mode, { ur: 'باقی ادھار', roman_ur: 'Baqi Udhar', en: 'Remaining Balance' }),
          value: fmtPkr(remainingBalance),
          emphasis: remainingBalance > 0 ? (isWholesaler ? 'warning' : 'danger') : 'positive'
        },
        {
          label: pickTri(mode, { ur: 'کل بلنگ', roman_ur: 'Kul Billing', en: 'Total Billed' }),
          value: fmtPkr(totalBilled)
        },
        {
          label: isWholesaler
            ? pickTri(mode, { ur: 'کل ادا شدہ', roman_ur: 'Kul Adaiygi (Paid)', en: 'Total Paid' })
            : pickTri(mode, { ur: 'کل وصول شدہ', roman_ur: 'Kul Wasooli (Received)', en: 'Total Received' }),
          value: fmtPkr(totalSettled),
          emphasis: 'positive'
        },
        {
          label: pickTri(mode, { ur: 'کل / باقی بل', roman_ur: 'Kul / Pending Bills', en: 'Total / Pending Bills' }),
          value: `${liveBills.length || lastAccount.billsCount} / ${pendingBillsCount}`
        }
      ],
      whatsappReminder,
      activeAccount: lastAccount,
      actionView: safeAction(isWholesaler ? 'wholesaler' : 'customer'),
      actionLabel: isWholesaler
        ? pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' })
        : pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
      verifiedLabel
    };
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Feature 5: Fuzzy Item Rate, Barcode & Smart Profit Margin Calculator       */
/* -------------------------------------------------------------------------- */

export function tryBuildSmartItemMarginReply(params: {
  rawSearchTerm: string;
  rawQuery: string;
  items: BottleItem[];
  mode: AssistantLangMode;
  isOwner: boolean;
  greetingLead: string;
  verifiedLabel: string;
  safeAction: (view: SafeGuideActionView) => SafeGuideActionView | undefined;
}): SmartAssistantReply | null {
  const { rawSearchTerm, rawQuery, items, mode, isOwner, greetingLead, verifiedLabel, safeAction } = params;
  if (!items.length) return null;

  const cleanedItemSearch = normalizeDigitsAscii(rawSearchTerm)
    .toLowerCase()
    .replace(
      /\b(rate|price|qeemat|stock|margin|profit|bachat|munafa|cost|purchase|sale|barcode|sku|item|product|kitna|kitne|ka|ki|ke|aur|and|batao|dikhao|check|ریٹ|قیمت|اسٹاک|منافع)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  const barcodeDigits = normalizeDigitsAscii(rawQuery).replace(/\D/g, '');
  if (cleanedItemSearch.length < 2 && barcodeDigits.length < 4) return null;

  // Match by barcode, SKU, exact/substring name, or fuzzy typo-tolerant name
  const matched = items.filter(item => {
    const bc = (item.barcode || '').replace(/\D/g, '');
    const sku = (item.sku || '').toLowerCase().trim();
    if (barcodeDigits.length >= 4 && bc && bc.includes(barcodeDigits)) return true;
    if (cleanedItemSearch.length >= 2 && sku && sku.includes(cleanedItemSearch)) return true;
    if (cleanedItemSearch.length >= 2 && fuzzyTextMatch(item.item_name || '', cleanedItemSearch)) {
      return true;
    }
    return false;
  });

  if (matched.length === 0) return null;

  // Sort exact/startsWith matches first
  matched.sort((a, b) => {
    const aName = (a.item_name || '').toLowerCase();
    const bName = (b.item_name || '').toLowerCase();
    const aExact = aName === cleanedItemSearch ? 2 : aName.startsWith(cleanedItemSearch) ? 1 : 0;
    const bExact = bName === cleanedItemSearch ? 2 : bName.startsWith(cleanedItemSearch) ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return aName.localeCompare(bName);
  });

  const top = matched[0];
  const salePrice = Number(top.unit_price) || 0;
  const purchaseRate = Number(top.purchase_rate) || 0;
  const stockQty = Number(top.total_stock) || 0;
  const minStock = Number(top.min_stock) || 5;
  const unitLabel = top.unit ? ` ${top.unit}` : '';

  const rows: SmartAssistantRow[] = [
    {
      label: pickTri(mode, { ur: 'فروخت قیمت (Sale Rate)', roman_ur: 'Sale Rate (Qeemat)', en: 'Sale Price' }),
      value: fmtPkr(salePrice),
      emphasis: 'positive'
    }
  ];

  if (isOwner && purchaseRate > 0) {
    const profitPerUnit = salePrice - purchaseRate;
    const marginPct = salePrice > 0 ? Math.round((profitPerUnit / salePrice) * 1000) / 10 : 0;
    rows.push(
      {
        label: pickTri(mode, { ur: 'خرید قیمت (Purchase Rate)', roman_ur: 'Purchase / Cost Rate', en: 'Purchase Rate' }),
        value: fmtPkr(purchaseRate)
      },
      {
        label: pickTri(mode, { ur: 'فی یونٹ منافع / مارجن %', roman_ur: 'Profit per Unit / Margin %', en: 'Profit / Unit (Margin %)' }),
        value: `${fmtPkr(profitPerUnit)} (${marginPct}%)`,
        emphasis: profitPerUnit > 0 ? 'positive' : profitPerUnit < 0 ? 'danger' : 'neutral'
      }
    );
  }

  rows.push({
    label: pickTri(mode, { ur: 'موجودہ اسٹاک', roman_ur: 'Maujooda Stock', en: 'Available Stock' }),
    value: `${stockQty}${unitLabel}`,
    emphasis: stockQty <= 0 ? 'danger' : stockQty <= minStock ? 'warning' : 'positive'
  });

  if (isOwner && stockQty > 0 && salePrice > 0) {
    rows.push({
      label: pickTri(mode, { ur: 'اسٹاک مالیت (ریٹیل)', roman_ur: 'Stock Retail Value', en: 'Stock Retail Value' }),
      value: fmtPkr(stockQty * salePrice)
    });
  }

  if (top.salesman_price > 0) {
    rows.push({
      label: pickTri(mode, { ur: 'سیلز مین ریٹ', roman_ur: 'Salesman Rate', en: 'Salesman Price' }),
      value: fmtPkr(top.salesman_price)
    });
  }

  if (top.barcode) {
    rows.push({
      label: pickTri(mode, { ur: 'بارکوڈ', roman_ur: 'Barcode', en: 'Barcode' }),
      value: top.barcode
    });
  }

  if (top.expiry_date) {
    rows.push({
      label: pickTri(mode, { ur: 'ایکسپائری تاریخ', roman_ur: 'Expiry Date', en: 'Expiry Date' }),
      value: top.expiry_date,
      emphasis: 'warning'
    });
  }

  // If more matching variants exist (e.g., Pepsi 500ml, Pepsi 1.5L), show compact list
  if (matched.length > 1) {
    matched.slice(1, 5).forEach(other => {
      rows.push({
        label: `${other.item_name}`,
        value: `${fmtPkr(Number(other.unit_price) || 0)} · Stock ${Number(other.total_stock) || 0}`
      });
    });
  }

  return {
    intent: 'item_price_margin_lookup',
    langMode: mode,
    usesRecords: true,
    title: pickTri(mode, {
      ur: `آئٹم ریٹ اور مارجن: ${top.item_name}`,
      roman_ur: `Item Rate & Margin: ${top.item_name}`,
      en: `Item Rate & Margin: ${top.item_name}`
    }),
    body: `${greetingLead}${
      matched.length > 1
        ? pickTri(mode, {
            ur: `${matched.length} ملتے جلتے آئٹمز ملے۔ سرفہرست تفصیل اور دیگر ویرینٹس:`,
            roman_ur: `${matched.length} miltay jultay items milay. Top tafseel aur deegar variants:`,
            en: `Found ${matched.length} matching item(s). Top item details & other variants:`
          })
        : pickTri(mode, {
            ur: 'آپ کی پرائس لسٹ اور انوینٹری سے تازہ ترین ریٹ، مارجن اور اسٹاک:',
            roman_ur: 'Aap ki price list aur inventory se taza tareen rate, profit margin aur stock:',
            en: 'Latest rate, profit margin, and stock from your shop inventory:'
          })
    }`,
    rows,
    actionView: safeAction('items_price'),
    actionLabel: pickTri(mode, { ur: 'پرائس لسٹ کھولیں ←', roman_ur: 'Price List Kholein →', en: 'Open Items Price List →' }),
    verifiedLabel
  };
}

/* -------------------------------------------------------------------------- */
/* Feature 6: Safe Confirmed Quick Actions (Add Expense / Add Reminder)       */
/* -------------------------------------------------------------------------- */

function inferExpenseCategory(text: string): string {
  const t = text.toLowerCase();
  if (/\b(bijli|electricity|wapda|lesco|ke|k-electric|power|meter)\b|بجلی/i.test(t)) return 'Electricity Bill';
  if (/\b(gas|sui\s*gas)\b|گیس/i.test(t)) return 'Gas Bill';
  if (/\b(rent|kiraya|dukan\s*kiraya)\b|کرایہ/i.test(t)) return 'Shop Rent';
  if (/\b(petrol|diesel|fuel|bike|transport|delivery|rickshaw|loader)\b|پٹرول|ڈیزل/i.test(t)) return 'Fuel & Transport';
  if (/\b(chai|tea|khana|food|nashta|lunch|dinner|roti|pani|water|refreshment)\b|چائے|کھانا|ناشتہ/i.test(t)) return 'Tea & Refreshment';
  if (/\b(salary|tankhwah|staff|worker|wage|mazdoori)\b|تنخواہ|مزدوری/i.test(t)) return 'Staff Salary';
  if (/\b(internet|wifi|net|ptcl|mobile\s*bill|package)\b|انٹرنیٹ/i.test(t)) return 'Internet & Phone';
  if (/\b(repair|maintenance|marammat|bulb|fan|pankha|cleaning|safai)\b|مرمت|صفائی/i.test(t)) return 'Maintenance';
  return 'Shop Expense';
}

function parseTime12h(text: string): { time12h: string; hour24: number; minute: number } {
  const norm = normalizeDigitsAscii(text).toLowerCase();
  const isEveningOrNight = /\b(shaam|sham|raat|evening|night|pm|p\.m\.)\b|شام|رات/i.test(norm);
  const isMorning = /\b(subah|subha|morning|am|a\.m\.)\b|صبح/i.test(norm);
  const isAfternoon = /\b(dopahar|duphar|afternoon)\b|دوپہر/i.test(norm);

  // Match "10:30 pm", "4 pm", "10 baje", "10 بجے"
  const m = norm.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|baje|bajay|bje|بجے)\b/i);
  if (m) {
    let h = Number.parseInt(m[1], 10);
    const min = m[2] ? Math.min(59, Number.parseInt(m[2], 10)) : 0;
    const suffix = (m[3] || '').toLowerCase();

    if (suffix.startsWith('p')) {
      if (h < 12) h += 12;
    } else if (suffix.startsWith('a')) {
      if (h === 12) h = 0;
    } else {
      // "baje" — infer AM/PM from context
      if ((isEveningOrNight || isAfternoon) && h >= 1 && h <= 11) {
        h += 12;
      } else if (isMorning && h === 12) {
        h = 0;
      } else if (!isMorning && h >= 1 && h <= 6) {
        h += 12; // e.g., "4 baje" -> 4:00 PM
      }
    }

    h = Math.max(0, Math.min(23, h));
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return {
      time12h: `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${ampm}`,
      hour24: h,
      minute: min
    };
  }

  if (isEveningOrNight) return { time12h: '06:00 PM', hour24: 18, minute: 0 };
  if (isAfternoon) return { time12h: '02:00 PM', hour24: 14, minute: 0 };
  return { time12h: '10:00 AM', hour24: 10, minute: 0 };
}

export function tryBuildQuickActionProposal(params: {
  rawQuery: string;
  query: string;
  now: Date;
  todayDate: string;
  yesterdayDate: string;
  mode: AssistantLangMode;
  greetingLead: string;
  verifiedLabel: string;
  unlocked: {
    expenses: boolean;
    dailyCash: boolean;
    backCash: boolean;
    reminders: boolean;
  };
}): SmartAssistantReply | null {
  const { rawQuery, query, now, todayDate, yesterdayDate, mode, greetingLead, verifiedLabel, unlocked } = params;
  const norm = normalizeDigitsAscii(rawQuery).trim();
  const lower = `${norm} ${query}`.toLowerCase();

  // Do NOT hijack questions asking "how to add expense" / "how to set reminder"
  if (/\b(kaise|kesay|how\s+to|tareeqa|tariqa|guide|help|kitna|total|show|dikhao|batao|pending|list)\b|کیسے|طریقہ|کتنا|دکھائیں|بتائیں/i.test(lower)) {
    return null;
  }

  // A) Quick Action: Add Reminder
  const wantsAddReminder =
    /\b(reminder|remind|yaad\s*dilana|yaad\s*dila)\b|ریمائنڈر|یاد\s*دلانا/i.test(lower) &&
    /\b(add|set|create|laga|lagao|laga\s*do|laga\s*dein|rakh|rakho|save|log|likh|remind\s+me|schedule)\b|لگا|بنا|سیو|شامل/i.test(
      lower
    );

  if (wantsAddReminder && unlocked.reminders) {
    let targetDate = todayDate;
    if (/\b(parso|day\s+after\s+tomorrow)\b|پرسوں/i.test(lower)) {
      targetDate = toYmd(shiftDate(now, 2));
    } else if (/\b(kal|tomorrow)\b|کل/i.test(lower)) {
      targetDate = toYmd(shiftDate(now, 1));
    } else {
      const explicitDate = norm.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      if (explicitDate) targetDate = explicitDate[1];
    }

    const { time12h, hour24, minute } = parseTime12h(norm);
    const [y, m, d] = targetDate.split('-').map(Number);
    const scheduledAtDate = new Date(y, (m || 1) - 1, d || 1, hour24, minute, 0, 0);

    // Build clean reminder text by stripping action boilerplate
    const cleanedMsg = norm
      .replace(
        /\b(please|plz|yaar|remind\s+me|reminder|laga\s*do|laga\s*dein|lagao|laga\s*dena|set\s+(?:a\s+)?reminder|add\s+(?:a\s+)?reminder|create\s+(?:a\s+)?reminder|save|schedule|kal|tomorrow|aaj|today|parso|subah|subha|morning|shaam|sham|evening|raat|night|dopahar|afternoon|at|on|for|to|ka|ki|ke|کو|کا|کی|ریمائنڈر|لگا\s*دو|لگا\s*دیں|کل|آج|صبح|شام)\b/gi,
        ' '
      )
      .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.|baje|bajay|bje|بجے)\b/gi, ' ')
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const finalMessage = cleanedMsg.length >= 3 ? cleanedMsg : norm;

    const pendingAction: SmartAssistantPendingReminderAction = {
      kind: 'add_reminder',
      message: finalMessage,
      scheduledDate: targetDate,
      scheduledTime12h: time12h,
      scheduledAtMs: scheduledAtDate.getTime()
    };

    return {
      intent: 'quick_action_reminder',
      langMode: mode,
      title: pickTri(mode, {
        ur: 'ریمائنڈر کی تصدیق کریں',
        roman_ur: 'Reminder Confirm Karein',
        en: 'Confirm New Reminder'
      }),
      body: `${greetingLead}${pickTri(mode, {
        ur: 'میں نے آپ کے لیے یہ ریمائنڈر تیار کر لیا ہے۔ سیو کرنے کے لیے نیچے "Confirm & Save" دبائیں:',
        roman_ur: 'Maine aap ke liye ye reminder tayyar kar liya hai. Save karne ke liye neeche "Confirm & Save" dabayein:',
        en: 'I prepared this reminder for you. Tap "Confirm & Save" below to schedule it:'
      })}`,
      rows: [
        { label: pickTri(mode, { ur: 'پیغام', roman_ur: 'Message', en: 'Message' }), value: finalMessage },
        { label: pickTri(mode, { ur: 'تاریخ', roman_ur: 'Date', en: 'Date' }), value: targetDate },
        { label: pickTri(mode, { ur: 'وقت', roman_ur: 'Time', en: 'Time' }), value: time12h, emphasis: 'positive' }
      ],
      pendingAction,
      verifiedLabel
    };
  }

  // B) Quick Action: Add Expense
  const wantsAddExpense =
    /\b(kharcha|kharch|expense|expenses)\b|خرچہ|اخراجات/i.test(lower) &&
    /\b(add|log|save|record|enter|daal|dal|daalo|likh|likho|kar\s*do|kar\s*dein|karo|create)\b|ایڈ|لکھ|ڈال|شامل|کر\s*دو|کر\s*دیں/i.test(
      lower
    );

  if (wantsAddExpense && unlocked.expenses) {
    const amountMatch = norm.match(/\b(\d{1,7}(?:\.\d{1,2})?)\b/);
    const numericAmount = amountMatch ? Number(amountMatch[1]) : 0;

    if (Number.isFinite(numericAmount) && numericAmount > 0) {
      const wantsBackCash =
        /\b(back\s*cash|bank|jazzcash|jazz\s*cash|easypaisa|easy\s*paisa|online)\b|بیک\s*کیش|بینک/i.test(lower) &&
        unlocked.backCash;
      const accountCategory: 'shop_cash' | 'back_cash' = wantsBackCash
        ? 'back_cash'
        : unlocked.dailyCash
        ? 'shop_cash'
        : 'back_cash';

      const entryDate = /\b(kal|yesterday)\b|کل/i.test(lower) ? yesterdayDate : todayDate;
      const expenseType = inferExpenseCategory(norm);

      const cleanedNote = norm
        .replace(
          /\b(please|plz|yaar|rs\.?|pkr|rupees?|rupay|rupaiy|add|log|save|record|enter|create|daal|dal|daalo|likh|likho|kar\s*do|kar\s*dein|karo|kharcha|kharch|expense|expenses|aaj|today|kal|yesterday|shop\s*cash|galla|back\s*cash|ka|ki|ke|mein|main|se|کو|کا|کی|خرچہ|ایڈ|لکھ|کر\s*دو|کر\s*دیں|آج|کل)\b/gi,
          ' '
        )
        .replace(/\b\d{1,7}(?:\.\d{1,2})?\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const pendingAction: SmartAssistantPendingExpenseAction = {
        kind: 'add_expense',
        amount: numericAmount,
        expenseType,
        note: cleanedNote || expenseType,
        accountCategory,
        entryDate
      };

      return {
        intent: 'quick_action_expense',
        langMode: mode,
        title: pickTri(mode, {
          ur: 'خرچہ انٹری کی تصدیق کریں',
          roman_ur: 'Kharcha Entry Confirm Karein',
          en: 'Confirm New Expense Entry'
        }),
        body: `${greetingLead}${pickTri(mode, {
          ur: 'خرچہ درج کرنے سے پہلے تفصیل چیک کر لیں اور "Confirm & Save" دبائیں:',
          roman_ur: 'Kharcha save karne se pehle tafseel check kar lein aur "Confirm & Save" dabayein:',
          en: 'Please verify this expense entry and tap "Confirm & Save" to record it:'
        })}`,
        rows: [
          { label: pickTri(mode, { ur: 'رقم', roman_ur: 'Raqam (Amount)', en: 'Amount' }), value: fmtPkr(numericAmount), emphasis: 'warning' },
          { label: pickTri(mode, { ur: 'کیٹیگری', roman_ur: 'Category', en: 'Category' }), value: expenseType },
          { label: pickTri(mode, { ur: 'تفصیل', roman_ur: 'Note', en: 'Note' }), value: pendingAction.note },
          {
            label: pickTri(mode, { ur: 'اکاؤنٹ / تاریخ', roman_ur: 'Account / Date', en: 'Account / Date' }),
            value: `${accountCategory === 'shop_cash' ? 'Shop Cash (Galla)' : 'Back Cash'} · ${entryDate}`
          }
        ],
        pendingAction,
        verifiedLabel
      };
    }
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Feature 7: Live Offline Autocomplete Suggestions (Accounts, Items, Cmds)   */
/* -------------------------------------------------------------------------- */

export function getSmartAssistantAutocompleteSuggestions(params: {
  input: string;
  lang: AssistantLangMode;
  customers: CustomerBill[];
  wholesalers: WholesalerBill[];
  items: BottleItem[];
  unlocked: {
    customer: boolean;
    wholesaler: boolean;
    items: boolean;
  };
}): SmartAssistantAutocompleteSuggestion[] {
  const { input, lang, customers, wholesalers, items, unlocked } = params;
  const q = normalizeDigitsAscii(input || '').trim().toLowerCase();
  if (q.length < 2) return [];

  const results: SmartAssistantAutocompleteSuggestion[] = [];
  const seen = new Set<string>();

  // 1. Matching Wholesalers (deduplicated by name, showing live balance)
  if (unlocked.wholesaler) {
    const wholeMap = new Map<string, { name: string; balance: number; phone?: string }>();
    for (const w of wholesalers) {
      const name = (w.customer_name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const rem = getBillRem(w);
      const prev = wholeMap.get(key);
      if (!prev) {
        wholeMap.set(key, {
          name,
          balance: rem,
          phone: w.agency_dealer_number || w.supplier_number
        });
      } else {
        prev.balance += rem;
      }
    }
    for (const entry of wholeMap.values()) {
      if (
        fuzzyTextMatch(entry.name, q) ||
        (entry.phone && entry.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '')) && q.replace(/\D/g, '').length >= 3)
      ) {
        const id = `w_${entry.name.toLowerCase()}`;
        if (!seen.has(id)) {
          seen.add(id);
          results.push({
            id,
            label: entry.name,
            sublabel: `${fmtPkr(entry.balance)} payable`,
            query: `${entry.name} wholesaler`,
            badge: 'Wholesaler',
            badgeTone: 'amber'
          });
        }
      }
      if (results.length >= 3) break;
    }
  }

  // 2. Matching Customers (deduplicated by name, showing live balance)
  if (unlocked.customer && results.length < 5) {
    const custMap = new Map<string, { name: string; balance: number; phone?: string }>();
    for (const c of customers) {
      const name = (c.customer_name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const rem = getBillRem(c);
      const prev = custMap.get(key);
      if (!prev) {
        custMap.set(key, { name, balance: rem, phone: c.phone_number });
      } else {
        prev.balance += rem;
      }
    }
    for (const entry of custMap.values()) {
      if (
        fuzzyTextMatch(entry.name, q) ||
        (entry.phone && entry.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '')) && q.replace(/\D/g, '').length >= 3)
      ) {
        const id = `c_${entry.name.toLowerCase()}`;
        if (!seen.has(id)) {
          seen.add(id);
          results.push({
            id,
            label: entry.name,
            sublabel: `${fmtPkr(entry.balance)} udhar`,
            query: `${entry.name} customer`,
            badge: 'Customer',
            badgeTone: 'sky'
          });
        }
      }
      if (results.length >= 4) break;
    }
  }

  // 3. Matching Items (name or barcode)
  if (unlocked.items && results.length < 5) {
    for (const item of items) {
      const name = (item.item_name || '').trim();
      if (!name) continue;
      const bc = (item.barcode || '').toLowerCase();
      if (fuzzyTextMatch(name, q) || (bc && bc.includes(q))) {
        const id = `i_${item.id}`;
        if (!seen.has(id)) {
          seen.add(id);
          results.push({
            id,
            label: name,
            sublabel: `${fmtPkr(Number(item.unit_price) || 0)} · Stock ${Number(item.total_stock) || 0}`,
            query: `${name} rate aur margin`,
            badge: 'Item',
            badgeTone: 'emerald'
          });
        }
      }
      if (results.length >= 5) break;
    }
  }

  // 4. Smart Offline Commands
  if (results.length < 5) {
    const smartCommands = [
      {
        id: 'cmd_briefing',
        keywords: ['khulasa', 'briefing', 'health', 'summary', 'haal', 'aaj', 'خلاصہ'],
        label: pickTri(lang, { ur: 'آج کا مکمل خلاصہ', roman_ur: 'Aaj ka Mukammal Khulasa', en: 'Daily Shop Briefing' }),
        sublabel: pickTri(lang, { ur: 'سیل، خرچہ، ادھار، اسٹاک اور ریمائنڈر', roman_ur: 'Sale, Kharcha, Udhar, Stock & Reminders', en: 'Sales, expenses, ledgers & alerts' }),
        query: pickTri(lang, { ur: 'آج کا خلاصہ دکھائیں', roman_ur: 'Aaj ka khulasa dikhao', en: 'Show daily briefing' })
      },
      {
        id: 'cmd_week_compare',
        keywords: ['week', 'hafta', 'haftay', 'compare', 'pichla', 'ہفتہ', 'موازنہ'],
        label: pickTri(lang, { ur: 'اس ہفتے بمقابلہ پچھلا ہفتہ', roman_ur: 'Is Haftay vs Pichla Hafta', en: 'This Week vs Last Week' }),
        sublabel: pickTri(lang, { ur: 'ہفتہ وار تقابلی رپورٹ', roman_ur: 'Weekly sale aur kharcha compare karein', en: 'Weekly sales & expense comparison' }),
        query: pickTri(lang, { ur: 'اس ہفتے اور پچھلے ہفتے کی سیل کا موازنہ', roman_ur: 'Is haftay vs pichlay haftay ki sale compare karo', en: 'Compare this week vs last week sales' })
      },
      {
        id: 'cmd_month_compare',
        keywords: ['month', 'mahina', 'mahinay', 'compare', 'pichla', 'مہینہ', 'ماہانہ'],
        label: pickTri(lang, { ur: 'اس ماہ بمقابلہ پچھلا ماہ', roman_ur: 'Is Mahinay vs Pichla Mahina', en: 'This Month vs Last Month' }),
        sublabel: pickTri(lang, { ur: 'ماہانہ تقابلی رپورٹ', roman_ur: 'Monthly sale aur munafa compare karein', en: 'Monthly comparison & % change' }),
        query: pickTri(lang, { ur: 'اس مہینے اور پچھلے مہینے کا موازنہ', roman_ur: 'Is mahinay vs pichlay mahinay compare karo', en: 'Compare this month vs last month' })
      },
      {
        id: 'cmd_add_expense',
        keywords: ['kharcha', 'expense', 'bijli', 'petrol', 'chai', 'add', 'خرچہ'],
        label: pickTri(lang, { ur: '500 بجلی کا خرچہ شامل کریں', roman_ur: '500 bijli ka kharcha add kar do', en: 'Add expense 500 electricity' }),
        sublabel: pickTri(lang, { ur: 'فوری خرچہ انٹری (تصدیق کے ساتھ)', roman_ur: 'Quick Expense (Confirm ke sath)', en: 'Quick expense entry (with confirm)' }),
        query: pickTri(lang, { ur: '500 بجلی کا خرچہ شامل کر دو', roman_ur: '500 bijli ka kharcha add kar do', en: 'Add expense 500 electricity' })
      },
      {
        id: 'cmd_reorder_list',
        keywords: ['reorder', 'order', 'saman', 'mangwana', 'restock', 'purchase', 'سامان'],
        label: pickTri(lang, { ur: 'آج کیا سامان منگوانا ہے؟', roman_ur: 'Aaj kya saman mangwana hai?', en: 'Smart Reorder / Purchase List' }),
        sublabel: pickTri(lang, { ur: 'سپلائر کے حساب سے واٹس ایپ آرڈر لسٹ', roman_ur: 'Supplier-wise WhatsApp order list', en: 'Supplier-grouped WhatsApp order list' }),
        query: pickTri(lang, { ur: 'آج کیا سامان منگوانا ہے؟', roman_ur: 'Aaj kya saman mangwana hai?', en: 'Generate smart reorder list' })
      },
      {
        id: 'cmd_top_selling',
        keywords: ['top', 'best', 'selling', 'biknay', 'dead', 'slow', 'overdue', 'purana'],
        label: pickTri(lang, { ur: 'سب سے زیادہ بکنے والے آئٹمز', roman_ur: 'Sab se zyada biknay walay items', en: 'Top Selling Items' }),
        sublabel: pickTri(lang, { ur: 'بزنس انٹیلیجنس — ٹاپ آئٹمز', roman_ur: 'Business Insights — Best Sellers', en: 'Business Intelligence — Best Sellers' }),
        query: pickTri(lang, { ur: 'سب سے زیادہ بکنے والے آئٹمز دکھائیں', roman_ur: 'Sab se zyada biknay walay items dikhao', en: 'Show top selling items' })
      },
      {
        id: 'cmd_overdue',
        keywords: ['overdue', 'purana', 'oldest', 'udhar', '30', 'پرانا'],
        label: pickTri(lang, { ur: 'سب سے پرانا ادھار (Overdue)', roman_ur: 'Sab se purana udhar (Overdue)', en: 'Oldest Overdue Customer Khata' }),
        sublabel: pickTri(lang, { ur: '30+ دن پرانے باقی بل', roman_ur: '30+ din purane pending bills', en: 'Aging report for oldest unpaid bills' }),
        query: pickTri(lang, { ur: 'سب سے پرانا ادھار کس پر ہے؟', roman_ur: 'Sab se purana udhar kis par hai?', en: 'Show oldest overdue udhar' })
      },
      {
        id: 'cmd_add_reminder',
        keywords: ['remind', 'reminder', 'kal', 'yaad', 'ریمائنڈر'],
        label: pickTri(lang, { ur: 'کل صبح 10 بجے ریمائنڈر لگائیں', roman_ur: 'Kal subah 10 baje payment reminder laga do', en: 'Remind me tomorrow at 10 AM' }),
        sublabel: pickTri(lang, { ur: 'فوری ریمائنڈر (تصدیق کے ساتھ)', roman_ur: 'Quick Reminder (Confirm ke sath)', en: 'Quick reminder (with confirm)' }),
        query: pickTri(lang, { ur: 'کل صبح 10 بجے پیمنٹ کا ریمائنڈر لگا دو', roman_ur: 'Kal subah 10 baje payment ka reminder laga do', en: 'Remind me tomorrow at 10 AM for payment' })
      }
    ];

    for (const cmd of smartCommands) {
      if (cmd.keywords.some(kw => kw.includes(q) || q.includes(kw))) {
        results.push({
          id: cmd.id,
          label: cmd.label,
          sublabel: cmd.sublabel,
          query: cmd.query,
          badge: 'Quick',
          badgeTone: 'slate'
        });
      }
      if (results.length >= 5) break;
    }
  }

  return results.slice(0, 5);
}
