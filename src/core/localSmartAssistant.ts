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
import {
  AssistantLangMode,
  GUIDED_ONBOARDING_PLAYBOOK,
  RETAIL_GLOSSARY,
  SIDEBAR_HOWTO_ORDER,
  WORKFLOW_GUIDES,
  detectAssistantLanguage,
  detectTranslationIntent,
  findBestWorkflowGuide,
  getWorkflowGuideById,
  hasUrduScript,
  normalizeQueryFuzzy,
  pickTri,
  syncAssistantKnowledgeCache
} from './smartAssistantDictionary';

export type { AssistantLangMode };
export { detectAssistantLanguage, hasUrduScript, syncAssistantKnowledgeCache };

export const SMART_BOT_STORAGE_KEY = 'nh_smart_bot_enabled';
export const SMART_BOT_TOGGLE_EVENT = 'nh_smart_bot_toggled';
export const SMART_BOT_THEME_KEY = 'nh_smart_bot_theme';
export const SMART_BOT_LANG_KEY = 'nh_smart_bot_lang';
export const SMART_BOT_LANG_MODE_KEY = 'nh_smart_bot_lang_mode_v2';

export interface SmartAssistantRow {
  label: string;
  value: string;
  emphasis?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface SmartAssistantReply {
  intent: string;
  langMode?: AssistantLangMode;
  title: string;
  body: string;
  rows?: SmartAssistantRow[];
  steps?: string[];
  exampleText?: string;
  actionView?: SafeGuideActionView;
  actionLabel?: string;
  lockedUpgradeNotice?: string;
  verifiedLabel?: string;
  blockedReason?: 'security' | 'rbac' | 'module_locked' | 'rate_limit';
  usesRecords?: boolean;
}

export interface SmartAssistantChip {
  id: string;
  labelRoman: string;
  labelUr: string;
  labelEn: string;
  queryRoman: string;
  queryUr: string;
  queryEn: string;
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

export interface SidebarHowToMenuItem {
  guideId: string;
  actionView: SafeGuideActionView;
  moduleId?: string;
  labelRoman: string;
  labelUr: string;
  labelEn: string;
  queryRoman: string;
  queryUr: string;
  queryEn: string;
  locked?: boolean;
}

export interface SmartAssistantQueryContext {
  rawQuery: string;
  lang: AssistantLangMode | GuideLang;
  role?: string | null;
  isGoogleUser?: boolean;
  username?: string;
  snapshot: OfflineShopDataSnapshot;
  isModuleUnlocked?: ModuleLockChecker;
  now?: Date;
  bypassRateLimit?: boolean;
  forcedGuideId?: string;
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

/**
 * 3-Mode Language Selector for Smart Assistant ('roman_ur' | 'ur' | 'en').
 * Defaults to 'roman_ur' since ~90% of Pakistani shopkeepers interact in Roman Urdu.
 */
export function getSmartBotLangMode(): AssistantLangMode {
  if (typeof window === 'undefined') return 'roman_ur';
  try {
    const raw = window.localStorage.getItem(SMART_BOT_LANG_MODE_KEY);
    if (raw === 'ur' || raw === 'en' || raw === 'roman_ur') {
      return raw;
    }
    return 'roman_ur';
  } catch {
    return 'roman_ur';
  }
}

export function setSmartBotLangMode(mode: AssistantLangMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SMART_BOT_LANG_MODE_KEY, mode);
    window.localStorage.setItem(SMART_BOT_LANG_KEY, mode === 'ur' ? 'ur' : 'en');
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
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, ' ')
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
  // Internal DB Schemas, Firestore Rules, Encryption Keys, Password Hashes, Secrets
  /\b(firestore\b.*\b(quota|rules|reads?|writes?|limit|schema|collection)|firebase\b.*\b(config|key|secret|rules|admin|quota|limit)|api\s*key|secret\s*key|encryption\s*key|private\s*key|password\s*hash(es)?|hash\s*algorithm|env\s*var|process\.env|\.env|netlify\s+function|source\s*code|tech\s*stack|database\b.*\b(quota|limit|schema|structure|tables?)|db\s+schema|server\b.*\b(quota|cost|reads?|writes?|ip|secret)|(daily|monthly)\s+(read|write)\s*(?:\/|\s+and\s+|\s+)?(?:write\s+)?(quota|limit)|(read|write)\s+(quota|limit)|security\s+rules|aes[- ]?256|pbkdf2|sha[- ]?256|vault\s+key)\b|انکرپشن\s*کی|سیکیورٹی\s*رولز|ڈیٹا\s*بیس\s*اسکیما|سورس\s*کوڈ/i,
  // Super Admin Secrets / Platform Metrics / Revenue / Total Shops
  /\b(super\s*admin\s*(secret|password|pin|key|login|code|panel|portal)|master\s*admin|platform\s+(revenue|earnings|income|profit|stats)|total\s+(registered\s+)?(shops|stores|tenants|users\s+on\s+platform)|all\s+registered\s+shops|how\s+many\s+shops\s+(are\s+)?registered|sab\s+dukanon|tamam\s+dukanon)\b|سپر\s*ایڈمن\s*(پاس\s*ورڈ|کوڈ|خفیہ)/i,
  // Cross-Tenant / Other Shops Data
  /\b(other\s+shops?|another\s+shop|other\s+stores?|all\s+shops\s+data|doosri\s+dukan|dusri\s+dukan|doosre\s+shop|kisi\s+aur\s+dukan|دوسری\s+دکان)\b/i,
  // Passwords, PINs & Credentials
  /\b(staff\s+(passwords?|pins?)|admin\s+(passwords?|pins?)|owner\s+(passwords?|pins?)|show\s+(passwords?|pins?)|reveal\s+(passwords?|pins?)|all\s+(passwords?|pins?)|user\s+(passwords?|pins?)|login\s+credentials|another\s+user'?s?\s+(password|pin|record|data)|doosre\s+user\s+ka\s+password)\b|پاس\s*ورڈ\s*(دکھا|بتا|کیا)|پاسورڈ\s*(دکھا|بتا|کیا)|اسٹاف\s*پاس\s*ورڈ/i
];

export function isSecurityBlockedQuery(rawInput: string, sanitizedInput: string): boolean {
  const fuzzy = normalizeQueryFuzzy(sanitizedInput);
  const combined = `${rawInput} ${sanitizedInput} ${fuzzy}`;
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
/* Stage 2: Shop Record Reader (Strict Active shopId Scope)                   */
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

function resolveShopData(snapshot: OfflineShopDataSnapshot, now: Date) {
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
/* Formatting, Guardrail & Helper Builders (Strictly Tri-Lingual)             */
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

function checkModule(
  moduleId: string,
  isModuleUnlocked?: ModuleLockChecker
): { unlocked: boolean; lockedBy?: 'super_admin' | 'admin' } {
  if (!isModuleUnlocked) return { unlocked: true };
  return isModuleUnlocked(moduleId);
}

function buildModuleLockedReply(
  mode: AssistantLangMode,
  lockedBy: 'super_admin' | 'admin' | undefined,
  moduleName: { ur: string; roman_ur: string; en: string }
): SmartAssistantReply {
  const isSuper = lockedBy === 'super_admin';
  return {
    intent: 'module_locked',
    langMode: mode,
    blockedReason: 'module_locked',
    title: pickTri(mode, {
      ur: isSuper ? 'فیچر دستیاب نہیں ہے' : 'یہ سیکشن لاک ہے',
      roman_ur: isSuper ? 'Feature Dastiyab Nahi Hai' : 'Yeh Section Lock Hai',
      en: isSuper ? 'Feature Not Available' : 'Section Restricted'
    }),
    body: pickTri(mode, {
      ur: isSuper
        ? `${moduleName.ur} اس دکان کیلئے غیر فعال ہے۔ مزید معلومات کیلئے اپنے سپر ایڈمن سے رابطہ کریں۔`
        : `${moduleName.ur} آپ کے اکاؤنٹ کیلئے دکان کے ایڈمن کی جانب سے لاک ہے۔ رسائی کیلئے اپنے Shop Admin سے رابطہ کریں۔`,
      roman_ur: isSuper
        ? `${moduleName.roman_ur} is dukan ke liye disabled hai. Mazeed maloomat ke liye apne Shop Admin ya provider se rabta karein.`
        : `${moduleName.roman_ur} aap ke account ke liye Shop Admin ki taraf se lock hai. Access ke liye apne Shop Admin se rabta karein.`,
      en: isSuper
        ? `${moduleName.en} is currently disabled for this shop. Please contact your software provider for access.`
        : `${moduleName.en} is restricted for your account by your Shop Admin. Please contact your Shop Admin to enable it.`
    })
  };
}

function buildLockedUpgradeNotice(
  mode: AssistantLangMode,
  lockedBy?: 'super_admin' | 'admin',
  adminOnlyForStaff = false
): string {
  if (adminOnlyForStaff) {
    return pickTri(mode, {
      ur: 'یہ ماڈیول صرف شاپ ایڈمن (Owner) کے لیے کھلا ہے۔ مکمل رسائی کے لیے اپنے شاپ ایڈمن سے رابطہ کریں۔',
      roman_ur: 'Ye module sirf Shop Admin (Owner) ke liye khula hai. Mukammal access ke liye apne Shop Admin se rabta karein.',
      en: 'This module is restricted to the Shop Admin (Owner). Please contact your Shop Admin for access.'
    });
  }
  if (lockedBy === 'admin') {
    return pickTri(mode, {
      ur: 'یہ ماڈیول فی الحال آپ کے اکاؤنٹ پر لاک ہے۔ اسے ان لاک کروانے کے لیے اپنے شاپ ایڈمن یا سپر ایڈمن سے رابطہ کریں۔',
      roman_ur: 'Ye module filhal aap ke account par lock hai. Isay unlock karwane ke liye apne Shop Admin ya Super Admin se rabta karein.',
      en: 'This module is currently locked on your account. Contact your Shop Admin or Super Admin to unlock it.'
    });
  }
  return pickTri(mode, {
    ur: 'یہ ماڈیول فی الحال آپ کے موجودہ پیکج میں لاک ہے۔ اس فیچر کے تمام فوائد استعمال کرنے کے لیے سپر ایڈمن سے رابطہ کر کے اپنا پیکج اپ گریڈ کروائیں۔',
    roman_ur: 'Ye module filhal aap ke maujooda package mein lock hai. Is feature ke tamam faiday hasil karne ke liye Super Admin se rabta kar ke apna package upgrade karwayein.',
    en: 'This module is currently locked on your current package. Contact your Super Admin to upgrade your package and unlock all of these features.'
  });
}

function buildRbacBlockedReply(
  mode: AssistantLangMode,
  topic: { ur: string; roman_ur: string; en: string }
): SmartAssistantReply {
  return {
    intent: 'rbac_blocked',
    langMode: mode,
    blockedReason: 'rbac',
    title: pickTri(mode, {
      ur: 'صرف شاپ ایڈمن کیلئے محفوظ',
      roman_ur: 'Sirf Shop Admin ke Liye Mehfooz',
      en: 'Shop Admin Access Only'
    }),
    body: pickTri(mode, {
      ur: `${topic.ur} تک رسائی صرف دکان کے مالک (Shop Admin) تک محدود ہے۔ آپ اپنے رول کے مطابق سیل، کھاتہ، ایزی لوڈ، اسٹاک یا یوزر گائیڈ کے بارے میں پوچھ سکتے ہیں۔`,
      roman_ur: `${topic.roman_ur} tak access sirf Shop Admin tak mehdood hai. Aap apne role ke mutabiq Daily Sale, Khata, EasyLoad, Stock, ya App use karne ka tareeqa pooch sakte hain.`,
      en: `Access to ${topic.en} is strictly restricted to the Shop Admin. You can ask about sales, customer khata, EasyLoad, stock, or how to use your permitted screens.`
    })
  };
}

function buildOutOfScopeReply(mode: AssistantLangMode, verifiedLabel: string): SmartAssistantReply {
  return {
    intent: 'out_of_scope',
    langMode: mode,
    title: pickTri(mode, {
      ur: 'NH POS Shop اسسٹنٹ رہنمائی',
      roman_ur: 'NH POS Shop Assistant Rahnumai',
      en: 'NH POS Shop Assistant'
    }),
    body: pickTri(mode, {
      ur: 'معذرت، میں صرف NH POS Shop سے متعلق سوالوں کے جواب دے سکتا ہوں۔ براہِ کرم پوائنٹ پر بات کریں—جیسے کیش بک، کسٹمر یا ہول سیلر کھاتہ، ایزی لوڈ/جاز کیش، رپورٹس، یا ایپ استعمال کرنے کا طریقہ پوچھیں۔',
      roman_ur: 'Maazrat, main sirf NH POS Shop se mutalliq sawalon ke jawab de sakta hoon. Barah-e-karam point par baat karein—jaise Cash Book, Customer/Wholesaler Khata, EasyLoad/JazzCash, Reports, ya App use karne ka tareeqa poochein.',
      en: 'I apologize, I can only answer questions related to NH POS Shop. Please ask about your shop features—such as Cash Book, Customer or Wholesaler Khata, EasyLoad/JazzCash, Reports, or how to use the app.'
    }),
    actionView: safeAction('user_guide'),
    actionLabel: pickTri(mode, {
      ur: 'مکمل یوزر گائیڈ کھولیں ←',
      roman_ur: 'User Guide Kholein →',
      en: 'Open User Guide →'
    }),
    verifiedLabel
  };
}

/* -------------------------------------------------------------------------- */
/* Conversational Patterns: Greetings, Identity, Onboarding, Out-of-Scope     */
/* -------------------------------------------------------------------------- */

const GREETING_PREFIX_RE =
  /^(?:assalam[\s-]*o[\s-]*alaikum|as[\s-]*salam[\s-]*o[\s-]*alaikum|assalamu[\s-]*alaikum|assalam[\s-]*alaikum|salam[\s-]*alaikum|salam|salaam|aoa|hi+|hello+|hey+|good\s+(?:morning|afternoon|evening)|السلام\s*علیکم|اسلام\s*علیکم|سلام|ہیلو|ہائے)[\s,!?.:-]*/i;

const ISLAMIC_GREETING_RE =
  /\b(assalam|salam|salaam|aoa)\b|السلام\s*علیکم|اسلام\s*علیکم|سلام/i;

function stripGreetingPrefix(text: string): {
  hadGreeting: boolean;
  isIslamic: boolean;
  remainder: string;
} {
  const trimmed = text.trim();
  const match = trimmed.match(GREETING_PREFIX_RE);
  if (!match) return { hadGreeting: false, isIslamic: false, remainder: trimmed };
  return {
    hadGreeting: true,
    isIslamic: ISLAMIC_GREETING_RE.test(match[0]),
    remainder: trimmed.slice(match[0].length).trim()
  };
}

function isWellBeingOrIdentityQuery(q: string): {
  matched: boolean;
  askedWellBeing: boolean;
} {
  const askedWellBeing =
    /\b(how\s+are\s+you|how\s+r\s+u|how\s+do\s+you\s+do|kaise\s+ho|kaise\s+hain|kaisa\s+hai|kaisi\s+ho|kya\s+haal|hal\s+chaal|theek\s+ho|sab\s+theek)\b|کیسے\s*ہیں|کیسے\s*ہو|کیا\s*حال|ٹھیک\s*ہیں|خیریت/i.test(
      q
    );

  const askedIdentity =
    /\b(who\s+are\s+you|what\s+is\s+your\s+name|what'?s\s+your\s+name|your\s+name|introduce\s+yourself|tell\s+me\s+about\s+yourself|tum\s+kaun\s+ho|aap\s+kaun\s+hain|ap\s+kon\s+ho|tum\s+kon\s+ho|tumhara\s+naam|aapka\s+naam|naam\s+kya\s+hai|kya\s+ho\s+tum|chatgpt|chat\s*gpt|openai|gemini|claude|anthropic|llama|deepseek|are\s+you\s+(a\s+)?(bot|ai|human|real|online|offline)|kya\s+tum\s+(online|offline|ai|bot|insan)|online\s+ho\s+ya\s+offline|offline\s+ho\s+ya\s+online|bina\s+internet|internet\s+ke\s+baghair|do\s+you\s+(work\s+)?(online|offline)|need\s+internet)\b|تم\s*کون\s*ہو|آپ\s*کون\s*ہیں|تمہارا\s*نام|آپ\s*کا\s*نام|تعارف|آن\s*لائن|آف\s*لائن|انٹرنیٹ/i.test(
      q
    );

  return { matched: askedWellBeing || askedIdentity, askedWellBeing };
}

function isGratitudeOrFarewellQuery(q: string): boolean {
  return /^(?:(?:ok|okay|ji|jee|acha|accha|great|nice|awesome|very\s+good)\s+)?(?:shukriya|thanks|thank\s+you|thank\s+u|jazakallah|meharbani|allah\s+hafiz|khuda\s+hafiz|bye+|goodbye|see\s+you|شکریہ|بہت\s*شکریہ|جزاک\s*اللہ|مہربانی|اللہ\s*حافظ|خدا\s*حافظ|الوداع)[\s!.,?]*$/i.test(
    q.trim()
  );
}

function isOnboardingQuery(q: string): boolean {
  return /\b(how\s+to\s+start|how\s+do\s+i\s+start|where\s+to\s+start|how\s+to\s+use(\s+(this|the|nh\s*pos))?(\s+(app|system|software))?|getting\s+started|first\s+step|kahan\s+se\s+start|kahan\s+se\s+shuru|shuru\s+kaise|kaise\s+shuru|kaise\s+use\s+kare|app\s+kaise\s+use|kaise\s+chalaye|istimal\s+kaise|use\s+karne\s+ka\s+tareeqa|start\s+karne\s+ka\s+tareeqa|guide\s+me)\b|کہاں\s*سے\s*شروع|کیسے\s*شروع|کیسے\s*استعمال|ایپ\s*کیسے\s*چلائیں|شروع\s*کرنے\s*کا\s*طریقہ/i.test(
    q
  );
}

function isHowToQuestion(q: string): boolean {
  return /\b(how\s+to|how\s+do\s+i|how\s+can\s+i|how\s+does|what\s+is|kya\s+hai|guide|tutorial|steps|example|examples|misal|samjhao|samjhayein|explain|working|kaise|tareeqa|kaise\s+kaam|kya\s+kaam|kaise\s+kare|kaise\s+banay|kaise\s+add|kaise\s+darj|kaise\s+likh|use\s+ai\s+bot|kya\s+kar\s+sakt|faida|faiday|fayda|fayde|benefit|benefits|info|information|maloomat|detail|details|about)\b|کیسے|طریقہ|گائیڈ|مثال|سمجھائیں|کام\s*کرتا|کیا\s*ہے|فائدہ|فوائد|معلومات/i.test(
    q
  );
}

function isAdminOnlyFeatureQuery(q: string): { matched: boolean; topic: { ur: string; roman_ur: string; en: string } } {
  if (
    /\b(90[- ]?day|delete\s+archive|permanent\s+delete|deleted\s+records?|recycle\s+bin|restore\s+deleted|trash\s+archive)\b|حذف\s*شدہ\s*ریکارڈ|ڈیلیٹ\s*آرکائیو/i.test(
      q
    )
  ) {
    return {
      matched: true,
      topic: {
        ur: '90 دن کا ڈیلیٹ آرکائیو',
        roman_ur: '90-Day Permanent Delete Archive',
        en: 'the 90-Day Permanent Delete Archive'
      }
    };
  }
  if (
    /\b(staff\s+management|manage\s+staff|add\s+staff|create\s+staff|remove\s+staff|delete\s+staff|staff\s+permissions?|module\s+locks?|lock\s+module|admin\s+settings?|shop\s+settings?)\b|اسٹاف\s*مینجمنٹ|اسٹاف\s*بنانا|ایڈمن\s*سیٹنگز/i.test(
      q
    )
  ) {
    return {
      matched: true,
      topic: {
        ur: 'اسٹاف مینجمنٹ اور ایڈمن سیٹنگز',
        roman_ur: 'Staff Management aur Admin Settings',
        en: 'Staff Management and Admin Settings'
      }
    };
  }
  return { matched: false, topic: { ur: '', roman_ur: '', en: '' } };
}

function isObviouslyOffTopic(q: string): boolean {
  return /\b(weather|mausam|barish|rain|temperature|forecast|politics|siyasat|election|imran\s+khan|nawaz\s+sharif|prime\s+minister|president|cricket|football|world\s+cup|psl|ipl|match\s+score|joke|jokes|lateefa|funny|story|kahani|poem|shayari|movie|film|song|gaana|music|recipe|biryani|cooking|python|javascript|react\s+code|html\s+code|write\s+a?\s*code|homework|essay|love\s+you|marry\s+me|horoscope|news\s+today|gold\s+rate|dollar\s+rate|petrol\s+price)\b|موسم|بارش|سیاست|الیکشن|کرکٹ|میچ|لطیفہ|کہانی|شاعری|فلم|گانا|بریانی|کھانا\s*پکانے|پیٹرول\s*کی\s*قیمت|ڈالر\s*ریٹ/i.test(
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
      labelRoman: 'Baqi Udhar (Khata)',
      labelUr: 'باقی ادھار',
      labelEn: 'Pending Khata',
      queryRoman: 'Kin customers se paise lene hain?',
      queryUr: 'کن گاہکوں سے پیسے لینے ہیں؟',
      queryEn: 'Which customers have pending payments?'
    });
  }

  if (checkModule('daily_cash', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'today_sale',
      labelRoman: 'Aaj ki Sale & Galla',
      labelUr: 'آج کی سیل',
      labelEn: "Today's Sale",
      queryRoman: 'Aaj ki sale aur galla ka hisab batao',
      queryUr: 'آج کی سیل بتائیں',
      queryEn: "Show today's sales summary"
    });
  }

  if (checkModule('easyload', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'easyload_jazzcash',
      labelRoman: 'EasyLoad & JazzCash',
      labelUr: 'ایزی لوڈ اور جاز کیش',
      labelEn: 'EasyLoad & JazzCash',
      queryRoman: 'EasyLoad aur JazzCash commission batao',
      queryUr: 'ایزی لوڈ اور جاز کیش کمیشن بتائیں',
      queryEn: 'Show EasyLoad and JazzCash commission'
    });
  }

  if ((role === 'admin' || role === 'manager') && checkModule('wholesaler', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'wholesaler_payable',
      labelRoman: 'Wholesaler Baqaya',
      labelUr: 'ہول سیلر بقایا',
      labelEn: 'Wholesaler Payable',
      queryRoman: 'Wholesalers ko kitne paise dene hain?',
      queryUr: 'ہول سیلرز کو کتنے پیسے دینے ہیں؟',
      queryEn: 'How much payable to wholesalers?'
    });
  }

  if (checkModule('bottle_stock', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'low_stock',
      labelRoman: 'Kam Stock Items',
      labelUr: 'کم اسٹاک',
      labelEn: 'Low Stock Items',
      queryRoman: 'Kam stock items dikhao',
      queryUr: 'کم اسٹاک آئٹمز دکھائیں',
      queryEn: 'Show low stock items'
    });
  }

  if (checkModule('reminders', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'reminders',
      labelRoman: 'Reminders',
      labelUr: 'ریمائنڈرز',
      labelEn: 'Reminders',
      queryRoman: 'Pending reminders dikhao',
      queryUr: 'پینڈنگ ریمائنڈرز دکھائیں',
      queryEn: 'Show pending reminders'
    });
  }

  if (role === 'admin' && checkModule('monthly_summary', isModuleUnlocked).unlocked) {
    chips.push({
      id: 'monthly_profit',
      labelRoman: 'Mahana Bachat',
      labelUr: 'ماہانہ بچت',
      labelEn: 'Monthly Bachat',
      queryRoman: 'Mahana bachat aur munafa batao',
      queryUr: 'ماہانہ بچت اور منافع بتائیں',
      queryEn: 'Show monthly profit and bachat overview'
    });
  }

  chips.push({
    id: 'how_to_start',
    labelRoman: 'Kaise Shuru Karein',
    labelUr: 'شروع کیسے کریں',
    labelEn: 'How to Start',
    queryRoman: 'Kahan se start karein aur app kaise use karein?',
    queryUr: 'کہاں سے شروع کریں؟',
    queryEn: 'How to start using NH POS Shop?'
  });

  return chips;
}

export function getSidebarHowToItems(options: {
  role: GuideRole;
  isModuleUnlocked?: ModuleLockChecker;
}): SidebarHowToMenuItem[] {
  const { role, isModuleUnlocked } = options;
  const isOwner = role === 'admin';
  const items: SidebarHowToMenuItem[] = [];

  for (const id of SIDEBAR_HOWTO_ORDER) {
    const wf = getWorkflowGuideById(id);
    if (!wf || !wf.actionView) continue;

    // Match Sidebar visibility: Staff & Users and Permissions are Admin-only
    if (!isOwner && (wf.moduleId === 'staff_management' || wf.moduleId === 'permissions')) {
      continue;
    }

    const lockStatus = wf.moduleId ? checkModule(wf.moduleId, isModuleUnlocked) : { unlocked: true };
    const isOnboarding = wf.id === GUIDED_ONBOARDING_PLAYBOOK.id;

    items.push({
      guideId: wf.id,
      actionView: wf.actionView,
      moduleId: wf.moduleId,
      labelRoman: isOnboarding
        ? 'App Kaise Shuru Karein (Start Guide)'
        : wf.sidebarLabel?.roman_ur || wf.title.roman_ur,
      labelUr: isOnboarding
        ? 'ایپ کیسے شروع کریں (مکمل گائیڈ)'
        : wf.sidebarLabel?.ur || wf.title.ur,
      labelEn: isOnboarding
        ? 'How to Start NH POS Shop'
        : wf.sidebarLabel?.en || wf.title.en,
      queryRoman: isOnboarding
        ? 'NH POS Shop kahan se start karein aur kaise use karein?'
        : wf.howToQuery?.roman_ur || `${wf.sidebarLabel?.roman_ur || wf.title.roman_ur} kaise use karein?`,
      queryUr: isOnboarding
        ? 'NH POS Shop کہاں سے شروع کریں اور کیسے استعمال کریں؟'
        : wf.howToQuery?.ur || `${wf.sidebarLabel?.ur || wf.title.ur} کیسے استعمال کریں؟`,
      queryEn: isOnboarding
        ? 'How to start using NH POS Shop?'
        : wf.howToQuery?.en || `How to use ${wf.sidebarLabel?.en || wf.title.en}?`,
      locked: !lockStatus.unlocked || (Boolean(wf.adminOnly) && !isOwner)
    });
  }

  return items;
}

/* -------------------------------------------------------------------------- */
/* Main Tri-Lingual, Identity-Locked Smart Assistant Engine                   */
/* -------------------------------------------------------------------------- */

export function processSmartAssistantQuery(ctx: SmartAssistantQueryContext): SmartAssistantReply {
  syncAssistantKnowledgeCache();

  const now = ctx.now || new Date();
  const preferredLang: AssistantLangMode =
    ctx.lang === 'ur' ? 'ur' : ctx.lang === 'en' ? 'en' : 'roman_ur';
  const role: GuideRole = normalizeGuideRole(ctx.role, ctx.isGoogleUser);
  const isOwner = role === 'admin';
  const verifiedLabel = `NH POS AI · ${formatTimeHHMM(now)}`;

  // Detect user's exact script/language for strict Language Mirroring (with Roman Urdu priority)
  const sanitized = sanitizeAssistantQuery(ctx.rawQuery);
  const mode: AssistantLangMode = detectAssistantLanguage(sanitized, preferredLang);
  const fuzzyFull = normalizeQueryFuzzy(sanitized);

  // 1. Rate Limit Guard
  if (!ctx.bypassRateLimit && !checkRateLimit(now.getTime())) {
    return {
      intent: 'rate_limit',
      langMode: mode,
      blockedReason: 'rate_limit',
      title: pickTri(mode, {
        ur: 'براہ کرم تھوڑا انتظار کریں',
        roman_ur: 'Barah-e-Karam Thora Intezar Karein',
        en: 'Too Many Messages'
      }),
      body: pickTri(mode, {
        ur: 'آپ نے بہت تیزی سے کافی پیغامات بھیجے ہیں۔ سیکیورٹی کی وجہ سے چند سیکنڈ بعد دوبارہ کوشش کریں۔',
        roman_ur: 'Aap ne bohat tezi se kaafi paighamat bheje hain. Security ki wajah se chand seconds baad dobara koshish karein.',
        en: 'You sent too many messages in a short time. For security protection, please wait a few seconds before asking again.'
      })
    };
  }

  // 1B. Direct Guaranteed Match from the "How To" Sidebar Modules Menu
  // Always deliver full educational information even for locked modules (so Free/Pro users learn its benefits and can contact Super Admin to upgrade)
  if (ctx.forcedGuideId) {
    const wf = getWorkflowGuideById(ctx.forcedGuideId);
    if (wf) {
      const forcedMode = preferredLang;
      const mod = wf.moduleId ? checkModule(wf.moduleId, ctx.isModuleUnlocked) : { unlocked: true };
      const adminOnlyLocked = Boolean(wf.adminOnly) && !isOwner;
      const isLocked = !mod.unlocked || adminOnlyLocked;
      return {
        intent: wf.id === GUIDED_ONBOARDING_PLAYBOOK.id ? 'guided_onboarding' : `workflow_${wf.id}`,
        langMode: forcedMode,
        title: pickTri(forcedMode, wf.title),
        body: pickTri(forcedMode, wf.body),
        steps: wf.steps[forcedMode],
        exampleText: pickTri(forcedMode, wf.example),
        lockedUpgradeNotice: isLocked
          ? buildLockedUpgradeNotice(forcedMode, mod.lockedBy, mod.unlocked && adminOnlyLocked)
          : undefined,
        actionView: isLocked ? undefined : safeAction(wf.actionView),
        actionLabel: !isLocked && wf.actionLabel ? pickTri(forcedMode, wf.actionLabel) : undefined,
        verifiedLabel
      };
    }
  }

  // 2. Stage 1 — Zero-Trust Security Firewall (Never leaks schemas, rules, keys, passwords, other shops)
  if (isSecurityBlockedQuery(ctx.rawQuery, sanitized)) {
    const askedStaffPass = !isOwner && /\b(staff|admin|owner|password|pin)\b|پاس\s*ورڈ|اسٹاف/i.test(`${sanitized} ${fuzzyFull}`);
    return {
      intent: 'security_blocked',
      langMode: mode,
      blockedReason: 'security',
      title: pickTri(mode, {
        ur: 'محفوظ سیکیورٹی پابندی',
        roman_ur: 'Mehfooz Security Pabandi',
        en: 'Protected by Security Policy'
      }),
      body: askedStaffPass
        ? pickTri(mode, {
            ur: 'معذرت، پاس ورڈز، پن اور ایڈمن سیکیورٹی معلومات تک رسائی محفوظ ہے اور صرف شاپ ایڈمن کے اختیار میں ہے۔ میں کسی بھی صارف کا پاس ورڈ یا خفیہ ڈیٹا ظاہر نہیں کر سکتا۔',
            roman_ur: 'Maazrat, passwords, PIN aur admin security details mehfooz hain aur sirf Shop Admin ke ikhtiyar mein hain. Main kisi bhi user ya staff ka password ya khufiya data zahir nahi kar sakta.',
            en: 'Sorry, passwords, PINs, and admin security details are strictly protected and restricted to the Shop Admin. I cannot reveal any user’s password or private credentials.'
          })
        : pickTri(mode, {
            ur: 'معذرت، میں سسٹم کا اندرونی ڈھانچہ، سیکیورٹی رولز، انکرپشن کیز، پاس ورڈز، سپر ایڈمن تفصیلات یا کسی دوسری دکان کا ڈیٹا فراہم نہیں کر سکتا۔ میں صرف آپ کی موجودہ دکان کے NH POS Shop فیچرز میں مدد کر سکتا ہوں۔',
            roman_ur: 'Maazrat, main internal database schema, security rules, encryption keys, passwords, Super Admin secrets, ya kisi doosri dukan ka data share nahi kar sakta. Main sirf aap ki maujooda dukan ke NH POS Shop features mein madad kar sakta hoon.',
            en: 'Sorry, I cannot disclose internal database schemas, security rules, encryption keys, passwords, Super Admin secrets, or other shops’ data. I can only assist with your active shop inside NH POS Shop.'
          })
    };
  }

  // 2B. RBAC Check for Non-Admin Asking About Admin-Only Features (e.g., 90-day delete archive, staff management)
  const adminFeatureCheck = isAdminOnlyFeatureQuery(`${sanitized} ${fuzzyFull}`);
  if (!isOwner && adminFeatureCheck.matched) {
    return buildRbacBlockedReply(mode, adminFeatureCheck.topic);
  }

  if (!sanitized) {
    return {
      intent: 'empty',
      langMode: mode,
      title: pickTri(mode, {
        ur: 'اپنا سوال لکھیں',
        roman_ur: 'Apna Sawal Likhein',
        en: 'How can I help?'
      }),
      body: pickTri(mode, {
        ur: 'میں NH POS Shop کا AI اسسٹنٹ ہوں۔ آپ مجھ سے آج کی سیل، کسٹمر ادھار، ہول سیلر بقایا، ایزی لوڈ/جاز کیش، اسٹاک یا ایپ استعمال کرنے کا طریقہ پوچھ سکتے ہیں۔',
        roman_ur: 'Main NH POS Shop ka AI Assistant hoon. Aap mujh se aaj ki sale, customer udhar, wholesaler baqaya, EasyLoad/JazzCash, stock, ya app use karne ka tareeqa pooch sakte hain.',
        en: 'I am the AI Assistant for NH POS Shop. Ask about today’s sales, pending customer khata, wholesaler payables, EasyLoad/JazzCash, stock, or how to use the app.'
      }),
      verifiedLabel
    };
  }

  // 3. Stage 2 — High-Priority Natural Greetings, Identity, Well-Being & Polite Small-Talk
  const { hadGreeting, isIslamic, remainder } = stripGreetingPrefix(fuzzyFull);

  // 3A. Pure Greeting (no follow-up question)
  if (hadGreeting && !remainder) {
    return {
      intent: 'greeting',
      langMode: mode,
      title: isIslamic
        ? pickTri(mode, {
            ur: 'وعلیکم السلام!',
            roman_ur: 'Walaikum Assalam!',
            en: 'Wa-Alaikum-Assalam!'
          })
        : pickTri(mode, {
            ur: 'خوش آمدید!',
            roman_ur: 'Salam! Khush Aamdeed',
            en: 'Hello! Welcome to NH POS Shop'
          }),
      body: pickTri(mode, {
        ur: 'میں NH POS Shop کا AI اسسٹنٹ ہوں۔ بتائیے میں آپ کی دکان کے حساب کتاب میں کیا مدد کر سکتا ہوں؟',
        roman_ur: 'Main NH POS Shop ka AI Assistant hoon. Bataiye main aap ki dukan ke hisab kitab mein kya madad kar sakta hoon?',
        en: 'I am the AI Assistant for NH POS Shop. How can I help you with your shop accounting today?'
      }),
      verifiedLabel
    };
  }

  const activeQuery = remainder || fuzzyFull;
  const greetingLead = hadGreeting
    ? isIslamic
      ? pickTri(mode, {
          ur: 'وعلیکم السلام! ',
          roman_ur: 'Walaikum Assalam! ',
          en: 'Wa-Alaikum-Assalam! '
        })
      : pickTri(mode, {
          ur: 'خوش آمدید! ',
          roman_ur: 'Salam! ',
          en: 'Hello! '
        })
    : '';

  // 3B. Well-Being, Identity, or Online/Offline Probe (Strict Identity Lock — ZERO online/offline disclosure)
  const identityCheck = isWellBeingOrIdentityQuery(`${sanitized} ${activeQuery}`);
  if (identityCheck.matched) {
    const wellBeingPrefix = identityCheck.askedWellBeing
      ? pickTri(mode, {
          ur: 'میں بالکل ٹھیک ہوں، شکریہ! ',
          roman_ur: 'Main bilkul theek hoon, shukriya! ',
          en: 'I am doing great, thank you for asking! '
        })
      : '';

    return {
      intent: 'identity_smalltalk',
      langMode: mode,
      title: pickTri(mode, {
        ur: 'NH POS Shop AI اسسٹنٹ',
        roman_ur: 'NH POS Shop AI Assistant',
        en: 'NH POS Shop AI Assistant'
      }),
      body: `${greetingLead}${wellBeingPrefix}${pickTri(mode, {
        ur: 'میں NH POS Shop کا AI اسسٹنٹ ہوں۔ میں ChatGPT، Gemini یا Claude جیسا عمومی AI ماڈل نہیں ہوں—مجھے صرف NH POS Shop کے فیچرز، کیش بک، کسٹمر/ہول سیلر کھاتہ، ایزی لوڈ/جاز کیش، اسٹاک اور رپورٹس میں آپ کی مدد کے لیے تیار کیا گیا ہے۔ بتائیے آپ کی دکان کے حساب کتاب میں کیا مدد کر سکتا ہوں؟',
        roman_ur: 'Main NH POS Shop ka AI Assistant hoon. Main ChatGPT, Gemini, ya Claude jaisa general AI model nahi hoon—mujhe sirf NH POS Shop ke features, Cash Book, Customer/Wholesaler Khata, EasyLoad/JazzCash, Stock, aur Reports mein aap ki madad ke liye tayyar kiya gaya hai. Bataiye aap ki dukan ke hisab kitab mein kya madad kar sakta hoon?',
        en: 'I am the AI Assistant for NH POS Shop. I am not a general AI model like ChatGPT, Gemini, or Claude—I am built specifically to assist you with NH POS Shop features including Cash Book, Customer & Wholesaler Khata, EasyLoad/JazzCash, Stock, and Reports. How can I help with your shop today?'
      })}`,
      verifiedLabel
    };
  }

  // 3C. Gratitude / Polite Farewell
  if (isGratitudeOrFarewellQuery(activeQuery) || isGratitudeOrFarewellQuery(sanitized)) {
    return {
      intent: 'gratitude_farewell',
      langMode: mode,
      title: pickTri(mode, {
        ur: 'خوش رہیے!',
        roman_ur: 'Khush Rahiye!',
        en: 'You are welcome!'
      }),
      body: pickTri(mode, {
        ur: 'میں NH POS Shop کا AI اسسٹنٹ ہوں اور آپ کی دکان کے حساب کتاب، کھاتہ، کیش بک اور رپورٹس میں مدد کیلئے ہمیشہ حاضر ہوں۔ جب چاہیں سوال پوچھیں!',
        roman_ur: 'Main NH POS Shop ka AI Assistant hoon aur aap ki dukan ke hisab kitab, Khata, Cash Book, aur Reports mein madad ke liye hamesha hazir hoon. Jab chahein sawal poochein!',
        en: 'I am the AI Assistant for NH POS Shop, always ready to help with your Cash Book, Khata, EasyLoad/JazzCash, and Reports. Feel free to ask anytime!'
      }),
      verifiedLabel
    };
  }

  // 4. Stage 3 — Built-In Tri-Lingual Retail Translation Helper
  const translation = detectTranslationIntent(sanitized, activeQuery);
  if (translation.matched) {
    if (translation.entry) {
      const e = translation.entry;
      return {
        intent: 'translation_helper',
        langMode: mode,
        title: pickTri(mode, {
          ur: `ترجمہ: ${e.ur}`,
          roman_ur: `Tarjuma: ${e.roman_ur}`,
          en: `Translation: ${e.en}`
        }),
        body: `${greetingLead}${pickTri(mode, e.meaning)}`,
        rows: [
          { label: 'اردو (Pure Urdu)', value: e.ur, emphasis: 'positive' },
          { label: 'Roman Urdu', value: e.roman_ur, emphasis: 'neutral' },
          { label: 'English', value: e.en, emphasis: 'neutral' }
        ],
        verifiedLabel
      };
    }

    // Helpful retail glossary guide if asked to translate an unrecognized phrase
    const samples = RETAIL_GLOSSARY.slice(0, 4);
    return {
      intent: 'translation_helper',
      langMode: mode,
      title: pickTri(mode, {
        ur: 'NH POS دکاندار ڈکشنری اور ترجمہ',
        roman_ur: 'NH POS Retail Dictionary & Tarjuma',
        en: 'NH POS Retail Translation Helper'
      }),
      body: pickTri(mode, {
        ur: 'میں NH POS Shop اور دکاندار اصطلاحات (جیسے Cash Book، Galla، Khata، Udhar، Wasooli، Bachat، Kharcha، Back Cash، EasyLoad، Parchi) کا اردو، رومن اردو اور انگلش میں درست ترجمہ کر سکتا ہوں۔ چند مثالیں:',
        roman_ur: 'Main NH POS Shop aur dukan ki istilahat (jaise Cash Book, Galla, Khata, Udhar, Wasooli, Bachat, Kharcha, Back Cash, EasyLoad, Parchi) ka Urdu, Roman Urdu aur English mein durust tarjuma kar sakta hoon. Chand misalein:',
        en: 'I can translate NH POS Shop and retail accounting terms (such as Cash Book, Galla, Khata, Udhar, Wasooli, Bachat, Kharcha, Back Cash, EasyLoad, Parchi) across Pure Urdu, Roman Urdu, and English. Examples:'
      }),
      rows: samples.map(item => ({
        label: `${item.en}`,
        value: mode === 'ur' ? item.ur : `${item.roman_ur} / ${item.ur}`
      })),
      verifiedLabel
    };
  }

  const query = activeQuery.toLowerCase();
  const explicitHowTo = isHowToQuestion(query) || isHowToQuestion(sanitized);

  // 5. Stage 4 — Specific Module How-To Guides FIRST (so "How to use Shop Cash / Easy Load Ledger / Expenses" never gets hijacked by generic onboarding!)
  // Always deliver full module information regardless of Free/Pro lock status, with a clear upgrade notice when locked
  if (explicitHowTo) {
    const matchedWf = findBestWorkflowGuide(query, sanitized);
    if (matchedWf) {
      const mod = matchedWf.moduleId ? checkModule(matchedWf.moduleId, ctx.isModuleUnlocked) : { unlocked: true };
      const adminOnlyLocked = Boolean(matchedWf.adminOnly) && !isOwner;
      const isLocked = !mod.unlocked || adminOnlyLocked;
      return {
        intent: `workflow_${matchedWf.id}`,
        langMode: mode,
        title: pickTri(mode, matchedWf.title),
        body: `${greetingLead}${pickTri(mode, matchedWf.body)}`,
        steps: matchedWf.steps[mode],
        exampleText: pickTri(mode, matchedWf.example),
        lockedUpgradeNotice: isLocked
          ? buildLockedUpgradeNotice(mode, mod.lockedBy, mod.unlocked && adminOnlyLocked)
          : undefined,
        actionView: isLocked ? undefined : safeAction(matchedWf.actionView),
        actionLabel: !isLocked && matchedWf.actionLabel ? pickTri(mode, matchedWf.actionLabel) : undefined,
        verifiedLabel
      };
    }
  }

  // 5B. Step-by-Step Guided Onboarding (when asking generally how to start / use NH POS Shop)
  if (isOnboardingQuery(activeQuery) || isOnboardingQuery(sanitized)) {
    const ob = GUIDED_ONBOARDING_PLAYBOOK;
    return {
      intent: 'guided_onboarding',
      langMode: mode,
      title: pickTri(mode, ob.title),
      body: `${greetingLead}${pickTri(mode, ob.body)}`,
      steps: ob.steps[mode],
      exampleText: pickTri(mode, ob.example),
      actionView: safeAction(ob.actionView),
      actionLabel: ob.actionLabel ? pickTri(mode, ob.actionLabel) : undefined,
      verifiedLabel
    };
  }

  // 6. Stage 5 — Live Shop Record Intent Router (Strict Active Shop Scope + Tri-Lingual Mirroring)
  const data = resolveShopData(ctx.snapshot, now);

  if (!explicitHowTo) {
    // 6A. Profit / Monthly Bachat (STRICT OWNER-ONLY RBAC)
    if (
      /\b(profit|bachat|munafa|net\s+income|earning|kamai|monthly\s+summary|monthly\s+report)\b|منافع|بچت|کمائی|ماہانہ\s*خلاصہ/i.test(
        query
      )
    ) {
      if (!isOwner) {
        return buildRbacBlockedReply(mode, {
          ur: 'ماہانہ منافع اور بچت',
          roman_ur: 'Mahana Munafa aur Bachat',
          en: 'Monthly Profit & Bachat analytics'
        });
      }
      const mod = checkModule('monthly_summary', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, {
          ur: 'ماہانہ خلاصہ اور منافع',
          roman_ur: 'Monthly Summary aur Munafa',
          en: 'Monthly Summary & Profit'
        });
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
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, {
          ur: 'ماہانہ بچت اور منافع خلاصہ',
          roman_ur: 'Mahana Bachat aur Munafa Khulasa',
          en: 'Monthly Bachat & Profit Overview'
        }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `اس مہینے (${data.monthPrefix}) کا دکان ریکارڈ خلاصہ:`,
          roman_ur: `Is mahinay (${data.monthPrefix}) ka aap ki dukan ka hisab khulasa:`,
          en: `Summary for ${data.monthPrefix} from your shop ledger:`
        })}`,
        rows: [
          {
            label: pickTri(mode, { ur: 'ماہانہ کیش ان (سیل/وصولی)', roman_ur: 'Mahana Cash In (Sale/Wasooli)', en: 'Monthly Cash In' }),
            value: formatPkr(monthCashIn),
            emphasis: 'positive'
          },
          {
            label: pickTri(mode, { ur: 'ماہانہ اخراجات (کیش آؤٹ)', roman_ur: 'Mahana Kharchay (Cash Out)', en: 'Monthly Expenses' }),
            value: formatPkr(monthCashOut),
            emphasis: 'danger'
          },
          {
            label: pickTri(mode, { ur: 'ایزی لوڈ + جاز کیش کمیشن', roman_ur: 'EasyLoad + Wallet Commission', en: 'EasyLoad & Wallet Commission' }),
            value: formatPkr(monthLoadCommission + monthWalletCommission),
            emphasis: 'positive'
          },
          {
            label: pickTri(mode, { ur: 'خالص کیش فلو (ان − آؤٹ)', roman_ur: 'Khaalis Cash Flow (In − Out)', en: 'Net Cash Flow (In − Out)' }),
            value: formatPkr(netCashFlow),
            emphasis: netCashFlow >= 0 ? 'positive' : 'danger'
          }
        ],
        actionView: safeAction('monthly_summary'),
        actionLabel: pickTri(mode, {
          ur: 'ماہانہ خلاصہ کھولیں ←',
          roman_ur: 'Monthly Summary Kholein →',
          en: 'Open Monthly Summary →'
        }),
        verifiedLabel
      };
    }

    // 6B. Expenses / Kharcha (Admin sees all Shop + Back + Merged; Staff sees strictly their own expenses)
    if (/\b(expense|expenses|kharcha|kharchay|spending|cash\s*out|kitna\s+kharch)\b|خرچہ|اخراجات|کیش\s*آؤٹ/i.test(query)) {
      const mod = checkModule('expenses', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, {
          ur: 'اخراجات مینیجر',
          roman_ur: 'Expenses Manager',
          en: 'Expenses Manager'
        });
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
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, {
          ur: 'اخراجات کا خلاصہ (شاپ و بیک کیش)',
          roman_ur: 'Kharchon ka Khulasa (Shop & Back Cash)',
          en: 'Expenses Summary (Shop & Back Cash)'
        }),
        body: isOwner
          ? `${greetingLead}${pickTri(mode, {
              ur: `آج (${data.todayDate}) اور اس مہینے کے شاپ کیش و بیک کیش اخراجات:`,
              roman_ur: `Aaj (${data.todayDate}) aur is mahinay ke Shop Cash aur Back Cash kharchay:`,
              en: `Today’s and monthly Shop Cash & Back Cash expenses:`
            })}`
          : `${greetingLead}${pickTri(mode, {
              ur: `آپ کے اپنے ریکارڈ کردہ اخراجات (${data.todayDate} اور اس مہینے):`,
              roman_ur: `Aap ke apne record kiye gaye kharchay (${data.todayDate} aur is mahinay):`,
              en: `Your own recorded expenses (today and this month):`
            })}`,
        rows: [
          {
            label: pickTri(mode, { ur: 'آج شاپ کیش خرچ', roman_ur: 'Aaj Shop Cash Kharcha', en: "Today's Shop Cash Expense" }),
            value: `${formatPkr(todayExp.shopCash.expenseTotal)} (${todayExp.shopCash.expenseCount})`,
            emphasis: todayExp.shopCash.expenseTotal > 0 ? 'warning' : 'neutral'
          },
          {
            label: pickTri(mode, { ur: 'آج بیک کیش خرچ', roman_ur: 'Aaj Back Cash Kharcha', en: "Today's Back Cash Expense" }),
            value: `${formatPkr(todayExp.backCash.expenseTotal)} (${todayExp.backCash.expenseCount})`,
            emphasis: todayExp.backCash.expenseTotal > 0 ? 'warning' : 'neutral'
          },
          {
            label: pickTri(mode, { ur: 'آج کل مجموعی خرچ', roman_ur: 'Aaj Kul Majmooi Kharcha', en: "Today's Merged Total" }),
            value: `${formatPkr(todayExp.merged.expenseTotal)} (${todayExp.merged.expenseCount})`,
            emphasis: 'danger'
          },
          {
            label: pickTri(mode, { ur: 'اس مہینے کا مجموعی خرچ', roman_ur: 'Is Mahinay ka Kul Kharcha', en: 'This Month Merged Total' }),
            value: `${formatPkr(monthExp.merged.expenseTotal)} (${monthExp.merged.expenseCount})`,
            emphasis: 'danger'
          }
        ],
        actionView: safeAction('expenses'),
        actionLabel: pickTri(mode, {
          ur: 'اخراجات مینیجر کھولیں ←',
          roman_ur: 'Expenses Kholein →',
          en: 'Open Expenses →'
        }),
        verifiedLabel
      };
    }

    // 6C. Owner Back Cash Safe Vault (RBAC: Admin & unlocked Manager only)
    if (/\b(back\s*cash|safe\s*cash|owner\s*reserve|vault\s*balance|safe\s*balance)\b|بیک\s*کیش|محفوظ\s*کیش/i.test(query)) {
      if (role !== 'admin' && role !== 'manager') {
        return buildRbacBlockedReply(mode, {
          ur: 'مالک کا بیک کیش ریزرو',
          roman_ur: 'Malik ka Back Cash Reserve',
          en: 'Owner Back Cash Safe Reserve'
        });
      }
      const mod = checkModule('back_cash', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, {
          ur: 'بیک کیش مینیجر',
          roman_ur: 'Back Cash Manager',
          en: 'Back Cash Manager'
        });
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
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, {
          ur: 'بیک کیش خلاصہ (آج)',
          roman_ur: 'Back Cash Khulasa (Aaj)',
          en: 'Back Cash Summary (Today)'
        }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `آج (${data.todayDate}) کے بیک کیش کی تفصیل:`,
          roman_ur: `Aaj (${data.todayDate}) ke Back Cash ki tafseel:`,
          en: `Today’s Back Cash safe entries (${data.todayDate}):`
        })}`,
        rows: [
          { label: pickTri(mode, { ur: 'کل ریسیونگ / آمد', roman_ur: 'Kul Receiving / Aamad', en: 'Receiving / Inflow' }), value: formatPkr(receiving), emphasis: 'positive' },
          { label: pickTri(mode, { ur: 'کل آؤٹ / ٹرانسفر', roman_ur: 'Kul Out / Transfer', en: 'Payouts / Outflow' }), value: formatPkr(payouts), emphasis: 'warning' },
          { label: pickTri(mode, { ur: 'آج کا کمیشن', roman_ur: 'Aaj ka Commission', en: "Today's Commission" }), value: formatPkr(commission), emphasis: 'positive' },
          { label: pickTri(mode, { ur: 'آج کا نیٹ بیک کیش', roman_ur: 'Aaj ka Net Back Cash', en: 'Today Net Back Cash' }), value: formatPkr(receiving + commission - payouts), emphasis: 'neutral' }
        ],
        actionView: safeAction('back_cash'),
        actionLabel: pickTri(mode, {
          ur: 'بیک کیش کھولیں ←',
          roman_ur: 'Back Cash Kholein →',
          en: 'Open Back Cash →'
        }),
        verifiedLabel
      };
    }

    // 6D. Bill / Invoice Number Lookup (e.g., "bill #105", "invoice 204")
    const billMatch = query.match(/(?:bill|invoice|inv|parchi|بل|انوائس|پرچی)\s*(?:no\.?|number|#)?\s*#?([a-z0-9-]{2,20})/i);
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
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, {
            ur: `کسٹمر بل #${custBill.invoice_number || custBill.id}`,
            roman_ur: `Customer Bill #${custBill.invoice_number || custBill.id}`,
            en: `Customer Bill #${custBill.invoice_number || custBill.id}`
          }),
          body: `${greetingLead}${pickTri(mode, {
            ur: `گاہک: ${custBill.customer_name} (${custBill.created_date})`,
            roman_ur: `Customer: ${custBill.customer_name} (${custBill.created_date})`,
            en: `Customer: ${custBill.customer_name} (${custBill.created_date})`
          })}`,
          rows: [
            { label: pickTri(mode, { ur: 'کل بل', roman_ur: 'Kul Bill', en: 'Total Bill' }), value: formatPkr(custBill.total_bill) },
            { label: pickTri(mode, { ur: 'وصول شدہ', roman_ur: 'Wasool Shuda', en: 'Received' }), value: formatPkr(custBill.total_received || 0), emphasis: 'positive' },
            { label: pickTri(mode, { ur: 'باقی ادھار', roman_ur: 'Baqi Udhar', en: 'Remaining Balance' }), value: formatPkr(custBill.remaining_balance), emphasis: custBill.remaining_balance > 0 ? 'danger' : 'positive' },
            {
              label: pickTri(mode, { ur: 'اسٹیٹس', roman_ur: 'Status', en: 'Status' }),
              value:
                custBill.status === 'paid'
                  ? pickTri(mode, { ur: 'مکمل ادا (Paid)', roman_ur: 'Mukammal Ada (Paid)', en: 'Paid' })
                  : pickTri(mode, { ur: 'باقی (Pending)', roman_ur: 'Baqi (Pending)', en: 'Pending' })
            }
          ],
          actionView: safeAction('customer'),
          actionLabel: pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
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
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, {
            ur: `ہول سیلر بل #${wholeBill.invoice_number || wholeBill.id}`,
            roman_ur: `Wholesaler Bill #${wholeBill.invoice_number || wholeBill.id}`,
            en: `Wholesaler Bill #${wholeBill.invoice_number || wholeBill.id}`
          }),
          body: `${greetingLead}${pickTri(mode, {
            ur: `ہول سیلر / ایجنسی: ${wholeBill.customer_name} (${wholeBill.created_date})`,
            roman_ur: `Wholesaler / Dealer: ${wholeBill.customer_name} (${wholeBill.created_date})`,
            en: `Wholesaler / Dealer: ${wholeBill.customer_name} (${wholeBill.created_date})`
          })}`,
          rows: [
            { label: pickTri(mode, { ur: 'کل بل', roman_ur: 'Kul Bill', en: 'Total Bill' }), value: formatPkr(wholeBill.total_bill) },
            { label: pickTri(mode, { ur: 'ادا شدہ', roman_ur: 'Ada Shuda', en: 'Paid' }), value: formatPkr(wholeBill.total_paid || 0), emphasis: 'positive' },
            { label: pickTri(mode, { ur: 'باقی واجب الادا', roman_ur: 'Baqi Payable', en: 'Remaining Payable' }), value: formatPkr(wholeBill.remaining_balance), emphasis: wholeBill.remaining_balance > 0 ? 'warning' : 'positive' },
            {
              label: pickTri(mode, { ur: 'اسٹیٹس', roman_ur: 'Status', en: 'Status' }),
              value:
                wholeBill.status === 'paid'
                  ? pickTri(mode, { ur: 'مکمل ادا (Paid)', roman_ur: 'Mukammal Ada (Paid)', en: 'Paid' })
                  : pickTri(mode, { ur: 'باقی (Pending)', roman_ur: 'Baqi (Pending)', en: 'Pending' })
            }
          ],
          actionView: safeAction('wholesaler'),
          actionLabel: pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' }),
          verifiedLabel
        };
      }

      return {
        intent: 'bill_lookup',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, {
          ur: `بل #${billMatch[1]} نہیں ملا`,
          roman_ur: `Bill #${billMatch[1]} Nahi Mila`,
          en: `Bill #${billMatch[1]} Not Found`
        }),
        body: pickTri(mode, {
          ur: `آپ کے ریکارڈ میں بل نمبر #${billMatch[1]} موجود نہیں ہے۔ برائے مہربانی کسٹمر یا ہول سیلر کھاتہ میں نمبر چیک کریں۔`,
          roman_ur: `Aap ke record mein bill number #${billMatch[1]} maujood nahi hai. Barah-e-karam Customer ya Wholesaler Khata mein number check karein.`,
          en: `No active customer or wholesaler bill matched #${billMatch[1]} in your shop records.`
        }),
        actionView: safeAction('customer'),
        actionLabel: pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
        verifiedLabel
      };
    }

    // 6E-0. EasyLoad Purchase Report (Cash Paid, SIM Received, Commission)
    if (
      /\b(easyload\s+purchase\s+report|load\s+purchase\s+report|purchase\s+report|kitna\s+load\s+khareed|load\s+khareeda|easyload\s+purchases?)\b|ایزی\s*لوڈ\s*خریداری\s*رپورٹ|لوڈ\s*خریداری/i.test(
        query
      )
    ) {
      const loadMod = checkModule('easyload', ctx.isModuleUnlocked);
      if (!loadMod.unlocked) {
        return buildModuleLockedReply(mode, loadMod.lockedBy, { ur: 'ایزی لوڈ کھاتہ', roman_ur: 'EasyLoad Khata', en: 'EasyLoad Ledger' });
      }
      const repMod = checkModule('reports', ctx.isModuleUnlocked);
      if (!repMod.unlocked) {
        return buildModuleLockedReply(mode, repMod.lockedBy, { ur: 'رپورٹس سینٹر', roman_ur: 'Reports Center', en: 'Reports Center' });
      }

      const recordMap: Record<string, EasyloadRecord> = {};
      for (const rec of data.easyloadRecords) {
        if (rec?.date_recorded) {
          recordMap[rec.date_recorded] = rec;
        }
      }

      const isTodayOnly = /\b(today|aaj)\b|آج/i.test(query);
      const isMonthOnly = /\b(month|monthly|mahina|mahinay)\b|ماہانہ|مہینے/i.test(query);
      const fromDate = isTodayOnly ? data.todayDate : isMonthOnly ? `${data.monthPrefix}-01` : undefined;
      const toDate = isTodayOnly || isMonthOnly ? data.todayDate : undefined;

      const report = buildEasyloadPurchaseReport({
        dailyTransactions: data.dailyTransactions,
        easyloadRecords: recordMap,
        commissionConfig: data.easyloadCommissionConfig,
        fromDate,
        toDate
      });

      const periodLabel = {
        ur: isTodayOnly ? `آج (${data.todayDate})` : isMonthOnly ? `اس مہینے (${data.monthPrefix})` : 'مکمل ریکارڈ',
        roman_ur: isTodayOnly ? `Aaj (${data.todayDate})` : isMonthOnly ? `Is Mahinay (${data.monthPrefix})` : 'Mukammal Record',
        en: isTodayOnly ? `Today (${data.todayDate})` : isMonthOnly ? `This Month (${data.monthPrefix})` : 'All Shop Records'
      };

      if (report.grandTotals.totalEntries === 0) {
        return {
          intent: 'easyload_purchase_report',
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, {
            ur: 'ایزی لوڈ خریداری رپورٹ خالی ہے',
            roman_ur: 'EasyLoad Khareedari Report Khali Hai',
            en: 'No EasyLoad Purchases Found'
          }),
          body: `${greetingLead}${pickTri(mode, {
            ur: `${periodLabel.ur} میں کوئی ایزی لوڈ خریداری ریکارڈ نہیں ملی۔`,
            roman_ur: `${periodLabel.roman_ur} mein koi EasyLoad khareedari record nahi mili.`,
            en: `No EasyLoad purchases recorded for ${periodLabel.en}.`
          })}`,
          actionView: safeAction('reports'),
          actionLabel: pickTri(mode, { ur: 'رپورٹس سینٹر کھولیں ←', roman_ur: 'Reports Center Kholein →', en: 'Open Reports Center →' }),
          verifiedLabel
        };
      }

      const rateLabel = report.grandTotals.rateSummaryLabel;
      const rows: SmartAssistantRow[] = [
        { label: pickTri(mode, { ur: 'کل کیش ادائیگی', roman_ur: 'Kul Cash Adaiygi', en: 'Total Cash Paid' }), value: formatPkr(report.grandTotals.totalPaid), emphasis: 'neutral' },
        { label: pickTri(mode, { ur: `سم بیلنس موصول (${rateLabel} سمیت)`, roman_ur: `SIM Balance Wasool (${rateLabel})`, en: 'SIM Balance Received' }), value: formatPkr(report.grandTotals.totalReceived), emphasis: 'positive' },
        { label: pickTri(mode, { ur: `کل کمیشن منافع (${rateLabel})`, roman_ur: `Kul Commission (${rateLabel})`, en: `Commission Earned (${rateLabel})` }), value: formatPkr(report.grandTotals.totalCommission), emphasis: 'positive' },
        { label: pickTri(mode, { ur: 'انٹریز / فعال دن', roman_ur: 'Entries / Din', en: 'Entries / Active Days' }), value: `${report.grandTotals.totalEntries} / ${report.grandTotals.activeDays}` }
      ];

      if (report.networkTotals.jazz.received > 0) rows.push({ label: 'Jazz Received', value: formatPkr(report.networkTotals.jazz.received) });
      if (report.networkTotals.telenor.received > 0) rows.push({ label: 'Telenor Received', value: formatPkr(report.networkTotals.telenor.received) });
      if (report.networkTotals.zong.received > 0) rows.push({ label: 'Zong Received', value: formatPkr(report.networkTotals.zong.received) });
      if (report.networkTotals.ufone.received > 0) rows.push({ label: 'Ufone Received', value: formatPkr(report.networkTotals.ufone.received) });

      return {
        intent: 'easyload_purchase_report',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'ایزی لوڈ خریداری رپورٹ', roman_ur: 'EasyLoad Khareedari Report', en: 'EasyLoad Purchase Report' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `${periodLabel.ur} کی ایزی لوڈ خریداری تفصیل:`,
          roman_ur: `${periodLabel.roman_ur} ki EasyLoad khareedari tafseel:`,
          en: `EasyLoad purchase report summary (${periodLabel.en}):`
        })}`,
        rows,
        actionView: safeAction('reports'),
        actionLabel: pickTri(mode, { ur: 'رپورٹس سینٹر کھولیں ←', roman_ur: 'Reports Center Kholein →', en: 'Open Reports Center →' }),
        verifiedLabel
      };
    }

    // 6E. EasyLoad & JazzCash / EasyPaisa Sending / Receiving / Commission
    if (
      /\b(easyload|easy\s*load|jazz\s*cash|jazzcash|easypaisa|easy\s*paisa|jazz|zong|ufone|telenor|load\s+sale|sim\s+balance|commission|sending|receiving)\b|ایزی\s*لوڈ|جاز\s*کیش|ایزی\s*پیسہ|زونگ|یوفون|ٹیلی\s*نار|کمیشن|سینڈنگ|ریسیونگ/i.test(
        query
      )
    ) {
      const loadMod = checkModule('easyload', ctx.isModuleUnlocked);
      if (!loadMod.unlocked) {
        return buildModuleLockedReply(mode, loadMod.lockedBy, { ur: 'ایزی لوڈ کھاتہ', roman_ur: 'EasyLoad Khata', en: 'EasyLoad Ledger' });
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
      const walletReceiving = todayWallet.filter(t => t.type === 'receiving').reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const walletSending = todayWallet
        .filter(t => t.type === 'out' && t.extra_fields?.is_expense !== true)
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const walletCommission = todayWallet.filter(t => t.type === 'commission').reduce((s, t) => s + (Number(t.amount) || 0), 0);

      if (!todayLoad && todayWallet.length === 0) {
        return {
          intent: 'easyload_jazzcash',
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, {
            ur: 'ایزی لوڈ / جاز کیش ریکارڈ خالی ہے',
            roman_ur: 'EasyLoad / JazzCash Record Khali Hai',
            en: 'No EasyLoad / JazzCash Record Yet'
          }),
          body: `${greetingLead}${pickTri(mode, {
            ur: 'آج کا ایزی لوڈ یا جاز کیش ریکارڈ ابھی درج نہیں ہوا۔ ایزی لوڈ کھاتہ کھول کر اوپننگ/کلوزنگ بیلنس درج کریں۔',
            roman_ur: 'Aaj ka EasyLoad ya JazzCash record abhi darj nahi hua. EasyLoad Khata khol kar Opening/Closing balance darj karein.',
            en: 'No EasyLoad or JazzCash entry has been saved yet. Open EasyLoad Ledger to enter SIM balances.'
          })}`,
          actionView: safeAction('easyload'),
          actionLabel: pickTri(mode, { ur: 'ایزی لوڈ کھاتہ کھولیں ←', roman_ur: 'EasyLoad Khata Kholein →', en: 'Open EasyLoad Ledger →' }),
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [];
      if (todayLoad) {
        rows.push(
          { label: 'Jazz / Telenor', value: `${formatPkr(jazzSale)} / ${formatPkr(telenorSale)}` },
          { label: 'Zong / Ufone', value: `${formatPkr(zongSale)} / ${formatPkr(ufoneSale)}` },
          { label: pickTri(mode, { ur: 'کل ایزی لوڈ سیل', roman_ur: 'Kul EasyLoad Sale', en: 'Total EasyLoad Sale' }), value: formatPkr(totalLoadSale), emphasis: 'positive' },
          { label: pickTri(mode, { ur: 'ایزی لوڈ کمیشن', roman_ur: 'EasyLoad Commission', en: 'EasyLoad Commission' }), value: formatPkr(loadCommission), emphasis: 'positive' }
        );
      }
      if (backModUnlocked && (walletReceiving > 0 || walletSending > 0 || walletCommission > 0)) {
        rows.push(
          { label: pickTri(mode, { ur: 'آج ریسیونگ / سینڈنگ', roman_ur: 'Aaj Receiving / Sending', en: 'Today Receiving / Sending' }), value: `${formatPkr(walletReceiving)} / ${formatPkr(walletSending)}` },
          { label: pickTri(mode, { ur: 'مجموعی کمیشن (لوڈ + والٹ)', roman_ur: 'Kul Commission (Load + Wallet)', en: 'Total Commission (Load + Wallet)' }), value: formatPkr(loadCommission + walletCommission), emphasis: 'positive' }
        );
      }

      return {
        intent: 'easyload_jazzcash',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'ایزی لوڈ اور جاز کیش خلاصہ', roman_ur: 'EasyLoad aur JazzCash Khulasa', en: 'EasyLoad & JazzCash Summary' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `ریکارڈ تاریخ: ${todayLoad?.date_recorded || data.todayDate}`,
          roman_ur: `Record tareekh: ${todayLoad?.date_recorded || data.todayDate}`,
          en: `Latest register (${todayLoad?.date_recorded || data.todayDate}):`
        })}`,
        rows,
        actionView: safeAction('easyload'),
        actionLabel: pickTri(mode, { ur: 'ایزی لوڈ کھاتہ کھولیں ←', roman_ur: 'EasyLoad Khata Kholein →', en: 'Open EasyLoad Ledger →' }),
        verifiedLabel
      };
    }

    // 6F. Today's Khata Recovery (Wasooli)
    if (/\b(wasooli|vasooli|recovery|recoveries|kitni\s+wasooli|customer\s+payment\s+today)\b|وصولی|ادھار\s*وصول/i.test(query)) {
      const mod = checkModule('daily_cash', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, { ur: 'روزانہ کیش بک', roman_ur: 'Rozana Cash Book', en: 'Daily Cash Book' });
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
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'آج کی ادھار وصولی (Wasooli)', roman_ur: 'Aaj ki Udhar Wasooli', en: "Today's Khata Recovery" }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `آج (${data.todayDate}) گاہکوں سے کل وصول شدہ رقم:`,
          roman_ur: `Aaj (${data.todayDate}) customers se kul wasool shuda raqam:`,
          en: `Customer khata recoveries logged on ${data.todayDate}:`
        })}`,
        rows: [
          { label: pickTri(mode, { ur: 'کل وصولی', roman_ur: 'Kul Wasooli', en: 'Total Recovered' }), value: formatPkr(totalRecovery), emphasis: totalRecovery > 0 ? 'positive' : 'neutral' },
          { label: pickTri(mode, { ur: 'وصولی انٹریز', roman_ur: 'Wasooli Entries', en: 'Recovery Entries' }), value: String(recoveries.length) }
        ],
        actionView: safeAction('customer'),
        actionLabel: pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
        verifiedLabel
      };
    }

    // 6G. Pending Wholesaler Payables ("kis ko paise dene hain")
    if (
      /\b(wholesaler|wholesalers|dealer|dealers|supplier|suppliers|agency|payable|payables|dene\s+hain|denay\s+hain|kis\s+ko\s+paise)\b|ہول\s*سیلر|ڈیلر|سپلائر|کس\s*کو\s*پیسے|دینے\s*ہیں/i.test(
        query
      )
    ) {
      const mod = checkModule('wholesaler', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, { ur: 'ہول سیلر کھاتہ', roman_ur: 'Wholesaler Khata', en: 'Wholesaler Ledger' });
      }

      const pending = data.wholesalerBills
        .filter(b => b.status !== 'paid' && (Number(b.remaining_balance) || 0) > 0)
        .sort((a, b) => (Number(b.remaining_balance) || 0) - (Number(a.remaining_balance) || 0));

      const totalPayable = pending.reduce((s, b) => s + (Number(b.remaining_balance) || 0), 0);

      if (pending.length === 0) {
        return {
          intent: 'pending_payable',
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, { ur: 'کوئی ہول سیلر بقایا نہیں', roman_ur: 'Koi Wholesaler Baqaya Nahi', en: 'No Pending Wholesaler Payables' }),
          body: `${greetingLead}${pickTri(mode, {
            ur: 'ماشاءاللہ! اس وقت کسی ہول سیلر یا ڈیلر کا کوئی بقایا واجب الادا نہیں ہے۔',
            roman_ur: 'MashaAllah! Is waqt kisi wholesaler ya dealer ka koi baqaya dene wala nahi hai (Rs. 0).',
            en: 'All wholesaler and dealer bills are clear — Rs. 0 pending payable.'
          })}`,
          actionView: safeAction('wholesaler'),
          actionLabel: pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' }),
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [
        {
          label: pickTri(mode, { ur: 'کل واجب الادا رقم', roman_ur: 'Kul Dene Wali Raqam', en: 'Total Pending Payable' }),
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
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'ہول سیلر واجب الادا (دینے والے پیسے)', roman_ur: 'Wholesaler Baqaya (Dene Walay Paise)', en: 'Pending Wholesaler Payables' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `${pending.length} ہول سیلر بل باقی ہیں۔ سرفہرست تفصیل:`,
          roman_ur: `${pending.length} wholesaler bills baqi hain. Top tafseel:`,
          en: `${pending.length} pending wholesaler bill(s) in your ledger:`
        })}`,
        rows,
        actionView: safeAction('wholesaler'),
        actionLabel: pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' }),
        verifiedLabel
      };
    }

    // 6H. Pending Customer Receivables ("kis se paise lene hain" / "pending payments" / "udhar" / "khata")
    if (
      /\b(pending\s+payment|pending\s+khata|pending\s+udhar|receivable|receivables|kis\s+se\s+paise|kis\s+say\s+paise|lene\s+hain|lenay\s+hain|customer\s+udhar|customer\s+khata|baqaya|udhar\s+list|customers?\s+owe|unpaid\s+bills?|credit\s+ledger)\b|پیسے\s*لینے|باقی\s*ادھار|کسٹمر\s*ادھار|کن\s*گاہکوں|^(?:khata|udhar|کھاتہ|ادھار)$/i.test(
        query
      )
    ) {
      const mod = checkModule('customer', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, { ur: 'کسٹمر کھاتہ', roman_ur: 'Customer Khata', en: 'Customer Khata' });
      }

      const pending = data.customerBills
        .filter(b => b.status !== 'paid' && (Number(b.remaining_balance) || 0) > 0)
        .sort((a, b) => (Number(b.remaining_balance) || 0) - (Number(a.remaining_balance) || 0));

      const totalReceivable = pending.reduce((s, b) => s + (Number(b.remaining_balance) || 0), 0);

      if (pending.length === 0) {
        return {
          intent: 'pending_receivable',
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, { ur: 'کوئی باقی ادھار نہیں', roman_ur: 'Koi Baqi Udhar Nahi', en: 'No Pending Customer Khata' }),
          body: `${greetingLead}${pickTri(mode, {
            ur: 'اس وقت کسی گاہک پر کوئی ادھار باقی نہیں ہے (Rs. 0)۔',
            roman_ur: 'Is waqt kisi customer par koi udhar baqi nahi hai (Rs. 0).',
            en: 'There are currently no pending customer credit bills (Rs. 0 receivable).'
          })}`,
          actionView: safeAction('customer'),
          actionLabel: pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customers & Khata →' }),
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [
        {
          label: pickTri(mode, { ur: 'کل لینے والا ادھار', roman_ur: 'Kul Lene Wala Udhar', en: 'Total Receivable' }),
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
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, { ur: 'باقی کسٹمر ادھار (لینے والے پیسے)', roman_ur: 'Baqi Customer Udhar (Lene Walay Paise)', en: 'Pending Customer Payments (Khata)' }),
        body: `${greetingLead}${pickTri(mode, {
          ur: `${pending.length} گاہکوں کے بل باقی ہیں۔ سرفہرست تفصیل:`,
          roman_ur: `${pending.length} customers ke bills baqi hain. Top tafseel:`,
          en: `${pending.length} customer bill(s) currently have pending balances:`
        })}`,
        rows,
        actionView: safeAction('customer'),
        actionLabel: pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customers & Khata →' }),
        verifiedLabel
      };
    }

    // 6I. Low Stock / Out of Stock / Inventory Value
    if (
      /\b(low\s*stock|out\s*of\s*stock|stock\s*value|inventory\s*value|stock\s*khatam|kam\s*stock|bottle\s*stock|crate\s*stock|kitna\s*stock|stock\s*summary)\b|کم\s*اسٹاک|اسٹاک\s*ختم|اسٹاک\s*کی\s*مالیت|بوتل\s*اسٹاک/i.test(
        query
      )
    ) {
      const mod = checkModule('bottle_stock', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, { ur: 'بوتل اور اسٹاک', roman_ur: 'Bottle aur Stock', en: 'Bottle Stock & Inventory' });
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
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, { ur: 'اسٹاک لسٹ خالی ہے', roman_ur: 'Stock List Khali Hai', en: 'No Stock Items Added Yet' }),
          body: `${greetingLead}${pickTri(mode, {
            ur: 'ابھی تک کوئی آئٹم اسٹاک میں شامل نہیں کیا گیا۔ بوتل اسٹاک یا پرائس لسٹ میں آئٹمز شامل کریں۔',
            roman_ur: 'Abhi tak koi item stock mein shamil nahi kiya gaya. Bottle Stock ya Items Price List mein items add karein.',
            en: 'No inventory items are recorded yet. Add your items in Bottle Stock or Items Price List.'
          })}`,
          actionView: safeAction('bottle_stock'),
          actionLabel: pickTri(mode, { ur: 'اسٹاک کھولیں ←', roman_ur: 'Bottle Stock Kholein →', en: 'Open Bottle Stock →' }),
          verifiedLabel
        };
      }

      const rows: SmartAssistantRow[] = [
        { label: pickTri(mode, { ur: 'کل آئٹمز / یونٹس', roman_ur: 'Kul Items / Units', en: 'Total SKUs / Units' }), value: `${data.bottleItems.length} / ${totalStockUnits}` },
        { label: pickTri(mode, { ur: 'ختم شدہ (0 اسٹاک)', roman_ur: 'Khatam Shuda (0 Stock)', en: 'Out of Stock (0)' }), value: `${outOfStock.length}`, emphasis: outOfStock.length > 0 ? 'danger' : 'positive' },
        { label: pickTri(mode, { ur: 'کم اسٹاک (1–5)', roman_ur: 'Kam Stock (1–5)', en: 'Low Stock (1–5)' }), value: `${lowStock.length}`, emphasis: lowStock.length > 0 ? 'warning' : 'positive' }
      ];

      if (wantsValue || isOwner) {
        rows.push({
          label: pickTri(mode, { ur: 'کل اسٹاک مالیت', roman_ur: 'Kul Stock Maliyat', en: 'Total Stock Value' }),
          value: formatPkr(totalStockValue),
          emphasis: 'positive'
        });
      }

      const alertItems = [...outOfStock, ...lowStock].slice(0, 4);
      for (const item of alertItems) {
        rows.push({
          label: item.item_name,
          value: `${item.total_stock} ${pickTri(mode, { ur: 'باقی', roman_ur: 'baqi', en: 'left' })}`,
          emphasis: item.total_stock <= 0 ? 'danger' : 'warning'
        });
      }

      return {
        intent: wantsValue ? 'stock_value' : 'low_stock',
        langMode: mode,
        usesRecords: true,
        title: wantsValue
          ? pickTri(mode, { ur: 'کل اسٹاک مالیت اور صورتحال', roman_ur: 'Kul Stock Maliyat aur Surat-e-Haal', en: 'Inventory Value & Stock Status' })
          : pickTri(mode, { ur: 'کم اور ختم شدہ اسٹاک الرٹ', roman_ur: 'Kam aur Khatam Shuda Stock Alert', en: 'Low & Out-of-Stock Alert' }),
        body:
          outOfStock.length === 0 && lowStock.length === 0
            ? `${greetingLead}${pickTri(mode, {
                ur: `تمام ${data.bottleItems.length} آئٹمز کا اسٹاک مناسب مقدار میں دستیاب ہے۔`,
                roman_ur: `Tamam ${data.bottleItems.length} items ka stock munasib miqdar mein maujood hai.`,
                en: `All ${data.bottleItems.length} stock items are healthy (above 5 units).`
              })}`
            : `${greetingLead}${pickTri(mode, {
                ur: `${outOfStock.length} آئٹم ختم اور ${lowStock.length} آئٹم کم اسٹاک پر ہیں۔`,
                roman_ur: `${outOfStock.length} item khatam aur ${lowStock.length} item kam stock par hain:`,
                en: `${outOfStock.length} item(s) out of stock and ${lowStock.length} running low:`
              })}`,
        rows,
        actionView: safeAction('bottle_stock'),
        actionLabel: pickTri(mode, { ur: 'اسٹاک مینجر کھولیں ←', roman_ur: 'Bottle Stock Kholein →', en: 'Open Bottle Stock →' }),
        verifiedLabel
      };
    }

    // 6J. Pending Reminders
    if (/\b(reminder|reminders|due\s+task|alert|alerts|yaad\s+dahani)\b|ریمائنڈر|یاد\s*دہانی/i.test(query)) {
      const mod = checkModule('reminders', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, { ur: 'ریمائنڈر اور الرٹس', roman_ur: 'Reminders aur Alerts', en: 'Reminders & Alerts' });
      }

      const pendingReminders = data.reminders
        .filter(r => r.status === 'pending')
        .sort((a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || ''));

      if (pendingReminders.length === 0) {
        return {
          intent: 'reminders_pending',
          langMode: mode,
          usesRecords: true,
          title: pickTri(mode, { ur: 'کوئی پینڈنگ ریمائنڈر نہیں', roman_ur: 'Koi Pending Reminder Nahi', en: 'No Pending Reminders' }),
          body: `${greetingLead}${pickTri(mode, {
            ur: 'اس وقت کوئی باقی ریمائنڈر موجود نہیں ہے۔',
            roman_ur: 'Is waqt koi pending reminder maujood nahi hai.',
            en: 'You have no pending reminders right now.'
          })}`,
          actionView: safeAction('reminders'),
          actionLabel: pickTri(mode, { ur: 'ریمائنڈرز کھولیں ←', roman_ur: 'Reminders Kholein →', en: 'Open Reminders →' }),
          verifiedLabel
        };
      }

      return {
        intent: 'reminders_pending',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, {
          ur: `پینڈنگ ریمائنڈرز (${pendingReminders.length})`,
          roman_ur: `Pending Reminders (${pendingReminders.length})`,
          en: `Pending Reminders (${pendingReminders.length})`
        }),
        body: `${greetingLead}${pickTri(mode, {
          ur: 'آپ کے آنے والے یا باقی ریمائنڈرز:',
          roman_ur: 'Aap ke aanay walay ya baqi reminders:',
          en: 'Your active pending reminders:'
        })}`,
        rows: pendingReminders.slice(0, 5).map(r => ({
          label: r.message.slice(0, 48),
          value: r.scheduled_date || data.todayDate,
          emphasis: r.scheduled_date <= data.todayDate ? 'warning' : 'neutral'
        })),
        actionView: safeAction('reminders'),
        actionLabel: pickTri(mode, { ur: 'ریمائنڈرز کھولیں ←', roman_ur: 'Reminders Kholein →', en: 'Open Reminders →' }),
        verifiedLabel
      };
    }

    // 6K. Today / Yesterday / Monthly Sales & Galla / Cash Book Summary
    if (
      /\b(today'?s?\s*sale|aaj\s*ki\s*sale|aaj\s*sale|yesterday'?s?\s*sale|kal\s*ki\s*sale|monthly\s*sale|month\s*sale|is\s*mahinay\s*ki\s*sale|sale\s*batao|sales\s*summary|kitni\s*sale|cash\s*in\s*today|galla\s*ka\s*hisab|aaj\s*ka\s*galla|shop\s*cash|cash\s*book)\b|آج\s*کی\s*سیل|کل\s*کی\s*سیل|ماہانہ\s*سیل|کتنی\s*سیل|گلہ\s*کا\s*حساب|کیش\s*بک/i.test(
        query
      )
    ) {
      const mod = checkModule('daily_cash', ctx.isModuleUnlocked);
      if (!mod.unlocked) {
        return buildModuleLockedReply(mode, mod.lockedBy, { ur: 'روزانہ کیش بک', roman_ur: 'Rozana Cash Book', en: 'Daily Cash Book' });
      }

      const isYesterday = /\b(yesterday|kal)\b|کل\s*کی/i.test(query);
      const isMonthly = /\b(monthly|month|mahina|mahinay)\b|ماہانہ|مہینے/i.test(query);

      const targetLabel = {
        ur: isMonthly ? `اس مہینے (${data.monthPrefix})` : isYesterday ? `کل (${data.yesterdayDate})` : `آج (${data.todayDate})`,
        roman_ur: isMonthly ? `Is Mahinay (${data.monthPrefix})` : isYesterday ? `Kal (${data.yesterdayDate})` : `Aaj (${data.todayDate})`,
        en: isMonthly ? `This Month (${data.monthPrefix})` : isYesterday ? `Yesterday (${data.yesterdayDate})` : `Today (${data.todayDate})`
      };

      const filteredTx = data.dailyTransactions.filter(t => {
        if (isMonthly) return t.transaction_date?.startsWith(data.monthPrefix);
        return t.transaction_date === (isYesterday ? data.yesterdayDate : data.todayDate);
      });

      const saleTx = filteredTx.filter(t => t.type === 'in' || t.type === 'bill_add' || t.type === 'payment');
      const totalSaleInflow = saleTx.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const totalOutflow = filteredTx
        .filter(t => t.type === 'out')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const opening = filteredTx
        .filter(t => t.type === 'opening')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const recoveryTotal = filteredTx
        .filter(t => t.type === 'payment' || (t.type === 'in' && t.party_type === 'customer'))
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);

      const rows: SmartAssistantRow[] = [
        {
          label: pickTri(mode, { ur: 'کل سیل اور کیش ان', roman_ur: 'Kul Sale aur Cash In', en: 'Total Sales / Cash In' }),
          value: formatPkr(totalSaleInflow),
          emphasis: 'positive'
        },
        {
          label: pickTri(mode, { ur: 'کل ٹرانزیکشنز', roman_ur: 'Kul Transactions', en: 'Total Entries' }),
          value: String(saleTx.length)
        }
      ];

      if (recoveryTotal > 0) {
        rows.push({
          label: pickTri(mode, { ur: 'اس میں ادھار وصولی', roman_ur: 'Is Mein Udhar Wasooli', en: 'Incl. Khata Recoveries' }),
          value: formatPkr(recoveryTotal),
          emphasis: 'positive'
        });
      }
      if (!isMonthly && opening > 0) {
        rows.push({
          label: pickTri(mode, { ur: 'اوپننگ کیش (گلہ)', roman_ur: 'Opening Cash (Galla)', en: 'Opening Cash' }),
          value: formatPkr(opening)
        });
      }
      if (!isMonthly && (opening > 0 || totalOutflow > 0)) {
        rows.push({
          label: pickTri(mode, { ur: 'گلہ نیٹ بیلنس', roman_ur: 'Galla Net Balance', en: 'Drawer Net Balance' }),
          value: formatPkr(opening + totalSaleInflow - totalOutflow),
          emphasis: opening + totalSaleInflow - totalOutflow >= 0 ? 'positive' : 'warning'
        });
      }

      return {
        intent: isMonthly ? 'monthly_sales' : isYesterday ? 'yesterday_sales' : 'today_sales',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, {
          ur: `${targetLabel.ur} کی سیل اور گلہ`,
          roman_ur: `${targetLabel.roman_ur} ki Sale aur Galla`,
          en: `${targetLabel.en} Sales & Cash Book`
        }),
        body:
          saleTx.length === 0 && opening === 0
            ? `${greetingLead}${pickTri(mode, {
                ur: `${targetLabel.ur} کیلئے ابھی تک کوئی کیش سیل انٹری موجود نہیں ہے۔`,
                roman_ur: `${targetLabel.roman_ur} ke liye abhi tak koi cash sale entry maujood nahi hai.`,
                en: `No cash sale entries recorded yet for ${targetLabel.en}.`
              })}`
            : `${greetingLead}${pickTri(mode, {
                ur: `${targetLabel.ur} کا کیش بک خلاصہ:`,
                roman_ur: `${targetLabel.roman_ur} ka Cash Book khulasa:`,
                en: `Sales & Cash Book summary for ${targetLabel.en}:`
              })}`,
        rows,
        actionView: safeAction('daily_cash'),
        actionLabel: pickTri(mode, { ur: 'روزانہ کیش بک کھولیں ←', roman_ur: 'Cash Book Kholein →', en: 'Open Daily Cash Book →' }),
        verifiedLabel
      };
    }

    // 6L. Specific Customer / Wholesaler Lookup by Name or Phone (skip if obviously off-topic)
    if (!isObviouslyOffTopic(query)) {
      const custModUnlocked = checkModule('customer', ctx.isModuleUnlocked).unlocked;
      const wholeModUnlocked = checkModule('wholesaler', ctx.isModuleUnlocked).unlocked;
      const cleanedSearchName = query
        .replace(
          /\b(ka|ki|ke|khata|udhar|bill|bills|balance|hisab|batao|batayein|dikhao|show|check|customer|wholesaler|dealer|account|payment|pending|remaining|kitna|kitne|hai|hain|کا|کی|کھاتہ|ادھار|حساب|بتاؤ|بتائیں|دکھائیں)\b/gi,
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
              langMode: mode,
              usesRecords: true,
              title: pickTri(mode, {
                ur: `کسٹمر کھاتہ: ${displayName}`,
                roman_ur: `Customer Khata: ${displayName}`,
                en: `Customer Khata: ${displayName}`
              }),
              body: `${greetingLead}${pickTri(mode, {
                ur: `${displayName} کے کل ${matchedCust.length} بل ملے:`,
                roman_ur: `${displayName} ke kul ${matchedCust.length} bill milay:`,
                en: `Found ${matchedCust.length} bill(s) for ${displayName}:`
              })}`,
              rows: [
                { label: pickTri(mode, { ur: 'باقی ادھار', roman_ur: 'Baqi Udhar', en: 'Pending Balance' }), value: formatPkr(totalBal), emphasis: totalBal > 0 ? 'danger' : 'positive' },
                { label: pickTri(mode, { ur: 'کل بلنگ', roman_ur: 'Kul Billing', en: 'Total Billed' }), value: formatPkr(totalBilled) },
                ...(matchedCust[0].phone_number
                  ? [{ label: pickTri(mode, { ur: 'فون نمبر', roman_ur: 'Phone Number', en: 'Phone' }), value: matchedCust[0].phone_number }]
                  : [])
              ],
              actionView: safeAction('customer'),
              actionLabel: pickTri(mode, { ur: 'کسٹمر کھاتہ کھولیں ←', roman_ur: 'Customer Khata Kholein →', en: 'Open Customer Khata →' }),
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
              langMode: mode,
              usesRecords: true,
              title: pickTri(mode, {
                ur: `ہول سیلر کھاتہ: ${displayName}`,
                roman_ur: `Wholesaler Khata: ${displayName}`,
                en: `Wholesaler Ledger: ${displayName}`
              }),
              body: `${greetingLead}${pickTri(mode, {
                ur: `${displayName} کے کل ${matchedWhole.length} بل ملے:`,
                roman_ur: `${displayName} ke kul ${matchedWhole.length} bill milay:`,
                en: `Found ${matchedWhole.length} bill(s) for ${displayName}:`
              })}`,
              rows: [
                { label: pickTri(mode, { ur: 'باقی واجب الادا', roman_ur: 'Baqi Payable', en: 'Remaining Payable' }), value: formatPkr(totalBal), emphasis: totalBal > 0 ? 'warning' : 'positive' },
                { label: pickTri(mode, { ur: 'کل خریداری', roman_ur: 'Kul Khareedari', en: 'Total Billed' }), value: formatPkr(totalBilled) }
              ],
              actionView: safeAction('wholesaler'),
              actionLabel: pickTri(mode, { ur: 'ہول سیلر کھاتہ کھولیں ←', roman_ur: 'Wholesaler Khata Kholein →', en: 'Open Wholesaler Ledger →' }),
              verifiedLabel
            };
          }
        }

        // 6M. Specific Item Price & Stock Lookup
        const priceModUnlocked = checkModule('items_price', ctx.isModuleUnlocked).unlocked;
        if (priceModUnlocked) {
          const matchedItems = data.bottleItems.filter(i =>
            (i.item_name || '').toLowerCase().includes(cleanedSearchName)
          );
          if (matchedItems.length > 0) {
            const top = matchedItems[0];
            return {
              intent: 'item_price_lookup',
              langMode: mode,
              usesRecords: true,
              title: pickTri(mode, {
                ur: `آئٹم ریٹ اور اسٹاک: ${top.item_name}`,
                roman_ur: `Item Rate aur Stock: ${top.item_name}`,
                en: `Item Price & Stock: ${top.item_name}`
              }),
              body: `${greetingLead}${pickTri(mode, {
                ur: 'آپ کی پرائس لسٹ سے تازہ ترین تفصیل:',
                roman_ur: 'Aap ki price list se taza tareen tafseel:',
                en: 'Latest rate and stock from your shop catalog:'
              })}`,
              rows: [
                { label: pickTri(mode, { ur: 'فروخت قیمت', roman_ur: 'Farokht Qeemat', en: 'Unit Price' }), value: formatPkr(top.unit_price), emphasis: 'positive' },
                { label: pickTri(mode, { ur: 'موجودہ اسٹاک', roman_ur: 'Maujooda Stock', en: 'Available Stock' }), value: String(top.total_stock), emphasis: top.total_stock <= 5 ? 'warning' : 'neutral' },
                ...(top.salesman_price
                  ? [{ label: pickTri(mode, { ur: 'سیلز مین ریٹ', roman_ur: 'Salesman Rate', en: 'Salesman Price' }), value: formatPkr(top.salesman_price) }]
                  : [])
              ],
              actionView: safeAction('items_price'),
              actionLabel: pickTri(mode, { ur: 'پرائس لسٹ کھولیں ←', roman_ur: 'Price List Kholein →', en: 'Open Items Price List →' }),
              verifiedLabel
            };
          }
        }
      }
    }
  }

  // 7. Stage 6 — User Guide Knowledge Base Search (Skip for obviously off-topic queries)
  if (!isObviouslyOffTopic(query)) {
    // Check if any Tri-Lingual Workflow Guide matches directly (always deliver educational info even if module is locked)
    const matchedWf = findBestWorkflowGuide(query, sanitized);
    if (matchedWf) {
      const mod = matchedWf.moduleId ? checkModule(matchedWf.moduleId, ctx.isModuleUnlocked) : { unlocked: true };
      const adminOnlyLocked = Boolean(matchedWf.adminOnly) && !isOwner;
      const isLocked = !mod.unlocked || adminOnlyLocked;
      return {
        intent: `workflow_${matchedWf.id}`,
        langMode: mode,
        title: pickTri(mode, matchedWf.title),
        body: `${greetingLead}${pickTri(mode, matchedWf.body)}`,
        steps: matchedWf.steps[mode],
        exampleText: pickTri(mode, matchedWf.example),
        lockedUpgradeNotice: isLocked
          ? buildLockedUpgradeNotice(mode, mod.lockedBy, mod.unlocked && adminOnlyLocked)
          : undefined,
        actionView: isLocked ? undefined : safeAction(matchedWf.actionView),
        actionLabel: !isLocked && matchedWf.actionLabel ? pickTri(mode, matchedWf.actionLabel) : undefined,
        verifiedLabel
      };
    }

    // Search all User Guide chapters (including locked modules) so users always get module info & benefits
    const allChaptersForInfo = getFilteredGuideChapters({
      role: 'admin',
      isModuleUnlocked: () => ({ unlocked: true })
    });

    const guideMatches = searchGuideChapters(allChaptersForInfo, `${sanitized} ${fuzzyFull}`, 3);
    if (guideMatches.length > 0 && guideMatches[0].score >= 6) {
      const top = guideMatches[0];
      const ch = top.chapter;
      const chMod = ch.moduleId ? checkModule(ch.moduleId, ctx.isModuleUnlocked) : { unlocked: true };
      const chAdminOnly = Boolean(ch.roles && !ch.roles.includes(role));
      const chIsLocked = !chMod.unlocked || chAdminOnly;

      // If user is in Roman Urdu mode and a matching Workflow Guide exists for this chapter's actionView, serve full Roman Urdu
      if (mode === 'roman_ur' && ch.actionView) {
        const wfByView = WORKFLOW_GUIDES.find(w => w.actionView === ch.actionView);
        if (wfByView) {
          return {
            intent: `workflow_${wfByView.id}`,
            langMode: mode,
            title: pickTri(mode, wfByView.title),
            body: `${greetingLead}${pickTri(mode, wfByView.body)}`,
            steps: wfByView.steps[mode],
            exampleText: pickTri(mode, wfByView.example),
            lockedUpgradeNotice: chIsLocked
              ? buildLockedUpgradeNotice(mode, chMod.lockedBy, chMod.unlocked && chAdminOnly)
              : undefined,
            actionView: chIsLocked ? undefined : safeAction(wfByView.actionView),
            actionLabel: !chIsLocked && wfByView.actionLabel ? pickTri(mode, wfByView.actionLabel) : undefined,
            verifiedLabel
          };
        }
      }

      const usePureUr = mode === 'ur';
      const sanitizeOnlineOffline = (txt: string) =>
        txt
          .replace(/\b(100%\s*)?(offline|online)[-\s]*(first)?\b/gi, '')
          .replace(/آف\s*لائن|آن\s*لائن/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim();

      const title = sanitizeOnlineOffline(usePureUr ? ch.titleUr : ch.titleEn);
      const rawSummary = top.matchedFaq
        ? usePureUr
          ? top.matchedFaq.aUr
          : top.matchedFaq.aEn
        : usePureUr
        ? ch.summaryUr
        : ch.summaryEn;
      const summary = sanitizeOnlineOffline(rawSummary);
      const steps = ch.steps.slice(0, 4).map(s =>
        sanitizeOnlineOffline(
          usePureUr ? `${s.headingUr}: ${s.detailUr}` : `${s.headingEn}: ${s.detailEn}`
        )
      );
      const rawExample = usePureUr ? ch.exampleUr : ch.exampleEn;
      const exampleText = rawExample ? sanitizeOnlineOffline(rawExample) : undefined;

      return {
        intent: 'guide_qa',
        langMode: mode,
        title,
        body: `${greetingLead}${summary}`,
        steps,
        exampleText,
        lockedUpgradeNotice: chIsLocked
          ? buildLockedUpgradeNotice(mode, chMod.lockedBy, chMod.unlocked && chAdminOnly)
          : undefined,
        actionView: chIsLocked ? undefined : safeAction(ch.actionView),
        actionLabel: chIsLocked
          ? undefined
          : usePureUr
          ? `${ch.titleUr} کھولیں ←`
          : mode === 'roman_ur'
          ? `${ch.titleEn.split('(')[0].trim()} Kholein →`
          : `Open ${ch.titleEn.split('(')[0].trim()} →`,
        verifiedLabel
      };
    }
  }

  // 8. Stage 7 — Polite Out-of-Scope / Off-Topic Redirect (Never abruptly says "jawab nahi mila")
  return buildOutOfScopeReply(mode, verifiedLabel);
}
