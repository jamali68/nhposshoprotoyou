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

export const ASSISTANT_KB_VERSION = '2.1.0';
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
  expences: 'expenses',
  expence: 'expense',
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
  'backcash', 'backup', 'dashboard'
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
    keywords: ['khata', 'customer', 'udhar', 'wasooli', 'credit', 'gahak', 'کھاتہ', 'کسٹمر', 'ادھار'],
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
    keywords: ['cash book', 'daily cash', 'galla', 'opening', 'closing', 'sale', 'کیش بک', 'گلہ', 'سیل'],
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
    keywords: ['easyload', 'jazzcash', 'easypaisa', 'load', 'commission', 'sim', 'ایزی لوڈ', 'جاز کیش', 'ایزی پیسہ', 'کمیشن'],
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
    keywords: ['wholesaler', 'dealer', 'supplier', 'agency', 'payable', 'ہول سیلر', 'ڈیلر', 'سپلائر'],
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
    keywords: ['expense', 'expenses', 'kharcha', 'kharchay', 'spending', 'اخراجات', 'خرچہ'],
    title: {
      ur: 'دکان کے اخراجات (خرچہ) درج کرنے کا طریقہ',
      roman_ur: 'Dukan ke Akhrajat (Kharcha) Darj Karne ka Tareeqa',
      en: 'How to Record Shop Expenses'
    },
    body: {
      ur: 'شاپ کیش اور بیک کیش کے تمام اخراجات الگ الگ کیٹیگری کے ساتھ ریکارڈ کریں تاکہ ماہانہ بچت بالکل درست نکلے۔',
      roman_ur: 'Shop Cash aur Back Cash ke tamam kharchay category ke sath record karein taake mahana bachat bilkul durust niklay.',
      en: 'Record Shop Cash and Back Cash expenses cleanly so your daily balance and monthly net savings stay exact.'
    },
    steps: {
      ur: [
        '"اخراجات" (Expenses) اسکرین کھولیں۔',
        'کیٹیگری (مثلاً بجلی بل، کرایہ، چائے، مرمت) اور رقم منتخب کریں۔',
        'واضح کریں کہ رقم دکان کے گلے (Shop Cash) سے نکلی یا بیک کیش (Back Cash) سے۔',
        'محفوظ کریں — اخراجات خودکار طور پر رپورٹس اور کلوزنگ بیلنس میں شامل ہو جائیں گے۔'
      ],
      roman_ur: [
        '"Expenses" screen kholein.',
        'Category (jaise Bijli Bill, Kiraya, Chai, Mazdoori) aur raqam darj karein.',
        'Select karein ke paise Shop Cash (Galla) se niklay ya Back Cash se.',
        'Save karein — kharcha khud-ba-khud Reports aur Closing Balance mein adjust ho jayega.'
      ],
      en: [
        'Open the "Expenses" screen.',
        'Enter the expense title/category (e.g., Electricity, Rent, Tea, Transport) and amount.',
        'Choose whether it was paid from Shop Cash (Galla) or Back Cash.',
        'Save — it automatically deducts from your cash balance and updates Reports.'
      ]
    },
    example: {
      ur: 'مثال: دکان کے بجلی بل کے Rs. 4,500 گلے سے ادا کیے → Expenses میں Shop Cash منتخب کر کے Rs. 4,500 درج کریں۔',
      roman_ur: 'Misal: Dukan ke bijli bill ke Rs. 4,500 gallay se ada kiye → Expenses mein Shop Cash select kar ke Rs. 4,500 darj karein.',
      en: 'Example: Paid Rs. 4,500 for shop electricity from the drawer → Open Expenses, pick Shop Cash, and log Rs. 4,500.'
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
    keywords: ['back cash', 'safe cash', 'owner reserve', 'بیک کیش', 'محفوظ کیش'],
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
    keywords: ['bottle', 'stock', 'crate', 'inventory', 'maal', 'بوتل', 'اسٹاک', 'کریٹ'],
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
    keywords: ['price list', 'rate list', 'item price', 'salesman price', 'پرائس لسٹ', 'ریٹ لسٹ', 'قیمت'],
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
    keywords: ['report', 'reports', 'pdf', 'print', 'download', 'audit', 'رپورٹ', 'رپورٹس', 'پرنٹ'],
    title: {
      ur: 'رپورٹس نکالنے اور PDF ڈاؤن لوڈ کرنے کا طریقہ',
      roman_ur: 'Reports Nikalne aur PDF / Print Karne ka Tareeqa',
      en: 'How to Generate & Export Shop Reports (PDF / Print)'
    },
    body: {
      ur: 'رپورٹس سینٹر سے کیش بک، کھاتہ، اخراجات، ایزی لوڈ اور آڈٹ کی مکمل رپورٹس تاریخ کے حساب سے نکالیں۔',
      roman_ur: 'Reports Center se Cash Book, Khata, Expenses, EasyLoad aur Audit ki mukammal reports tareekh ke hisab se nikalein.',
      en: 'Generate date-filtered reports for Cash Book, Khata, Expenses, EasyLoad, and Operations Audit with PDF/Print export.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "رپورٹس" (Reports) سیکشن کھولیں۔',
        'اوپر سے اپنی مطلوبہ تاریخ (From Date تا To Date) اور رپورٹ کی قسم منتخب کریں۔',
        '"Export PDF" یا "Print" بٹن دبا کر صاف ستھری رپورٹ محفوظ یا پرنٹ کریں۔'
      ],
      roman_ur: [
        'Sidebar se "Reports" section kholein.',
        'Upar se apni matlooba tareekh (From Date se To Date) aur report tab select karein.',
        '"Export PDF" ya "Print" button daba kar report download ya print kar lein.'
      ],
      en: [
        'Open the "Reports" center from the Sidebar.',
        'Select your date range (From Date – To Date) and pick the module tab.',
        'Click "Export PDF" or "Print" to download or print a clean statement.'
      ]
    },
    example: {
      ur: 'مثال: پورے مہینے کی اخراجات یا ایزی لوڈ خریداری رپورٹ ایک کلک پر PDF میں ڈاؤن لوڈ کریں۔',
      roman_ur: 'Misal: Pooray mahinay ki Expenses ya EasyLoad Purchase report ek click par PDF mein download karein.',
      en: 'Example: Filter by the current month and export your Expense or EasyLoad Purchase report to PDF.'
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
    keywords: ['backup', 'google drive', 'vault', 'restore', 'cloud backup', 'بیک اپ', 'گوگل ڈرائیو'],
    title: {
      ur: 'گوگل ڈرائیو والٹ اور ڈیٹا بیک اپ کا طریقہ',
      roman_ur: 'Google Drive Vault aur Data Backup Lene ka Tareeqa',
      en: 'How to Back Up & Restore Data with Google Drive Vault'
    },
    body: {
      ur: 'اپنی دکان کا مکمل ریکارڈ انکرپٹڈ بیک اپ کی صورت میں اپنی ذاتی گوگل ڈرائیو یا فائل میں محفوظ رکھیں۔',
      roman_ur: 'Apni dukan ka mukammal record encrypted backup ki soorat mein apni Google Drive ya file mein mehfooz rakhein.',
      en: 'Keep your shop records safe by creating encrypted backups to your Google Drive or local backup files.'
    },
    steps: {
      ur: [
        'سائیڈ بار سے "Google Drive Vault" اسکرین کھولیں۔',
        'اپنا گوگل اکاؤنٹ کنیکٹ کریں یا لوکل بیک اپ آپشن استعمال کریں۔',
        '"Backup Now" دبا کر اپنی دکان کا تازہ ترین ڈیٹا محفوظ کر لیں۔'
      ],
      roman_ur: [
        'Sidebar se "Google Drive Vault" screen kholein.',
        'Apna Google account connect karein ya local backup file download karein.',
        '"Backup Now" par click kar ke apni dukan ka taza tareen data mehfooz kar lein.'
      ],
      en: [
        'Open "Google Drive Vault" from the Sidebar.',
        'Connect your Google account or use the local backup export option.',
        'Tap "Backup Now" to save an encrypted snapshot of your shop data.'
      ]
    },
    example: {
      ur: 'مثال: روزانہ شام کو دکان بند کرتے وقت ایک کلک سے گوگل ڈرائیو بیک اپ اپ ڈیٹ کر لیں۔',
      roman_ur: 'Misal: Rozana shaam ko dukan band karte waqt ek click se Google Drive backup update kar lein.',
      en: 'Example: Tap Backup Now at closing time each evening so your latest ledger is always backed up.'
    },
    actionLabel: {
      ur: 'گوگل ڈرائیو والٹ کھولیں ←',
      roman_ur: 'Google Drive Vault Kholein →',
      en: 'Open Google Drive Vault →'
    }
  }
];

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
