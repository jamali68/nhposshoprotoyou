/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GuideLang, SafeGuideActionView } from '../guide/types';

export type AssistantLangMode = 'ur' | 'roman_ur' | 'en';

export interface TriText {
  ur: string;
  roman_ur: string;
  en: string;
}

export interface RetailGlossaryEntry {
  id: string;
  en: string;
  ur: string;
  roman_ur: string;
  aliases: string[];
  meaning: TriText;
}

export interface WorkflowGuideEntry {
  id: string;
  moduleId?: string;
  actionView?: SafeGuideActionView;
  adminOnly?: boolean;
  sidebarLabel?: TriText;
  howToQuery?: TriText;
  keywords: string[];
  title: TriText;
  body: TriText;
  steps: {
    ur: string[];
    roman_ur: string[];
    en: string[];
  };
  example: TriText;
  actionLabel?: TriText;
}

export const ASSISTANT_KB_VERSION = '2.3.0';
const KB_STORAGE_KEY = 'nh_pos_smart_assistant_kb_meta_v2';
const KB_IDB_NAME = 'nh_pos_assistant_kb';
const KB_IDB_STORE = 'dictionaries';

/* -------------------------------------------------------------------------- */
/* 1. Script & Tri-Lingual Language Detector (Roman Urdu Priority Enabled)    */
/* -------------------------------------------------------------------------- */

const URDU_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasUrduScript(text: string): boolean {
  return URDU_SCRIPT_RE.test(text || '');
}

const STRONG_ROMAN_URDU_TOKENS = new Set<string>([
  'assalam', 'asslam', 'asalam', 'assalamu', 'salam', 'salaam', 'slm', 'aoa',
  'walaikum', 'walikum', 'walekum', 'alaikum', 'alikum', 'alekum',
  'shukriya', 'shukria', 'shukrya', 'meharbani', 'mehrbani', 'jazakallah', 'khuda', 'allah', 'hafiz',
  'kaise', 'kese', 'kesay', 'kaisy', 'kaisa', 'kaisi', 'haal', 'hal', 'chaal', 'theek', 'thik', 'behtreen',
  'kya', 'kia', 'kiya', 'kaun', 'kon', 'kahan', 'kaha', 'kidhar', 'kab', 'kyun', 'kyu', 'kun',
  'kitna', 'kitne', 'kitni', 'kitnay', 'kis', 'kisi', 'kiska', 'kiski', 'kiske', 'kaunsa', 'konsa', 'kaunsi', 'konsi',
  'main', 'mein', 'men', 'mera', 'meri', 'mere', 'mujh', 'mujhe', 'mujay', 'hum', 'ham', 'hamara', 'hamari',
  'aap', 'ap', 'aapka', 'aapki', 'aapke', 'apna', 'apni', 'apne',
  'tum', 'tumhara', 'tumhari', 'tumhare', 'tumhe', 'tujhe', 'tu',
  'hai', 'hain', 'ho', 'hoon', 'hun', 'tha', 'thi', 'the', 'hua', 'hui', 'hue', 'hoga', 'hogi', 'honge', 'hota', 'hoti', 'hote',
  'nahi', 'nahin', 'naheen', 'nai', 'nhi', 'haan', 'han', 'hanji', 'ji', 'bilkul', 'zaroor', 'zarur',
  'karna', 'karein', 'karen', 'kareen', 'karo', 'kar', 'karne', 'karta', 'karti', 'karte', 'karke', 'kiya', 'karunga',
  'banayein', 'banaye', 'banayen', 'banao', 'banana', 'banane', 'banta', 'banti', 'bana',
  'batao', 'batayein', 'bataiye', 'bata', 'batana', 'batadein', 'bataen', 'btayen', 'btao',
  'dikhao', 'dikhayein', 'dikhaiye', 'dikha', 'dikhana', 'dekhna', 'dekhein', 'dekho',
  'samjhao', 'samjhayein', 'samjhaiye', 'samajh', 'samjhana',
  'nikalein', 'nikalen', 'nikalo', 'nikalna', 'lagayein', 'lagaye', 'lagao', 'lagana', 'save',
  'chahiye', 'chaheye', 'chahie', 'chahta', 'chahti', 'chahte',
  'sakta', 'sakte', 'sakti', 'saktay', 'raha', 'rahi', 'rahe', 'rahay',
  'aur', 'our', 'bhi', 'sirf', 'sab', 'sub', 'abhi', 'abi', 'aaj', 'aj', 'kal', 'parso',
  'subah', 'shaam', 'sham', 'raat', 'mahina', 'mahinay', 'maheena', 'rozana', 'roz', 'din', 'hafte', 'hafta',
  'dukan', 'dukaan', 'dukandar', 'galla', 'gala', 'hisab', 'hisaab', 'kitab', 'kitaab',
  'paise', 'paisay', 'pese', 'paisa', 'rupay', 'rupaye', 'rupee', 'raqam', 'rakam',
  'dene', 'denay', 'dena', 'lene', 'lenay', 'lena', 'milne', 'mila', 'mili',
  'kharcha', 'kharchay', 'kharch', 'munafa', 'kamai', 'baqaya', 'bakaya', 'baqi', 'baki',
  'khareed', 'kharid', 'khareeda', 'khareedari', 'farokht', 'bechna', 'becha', 'saman', 'samaan', 'maal', 'gahak', 'gaahak',
  'tareeqa', 'tarika', 'tareeka', 'misal', 'misaal', 'madad', 'shuru', 'shru', 'istimal', 'istemal',
  'khatam', 'kam', 'zyada', 'zeyada', 'daal', 'dalein', 'dalen', 'dalna', 'darj', 'likhna', 'likhein',
  'tarjuma', 'tarjama', 'matlab', 'maani', 'kehte', 'kahte', 'bolte', 'naam', 'nam',
  'bhai', 'yaar', 'janab', 'dost', 'plz', 'barah', 'karam', 'maazrat', 'mazrat',
  'ka', 'ki', 'ke', 'ko', 'se', 'say', 'par', 'per', 'pe', 'wala', 'wali', 'wale', 'walay', 'liye', 'leyee', 'tak', 'agar', 'phir', 'fir', 'woh', 'wo', 'yeh', 'ye', 'is', 'us', 'unka', 'inki', 'kin', 'kinko'
]);

// Words shared between English and Roman Urdu shop talk (including POS feature nouns)
const SHARED_RETAIL_TOKENS = new Set<string>([
  'khata', 'udhar', 'udhaar', 'bachat', 'wasooli', 'vasooli', 'parchi',
  'easyload', 'jazzcash', 'easypaisa', 'jazz', 'zong', 'ufone', 'telenor', 'pos', 'nh',
  'cash', 'book', 'sale', 'sales', 'credit', 'ledger', 'customer', 'customers',
  'wholesaler', 'wholesalers', 'supplier', 'dealer', 'agency', 'pending', 'payment', 'payments',
  'payable', 'receivable', 'balance', 'expense', 'expenses', 'profit', 'commission',
  'stock', 'inventory', 'bottle', 'crate', 'item', 'items', 'price', 'rate', 'reminder', 'reminders',
  'report', 'reports', 'summary', 'admin', 'staff', 'archive', 'delete', 'urdu', 'english', 'roman',
  'app', 'system', 'backup', 'drive', 'vault', 'pdf', 'print', 'dashboard', 'bill', 'invoice'
]);

const STRONG_ENGLISH_TOKENS = new Set<string>([
  'hello', 'hi', 'hey', 'good', 'morning', 'afternoon', 'evening', 'night', 'bye', 'goodbye',
  'how', 'what', 'where', 'when', 'who', 'why', 'which', 'whose', 'whom',
  'please', 'thanks', 'thank', 'sorry', 'welcome', 'great', 'nice', 'fine', 'well', 'doing',
  'show', 'tell', 'explain', 'help', 'start', 'begin', 'open', 'check', 'find', 'search', 'view', 'list', 'give', 'get', 'create', 'add', 'make', 'use', 'manage', 'track', 'record', 'enter',
  'are', 'am', 'was', 'were', 'do', 'does', 'did', 'can', 'could', 'would', 'should', 'will', 'shall', 'have', 'has', 'had',
  'my', 'your', 'you', 'me', 'we', 'they', 'them', 'their', 'our', 'this', 'that', 'these', 'those', 'the', 'and', 'or', 'but', 'with', 'from', 'into', 'about', 'for', 'to', 'of', 'in', 'on', 'at', 'by',
  'translate', 'translation', 'meaning', 'means', 'mean', 'define', 'definition',
  'today', 'todays', 'yesterday', 'yesterdays', 'monthly', 'month', 'daily', 'weekly', 'total',
  'unpaid', 'paid', 'remaining', 'spending', 'income', 'loss', 'purchase', 'purchases',
  'low', 'out', 'overview', 'guide', 'tutorial', 'step', 'steps', 'example',
  'name', 'identity', 'assistant', 'weather', 'joke', 'politics', 'news', 'cricket', 'password', 'passwords', 'schema', 'rules', 'reveal', 'encryption', 'keys'
]);

/* -------------------------------------------------------------------------- */
/* 2. Lightweight Fuzzy Matching & Typo Normalization                         */
/* -------------------------------------------------------------------------- */

export const TYPO_CORRECTION_MAP: Record<string, string> = {
  // Greetings & small talk typos
  asslam: 'assalam',
  aslam: 'assalam',
  asalam: 'assalam',
  assalaam: 'assalam',
  assalamo: 'assalam',
  asslamo: 'assalam',
  assalamualaikum: 'assalam',
  asslamoalikum: 'assalam',
  asslamoalaikum: 'assalam',
  assalamualikum: 'assalam',
  asalamualaikum: 'assalam',
  salamalaikum: 'assalam',
  slm: 'salam',
  slam: 'salam',
  salaam: 'salam',
  alikum: 'alaikum',
  alekum: 'alaikum',
  alaekum: 'alaikum',
  walikum: 'walaikum',
  walekum: 'walaikum',
  helo: 'hello',
  hllo: 'hello',
  hii: 'hi',
  hiii: 'hi',
  heyy: 'hey',
  kese: 'kaise',
  kesay: 'kaise',
  kaisay: 'kaise',
  kaisy: 'kaise',
  kase: 'kaise',
  kysa: 'kaisa',
  kyse: 'kaise',
  thik: 'theek',
  thek: 'theek',
  shukria: 'shukriya',
  shukrya: 'shukriya',
  thnx: 'thanks',
  thx: 'thanks',
  tnx: 'thanks',
  kon: 'kaun',
  konsa: 'kaunsa',
  konsi: 'kaunsi',
  kaha: 'kahan',
  kahn: 'kahan',
  shru: 'shuru',
  shuroo: 'shuru',
  stat: 'start',
  strt: 'start',
  tarika: 'tareeqa',
  tareeka: 'tareeqa',
  trika: 'tareeqa',
  trjuma: 'tarjuma',
  tarjama: 'tarjuma',
  trnslate: 'translate',
  translat: 'translate',
  translte: 'translate',
  misaal: 'misal',
  msal: 'misal',
  btao: 'batao',
  btayen: 'batayein',
  bataen: 'batayein',
  batayen: 'batayein',
  btaye: 'bataiye',
  dkhao: 'dikhao',
  dikhayen: 'dikhayein',
  bnaye: 'banayein',
  banaye: 'banayein',
  banayen: 'banayein',
  bnao: 'banao',
  kren: 'karein',
  karen: 'karein',
  kareen: 'karein',
  krna: 'karna',
  kro: 'karo',
  smjhao: 'samjhao',
  samjhaen: 'samjhayein',
  dukaan: 'dukan',
  dokan: 'dukan',
  hisaab: 'hisab',
  hsab: 'hisab',
  kitaab: 'kitab',
  // Retail & POS module typos
  khta: 'khata',
  khaata: 'khata',
  khataa: 'khata',
  khatah: 'khata',
  khatta: 'khata',
  udhr: 'udhar',
  udhaar: 'udhar',
  udhaer: 'udhar',
  udhrar: 'udhar',
  easypasa: 'easypaisa',
  ezypaisa: 'easypaisa',
  easypisa: 'easypaisa',
  esypaisa: 'easypaisa',
  ezpasa: 'easypaisa',
  easypaysa: 'easypaisa',
  jazzcsh: 'jazzcash',
  jazcash: 'jazzcash',
  jazcsh: 'jazzcash',
  jazzcas: 'jazzcash',
  jazkash: 'jazzcash',
  jazzkash: 'jazzcash',
  easylod: 'easyload',
  ezyload: 'easyload',
  esyload: 'easyload',
  easload: 'easyload',
  eziload: 'easyload',
  easyloed: 'easyload',
  casbook: 'cashbook',
  cashbok: 'cashbook',
  cahbook: 'cashbook',
  cashbuk: 'cashbook',
  keshbook: 'cashbook',
  casbok: 'cashbook',
  gala: 'galla',
  galah: 'galla',
  gallah: 'galla',
  khrcha: 'kharcha',
  kharch: 'kharcha',
  khrchay: 'kharchay',
  expens: 'expense',
  expnse: 'expense',
  expns: 'expense',
  expences: 'expenses',
  expence: 'expense',
  ladger: 'ledger',
  ledgr: 'ledger',
  lejar: 'ledger',
  dashbord: 'dashboard',
  deshboard: 'dashboard',
  permision: 'permission',
  permisions: 'permissions',
  summry: 'summary',
  wholsaler: 'wholesaler',
  wholseler: 'wholesaler',
  wholeslar: 'wholesaler',
  wholsalr: 'wholesaler',
  suplier: 'supplier',
  deler: 'dealer',
  custmer: 'customer',
  coustomer: 'customer',
  customr: 'customer',
  costumer: 'customer',
  custmr: 'customer',
  gahk: 'gahak',
  gaahak: 'gahak',
  stok: 'stock',
  stck: 'stock',
  stak: 'stock',
  botle: 'bottle',
  bottel: 'bottle',
  botal: 'bottle',
  rminder: 'reminder',
  remnder: 'reminder',
  riminder: 'reminder',
  commision: 'commission',
  comision: 'commission',
  comission: 'commission',
  kamishan: 'commission',
  kamishn: 'commission',
  profet: 'profit',
  proft: 'profit',
  mnfa: 'munafa',
  munfa: 'munafa',
  bchat: 'bachat',
  bacht: 'bachat',
  repot: 'report',
  reprt: 'report',
  riport: 'report',
  wasoli: 'wasooli',
  vasoli: 'wasooli',
  wasuli: 'wasooli',
  vasuli: 'wasooli',
  bakaya: 'baqaya',
  bqaya: 'baqaya',
  pese: 'paise',
  paisay: 'paise',
  pasay: 'paise',
  pasword: 'password',
  paswrd: 'password',
  passwrd: 'password',
  pswrd: 'password',
  firestor: 'firestore',
  firebse: 'firebase',
  sal: 'sale',
  sael: 'sale',
  seles: 'sales',
  bckcash: 'backcash',
  bakcash: 'backcash',
  telenr: 'telenor',
  telinor: 'telenor',
  ufon: 'ufone',
  zng: 'zong',
  bckup: 'backup',
  bakup: 'backup'
};

const FUZZY_CANONICAL_VOCAB: string[] = [
  'assalam', 'alaikum', 'salam', 'hello', 'kaise', 'shukriya', 'thanks',
  'khata', 'udhar', 'galla', 'cashbook', 'easyload', 'jazzcash', 'easypaisa',
  'commission', 'wholesaler', 'supplier', 'dealer', 'customer', 'expense', 'expenses',
  'kharcha', 'profit', 'bachat', 'munafa', 'wasooli', 'baqaya', 'reminder', 'reminders',
  'stock', 'bottle', 'inventory', 'report', 'reports', 'summary', 'pending', 'payable',
  'receivable', 'balance', 'opening', 'closing', 'translate', 'tarjuma', 'meaning',
  'start', 'shuru', 'guide', 'example', 'misal', 'tareeqa', 'password', 'firestore',
  'firebase', 'schema', 'security', 'admin', 'staff', 'superadmin', 'telenor', 'ufone',
  'backcash', 'backup', 'dashboard', 'category', 'subcategory', 'receipt', 'screenshot',
  'expiry', 'expired', 'margin', 'percentage', 'akhuwat', 'kashf', 'halan', 'loan', 'edit'
];

export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 2) return 99;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

export function normalizeFuzzyToken(token: string): string {
  const clean = token.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  if (!clean) return '';
  if (TYPO_CORRECTION_MAP[clean]) return TYPO_CORRECTION_MAP[clean];

  const collapsed = clean.replace(/(.)\1{2,}/g, '$1$1');
  if (TYPO_CORRECTION_MAP[collapsed]) return TYPO_CORRECTION_MAP[collapsed];
  const singleCollapsed = clean.replace(/(.)\1+/g, '$1');
  if (TYPO_CORRECTION_MAP[singleCollapsed]) return TYPO_CORRECTION_MAP[singleCollapsed];

  if (clean.length < 4 || /^\d+$/.test(clean)) return clean;
  if (
    STRONG_ROMAN_URDU_TOKENS.has(clean) ||
    STRONG_ENGLISH_TOKENS.has(clean) ||
    SHARED_RETAIL_TOKENS.has(clean)
  ) {
    return clean;
  }

  const maxDist = clean.length >= 6 ? 2 : 1;
  let bestWord = clean;
  let bestDist = maxDist + 1;

  for (const candidate of FUZZY_CANONICAL_VOCAB) {
    if (candidate[0] !== clean[0] && clean.length < 6) continue;
    const d = damerauLevenshtein(clean, candidate);
    if (d < bestDist) {
      bestDist = d;
      bestWord = candidate;
      if (d === 1) break;
    }
  }

  return bestDist <= maxDist ? bestWord : clean;
}

export function normalizeQueryFuzzy(input: string): string {
  if (!input) return '';
  return input
    .split(/\s+/)
    .map(part => {
      if (hasUrduScript(part)) return part;
      if (/^#?[a-z]*\d+[a-z0-9-]*$/i.test(part)) return part.toLowerCase();
      const normalized = normalizeFuzzyToken(part);
      return normalized || part.toLowerCase();
    })
    .join(' ')
    .replace(/\bcashbook\b/g, 'cash book')
    .replace(/\bbackcash\b/g, 'back cash')
    .replace(/\bsuperadmin\b/g, 'super admin')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectAssistantLanguage(
  rawQuery: string,
  preferredMode: AssistantLangMode | GuideLang = 'roman_ur'
): AssistantLangMode {
  const defaultMode: AssistantLangMode =
    preferredMode === 'ur'
      ? 'ur'
      : preferredMode === 'en'
      ? 'en'
      : 'roman_ur';

  const trimmed = (rawQuery || '').trim();
  if (!trimmed) {
    return defaultMode;
  }

  // 1. Pure Urdu script always mirrors Pure Urdu
  if (hasUrduScript(trimmed)) {
    return 'ur';
  }

  // 2. Score Roman Urdu vs English using fuzzy-normalized Latin tokens
  const rawTokens = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let romanScore = 0;
  let englishScore = 0;
  let sharedCount = 0;

  for (const rawTok of rawTokens) {
    const clean = rawTok.replace(/'/g, '');
    const norm = normalizeFuzzyToken(clean);

    const isRoman =
      STRONG_ROMAN_URDU_TOKENS.has(clean) || STRONG_ROMAN_URDU_TOKENS.has(norm);
    const isEng =
      STRONG_ENGLISH_TOKENS.has(clean) || STRONG_ENGLISH_TOKENS.has(norm);
    const isShared =
      SHARED_RETAIL_TOKENS.has(clean) || SHARED_RETAIL_TOKENS.has(norm);

    if (isRoman && !isEng) {
      romanScore += 3.5;
    } else if (isEng && !isRoman) {
      englishScore += 3;
    } else if (isRoman && isEng) {
      romanScore += 0.5;
      englishScore += 0.5;
    } else if (isShared) {
      sharedCount += 1;
    }
  }

  const normPhrase = normalizeQueryFuzzy(trimmed);

  // Phrase-level Roman Urdu boosts
  if (
    /\b(assalam|salam|aoa|kaise|kya\s+haal|tum\s+kaun|aap\s+kaun|tumhara\s+naam|kahan\s+se|kaise\s+use|kaise\s+banay|aaj\s+ki|kal\s+ki|kis\s+se|kis\s+ko|dene\s+hain|lene\s+hain|batao|batayein|dikhao|tarjuma|urdu\s+mein|galla|udhar|kharcha|wasooli|bachat|munafa|shukriya)\b/i.test(
      normPhrase
    )
  ) {
    romanScore += 5;
  }

  // Phrase-level English boosts
  if (
    /\b(how\s+are\s+you|who\s+are\s+you|what\s+is\s+your|how\s+to\s+start|how\s+to\s+use|show\s+today|which\s+customers|how\s+much\s+payable|translate\s+.+\s+to\s+(urdu|english)|what\s+does\s+.+\s+mean|show\s+low\s+stock|show\s+pending)\b/i.test(
      normPhrase
    )
  ) {
    englishScore += 5;
  }

  if (romanScore > englishScore) return 'roman_ur';
  if (englishScore > romanScore) return 'en';

  // Tie or neutral POS terms (e.g. "khata", "udhar", "galla", "easyload", "stock"):
  // If exclusively Urdu retail terms, always Roman Urdu; otherwise respect user's selected header mode (defaulting to Roman Urdu when Roman mode is active).
  if (/\b(khata|udhar|galla|bachat|wasooli|vasooli|parchi|munafa|kharcha|baqaya)\b/i.test(normPhrase)) {
    return 'roman_ur';
  }

  if (defaultMode === 'roman_ur') {
    // If user explicitly asked a pure English noun phrase like "cash book" or "credit ledger", detect English; if single shared word in Roman mode, use Roman Urdu
    if (/\b(cash\s+book|credit\s+ledger)\b/i.test(normPhrase)) {
      return 'en';
    }
    return 'roman_ur';
  }

  return defaultMode === 'ur' ? 'roman_ur' : 'en';
}

export function pickTri(mode: AssistantLangMode, text: TriText): string {
  return text[mode];
}

/* -------------------------------------------------------------------------- */
/* 3. Tri-Lingual Retail & POS Translation Dictionary                         */
/* -------------------------------------------------------------------------- */

export const RETAIL_GLOSSARY: RetailGlossaryEntry[] = [
  {
    id: 'cash_book',
    en: 'Cash Book (Daily Cash)',
    ur: 'روزانہ کیش بک (گلہ کھاتہ)',
    roman_ur: 'Rozana Cash Book (Galla Hisab)',
    aliases: ['cash book', 'daily cash', 'cashbook', 'روزانہ کیش بک', 'کیش بک', 'galla hisab'],
    meaning: {
      ur: 'روزانہ دکان میں آنے اور جانے والے نقد پیسوں کا مکمل حساب۔',
      roman_ur: 'Rozana dukan mein aanay aur janay walay naqad paison ka mukammal hisab.',
      en: 'Complete daily register of all cash coming in and going out of your shop drawer.'
    }
  },
  {
    id: 'galla',
    en: 'Shop Cash Drawer (Counter Cash)',
    ur: 'گلہ (دکان کا نقد کیش)',
    roman_ur: 'Galla (Dukan ka Naqad Cash)',
    aliases: ['galla', 'gala', 'cash drawer', 'counter cash', 'shop cash', 'گلہ', 'شاپ کیش'],
    meaning: {
      ur: 'دکان کے کاؤنٹر میں موجود روزمرہ کا نقد کیش۔',
      roman_ur: 'Dukan ke counter mein maujood rozmarrah ka naqad cash.',
      en: 'Physical cash kept in your shop counter drawer for daily sales and change.'
    }
  },
  {
    id: 'opening_balance',
    en: 'Opening Balance',
    ur: 'اوپننگ بیلنس (ابتدائی رقم)',
    roman_ur: 'Opening Balance (Subah ka Shuruati Cash)',
    aliases: ['opening balance', 'opening cash', 'opening', 'اوپننگ بیلنس', 'ابتدائی رقم'],
    meaning: {
      ur: 'صبح دکان کھولتے وقت گلے میں موجود ابتدائی نقد رقم۔',
      roman_ur: 'Subah dukan kholte waqt gallay mein maujood shuruati naqad raqam.',
      en: 'Starting cash available in the shop drawer when opening for the day.'
    }
  },
  {
    id: 'closing_balance',
    en: 'Closing Balance',
    ur: 'کلوزنگ بیلنس (اختتامی رقم)',
    roman_ur: 'Closing Balance (Shaam ka Aakhri Cash)',
    aliases: ['closing balance', 'closing cash', 'closing', 'کلوزنگ بیلنس', 'اختتامی رقم'],
    meaning: {
      ur: 'دن کے اختتام پر تمام آمد اور اخراجات کے بعد گلے میں بچنے والی رقم۔',
      roman_ur: 'Din ke ikhtitam par tamam aamad aur akhrajat ke baad gallay mein bachne wali raqam.',
      en: 'Final cash remaining in the drawer at day end after all inflows and outflows.'
    }
  },
  {
    id: 'khata',
    en: 'Credit Ledger (Account Book)',
    ur: 'کھاتہ (ادھار اور لین دین کا رجسٹر)',
    roman_ur: 'Khata (Udhar aur Lain Dain ka Register)',
    aliases: ['khata', 'khta', 'credit ledger', 'ledger', 'account book', 'کھاتہ', 'کھاتا'],
    meaning: {
      ur: 'گاہکوں یا ہول سیلرز کے ادھار بل اور وصولی/ادائیگی کا مکمل ریکارڈ۔',
      roman_ur: 'Gahakon ya wholesalers ke udhar bill aur wasooli/adaiygi ka mukammal record.',
      en: 'Digital register tracking credit bills, payments, and remaining balances for customers or wholesalers.'
    }
  },
  {
    id: 'udhar',
    en: 'Credit / Pending Balance (Receivable)',
    ur: 'ادھار (باقی لینے والے پیسے)',
    roman_ur: 'Udhar (Baqi Lene Walay Paise)',
    aliases: ['udhar', 'udhaar', 'credit', 'baqaya', 'receivable', 'pending payment', 'ادھار', 'بقایا'],
    meaning: {
      ur: 'وہ رقم جو گاہک نے سامان خریدنے کے بعد بعد میں ادا کرنی ہے۔',
      roman_ur: 'Woh raqam jo customer ne saman khareedne ke baad ada karni hai.',
      en: 'Credit amount owed by a customer for goods purchased to be paid later.'
    }
  },
  {
    id: 'wasooli',
    en: 'Payment Recovery / Collection',
    ur: 'وصولی (ادھار کی واپسی)',
    roman_ur: 'Wasooli / Vasooli (Udhar ki Wapsi)',
    aliases: ['wasooli', 'vasooli', 'recovery', 'collection', 'وصولی'],
    meaning: {
      ur: 'گاہک سے پرانے ادھار کے پیسے وصول کرنے کی انٹری۔',
      roman_ur: 'Customer se purane udhar ke paise wapas lene ki entry.',
      en: 'Recording cash received from a customer against their pending credit balance.'
    }
  },
  {
    id: 'wholesaler',
    en: 'Wholesaler / Supplier / Dealer',
    ur: 'ہول سیلر / ڈیلر / سپلائر',
    roman_ur: 'Wholesaler / Dealer / Agency (Maal Dene Wala)',
    aliases: ['wholesaler', 'dealer', 'supplier', 'agency', 'payable', 'ہول سیلر', 'ڈیلر', 'سپلائر'],
    meaning: {
      ur: 'وہ ایجنسی یا تھوک فروش جس سے دکان کیلئے سامان خریدا جاتا ہے اور پیسے دینے ہوتے ہیں۔',
      roman_ur: 'Woh agency ya dealer jis se dukan ke liye maal khareeda jata hai aur paise dene hote hain.',
      en: 'Vendor or agency from whom your shop purchases inventory and manages payables.'
    }
  },
  {
    id: 'bachat',
    en: 'Net Savings / Profit',
    ur: 'بچت / خالص منافع',
    roman_ur: 'Bachat / Munafa (Khaalis Kamai)',
    aliases: ['bachat', 'munafa', 'profit', 'net income', 'kamai', 'savings', 'بچت', 'منافع', 'کمائی'],
    meaning: {
      ur: 'تمام اخراجات نکالنے کے بعد دکان کی اصل آمدنی اور بچت۔',
      roman_ur: 'Tamam kharchay nikalne ke baad dukan ki asal aamdani aur bachat.',
      en: 'Net earnings remaining after subtracting all shop expenses from total income.'
    }
  },
  {
    id: 'kharcha',
    en: 'Expenses (Cash Out)',
    ur: 'اخراجات / خرچہ (کیش آؤٹ)',
    roman_ur: 'Kharcha / Akhrajat (Cash Out)',
    aliases: ['kharcha', 'kharchay', 'expense', 'expenses', 'spending', 'cash out', 'خرچہ', 'اخراجات'],
    meaning: {
      ur: 'دکان کے روزمرہ اخراجات جیسے بجلی کا بل، کرایہ، چائے، یا کرایہ برداری۔',
      roman_ur: 'Dukan ke rozmarrah kharchay jaise bijli bill, kiraya, chai, ya mazdoori.',
      en: 'Day-to-day shop costs such as electricity bills, rent, tea, transport, or maintenance.'
    }
  },
  {
    id: 'back_cash',
    en: 'Back Cash (Owner Safe Reserve)',
    ur: 'بیک کیش (مالک کا محفوظ کیش ریزرو)',
    roman_ur: 'Back Cash (Malik ka Mehfooz Safe Cash)',
    aliases: ['back cash', 'safe cash', 'owner reserve', 'بیک کیش', 'محفوظ کیش'],
    meaning: {
      ur: 'کاؤنٹر کے گلے سے الگ مالک کا محفوظ ریزرو کیش اور جاز کیش/ایزی پیسہ بیلنس۔',
      roman_ur: 'Counter gallay se alag malik ka mehfooz reserve cash aur wallet balance.',
      en: 'Owner safe reserve separate from the daily counter drawer, also tracking wallet cash flows.'
    }
  },
  {
    id: 'easyload',
    en: 'EasyLoad & Mobile Balance Ledger',
    ur: 'ایزی لوڈ کھاتہ (سم بیلنس اور کمیشن)',
    roman_ur: 'EasyLoad Khata (SIM Balance aur Commission)',
    aliases: ['easyload', 'easy load', 'load', 'sim balance', 'ایزی لوڈ', 'لوڈ'],
    meaning: {
      ur: 'جاز، زونگ، یوفون اور ٹیلی نار سم بیلنس کی خریداری، سیل اور کمیشن کا حساب۔',
      roman_ur: 'Jazz, Zong, Ufone aur Telenor SIM balance ki khareedari, sale aur commission ka hisab.',
      en: 'Register tracking Jazz, Zong, Ufone, and Telenor SIM opening, purchases, closing, and commission.'
    }
  },
  {
    id: 'commission',
    en: 'Commission Earned',
    ur: 'کمیشن (ایزی لوڈ / والٹ منافع)',
    roman_ur: 'Commission (Load ya Wallet ka Munafa)',
    aliases: ['commission', 'کمیشن', 'kamishan'],
    meaning: {
      ur: 'ایزی لوڈ خریداری یا جاز کیش / ایزی پیسہ سروسز پر ملنے والا منافع۔',
      roman_ur: 'EasyLoad khareedari ya JazzCash / EasyPaisa services par milne wala munafa.',
      en: 'Percentage profit earned on EasyLoad purchases and mobile wallet transactions.'
    }
  },
  {
    id: 'parchi',
    en: 'Receipt / Invoice / Bill Slip',
    ur: 'پرچی / بل / انوائس',
    roman_ur: 'Parchi / Bill / Invoice Slip',
    aliases: ['parchi', 'bill', 'invoice', 'receipt', 'پرچی', 'بل', 'انوائس'],
    meaning: {
      ur: 'خرید و فروخت کی رسید جس پر آئٹمز، کل رقم اور باقی بیلنس درج ہوتا ہے۔',
      roman_ur: 'Khareed o farokht ki raseed jis par items, kul raqam aur baqi balance darj hota hai.',
      en: 'Itemized bill or receipt showing total amount, paid cash, and remaining balance.'
    }
  },
  {
    id: 'bottle_stock',
    en: 'Bottle & Crate Inventory Stock',
    ur: 'بوتل اور کریٹ اسٹاک',
    roman_ur: 'Bottle aur Crate Stock (Maal ki Ginti)',
    aliases: ['bottle stock', 'stock', 'inventory', 'crate', 'بوتل اسٹاک', 'اسٹاک'],
    meaning: {
      ur: 'دکان میں موجود بوتلوں، کریٹ اور آئٹمز کی تعداد، قیمت اور کم اسٹاک الرٹ۔',
      roman_ur: 'Dukan mein maujood botlon, crate aur items ki tadaad, qeemat aur kam stock alert.',
      en: 'Tracks available bottles, crates, unit prices, and low-stock warnings.'
    }
  },
  {
    id: 'reminder',
    en: 'Shop Reminder / Alert',
    ur: 'ریمائنڈر / یاد دہانی',
    roman_ur: 'Reminder / Yaad Dahani',
    aliases: ['reminder', 'reminders', 'alert', 'yaad dahani', 'ریمائنڈر', 'یاد دہانی'],
    meaning: {
      ur: 'کسی گاہک کی وصولی، ہول سیلر ادائیگی یا ضروری کام کی تاریخ یاد رکھنے کا الرٹ۔',
      roman_ur: 'Kisi customer ki wasooli, wholesaler adaiygi ya zaroori kaam ki tareekh yaad rakhne ka alert.',
      en: 'Scheduled alert to remind you about customer collections, supplier payments, or shop tasks.'
    }
  },
  {
    id: 'inventory_profit_pct',
    en: 'Inventory Auto Profit % (Actual Sale − Purchase Margin)',
    ur: 'انوینٹری آٹو منافع فیصد (فروخت − خریداری فرق)',
    roman_ur: 'Inventory Auto Bachat % (Sale − Purchase Farq)',
    aliases: ['inventory profit', 'profit percentage', 'margin percentage', 'auto profit', 'انوینٹری منافع', 'منافع فیصد'],
    meaning: {
      ur: 'انوینٹری منافع کوئی فکس 25% نہیں ہوتا بلکہ ہر آئٹم کے سیل ریٹ اور پرچیز ریٹ کے اصل فرق سے خودکار نکلتا ہے اور روزانہ سیل کے مطابق % خود بدلتا ہے۔',
      roman_ur: 'Inventory profit koi fix 25% nahi hota balkay har item ke Sale Rate aur Purchase Rate ke asal farq se khud-ba-khud nikalta hai aur rozana bachat ke hisab se % automatic update hota hai.',
      en: 'Inventory profit is never fixed at 25% — it is dynamically computed from actual Sale Rate minus Purchase Rate (after discounts/returns/damage), with the daily & monthly percentage updating automatically.'
    }
  },
  {
    id: 'drive_receipt_vault',
    en: '15GB Google Drive Receipt Vault (Main & Sub-Categories)',
    ur: '15 جی بی گوگل ڈرائیو رسید والٹ (کیٹیگری اور سب کیٹیگری)',
    roman_ur: '15GB Google Drive Receipt Vault (Category & Sub-Category)',
    aliases: ['drive vault', 'receipt vault', 'google drive vault', 'sub category', 'subcategory', 'رسید والٹ', 'گوگل ڈرائیو والٹ'],
    meaning: {
      ur: 'آپ کے ذاتی 15GB گوگل ڈرائیو میں ادائیگی، بل اور قرض ادائیگی (Loan Repayment) کے اسکرین شاٹس محفوظ کرنے کا محفوظ والٹ، جس میں مین کیٹیگری اور سب کیٹیگری دونوں بنائی جا سکتی ہیں۔',
      roman_ur: 'Aap ke zati 15GB Google Drive mein payment, bill aur Loan Repayment screenshots save karne ka mehfooz vault, jismein ek hi panel se Main Category aur Sub-Category dono banayi ja sakti hain.',
      en: 'Private 15GB Google Drive storage for payment, bill, and Loan Repayment screenshots featuring unified Main Category & Sub-Category creation, clear date filtering, and Lightbox zoom.'
    }
  }
];

/* -------------------------------------------------------------------------- */
/* 4. Structured Step-by-Step Onboarding & Full Roman Urdu Workflow Guides    */
/* -------------------------------------------------------------------------- */

export const GUIDED_ONBOARDING_PLAYBOOK: WorkflowGuideEntry = {
  id: 'onboarding_start',
  actionView: 'daily_cash',
  keywords: ['start', 'shuru', 'kaise use', 'how to use', 'kahan se', 'begin', 'setup', 'chalayein'],
  title: {
    ur: 'NH POS Shop شروع کرنے کا مرحلہ وار طریقہ',
    roman_ur: 'NH POS Shop Shuru Karne ka Step-by-Step Tareeqa',
    en: 'Step-by-Step Guide to Start Using NH POS Shop'
  },
  body: {
    ur: 'آئیے صرف 2 آسان مراحل میں آپ کی دکان کا روزانہ حساب شروع کرتے ہیں:',
    roman_ur: 'Aaiye sirf 2 aasan steps mein aap ki dukan ka rozana hisab shuru karte hain:',
    en: 'Let us set up your daily shop workflow in 2 simple steps:'
  },
  steps: {
    ur: [
      'مرحلہ 1 (دکان کا آغاز اور اوپننگ کیش): صبح دکان کھولتے ہی روزانہ کیش بک (Cash Book) میں اپنا Opening Balance درج کریں — مثال کے طور پر اگر گلے میں Rs. 5,000 نقد موجود ہیں تو Opening Cash میں 5,000 لکھ کر محفوظ کریں۔',
      'مرحلہ 2 (اپنا کام منتخب کریں — آپ سب سے پہلے کیا منظم کرنا چاہتے ہیں؟): 1) روزانہ سیل اور گلہ (Cash Book)، 2) گاہک یا ہول سیلر کا ادھار (Khata)، 3) ایزی لوڈ اور جاز کیش (EasyLoad)، یا 4) دکان کے اخراجات (Expenses)۔',
      'عملی طریقہ: کسٹمر کھاتہ میں نیا بل بناتے وقت گاہک کا نام منتخب کریں اور ادھار رقم درج کریں؛ ایزی لوڈ میں صبح کا سم بیلنس اور شام کا کلوزنگ بیلنس ڈالیں؛ اور کسی بھی خرچے (جیسے چائے یا بجلی بل) کو اخراجات میں کیش آؤٹ درج کریں۔'
    ],
    roman_ur: [
      'Step 1 (Shop Setup & Opening Cash): Subah dukan kholte hi Cash Book mein apna Opening Balance darj karein — misal ke taur par agar gallay mein Rs. 5,000 cash hai to Opening Cash mein 5,000 likh kar save karein.',
      'Step 2 (Apna Workflow Chunein — Pehle kya manage karna hai?): Aap mujhe batayein ya seedha screen kholein: 1) Daily Sale & Galla (Cash Book), 2) Customer/Wholesaler Khata (Udhar), 3) EasyLoad & JazzCash, ya 4) Expenses (Kharcha).',
      'Rozana Aadat: Har udhar par Customer Khata mein Credit Bill banayein, har wasooli par Payment entry dalein, aur shaam ko Cash Book se apna Closing Galla match karein.'
    ],
    en: [
      'Step 1 (Shop Setup & Opening Cash): Right after opening your shop, open Daily Cash Book and record your Opening Balance — for example, enter Rs. 5,000 if that is the starting cash in your counter drawer (galla).',
      'Step 2 (Choose Your Workflow — What would you like to manage first?): Pick from 1) Daily Sale & Cash Book, 2) Customer or Wholesaler Khata (Credit Ledger), 3) EasyLoad & JazzCash, or 4) Shop Expenses.',
      'Daily Habit: Record credit sales in Customer Khata, log supplier bills in Wholesaler Ledger, enter daily SIM opening/closing in EasyLoad, and verify your closing drawer cash every evening.'
    ]
  },
  example: {
    ur: 'عملی مثال:\n• صبح گلہ: Cash Book میں Opening Cash = Rs. 5,000\n• ادھار سیل: علی نے Rs. 1,200 کا سامان ادھار لیا → Customer Khata میں علی کے نام پر Rs. 1,200 کا بل درج کریں۔\n• دکان خرچہ: چائے/بجلی پر Rs. 350 خرچ ہوئے → Expenses میں Cash Out = Rs. 350۔\n• شام کو: Cash Book خودکار طریقے سے آپ کا درست گلہ بیلنس دکھائے گا۔',
    roman_ur: 'Amali Misal:\n• Subah Galla: Cash Book mein Opening Cash = Rs. 5,000\n• Udhar Sale: Ali ne Rs. 1,200 ka saman udhar liya → Customer Khata mein Ali select kar ke Rs. 1,200 ki Credit entry dalein.\n• Dukan Kharcha: Chai ya bijli par Rs. 350 kharch hue → Expenses mein Cash Out = Rs. 350.\n• Shaam ko: Cash Book khud-ba-khud aapka sahi closing galla balance dikhayega.',
    en: 'Real-Shop Example:\n• Morning Galla: Enter Opening Cash = Rs. 5,000 in Cash Book.\n• Credit Sale: Customer Ali buys Rs. 1,200 on credit → Open Customer Khata, select Ali, and add a Rs. 1,200 Credit Bill.\n• Shop Expense: Spend Rs. 350 on electricity/tea → Log Cash Out = Rs. 350 in Expenses.\n• Closing: Cash Book automatically calculates your exact end-of-day drawer balance.'
  },
  actionLabel: {
    ur: 'روزانہ کیش بک کھولیں ←',
    roman_ur: 'Cash Book Kholein →',
    en: 'Open Daily Cash Book →'
  }
};

export const WORKFLOW_GUIDES: WorkflowGuideEntry[] = [
  {
    id: 'guide_customer_khata',
    moduleId: 'customer',
    actionView: 'customer',
    sidebarLabel: {
      ur: 'کسٹمر کھاتہ (ادھار)',
      roman_ur: 'Customer Ledger (Khata)',
      en: 'Customer Ledger'
    },
    howToQuery: {
      ur: 'کسٹمر کھاتہ (ادھار) کیسے استعمال کریں؟',
      roman_ur: 'Customer Ledger (Khata) kaise use karein?',
      en: 'How to use Customer Ledger?'
    },
    keywords: ['customer ledger', 'customer khata', 'khata', 'customer', 'udhar', 'wasooli', 'credit', 'gahak', 'کھاتہ', 'کسٹمر', 'ادھار'],
    title: {
      ur: 'کسٹمر کھاتہ (ادھار) بنانے اور وصولی کا طریقہ',
      roman_ur: 'Customer Khata (Udhar) Banane aur Wasooli ka Tareeqa',
      en: 'How to Create & Manage Customer Khata (Credit Ledger)'
    },
    body: {
      ur: 'کسٹمر کھاتہ میں ہر گاہک کا ادھار، بل اور قسط وار وصولی مکمل تاریخ کے ساتھ محفوظ رہتی ہے۔',
      roman_ur: 'Customer Khata mein har gahak ka udhar, bill aur qist-waar wasooli mukammal tareekh ke sath mehfooz rehti hai.',
      en: 'Customer Khata tracks every customer’s credit bills, partial recoveries, and remaining balance with full history.'
    },
    steps: {
      ur: [
        'سائیڈ بار یا ڈیش بورڈ سے "کسٹمر کھاتہ" (Customer Khata) کھولیں۔',
        '"نیا بل / کھاتہ شامل کریں" بٹن دبائیں، گاہک کا نام، فون نمبر اور کل بل کی رقم درج کریں۔',
        'اگر گاہک نے کچھ نقد پیسے دیے ہوں تو "وصول شدہ" میں لکھیں — باقی رقم خودکار طریقے سے ادھار (Pending) میں چلی جائے گی۔',
        'جب گاہک بعد میں پیسے دے تو اس کے نام پر کلک کر کے "وصولی (Receive Payment)" درج کریں۔'
      ],
      roman_ur: [
        'Sidebar ya Dashboard se "Customer Khata" kholein.',
        '"Add New Bill / Khata" par click karein, customer ka naam, phone number aur kul bill raqam darj karein.',
        'Agar customer ne kuch naqad paise diye hon to "Received" mein likhein — baqi raqam khud-ba-khud udhar (Remaining Balance) mein save ho jayegi.',
        'Jab customer baad mein paise de to uske khata mein "Receive Payment / Wasooli" darj kar dein.'
      ],
      en: [
        'Open "Customer Khata" from the Sidebar or Dashboard.',
        'Tap "Add New Bill", enter the customer name, phone number, and total bill amount.',
        'If they paid part in cash, enter it under "Received" — the rest automatically saves as pending credit.',
        'When the customer pays later, open their record and log a "Receive Payment (Wasooli)" entry.'
      ]
    },
    example: {
      ur: 'مثال: گاہک بلال نے Rs. 1,200 کا سامان لیا اور Rs. 200 نقد دیے → Total Bill: 1,200، Received: 200 درج کریں۔ سسٹم خود Rs. 1,000 باقی ادھار دکھائے گا۔',
      roman_ur: 'Misal: Customer Bilal ne Rs. 1,200 ka saman udhar liya aur Rs. 200 naqad diye → Total Bill: 1,200 aur Received: 200 darj karein. System khud Rs. 1,000 baqi udhar dikhayega.',
      en: 'Example: Customer Bilal buys Rs. 1,200 of goods and pays Rs. 200 cash → Enter Total Bill: 1,200 and Received: 200. The ledger automatically tracks Rs. 1,000 pending.'
    },
    actionLabel: {
      ur: 'کسٹمر کھاتہ کھولیں ←',
      roman_ur: 'Customer Khata Kholein →',
      en: 'Open Customer Khata →'
    }
  },
  {
    id: 'guide_cash_book',
    moduleId: 'daily_cash',
    actionView: 'daily_cash',
    sidebarLabel: {
      ur: 'روزانہ کیش بک (شاپ کیش)',
      roman_ur: 'Daily Cash Book (Shop Cash)',
      en: 'Daily Cash Book'
    },
    howToQuery: {
      ur: 'روزانہ کیش بک (شاپ کیش) کیسے استعمال کریں؟',
      roman_ur: 'Daily Cash Book (Shop Cash) kaise use karein?',
      en: 'How to use Daily Cash Book (Shop Cash)?'
    },
    keywords: ['daily cash book', 'daily cash', 'cash book', 'cashbook', 'shop cash', 'roznamcha', 'galla', 'opening', 'closing', 'کیش بک', 'شاپ کیش', 'گلہ', 'روزنامچہ'],
    title: {
      ur: 'روزانہ کیش بک (گلہ) استعمال کرنے کا طریقہ',
      roman_ur: 'Rozana Cash Book (Galla) Use Karne ka Tareeqa',
      en: 'How to Use Daily Cash Book (Shop Drawer)'
    },
    body: {
      ur: 'روزانہ کیش بک آپ کے دکان کے گلے کی ہر آمد (Cash In) اور خرچ (Cash Out) کا درست حساب رکھتی ہے۔',
      roman_ur: 'Rozana Cash Book aap ke dukan ke gallay ki har aamad (Cash In) aur kharch (Cash Out) ka durust hisab rakhti hai.',
      en: 'Daily Cash Book keeps an accurate running balance of every cash inflow and outflow in your shop drawer.'
    },
    steps: {
      ur: [
        'صبح دکان کھولتے وقت "Opening Cash" میں گلے کی ابتدائی رقم درج کریں۔',
        'دن بھر کی نقد سیل "Cash In" میں اور دکان کے اخراجات "Cash Out" میں شامل کریں۔',
        'گاہکوں کی وصولی اور ہول سیلر کی نقد ادائیگیاں خودکار طور پر کیش بک سے جڑ جاتی ہیں۔',
        'رات کو دکان بند کرتے وقت گلے کا نقد سسٹم کے کلوزنگ بیلنس سے ملائیں۔'
      ],
      roman_ur: [
        'Subah dukan kholte waqt "Opening Cash" mein gallay ki shuruati raqam darj karein.',
        'Din bhar ki naqad sale "Cash In" mein aur dukan ke kharchay "Cash Out" mein add karein.',
        'Customers ki wasooli aur wholesalers ki cash adaiygi khud-ba-khud Cash Book mein update ho jati hai.',
        'Shaam ko dukan band karte waqt gallay ka naqad system ke Closing Balance se match kar lein.'
      ],
      en: [
        'Enter your starting counter cash under "Opening Cash" when opening the shop.',
        'Log cash sales as "Cash In" and shop outflows/expenses as "Cash Out".',
        'Customer recoveries and wholesaler cash payouts reflect automatically in your daily cash summary.',
        'At closing time, verify your physical counter cash against the system Closing Balance.'
      ]
    },
    example: {
      ur: 'مثال: صبح گلہ Rs. 5,000 + نقد سیل Rs. 18,000 − خرچہ Rs. 1,500 = شام کا گلہ بیلنس Rs. 21,500۔',
      roman_ur: 'Misal: Subah Galla Rs. 5,000 + Naqad Sale Rs. 18,000 − Kharcha Rs. 1,500 = Shaam ka Galla Balance Rs. 21,500.',
      en: 'Example: Opening Galla Rs. 5,000 + Cash Sales Rs. 18,000 − Expenses Rs. 1,500 = Closing Balance Rs. 21,500.'
    },
    actionLabel: {
      ur: 'روزانہ کیش بک کھولیں ←',
      roman_ur: 'Cash Book Kholein →',
      en: 'Open Daily Cash Book →'
    }
  },
  {
    id: 'guide_easyload',
    moduleId: 'easyload',
    actionView: 'easyload',
    sidebarLabel: {
      ur: 'ایزی لوڈ کھاتہ',
      roman_ur: 'Easy Load Ledger',
      en: 'Easy Load Ledger'
    },
    howToQuery: {
      ur: 'ایزی لوڈ کھاتہ کیسے استعمال کریں؟',
      roman_ur: 'Easy Load Ledger kaise use karein?',
      en: 'How to use Easy Load Ledger?'
    },
    keywords: ['easy load ledger', 'easyload ledger', 'easy load', 'easyload', 'load ledger', 'jazzcash', 'easypaisa', 'load', 'commission', 'sim', 'ایزی لوڈ', 'جاز کیش', 'ایزی پیسہ', 'کمیشن'],
    title: {
      ur: 'ایزی لوڈ، جاز کیش اور کمیشن کا حساب کیسے رکھیں',
      roman_ur: 'EasyLoad, JazzCash aur Commission ka Hisab Kaise Rakhein',
      en: 'How to Manage EasyLoad, JazzCash & Commission'
    },
    body: {
      ur: 'چاروں نیٹ ورکس (Jazz, Telenor, Zong, Ufone) کا سم بیلنس، خریداری اور کمیشن خودکار طور پر حساب ہوتا ہے۔',
      roman_ur: 'Charon networks (Jazz, Telenor, Zong, Ufone) ka SIM balance, khareedari aur commission khud-ba-khud calculate hota hai.',
      en: 'Track Jazz, Telenor, Zong, and Ufone SIM opening, purchases, closing balances, and automatic commission.'
    },
    steps: {
      ur: [
        '"ایزی لوڈ کھاتہ" (EasyLoad) کھولیں اور صبح ہر سم کا Opening Balance درج کریں۔',
        'اگر دن میں نیا لوڈ خریدیں تو Purchase خانے میں نقد ادائیگی لکھیں — سسٹم مقررہ کمیشن فیصد خود شامل کر دے گا۔',
        'شام کو ہر سم کا باقی بچنے والا Closing Balance لکھیں۔',
        'سسٹم خودکار طور پر کل لوڈ سیل (Opening + Purchase − Closing) اور کل کمیشن منافع نکال کر دکھا دے گا۔'
      ],
      roman_ur: [
        '"EasyLoad Ledger" kholein aur subah har SIM ka Opening Balance darj karein.',
        'Agar din mein naya load khareedein to Purchase mein naqad adaiygi likhein — system aapka set commission khud jod dega.',
        'Shaam ko har SIM ka baqi bachne wala Closing Balance darj karein.',
        'System khud-ba-khud kul load sale (Opening + Purchase − Closing) aur total commission munafa nikal kar dikha dega.'
      ],
      en: [
        'Open "EasyLoad Ledger" and enter each network SIM’s morning Opening Balance.',
        'Whenever you buy new load, record the purchase amount — your configured commission is calculated automatically.',
        'At day end, enter each SIM’s remaining Closing Balance.',
        'The system automatically calculates Total Load Sale (Opening + Purchase − Closing) and Total Commission.'
      ]
    },
    example: {
      ur: 'مثال: Jazz صبح بیلنس Rs. 10,000، خریداری Rs. 5,000 (کمیشن سمیت)، شام کلوزنگ Rs. 3,000 → کل Jazz لوڈ سیل اور کمیشن خودکار درج ہو جائے گا۔',
      roman_ur: 'Misal: Jazz subah Opening Rs. 10,000, Purchase Rs. 5,000, shaam Closing Rs. 3,000 → Kul Jazz load sale aur commission khud-ba-khud calculate ho jayega.',
      en: 'Example: Jazz Opening Rs. 10,000 + Purchase Rs. 5,000 − Closing Rs. 3,000 → Total Jazz sale and earned commission are computed automatically.'
    },
    actionLabel: {
      ur: 'ایزی لوڈ کھاتہ کھولیں ←',
      roman_ur: 'EasyLoad Khata Kholein →',
      en: 'Open EasyLoad Ledger →'
    }
  },
  {
    id: 'guide_wholesaler',
    moduleId: 'wholesaler',
    actionView: 'wholesaler',
    sidebarLabel: {
      ur: 'ہول سیلر کھاتہ',
      roman_ur: 'Wholesaler Ledger',
      en: 'Wholesaler Ledger'
    },
    howToQuery: {
      ur: 'ہول سیلر کھاتہ کیسے استعمال کریں؟',
      roman_ur: 'Wholesaler Ledger kaise use karein?',
      en: 'How to use Wholesaler Ledger?'
    },
    keywords: ['wholesaler ledger', 'wholesaler khata', 'supplier ledger', 'wholesaler', 'dealer', 'supplier', 'agency', 'payable', 'ہول سیلر', 'ڈیلر', 'سپلائر'],
    title: {
      ur: 'ہول سیلر / ڈیلر کھاتہ استعمال کرنے کا طریقہ',
      roman_ur: 'Wholesaler / Dealer Khata Use Karne ka Tareeqa',
      en: 'How to Manage Wholesaler & Supplier Ledger'
    },
    body: {
      ur: 'جن ایجنسیوں یا ڈیلرز سے آپ مال خریدتے ہیں، ان کے تمام بل اور ادائیگیاں یہاں ترتیب سے محفوظ ہوتی ہیں۔',
      roman_ur: 'Jin agencies ya dealers se aap maal khareedte hain, un ke tamam bills aur adaiygiyan yahan tarteeb se mehfooz hoti hain.',
      en: 'Keep every supplier bill, partial payment, and remaining payable organized in one ledger.'
    },
    steps: {
      ur: [
        '"ہول سیلر کھاتہ" (Wholesaler) کھولیں اور "نیا بل شامل کریں" پر کلک کریں۔',
        'ڈیلر یا ایجنسی کا نام، بل نمبر اور کل رقم درج کریں۔',
        'اگر موقع پر کچھ ادائیگی کی ہو تو Paid رقم لکھیں؛ باقی رقم واجب الادا (Payable) رہے گی۔',
        'بعد میں جب بھی ادائیگی کریں، اسی بل پر "Pay / ادائیگی" درج کر کے کھاتہ اپ ڈیٹ کریں۔'
      ],
      roman_ur: [
        '"Wholesaler Ledger" kholein aur "Add Bill" par click karein.',
        'Dealer ya agency ka naam, bill number aur kul raqam darj karein.',
        'Agar mauqay par kuch paise diye hon to Paid mein likhein; baqi raqam Payable mein rahegi.',
        'Baad mein jab bhi adaiygi karein, usi bill par "Add Payment" darj kar ke khata update karein.'
      ],
      en: [
        'Open "Wholesaler Ledger" and tap "Add Bill".',
        'Enter the supplier/agency name, invoice number, and total purchase bill.',
        'Enter any upfront amount under "Paid"; the balance stays tracked as Pending Payable.',
        'Log subsequent payments on that bill anytime to keep payables accurate.'
      ]
    },
    example: {
      ur: 'مثال: پیپسی ایجنسی کا Rs. 25,000 کا بل آیا اور Rs. 15,000 نقد دیے → باقی Rs. 10,000 واجب الادا میں محفوظ ہو جائے گا۔',
      roman_ur: 'Misal: Pepsi Agency ka Rs. 25,000 ka bill aaya aur Rs. 15,000 naqad diye → Baqi Rs. 10,000 Payable mein save ho jayega.',
      en: 'Example: Pepsi Agency delivers a Rs. 25,000 bill and you pay Rs. 15,000 cash → Rs. 10,000 stays tracked under Pending Payables.'
    },
    actionLabel: {
      ur: 'ہول سیلر کھاتہ کھولیں ←',
      roman_ur: 'Wholesaler Khata Kholein →',
      en: 'Open Wholesaler Ledger →'
    }
  },
  {
    id: 'guide_expenses',
    moduleId: 'expenses',
    actionView: 'expenses',
    sidebarLabel: {
      ur: 'اخراجات (خرچہ)',
      roman_ur: 'Expenses (Kharchay)',
      en: 'Expenses'
    },
    howToQuery: {
      ur: 'دکان کے اخراجات (خرچہ) کیسے استعمال کریں؟',
      roman_ur: 'Expenses (Kharchay) kaise use karein?',
      en: 'How to use Expenses?'
    },
    keywords: ['shop expense', 'shop expenses', 'expense', 'expenses', 'edit expense', 'kharcha', 'kharchay', 'spending', 'اخراجات', 'خرچہ', 'خرچہ ایڈٹ'],
    title: {
      ur: 'دکان کے اخراجات (خرچہ) درج کرنے اور ایڈٹ/ڈیلیٹ کرنے کا طریقہ',
      roman_ur: 'Dukan ke Akhrajat (Kharcha) Darj, Edit aur Delete Karne ka Tareeqa',
      en: 'How to Record, Edit & Manage Shop Expenses'
    },
    body: {
      ur: 'شاپ کیش اور بیک کیش کے تمام اخراجات جدید کارڈ ڈیزائن کے ساتھ ریکارڈ، ایڈٹ اور ڈیلیٹ کریں تاکہ روزانہ گلہ اور ماہانہ بچت بالکل درست نکلے۔',
      roman_ur: 'Shop Cash aur Back Cash ke tamam kharchay behtareen UI ke sath record, edit aur delete karein taake rozana galla aur mahana bachat bilkul durust niklay.',
      en: 'Record, edit, filter, and delete Shop Cash and Back Cash expenses cleanly so daily drawer cash and monthly savings stay exact.'
    },
    steps: {
      ur: [
        '"اخراجات" (Expenses) اسکرین کھولیں اور سب سے اوپر اکاؤنٹ منتخب کریں کہ رقم شاپ کیش (گلہ) سے نکلی یا بیک کیش سے۔',
        'ایکسپینس ٹائپ (مثلاً بجلی بل، کرایہ، چائے، مرمت) منتخب کریں یا "+ Add New Type" سے نئی قسم بنائیں، پھر رقم، تاریخ اور نوٹ لکھ کر محفوظ کریں۔',
        'کسی بھی پرانی انٹری میں تبدیلی کیلئے اس کارڈ پر موجود "Edit (ایڈٹ)" بٹن دبائیں — رقم، کیٹیگری، تاریخ یا نوٹ اپ ڈیٹ کریں؛ متعلقہ کیش بک اور ایڈٹ ہسٹری خودکار اپ ڈیٹ ہو جائیں گے۔',
        'غلط انٹری ہٹانے کیلئے "Delete" بٹن استعمال کریں — تمام حذف شدہ انٹریاں 90 دن تک Deleted Logs میں محفوظ رہتی ہیں۔'
      ],
      roman_ur: [
        '"Expenses" screen kholein aur sab se upar account select karein ke paise Shop Cash (Galla) se niklay ya Back Cash se.',
        'Expense Type (jaise Bijli Bill, Kiraya, Chai, Mazdoori) chunein ya "+ Add New Type" se nayi category banayein, phir raqam, date aur note likh kar Save karein.',
        'Kisi bhi purani entry ko theek karne ke liye us card par maujood "Edit" button dabayein — raqam, category, tareekh ya note update karein; Cash Book balance aur Edit History khud update ho jayenge.',
        'Ghalat entry hatane ke liye "Delete" button use karein — delete ki hui entry 90 din tak Deleted Logs mein safe rehti hai.'
      ],
      en: [
        'Open the "Expenses" screen and first select whether the expense was paid from Shop Cash (Galla) or Back Cash.',
        'Pick an Expense Type (e.g., Electricity, Rent, Tea, Transport) or create a custom type via "+ Add New Type", enter amount, date & note, and Save.',
        'To correct any saved entry, tap the "Edit" button next to Delete on that expense card — update amount, category, date, or note and save; balances and Edit History update automatically.',
        'Use "Delete" to remove a mistaken entry (safely recoverable from Deleted Logs for 90 days).'
      ]
    },
    example: {
      ur: 'مثال: بجلی کا بل غلطی سے Rs. 4,000 درج ہو گیا جبکہ اصل Rs. 4,500 تھا → اس کارڈ پر Edit بٹن دبا کر Rs. 4,500 کر کے Save کریں، شاپ کیش اور رپورٹس خودکار درست ہو جائیں گے۔',
      roman_ur: 'Misal: Bijli bill ghalti se Rs. 4,000 likha gaya jabke asal Rs. 4,500 tha → Us card par Edit button daba kar Rs. 4,500 kar ke Save karein; Shop Cash aur Reports khud-ba-khud durust ho jayenge.',
      en: 'Example: Logged Electricity Bill as Rs. 4,000 instead of Rs. 4,500 → Tap Edit on that expense card, update to Rs. 4,500, and Save — both Shop Cash and Reports recalculate automatically.'
    },
    actionLabel: {
      ur: 'اخراجات کھولیں ←',
      roman_ur: 'Expenses Kholein →',
      en: 'Open Expenses →'
    }
  },
  {
    id: 'guide_back_cash',
    moduleId: 'back_cash',
    actionView: 'back_cash',
    sidebarLabel: {
      ur: 'بیک کیش مینیجر',
      roman_ur: 'Back Cash Manager',
      en: 'Back Cash Manager'
    },
    howToQuery: {
      ur: 'بیک کیش مینیجر کیسے استعمال کریں؟',
      roman_ur: 'Back Cash Manager kaise use karein?',
      en: 'How to use Back Cash Manager?'
    },
    keywords: ['back cash manager', 'back cash', 'backcash', 'safe cash', 'owner reserve', 'بیک کیش', 'محفوظ کیش'],
    title: {
      ur: 'بیک کیش (مالک کا محفوظ کیش) استعمال کرنے کا طریقہ',
      roman_ur: 'Back Cash (Malik ka Safe Cash & Wallet) Use Karne ka Tareeqa',
      en: 'How to Use Back Cash (Owner Safe Reserve)'
    },
    body: {
      ur: 'بیک کیش کاؤنٹر کے گلے سے الگ مالک کے محفوظ ریزرو اور جاز کیش/ایزی پیسہ سینڈنگ ریسیونگ کا حساب رکھتا ہے۔',
      roman_ur: 'Back Cash counter gallay se alag malik ke mehfooz reserve cash aur JazzCash/EasyPaisa sending-receiving ka hisab rakhta hai.',
      en: 'Back Cash manages owner reserve funds separate from the counter drawer along with mobile wallet inflows and outflows.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "بیک کیش" (Back Cash) کھولیں۔',
        'ریزرو کیش یا والٹ میں آنے والی رقم "Receiving / In" میں درج کریں۔',
        'والٹ سے بھیجے گئے پیسے یا بڑی ادائیگی "Out / Sending" میں اور کمیشن "Commission" میں لکھیں۔',
        'شاپ کیش اور بیک کیش کے درمیان رقم منتقل کرنے کیلئے Transfer آپشن استعمال کریں۔'
      ],
      roman_ur: [
        'Sidebar se "Back Cash" screen kholein.',
        'Safe cash ya wallet mein aanay wali raqam "Receiving / In" mein darj karein.',
        'Wallet sending ya bari adaiygi "Out" mein aur wallet munafa "Commission" mein likhein.',
        'Galla (Shop Cash) aur Back Cash ke darmiyan paise shift karne ke liye Transfer option use karein.'
      ],
      en: [
        'Open "Back Cash" from the Sidebar.',
        'Log reserve inflows or wallet deposits under "Receiving / In".',
        'Record wallet payouts under "Out" and earned fee profit under "Commission".',
        'Use the Transfer option whenever moving cash between Shop Cash and Back Cash.'
      ]
    },
    example: {
      ur: 'مثال: گلے میں زیادہ کیش جمع ہونے پر Rs. 10,000 مالک کے سیف میں رکھے → Transfer to Back Cash = Rs. 10,000۔',
      roman_ur: 'Misal: Gallay mein zyada cash jama honay par Rs. 10,000 safe mein rakhay → Transfer from Shop to Back Cash = Rs. 10,000.',
      en: 'Example: Move Rs. 10,000 excess counter cash into the owner safe → Log Transfer to Back Cash = Rs. 10,000.'
    },
    actionLabel: {
      ur: 'بیک کیش کھولیں ←',
      roman_ur: 'Back Cash Kholein →',
      en: 'Open Back Cash →'
    }
  },
  {
    id: 'guide_bottle_stock',
    moduleId: 'bottle_stock',
    actionView: 'bottle_stock',
    sidebarLabel: {
      ur: 'بوتل اسٹاک',
      roman_ur: 'Bottle Stock',
      en: 'Bottle Stock'
    },
    howToQuery: {
      ur: 'بوتل اسٹاک کیسے استعمال کریں؟',
      roman_ur: 'Bottle Stock kaise use karein?',
      en: 'How to use Bottle Stock?'
    },
    keywords: ['bottle stock', 'bottle', 'stock', 'crate', 'inventory', 'maal', 'بوتل', 'اسٹاک', 'کریٹ'],
    title: {
      ur: 'بوتل اسٹاک اور آئٹم انوینٹری منظم کرنے کا طریقہ',
      roman_ur: 'Bottle Stock aur Inventory Manage Karne ka Tareeqa',
      en: 'How to Manage Bottle Stock & Inventory'
    },
    body: {
      ur: 'دکان کے آئٹمز، بوتلوں، کریٹ اور کم اسٹاک الرٹس کو آسانی سے کنٹرول کریں۔',
      roman_ur: 'Dukan ke items, botlon, crates aur kam stock alerts ko aasani se manage karein.',
      en: 'Keep track of item quantities, bottle crates, unit prices, and automatic low-stock alerts.'
    },
    steps: {
      ur: [
        '"بوتل اسٹاک" (Bottle Stock) کھولیں اور نیا آئٹم شامل کریں۔',
        'آئٹم کا نام، یونٹ قیمت اور موجودہ تعداد (Stock Quantity) درج کریں۔',
        'نیا مال آنے پر اسٹاک بڑھائیں اور سیل ہونے پر تعداد اپ ڈیٹ رکھیں۔',
        'جب کسی آئٹم کی تعداد 5 یا اس سے کم ہو جائے تو سسٹم خودکار طور پر Low Stock الرٹ دکھائے گا۔'
      ],
      roman_ur: [
        '"Bottle Stock" screen kholein aur naya item add karein.',
        'Item ka naam, unit price aur maujooda stock quantity darj karein.',
        'Naya maal aanay par stock plus karein aur sale honay par update rakhein.',
        'Jab kisi item ka stock 5 ya kam reh jaye to system khud Low Stock alert dikhayega.'
      ],
      en: [
        'Open "Bottle Stock" and add your inventory items.',
        'Enter the item name, selling price, and current stock quantity.',
        'Increase stock when new supplies arrive and update as units sell.',
        'Any item dropping to 5 units or below triggers a Low Stock alert automatically.'
      ]
    },
    example: {
      ur: 'مثال: Pepsi 1.5L کی قیمت Rs. 220 اور تعداد 48 درج کریں۔ جب صرف 4 بوتلیں بچیں گی تو کم اسٹاک الرٹ نظر آئے گا۔',
      roman_ur: 'Misal: Pepsi 1.5L ki price Rs. 220 aur stock 48 darj karein. Jab sirf 4 botlein bachein gi to Low Stock alert aayega.',
      en: 'Example: Add Pepsi 1.5L at Rs. 220 with 48 units. Once 4 units remain, it highlights in Low Stock.'
    },
    actionLabel: {
      ur: 'اسٹاک کھولیں ←',
      roman_ur: 'Bottle Stock Kholein →',
      en: 'Open Bottle Stock →'
    }
  },
  {
    id: 'guide_items_price',
    moduleId: 'items_price',
    actionView: 'items_price',
    sidebarLabel: {
      ur: 'آئٹمز پرائس لسٹ',
      roman_ur: 'Items Price List',
      en: 'Items Price List'
    },
    howToQuery: {
      ur: 'آئٹمز پرائس لسٹ کیسے استعمال کریں؟',
      roman_ur: 'Items Price List kaise use karein?',
      en: 'How to use Items Price List?'
    },
    keywords: ['items price list', 'item price list', 'price list', 'rate list', 'item price', 'salesman price', 'پرائس لسٹ', 'ریٹ لسٹ', 'قیمت'],
    title: {
      ur: 'آئٹمز پرائس لسٹ (ریٹ لسٹ) بنانے کا طریقہ',
      roman_ur: 'Items Price List (Rate List) Banane ka Tareeqa',
      en: 'How to Use Items Price List (Rate Catalog)'
    },
    body: {
      ur: 'تمام آئٹمز کے پرچون ریٹ اور سیلز مین ریٹ ایک جگہ محفوظ رکھیں تاکہ بل بناتے وقت قیمت فوراً مل سکے۔',
      roman_ur: 'Tamam items ke retail rate aur salesman rate ek jagah save rakhein taake bill banate waqt qeemat foran mil sakay.',
      en: 'Maintain retail and salesman prices for all products in one quick-search catalog.'
    },
    steps: {
      ur: [
        '"پرائس لسٹ" (Items Price List) اسکرین کھولیں۔',
        'آئٹم کا نام، عام فروخت قیمت (Unit Price) اور سیلز مین ریٹ درج کریں۔',
        'سرچ بار میں کسی بھی آئٹم کا نام لکھ کر ایک سیکنڈ میں اس کا تازہ ریٹ چیک کریں۔'
      ],
      roman_ur: [
        '"Items Price List" screen kholein.',
        'Item ka naam, retail Unit Price aur Salesman Rate darj kar ke save karein.',
        'Search bar mein kisi bhi item ka naam likh kar foran uska rate aur stock dekh lein.'
      ],
      en: [
        'Open the "Items Price List" screen.',
        'Enter item names along with retail Unit Price and optional Salesman Price.',
        'Use the search bar anytime at the counter to look up exact rates instantaneously.'
      ]
    },
    example: {
      ur: 'مثال: آئٹم کا نام لکھ کر سرچ کریں یا مجھ سے پوچھیں "Pepsi کا ریٹ کیا ہے"۔',
      roman_ur: 'Misal: Search bar mein item likhein ya mujh se poochein "Pepsi ka rate batao".',
      en: 'Example: Search any product in Price List or ask me directly for an item’s price.'
    },
    actionLabel: {
      ur: 'پرائس لسٹ کھولیں ←',
      roman_ur: 'Price List Kholein →',
      en: 'Open Items Price List →'
    }
  },
  {
    id: 'guide_reports',
    moduleId: 'reports',
    actionView: 'reports',
    sidebarLabel: {
      ur: 'رپورٹس سینٹر',
      roman_ur: 'Reports (PDF & Print)',
      en: 'Reports'
    },
    howToQuery: {
      ur: 'رپورٹس کیسے نکالیں اور استعمال کریں؟',
      roman_ur: 'Reports kaise nikalein aur use karein?',
      en: 'How to use Reports?'
    },
    keywords: ['reports center', 'report', 'reports', 'pdf', 'print', 'csv', 'download', 'audit', 'رپورٹ', 'رپورٹس', 'رپورٹس سینٹر', 'پرنٹ'],
    title: {
      ur: 'رپورٹس سینٹر (تمام 15 رپورٹس، CSV اور پرنٹ) استعمال کرنے کا طریقہ',
      roman_ur: 'Reports Center (Tamam 15 Reports, CSV aur Print) Use Karne ka Tareeqa',
      en: 'How to Use Reports Center (All 15 Reports, CSV & Print)'
    },
    body: {
      ur: 'رپورٹس سینٹر (Reports Center / رپورٹس سینٹر) میں ایک ہی جگہ دکان کی تمام 15 رپورٹس — کیش بک، بیک کیش، آمدن و اخراجات، ایزی لوڈ خریداری و سیل، کسٹمر/ہول سیلر کھاتہ، انوینٹری/اسٹاک مالیت، آڈٹ لاگز اور گوگل ڈرائیو رسید لاگ دستیاب ہیں۔',
      roman_ur: 'Reports Center mein ek hi jagah dukan ki tamam 15 reports — Cash Book, Back Cash, Expense & Income (Shop/Back/Merged), EasyLoad Purchase & Sale, Customer/Wholesaler Khata, POS & Stock Valuation, Audit Logs aur Drive Receipt Log mil jati hain.',
      en: 'Reports Center brings all 15 shop reports together — Daily Cash, Back Cash, Expenses & Income, EasyLoad Purchase & Sale, Customer/Wholesaler Khata, POS & Stock Valuation, Audit Logs, and Drive Receipt Vault Log.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "رپورٹس (Reports Center / رپورٹس سینٹر)" کھولیں — اوپر انگلش اور اردو دونوں میں صاف ہیڈنگ اور رپورٹ مینو نظر آئے گا۔',
        'مطلوبہ رپورٹ منتخب کریں (مثلاً Expense & Income، EasyLoad Purchase، Customer Khata، یا Stock Valuation) اور تاریخ کے فلٹرز (Today، Last 7 Days، This Month یا Custom From/To) لگائیں۔',
        'نام، فون، بل نمبر یا کیٹیگری سے فوری تلاش کریں اور "Export CSV" یا "Print" بٹن دبا کر شیٹ محفوظ یا پرنٹ کریں۔'
      ],
      roman_ur: [
        'Sidebar se "Reports Center" kholein — upar English aur Urdu mein saaf heading aur tamam 15 reports ka selector nazar aayega.',
        'Apni matlooba report chunein (jaise Expense & Income, EasyLoad Purchase, Customer Khata, ya Stock Valuation) aur tareekh ka filter (Today, Last 7 Days, This Month ya Custom From/To) lagayein.',
        'Search bar se kisi bhi party, bill ya item ko filter karein aur "Export CSV" ya "Print" button daba kar report save ya print kar lein.'
      ],
      en: [
        'Open "Reports Center" from the Sidebar — the bilingual English & Urdu header displays clean navigation across all 15 reports.',
        'Pick any permitted report tab (or dropdown on mobile) and filter by Today, Last 7 Days, This Month, Last Month, or Custom From/To dates.',
        'Use Search to narrow by customer, invoice, item, or category, then tap "Export CSV" or "Print" for clean output.'
      ]
    },
    example: {
      ur: 'مثال: "Expense & Income Report" میں شاپ کیش، بیک کیش اور دونوں کے مجموعی (Merged) اخراجات یوزر کے حساب سے دیکھ کر ایک کلک پر CSV یا Print نکالیں۔',
      roman_ur: 'Misal: "Expense & Income Report" mein Shop Cash, Back Cash aur Merged total user-wise dekh kar ek click mein CSV download ya Print nikal lein.',
      en: 'Example: Open "Expense & Income Report" to inspect separate Shop Cash, Back Cash, and Merged totals user-by-user, then export CSV or Print in 1 tap.'
    },
    actionLabel: {
      ur: 'رپورٹس سینٹر کھولیں ←',
      roman_ur: 'Reports Center Kholein →',
      en: 'Open Reports Center →'
    }
  },
  {
    id: 'guide_reminders',
    moduleId: 'reminders',
    actionView: 'reminders',
    sidebarLabel: {
      ur: 'ریمائنڈرز (یاد دہانی)',
      roman_ur: 'Reminders (Yaad Dahani)',
      en: 'Reminders'
    },
    howToQuery: {
      ur: 'ریمائنڈر (یاد دہانی) کیسے استعمال کریں؟',
      roman_ur: 'Reminders kaise use karein?',
      en: 'How to use Reminders?'
    },
    keywords: ['reminder', 'reminders', 'alert', 'yaad dahani', 'ریمائنڈر', 'یاد دہانی'],
    title: {
      ur: 'ریمائنڈر (یاد دہانی) لگانے کا طریقہ',
      roman_ur: 'Reminder (Wasooli ya Adaiygi ki Yaad Dahani) Lagane ka Tareeqa',
      en: 'How to Set Shop Reminders & Alerts'
    },
    body: {
      ur: 'گاہک سے ادھار وصولی یا ہول سیلر کی ادائیگی کی تاریخ یاد رکھنے کیلئے ریمائنڈر لگائیں۔',
      roman_ur: 'Customer se udhar wasooli ya wholesaler ki adaiygi ki tareekh yaad rakhne ke liye reminder lagayein.',
      en: 'Schedule reminders so you never miss a customer recovery date or supplier payment.'
    },
    steps: {
      ur: [
        '"ریمائنڈرز" (Reminders) اسکرین کھولیں۔',
        'پیغام لکھیں (مثلاً "احمد سے Rs. 5,000 وصولی کرنی ہے") اور تاریخ منتخب کریں۔',
        'مقررہ دن ڈیش بورڈ اور الرٹس میں آپ کو خودکار یاد دہانی نظر آئے گی۔'
      ],
      roman_ur: [
        '"Reminders" screen kholein.',
        'Apna note likhein (jaise "Ahmed se Rs. 5,000 wasooli karni hai") aur tareekh select karein.',
        'Muqarrara din Dashboard aur Alerts mein aap ko khud-ba-khud reminder nazar aayega.'
      ],
      en: [
        'Open the "Reminders" screen.',
        'Type your note (e.g., "Collect Rs. 5,000 from Ahmed") and choose the due date.',
        'On the scheduled date, the alert highlights on your Dashboard.'
      ]
    },
    example: {
      ur: 'مثال: جمعہ کے دن ہول سیلر کو بل دینا ہو تو جمعہ کی تاریخ کا ریمائنڈر محفوظ کر لیں۔',
      roman_ur: 'Misal: Jumma ke din agency ko payment deni ho to Jumma ki tareekh ka reminder save kar lein.',
      en: 'Example: Save a Friday reminder for an agency bill payment so it alerts you that morning.'
    },
    actionLabel: {
      ur: 'ریمائنڈرز کھولیں ←',
      roman_ur: 'Reminders Kholein →',
      en: 'Open Reminders →'
    }
  },
  {
    id: 'guide_google_drive_vault',
    moduleId: 'google_drive_vault',
    actionView: 'google_drive_vault',
    sidebarLabel: {
      ur: 'گوگل ڈرائیو رسید والٹ',
      roman_ur: 'Google Drive Receipt Vault',
      en: 'Google Drive Receipt Vault'
    },
    howToQuery: {
      ur: 'گوگل ڈرائیو رسید والٹ کیسے استعمال کریں؟',
      roman_ur: 'Google Drive Receipt Vault kaise use karein?',
      en: 'How to use Google Drive Receipt Vault?'
    },
    keywords: ['google drive receipt vault', 'google drive vault', 'receipt vault', 'google drive', 'vault', 'screenshot', 'receipt', 'add category', 'sub category', 'subcategory', 'loan repayment', 'akhuwat', 'kashf', 'halan', 'date picker', 'گوگل ڈرائیو', 'رسید والٹ', 'کیٹیگری', 'سب کیٹیگری', 'قرض ادائیگی'],
    title: {
      ur: '15GB گوگل ڈرائیو رسید والٹ (کیٹیگری، سب کیٹیگری اور ڈیٹ فلٹر)',
      roman_ur: '15GB Google Drive Receipt Vault (Main & Sub-Category, Date Filter & Zoom)',
      en: 'How to Use 15GB Google Drive Receipt Vault (Categories, Sub-Categories & Date Picker)'
    },
    body: {
      ur: 'اپنے ذاتی 15GB گوگل ڈرائیو میں جاز کیش سینڈنگ/ریسیونگ، بل ادائیگی، ایزی لوڈ اور قرض ادائیگی (Loan Repayment) کے اسکرین شاٹس محفوظ کریں — ایک ہی یونیفائیڈ "+ Add Category / Sub" پینل سے نئی مین کیٹیگری یا کسی بھی کیٹیگری کے اندر سب کیٹیگری (جیسے نئے بینک نام) شامل کریں۔',
      roman_ur: 'Apne zati 15GB Google Drive mein JazzCash Sending/Receiving, Bill Payment, EasyLoad aur Loan Repayment ke screenshots mehfooz karein — ek hi "+ Add Category / Sub" panel se nayi Main Category ya kisi bhi maujooda category ke andar Sub-Category (jaise naye banks) add karein.',
      en: 'Store payment, bill, EasyLoad, and Loan Repayment screenshots in your own 15GB Google Drive with unified Main Category & Sub-Category creation, clear date picker filtering, offline upload queue, and Lightbox zoom.'
    },
    steps: {
      ur: [
        '"Google Drive Receipt Vault" کھولیں اور ایک بار اپنا گوگل اکاؤنٹ کنیکٹ کریں — تمام اسکرین شاٹس سیدھے آپ کے ذاتی 15GB گوگل ڈرائیو فولڈر میں محفوظ ہوتے ہیں۔',
        'نئی کیٹیگری یا سب کیٹیگری بنانے کیلئے "+ Add Category / Sub" دبائیں: "Main Category" سے نئی مین کیٹیگری بنائیں، یا "Sub-Category" منتخب کر کے کسی بھی پہلے سے موجود کیٹیگری (مثلاً Loan Repayment، Bill Payment، Sending، وغیرہ) کے اندر نئی سب کیٹیگری یا بینک کا نام شامل کریں۔',
        'Upload Receipt میں تصویر منتخب کریں، کیٹیگری اور سب کیٹیگری (مثلاً Loan Repayment میں Akhuwat/Kashf/Halan یا اپنا بینک)، پارٹی نام، رقم اور تاریخ (Date Picker میں تاریخ صاف نظر آتی ہے) درج کر کے اپلوڈ کریں۔',
        'اوپر فلٹر بار میں واضح Date Picker (تاریخ منتخب کریں یا Clear Date کریں)، کیٹیگری/سب کیٹیگری فلٹرز، سرچ اور 1x/2x/3x/List ویو یا فل اسکرین زوم (Lightbox) استعمال کریں۔'
      ],
      roman_ur: [
        '"Google Drive Receipt Vault" kholein aur apna Google account connect karein — tamam screenshots seedhay aap ke zati 15GB Google Drive mein save hote hain.',
        '"+ Add Category / Sub" button dabayein: "Main Category" tab se nayi main category banayein, ya "Sub-Category" tab select kar ke kisi bhi maujooda/nayi category (maslan Loan Repayment mein naye banks, ya Bill Payment / Sending / Other) ke andar sub-category add karein.',
        'Upload Receipt mein screenshot select karein, Category aur Sub-Category chunein, Party Name, Amount aur Date (Date Picker mein saaf formatted date nazar aati hai) darj kar ke upload karein — net na ho to offline queue mein save ho kar baad mein auto-upload ho jata hai.',
        'Filter bar mein Date Picker (tap kar ke date chunein ya Clear Date karein), Category/Sub-Category chips, Search aur 1x/2x/3x/List view + Fullscreen Lightbox zoom use karein.'
      ],
      en: [
        'Open "Google Drive Receipt Vault" and connect your Google account once — screenshots upload privately to your own 15GB Google Drive folder.',
        'Tap "+ Add Category / Sub" in the Filter Bar or Upload Modal: use "Main Category" to add a new category, or switch to "Sub-Category", pick any existing/custom parent category (such as Loan Repayment, Bill Payment, Sending, etc.), and add custom sub-categories or bank names in one place.',
        'When uploading, choose the screenshot, Category & Sub-Category, Party Name, Amount, and Transaction Date (displayed clearly inside the Date Picker box with calendar icon).',
        'Filter receipts anytime using the clear formatted Date Picker, Category & Sub-Category buttons, Search bar, and 1x/2x/3x/List layouts with Fullscreen Lightbox zoom.'
      ]
    },
    example: {
      ur: 'مثال: Loan Repayment میں "NRSP Bank" شامل کرنا ہو تو "+ Add Category / Sub" کھولیں → Sub-Category چنیں → Parent Category میں Loan Repayment منتخب کر کے "NRSP" لکھ کر Add کریں۔ اب اپلوڈ اور فلٹر دونوں میں NRSP فوراً دستیاب ہوگا۔',
      roman_ur: 'Misal: Loan Repayment mein "NRSP Bank" ya Bill Payment mein "LESCO" add karna ho → "+ Add Category / Sub" kholein → "Sub-Category" tab chunein → Parent Category select kar ke naam likhein aur Add dabayein. Upload aur Filter dono mein foran show hoga.',
      en: 'Example: To add "NRSP" under Loan Repayment or "LESCO" under Bill Payment → Tap "+ Add Category / Sub" → switch to "Sub-Category" → pick the Parent Category, type the name, and tap Add. It immediately appears in both Upload and Filter bars.'
    },
    actionLabel: {
      ur: 'گوگل ڈرائیو والٹ کھولیں ←',
      roman_ur: 'Google Drive Vault Kholein →',
      en: 'Open Google Drive Vault →'
    }
  },
  {
    id: 'guide_dashboard',
    moduleId: 'dashboard',
    actionView: 'dashboard',
    sidebarLabel: {
      ur: 'ڈیش بورڈ',
      roman_ur: 'Dashboard (Shop Overview)',
      en: 'Dashboard'
    },
    howToQuery: {
      ur: 'ڈیش بورڈ کیسے استعمال کریں؟',
      roman_ur: 'Dashboard kaise use karein?',
      en: 'How to use Dashboard?'
    },
    keywords: ['dashboard', 'home screen', 'main screen', 'overview', 'dashboard mode', 'ڈیش بورڈ', 'مین اسکرین'],
    title: {
      ur: 'ڈیش بورڈ (روزانہ دکان کا خلاصہ اور ڈوئل موڈ) استعمال کرنے کا طریقہ',
      roman_ur: 'Dashboard (Dukan ka Live Khulasa aur Dual Mode) Use Karne ka Tareeqa',
      en: 'How to Use the Shop Dashboard (Dual Mode)'
    },
    body: {
      ur: 'ڈیش بورڈ دو موڈز سپورٹ کرتا ہے: (1) JazzCash & Karyana موڈ — گلہ کیش، بیک کیش، ایزی لوڈ و کمیشن اور بچت، اور (2) Inventory موڈ — روزانہ و ماہانہ انوینٹری سیل، آٹو منافع %، اسٹاک مالیت اور ایکسپائری الرٹس۔',
      roman_ur: 'Dashboard 2 modes support karta hai: (1) JazzCash & Karyana Mode — Galla Cash, Back Cash, EasyLoad & Commission, aur (2) Inventory Mode — Daily/Monthly Inventory Sale, Automatic Profit %, Stock Value aur Expiry Alerts.',
      en: 'The Dashboard supports Dual Mode: (1) JazzCash & Karyana Mode for counter cash, back cash, and EasyLoad, and (2) Inventory Mode for POS sales, automatic dynamic Profit %, stock valuation, and expiry alerts.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "Dashboard" کھولیں اور اوپر سے آج یا کسی بھی پرانی تاریخ کا انتخاب کریں۔',
        'اگر آپ کی دکان انوینٹری/اسٹاک پر فوکس کرتی ہے تو ڈیش بورڈ یا شاپ سیٹ اپ سے Inventory Mode منتخب کریں جہاں ہر روز سیل کے مطابق اصل منافع % خودکار بدلتا ہے۔',
        'کسی بھی سمری کارڈ، کم اسٹاک، ایکسپائری یا ریمائنڈر الرٹ پر کلک کر کے سیدھا اسی اسکرین پر چلے جائیں۔'
      ],
      roman_ur: [
        'Sidebar se "Dashboard" kholein aur upar se aaj ya kisi bhi purani tareekh ka intekhab karein.',
        'JazzCash & Karyana Mode mein Shop Cash, Back Cash, EasyLoad aur Bachat dekhein — ya Inventory Mode mein rozana POS sale, automatic Profit % (Sale − Purchase farq), Stock Value aur Expiry alerts dekhein.',
        'Kisi bhi Low Stock, Expiry ya Reminder card par tap kar ke seedha us screen par chale jayein.'
      ],
      en: [
        'Open "Dashboard" from the Sidebar and select today or any past date at the top.',
        'View JazzCash & Karyana cards (Shop Cash, Back Cash, EasyLoad, Bachat) or switch to Inventory Mode for live POS sales, automatic Profit %, stock valuation, and expiry alerts.',
        'Tap any summary or alert card to jump directly into that module.'
      ]
    },
    example: {
      ur: 'مثال: صبح دکان کھولتے ہی ڈیش بورڈ پر کل کی سیل، خودکار منافع فیصد، باقی ادھار اور پینڈنگ ریمائنڈرز ایک نظر میں دیکھیں۔',
      roman_ur: 'Misal: Subah dukan kholte hi Dashboard par kal ki sale, automatic bachat %, baqi udhar aur pending reminders ek nazar mein dekhein.',
      en: 'Example: Check Dashboard each morning to inspect sales, automatic profit %, pending khata, stock alerts, and due reminders at a glance.'
    },
    actionLabel: {
      ur: 'ڈیش بورڈ کھولیں ←',
      roman_ur: 'Dashboard Kholein →',
      en: 'Open Dashboard →'
    }
  },
  {
    id: 'guide_inventory_dashboard',
    moduleId: 'dashboard',
    actionView: 'dashboard',
    sidebarLabel: {
      ur: 'انوینٹری ڈیش بورڈ اور آٹو منافع %',
      roman_ur: 'Inventory Dashboard & Auto Profit %',
      en: 'Inventory Dashboard & Auto Profit %'
    },
    howToQuery: {
      ur: 'انوینٹری ڈیش بورڈ اور خودکار منافع فیصد (%) کیسے کام کرتا ہے؟',
      roman_ur: 'Inventory Dashboard aur automatic profit % kaise kaam karta hai?',
      en: 'How does Inventory Dashboard & automatic profit % work?'
    },
    keywords: ['inventory dashboard', 'inventory mode', 'inventory profit', 'auto profit', 'profit percentage', 'profit margin', 'purchase rate', 'sale rate', 'expiry alert', 'near expiry', 'stock valuation', 'انوینٹری ڈیش بورڈ', 'انوینٹری منافع', 'منافع فیصد', 'ایکسپائری'],
    title: {
      ur: 'انوینٹری ڈیش بورڈ اور خودکار روزانہ منافع فیصد (%) کا طریقہ',
      roman_ur: 'Inventory Dashboard aur Automatic Daily Profit % ka Tareeqa',
      en: 'How Inventory Dashboard & Dynamic Automatic Profit % Works'
    },
    body: {
      ur: 'انوینٹری موڈ میں منافع کوئی فکس 25% نہیں ہوتا — ہر آئٹم کا منافع اس کے سیل ریٹ اور پرچیز ریٹ کے اصل فرق (ڈسکاؤنٹ، واپسی اور نقصان نکال کر) سے نکلتا ہے اور روزانہ سیل کے مطابق منافع فیصد (%) خودکار طور پر بدلتا ہے۔',
      roman_ur: 'Inventory Mode mein profit koi fix 25% nahi hota — har item ki asal bachat uske Sale Rate aur Purchase Rate ke farq (discounts, returns aur damage minus kar ke) se nikalti hai, aur rozana sale ke hisab se Profit % khud-ba-khud calculate aur update hota hai.',
      en: 'Inventory Mode never uses a fixed 25% markup — profit is computed directly from actual Sale Rate minus Purchase Rate (less discounts, customer returns, and damage loss), with the daily & monthly profit percentage updating automatically.'
    },
    steps: {
      ur: [
        'پرائس لسٹ / اسٹاک میں ہر آئٹم کا درست Purchase Rate (خریداری ریٹ)، Sale Rate (فروخت ریٹ)، Min Stock اور ضرورت ہو تو Expiry Date درج کریں۔',
        'جب POS کاؤنٹر سے سیل ہوتی ہے تو انوینٹری ڈیش بورڈ خودکار طور پر Net Sales، اصل Profit (روپے) اور اس دن کا درست Profit % (Profit ÷ Net Sales × 100) دکھاتا ہے۔',
        'ڈیش بورڈ پر ایک ہی نظر میں 30 دن کا سیل/منافع ٹرینڈ، ٹاپ سیلنگ آئٹمز، کیٹیگری شیئر، کل اسٹاک مالیت (Cost vs Retail)، کم اسٹاک اور ایکسپائری الرٹس چیک کریں۔'
      ],
      roman_ur: [
        'Items Price List / Stock mein har item ka sahi Purchase Rate (khareed rate), Sale Rate (farokht rate), Min Stock aur agar zaroori ho to Expiry Date save karein.',
        'POS Counter par sale hone par Inventory Dashboard khud-ba-khud Net Sales, asal Bachat (Rs.) aur us din ka automatic Profit % (Profit ÷ Net Sales × 100) ek sath dikhata hai.',
        'Ek hi screen par 30-Day Sales & Profit trend, Top Products, Category breakdown, Stock Cost vs Retail Value, Low/Out-of-Stock aur Expired / Near-Expiry alerts dekhein.'
      ],
      en: [
        'Set each product’s real Purchase Rate, Sale Rate, Min Stock, and optional Expiry Date in Items Price List / Bottle Stock.',
        'Every POS sale automatically updates Net Sales, real Net Profit (Rs.), and the dynamic Profit % (Profit ÷ Net Sales × 100) for both Today and This Month.',
        'Monitor 30-day sales/profit trends, Top Products, Cost vs Retail stock valuation, Low/Out-of-Stock items, and Expired / Near-Expiry warnings on one dashboard.'
      ]
    },
    example: {
      ur: 'مثال: اگر آج Rs. 200 کی سیل پر Rs. 50 بچت ہوئی تو ڈیش بورڈ خودکار "25% of Rs. 200: Rs. 50" دکھائے گا؛ اگر اگلے دن Rs. 1,000 کی سیل پر Rs. 100 بچت ہو تو خودکار "10% of Rs. 1,000: Rs. 100" دکھائے گا۔',
      roman_ur: 'Misal: Agar aaj Rs. 200 ki sale par Rs. 50 bachat hui to khud-ba-khud "25% of Rs. 200: Rs. 50" show hoga; agar kal Rs. 1,000 ki sale par Rs. 100 bachay to automatic "10% of Rs. 1,000: Rs. 100" show hoga — koi fix percentage nahi!',
      en: 'Example: If today’s Net Sales are Rs. 200 with Rs. 50 profit, it shows "25% of Rs. 200: Rs. 50". Tomorrow if Net Sales are Rs. 1,000 with Rs. 100 profit, it automatically adjusts to "10% of Rs. 1,000: Rs. 100".'
    },
    actionLabel: {
      ur: 'انوینٹری ڈیش بورڈ کھولیں ←',
      roman_ur: 'Inventory Dashboard Kholein →',
      en: 'Open Inventory Dashboard →'
    }
  },
  {
    id: 'guide_pos',
    moduleId: 'pos',
    actionView: 'pos',
    sidebarLabel: {
      ur: 'نئی سیل (POS کاؤنٹر)',
      roman_ur: 'New Sale (POS Counter)',
      en: 'New Sale (POS Counter)'
    },
    howToQuery: {
      ur: 'نئی سیل (POS کاؤنٹر) کیسے استعمال کریں؟',
      roman_ur: 'New Sale (POS Counter) kaise use karein?',
      en: 'How to use New Sale (POS Counter)?'
    },
    keywords: ['new sale', 'pos counter', 'counter billing', 'billing', 'invoice', 'parchi', 'thermal receipt', 'نئی سیل', 'کاؤنٹر بل', 'پرچی'],
    title: {
      ur: 'نئی سیل (POS کاؤنٹر بلنگ اور پرچی) کا طریقہ',
      roman_ur: 'New Sale (POS Counter Billing & Parchi) Use Karne ka Tareeqa',
      en: 'How to Use New Sale (POS Counter Billing)'
    },
    body: {
      ur: 'POS کاؤنٹر سے گاہکوں کے فوری نقد یا ادھار بل بنائیں، اسٹاک خودکار کم کریں اور تھرمل پرچی پرنٹ یا شیئر کریں۔',
      roman_ur: 'POS Counter se customers ke fori naqad ya udhar bill banayein, stock khud-ba-khud minus karein aur parchi print ya share karein.',
      en: 'Create fast counter bills for cash or credit customers, deduct stock automatically, and print or share receipts.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "New Sale (POS Counter)" کھولیں۔',
        'آئٹمز منتخب کر کے کارٹ (Cart) میں شامل کریں اور تعداد یا ڈسکاؤنٹ سیٹ کریں۔',
        'ادائیگی کا طریقہ (Cash یا Credit/Khata) منتخب کریں اور "Complete Sale" دبائیں۔',
        'بل کی پرچی پرنٹ کریں یا واٹس ایپ پر گاہک کو بھیج دیں — نقد رقم خودکار کیش بک میں شامل ہو جائے گی۔'
      ],
      roman_ur: [
        'Sidebar se "New Sale (POS Counter)" kholein.',
        'Items select kar ke Cart mein add karein aur quantity ya discount darj karein.',
        'Payment mode (Cash ya Customer Udhar) select kar ke "Complete Sale" button dabayein.',
        'Receipt (parchi) print karein ya WhatsApp share karein — cash sale khud-ba-khud Cash Book mein add ho jayegi.'
      ],
      en: [
        'Open "New Sale (POS Counter)" from the Sidebar.',
        'Tap products to add them to the cart and adjust quantities or discount.',
        'Choose Cash or Credit (Khata) payment and tap "Complete Sale".',
        'Print or share the receipt — cash sales automatically update your Daily Cash Book and stock.'
      ]
    },
    example: {
      ur: 'مثال: گاہک نے 2 بوتلیں اور 1 کلو چینی لی (کل Rs. 620) → آئٹمز شامل کر کے Cash منتخب کریں اور پرچی پرنٹ کر لیں۔',
      roman_ur: 'Misal: Customer ne 2 botlein aur 1 kg cheeni li (kul Rs. 620) → Items add kar ke Cash select karein aur foran parchi print kar lein.',
      en: 'Example: Add 2 drinks + 1 kg sugar (total Rs. 620), select Cash, complete the sale, and print the counter receipt.'
    },
    actionLabel: {
      ur: 'POS کاؤنٹر کھولیں ←',
      roman_ur: 'POS Counter Kholein →',
      en: 'Open POS Counter →'
    }
  },
  {
    id: 'guide_monthly_summary',
    moduleId: 'monthly_summary',
    actionView: 'monthly_summary',
    adminOnly: true,
    sidebarLabel: {
      ur: 'ماہانہ کیش اور ٹرینڈز',
      roman_ur: 'Monthly Cash & Trends',
      en: 'Monthly Cash & Trends'
    },
    howToQuery: {
      ur: 'ماہانہ کیش اور ٹرینڈز کیسے استعمال کریں؟',
      roman_ur: 'Monthly Cash & Trends kaise use karein?',
      en: 'How to use Monthly Cash & Trends?'
    },
    keywords: ['monthly cash', 'monthly trends', 'monthly summary', 'trends', 'trend', 'analytics', 'bachat summary', 'ماہانہ کیش', 'ٹرینڈز', 'ماہانہ خلاصہ'],
    title: {
      ur: 'ماہانہ کیش، ٹرینڈز اور بچت (منافع) دیکھنے کا طریقہ',
      roman_ur: 'Monthly Cash, Trends aur Bachat (Munafa) Dekhne ka Tareeqa',
      en: 'How to Use Monthly Cash, Trends & Bachat Analytics'
    },
    body: {
      ur: 'یہ شاپ ایڈمن ڈیش بورڈ پورے مہینے کی کیش آمد، اخراجات، روزانہ گراف اور کل خالص بچت (Total Net Bachat) دکھاتا ہے۔',
      roman_ur: 'Yeh Shop Admin dashboard pooray mahinay ki cash aamad, kharchay, rozana graphs aur kul khalis bachat (Total Net Bachat) dikhata hai.',
      en: 'This Owner-only analytics view shows full-month cash inflows, expenses, daily trend charts, and Total Net Bachat.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "Monthly Cash & Trends" کھولیں اور مطلوبہ مہینہ منتخب کریں۔',
        'روزانہ سیل اور کیش اِن/آؤٹ کے گراف دیکھ کر کاروبار کی رفتار کا جائزہ لیں۔',
        'نیچے بچت سیکشن میں شاپ سیل بچت + ایزی لوڈ کمیشن + والٹ کمیشن کا کل خالص منافع چیک کریں۔'
      ],
      roman_ur: [
        'Sidebar se "Monthly Cash & Trends" kholein aur apna matlooba mahina select karein.',
        'Rozana Cash In vs Cash Out ke bar/line graphs dekh kar sale ka trend samjhein.',
        'Bachat breakdown mein Shop Sale Bachat + EasyLoad Commission + Wallet Commission ka kul munafa check karein.'
      ],
      en: [
        'Open "Monthly Cash & Trends" from the Sidebar and select any month.',
        'Inspect daily Cash In vs Cash Out charts to compare strong and slow days.',
        'Review the Total Net Bachat breakdown combining Shop Sale Bachat, EasyLoad Commission, and Wallet Commission.'
      ]
    },
    example: {
      ur: 'مثال: پچھلے مہینے اور اس مہینے کی کل سیل، اخراجات اور خالص بچت کا موازنہ ایک ہی اسکرین پر کریں۔',
      roman_ur: 'Misal: Pichlay mahinay aur is mahinay ki kul sale, kharchay aur net bachat ka muwazna ek hi screen par karein.',
      en: 'Example: Pick the current month to compare total shop inflows, expenses, and combined Net Bachat in one owner dashboard.'
    },
    actionLabel: {
      ur: 'ماہانہ ٹرینڈز کھولیں ←',
      roman_ur: 'Monthly Trends Kholein →',
      en: 'Open Monthly Cash & Trends →'
    }
  },
  {
    id: 'guide_staff_management',
    moduleId: 'staff_management',
    actionView: 'staff_management',
    adminOnly: true,
    sidebarLabel: {
      ur: 'اسٹاف اور یوزرز',
      roman_ur: 'Staff & Users',
      en: 'Staff & Users'
    },
    howToQuery: {
      ur: 'اسٹاف اور یوزرز کیسے مینج کریں؟',
      roman_ur: 'Staff & Users kaise use aur manage karein?',
      en: 'How to use Staff & Users?'
    },
    keywords: ['staff and users', 'staff & users', 'staff management', 'add staff', 'create staff', 'manage staff', 'staff account', 'اسٹاف', 'ملازم اکاؤنٹ'],
    title: {
      ur: 'اسٹاف اور یوزرز اکاؤنٹ بنانے اور منظم کرنے کا طریقہ',
      roman_ur: 'Staff & Users Account Banane aur Manage Karne ka Tareeqa',
      en: 'How to Manage Staff & User Accounts'
    },
    body: {
      ur: 'شاپ ایڈمن اپنے ملازمین (کیشیئر، مینیجر، سیلز مین) کے لیے الگ لاگ ان اکاؤنٹ بنا سکتا ہے اور ان کی ایکٹیویٹی محفوظ رکھ سکتا ہے۔',
      roman_ur: 'Shop Admin apnay mulazimeen (Cashier, Manager, Salesman) ke liye alag login IDs bana sakta hai aur jab chahay active ya band kar sakta hai.',
      en: 'Shop Admins can create separate login accounts for Cashiers, Managers, and Salesmen and control their access anytime.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "Staff & Users" کھولیں (صرف شاپ ایڈمن کیلئے)۔',
        '"نیا اسٹاف شامل کریں" پر کلک کر کے نام، یوزر نیم، رول (Cashier/Manager/Salesman) اور مضبوط پاس ورڈ سیٹ کریں۔',
        'کسی بھی اسٹاف کو کسی بھی وقت عارضی طور پر بند (Deactivate) یا ایڈٹ کیا جا سکتا ہے۔'
      ],
      roman_ur: [
        'Sidebar se "Staff & Users" kholein (sirf Shop Admin ke liye).',
        '"Add Staff" par click kar ke naam, username, role (Cashier/Manager/Salesman) aur mazboot password set karein.',
        'Aap kisi bhi waqt staff ka role badal sakte hain ya account temporary band kar sakte hain.'
      ],
      en: [
        'Open "Staff & Users" from the Sidebar (Shop Admin only).',
        'Tap "Add Staff", enter their name, username, role (Cashier, Manager, or Salesman), and set a strong password.',
        'Edit roles or deactivate any staff account anytime with immediate effect.'
      ]
    },
    example: {
      ur: 'مثال: کاؤنٹر کے لڑکے کیلئے Cashier رول کا الگ لاگ ان بنائیں تاکہ وہ صرف روزانہ انٹری کرے اور آپ کی پرائیویٹ رپورٹس محفوظ رہیں۔',
      roman_ur: 'Misal: Counter ke cashier ke liye alag Cashier login banayein taake woh sirf rozana entry kare aur aap ki profit reports mehfooz rahein.',
      en: 'Example: Create a Cashier login for your counter staff so they record daily sales while profit analytics stay private to you.'
    },
    actionLabel: {
      ur: 'اسٹاف مینجمنٹ کھولیں ←',
      roman_ur: 'Staff & Users Kholein →',
      en: 'Open Staff & Users →'
    }
  },
  {
    id: 'guide_permissions',
    moduleId: 'permissions',
    actionView: 'permissions',
    adminOnly: true,
    sidebarLabel: {
      ur: 'پرمیشنز (لاک / ان لاک)',
      roman_ur: 'Permissions (Lock/Unlock)',
      en: 'Permissions (Lock/Unlock)'
    },
    howToQuery: {
      ur: 'پرمیشنز (لاک / ان لاک) کیسے استعمال کریں؟',
      roman_ur: 'Permissions (Lock/Unlock) kaise use karein?',
      en: 'How to use Permissions (Lock/Unlock)?'
    },
    keywords: ['permissions', 'permission', 'lock unlock', 'module lock', 'staff lock', 'access control', 'پرمیشنز', 'لاک ان لاک'],
    title: {
      ur: 'پرمیشنز (اسکرین لاک / ان لاک) کنٹرول کرنے کا طریقہ',
      roman_ur: 'Permissions (Module Lock / Unlock) Use Karne ka Tareeqa',
      en: 'How to Use Permissions (Lock / Unlock Modules)'
    },
    body: {
      ur: 'شاپ ایڈمن طے کر سکتا ہے کہ اسٹاف کون سی اسکرین کھول سکے اور کون سے حساس فیچرز (جیسے منافع یا بیک کیش) لاک رہیں۔',
      roman_ur: 'Shop Admin aasani se control kar sakta hai ke staff kaun si screens khol sakay aur kaun se sensitive modules (jaise Profit ya Back Cash) lock rahein.',
      en: 'Shop Admins can lock or unlock individual POS modules per staff role so sensitive screens stay protected.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "Permissions (Lock/Unlock)" کھولیں۔',
        'اسٹاف رول یا صارف منتخب کریں اور جس ماڈیول کو بند یا کھولنا ہو اس کا ٹوگل (Switch) آن/آف کریں۔',
        'تبدیلی محفوظ کریں — لاک شدہ ماڈیولز پر اسٹاف کو تالے کا نشان نظر آئے گا۔'
      ],
      roman_ur: [
        'Sidebar se "Permissions (Lock/Unlock)" screen kholein.',
        'Staff role ya user select karein aur jis module ko allow ya lock karna ho uska toggle ON/OFF karein.',
        'Save karein — lock kiye huay modules staff ke liye foran lock ho jayenge.'
      ],
      en: [
        'Open "Permissions (Lock/Unlock)" from the Sidebar.',
        'Select a staff role or user and toggle access ON or OFF for each POS module.',
        'Save changes — locked modules immediately display a lock badge for staff.'
      ]
    },
    example: {
      ur: 'مثال: کیشیئر کیلئے Back Cash اور Monthly Summary لاک رکھیں جبکہ Daily Cash اور Customer Khata ان لاک کر دیں۔',
      roman_ur: 'Misal: Cashier ke liye Back Cash aur Monthly Summary lock rakhein jabke Daily Cash Book aur Customer Khata unlock kar dein.',
      en: 'Example: Keep Back Cash and Monthly Summary locked for a Cashier while unlocking Daily Cash Book and Customer Ledger.'
    },
    actionLabel: {
      ur: 'پرمیشنز کھولیں ←',
      roman_ur: 'Permissions Kholein →',
      en: 'Open Permissions →'
    }
  },
  {
    id: 'guide_deleted_history',
    moduleId: 'deleted_history',
    actionView: 'deleted_history',
    adminOnly: true,
    sidebarLabel: {
      ur: 'ڈیلیٹ لاگز (ٹریش)',
      roman_ur: 'Deleted Logs (Trash)',
      en: 'Deleted Logs (Trash)'
    },
    howToQuery: {
      ur: 'ڈیلیٹ لاگز (ٹریش) کیسے استعمال کریں؟',
      roman_ur: 'Deleted Logs (Trash) kaise use karein?',
      en: 'How to use Deleted Logs (Trash)?'
    },
    keywords: ['deleted logs', 'deleted history', 'trash', 'recycle bin', 'restore deleted', 'ڈیلیٹ لاگز', 'ٹریش', 'حذف شدہ'],
    title: {
      ur: 'ڈیلیٹ لاگز (ٹریش) سے ریکارڈ چیک اور بحال کرنے کا طریقہ',
      roman_ur: 'Deleted Logs (Trash) Check aur Restore Karne ka Tareeqa',
      en: 'How to Use Deleted Logs (Trash & Restore)'
    },
    body: {
      ur: 'اگر غلطی سے کوئی انٹری یا بل ڈیلیٹ ہو جائے تو وہ سیدھا ٹریش (Deleted Logs) میں محفوظ رہتا ہے جہاں سے ایڈمن اسے چیک یا بحال کر سکتا ہے۔',
      roman_ur: 'Agar ghalti se koi entry ya bill delete ho jaye to woh Trash (Deleted Logs) mein mehfooz rehta hai jahan se Shop Admin usay check ya restore kar sakta hai.',
      en: 'Deleted transactions and bills move to Deleted Logs (Trash) so the Shop Admin can audit who deleted them or restore mistakes.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "Deleted Logs (Trash)" کھولیں۔',
        'ڈیلیٹ شدہ انٹری کی تفصیل، وقت اور ڈیلیٹ کرنے والے صارف کا نام چیک کریں۔',
        'اگر انٹری غلطی سے ڈیلیٹ ہوئی ہو تو "Restore (بحال کریں)" بٹن دبا کر واپس لائیں۔'
      ],
      roman_ur: [
        'Sidebar se "Deleted Logs (Trash)" kholein.',
        'Delete ki gayi entry ki tafseel, waqt aur delete karne walay user ka naam check karein.',
        'Agar entry ghalti se delete hui ho to "Restore" button daba kar foran wapas le aayein.'
      ],
      en: [
        'Open "Deleted Logs (Trash)" from the Sidebar.',
        'Review the deleted entry details, timestamp, and who deleted it.',
        'Tap "Restore" to recover an accidentally deleted record back to its ledger.'
      ]
    },
    example: {
      ur: 'مثال: اگر کسی کیشیئر نے Rs. 2,500 کی کیش انٹری غلطی سے مٹا دی ہو تو ایڈمن Trash سے ایک کلک میں بحال کر سکتا ہے۔',
      roman_ur: 'Misal: Agar kisi cashier ne Rs. 2,500 ki cash entry ghalti se delete kar di ho to Shop Admin Trash se ek click mein restore kar sakta hai.',
      en: 'Example: If a Rs. 2,500 cash entry was deleted by mistake, open Deleted Logs and click Restore to bring it back safely.'
    },
    actionLabel: {
      ur: 'ڈیلیٹ لاگز کھولیں ←',
      roman_ur: 'Deleted Logs Kholein →',
      en: 'Open Deleted Logs →'
    }
  },
  {
    id: 'guide_user_guide',
    moduleId: 'user_guide',
    actionView: 'user_guide',
    sidebarLabel: {
      ur: 'یوزر گائیڈ (ٹریننگ)',
      roman_ur: 'User Guide (Training)',
      en: 'User Guide (Training)'
    },
    howToQuery: {
      ur: 'یوزر گائیڈ (ٹریننگ) کیسے استعمال کریں؟',
      roman_ur: 'User Guide (Training) kaise use karein?',
      en: 'How to use User Guide (Training)?'
    },
    keywords: ['user guide', 'training', 'manual', 'help center', 'tutorials', 'یوزر گائیڈ', 'ٹریننگ'],
    title: {
      ur: 'یوزر گائیڈ (مکمل ٹریننگ سینٹر) استعمال کرنے کا طریقہ',
      roman_ur: 'User Guide (Mukammal Training Center) Use Karne ka Tareeqa',
      en: 'How to Use the User Guide (Training Center)'
    },
    body: {
      ur: 'یوزر گائیڈ میں NH POS Shop کے ہر ماڈیول کی تفصیلی تربیت، پہلے دن کی چیک لسٹ اور اردو/انگلش میں عملی مثالیں موجود ہیں۔',
      roman_ur: 'User Guide mein NH POS Shop ke har module ki tafseeli training, Day-1 setup checklist aur Urdu/English mein amali misalein maujood hain.',
      en: 'The built-in User Guide provides detailed chapters, a Day-1 shop setup checklist, and bilingual training for every module.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "User Guide (ٹریننگ)" کھولیں۔',
        'اوپر سے اپنی زبان (اردو یا انگلش) اور کیٹیگری (جیسے کریانہ، جاز کیش یا کھاتہ) منتخب کریں۔',
        'کسی بھی باب (Chapter) پر کلک کر کے مرحلہ وار رہنمائی پڑھیں یا سیدھا متعلقہ اسکرین کھولیں۔'
      ],
      roman_ur: [
        'Sidebar se "User Guide (Training)" kholein.',
        'Upar se apni zaban aur section (jaise Daily Ops, Khata, EasyLoad ya Stock) select karein.',
        'Kisi bhi chapter par click kar ke step-by-step guide parhein ya direct us module ko open karein.'
      ],
      en: [
        'Open "User Guide (Training)" from the Sidebar.',
        'Switch language or filter by topic group (Daily Ops, Khata, JazzCash & Load, Stock, Reports).',
        'Open any chapter to read full instructions, FAQs, and jump straight to the feature.'
      ]
    },
    example: {
      ur: 'مثال: نئے ملازم کو دکان پر رکھنے کے بعد "Day-1 Setup Checklist" اور "Role Guides" دکھا کر 10 منٹ میں ٹریننگ دیں۔',
      roman_ur: 'Misal: Naye staff ko "Day-1 Setup Checklist" aur "Role Guides" dikha kar 10 minute mein poora POS sikhayein.',
      en: 'Example: Walk new staff through the Day-1 Setup Checklist and Role Guides to train them in minutes.'
    },
    actionLabel: {
      ur: 'یوزر گائیڈ کھولیں ←',
      roman_ur: 'User Guide Kholein →',
      en: 'Open User Guide →'
    }
  }
];

export const SIDEBAR_HOWTO_ORDER: string[] = [
  'onboarding_start',
  'guide_dashboard',
  'guide_inventory_dashboard',
  'guide_cash_book',
  'guide_back_cash',
  'guide_expenses',
  'guide_easyload',
  'guide_bottle_stock',
  'guide_items_price',
  'guide_wholesaler',
  'guide_customer_khata',
  'guide_pos',
  'guide_monthly_summary',
  'guide_reports',
  'guide_google_drive_vault',
  'guide_reminders',
  'guide_staff_management',
  'guide_permissions',
  'guide_deleted_history',
  'guide_user_guide'
];

export function getWorkflowGuideById(id: string): WorkflowGuideEntry | undefined {
  if (id === GUIDED_ONBOARDING_PLAYBOOK.id) {
    return GUIDED_ONBOARDING_PLAYBOOK;
  }
  return WORKFLOW_GUIDES.find(g => g.id === id);
}

/**
 * Scores all workflow guides by keyword specificity so multi-word module names
 * (e.g. "shop cash", "easy load ledger", "wholesaler ledger", "back cash")
 * always win over generic single-word overlaps or generic app onboarding.
 */
export function findBestWorkflowGuide(
  normalizedQuery: string,
  rawQuery: string
): WorkflowGuideEntry | undefined {
  const qNorm = normalizedQuery.toLowerCase();
  const qRaw = rawQuery.toLowerCase();
  let best: WorkflowGuideEntry | undefined;
  let bestScore = 0;

  for (const wf of WORKFLOW_GUIDES) {
    let score = 0;
    for (const kw of wf.keywords) {
      const k = kw.toLowerCase();
      if (qNorm.includes(k) || qRaw.includes(k)) {
        // Longer multi-word phrases get significantly higher weight
        score += k.length + (k.includes(' ') ? 12 : 0);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = wf;
    }
  }
  return bestScore > 0 ? best : undefined;
}

/* -------------------------------------------------------------------------- */
/* 5. Translation Query Parser & Lookup                                       */
/* -------------------------------------------------------------------------- */

export interface TranslationMatchResult {
  matched: boolean;
  entry?: RetailGlossaryEntry;
  extractedPhrase?: string;
  targetLang?: AssistantLangMode;
}

export function detectTranslationIntent(
  rawQuery: string,
  normalizedQuery: string
): TranslationMatchResult {
  const isTranslateAsk =
    /\b(translate|translation|tarjuma|tarjama|meaning|means|mean|matlab|urdu\s+mein\s+kya|english\s+mein\s+kya|roman\s+urdu\s+mein|kya\s+kehte)\b|ترجمہ|مطلب|معنی|اردو\s*میں\s*کیا|انگلش\s*میں\s*کیا/i.test(
      `${rawQuery} ${normalizedQuery}`
    );

  if (!isTranslateAsk) return { matched: false };

  let targetLang: AssistantLangMode | undefined;
  if (/\b(to\s+english|in\s+english|english\s+mein|english\s+meaning)\b|انگلش\s*میں|انگریزی\s*میں/i.test(rawQuery)) {
    targetLang = 'en';
  } else if (/\b(roman\s+urdu)\b|رومن\s*اردو/i.test(rawQuery)) {
    targetLang = 'roman_ur';
  } else if (/\b(to\s+urdu|in\s+urdu|urdu\s+mein|urdu\s+meaning|urdu\s+tarjuma)\b|اردو\s*میں/i.test(rawQuery)) {
    targetLang = 'ur';
  }

  const combined = `${rawQuery.toLowerCase()} ${normalizedQuery.toLowerCase()}`;

  let bestEntry: RetailGlossaryEntry | undefined;
  let bestAliasLen = 0;

  for (const entry of RETAIL_GLOSSARY) {
    for (const alias of entry.aliases) {
      const a = alias.toLowerCase();
      if (combined.includes(a) && a.length > bestAliasLen) {
        bestEntry = entry;
        bestAliasLen = a.length;
      }
    }
  }

  const cleanedPhrase = rawQuery
    .replace(
      /\b(translate|translation|tarjuma|tarjama|meaning|of|what|does|mean|to|in|into|urdu|roman|english|mein|kya|kehte|hain|ka|ki|matlab|batao|batayein|please|this|karo|karein)\b|ترجمہ|مطلب|معنی|اردو|انگلش|انگریزی|میں|کیا|کہتے|ہیں|کا|کی|بتائیں|کریں/gi,
      ' '
    )
    .replace(/[?"'.,:!-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    matched: true,
    entry: bestEntry,
    extractedPhrase: cleanedPhrase,
    targetLang
  };
}

/* -------------------------------------------------------------------------- */
/* 6. Background Version-Synced Knowledge Cache (localStorage + IndexedDB)    */
/* -------------------------------------------------------------------------- */

let cacheSyncedOnce = false;

export function syncAssistantKnowledgeCache(): void {
  if (cacheSyncedOnce || typeof window === 'undefined') return;
  cacheSyncedOnce = true;

  const payload = {
    version: ASSISTANT_KB_VERSION,
    updatedAt: Date.now(),
    glossaryCount: RETAIL_GLOSSARY.length,
    workflowsCount: WORKFLOW_GUIDES.length
  };

  try {
    const existingRaw = window.localStorage.getItem(KB_STORAGE_KEY);
    const existing = existingRaw ? JSON.parse(existingRaw) : null;
    if (!existing || existing.version !== ASSISTANT_KB_VERSION) {
      window.localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // Ignore restricted storage modes
  }

  try {
    if (typeof indexedDB !== 'undefined') {
      const req = indexedDB.open(KB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(KB_IDB_STORE)) {
          db.createObjectStore(KB_IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(KB_IDB_STORE, 'readwrite');
          const store = tx.objectStore(KB_IDB_STORE);
          store.put({
            id: 'kb_snapshot',
            version: ASSISTANT_KB_VERSION,
            glossary: RETAIL_GLOSSARY,
            workflows: WORKFLOW_GUIDES,
            syncedAt: Date.now()
          });
          tx.oncomplete = () => db.close();
          tx.onerror = () => db.close();
        } catch {
          // Non-critical cache failure
        }
      };
    }
  } catch {
    // IndexedDB unavailable in some restricted frames
  }
}
