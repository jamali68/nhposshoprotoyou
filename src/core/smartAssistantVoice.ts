/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AssistantLangMode } from './smartAssistantDictionary';

export type VoiceLangCode = 'ur-PK' | 'en-PK' | 'en-US';

export type MicPermissionResult =
  | 'granted'
  | 'denied'
  | 'no_device'
  | 'insecure'
  | 'unsupported';

export type VoiceErrorCode =
  | 'not-allowed'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'language-not-supported'
  | 'unsupported'
  | 'aborted'
  | 'unknown';

const VOICE_LANG_STORAGE_KEY = 'nh_smart_bot_voice_lang_v1';
const VOICE_AUTOSEND_STORAGE_KEY = 'nh_smart_bot_voice_autosend_v1';
const VOICE_MIC_PERMISSION_KEY = 'nh_smart_bot_mic_perm_v1';

let cachedMicPermissionState: PermissionState | 'unknown' = 'unknown';
let micPermissionWatcherAttached = false;
const speechAvailabilityCache = new Map<VoiceLangCode, boolean>();

export function getSavedMicPermissionState(): 'granted' | 'denied' | 'unknown' {
  if (cachedMicPermissionState === 'granted') return 'granted';
  if (cachedMicPermissionState === 'denied') return 'denied';
  try {
    const saved = window.localStorage.getItem(VOICE_MIC_PERMISSION_KEY);
    if (saved === 'granted' || saved === 'denied') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'unknown';
}

export function markMicrophonePermissionResult(state: 'granted' | 'denied'): void {
  cachedMicPermissionState = state;
  try {
    window.localStorage.setItem(VOICE_MIC_PERMISSION_KEY, state);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Passively reads browser microphone permission status (never triggers a popup)
 * and keeps the cached/local state synced if the user toggles browser Site Settings.
 */
export async function initMicrophonePermissionMonitor(): Promise<PermissionState | 'unknown'> {
  if (typeof window === 'undefined') return 'unknown';
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      cachedMicPermissionState = status.state;
      if (status.state === 'granted' || status.state === 'denied') {
        markMicrophonePermissionResult(status.state);
      }
      if (!micPermissionWatcherAttached) {
        micPermissionWatcherAttached = true;
        status.onchange = () => {
          cachedMicPermissionState = status.state;
          if (status.state === 'granted' || status.state === 'denied') {
            markMicrophonePermissionResult(status.state);
          } else {
            try {
              window.localStorage.removeItem(VOICE_MIC_PERMISSION_KEY);
            } catch {
              // Ignore storage errors
            }
          }
        };
      }
      return status.state;
    }
  } catch {
    // Some Android WebViews / Safari throw on permissions.query('microphone')
  }
  return cachedMicPermissionState;
}

/**
 * Silently pre-warms permission state & Chrome on-device speech availability
 * when the chat opens (no popup), so tapping Mic invokes rec.start() synchronously.
 */
export async function prewarmSpeechRecognitionSupport(
  langs: VoiceLangCode[] = ['ur-PK', 'en-PK', 'en-US']
): Promise<void> {
  if (typeof window === 'undefined') return;
  await initMicrophonePermissionMonitor();
  const SpeechRecCtor = getSpeechRecognitionCtor();
  if (!SpeechRecCtor || typeof SpeechRecCtor.available !== 'function') return;
  for (const lang of langs) {
    if (speechAvailabilityCache.has(lang)) continue;
    try {
      const availability = await SpeechRecCtor.available({
        langs: [lang],
        processLocally: true
      });
      speechAvailabilityCache.set(lang, availability === 'available');
    } catch {
      speechAvailabilityCache.set(lang, false);
    }
  }
}

export function getSavedVoiceLang(botLang: AssistantLangMode): VoiceLangCode {
  try {
    const saved = window.localStorage.getItem(VOICE_LANG_STORAGE_KEY);
    if (saved === 'ur-PK' || saved === 'en-PK' || saved === 'en-US') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return botLang === 'en' ? 'en-US' : 'ur-PK';
}

export function saveVoiceLang(code: VoiceLangCode): void {
  try {
    window.localStorage.setItem(VOICE_LANG_STORAGE_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedVoiceAutoSend(): boolean {
  try {
    return window.localStorage.getItem(VOICE_AUTOSEND_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveVoiceAutoSend(enabled: boolean): void {
  try {
    window.localStorage.setItem(VOICE_AUTOSEND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function getSpeechRecognitionCtor(): any | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isWebSpeechSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

/**
 * Checks security context, Web Speech support, and read-only permission status
 * WITHOUT calling getUserMedia() pre-emptively — preventing duplicate permission popups
 * on Android Chrome/WebViews and ensuring SpeechRecognition prompts only once per device.
 */
export async function ensureMicrophonePermission(): Promise<MicPermissionResult> {
  if (typeof window === 'undefined') return 'unsupported';

  if (!window.isSecureContext) {
    return 'insecure';
  }

  if (!isWebSpeechSupported()) {
    return 'unsupported';
  }

  const permState = await initMicrophonePermissionMonitor();
  if (permState === 'denied') {
    return 'denied';
  }
  if (permState === 'granted') {
    return 'granted';
  }

  // If browser doesn't expose permissions.query or state is 'prompt', let SpeechRecognition.start()
  // request the single native OS/browser permission directly without a separate getUserMedia() prompt.
  return 'granted';
}

export function getLocalizedVoiceError(
  code: VoiceErrorCode,
  langMode: AssistantLangMode,
  attemptedLang?: VoiceLangCode
): string {
  const isUr = langMode === 'ur';
  const isRoman = langMode === 'roman_ur';

  switch (code) {
    case 'not-allowed':
      return isUr
        ? 'مائیک کی اجازت بند ہے۔ براؤزر ایڈریس بار میں Lock آئیکن سے Microphone Allow کریں (اور پوپ اپ پر "While using the site" منتخب کریں تاکہ بار بار نہ پوچھے)۔'
        : isRoman
        ? 'Mic permission block hai. Browser address bar mein Lock icon se Microphone "Allow" karein (aur popup aaye to "While using the site" chunein taake dubara na pooche).'
        : 'Microphone permission is blocked. Allow Microphone in browser site settings (choose "While using the site" so it only asks once).';
    case 'no-speech':
      return isUr
        ? 'آواز سنائی نہیں دی — مائیک کے قریب دوبارہ بولیں۔'
        : isRoman
        ? 'Awaz sunai nahi di — mic ke qareeb saaf bolein aur dobara koshish karein.'
        : 'No speech detected — please speak clearly near your microphone and try again.';
    case 'audio-capture':
      return isUr
        ? 'مائیکروفون ڈیوائس نہیں ملی۔ چیک کریں کہ کوئی اور ایپ مائیک استعمال تو نہیں کر رہی۔'
        : isRoman
        ? 'Microphone detect nahi hua — check karein ke kisi aur app mein mic open to nahi.'
        : 'No microphone hardware was detected or it is busy in another app.';
    case 'network':
      return isUr
        ? `آف لائن/نیٹ ورک مسئلہ (${attemptedLang || 'ur-PK'})۔ Google Offline Speech Pack انسٹال کریں یا فون کی بورڈ (Gboard) کا مائیک استعمال کریں۔`
        : isRoman
        ? `Google voice server/offline pack connect nahi ho saka (${attemptedLang || 'ur-PK'}). Internet on karein, en-PK try karein, ya phone keyboard (Gboard) ka Mic button use karein — woh 100% offline likhta hai!`
        : `Voice recognition network/offline pack unavailable for ${attemptedLang || 'ur-PK'}. Try en-PK or use your phone keyboard's offline voice mic.`;
    case 'language-not-supported':
      return isUr
        ? 'یہ زبان اس ڈیوائس پر سپورٹڈ نہیں — en-PK یا en-US منتخب کریں۔'
        : isRoman
        ? 'Is device par yeh voice language pack install nahi — en-PK ya en-US select kar ke bolein.'
        : 'Selected voice language is not available on this device. Try en-PK or en-US.';
    case 'unsupported':
      return isUr
        ? 'اس براؤزر میں ڈائریکٹ وائس سپورٹ نہیں — نیچے کی بورڈ مائیک بٹن دبائیں۔'
        : isRoman
        ? 'Is browser mein direct Web Voice API support nahi (Chrome/Edge best hai). Keyboard open kar ke phone ka Gboard Mic use karein!'
        : 'Direct browser speech recognition is unavailable here. Use Chrome/Edge or tap the keyboard mic on your phone.';
    default:
      return isUr
        ? 'وائس ریکارڈنگ شروع نہیں ہو سکی — دوبارہ کوشش کریں۔'
        : isRoman
        ? 'Voice sunne mein masla aaya — dobara Mic button dabayein ya keyboard se type karein.'
        : 'Could not capture voice input. Please try again.';
  }
}

export function hasUrduScriptText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Cleans Web Speech API transcripts:
 * - Normalizes whitespace
 * - Removes immediate consecutive repeated words/phrases caused by Android Chrome continuous mode
 */
export function cleanVoiceTranscript(raw: string): string {
  const normalized = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';

  const tokens = normalized.split(' ');
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (out.length > 0 && out[out.length - 1].toLowerCase() === tok.toLowerCase()) {
      continue;
    }
    out.push(tok);
  }

  // Also collapse immediate repeated 2..4-word phrases (e.g., "aaj ka khulasa aaj ka khulasa")
  let collapsed = out;
  for (let span = 4; span >= 2; span -= 1) {
    const next: string[] = [];
    let idx = 0;
    while (idx < collapsed.length) {
      if (idx + span * 2 <= collapsed.length) {
        const first = collapsed.slice(idx, idx + span).join(' ').toLowerCase();
        const second = collapsed.slice(idx + span, idx + span * 2).join(' ').toLowerCase();
        if (first === second) {
          next.push(...collapsed.slice(idx, idx + span));
          idx += span * 2;
          continue;
        }
      }
      next.push(collapsed[idx]);
      idx += 1;
    }
    collapsed = next;
  }

  return collapsed.join(' ').trim();
}

const URDU_PHRASE_ROMAN_MAP: Array<[string, string]> = [
  ['السلام علیکم', 'assalam o alaikum'],
  ['وعلیکم السلام', 'walaikum assalam'],
  ['کیش بک', 'cash book'],
  ['بیک کیش', 'back cash'],
  ['ایزی لوڈ', 'easyload'],
  ['جاز کیش', 'jazzcash'],
  ['ایزی پیسہ', 'easypaisa'],
  ['ہول سیلر', 'wholesaler'],
  ['سپر ایڈمن', 'super admin'],
  ['شاپ ایڈمن', 'shop admin'],
  ['واٹس ایپ', 'whatsapp'],
  ['پی ڈی ایف', 'pdf'],
  ['اسٹاک ٹرانسفر', 'stock transfer'],
  ['کسٹمر کھاتہ', 'customer khata'],
  ['ہول سیلر کھاتہ', 'wholesaler khata'],
  ['یوزر گائیڈ', 'user guide']
];

const URDU_WORD_ROMAN_MAP: Record<string, string> = {
  // Greetings & polite phrases
  'ہیلو': 'hello',
  'ہیللو': 'hello',
  'ہائے': 'hi',
  'السلام': 'assalam',
  'اسلام': 'assalam',
  'علیکم': 'alaikum',
  'وعلیکم': 'walaikum',
  'سلام': 'salam',
  'شکریہ': 'shukriya',
  'مہربانی': 'meherbani',
  'براہ': 'barah',
  'کرم': 'karam',
  'خوش': 'khush',
  'آمدید': 'aamdeed',
  'معذرت': 'maazrat',
  'جی': 'ji',
  'ہاں': 'haan',
  'نہیں': 'nahi',
  'نا': 'na',
  'مت': 'mat',
  'ٹھیک': 'theek',
  'اچھا': 'acha',
  'اچھی': 'achi',
  'اچھے': 'ache',
  'بہت': 'bohat',
  'بالکل': 'bilkul',
  'زبردست': 'zabardast',

  // Pronouns & common grammar
  'آپ': 'aap',
  'اپ': 'aap',
  'آپکا': 'aapka',
  'اپکا': 'aapka',
  'آپکی': 'aapki',
  'اپکی': 'aapki',
  'آپکے': 'aapke',
  'اپکے': 'aapke',
  'آپکو': 'aapko',
  'اپکو': 'aapko',
  'تم': 'tum',
  'تمہارا': 'tumhara',
  'تمھارا': 'tumhara',
  'تمہاری': 'tumhari',
  'تمہارے': 'tumhare',
  'میں': 'main',
  'میرا': 'mera',
  'میری': 'meri',
  'میرے': 'mere',
  'مجھے': 'mujhe',
  'مجھ': 'mujh',
  'ہم': 'hum',
  'ہمارا': 'humara',
  'ہماری': 'humari',
  'ہمارے': 'humare',
  'ہمیں': 'humein',
  'یہ': 'yeh',
  'وہ': 'woh',
  'اس': 'is',
  'اسے': 'use',
  'اسکا': 'iska',
  'اسکی': 'iski',
  'اسکے': 'iske',
  'اسکو': 'isko',
  'ان': 'in',
  'انکا': 'inka',
  'انکی': 'inki',
  'انکے': 'inke',
  'انکو': 'inko',
  'جو': 'jo',
  'جب': 'jab',
  'تب': 'tab',
  'اب': 'ab',
  'ابھی': 'abhi',
  'پھر': 'phir',
  'اور': 'aur',
  'یا': 'ya',
  'اگر': 'agar',
  'مگر': 'magar',
  'لیکن': 'lekin',
  'کیونکہ': 'kyunke',
  'تاکہ': 'taake',
  'کا': 'ka',
  'کے': 'ke',
  'کی': 'ki',
  'کو': 'ko',
  'سے': 'se',
  'پر': 'par',
  'تک': 'tak',
  'ساتھ': 'sath',
  'بعد': 'baad',
  'پہلے': 'pehle',
  'اندر': 'andar',
  'باہر': 'bahar',
  'اوپر': 'oopar',
  'نیچے': 'neeche',
  'پاس': 'paas',
  'بھی': 'bhi',
  'ہی': 'hi',
  'تو': 'to',
  'صرف': 'sirf',
  'سب': 'sab',
  'کچھ': 'kuch',
  'کوئی': 'koi',
  'ہر': 'har',

  // Questions & verbs
  'کیا': 'kya',
  'کیسا': 'kaisa',
  'کیسے': 'kaise',
  'کیسی': 'kaisi',
  'حال': 'haal',
  'کون': 'kaun',
  'کب': 'kab',
  'کہاں': 'kahan',
  'کتنا': 'kitna',
  'کتنے': 'kitne',
  'کتنی': 'kitni',
  'کیوں': 'kyun',
  'کس': 'kis',
  'ہے': 'hai',
  'ہیں': 'hain',
  'ہو': 'ho',
  'ہوں': 'hoon',
  'تھا': 'tha',
  'تھے': 'the',
  'تھی': 'thi',
  'گا': 'ga',
  'گے': 'ge',
  'گی': 'gi',
  'ہوا': 'hua',
  'ہوئی': 'hui',
  'ہوئے': 'huye',
  'ہوتا': 'hota',
  'ہوتی': 'hoti',
  'ہوتے': 'hote',
  'ہونا': 'hona',
  'ہوگا': 'hoga',
  'کر': 'kar',
  'کریں': 'karein',
  'کرو': 'karo',
  'کرنا': 'karna',
  'کرنی': 'karni',
  'کرنے': 'karne',
  'کرتا': 'karta',
  'کرتی': 'karti',
  'کرتے': 'karte',
  'کیاہے': 'kya hai',
  'کیے': 'kiye',
  'رہا': 'raha',
  'رہی': 'rahi',
  'رہے': 'rahe',
  'سکتا': 'sakta',
  'سکتی': 'sakti',
  'سکتے': 'sakte',
  'چاہیے': 'chahiye',
  'چاہتا': 'chahta',
  'چاہتے': 'chahte',
  'بتا': 'bata',
  'بتائیں': 'batayein',
  'بتاؤ': 'batao',
  'بتانا': 'batana',
  'بتایا': 'bataya',
  'دکھا': 'dikha',
  'دکھائیں': 'dikhayein',
  'دکھاؤ': 'dikhao',
  'دکھانا': 'dikhana',
  'کھول': 'khol',
  'کھولیں': 'kholein',
  'کھولو': 'kholo',
  'بند': 'band',
  'چیک': 'check',
  'بھیج': 'bhej',
  'بھیجیں': 'bhejein',
  'لکھ': 'likh',
  'لکھیں': 'likhein',
  'سمجھ': 'samajh',
  'سمجھائیں': 'samjhayein',
  'پوچھ': 'pooch',
  'پوچھیں': 'poochein',
  'پوچھنا': 'poochna',
  'چل': 'chal',
  'چلا': 'chala',
  'آیا': 'aaya',
  'آئی': 'aayi',
  'آئے': 'aaye',
  'گیا': 'gaya',
  'گئی': 'gayi',
  'گئے': 'gaye',
  'دے': 'de',
  'دیں': 'dein',
  'دو': 'do',
  'دیا': 'diya',
  'دینے': 'dene',
  'دینا': 'dena',
  'لے': 'le',
  'لیں': 'lein',
  'لو': 'lo',
  'لیا': 'liya',
  'لیے': 'liye',
  'لینا': 'lena',
  'لینے': 'lene',
  'ملا': 'mila',
  'ملے': 'mile',
  'ملتا': 'milta',

  // Time & dates
  'آج': 'aaj',
  'اج': 'aaj',
  'کل': 'kal',
  'پرسوں': 'parson',
  'صبح': 'subah',
  'دوپہر': 'dopahar',
  'شام': 'shaam',
  'رات': 'raat',
  'دن': 'din',
  'دنوں': 'dino',
  'ہفتہ': 'hafta',
  'ہفتے': 'hafte',
  'مہینہ': 'mahina',
  'مہینے': 'mahine',
  'ماہ': 'mah',
  'سال': 'saal',
  'وقت': 'waqt',
  'تاریخ': 'tareekh',

  // POS & Retail vocabulary
  'سیل': 'sale',
  'فروخت': 'farokht',
  'خرید': 'khareed',
  'خریداری': 'khareedari',
  'نقد': 'naqd',
  'کیش': 'cash',
  'گلہ': 'galla',
  'گلے': 'galle',
  'بینک': 'bank',
  'کھاتہ': 'khata',
  'کھاتے': 'khate',
  'کھاتوں': 'khato',
  'ادھار': 'udhar',
  'قرض': 'qarz',
  'بقایا': 'baqaya',
  'باقی': 'baqi',
  'کسٹمر': 'customer',
  'کسٹمرز': 'customers',
  'گاہک': 'gahak',
  'ہولسیلر': 'wholesaler',
  'ڈیلر': 'dealer',
  'سپلائر': 'supplier',
  'وصول': 'wasool',
  'وصولی': 'wasooli',
  'ادائیگی': 'adaiygi',
  'پیمنٹ': 'payment',
  'رقم': 'raqam',
  'پیسے': 'paise',
  'روپے': 'rupay',
  'خرچہ': 'kharcha',
  'خرچے': 'kharche',
  'اخراجات': 'ikhrajat',
  'بجلی': 'bijli',
  'کرایہ': 'kiraya',
  'چائے': 'chai',
  'پانی': 'pani',
  'بل': 'bill',
  'بلز': 'bills',
  'اسٹاک': 'stock',
  'سٹاک': 'stock',
  'مال': 'maal',
  'بوتل': 'bottle',
  'بوتلیں': 'botlein',
  'کریٹ': 'crate',
  'پیک': 'pack',
  'آئٹم': 'item',
  'آئٹمز': 'items',
  'ریٹ': 'rate',
  'قیمت': 'qeemat',
  'منافع': 'munafa',
  'بچت': 'bachat',
  'نقصان': 'nuqsan',
  'ایزیلوڈ': 'easyload',
  'جازکیش': 'jazzcash',
  'کمیشن': 'commission',
  'بیلنس': 'balance',
  'ریمائنڈر': 'reminder',
  'رپورٹ': 'report',
  'رپورٹس': 'reports',
  'خلاصہ': 'khulasa',
  'موازنہ': 'mawazna',
  'ٹوٹل': 'total',
  'دکان': 'dukan',
  'شاپ': 'shop',
  'یوزر': 'user',
  'یوزرز': 'users',
  'اسٹاف': 'staff',
  'ایڈمن': 'admin',
  'سپر': 'super',
  'نام': 'naam',
  'نمبر': 'number',
  'میسج': 'message',
  'پرنٹ': 'print',
  'بیک': 'back',
  'اپڈیٹ': 'update',
  'سیٹنگ': 'setting',
  'سیٹنگز': 'settings',
  'ایپ': 'app',
  'سسٹم': 'system',
  'ڈیٹا': 'data',
  'پاسورڈ': 'password',
  'اکاؤنٹ': 'account',
  'نیا': 'naya',
  'نئے': 'naye',
  'نئی': 'nayi',
  'پرانا': 'purana',
  'پرانے': 'purane',
  'پرانی': 'purani',
  'فری': 'free',
  'بیسک': 'basic',
  'پرو': 'pro',
  'پیکج': 'package',
  'ایکسپائر': 'expire',
  'بلاک': 'block',
  'لاک': 'lock',
  'انلاک': 'unlock',
  'ایڈ': 'add',
  'شامل': 'shamil',
  'ڈیلیٹ': 'delete',
  'ختم': 'khatam',
  'سیو': 'save',
  'لسٹ': 'list',
  'سرچ': 'search',
  'مدد': 'madad',
  'طریقہ': 'tareeqa',
  'استعمال': 'istemal',
  'زبان': 'zaban',
  'اردو': 'urdu',
  'رومن': 'roman',
  'انگلش': 'english',

  // Common Urdu numbers & quantifiers
  'ایک': 'ek',
  'تین': 'teen',
  'چار': 'chaar',
  'پانچ': 'paanch',
  'چھ': 'che',
  'سات': 'saat',
  'آٹھ': 'aath',
  'نو': 'nau',
  'دس': 'das',
  'بیس': 'bees',
  'تیس': 'tees',
  'چالیس': 'chalis',
  'پچاس': 'pachas',
  'سو': 'sau',
  'ہزار': 'hazar',
  'لاکھ': 'lakh',
  'کروڑ': 'crore',
  'زیادہ': 'zyada',
  'کم': 'kam',

  // Common Pakistani names
  'علی': 'ali',
  'احمد': 'ahmed',
  'رضا': 'raza',
  'بلال': 'bilal',
  'عثمان': 'usman',
  'عمر': 'umar',
  'حسن': 'hassan',
  'حسین': 'hussain',
  'خان': 'khan',
  'ملک': 'malik',
  'شیخ': 'sheikh',
  'محمد': 'muhammad',
  'طارق': 'tariq',
  'کاشف': 'kashif',
  'کامران': 'kamran',
  'عمران': 'imran',
  'وسیم': 'waseem',
  'ندیم': 'nadeem',
  'سلمان': 'salman',
  'فیصل': 'faisal',
  'امتیاز': 'imtiaz',
  'نواز': 'nawaz',
  'شاہد': 'shahid',
  'زاہد': 'zahid',
  'زبیر': 'zubair',
  'جنید': 'junaid',
  'ساجد': 'sajid',
  'ماجد': 'majid',
  'رشید': 'rasheed',
  'حمزہ': 'hamza',
  'اسد': 'asad',
  'سعد': 'saad',
  'یاسر': 'yasir',
  'ناصر': 'nasir',
  'عامر': 'aamir',
  'عادل': 'adil',
  'اقبال': 'iqbal',
  'لاہور': 'lahore',
  'کراچی': 'karachi',
  'ملتان': 'multan',
  'پشاور': 'peshawar',
  'کوئٹہ': 'quetta',
  'راولپنڈی': 'rawalpindi'
};

function urduWordToRomanPhonetic(word: string): string {
  const clean = word.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
  if (!clean) return '';

  const exact = URDU_WORD_ROMAN_MAP[clean];
  if (exact) return exact;

  // Phonetic character-by-character fallback with aspirated pairs (بھ, کھ, etc.)
  const digramMap: Record<string, string> = {
    'بھ': 'bh',
    'پھ': 'ph',
    'تھ': 'th',
    'ٹھ': 'th',
    'جھ': 'jh',
    'چھ': 'chh',
    'دھ': 'dh',
    'ڈھ': 'dh',
    'ڑھ': 'rh',
    'کھ': 'kh',
    'گھ': 'gh'
  };

  const singleMap: Record<string, string> = {
    'آ': 'aa',
    'أ': 'a',
    'إ': 'i',
    'ا': 'a',
    'ب': 'b',
    'پ': 'p',
    'ت': 't',
    'ٹ': 't',
    'ث': 's',
    'ج': 'j',
    'چ': 'ch',
    'ح': 'h',
    'خ': 'kh',
    'د': 'd',
    'ڈ': 'd',
    'ذ': 'z',
    'ر': 'r',
    'ڑ': 'r',
    'ز': 'z',
    'ژ': 'zh',
    'س': 's',
    'ش': 'sh',
    'ص': 's',
    'ض': 'z',
    'ط': 't',
    'ظ': 'z',
    'ع': 'a',
    'غ': 'gh',
    'ف': 'f',
    'ق': 'q',
    'ک': 'k',
    'گ': 'g',
    'ل': 'l',
    'م': 'm',
    'ن': 'n',
    'ں': 'n',
    'و': 'o',
    'ہ': 'h',
    'ھ': 'h',
    'ۂ': 'a',
    'ۃ': 'a',
    'ء': '',
    'ئ': 'i',
    'ی': 'i',
    'ے': 'e'
  };

  let out = '';
  for (let i = 0; i < clean.length; i += 1) {
    const pair = clean.slice(i, i + 2);
    if (digramMap[pair]) {
      out += digramMap[pair];
      i += 1;
      continue;
    }

    const ch = clean[i];
    const isFirst = i === 0;
    const isLast = i === clean.length - 1;

    if (ch === 'و' && isFirst) {
      out += 'w';
    } else if ((ch === 'ی' || ch === 'ے') && isFirst) {
      out += 'y';
    } else if (ch === 'ع' && !isFirst && !isLast) {
      out += '';
    } else if (ch === 'ہ' && isLast && clean.length > 2) {
      out += 'a';
    } else if (ch === 'ا' && isFirst && clean.length > 1) {
      out += 'a';
    } else {
      out += singleMap[ch] ?? ch;
    }
  }

  return out;
}

/**
 * Converts Pure Urdu script returned by Google Speech Recognition (`ur-PK`)
 * into clean Pakistani Roman Urdu when the bot is set to Roman Urdu mode.
 * Leaves English words and numbers intact.
 */
export function transliterateUrduToRoman(raw: string): string {
  let text = String(raw || '');
  if (!text || !hasUrduScriptText(text)) return text;

  // Normalize Urdu/Arabic digits & punctuation
  const urduDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  text = text
    .replace(/[۰-۹]/g, d => String(urduDigits.indexOf(d)))
    .replace(/[٠-٩]/g, d => String(arabicDigits.indexOf(d)))
    .replace(/؟/g, '?')
    .replace(/،/g, ',')
    .replace(/۔/g, '.')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '');

  // Replace known multi-word POS / greeting phrases first
  for (const [urPhrase, romPhrase] of URDU_PHRASE_ROMAN_MAP) {
    if (text.includes(urPhrase)) {
      text = text.split(urPhrase).join(romPhrase);
    }
  }

  // Convert remaining Urdu-script word tokens while leaving English/numbers untouched
  const converted = text.replace(/[\u0600-\u06FF]+/g, match => {
    return urduWordToRomanPhonetic(match);
  });

  return converted.replace(/\s+/g, ' ').trim();
}

export interface SmartVoiceSessionCallbacks {
  langCode: VoiceLangCode;
  silenceStopMs?: number;
  onStart: (activeLang: VoiceLangCode, isLocalHint: boolean) => void;
  onInterimText: (fullTranscript: string, isFinal: boolean) => void;
  onError: (code: VoiceErrorCode, activeLang: VoiceLangCode) => void;
  onEnd: (finalTranscript: string) => void;
}

export interface SmartVoiceSessionHandle {
  stop: () => void;
  abort: () => void;
}

/**
 * Starts a resilient Web Speech session with:
 * - Real-time interim transcription (writes words as user speaks)
 * - Clean full-buffer transcript reconstruction (prevents Android Chrome duplicate words)
 * - Silence auto-finalize timer so mic never hangs open
 * - Safe discard on abort() so sent messages never re-appear in the input box
 * - Automatic 1-time fallback to en-PK if ur-PK offline pack isn't installed
 */
export function startSmartVoiceSession(
  callbacks: SmartVoiceSessionCallbacks
): SmartVoiceSessionHandle | null {
  const SpeechRecCtor = getSpeechRecognitionCtor();
  if (!SpeechRecCtor) {
    callbacks.onError('unsupported', callbacks.langCode);
    return null;
  }

  let recognition: any = null;
  let stoppedManually = false;
  let discarded = false;
  let retriedFallback = false;
  let committedBeforeRelaunch = '';
  let latestFullTranscript = '';
  let currentLang: VoiceLangCode = callbacks.langCode;
  let silenceTimer: number | null = null;

  const clearSilenceTimer = () => {
    if (silenceTimer !== null) {
      window.clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const armSilenceTimer = (recRef: any) => {
    clearSilenceTimer();
    const timeoutMs = callbacks.silenceStopMs;
    if (!timeoutMs || timeoutMs <= 0 || discarded || stoppedManually) return;
    silenceTimer = window.setTimeout(() => {
      if (discarded || stoppedManually || recognition !== recRef) return;
      stoppedManually = true;
      try {
        recRef.stop();
      } catch {
        // Ignore stop errors
      }
    }, timeoutMs);
  };

  const launch = (langToUse: VoiceLangCode) => {
    if (discarded) return;
    currentLang = langToUse;
    const rec = new SpeechRecCtor();
    recognition = rec;

    rec.lang = langToUse;
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 3;

    // Apply Chrome 139+ on-device offline speech pack synchronously from pre-warmed cache
    const usingOnDeviceHint = speechAvailabilityCache.get(langToUse) === true;
    if (usingOnDeviceHint) {
      try {
        rec.processLocally = true;
      } catch {
        // Safe no-op on browsers without processLocally setter
      }
    }

    if (discarded || recognition !== rec) return;

    rec.onstart = () => {
      if (discarded || recognition !== rec) return;
      markMicrophonePermissionResult('granted');
      callbacks.onStart(langToUse, usingOnDeviceHint);
    };

    rec.onresult = (event: any) => {
      if (discarded || recognition !== rec) return;

      const finalParts: string[] = [];
      const interimParts: string[] = [];
      const total = event?.results?.length || 0;

      for (let i = 0; i < total; i += 1) {
        const result = event.results[i];
        const transcript = String(result?.[0]?.transcript || '').trim();
        if (!transcript) continue;
        if (result.isFinal) {
          finalParts.push(transcript);
        } else {
          interimParts.push(transcript);
        }
      }

      const instanceFinal = cleanVoiceTranscript(finalParts.join(' '));
      const instanceInterim = cleanVoiceTranscript(interimParts.join(' '));
      const merged = cleanVoiceTranscript(
        [committedBeforeRelaunch, instanceFinal, instanceInterim].filter(Boolean).join(' ')
      );

      if (merged) {
        latestFullTranscript = merged;
        callbacks.onInterimText(merged, Boolean(instanceFinal && !instanceInterim));
        armSilenceTimer(rec);
      }
    };

    rec.onerror = (event: any) => {
      if (discarded || recognition !== rec) return;
      clearSilenceTimer();
      const errRaw = String(event?.error || 'unknown').toLowerCase();

      // Auto-retry once with en-PK if ur-PK fails due to missing offline pack or language-not-supported
      if (
        !stoppedManually &&
        !retriedFallback &&
        langToUse === 'ur-PK' &&
        (errRaw === 'language-not-supported' || errRaw === 'network')
      ) {
        retriedFallback = true;
        if (latestFullTranscript) {
          committedBeforeRelaunch = latestFullTranscript;
        }
        try {
          rec.abort();
        } catch {
          // Ignore
        }
        launch('en-PK');
        return;
      }

      if (errRaw === 'aborted' && stoppedManually) {
        return;
      }

      const mapped: VoiceErrorCode =
        errRaw === 'not-allowed' || errRaw === 'service-not-allowed'
          ? 'not-allowed'
          : errRaw === 'no-speech'
          ? 'no-speech'
          : errRaw === 'audio-capture'
          ? 'audio-capture'
          : errRaw === 'network'
          ? 'network'
          : errRaw === 'language-not-supported'
          ? 'language-not-supported'
          : errRaw === 'aborted'
          ? 'aborted'
          : 'unknown';

      if (mapped === 'not-allowed') {
        markMicrophonePermissionResult('denied');
      }

      callbacks.onError(mapped, langToUse);
    };

    rec.onend = () => {
      clearSilenceTimer();
      if (discarded || recognition !== rec) return;
      callbacks.onEnd(cleanVoiceTranscript(latestFullTranscript));
    };

    try {
      rec.start();
    } catch {
      if (!discarded) {
        callbacks.onError('unknown', langToUse);
      }
    }
  };

  launch(currentLang);

  return {
    stop: () => {
      stoppedManually = true;
      clearSilenceTimer();
      try {
        recognition?.stop();
      } catch {
        // Ignore stop errors
      }
    },
    abort: () => {
      discarded = true;
      stoppedManually = true;
      clearSilenceTimer();
      committedBeforeRelaunch = '';
      latestFullTranscript = '';
      try {
        recognition?.abort();
      } catch {
        // Ignore abort errors
      }
    }
  };
}

export interface SpeechVoiceProfile {
  voice: SpeechSynthesisVoice | null;
  langTag: string;
  rate: number;
  pitch: number;
}

const FEMALE_VOICE_HINTS = [
  'female',
  'woman',
  'girl',
  'uzma',
  'asma',
  'salma',
  'gul',
  'fatima',
  'ayesha',
  'neerja',
  'heera',
  'swara',
  'veena',
  'lekha',
  'raveena',
  'kalpana',
  'priya',
  'aria',
  'jenny',
  'sonia',
  'libby',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'hazel',
  'susan',
  'zira',
  'ava',
  'allison',
  'google us english',
  'google uk english female',
  'google english (india)',
  'google हिन्दी',
  'ur-pk-x-urm',
  'en-in-x-enc',
  'en-in-x-ena'
];

const MALE_VOICE_HINTS = [
  'male',
  'man',
  'boy',
  'asad',
  'salman',
  'david',
  'mark',
  'guy',
  'ryan',
  'christopher',
  'eric',
  'george',
  'daniel',
  'arthur',
  'oliver',
  'ravi',
  'hemant',
  'prabhat',
  'madhur',
  'alex',
  'fred',
  'google uk english male'
];

function scoreVoiceGenderAndQuality(voice: SpeechSynthesisVoice): number {
  const hay = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  let score = 0;

  if (FEMALE_VOICE_HINTS.some(h => hay.includes(h))) score += 45;
  if (MALE_VOICE_HINTS.some(h => new RegExp(`\\b${h}\\b`, 'i').test(hay) || hay.includes(h))) {
    // Be careful: "female" contains "male" -> only penalize if not "female"
    if (!hay.includes('female')) {
      score -= 60;
    }
  }
  if (hay.includes('natural') || hay.includes('neural') || hay.includes('online')) score += 18;
  if (hay.includes('google')) score += 12;
  if (voice.localService) score += 4;
  return score;
}

/**
 * Selects the best available Female TTS voice for each bot language mode:
 * - Pure Urdu ('ur'): ur-PK / ur-IN Female voice
 * - Roman Urdu ('roman_ur'): South-Asian Female (en-IN / en-PK -> en-GB -> en-US) so Latin Roman Urdu sounds natural
 * - English ('en'): Natural English Female (en-US / en-GB / en-AU)
 */
export function selectBestFemaleSpeechProfile(mode: AssistantLangMode): SpeechVoiceProfile {
  const defaultProfile: SpeechVoiceProfile =
    mode === 'ur'
      ? { voice: null, langTag: 'ur-PK', rate: 0.93, pitch: 0.86 }
      : mode === 'roman_ur'
      ? { voice: null, langTag: 'en-IN', rate: 0.93, pitch: 0.87 }
      : { voice: null, langTag: 'en-US', rate: 0.95, pitch: 0.88 };

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return defaultProfile;
  }

  let voices: SpeechSynthesisVoice[] = [];
  try {
    voices = window.speechSynthesis.getVoices() || [];
  } catch {
    voices = [];
  }
  if (voices.length === 0) {
    return defaultProfile;
  }

  const pickBest = (langBuckets: Array<{ prefix: string; bonus: number }>): SpeechSynthesisVoice | null => {
    let bestVoice: SpeechSynthesisVoice | null = null;
    let bestScore = -Infinity;

    for (const v of voices) {
      const vLang = String(v.lang || '').toLowerCase().replace(/_/g, '-');
      let langBonus = -1;
      for (const bucket of langBuckets) {
        if (vLang === bucket.prefix || vLang.startsWith(`${bucket.prefix}-`) || vLang.startsWith(bucket.prefix)) {
          langBonus = Math.max(langBonus, bucket.bonus);
        }
      }
      if (langBonus < 0) continue;

      const total = langBonus + scoreVoiceGenderAndQuality(v);
      if (total > bestScore) {
        bestScore = total;
        bestVoice = v;
      }
    }
    return bestVoice;
  };

  if (mode === 'ur') {
    const picked = pickBest([
      { prefix: 'ur-pk', bonus: 100 },
      { prefix: 'ur-in', bonus: 80 },
      { prefix: 'ur', bonus: 65 }
    ]);
    return {
      voice: picked,
      langTag: picked?.lang || 'ur-PK',
      rate: 0.93,
      pitch: 0.86
    };
  }

  if (mode === 'roman_ur') {
    // South-Asian English female voices pronounce Roman Urdu & POS English terms far more clearly than ur-PK reading Latin text
    const picked = pickBest([
      { prefix: 'en-pk', bonus: 110 },
      { prefix: 'en-in', bonus: 100 },
      { prefix: 'en-gb', bonus: 75 },
      { prefix: 'en-au', bonus: 62 },
      { prefix: 'en-us', bonus: 55 },
      { prefix: 'en', bonus: 40 }
    ]);
    return {
      voice: picked,
      langTag: picked?.lang || 'en-IN',
      rate: 0.93,
      pitch: 0.87
    };
  }

  // Pure English ('en')
  const picked = pickBest([
    { prefix: 'en-us', bonus: 100 },
    { prefix: 'en-gb', bonus: 94 },
    { prefix: 'en-au', bonus: 82 },
    { prefix: 'en-ca', bonus: 80 },
    { prefix: 'en', bonus: 60 }
  ]);
  return {
    voice: picked,
    langTag: picked?.lang || 'en-US',
    rate: 0.95,
    pitch: 0.88
  };
}

const ROMAN_SPEECH_PRONUNCIATION_MAP: Array<[RegExp, string]> = [
  [/\bNH\s*POS\b/gi, 'N H P O S'],
  [/\bAssalam[\s-]*o[\s-]*Alaikum\b/gi, 'Assalaam o Alaikum'],
  [/\bWalaikum[\s-]*Assalam\b/gi, 'Walaikum Assalaam'],
  [/\bKhush\s*Aamdeed\b/gi, 'Khush Aamdeed'],
  [/\bdukan\b/gi, 'dukaan'],
  [/\bkhata\b/gi, 'khaata'],
  [/\budhar\b/gi, 'udhaar'],
  [/\bbaqaya\b/gi, 'baqaaya'],
  [/\bwasooli\b/gi, 'vasooli'],
  [/\bkhulasa\b/gi, 'khulaasa'],
  [/\bkharcha\b/gi, 'kharchaa'],
  [/\bmunafa\b/gi, 'munaafaa'],
  [/\bhisab\b/gi, 'hisaab'],
  [/\bkitab\b/gi, 'kitaab'],
  [/\bshukriya\b/gi, 'shukriyaa'],
  [/\bmaazrat\b/gi, 'maazrat'],
  [/\bbataiye\b/gi, 'bataaiye'],
  [/\bpoochein\b/gi, 'poochhein'],
  [/\bsakte\b/gi, 'saktay'],
  [/\bchalte\b/gi, 'chaltay'],
  [/\bgalla\b/gi, 'gallaa'],
  [/\bparchi\b/gi, 'parchee'],
  [/\brupay\b/gi, 'rupees'],
  [/\b(Rs\.?|PKR)\s*/gi, 'Rupees '],
  [/\bAI\b/g, 'A I']
];

const URDU_SPEECH_EXPANSION_MAP: Array<[RegExp, string]> = [
  [/\bNH\s*POS\b/gi, 'این ایچ پی او ایس'],
  [/\bChatGPT\b/gi, 'چیٹ جی پی ٹی'],
  [/\bGemini\b/gi, 'جیمنی'],
  [/\bClaude\b/gi, 'کلاڈ'],
  [/\bCash\s*Book\b/gi, 'کیش بک'],
  [/\bBack\s*Cash\b/gi, 'بیک کیش'],
  [/\bEasyLoad\b/gi, 'ایزی لوڈ'],
  [/\bJazzCash\b/gi, 'جاز کیش'],
  [/\bEasyPaisa\b/gi, 'ایزی پیسہ'],
  [/\bWhatsApp\b/gi, 'واٹس ایپ'],
  [/\bWholesaler\b/gi, 'ہول سیلر'],
  [/\bCustomer\b/gi, 'کسٹمر'],
  [/\bSuper\s*Admin\b/gi, 'سپر ایڈمن'],
  [/\bShop\b/gi, 'شاپ'],
  [/\bStock\b/gi, 'اسٹاک'],
  [/\bReports?\b/gi, 'رپورٹ'],
  [/\b(Rs\.?|PKR)\s*/gi, 'روپے '],
  [/\bAI\b/g, 'اے آئی']
];

/**
 * Normalizes numbers, symbols, and language-specific words so the chosen TTS voice
 * reads Pure Urdu, Roman Urdu, and English cleanly without robotic letter spelling.
 */
export function prepareSpeechTextForMode(rawText: string, mode: AssistantLangMode): string {
  let text = String(rawText || '')
    .replace(/[→←•*#_`~]/g, ' ')
    .replace(/&/g, mode === 'ur' ? ' اور ' : mode === 'roman_ur' ? ' aur ' : ' and ')
    .replace(/%/g, mode === 'ur' ? ' فیصد ' : ' percent ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  if (mode === 'ur') {
    for (const [re, rep] of URDU_SPEECH_EXPANSION_MAP) {
      text = text.replace(re, rep);
    }
    return text.replace(/\s+/g, ' ').trim();
  }

  if (mode === 'roman_ur') {
    for (const [re, rep] of ROMAN_SPEECH_PRONUNCIATION_MAP) {
      text = text.replace(re, rep);
    }
    return text.replace(/\s+/g, ' ').trim();
  }

  // English ('en')
  text = text
    .replace(/\bNH\s*POS\b/gi, 'N H P O S')
    .replace(/\b(Rs\.?|PKR)\s*/gi, 'Rupees ');
  return text.replace(/\s+/g, ' ').trim();
}
