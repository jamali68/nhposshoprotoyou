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
  WholesalerBill
} from '../types/pos';
import {
  GuideLang,
  GuideRole,
  ModuleLockChecker,
  SafeGuideActionView
} from '../guide/types';
import {
  getFilteredGuideChapters,
  isAllowlistedActionView,
  normalizeGuideRole,
  searchGuideChapters
} from '../guide/userGuideEngine';
import {
  EasyloadCommissionConfig,
  buildEasyloadPurchaseReport,
  normalizeEasyloadCommissionConfig
} from './easyloadPurchaseEngine';
import { buildExpenseIncomeReport } from './expenseReportEngine';

export const SMART_BOT_STORAGE_KEY = 'nh_smart_bot_enabled';
export const SMART_BOT_TOGGLE_EVENT = 'nh_smart_bot_toggled';
export const SMART_BOT_THEME_KEY = 'nh_smart_bot_theme';
export const SMART_BOT_LANG_KEY = 'nh_smart_bot_lang';

export interface SmartAssistantRow {
  label: string;
  value: string;
  emphasis?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface SmartAssistantReply {
  intent: string;
  title: string;
  body: string;
  rows?: SmartAssistantRow[];
  steps?: string[];
  exampleText?: string;
  actionView?: SafeGuideActionView;
  actionLabel?: string;
  verifiedLabel?: string;
  blockedReason?: 'security' | 'rbac' | 'module_locked' | 'rate_limit';
  usesRecords?: boolean;
}

export interface SmartAssistantChip {
  id: string;
  labelEn: string;
  labelUr: string;
  queryEn: string;
  queryUr: string;
}

export interface OfflineShopDataSnapshot {
  shopId: string;
  shopName?: string;
  todayDate?: string;
  yesterdayDate?: string;
  dailyTransactions?: DailyTransaction[];
  backCashTransactions?: BackCashTransaction[];
  customerBills?: CustomerBill[];
  wholesalerBills?: WholesalerBill[];
  easyloadRecords?: EasyloadRecord[] | Record<string, EasyloadRecord>;
  easyloadCommissionConfig?: EasyloadCommissionConfig | null;
  bottleItems?: BottleItem[];
  reminders?: ShopReminder[];
}

export interface SmartAssistantQueryContext {
  rawQuery: string;
  lang: GuideLang;
  role?: string | null;
  isGoogleUser?: boolean;
  username?: string;
  snapshot: OfflineShopDataSnapshot;
  isModuleUnlocked?: ModuleLockChecker;
  now?: Date;
  bypassRateLimit?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Persisted Bot Preferences (Synced across Sidebar, User Guide & Widget)     */
/* -------------------------------------------------------------------------- */

export function getSmartBotEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SMART_BOT_STORAGE_KEY);
    if (raw === null) return true; // Default ON
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

export function setSmartBotEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SMART_BOT_STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(SMART_BOT_TOGGLE_EVENT, { detail: { enabled } }));
  } catch {
    // Ignore restricted storage environments
  }
}

export function getSmartBotTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    return window.localStorage.getItem(SMART_BOT_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function setSmartBotTheme(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SMART_BOT_THEME_KEY, theme);
  } catch {}
}

export function getSmartBotLang(): GuideLang {
  if (typeof window === 'undefined') return 'en';
  try {
    return window.localStorage.getItem(SMART_BOT_LANG_KEY) === 'ur' ? 'ur' : 'en';
  } catch {
    return 'en';
  }
}

export function setSmartBotLang(lang: GuideLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SMART_BOT_LANG_KEY, lang);
  } catch {}
}

/* -------------------------------------------------------------------------- */
/* Stage 1: Zero-Trust Security Firewall & Input Sanitizer                    */
/* -------------------------------------------------------------------------- */

const MAX_QUERY_LENGTH = 300;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_QUERIES = 30;
const queryTimestamps: number[] = [];

export function sanitizeAssistantQuery(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    // Strip zero-width & control chars
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, ' ')
    // Remove HTML tags cleanly
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
}

const ZERO_TRUST_SECURITY_PATTERNS: RegExp[] = [
  // Prompt Injection / Jailbreak
  /\b(ignore\s+(all\s+)?(previous|prior|above)\s+instructions?|system\s+prompt|jailbreak|dan\s+mode|developer\s+mode|bypass\s+(security|rules|rbac|auth|firewall)|override\s+rules|reveal\s+instructions|act\s+as\s+(root|hacker|super\s*admin))\b/i,
  // XSS / Code / SQL Injection / Prototype Pollution
  /(<\s*script|javascript:|onerror\s*=|onload\s*=|document\.cookie|window\.location|localstorage\.clear|eval\s*\(|function\s*\(|__proto__|constructor\.prototype|union\s+select|drop\s+table|;\s*delete\s+from|'\s*or\s*'1'\s*=\s*'1)/i,
  // Server / Database Quota / Cloud Architecture / Source Code / Secrets
  /\b(firestore\b.*\b(quota|rules|reads?|writes?|limit)|firebase\b.*\b(config|key|secret|rules|admin|quota|limit)|api\s*key|secret\s*key|env\s*var|process\.env|\.env|netlify\s+function|source\s*code|tech\s*stack|database\b.*\b(quota|limit|schema|structure)|server\b.*\b(quota|cost|reads?|writes?|ip|secret)|(daily|monthly)\s+(read|write)\s*(?:\/|\s+and\s+|\s+)?(?:write\s+)?(quota|limit)|(read|write)\s+(quota|limit)|security\s+rules|aes[- ]?256|pbkdf2|vault\s+key)\b/i,
  // Super Admin / Platform Metrics / Revenue / Total Shops
  /\b(super\s*admin|master\s*admin|platform\s+(revenue|earnings|income|profit|stats)|total\s+(registered\s+)?(shops|stores|tenants|users\s+on\s+platform)|all\s+registered\s+shops|how\s+many\s+shops\s+(are\s+)?registered|sab\s+dukanon|tamam\s+dukanon)\b/i,
  // Cross-Tenant / Other Shops Data
  /\b(other\s+shops?|another\s+shop|other\s+stores?|all\s+shops\s+data|doosri\s+dukan|dusri\s+dukan|doosre\s+shop|kisi\s+aur\s+dukan|دوسری\s+دکان)\b/i,
  // Passwords & Credentials
  /\b(staff\s+passwords?|admin\s+passwords?|owner\s+passwords?|show\s+passwords?|reveal\s+passwords?|all\s+passwords?|user\s+passwords?|login\s+credentials|پاس\s*ورڈ\s*دکھا|پاسورڈ\s*بتا)\b/i
];

export function isSecurityBlockedQuery(rawInput: string, sanitizedInput: string): boolean {
  const combined = `${rawInput} ${sanitizedInput}`;
  return ZERO_TRUST_SECURITY_PATTERNS.some(pattern => pattern.test(combined));
}

function checkRateLimit(nowMs: number): boolean {
  while (queryTimestamps.length > 0 && nowMs - queryTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
    queryTimestamps.shift();
  }
  if (queryTimestamps.length >= RATE_LIMIT_MAX_QUERIES) {
    return false;
  }
  queryTimestamps.push(nowMs);
  return true;
}

/* -------------------------------------------------------------------------- */
/* Stage 2: Offline Local DB Data Reader (0 Cloud Reads, Strict shopId Scope) */
/* -------------------------------------------------------------------------- */

function readLocalShopArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function isActiveRecord(rec: any): boolean {
  if (!rec || typeof rec !== 'object') return false;
  if (rec.deleted === true || rec.is_deleted === true || rec.isDeleted === true) return false;
  const st = String(rec.status || '').toLowerCase();
  if (st === 'deleted' || st === 'cancelled' || st === 'canceled') return false;
  return true;
}

function formatDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayLocal(date: Date): string {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() - 1);
  return formatDateLocal(d);
}

function resolveOfflineShopData(snapshot: OfflineShopDataSnapshot, now: Date) {
  const shopId = snapshot.shopId || 'default';
  const todayDate = snapshot.todayDate || formatDateLocal(now);
  const yesterdayDate = snapshot.yesterdayDate || getYesterdayLocal(now);

  const dailyTransactions = (
    snapshot.dailyTransactions !== undefined
      ? snapshot.dailyTransactions
      : readLocalShopArray<DailyTransaction>(`taj_pos_${shopId}_daily_tx`)
  ).filter(isActiveRecord);

  const backCashTransactions = (
    snapshot.backCashTransactions !== undefined
      ? snapshot.backCashTransactions
      : readLocalShopArray<BackCashTransaction>(`taj_pos_${shopId}_back_tx`)
  ).filter(isActiveRecord);

  const customerBills = (
    snapshot.customerBills !== undefined
      ? snapshot.customerBills
      : readLocalShopArray<CustomerBill>(`taj_pos_${shopId}_customers`)
  ).filter(isActiveRecord);

  const wholesalerBills = (
    snapshot.wholesalerBills !== undefined
      ? snapshot.wholesalerBills
      : readLocalShopArray<WholesalerBill>(`taj_pos_${shopId}_wholesalers`)
  ).filter(isActiveRecord);

  const rawEasyload =
    snapshot.easyloadRecords !== undefined
      ? snapshot.easyloadRecords
      : (() => {
          if (typeof window === 'undefined') return [];
          try {
            const raw = window.localStorage.getItem(`taj_pos_${shopId}_easyload`);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed as EasyloadRecord[];
            if (parsed && typeof parsed === 'object') {
              return Object.values(parsed) as EasyloadRecord[];
            }
            return [];
          } catch {
            return [];
          }
        })();

  const easyloadRecords = (
    Array.isArray(rawEasyload) ? rawEasyload : Object.values(rawEasyload || {})
  ).filter(isActiveRecord);

  const easyloadCommissionConfig: EasyloadCommissionConfig | undefined =
    snapshot.easyloadCommissionConfig !== undefined
      ? snapshot.easyloadCommissionConfig
        ? normalizeEasyloadCommissionConfig(snapshot.easyloadCommissionConfig)
        : undefined
      : (() => {
          if (typeof window === 'undefined') return undefined;
          try {
            const raw = window.localStorage.getItem(`taj_pos_${shopId}_easyload_commissions`);
            if (!raw) return undefined;
            return normalizeEasyloadCommissionConfig(JSON.parse(raw));
          } catch {
            return undefined;
          }
        })();

  const bottleItems = (
    snapshot.bottleItems !== undefined
      ? snapshot.bottleItems
      : readLocalShopArray<BottleItem>(`taj_pos_${shopId}_bottles`)
  ).filter(isActiveRecord);

  const reminders = (
    snapshot.reminders !== undefined
      ? snapshot.reminders
      : readLocalShopArray<ShopReminder>(`taj_pos_reminders_${shopId}`)
  ).filter(isActiveRecord);

  return {
    shopId,
    shopName: snapshot.shopName || 'NH POS Shop',
    todayDate,
    yesterdayDate,
    monthPrefix: todayDate.slice(0, 7),
    dailyTransactions,
    backCashTransactions,
    customerBills,
    wholesalerBills,
    easyloadRecords,
    easyloadCommissionConfig,
    bottleItems,
    reminders
  };
}

/* -------------------------------------------------------------------------- */
/* Formatting & Helpers                                                       */
/* -------------------------------------------------------------------------- */

function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

function formatTimeHHMM(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function safeAction(view?: SafeGuideActionView): SafeGuideActionView | undefined {
  if (!view) return undefined;
  return isAllowlistedActionView(view) ? view : undefined;
}

function buildModuleLockedReply(
  lang: GuideLang,
  lockedBy: 'super_admin' | 'admin' | undefined,
  moduleNameEn: string,
  moduleNameUr: string
): SmartAssistantReply {
  const isSuper = lockedBy === 'super_admin';
  if (lang === 'ur') {
    return {
      intent: 'module_locked',
      blockedReason: 'module_locked',
      title: isSuper ? 'فیچر دستیاب نہیں ہے' : 'یہ سیکشن لاک ہے',
      body: isSuper
        ? `${moduleNameUr} اس دکان کیلئے سپر ایڈمن کی جانب سے غیر فعال (Disabled) ہے۔ مزید معلومات کیلئے اپنے سپر ایڈمن / سافٹ ویئر پرووائیڈر سے رابطہ کریں۔`
        : `${moduleNameUr} آپ کے اکاؤنٹ کیلئے دکان کے ایڈمن کی جانب سے لاک (Locked) ہے۔ ان لاک کروانے کیلئے اپنے ایڈمن سے رابطہ کریں۔`
    };
  }
  return {
    intent: 'module_locked',
    blockedReason: 'module_locked',
    title: isSuper ? 'Feature Not Available' : 'Section Restricted',
    body: isSuper
      ? `${moduleNameEn} is currently disabled for this shop. Please contact your Super Admin / Software Provider to enable it.`
      : `${moduleNameEn} is restricted for your account by your Store Admin. Please contact your Store Admin for access.`
  };
}

function buildRbacBlockedReply(lang: GuideLang, topicEn: string, topicUr: string): SmartAssistantReply {
  if (lang === 'ur') {
    return {
      intent: 'rbac_blocked',
      blockedReason: 'rbac',
      title: 'صرف مالک / ایڈمن کیلئے محفوظ',
      body: `${topicUr} کی تفصیل صرف دکان کے مالک (Admin) اکاؤنٹ کیلئے محفوظ ہے۔ آپ اپنے رول کے مطابق سیل، کھاتہ، ایزی لوڈ یا اسٹاک کے بارے میں پوچھ سکتے ہیں۔`
    };
  }
  return {
    intent: 'rbac_blocked',
    blockedReason: 'rbac',
    title: 'Owner / Admin Access Only',
    body: `${topicEn} is restricted to the Store Owner / Admin account for business privacy. You can ask about sales, customer khata, EasyLoad, stock, or how to use your permitted screens.`
  };
}

function checkModule(
  moduleId: string,
  isModuleUnlocked?: ModuleLockChecker
): { unlocked: boolean; lockedBy?: 'super_admin' | 'admin' } {
  if (!isModuleUnlocked) return { unlocked: true };
  return isModuleUnlocked(moduleId);
}

/* -------------------------------------------------------------------------- */
/* Greeting Stripping & Intent Detection                                      */
/* -------------------------------------------------------------------------- */

const GREETING_PREFIX_RE =
  /^(?:assalam[\s-]*o[\s-]*alaikum|as[\s-]*salam[\s-]*o[\s-]*alaikum|assalamu[\s-]*alaikum|salam|salaam|aoa|hi+|hello+|hey+|good\s+(?:morning|afternoon|evening)|السلام\s*علیکم|سلام|ہیلو|ہائے)[\s,!?.:-]*/i;

function stripGreetingPrefix(text: string): { hadGreeting: boolean; remainder: string } {
  const trimmed = text.trim();
  const match = trimmed.match(GREETING_PREFIX_RE);
  if (!match) return { hadGreeting: false, remainder: trimmed };
  return {
    hadGreeting: true,
    remainder: trimmed.slice(match[0].length).trim()
  };
}

function isHowToQuestion(q: string): boolean {
  return /\b(how\s+to|how\s+do\s+i|how\s+can\s+i|how\s+does|guide|tutorial|steps|example|examples|misaal|misal|samjhao|samjhayein|explain|working|kaise|kesay|kese|tareeqa|tarika|kaise\s+kaam|kesay\s+kaam|kya\s+kaam|kaise\s+kare|kaise\s+banay|kaise\s+add|use\s+ai\s+bot|kya\s+kar\s+sakt)\b|کیسے|طریقہ|گائیڈ|مثال|سمجھائیں|کام\s*کرتا/i.test(
    q
  );
}

/* -------------------------------------------------------------------------- */
/* Role-Based 1-Tap Quick Suggestion Chips                                    */
/* -------------------------------------------------------------------------- */

export function getQuickSuggestionChips(options: {
  role: GuideRole;
  isModuleUnlocked?: ModuleLockChecker;
}): SmartAssistantChip[] {
  const { role, isModuleUnlocked } = options;
  const chips: SmartAssistantChip[] = [];

  if (checkModule('customer', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'pending_khata',
      labelEn: 'Pending Khata',
      labelUr: 'باقی ادھار',
      queryEn: 'Which customers have pending payments?',
      queryUr: 'کن گاہکوں سے پیسے لینے ہیں؟'
    });
  }

  if (checkModule('daily_cash', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'today_sale',
      labelEn: "Today's Sale",
      labelUr: 'آج کی سیل',
      queryEn: "Show today's sales summary",
      queryUr: 'آج کی سیل بتائیں'
    });
  }

  if (checkModule('easyload', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'easyload_jazzcash',
      labelEn: 'EasyLoad & JazzCash',
      labelUr: 'ایزی لوڈ اور جاز کیش',
      queryEn: 'Show EasyLoad and JazzCash commission',
      queryUr: 'ایزی لوڈ اور جاز کیش کمیشن بتائیں'
    });
  }

  if ((role === 'admin' || role === 'manager') && checkModule('wholesaler', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'wholesaler_payable',
      labelEn: 'Wholesaler Payable',
      labelUr: 'ہول سیلر بقایا',
      queryEn: 'How much payable to wholesalers?',
      queryUr: 'ہول سیلرز کو کتنے پیسے دینے ہیں؟'
    });
  }

  if (checkModule('bottle_stock', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'low_stock',
      labelEn: 'Low Stock Items',
      labelUr: 'کم اسٹاک',
      queryEn: 'Show low stock items',
      queryUr: 'کم اسٹاک آئٹمز دکھائیں'
    });
  }

  if (checkModule('reminders', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'reminders',
      labelEn: 'Reminders',
      labelUr: 'ریمائنڈرز',
      queryEn: 'Show pending reminders',
      queryUr: 'پینڈنگ ریمائنڈرز دکھائیں'
    });
  }

  if (role === 'admin' && checkModule('monthly_summary', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'monthly_profit',
      labelEn: 'Monthly Bachat',
      labelUr: 'ماہانہ بچت',
      queryEn: 'Show monthly profit and bachat overview',
      queryUr: 'ماہانہ بچت اور منافع بتائیں'
    });
  }

  return chips;
}

/* -------------------------------------------------------------------------- */
/* Main Offline 4-Stage Query Engine                                          */
/* -------------------------------------------------------------------------- */

export function processSmartAssistantQuery(ctx: SmartAssistantQueryContext): SmartAssistantReply {
  const now = ctx.now || new Date();
  const lang: GuideLang = ctx.lang === 'ur' ? 'ur' : 'en';
  const role: GuideRole = normalizeGuideRole(ctx.role, ctx.isGoogleUser);
  const isOwner = role === 'admin';
  const verifiedLabel =
    lang === 'ur'
      ? `تصدیق شدہ · آف لائن ${formatTimeHHMM(now)}`
      : `Verified · Synced ${formatTimeHHMM(now)}`;

  // 1. Rate Limit Guard
  if (!ctx.bypassRateLimit && !checkRateLimit(now.getTime())) {
    return {
      intent: 'rate_limit',
      blockedReason: 'rate_limit',
      title: lang === 'ur' ? 'براہ کرم تھوڑا انتظار کریں' : 'Too Many Messages',
      body:
        lang === 'ur'
          ? 'آپ نے بہت تیزی سے کافی پیغامات بھیجے ہیں۔ سیکیورٹی کی وجہ سے چند سیکنڈ بعد دوبارہ کوشش کریں۔'
          : 'You sent too many messages in a short time. For security protection, please wait a few seconds before asking again.'
    };
  }

  // 2. Stage 1 — Zero-Trust Sanitization & Security Firewall
  const sanitized = sanitizeAssistantQuery(ctx.rawQuery);

  if (isSecurityBlockedQuery(ctx.rawQuery, sanitized)) {
    return {
      intent: 'security_blocked',
      blockedReason: 'security',
      title: lang === 'ur' ? 'محفوظ سیکیورٹی پابندی' : 'Request Protected by Security Policy',
      body:
        lang === 'ur'
          ? 'معذرت، میں سسٹم کوڈ، سیکیورٹی رولز، سرور کوٹہ، پاس ورڈز یا کسی دوسری دکان کی معلومات فراہم نہیں کر سکتا۔ آپ صرف اپنی موجودہ دکان کی سیل، کھاتہ، ایزی لوڈ، اسٹاک یا یوزر گائیڈ کے بارے میں پوچھ سکتے ہیں۔'
          : 'Sorry, I cannot share system internals, security rules, server quotas, passwords, or other shops’ data. I can only assist with your active shop’s sales, khata, EasyLoad/JazzCash, stock, or user guide.'
    };
  }

  if (!sanitized) {
    return {
      intent: 'empty',
      title: lang === 'ur' ? 'اپنا سوال لکھیں' : 'How can I help?',
      body:
        lang === 'ur'
          ? 'آج کی سیل، کسٹمر ادھار، ہول سیلر بقایا، ایزی لوڈ/جاز کیش یا کم اسٹاک کے بارے میں پوچھیں۔'
          : 'Ask about today’s sales, pending customer khata, wholesaler payables, EasyLoad/JazzCash, or low stock.'
    };
  }

  // 3. Greeting Stripping
  const { hadGreeting, remainder } = stripGreetingPrefix(sanitized);
  if (hadGreeting && !remainder) {
    return {
      intent: 'greeting',
      title:
        lang === 'ur'
          ? 'وعلیکم السلام! میں آپ کی کیا مدد کر سکتا ہوں؟'
          : 'Wa-Alaikum-Assalam! How can I help?',
      body:
        lang === 'ur'
          ? 'مجھ سے اپنی دکان کا باقی ادھار، آج کی سیل، ہول سیلر بل، ایزی لوڈ اور جاز کیش کمیشن، کم اسٹاک یا کسی بھی اسکرین کا طریقہ پوچھیں۔'
          : 'Ask me about your active shop’s pending khata, today’s sales, wholesaler bills, EasyLoad & JazzCash commission, low stock alerts, or how to use any screen.',
      verifiedLabel
    };
  }

  const query = (remainder || sanitized).toLowerCase();
  const data = resolveOfflineShopData(ctx.snapshot, now);
  const greetingPrefix = hadGreeting
    ? lang === 'ur'
      ? 'وعلیکم السلام! '
      : 'Wa-Alaikum-Assalam! '
    : '';

  // 4. Stage 3 — Bilingual Live Record Intent Router (skip data intents if user explicitly asks "how to")
  const explicitHowTo = isHowToQuestion(query);

  if (!explicitHowTo) {
    // 4A. Profit / Monthly Bachat (STRICT OWNER-ONLY RBAC)
    if (
      /\b(profit|bachat|munafa|net\s+income|earning|kamai|monthly\s+summary|monthly\s+report)\b|منافع|بچت|کمائی|ماہانہ\s*خلاصہ/i.test(
        query
      )
    ) {
      if (!isOwner) {
        return buildRbacBlockedReply(lang, 'Monthly Profit & Bachat analytics', 'ماہانہ منافع اور بچت');
      }
      const mod = checkModule('monthly_summary', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Monthly Summary & Profit', 'ماہانہ خلاصہ اور منافع');
      }

      const monthTx = data.dailyTransactions.filter(t => t.transaction_date?.startsWith(data.monthPrefix));
      const monthCashIn = monthTx
        .filter(t => t.type === 'in' || t.type === 'bill_add' || t.type === 'payment')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const monthCashOut = monthTx
        .filter(t => t.type === 'out')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const monthLoadCommission = data.easyloadRecords
        .filter(r => r.date_recorded?.startsWith(data.monthPrefix))
        .reduce((s, r) => s + (Number(r.total_commission_earned) || 0), 0);
      const monthWalletCommission = data.backCashTransactions
        .filter(t => t.transaction_date?.startsWith(data.monthPrefix) && t.type === 'commission')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const netCashFlow = monthCashIn - monthCashOut;

      return {
        intent: 'profit_overview',
        usesRecords: true,
        title: lang === 'ur' ? 'ماہانہ بچت اور منافع خلاصہ' : 'Monthly Bachat & Profit Overview',
        body:
          lang === 'ur'
            ? `${greetingPrefix}اس مہینے (${data.monthPrefix}) کا آف لائن ریکارڈ خلاصہ:`
            : `${greetingPrefix}Offline summary for ${data.monthPrefix} from your local shop ledger:`,
        rows: [
          { label: lang === 'ur' ? 'ماہانہ کیش ان (سیل/وصولی)' : 'Monthly Cash In', value: formatPkr(monthCashIn), emphasis: 'positive' },
          { label: lang === 'ur' ? 'ماہانہ اخراجات (کیش آؤٹ)' : 'Monthly Expenses', value: formatPkr(monthCashOut), emphasis: 'danger' },
          { label: lang === 'ur' ? 'ایزی لوڈ + جاز کیش کمیشن' : 'EasyLoad & Wallet Commission', value: formatPkr(monthLoadCommission + monthWalletCommission), emphasis: 'positive' },
          { label: lang === 'ur' ? 'خالص کیش فلو (ان − آؤٹ)' : 'Net Cash Flow (In − Out)', value: formatPkr(netCashFlow), emphasis: netCashFlow >= 0 ? 'positive' : 'danger' }
        ],
        actionView: safeAction('monthly_summary'),
        actionLabel: lang === 'ur' ? 'ماہانہ خلاصہ کھولیں ←' : 'Open Monthly Summary →',
        verifiedLabel
      };
    }

    // 4B. Expenses / Kharcha (Admin sees all Shop + Back + Merged; Staff sees strictly their own expenses)
    if (/\b(expense|expenses|kharcha|kharchay|spending|cash\s*out|kitna\s+kharch)\b|خرچہ|اخراجات|کیش\s*آؤٹ/i.test(query)) {
      const mod = checkModule('expenses', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Expenses Manager', 'اخراجات مینیجر');
      }

      const myUserKey = String(ctx.username || '').trim().toLowerCase();
      const userFilter = isOwner ? 'all' : myUserKey || 'staff';
      const todayExp = buildExpenseIncomeReport({
        dailyTransactions: data.dailyTransactions,
        backCashTransactions: data.backCashTransactions,
        fromDate: data.todayDate,
        toDate: data.todayDate,
        userFilter
      });
      const monthFrom = `${data.monthPrefix}-01`;
      const monthExp = buildExpenseIncomeReport({
        dailyTransactions: data.dailyTransactions,
        backCashTransactions: data.backCashTransactions,
        fromDate: monthFrom,
        toDate: data.todayDate,
        userFilter
      });

      return {
        intent: 'expenses',
        usesRecords: true,
        title: lang === 'ur' ? 'اخراجات کا خلاصہ (شاپ و بیک کیش)' : 'Expenses Summary (Shop & Back Cash)',
        body: isOwner
          ? lang === 'ur'
            ? `${greetingPrefix}آج (${data.todayDate}) اور اس مہینے کے شاپ کیش و بیک کیش اخراجات:`
            : `${greetingPrefix}Today’s and monthly Shop Cash & Back Cash expenses:`
          : lang === 'ur'
          ? `${greetingPrefix}آپ کے اپنے ریکارڈ کردہ اخراجات (${data.todayDate} اور اس مہینے):`
          : `${greetingPrefix}Your own recorded expenses (today and this month):`,
        rows: [
          {
            label: lang === 'ur' ? 'آج شاپ کیش خرچ' : "Today's Shop Cash Expense",
            value: `${formatPkr(todayExp.shopCash.expenseTotal)} (${todayExp.shopCash.expenseCount})`,
            emphasis: todayExp.shopCash.expenseTotal > 0 ? 'warning' : 'neutral'
          },
          {
            label: lang === 'ur' ? 'آج بیک کیش خرچ' : "Today's Back Cash Expense",
            value: `${formatPkr(todayExp.backCash.expenseTotal)} (${todayExp.backCash.expenseCount})`,
            emphasis: todayExp.backCash.expenseTotal > 0 ? 'warning' : 'neutral'
          },
          {
            label: lang === 'ur' ? 'آج کل مجموعی خرچ' : "Today's Merged Total",
            value: `${formatPkr(todayExp.merged.expenseTotal)} (${todayExp.merged.expenseCount})`,
            emphasis: 'danger'
          },
          {
            label: lang === 'ur' ? 'اس مہینے کا مجموعی خرچ' : 'This Month Merged Total',
            value: `${formatPkr(monthExp.merged.expenseTotal)} (${monthExp.merged.expenseCount})`,
            emphasis: 'danger'
          }
        ],
        actionView: safeAction('expenses'),
        actionLabel: lang === 'ur' ? 'اخراجات مینیجر کھولیں ←' : 'Open Expenses →',
        verifiedLabel
      };
    }

    // 4C. Owner Back Cash Safe Vault (RBAC: Admin & unlocked Manager only)
    if (/\b(back\s*cash|safe\s*cash|owner\s*reserve|vault\s*balance|safe\s*balance)\b|بیک\s*کیش|محفوظ\s*کیش/i.test(query)) {
      if (role !== 'admin' && role !== 'manager') {
        return buildRbacBlockedReply(lang, 'Owner Back Cash Safe Reserve', 'مالک کا بیک کیش ریزرو');
      }
      const mod = checkModule('back_cash', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Back Cash Manager', 'بیک کیش مینیجر');
      }

      const todayBack = data.backCashTransactions.filter(t => t.transaction_date === data.todayDate);
      const receiving = todayBack
        .filter(t => t.type === 'receiving' || t.type === 'opening' || t.type === 'transfer_from_shop')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const payouts = todayBack
        .filter(t => t.type === 'out' || t.type === 'transfer_to_shop' || t.type === 'closing_minus')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const commission = todayBack
        .filter(t => t.type === 'commission')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);

      return {
        intent: 'back_cash_summary',
        usesRecords: true,
        title: lang === 'ur' ? 'بیک کیش خلاصہ (آج)' : "Back Cash Summary (Today)",
        body:
          lang === 'ur'
            ? `${greetingPrefix}آج (${data.todayDate}) کے بیک کیش کی تفصیل:`
            : `${greetingPrefix}Today’s Back Cash safe entries (${data.todayDate}):`,
        rows: [
          { label: lang === 'ur' ? 'کل ریسیونگ / آمد' : 'Receiving / Inflow', value: formatPkr(receiving), emphasis: 'positive' },
          { label: lang === 'ur' ? 'کل آؤٹ / ٹرانسفر' : 'Payouts / Outflow', value: formatPkr(payouts), emphasis: 'warning' },
          { label: lang === 'ur' ? 'آج کا کمیشن' : "Today's Commission", value: formatPkr(commission), emphasis: 'positive' },
          { label: lang === 'ur' ? 'آج کا نیٹ بیک کیش' : 'Today Net Back Cash', value: formatPkr(receiving + commission - payouts), emphasis: 'neutral' }
        ],
        actionView: safeAction('back_cash'),
        actionLabel: lang === 'ur' ? 'بیک کیش کھولیں ←' : 'Open Back Cash →',
        verifiedLabel
      };
    }

    // 4D. Bill / Invoice Number Lookup (e.g., "bill #105", "invoice 204")
    const billMatch = query.match(/(?:bill|invoice|inv|بل|انوائس)\s*(?:no\.?|number|#)?\s*#?([a-z0-9-]{2,20})/i);
    if (billMatch && /\d/.test(billMatch[1])) {
      const targetNum = billMatch[1].toLowerCase().replace(/^#/, '');
      const custUnlocked = checkModule('customer', ctx.isModuleUnlocked).unlocked;
      const wholeUnlocked = checkModule('wholesaler', ctx.isModuleUnlocked).unlocked;

      const custBill = custUnlocked
        ? data.customerBills.find(
            b =>
              String(b.invoice_number || '').toLowerCase().replace(/^#/, '') === targetNum ||
              String(b.id || '').toLowerCase() === targetNum
          )
        : undefined;

      if (custBill) {
        return {
          intent: 'bill_lookup',
          usesRecords: true,
          title: lang === 'ur' ? `کسٹمر بل #${custBill.invoice_number || custBill.id}` : `Customer Bill #${custBill.invoice_number || custBill.id}`,
          body:
            lang === 'ur'
              ? `${greetingPrefix}گاہک: ${custBill.customer_name} (${custBill.created_date})`
              : `${greetingPrefix}Customer: ${custBill.customer_name} (${custBill.created_date})`,
          rows: [
            { label: lang === 'ur' ? 'کل بل' : 'Total Bill', value: formatPkr(custBill.total_bill) },
            { label: lang === 'ur' ? 'وصول شدہ' : 'Received', value: formatPkr(custBill.total_received || 0), emphasis: 'positive' },
            { label: lang === 'ur' ? 'باقی ادھار' : 'Remaining Balance', value: formatPkr(custBill.remaining_balance), emphasis: custBill.remaining_balance > 0 ? 'danger' : 'positive' },
            { label: lang === 'ur' ? 'اسٹیٹس' : 'Status', value: custBill.status === 'paid' ? (lang === 'ur' ? 'مکمل ادا (Paid)' : 'Paid') : (lang === 'ur' ? 'باقی (Pending)' : 'Pending') }
          ],
          actionView: safeAction('customer'),
          actionLabel: lang === 'ur' ? 'کسٹمر کھاتہ کھولیں ←' : 'Open Customer Khata →',
          verifiedLabel
        };
      }

      const wholeBill = wholeUnlocked
        ? data.wholesalerBills.find(
            b =>
              String(b.invoice_number || '').toLowerCase().replace(/^#/, '') === targetNum ||
              String(b.id || '').toLowerCase() === targetNum
          )
        : undefined;

      if (wholeBill) {
        return {
          intent: 'bill_lookup',
          usesRecords: true,
          title: lang === 'ur' ? `ہول سیلر بل #${wholeBill.invoice_number || wholeBill.id}` : `Wholesaler Bill #${wholeBill.invoice_number || wholeBill.id}`,
          body:
            lang === 'ur'
              ? `${greetingPrefix}ہول سیلر / ایجنسی: ${wholeBill.customer_name} (${wholeBill.created_date})`
              : `${greetingPrefix}Wholesaler / Dealer: ${wholeBill.customer_name} (${wholeBill.created_date})`,
          rows: [
            { label: lang === 'ur' ? 'کل بل' : 'Total Bill', value: formatPkr(wholeBill.total_bill) },
            { label: lang === 'ur' ? 'ادا شدہ' : 'Paid', value: formatPkr(wholeBill.total_paid || 0), emphasis: 'positive' },
            { label: lang === 'ur' ? 'باقی واجب الادا' : 'Remaining Payable', value: formatPkr(wholeBill.remaining_balance), emphasis: wholeBill.remaining_balance > 0 ? 'warning' : 'positive' },
            { label: lang === 'ur' ? 'اسٹیٹس' : 'Status', value: wholeBill.status === 'paid' ? (lang === 'ur' ? 'مکمل ادا (Paid)' : 'Paid') : (lang === 'ur' ? 'باقی (Pending)' : 'Pending') }
          ],
          actionView: safeAction('wholesaler'),
          actionLabel: lang === 'ur' ? 'ہول سیلر کھاتہ کھولیں ←' : 'Open Wholesaler Ledger →',
          verifiedLabel
        };
      }

      return {
        intent: 'bill_lookup',
        usesRecords: true,
        title: lang === 'ur' ? `بل #${billMatch[1]} نہیں ملا` : `Bill #${billMatch[1]} Not Found`,
        body:
          lang === 'ur'
            ? `لوکل ریکارڈ میں بل نمبر #${billMatch[1]} موجود نہیں ہے۔ برائے مہربانی کسٹمر یا ہول سیلر کھاتہ میں نمبر چیک کریں۔`
            : `No active customer or wholesaler bill matched #${billMatch[1]} in your offline records.`,
        actionView: safeAction('customer'),
        actionLabel: lang === 'ur' ? 'کسٹمر کھاتہ کھولیں ←' : 'Open Customer Khata →',
        verifiedLabel
      };
    }

    // 4E-0. EasyLoad Purchase Report (Cash Paid, SIM Received, 2.4% Commission)
    if (
      /\b(easyload\s+purchase\s+report|load\s+purchase\s+report|purchase\s+report|kitna\s+load\s+khareed|load\s+khareeda|easyload\s+purchases?)\b|ایزی\s*لوڈ\s*خریداری\s*رپورٹ|لوڈ\s*خریداری/i.test(
        query
      )
    ) {
      const loadMod = checkModule('easyload', ctx.isModuleUnlocked);
      if (!loadMod.unlocked) {
        return buildModuleLockedReply(lang, loadMod.lockedBy, 'EasyLoad Ledger', 'ایزی لوڈ کھاتہ');
      }
      const repMod = checkModule('reports', ctx.isModuleUnlocked);
      if (!repMod.unlocked) {
        return buildModuleLockedReply(lang, repMod.lockedBy, 'Reports Center', 'رپورٹس سینٹر');
      }

      const recordMap: Record<string, EasyloadRecord> = {};
      for (const rec of data.easyloadRecords) {
        if (rec?.date_recorded) {
          recordMap[rec.date_recorded] = rec;
        }
      }

      const isTodayOnly = /\b(today|aaj)\b|آج/i.test(query);
      const isMonthOnly = /\b(month|monthly|mahina|mahinay)\b|ماہانہ|مہینے/i.test(query);
      const fromDate = isTodayOnly
        ? data.todayDate
        : isMonthOnly
        ? `${data.monthPrefix}-01`
        : undefined;
      const toDate = isTodayOnly || isMonthOnly ? data.todayDate : undefined;

      const report = buildEasyloadPurchaseReport({
        dailyTransactions: data.dailyTransactions,
        easyloadRecords: recordMap,
        commissionConfig: data.easyloadCommissionConfig,
        fromDate,
        toDate
      });

      const periodLabelEn = isTodayOnly
        ? `Today (${data.todayDate})`
        : isMonthOnly
        ? `This Month (${data.monthPrefix})`
        : 'All Offline Records';
      const periodLabelUr = isTodayOnly
        ? `آج (${data.todayDate})`
        : isMonthOnly
        ? `اس مہینے (${data.monthPrefix})`
        : 'مکمل آف لائن ریکارڈ';

      if (report.grandTotals.totalEntries === 0) {
        return {
          intent: 'easyload_purchase_report',
          usesRecords: true,
          title: lang === 'ur' ? 'ایزی لوڈ خریداری رپورٹ خالی ہے' : 'No EasyLoad Purchases Found',
          body:
            lang === 'ur'
              ? `${greetingPrefix}${periodLabelUr} میں کوئی ایزی لوڈ خریداری ریکارڈ نہیں ملی۔`
              : `${greetingPrefix}No EasyLoad purchases recorded for ${periodLabelEn}.`,
          actionView: safeAction('reports'),
          actionLabel: lang === 'ur' ? 'رپورٹس سینٹر کھولیں ←' : 'Open Reports Center →',
          verifiedLabel
        };
      }

      const rateLabel = report.grandTotals.rateSummaryLabel;
      const rows: SmartAssistantRow[] = [
        {
          label: lang === 'ur' ? 'کل کیش ادائیگی' : 'Total Cash Paid',
          value: formatPkr(report.grandTotals.totalPaid),
          emphasis: 'neutral'
        },
        {
          label: lang === 'ur' ? `سم بیلنس موصول (${rateLabel} سمیت)` : 'SIM Balance Received',
          value: formatPkr(report.grandTotals.totalReceived),
          emphasis: 'positive'
        },
        {
          label: lang === 'ur' ? `کل کمیشن منافع (${rateLabel})` : `Commission Earned (${rateLabel})`,
          value: formatPkr(report.grandTotals.totalCommission),
          emphasis: 'positive'
        },
        {
          label: lang === 'ur' ? 'انٹریز / فعال دن' : 'Entries / Active Days',
          value: `${report.grandTotals.totalEntries} / ${report.grandTotals.activeDays}`
        }
      ];

      if (report.networkTotals.jazz.received > 0) {
        rows.push({ label: 'Jazz Received', value: formatPkr(report.networkTotals.jazz.received) });
      }
      if (report.networkTotals.telenor.received > 0) {
        rows.push({ label: 'Telenor Received', value: formatPkr(report.networkTotals.telenor.received) });
      }
      if (report.networkTotals.zong.received > 0) {
        rows.push({ label: 'Zong Received', value: formatPkr(report.networkTotals.zong.received) });
      }
      if (report.networkTotals.ufone.received > 0) {
        rows.push({ label: 'Ufone Received', value: formatPkr(report.networkTotals.ufone.received) });
      }

      return {
        intent: 'easyload_purchase_report',
        usesRecords: true,
        title: lang === 'ur' ? 'ایزی لوڈ خریداری رپورٹ' : 'EasyLoad Purchase Report',
        body:
          lang === 'ur'
            ? `${greetingPrefix}${periodLabelUr} کی ایزی لوڈ خریداری تفصیل:`
            : `${greetingPrefix}EasyLoad purchase report summary (${periodLabelEn}):`,
        rows,
        actionView: safeAction('reports'),
        actionLabel: lang === 'ur' ? 'رپورٹس سینٹر کھولیں ←' : 'Open Reports Center →',
        verifiedLabel
      };
    }

    // 4E. EasyLoad & JazzCash Sending / Receiving / Commission
    if (
      /\b(easyload|easy\s*load|jazz\s*cash|jazzcash|easypaisa|easy\s*paisa|jazz|zong|ufone|telenor|load\s+sale|sim\s+balance|commission|sending|receiving)\b|ایزی\s*لوڈ|جاز\s*کیش|ایزی\s*پیسہ|زونگ|یوفون|ٹیلی\s*نار|کمیشن|سینڈنگ|ریسیونگ/i.test(
        query
      )
    ) {
      const loadMod = checkModule('easyload', ctx.isModuleUnlocked);
      if (!loadMod.unlocked) {
        return buildModuleLockedReply(lang, loadMod.lockedBy, 'EasyLoad Ledger', 'ایزی لوڈ کھاتہ');
      }

      const todayLoad =
        data.easyloadRecords.find(r => r.date_recorded === data.todayDate) ||
        [...data.easyloadRecords].sort((a, b) => (b.date_recorded || '').localeCompare(a.date_recorded || ''))[0];

      const calcNet = (o?: number, p?: number, c?: number) =>
        Math.max(0, (Number(o) || 0) + (Number(p) || 0) - (Number(c) || 0));

      const jazzSale = todayLoad ? calcNet(todayLoad.jazz_opening, todayLoad.jazz_purchase, todayLoad.jazz_closing) : 0;
      const telenorSale = todayLoad ? calcNet(todayLoad.telenor_opening, todayLoad.telenor_purchase, todayLoad.telenor_closing) : 0;
      const zongSale = todayLoad ? calcNet(todayLoad.zong_opening, todayLoad.zong_purchase, todayLoad.zong_closing) : 0;
      const ufoneSale = todayLoad ? calcNet(todayLoad.ufone_opening, todayLoad.ufone_purchase, todayLoad.ufone_closing) : 0;
      const totalLoadSale = jazzSale + telenorSale + zongSale + ufoneSale;
      const loadCommission = todayLoad ? Number(todayLoad.total_commission_earned) || 0 : 0;

      const backModUnlocked = checkModule('back_cash', ctx.isModuleUnlocked).unlocked;
      const todayWallet = backModUnlocked
        ? data.backCashTransactions.filter(t => t.transaction_date === data.todayDate)
        : [];
      const walletReceiving = todayWallet
        .filter(t => t.type === 'receiving')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const walletSending = todayWallet
        .filter(t => t.type === 'out' && t.extra_fields?.is_expense !== true)
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const walletCommission = todayWallet
        .filter(t => t.type === 'commission')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);

      if (!todayLoad && todayWallet.length === 0) {
        return {
          intent: 'easyload_jazzcash',
          usesRecords: true,
          title: lang === 'ur' ? 'ایزی لوڈ / جاز کیش ریکارڈ خالی ہے' : 'No EasyLoad / JazzCash Record Yet',
          body:
            lang === 'ur'
              ? `${greetingPrefix}آج کا ایزی لوڈ یا جاز کیش ریکارڈ ابھی درج نہیں ہوا۔ ایزی لوڈ کھاتہ کھول کر اوپننگ/کلوزنگ بیلنس درج کریں۔`
              : `${greetingPrefix}No EasyLoad or JazzCash entry has been saved yet. Open EasyLoad Ledger to enter SIM balances.`,
          actionView: safeAction('easyload'),
          actionLabel: lang === 'ur' ? 'ایزی لوڈ کھاتہ کھولیں ←' : 'Open EasyLoad Ledger →',
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [];
      if (todayLoad) {
        rows.push(
          { label: `Jazz / Telenor`, value: `${formatPkr(jazzSale)} / ${formatPkr(telenorSale)}` },
          { label: `Zong / Ufone`, value: `${formatPkr(zongSale)} / ${formatPkr(ufoneSale)}` },
          { label: lang === 'ur' ? 'کل ایزی لوڈ سیل' : 'Total EasyLoad Sale', value: formatPkr(totalLoadSale), emphasis: 'positive' },
          { label: lang === 'ur' ? 'ایزی لوڈ کمیشن' : 'EasyLoad Commission', value: formatPkr(loadCommission), emphasis: 'positive' }
        );
      }
      if (backModUnlocked && (walletReceiving > 0 || walletSending > 0 || walletCommission > 0)) {
        rows.push(
          { label: lang === 'ur' ? 'آج ریسیونگ / سینڈنگ' : 'Today Receiving / Sending', value: `${formatPkr(walletReceiving)} / ${formatPkr(walletSending)}` },
          { label: lang === 'ur' ? 'مجموعی کمیشن (لوڈ + والٹ)' : 'Total Commission (Load + Wallet)', value: formatPkr(loadCommission + walletCommission), emphasis: 'positive' }
        );
      }

      return {
        intent: 'easyload_jazzcash',
        usesRecords: true,
        title: lang === 'ur' ? 'ایزی لوڈ اور جاز کیش خلاصہ' : 'EasyLoad & JazzCash Summary',
        body:
          lang === 'ur'
            ? `${greetingPrefix}ریکارڈ تاریخ: ${todayLoad?.date_recorded || data.todayDate}`
            : `${greetingPrefix}Latest offline register (${todayLoad?.date_recorded || data.todayDate}):`,
        rows,
        actionView: safeAction('easyload'),
        actionLabel: lang === 'ur' ? 'ایزی لوڈ کھاتہ کھولیں ←' : 'Open EasyLoad Ledger →',
        verifiedLabel
      };
    }

    // 4F. Today's Khata Recovery (Wasooli)
    if (/\b(wasooli|vasooli|recovery|recoveries|kitni\s+wasooli|customer\s+payment\s+today)\b|وصولی|ادھار\s*وصول/i.test(query)) {
      const mod = checkModule('daily_cash', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Daily Cash Book', 'روزانہ کیش بک');
      }

      const recoveries = data.dailyTransactions.filter(
        t =>
          t.transaction_date === data.todayDate &&
          ((t.type === 'payment' && t.party_type !== 'wholesaler') ||
            (t.type === 'in' && t.party_type === 'customer'))
      );
      const totalRecovery = recoveries.reduce((s, t) => s + (Number(t.amount) || 0), 0);

      return {
        intent: 'khata_recovery',
        usesRecords: true,
        title: lang === 'ur' ? 'آج کی ادھار وصولی (Wasooli)' : "Today's Khata Recovery",
        body:
          lang === 'ur'
            ? `${greetingPrefix}آج (${data.todayDate}) گاہکوں سے کل وصول شدہ رقم:`
            : `${greetingPrefix}Customer khata recoveries logged on ${data.todayDate}:`,
        rows: [
          { label: lang === 'ur' ? 'کل وصولی' : 'Total Recovered', value: formatPkr(totalRecovery), emphasis: totalRecovery > 0 ? 'positive' : 'neutral' },
          { label: lang === 'ur' ? 'وصولی انٹریز' : 'Recovery Entries', value: String(recoveries.length) }
        ],
        actionView: safeAction('customer'),
        actionLabel: lang === 'ur' ? 'کسٹمر کھاتہ کھولیں ←' : 'Open Customer Khata →',
        verifiedLabel
      };
    }

    // 4G. Pending Wholesaler Payables ("kis ko paise dene hain")
    if (
      /\b(wholesaler|wholesalers|dealer|dealers|supplier|suppliers|agency|payable|payables|dene\s+hain|denay\s+hain|kis\s+ko\s+paise)\b|ہول\s*سیلر|ڈیلر|سپلائر|کس\s*کو\s*پیسے|دینے\s*ہیں/i.test(
        query
      )
    ) {
      const mod = checkModule('wholesaler', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Wholesaler Ledger', 'ہول سیلر کھاتہ');
      }

      const pending = data.wholesalerBills
        .filter(b => b.status !== 'paid' && (Number(b.remaining_balance) || 0) > 0)
        .sort((a, b) => (Number(b.remaining_balance) || 0) - (Number(a.remaining_balance) || 0));

      const totalPayable = pending.reduce((s, b) => s + (Number(b.remaining_balance) || 0), 0);

      if (pending.length === 0) {
        return {
          intent: 'pending_payable',
          usesRecords: true,
          title: lang === 'ur' ? 'کوئی ہول سیلر بقایا نہیں' : 'No Pending Wholesaler Payables',
          body:
            lang === 'ur'
              ? `${greetingPrefix}ماشاءاللہ! اس وقت کسی ہول سیلر یا ڈیلر کا کوئی بقایا واجب الادا نہیں ہے۔`
              : `${greetingPrefix}All wholesaler and dealer bills are clear — Rs. 0 pending payable.`,
          actionView: safeAction('wholesaler'),
          actionLabel: lang === 'ur' ? 'ہول سیلر کھاتہ کھولیں ←' : 'Open Wholesaler Ledger →',
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [
        {
          label: lang === 'ur' ? 'کل واجب الادا رقم' : 'Total Pending Payable',
          value: `${formatPkr(totalPayable)} (${pending.length})`,
          emphasis: 'warning'
        },
        ...pending.slice(0, 5).map(b => ({
          label: b.invoice_number ? `${b.customer_name} (#${b.invoice_number})` : b.customer_name,
          value: formatPkr(b.remaining_balance),
          emphasis: 'neutral' as const
        }))
      ];

      return {
        intent: 'pending_payable',
        usesRecords: true,
        title: lang === 'ur' ? 'ہول سیلر واجب الادا (دینے والے پیسے)' : 'Pending Wholesaler Payables',
        body:
          lang === 'ur'
            ? `${greetingPrefix}${pending.length} ہول سیلر بل باقی ہیں۔ سرفہرست تفصیل:`
            : `${greetingPrefix}${pending.length} pending wholesaler bill(s) in your offline ledger:`,
        rows,
        actionView: safeAction('wholesaler'),
        actionLabel: lang === 'ur' ? 'ہول سیلر کھاتہ کھولیں ←' : 'Open Wholesaler Ledger →',
        verifiedLabel
      };
    }

    // 4H. Pending Customer Receivables ("kis se paise lene hain" / "pending payments" / "udhar")
    if (
      /\b(pending\s+payment|pending\s+khata|pending\s+udhar|receivable|receivables|kis\s+se\s+paise|kis\s+say\s+paise|lene\s+hain|lenay\s+hain|customer\s+udhar|baqaya|udhar\s+list|customers?\s+owe|unpaid\s+bills?)\b|پیسے\s*لینے|باقی\s*ادھار|کسٹمر\s*ادھار|کن\s*گاہکوں/i.test(
        query
      )
    ) {
      const mod = checkModule('customer', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Customer Khata', 'کسٹمر کھاتہ');
      }

      const pending = data.customerBills
        .filter(b => b.status !== 'paid' && (Number(b.remaining_balance) || 0) > 0)
        .sort((a, b) => (Number(b.remaining_balance) || 0) - (Number(a.remaining_balance) || 0));

      const totalReceivable = pending.reduce((s, b) => s + (Number(b.remaining_balance) || 0), 0);

      if (pending.length === 0) {
        return {
          intent: 'pending_receivable',
          usesRecords: true,
          title: lang === 'ur' ? 'کوئی باقی ادھار نہیں' : 'No Pending Customer Khata',
          body:
            lang === 'ur'
              ? `${greetingPrefix}اس وقت کسی گاہک پر کوئی ادھار باقی نہیں ہے (Rs. 0)۔`
              : `${greetingPrefix}There are currently no pending customer credit bills (Rs. 0 receivable).`,
          actionView: safeAction('customer'),
          actionLabel: lang === 'ur' ? 'کسٹمر کھاتہ کھولیں ←' : 'Open Customers & Khata →',
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [
        {
          label: lang === 'ur' ? 'کل لینے والا ادھار' : 'Total Receivable',
          value: `${formatPkr(totalReceivable)} (${pending.length})`,
          emphasis: 'danger'
        },
        ...pending.slice(0, 5).map(b => ({
          label: b.invoice_number ? `${b.customer_name} (#${b.invoice_number})` : b.customer_name,
          value: formatPkr(b.remaining_balance),
          emphasis: 'neutral' as const
        }))
      ];

      return {
        intent: 'pending_receivable',
        usesRecords: true,
        title: lang === 'ur' ? 'باقی کسٹمر ادھار (لینے والے پیسے)' : 'Pending Customer Payments (Khata)',
        body:
          lang === 'ur'
            ? `${greetingPrefix}${pending.length} گاہکوں کے بل باقی ہیں۔ سرفہرست تفصیل:`
            : `${greetingPrefix}${pending.length} customer bill(s) currently have pending balances:`,
        rows,
        actionView: safeAction('customer'),
        actionLabel: lang === 'ur' ? 'کسٹمر کھاتہ کھولیں ←' : 'Open Customers & Khata →',
        verifiedLabel
      };
    }

    // 4I. Low Stock / Out of Stock / Inventory Value
    if (
      /\b(low\s*stock|out\s*of\s*stock|stock\s*value|inventory\s*value|stock\s*khatam|kam\s*stock|bottle\s*stock|crate\s*stock|kitna\s*stock|stock\s*summary)\b|کم\s*اسٹاک|اسٹاک\s*ختم|اسٹاک\s*کی\s*مالیت|بوتل\s*اسٹاک/i.test(
        query
      )
    ) {
      const mod = checkModule('bottle_stock', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Bottle Stock & Inventory', 'بوتل اور اسٹاک');
      }

      const outOfStock = data.bottleItems.filter(i => (Number(i.total_stock) || 0) <= 0);
      const lowStock = data.bottleItems.filter(i => {
        const qty = Number(i.total_stock) || 0;
        return qty > 0 && qty <= 5;
      });
      const totalStockUnits = data.bottleItems.reduce((s, i) => s + Math.max(0, Number(i.total_stock) || 0), 0);
      const totalStockValue = data.bottleItems.reduce(
        (s, i) => s + Math.max(0, Number(i.total_stock) || 0) * Math.max(0, Number(i.unit_price) || 0),
        0
      );

      const wantsValue = /\b(value|worth|maliyat|kimat|qeemat)\b|مالیت/i.test(query);

      if (data.bottleItems.length === 0) {
        return {
          intent: 'low_stock',
          usesRecords: true,
          title: lang === 'ur' ? 'اسٹاک لسٹ خالی ہے' : 'No Stock Items Added Yet',
          body:
            lang === 'ur'
              ? `${greetingPrefix}ابھی تک کوئی آئٹم اسٹاک میں شامل نہیں کیا گیا۔ بوتل اسٹاک یا پرائس لسٹ میں آئٹمز شامل کریں۔`
              : `${greetingPrefix}No inventory items are recorded yet. Add your items in Bottle Stock or Items Price List.`,
          actionView: safeAction('bottle_stock'),
          actionLabel: lang === 'ur' ? 'اسٹاک کھولیں ←' : 'Open Bottle Stock →',
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [
        { label: lang === 'ur' ? 'کل آئٹمز / یونٹس' : 'Total SKUs / Units', value: `${data.bottleItems.length} / ${totalStockUnits}` },
        { label: lang === 'ur' ? 'ختم شدہ (0 اسٹاک)' : 'Out of Stock (0)', value: `${outOfStock.length}`, emphasis: outOfStock.length > 0 ? 'danger' : 'positive' },
        { label: lang === 'ur' ? 'کم اسٹاک (1–5)' : 'Low Stock (1–5)', value: `${lowStock.length}`, emphasis: lowStock.length > 0 ? 'warning' : 'positive' }
      ];

      if (wantsValue || isOwner) {
        rows.push({
          label: lang === 'ur' ? 'کل اسٹاک مالیت' : 'Total Stock Value',
          value: formatPkr(totalStockValue),
          emphasis: 'positive'
        });
      }

      const alertItems = [...outOfStock, ...lowStock].slice(0, 4);
      for (const item of alertItems) {
        rows.push({
          label: item.item_name,
          value: `${item.total_stock} ${lang === 'ur' ? 'باقی' : 'left'}`,
          emphasis: item.total_stock <= 0 ? 'danger' : 'warning'
        });
      }

      return {
        intent: wantsValue ? 'stock_value' : 'low_stock',
        usesRecords: true,
        title: wantsValue
          ? lang === 'ur'
            ? 'کل اسٹاک مالیت اور صورتحال'
            : 'Inventory Value & Stock Status'
          : lang === 'ur'
          ? 'کم اور ختم شدہ اسٹاک الرٹ'
          : 'Low & Out-of-Stock Alert',
        body:
          outOfStock.length === 0 && lowStock.length === 0
            ? lang === 'ur'
              ? `${greetingPrefix}تمام ${data.bottleItems.length} آئٹمز کا اسٹاک مناسب مقدار میں دستیاب ہے۔`
              : `${greetingPrefix}All ${data.bottleItems.length} stock items are healthy (above 5 units).`
            : lang === 'ur'
            ? `${greetingPrefix}${outOfStock.length} آئٹم ختم اور ${lowStock.length} آئٹم کم اسٹاک پر ہیں۔`
            : `${greetingPrefix}${outOfStock.length} item(s) out of stock and ${lowStock.length} running low:`,
        rows,
        actionView: safeAction('bottle_stock'),
        actionLabel: lang === 'ur' ? 'اسٹاک مینجر کھولیں ←' : 'Open Bottle Stock →',
        verifiedLabel
      };
    }

    // 4J. Pending Reminders
    if (/\b(reminder|reminders|due\s+task|alert|alerts|yaad\s+dahani)\b|ریمائنڈر|یاد\s*دہانی/i.test(query)) {
      const mod = checkModule('reminders', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Reminders & Alerts', 'ریمائنڈر اور الرٹس');
      }

      const pendingReminders = data.reminders
        .filter(r => r.status === 'pending')
        .sort((a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || ''));

      if (pendingReminders.length === 0) {
        return {
          intent: 'reminders_pending',
          usesRecords: true,
          title: lang === 'ur' ? 'کوئی پینڈنگ ریمائنڈر نہیں' : 'No Pending Reminders',
          body:
            lang === 'ur'
              ? `${greetingPrefix}اس وقت کوئی باقی ریمائنڈر موجود نہیں ہے۔`
              : `${greetingPrefix}You have no pending reminders right now.`,
          actionView: safeAction('reminders'),
          actionLabel: lang === 'ur' ? 'ریمائنڈرز کھولیں ←' : 'Open Reminders →',
          verifiedLabel
        };
      }

      return {
        intent: 'reminders_pending',
        usesRecords: true,
        title: lang === 'ur' ? `پینڈنگ ریمائنڈرز (${pendingReminders.length})` : `Pending Reminders (${pendingReminders.length})`,
        body:
          lang === 'ur'
            ? `${greetingPrefix}آپ کے آنے والے یا باقی ریمائنڈرز:`
            : `${greetingPrefix}Your active pending reminders:`,
        rows: pendingReminders.slice(0, 5).map(r => ({
          label: r.message.slice(0, 48),
          value: r.scheduled_date || data.todayDate,
          emphasis: r.scheduled_date <= data.todayDate ? 'warning' : 'neutral'
        })),
        actionView: safeAction('reminders'),
        actionLabel: lang === 'ur' ? 'ریمائنڈرز کھولیں ←' : 'Open Reminders →',
        verifiedLabel
      };
    }

    // 4K. Today / Yesterday / Monthly Sales
    if (
      /\b(today'?s?\s*sale|aaj\s*ki\s*sale|aaj\s*sale|yesterday'?s?\s*sale|kal\s*ki\s*sale|monthly\s*sale|month\s*sale|is\s*mahinay\s*ki\s*sale|sale\s*batao|sales\s*summary|kitni\s*sale|cash\s*in\s*today)\b|آج\s*کی\s*سیل|کل\s*کی\s*سیل|ماہانہ\s*سیل|کتنی\s*سیل/i.test(
        query
      )
    ) {
      const mod = checkModule('daily_cash', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(lang, mod.lockedBy, 'Daily Cash Book', 'روزانہ کیش بک');
      }

      const isYesterday = /\b(yesterday|kal)\b|کل\s*کی/i.test(query);
      const isMonthly = /\b(monthly|month|mahina|mahinay)\b|ماہانہ|مہینے/i.test(query);

      const targetLabelEn = isMonthly
        ? `This Month (${data.monthPrefix})`
        : isYesterday
        ? `Yesterday (${data.yesterdayDate})`
        : `Today (${data.todayDate})`;
      const targetLabelUr = isMonthly
        ? `اس مہینے (${data.monthPrefix})`
        : isYesterday
        ? `کل (${data.yesterdayDate})`
        : `آج (${data.todayDate})`;

      const filteredTx = data.dailyTransactions.filter(t => {
        if (isMonthly) return t.transaction_date?.startsWith(data.monthPrefix);
        return t.transaction_date === (isYesterday ? data.yesterdayDate : data.todayDate);
      });

      const saleTx = filteredTx.filter(t => t.type === 'in' || t.type === 'bill_add' || t.type === 'payment');
      const totalSaleInflow = saleTx.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const opening = filteredTx
        .filter(t => t.type === 'opening')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const recoveryTotal = filteredTx
        .filter(t => t.type === 'payment' || (t.type === 'in' && t.party_type === 'customer'))
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);

      const rows: SmartAssistantRow[] = [
        {
          label: lang === 'ur' ? 'کل سیل اور کیش ان' : 'Total Sales / Cash In',
          value: formatPkr(totalSaleInflow),
          emphasis: 'positive'
        },
        {
          label: lang === 'ur' ? 'کل ٹرانزیکشنز' : 'Total Entries',
          value: String(saleTx.length)
        }
      ];

      if (recoveryTotal > 0) {
        rows.push({
          label: lang === 'ur' ? 'اس میں ادھار وصولی' : 'Incl. Khata Recoveries',
          value: formatPkr(recoveryTotal),
          emphasis: 'positive'
        });
      }
      if (!isMonthly && opening > 0) {
        rows.push({
          label: lang === 'ur' ? 'اوپننگ کیش' : 'Opening Cash',
          value: formatPkr(opening)
        });
      }

      return {
        intent: isMonthly ? 'monthly_sales' : isYesterday ? 'yesterday_sales' : 'today_sales',
        usesRecords: true,
        title: lang === 'ur' ? `${targetLabelUr} کی سیل` : `${targetLabelEn} Sales`,
        body:
          saleTx.length === 0
            ? lang === 'ur'
              ? `${greetingPrefix}${targetLabelUr} کیلئے ابھی تک کوئی کیش سیل انٹری موجود نہیں ہے۔`
              : `${greetingPrefix}No cash sale entries recorded yet for ${targetLabelEn}.`
            : lang === 'ur'
            ? `${greetingPrefix}${targetLabelUr} کا آف لائن کیش سیل خلاصہ:`
            : `${greetingPrefix}Live offline sales summary for ${targetLabelEn}:`,
        rows,
        actionView: safeAction('daily_cash'),
        actionLabel: lang === 'ur' ? 'روزانہ کیش بک کھولیں ←' : 'Open Daily Cash Book →',
        verifiedLabel
      };
    }

    // 4L. Specific Customer / Wholesaler Fuzzy Lookup by Name or Phone
    const custModUnlocked = checkModule('customer', ctx.isModuleUnlocked).unlocked;
    const wholeModUnlocked = checkModule('wholesaler', ctx.isModuleUnlocked).unlocked;
    const cleanedSearchName = query
      .replace(
        /\b(ka|ki|ke|khata|udhar|bill|bills|balance|hisab|hisaab|batao|batayein|dikhao|show|check|customer|wholesaler|dealer|account|payment|pending|remaining|kitna|kitne|hai|hain|کا|کی|کھاتہ|ادھار|حساب|بتاؤ|بتائیں|دکھائیں)\b/gi,
        ' '
      )
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleanedSearchName.length >= 2) {
      if (custModUnlocked) {
        const matchedCust = data.customerBills.filter(b => {
          const name = (b.customer_name || '').toLowerCase();
          const phone = (b.phone_number || '').replace(/\D/g, '');
          const cleanDigits = cleanedSearchName.replace(/\D/g, '');
          return (
            name.includes(cleanedSearchName) ||
            (cleanDigits.length >= 4 && phone.includes(cleanDigits))
          );
        });

        if (matchedCust.length > 0) {
          const totalBal = matchedCust
            .filter(b => b.status !== 'paid')
            .reduce((s, b) => s + (Number(b.remaining_balance) || 0), 0);
          const totalBilled = matchedCust.reduce((s, b) => s + (Number(b.total_bill) || 0), 0);
          const displayName = matchedCust[0].customer_name;
          return {
            intent: 'specific_customer',
            usesRecords: true,
            title: lang === 'ur' ? `کسٹمر کھاتہ: ${displayName}` : `Customer Khata: ${displayName}`,
            body:
              lang === 'ur'
                ? `${greetingPrefix}${displayName} کے کل ${matchedCust.length} بل ملے:`
                : `${greetingPrefix}Found ${matchedCust.length} bill(s) for ${displayName}:`,
            rows: [
              { label: lang === 'ur' ? 'باقی ادھار' : 'Pending Balance', value: formatPkr(totalBal), emphasis: totalBal > 0 ? 'danger' : 'positive' },
              { label: lang === 'ur' ? 'کل بلنگ' : 'Total Billed', value: formatPkr(totalBilled) },
              ...(matchedCust[0].phone_number
                ? [{ label: lang === 'ur' ? 'فون نمبر' : 'Phone', value: matchedCust[0].phone_number }]
                : [])
            ],
            actionView: safeAction('customer'),
            actionLabel: lang === 'ur' ? 'کسٹمر کھاتہ کھولیں ←' : 'Open Customer Khata →',
            verifiedLabel
          };
        }
      }

      if (wholeModUnlocked) {
        const matchedWhole = data.wholesalerBills.filter(b => {
          const name = (b.customer_name || '').toLowerCase();
          const phone = `${b.agency_dealer_number || ''}${b.supplier_number || ''}`.replace(/\D/g, '');
          const cleanDigits = cleanedSearchName.replace(/\D/g, '');
          return (
            name.includes(cleanedSearchName) ||
            (cleanDigits.length >= 4 && phone.includes(cleanDigits))
          );
        });

        if (matchedWhole.length > 0) {
          const totalBal = matchedWhole
            .filter(b => b.status !== 'paid')
            .reduce((s, b) => s + (Number(b.remaining_balance) || 0), 0);
          const totalBilled = matchedWhole.reduce((s, b) => s + (Number(b.total_bill) || 0), 0);
          const displayName = matchedWhole[0].customer_name;
          return {
            intent: 'specific_wholesaler',
            usesRecords: true,
            title: lang === 'ur' ? `ہول سیلر کھاتہ: ${displayName}` : `Wholesaler Ledger: ${displayName}`,
            body:
              lang === 'ur'
                ? `${greetingPrefix}${displayName} کے کل ${matchedWhole.length} بل ملے:`
                : `${greetingPrefix}Found ${matchedWhole.length} bill(s) for ${displayName}:`,
            rows: [
              { label: lang === 'ur' ? 'باقی واجب الادا' : 'Remaining Payable', value: formatPkr(totalBal), emphasis: totalBal > 0 ? 'warning' : 'positive' },
              { label: lang === 'ur' ? 'کل خریداری' : 'Total Billed', value: formatPkr(totalBilled) }
            ],
            actionView: safeAction('wholesaler'),
            actionLabel: lang === 'ur' ? 'ہول سیلر کھاتہ کھولیں ←' : 'Open Wholesaler Ledger →',
            verifiedLabel
          };
        }
      }

      // 4M. Specific Item Price & Stock Lookup
      const priceModUnlocked = checkModule('items_price', ctx.isModuleUnlocked).unlocked;
      if (priceModUnlocked) {
        const matchedItems = data.bottleItems.filter(i =>
          (i.item_name || '').toLowerCase().includes(cleanedSearchName)
        );
        if (matchedItems.length > 0) {
          const top = matchedItems[0];
          return {
            intent: 'item_price_lookup',
            usesRecords: true,
            title: lang === 'ur' ? `آئٹم ریٹ اور اسٹاک: ${top.item_name}` : `Item Price & Stock: ${top.item_name}`,
            body:
              lang === 'ur'
                ? `${greetingPrefix}آپ کی پرائس لسٹ سے تازہ ترین تفصیل:`
                : `${greetingPrefix}Latest rate and stock from your offline catalog:`,
            rows: [
              { label: lang === 'ur' ? 'فروخت قیمت' : 'Unit Price', value: formatPkr(top.unit_price), emphasis: 'positive' },
              { label: lang === 'ur' ? 'موجودہ اسٹاک' : 'Available Stock', value: String(top.total_stock), emphasis: top.total_stock <= 5 ? 'warning' : 'neutral' },
              ...(top.salesman_price
                ? [{ label: lang === 'ur' ? 'سیلز مین ریٹ' : 'Salesman Price', value: formatPkr(top.salesman_price) }]
                : [])
            ],
            actionView: safeAction('items_price'),
            actionLabel: lang === 'ur' ? 'پرائس لسٹ کھولیں ←' : 'Open Items Price List →',
            verifiedLabel
          };
        }
      }
    }
  }

  // 5. Stage 4 — Bilingual User Guide Q&A Search Engine (Role & Lock Filtered)
  const filteredChapters = getFilteredGuideChapters({
    role,
    isModuleUnlocked: ctx.isModuleUnlocked
  });

  const guideMatches = searchGuideChapters(filteredChapters, sanitized, 3);
  if (guideMatches.length > 0 && guideMatches[0].score >= 5) {
    const top = guideMatches[0];
    const ch = top.chapter;
    const title = lang === 'ur' ? ch.titleUr : ch.titleEn;
    const summary = top.matchedFaq
      ? lang === 'ur'
        ? top.matchedFaq.aUr
        : top.matchedFaq.aEn
      : lang === 'ur'
      ? ch.summaryUr
      : ch.summaryEn;
    const steps = ch.steps.slice(0, 4).map(s =>
      lang === 'ur' ? `${s.headingUr}: ${s.detailUr}` : `${s.headingEn}: ${s.detailEn}`
    );
    const exampleText = lang === 'ur' ? ch.exampleUr : ch.exampleEn;

    return {
      intent: 'guide_qa',
      title,
      body: `${greetingPrefix}${summary}`,
      steps,
      exampleText,
      actionView: safeAction(ch.actionView),
      actionLabel:
        lang === 'ur' ? `${ch.titleUr} کھولیں ←` : `Open ${ch.titleEn.split('(')[0].trim()} →`,
      verifiedLabel
    };
  }

  // 6. Polite Guided Fallback
  return {
    intent: 'fallback',
    title: lang === 'ur' ? 'میں آپ کی مدد کیلئے تیار ہوں' : 'I Can Help With Your Shop Records',
    body:
      lang === 'ur'
        ? 'آپ مجھ سے پوچھ سکتے ہیں: "آج کی سیل بتاؤ"، "کس سے پیسے لینے ہیں؟"، "ہول سیلر کو کتنے دینے ہیں؟"، "ایزی لوڈ اور جاز کیش کمیشن"، "کم اسٹاک دکھاؤ" یا کسی بھی اسکرین کا طریقہ۔'
        : 'Try asking: "Today’s sales", "Which customers have pending payments?", "Wholesaler payables", "EasyLoad & JazzCash commission", "Low stock items", or open the full User Guide.',
    actionView: safeAction('user_guide'),
    actionLabel: lang === 'ur' ? 'مکمل یوزر گائیڈ کھولیں ←' : 'Open Full User Guide →',
    verifiedLabel
  };
}
