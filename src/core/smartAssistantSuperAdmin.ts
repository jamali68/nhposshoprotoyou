/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ShopPackageType, TenantShopInfo } from '../superadmin/types';
import {
  computePackageExpiryDate,
  getTodayLocalDateKey,
  superAdminService
} from '../superadmin/superAdminService';
import type { AssistantLangMode } from './smartAssistantDictionary';
import { pickTri } from './smartAssistantDictionary';
import type { SmartAssistantChip, SmartAssistantReply, SmartAssistantRow } from './localSmartAssistant';

export type SuperAdminBroadcastAudience =
  | 'all'
  | 'active'
  | 'free'
  | 'basic'
  | 'pro'
  | 'new_10d'
  | 'new_30d'
  | 'expiring'
  | 'locked';

export interface SmartAssistantBroadcastRecipient {
  shopId: string;
  shopName: string;
  ownerName: string;
  phone: string;
  waPhone: string;
  packageType: ShopPackageType;
  isActive: boolean;
  isExpiringOrExpired: boolean;
  createdAtMs: number;
  city?: string;
  province?: string;
  formattedExpiry?: string;
}

export interface SmartAssistantBroadcastQueue {
  id: string;
  defaultAudience: SuperAdminBroadcastAudience;
  defaultMessage: string;
  defaultCityFilter?: string;
  recipients: SmartAssistantBroadcastRecipient[];
  totalShopsCount: number;
  missingPhoneCount: number;
}

export const SUPER_ADMIN_QUICK_CHIPS: SmartAssistantChip[] = [
  {
    id: 'sa_total_users',
    labelRoman: 'Total Users',
    labelUr: 'کل یوزرز',
    labelEn: 'Total Users',
    queryRoman: 'Total users aur stores kitne hain?',
    queryUr: 'کل یوزرز اور اسٹورز کتنے ہیں؟',
    queryEn: 'How many total users and stores do we have?'
  },
  {
    id: 'sa_last_10_days',
    labelRoman: 'Last 10 Days',
    labelUr: 'پچھلے 10 دن',
    labelEn: 'Last 10 Days',
    queryRoman: 'Pichle 10 dinon mein kitne new users aaye?',
    queryUr: 'پچھلے 10 دنوں میں کتنے نئے یوزرز آئے؟',
    queryEn: 'How many new users joined in the last 10 days?'
  },
  {
    id: 'sa_sleeping_stores',
    labelRoman: 'Sleeping Stores',
    labelUr: 'غیر فعال اسٹورز',
    labelEn: 'Sleeping Stores',
    queryRoman: 'Kaun se stores 7 din se sleeping ya inactive hain?',
    queryUr: 'کون سے اسٹورز 7 دن سے غیر فعال ہیں؟',
    queryEn: 'Which stores are sleeping or inactive for 7+ days?'
  },
  {
    id: 'sa_quota_heavy',
    labelRoman: 'Heavy Quota',
    labelUr: 'زیادہ کوٹہ یوزرز',
    labelEn: 'Heavy Quota',
    queryRoman: 'Sabse zyada Firebase aur Netlify quota kaun use kar raha hai?',
    queryUr: 'سب سے زیادہ فائربیس اور نیٹلیفائی کوٹہ کون استعمال کر رہا ہے؟',
    queryEn: 'Which stores are using the most Firebase and Netlify quota?'
  },
  {
    id: 'sa_packages',
    labelRoman: 'Free / Basic / Pro',
    labelUr: 'پیکجز تفصیل',
    labelEn: 'Free / Basic / Pro',
    queryRoman: 'Free, Basic aur Pro package users kitne hain?',
    queryUr: 'فری، بیسک اور پرو پیکج پر کتنے یوزرز ہیں؟',
    queryEn: 'Breakdown of Free, Basic, and Pro package users'
  },
  {
    id: 'sa_expiring',
    labelRoman: 'Expiring / Locked',
    labelUr: 'ایکسپائر / لاکڈ',
    labelEn: 'Expiring / Locked',
    queryRoman: 'Kaun se accounts expire hone wale ya locked hain?',
    queryUr: 'کون سے اکاؤنٹس ایکسپائر ہونے والے یا لاک ہیں؟',
    queryEn: 'Which accounts are expiring soon or locked?'
  },
  {
    id: 'sa_bulk_wa',
    labelRoman: 'WhatsApp Broadcast',
    labelUr: 'واٹس ایپ براڈکاسٹ',
    labelEn: 'WhatsApp Broadcast',
    queryRoman: 'Sab users ko new update ka WhatsApp message ready karo',
    queryUr: 'سب یوزرز کو نئی اپڈیٹ کا واٹس ایپ میسج تیار کرو',
    queryEn: 'Prepare WhatsApp update broadcast for all users'
  }
];

function parseIsoMs(raw?: string): number {
  if (!raw || typeof raw !== 'string') return 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

function formatShortDate(ms: number): string {
  if (!ms) return 'N/A';
  const d = new Date(ms);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function normalizePakistanWhatsAppPhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits || digits.length < 10) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('92') && digits.length >= 11) return digits;
  if (digits.startsWith('0') && digits.length >= 10) return `92${digits.slice(1)}`;
  if (digits.startsWith('3') && digits.length === 10) return `92${digits}`;
  return digits;
}

export function formatBroadcastMessageForShop(
  template: string,
  recipient: Pick<SmartAssistantBroadcastRecipient, 'ownerName' | 'shopName' | 'packageType' | 'formattedExpiry'>
): string {
  const owner = (recipient.ownerName || recipient.shopName || 'Respected User').trim();
  const shop = (recipient.shopName || 'NH POS Shop').trim();
  const pkg = recipient.packageType.toUpperCase();
  const exp = recipient.formattedExpiry || 'Active';
  return template
    .replace(/\{owner_name\}/gi, owner)
    .replace(/\{shop_name\}/gi, shop)
    .replace(/\{package_name\}/gi, pkg)
    .replace(/\{expiry_date\}/gi, exp);
}

interface EnrichedShopRecord {
  shop: TenantShopInfo;
  createdMs: number;
  lastActivityMs: number;
  effectivePkg: ShopPackageType;
  configuredPkg: ShopPackageType;
  isExpired: boolean;
  isExpiringSoon: boolean;
  isTrial: boolean;
  remainingDays: number | null;
  formattedExpiry: string | null;
  waPhone: string;
  fbReads24h: number;
  fbWrites24h: number;
  netlifyReq24h: number;
}

function enrichShops(shops: TenantShopInfo[]): EnrichedShopRecord[] {
  const todayKey = getTodayLocalDateKey();
  return shops.map(shop => {
    const sub = superAdminService.getShopPackageSubscriptionStatus(shop.id);
    const effectivePkg: ShopPackageType = sub.effectivePackageType || shop.package_type || 'free';
    const configuredPkg: ShopPackageType = sub.configuredPackageType || shop.package_type || 'free';
    const dayTel = shop.usage_telemetry?.daily?.[todayKey];
    const fbReads24h = Number(dayTel?.firebaseReads || 0);
    const fbWrites24h =
      Number(dayTel?.firebaseWrites || 0) + Number(dayTel?.firebaseDeletes || 0);
    const netlifyReq24h =
      Number(dayTel?.netlifyWebRequests || 0) + Number(dayTel?.netlifyFunctionCalls || 0);

    return {
      shop,
      createdMs: parseIsoMs(shop.created_at),
      lastActivityMs: parseIsoMs(shop.last_activity) || (shop.last_data_sync_at || 0),
      effectivePkg,
      configuredPkg,
      isExpired: Boolean(configuredPkg !== 'free' && sub.isExpired),
      isExpiringSoon: Boolean(
        configuredPkg !== 'free' &&
          !sub.isExpired &&
          typeof sub.remainingDays === 'number' &&
          sub.remainingDays <= 14
      ),
      isTrial: Boolean(sub.isTrial),
      remainingDays: typeof sub.remainingDays === 'number' ? sub.remainingDays : null,
      formattedExpiry: sub.formattedExpiresAt || null,
      waPhone: normalizePakistanWhatsAppPhone(shop.phone),
      fbReads24h,
      fbWrites24h,
      netlifyReq24h
    };
  });
}

function buildDefaultUpdateTemplate(mode: AssistantLangMode, isRenewal = false): string {
  if (isRenewal) {
    if (mode === 'ur') {
      return (
        'السلام علیکم {owner_name}!\n' +
        'یاددہانی: آپ کے اسٹور {shop_name} کا {package_name} پیکج ({expiry_date}) جلد ختم ہونے والا ہے۔\n' +
        'براہِ کرم وقت پر رینیو کروا لیں تاکہ سروس بغیر کسی رکاوٹ کے چلتی رہے۔ شکریہ!'
      );
    }
    if (mode === 'en') {
      return (
        'Assalam-o-Alaikum {owner_name}!\n' +
        'Reminder: Your {shop_name} {package_name} subscription ({expiry_date}) is expiring soon.\n' +
        'Please renew on time to keep uninterrupted cloud & POS access. Thank you!'
      );
    }
    return (
      'Assalam-o-Alaikum {owner_name}!\n' +
      'Yaad-dihani: Aap ke {shop_name} ka {package_name} package ({expiry_date}) jald khatam hone wala hai.\n' +
      'Waqt par renew karwa lein taake aap ki shop bina rukawat ke chalti rahe. Shukriya!'
    );
  }

  if (mode === 'ur') {
    return (
      'السلام علیکم {owner_name}!\n' +
      'خوشخبری! NH POS Shop ({shop_name}) میں نئی شاندار اپڈیٹ آ گئی ہے۔\n' +
      'براہِ کرم اپنی ایپ ریفریش/اپڈیٹ کر کے نئے فیچرز استعمال کریں۔\n' +
      'کسی بھی مدد کے لیے اسی نمبر پر ریپلائی کریں۔ شکریہ!'
    );
  }
  if (mode === 'en') {
    return (
      'Assalam-o-Alaikum {owner_name}!\n' +
      'Great news! A new update is now live for NH POS Shop ({shop_name}).\n' +
      'Please refresh/update your app to enjoy the latest features.\n' +
      'Reply on this number anytime if you need help. Thank you!'
    );
  }
  return (
    'Assalam-o-Alaikum {owner_name}!\n' +
    'Khushkhabri! NH POS Shop ({shop_name}) mein nayi zabardast update aa gayi hai.\n' +
    'Apni app refresh/update kar ke naye smart features istemal karein.\n' +
    'Kisi bhi madad ke liye isi number par reply karein. Shukriya!'
  );
}

/**
 * Checks whether a regular (non-Super-Admin) user is asking platform-wide Super Admin questions.
 * Used to strictly prevent any accidental leakage and politely keep them scoped to their own shop.
 */
export function isPlatformSuperAdminQuery(rawQuery: string): boolean {
  const q = rawQuery.toLowerCase();
  return (
    /\b(total\s+(?:platform\s+)?(?:users?|shops?|stores?|tenants?)|all\s+(?:shops?|stores?|registered\s+users?)|kitne\s+(?:users?|shops?|stores?)\s+hain|free\s+(?:package\s+)?users?|basic\s+(?:package\s+)?users?|pro\s+(?:package\s+)?users?|new\s+users?\s+vs\s+old|sab\s+(?:users?|shops?)\s+ko\s+(?:whatsapp|message|update)|bulk\s+whatsapp|broadcast\s+message|sleeping\s+stores?|trial\s+conversion|heavy\s+quota\s+(?:users?|stores?)|super\s*admin\s+(?:stats|data|users?))\b|کل\s*یوزرز|کتنے\s*یوزرز|فری\s*یوزرز|پرو\s*پیکج\s*یوزرز|سب\s*یوزرز\s*کو\s*واٹس\s*ایپ|غیر\s*فعال\s*اسٹورز/i.test(
      q
    )
  );
}

export function buildNonSuperAdminBlockedReply(
  mode: AssistantLangMode,
  verifiedLabel: string
): SmartAssistantReply {
  return {
    intent: 'super_admin_only_blocked',
    langMode: mode,
    blockedReason: 'rbac',
    title: pickTri(mode, {
      ur: 'صرف سپر ایڈمن رسائی (ڈیٹا محفوظ ہے)',
      roman_ur: 'Sirf Super Admin Access (Data Protected)',
      en: 'Super Admin Only Access'
    }),
    body: pickTri(mode, {
      ur: 'معذرت! پلیٹ فارم کے تمام یوزرز یا دیگر دکانوں کا ڈیٹا صرف تصدیق شدہ سپر ایڈمن دیکھ سکتے ہیں۔ میں آپ کو صرف آپ کی اپنی دکان کے کیش بک، کھاتہ، اسٹاک اور رپورٹس کے بارے میں بتا سکتا ہوں۔',
      roman_ur:
        'Maazrat! Platform ke tamam users, packages ya dusri dukanon ka data sirf verified Super Admin dekh sakte hain. Main aap ko sirf aap ki apni shop ke Cash Book, Khata, Stock aur Reports ki maloomat de sakta hoon.',
      en: 'Sorry, platform-wide user counts, package directories, and bulk broadcasts are restricted strictly to verified Super Admins. I can only answer questions about your own shop records.'
    }),
    verifiedLabel
  };
}

function findMatchingShopsByName(termRaw: string, enriched: EnrichedShopRecord[]): EnrichedShopRecord[] {
  const term = termRaw
    .trim()
    .toLowerCase()
    .replace(/\b(store|shop|dukan|account|ko|ka|ki|ke)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (term.length < 2) return [];
  return enriched.filter(
    e =>
      (e.shop.shop_name || '').toLowerCase().includes(term) ||
      (e.shop.owner_name || '').toLowerCase().includes(term) ||
      (e.shop.owner_email || '').toLowerCase().includes(term)
  );
}

/**
 * Isolated Super Admin AI Command Engine.
 * MUST ONLY be called after triple-verified Master Super Admin identity & session checks pass.
 */
export function tryBuildSuperAdminReply(params: {
  rawQuery: string;
  mode: AssistantLangMode;
  shops: TenantShopInfo[];
  now: Date;
  verifiedEmail: string;
}): SmartAssistantReply | null {
  const { rawQuery, mode, shops, now, verifiedEmail } = params;

  // Hard defensive guard inside engine itself: never run without verified Master Super Admin email
  if (!superAdminService.isMasterAdminEmail(verifiedEmail)) {
    return null;
  }

  const q = rawQuery.trim();
  const qLower = q.toLowerCase();
  const enriched = enrichShops(shops);
  const nowMs = now.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const saVerifiedLabel = pickTri(mode, {
    ur: 'NH POS AI · سپر ایڈمن کمانڈ موڈ',
    roman_ur: 'NH POS AI · Super Admin Mode',
    en: 'NH POS AI · Super Admin Mode'
  });

  // 0A. CONFIRMED ACTION: STORE LOCK / UNLOCK VIA CHAT
  const lockMatch = q.match(
    /^(.+?)\s+(?:ko\s+)?(lock|suspend|block|band|unlock|unblock|activate|open|chalu)\s*(?:kar\s*do|karein|karo|kardo)?$/i
  );
  if (
    lockMatch &&
    !/\b(kaun|kon|kitne|all|sab|how\s+many|list|show)\b/i.test(lockMatch[1])
  ) {
    const actionWord = lockMatch[2].toLowerCase();
    const nextActive = ['unlock', 'unblock', 'activate', 'open', 'chalu'].includes(actionWord);
    const hits = findMatchingShopsByName(lockMatch[1], enriched);

    if (hits.length === 1) {
      const target = hits[0];
      return {
        intent: 'super_admin_confirm_shop_status',
        langMode: mode,
        usesRecords: true,
        title: nextActive
          ? pickTri(mode, {
              ur: `اسٹور ان لاک کی تصدیق: ${target.shop.shop_name}`,
              roman_ur: `Store Unlock Confirm Karein: ${target.shop.shop_name}`,
              en: `Confirm Unlock: ${target.shop.shop_name}`
            })
          : pickTri(mode, {
              ur: `اسٹور لاک کی تصدیق: ${target.shop.shop_name}`,
              roman_ur: `Store Lock Confirm Karein: ${target.shop.shop_name}`,
              en: `Confirm Lock: ${target.shop.shop_name}`
            }),
        body: nextActive
          ? pickTri(mode, {
              ur: 'تصدیق کرنے پر یہ اسٹور فوری طور پر ایکٹو/ان لاک ہو جائے گا۔',
              roman_ur: 'Confirm karne par yeh store foran UNLOCK / Active ho jayega.',
              en: 'Tap Confirm & Save to immediately unlock and activate this store.'
            })
          : pickTri(mode, {
              ur: 'تصدیق کرنے پر یہ اسٹور فوری طور پر سسپینڈ/لاک ہو جائے گا۔',
              roman_ur: 'Confirm karne par yeh store foran LOCK / Suspended ho jayega.',
              en: 'Tap Confirm & Save to suspend/lock this store immediately.'
            }),
        rows: [
          { label: 'Store', value: target.shop.shop_name },
          { label: 'Owner', value: target.shop.owner_name || 'Owner' },
          {
            label: 'Current Status',
            value: target.shop.is_active ? 'Active' : 'Locked'
          },
          {
            label: 'New Status',
            value: nextActive ? 'ACTIVE (Unlocked)' : 'LOCKED (Suspended)',
            emphasis: nextActive ? 'positive' : 'danger'
          }
        ],
        pendingAction: {
          kind: 'sa_set_shop_status',
          shopId: target.shop.id,
          shopName: target.shop.shop_name,
          ownerName: target.shop.owner_name || target.shop.shop_name,
          nextActive
        },
        verifiedLabel: saVerifiedLabel
      };
    }
    if (hits.length > 1) {
      return {
        intent: 'super_admin_ambiguous_shop',
        langMode: mode,
        title: 'Multiple Stores Match',
        body: `Is naam ke ${hits.length} stores mile hain — barah-e-karam poora store name likhein:`,
        rows: hits.slice(0, 6).map(h => ({
          label: h.shop.shop_name,
          value: `${h.shop.owner_name} · ${h.shop.is_active ? 'Active' : 'Locked'}`
        })),
        verifiedLabel: saVerifiedLabel
      };
    }
  }

  // 0B. CONFIRMED ACTION: PACKAGE UPGRADE / RENEWAL VIA CHAT (e.g., "Ali Kiryana ko 1 month pro kar do")
  const pkgActionMatch =
    q.match(
      /^(.+?)\s+(?:ko|ka)\s+(?:(\d+)\s*(month|months|mahinay|mahine|m|year|years|saal|y)\s+)?(free|basic|pro)\s*(?:package|plan)?\s*(?:kar\s*do|karein|karo|kardo|upgrade|extend|activate)?$/i
    ) ||
    q.match(
      /^(?:upgrade|set|renew)\s+(.+?)\s+(?:to|as)\s+(?:(\d+)\s*(month|months|m|year|years|y)\s+)?(free|basic|pro)$/i
    );

  if (
    pkgActionMatch &&
    !/\b(kaun|kon|kitne|all|sab|how\s+many|users|breakdown)\b/i.test(pkgActionMatch[1])
  ) {
    const shopTerm = pkgActionMatch[1];
    const numQty = pkgActionMatch[2] ? Math.max(1, Math.min(24, parseInt(pkgActionMatch[2], 10))) : 1;
    const unitWord = (pkgActionMatch[3] || 'month').toLowerCase();
    const targetPkg = pkgActionMatch[4].toLowerCase() as ShopPackageType;
    const hits = findMatchingShopsByName(shopTerm, enriched);

    if (hits.length === 1) {
      const target = hits[0];
      let durationPreset = '1m';
      if (targetPkg === 'free') {
        durationPreset = 'free';
      } else if (unitWord.startsWith('y') || unitWord === 'saal') {
        durationPreset = numQty >= 2 ? '24m' : '12m';
      } else {
        const months = [1, 2, 3, 6, 12, 24].reduce((prev, cur) =>
          Math.abs(cur - numQty) < Math.abs(prev - numQty) ? cur : prev
        );
        durationPreset = `${months}m`;
      }

      const activatedAt = getTodayLocalDateKey();
      const computed =
        targetPkg === 'free'
          ? { expiresAt: '', label: 'Free Plan', isTrial: false }
          : computePackageExpiryDate(activatedAt, durationPreset);
      const resolvedDurationLabel = computed.label || durationPreset;

      return {
        intent: 'super_admin_confirm_package',
        langMode: mode,
        usesRecords: true,
        title: pickTri(mode, {
          ur: `پیکج اپڈیٹ کی تصدیق: ${target.shop.shop_name}`,
          roman_ur: `Package Upgrade Confirm Karein: ${target.shop.shop_name}`,
          en: `Confirm Package Update: ${target.shop.shop_name}`
        }),
        body: pickTri(mode, {
          ur: 'تصدیق کرنے پر یہ نیا پیکج فوری طور پر کلاؤڈ اور شاپ پر لاگو ہو جائے گا۔',
          roman_ur: 'Confirm & Save dabane par yeh naya package foran is shop par active ho jayega.',
          en: 'Tap Confirm & Save to apply this package update live on the store.'
        }),
        rows: [
          { label: 'Store', value: target.shop.shop_name },
          { label: 'Current Plan', value: target.effectivePkg.toUpperCase() },
          {
            label: 'New Plan',
            value: `${targetPkg.toUpperCase()} (${resolvedDurationLabel})`,
            emphasis: 'positive'
          },
          ...(computed.expiresAt ? [{ label: 'Expiry Date', value: computed.expiresAt }] : [])
        ],
        pendingAction: {
          kind: 'sa_update_package',
          shopId: target.shop.id,
          shopName: target.shop.shop_name,
          ownerName: target.shop.owner_name || target.shop.shop_name,
          targetPackage: targetPkg,
          durationPreset,
          durationLabel: resolvedDurationLabel,
          activatedAt,
          expiresAt: computed.expiresAt
        },
        verifiedLabel: saVerifiedLabel
      };
    }
    if (hits.length > 1) {
      return {
        intent: 'super_admin_ambiguous_shop',
        langMode: mode,
        title: 'Multiple Stores Match',
        body: `Is naam ke ${hits.length} stores mile hain — barah-e-karam poora store name likhein:`,
        rows: hits.slice(0, 6).map(h => ({
          label: h.shop.shop_name,
          value: `${h.shop.owner_name} · ${h.effectivePkg.toUpperCase()}`
        })),
        verifiedLabel: saVerifiedLabel
      };
    }
  }

  // 1. BULK WHATSAPP UPDATE / RENEWAL / CITY-TARGETED BROADCAST QUEUE
  const wantsBroadcast =
    /\b(whatsapp\s*(?:broadcast|queue|message|msg|send|update|list|ready|bhej|karo)|bulk\s*(?:whatsapp|message|msg|send)|sab\s*(?:users?|shops?|stores?|ko)\s*(?:ko\s*)?(?:whatsapp|message|msg|update|bhej|notify)|(?:pro|basic|free|new|old|expiring|renewal)\s*(?:package\s*)?(?:users?|shops?|stores?)\s*(?:ko|ke\s+liye)\s*(?:whatsapp|message|msg|update|offer|reminder)|new\s+update\s*(?:ka\s*)?(?:message|msg|whatsapp|broadcast)|update\s+broadcast|broadcast\s+ready|ke\s+stores?\s+ko\s+(?:whatsapp|message|msg)|renewal\s+queue)\b|واٹس\s*ایپ\s*(?:میسج|براڈکاسٹ|بھیج|تیار)|سب\s*یوزرز\s*کو/i.test(
      qLower
    );

  if (wantsBroadcast) {
    let defaultAudience: SuperAdminBroadcastAudience = 'all';
    let isRenewalTemplate = false;
    if (/\bpro\b|پرو/i.test(qLower)) defaultAudience = 'pro';
    else if (/\bbasic\b|بیسک/i.test(qLower)) defaultAudience = 'basic';
    else if (/\bfree\b|فری/i.test(qLower)) defaultAudience = 'free';
    else if (/\b(10\s*din|10\s*day|last\s*10)\b/i.test(qLower)) defaultAudience = 'new_10d';
    else if (/\b(new\s+user|naye\s+user|aaj\s+ke\s+(?:new|naye)|30\s*din|30\s*day)\b|نئے\s*یوزر/i.test(qLower))
      defaultAudience = 'new_30d';
    else if (/\b(expir|khatam|renew|renewal)\b|ایکسپائر/i.test(qLower)) {
      defaultAudience = 'expiring';
      isRenewalTemplate = true;
    } else if (/\b(lock|suspend|band)\b|لاک/i.test(qLower)) defaultAudience = 'locked';
    else if (/\bactive\b/i.test(qLower)) defaultAudience = 'active';

    // Detect optional City / Province filter (e.g. "Lahore ke stores ko whatsapp message ready karo")
    let defaultCityFilter: string | undefined;
    const knownCitiesOrProvinces = Array.from(
      new Set(
        enriched
          .flatMap(e => [e.shop.city, e.shop.district, e.shop.province])
          .filter((v): v is string => Boolean(v && v.trim().length >= 3))
          .map(v => v.trim())
      )
    );
    for (const loc of knownCitiesOrProvinces) {
      if (qLower.includes(loc.toLowerCase())) {
        defaultCityFilter = loc;
        break;
      }
    }

    const colonIdx = q.indexOf(':');
    const customMsgCandidate = colonIdx >= 0 ? q.slice(colonIdx + 1).trim() : '';
    const defaultMessage =
      customMsgCandidate.length >= 8
        ? customMsgCandidate
        : buildDefaultUpdateTemplate(mode, isRenewalTemplate);

    const recipients: SmartAssistantBroadcastRecipient[] = [];
    let missingPhoneCount = 0;

    for (const item of enriched) {
      if (!item.waPhone) {
        missingPhoneCount += 1;
        continue;
      }
      recipients.push({
        shopId: item.shop.id,
        shopName: item.shop.shop_name || 'NH POS Shop',
        ownerName: item.shop.owner_name || item.shop.shop_name || 'Owner',
        phone: item.shop.phone || item.waPhone,
        waPhone: item.waPhone,
        packageType: item.effectivePkg,
        isActive: item.shop.is_active !== false,
        isExpiringOrExpired: item.isExpired || item.isExpiringSoon,
        createdAtMs: item.createdMs,
        city: item.shop.city || item.shop.district || undefined,
        province: item.shop.province || undefined,
        formattedExpiry: item.formattedExpiry || undefined
      });
    }

    recipients.sort((a, b) => b.createdAtMs - a.createdAtMs);

    return {
      intent: 'super_admin_whatsapp_broadcast',
      langMode: mode,
      usesRecords: true,
      title: defaultCityFilter
        ? `WhatsApp Broadcast Queue (${defaultCityFilter})`
        : isRenewalTemplate
        ? 'Smart Renewal Follow-Up Queue'
        : pickTri(mode, {
            ur: 'سپر ایڈمن واٹس ایپ اپڈیٹ براڈکاسٹ کیو',
            roman_ur: 'Super Admin WhatsApp Update Broadcast Queue',
            en: 'Super Admin WhatsApp Broadcast Queue'
          }),
      body: pickTri(mode, {
        ur: `کل ${enriched.length} اسٹورز میں سے ${recipients.length} کے واٹس ایپ نمبر دستیاب ہیں (${missingPhoneCount} کے نمبر موجود نہیں)۔ نیچے میسج ایڈٹ کریں، شہر/پیکج فلٹر لگائیں، تصویر اٹیچ کر کے "Copy Image" دبائیں، اور ہر یوزر کو 1 کلک میں بھیجیں!`,
        roman_ur: `Kul ${enriched.length} stores mein se ${recipients.length} ke WhatsApp numbers ready hain (${missingPhoneCount} mein phone save nahi). Neeche city/package filter lagayein, message edit karein, update image attach kar ke "Copy Image" karein, aur har user ko Sent log ke sath WhatsApp bhejein!`,
        en: `${recipients.length} of ${enriched.length} stores have valid WhatsApp numbers (${missingPhoneCount} missing phone). Filter by city or tier, attach & copy your image, and send click-by-click with automatic sent history!`
      }),
      broadcastQueue: {
        id: `bc_${Date.now()}`,
        defaultAudience,
        defaultMessage,
        defaultCityFilter,
        recipients,
        totalShopsCount: enriched.length,
        missingPhoneCount
      },
      verifiedLabel: saVerifiedLabel
    };
  }

  // 1B. SLEEPING / SILENT / INACTIVE STORES FINDER
  const asksSleeping =
    /\b(sleeping|silent|dormant|inactive|not\s+using|login\s+nahi|active\s+nahi|band\s+pare|use\s+nahi\s+kar)\b|غیر\s*فعال/i.test(
      qLower
    );
  if (asksSleeping) {
    const daysMatch = qLower.match(/(\d{1,3})\s*(?:days?|din|dino)/i);
    const thresholdDays = daysMatch ? Math.max(1, Math.min(180, parseInt(daysMatch[1], 10))) : 7;
    const cutoff = nowMs - thresholdDays * dayMs;

    const sleeping = enriched
      .filter(e => e.shop.is_active && Math.max(e.lastActivityMs, e.createdMs) < cutoff)
      .sort((a, b) => Math.max(a.lastActivityMs, a.createdMs) - Math.max(b.lastActivityMs, b.createdMs));

    return {
      intent: 'super_admin_sleeping_stores',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `${thresholdDays}+ دن سے غیر فعال (Sleeping) اسٹورز (${sleeping.length})`,
        roman_ur: `${thresholdDays}+ Din se Sleeping / Inactive Stores (${sleeping.length})`,
        en: `Sleeping Stores (${thresholdDays}+ Days Inactive: ${sleeping.length})`
      }),
      body:
        sleeping.length === 0
          ? pickTri(mode, {
              ur: `شاباش! پچھلے ${thresholdDays} دنوں میں کوئی بھی ایکٹو اسٹور سست یا غیر فعال نہیں ہے۔`,
              roman_ur: `Shabash! Pichle ${thresholdDays} dinon mein koi bhi active store sleeping nahi hai — sab shops app use kar rahi hain.`,
              en: `Great news! No active stores have been idle for ${thresholdDays}+ days.`
            })
          : pickTri(mode, {
              ur: `${sleeping.length} اسٹورز پچھلے ${thresholdDays} دنوں سے استعمال میں نہیں آئے:`,
              roman_ur: `Yeh ${sleeping.length} active stores pichle ${thresholdDays}+ dinon se login/sync nahi hue:`,
              en: `${sleeping.length} active store(s) have had no activity in the last ${thresholdDays}+ days:`
            }),
      rows: [
        { label: `Total Sleeping (${thresholdDays}d+)`, value: `${sleeping.length} / ${enriched.length}`, emphasis: sleeping.length > 0 ? 'warning' : 'positive' },
        ...sleeping.slice(0, 8).map(item => ({
          label: `${item.shop.shop_name} (${item.effectivePkg.toUpperCase()})`,
          value: `Last: ${formatShortDate(Math.max(item.lastActivityMs, item.createdMs))}${item.shop.phone ? ` · ${item.shop.phone}` : ''}`,
          emphasis: 'warning' as const
        }))
      ],
      verifiedLabel: saVerifiedLabel
    };
  }

  // 1C. HEAVY QUOTA USERS LEADERBOARD
  const asksHeavyQuota =
    /\b(quota|heavy|firebase\s*(?:reads?|writes?|usage)|netlify\s*(?:req|requests?|usage)|sabse\s+zyada\s+use|top\s+usage)\b|کوٹہ|فائربیس/i.test(
      qLower
    );
  if (asksHeavyQuota) {
    const ranked = [...enriched]
      .map(e => ({
        ...e,
        score: e.fbReads24h + e.fbWrites24h * 3 + e.netlifyReq24h
      }))
      .filter(e => e.score > 0)
      .sort((a, b) => b.score - a.score);

    const totalReads = enriched.reduce((s, e) => s + e.fbReads24h, 0);
    const totalWrites = enriched.reduce((s, e) => s + e.fbWrites24h, 0);
    const totalNetlify = enriched.reduce((s, e) => s + e.netlifyReq24h, 0);

    return {
      intent: 'super_admin_quota_leaders',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: 'ٹاپ ہیوی کوٹہ استعمال کرنے والے اسٹورز (24 گھنٹے)',
        roman_ur: 'Top Heavy Quota Users (Last 24h)',
        en: 'Top Heavy Quota Users (Last 24h)'
      }),
      body: pickTri(mode, {
        ur: `24 گھنٹوں کا مجموعی استعمال: ${totalReads.toLocaleString()} Reads, ${totalWrites.toLocaleString()} Writes, ${totalNetlify.toLocaleString()} Netlify Req.`,
        roman_ur: `24h Kul Traffic: ${totalReads.toLocaleString()} FB Reads, ${totalWrites.toLocaleString()} FB Writes, ${totalNetlify.toLocaleString()} Netlify Req.`,
        en: `24h Platform Totals: ${totalReads.toLocaleString()} FB Reads, ${totalWrites.toLocaleString()} FB Writes, ${totalNetlify.toLocaleString()} Netlify Requests.`
      }),
      rows: [
        { label: 'Active Heavy Shops Tracked', value: String(ranked.length) },
        ...ranked.slice(0, 7).map((item, idx) => ({
          label: `${idx + 1}. ${item.shop.shop_name}`,
          value: `R:${item.fbReads24h.toLocaleString()} · W:${item.fbWrites24h.toLocaleString()} · Net:${item.netlifyReq24h.toLocaleString()}`,
          emphasis: item.fbReads24h > 2500 || item.fbWrites24h > 500 ? ('danger' as const) : ('warning' as const)
        }))
      ],
      verifiedLabel: saVerifiedLabel
    };
  }

  // 1D. TRIAL-TO-PAID CONVERSION TRACKER
  const asksTrial = /\b(trial|conversion|convert|paid\s+rate)\b|ٹرائل/i.test(qLower);
  if (asksTrial) {
    const trialStores = enriched.filter(e => e.isTrial);
    const paidStores = enriched.filter(e => e.effectivePkg !== 'free' && !e.isTrial);
    const expiredTrials = enriched.filter(e => e.isTrial && e.isExpired);
    const convBase = trialStores.length + paidStores.length;
    const convRate = convBase > 0 ? Math.round((paidStores.length / convBase) * 100) : 0;

    return {
      intent: 'super_admin_trial_conversion',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: 'ٹرائل سے پیڈ کنورژن رپورٹ',
        roman_ur: 'Trial-to-Paid Conversion Tracker',
        en: 'Trial-to-Paid Conversion Tracker'
      }),
      body: pickTri(mode, {
        ur: `اس وقت ${trialStores.length} اسٹورز ٹرائل پر اور ${paidStores.length} مکمل پیڈ پیکج پر ہیں (${convRate}% کنورژن ریٹ)۔`,
        roman_ur: `Is waqt ${trialStores.length} Trial accounts aur ${paidStores.length} Full Paid accounts hain (Conversion Rate: ${convRate}%).`,
        en: `Currently ${trialStores.length} active/past trials and ${paidStores.length} full paid stores (${convRate}% conversion rate).`
      }),
      rows: [
        { label: 'Full Paid Stores (Basic + Pro)', value: String(paidStores.length), emphasis: 'positive' },
        { label: 'Trial Stores', value: String(trialStores.length), emphasis: 'warning' },
        { label: 'Expired Trials (Follow-up Ready)', value: String(expiredTrials.length), emphasis: expiredTrials.length > 0 ? 'danger' : 'neutral' },
        { label: 'Trial -> Paid Conversion', value: `${convRate}%`, emphasis: 'positive' }
      ],
      verifiedLabel: saVerifiedLabel
    };
  }

  // 2. SPECIFIC N-DAYS / TODAY / YESTERDAY SIGNUP REPORT
  const customDaysMatch =
    qLower.match(
      /(?:last|past|pichl[aeiy]|is|in|guzashta|recent)\s+(\d{1,3})\s*(?:days?|din(?:on)?|dino|roz|d)\b/i
    ) ||
    qLower.match(/(\d{1,3})\s*(?:days?|din(?:on)?|dino|roz)\s*(?:mein|me|k|ke|ka|andar|users?|shops?|stores?|naye|new)/i) ||
    q.match(/پچھلے\s*(\d{1,3})\s*دن/);

  const asksTodayUsers =
    /\b(aaj\s+(?:kaun|kon|kitne|kitnay)\s*(?:sa\s*)?(?:new\s*)?(?:user|users|shop|shops|store|stores)|today'?s?\s*(?:new\s*)?(?:users?|signups?|shops?|stores?)|aaj\s+new\s+user)\b|آج\s*(?:کتنے|کون\s*سا)\s*(?:نیا\s*)?یوزر/i.test(
      qLower
    );
  const asksYesterdayUsers =
    /\b(kal\s+(?:kaun|kon|kitne|kitnay)\s*(?:new\s*)?(?:user|users|shop|shops)|yesterday'?s?\s*(?:new\s*)?(?:users?|signups?|shops?))\b|کل\s*کتنے\s*یوزر/i.test(
      qLower
    );

  if (customDaysMatch || asksTodayUsers || asksYesterdayUsers) {
    const windowDays = customDaysMatch ? Math.max(1, Math.min(365, parseInt(customDaysMatch[1], 10))) : 1;
    let matched: EnrichedShopRecord[] = [];
    let periodLabelUr = '';
    let periodLabelRoman = '';
    let periodLabelEn = '';

    if (asksTodayUsers && !customDaysMatch) {
      const todayKey = now.toISOString().slice(0, 10);
      matched = enriched.filter(e => e.shop.created_at?.slice(0, 10) === todayKey);
      periodLabelUr = `آج (${todayKey})`;
      periodLabelRoman = `Aaj (${todayKey})`;
      periodLabelEn = `Today (${todayKey})`;
    } else if (asksYesterdayUsers && !customDaysMatch) {
      const yestKey = new Date(nowMs - dayMs).toISOString().slice(0, 10);
      matched = enriched.filter(e => e.shop.created_at?.slice(0, 10) === yestKey);
      periodLabelUr = `کل (${yestKey})`;
      periodLabelRoman = `Kal (${yestKey})`;
      periodLabelEn = `Yesterday (${yestKey})`;
    } else {
      const cutoffMs = nowMs - windowDays * dayMs;
      matched = enriched.filter(e => e.createdMs >= cutoffMs);
      periodLabelUr = `پچھلے ${windowDays} دنوں میں`;
      periodLabelRoman = `Pichle ${windowDays} Dinon Mein`;
      periodLabelEn = `Last ${windowDays} Days`;
    }

    matched.sort((a, b) => b.createdMs - a.createdMs);
    const freeC = matched.filter(e => e.effectivePkg === 'free').length;
    const basicC = matched.filter(e => e.effectivePkg === 'basic').length;
    const proC = matched.filter(e => e.effectivePkg === 'pro').length;

    const rows: SmartAssistantRow[] = [
      {
        label: pickTri(mode, { ur: 'نئے رجسٹرڈ اسٹورز', roman_ur: 'Naye Registered Stores', en: 'New Registered Stores' }),
        value: `${matched.length} / ${enriched.length}`,
        emphasis: matched.length > 0 ? 'positive' : 'neutral'
      },
      {
        label: pickTri(mode, { ur: 'پیکج تقسیم (Free / Basic / Pro)', roman_ur: 'Packages (Free / Basic / Pro)', en: 'Packages (Free / Basic / Pro)' }),
        value: `${freeC} / ${basicC} / ${proC}`
      }
    ];

    for (const item of matched.slice(0, 8)) {
      rows.push({
        label: `${item.shop.shop_name} (${item.shop.owner_name || 'Owner'})`,
        value: `${item.effectivePkg.toUpperCase()} · ${formatShortDate(item.createdMs)}`,
        emphasis: item.effectivePkg === 'pro' ? 'positive' : 'neutral'
      });
    }

    return {
      intent: 'super_admin_window_users',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `${periodLabelUr} نئے یوزرز (${matched.length})`,
        roman_ur: `${periodLabelRoman} Naye Users (${matched.length})`,
        en: `New Users — ${periodLabelEn} (${matched.length})`
      }),
      body:
        matched.length === 0
          ? pickTri(mode, {
              ur: `${periodLabelUr} کوئی نیا اسٹور رجسٹر نہیں ہوا۔ کل رجسٹرڈ اسٹورز ${enriched.length} ہیں۔`,
              roman_ur: `${periodLabelRoman} koi naya store register nahi hua. Kul registered stores ${enriched.length} hain.`,
              en: `No new stores registered during ${periodLabelEn}. Total registered stores: ${enriched.length}.`
            })
          : pickTri(mode, {
              ur: `${periodLabelUr} کل ${matched.length} نئے اسٹورز نے جوائن کیا۔ تازہ ترین تفصیل:`,
              roman_ur: `${periodLabelRoman} kul ${matched.length} naye stores aaye hain. Taza tareen list:`,
              en: `${matched.length} new store(s) joined in ${periodLabelEn}. Latest signups:`
            }),
      rows,
      verifiedLabel: saVerifiedLabel
    };
  }

  // 3. NEW USERS VS OLD USERS BREAKDOWN
  const asksNewVsOld =
    /\b(new\s+(?:users?|shops?|stores?)\s*(?:vs|and|aur|or)\s*old|old\s+(?:users?|shops?|stores?)|new\s+(?:users?|shops?|stores?)\s*kitne|naye\s*(?:aur|vs)?\s*purane|purane\s*(?:users?|shops?|stores?)|kaun\s+sa\s+user\s+kab\s+aaya|user\s+kab\s+aaya)\b|نئے\s*اور\s*پرانے|پرانے\s*یوزر|کب\s*آیا/i.test(
      qLower
    );

  if (asksNewVsOld) {
    const d7 = nowMs - 7 * dayMs;
    const d15 = nowMs - 15 * dayMs;
    const d30 = nowMs - 30 * dayMs;
    const new7 = enriched.filter(e => e.createdMs >= d7);
    const new15 = enriched.filter(e => e.createdMs >= d15);
    const new30 = enriched.filter(e => e.createdMs >= d30);
    const oldOver30 = enriched.filter(e => e.createdMs < d30);

    const latest5 = [...enriched].sort((a, b) => b.createdMs - a.createdMs).slice(0, 6);

    const rows: SmartAssistantRow[] = [
      {
        label: pickTri(mode, { ur: 'نئے یوزرز (پچھلے 7 دن)', roman_ur: 'New Users (Last 7 Days)', en: 'New Users (Last 7 Days)' }),
        value: String(new7.length),
        emphasis: new7.length > 0 ? 'positive' : 'neutral'
      },
      {
        label: pickTri(mode, { ur: 'نئے یوزرز (پچھلے 15 دن)', roman_ur: 'New Users (Last 15 Days)', en: 'New Users (Last 15 Days)' }),
        value: String(new15.length)
      },
      {
        label: pickTri(mode, { ur: 'نئے یوزرز (پچھلے 30 دن)', roman_ur: 'New Users (Last 30 Days)', en: 'New Users (Last 30 Days)' }),
        value: String(new30.length),
        emphasis: 'positive'
      },
      {
        label: pickTri(mode, { ur: 'پرانے یوزرز (30 دن سے زیادہ)', roman_ur: 'Old Users (30+ Days)', en: 'Old Users (30+ Days)' }),
        value: String(oldOver30.length)
      }
    ];

    for (const item of latest5) {
      rows.push({
        label: `Latest: ${item.shop.shop_name}`,
        value: `${formatShortDate(item.createdMs)} · ${item.effectivePkg.toUpperCase()}`
      });
    }

    return {
      intent: 'super_admin_new_vs_old',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: 'نئے اور پرانے یوزرز کا ریکارڈ',
        roman_ur: 'New vs Old Users Breakdown',
        en: 'New vs Old Users Breakdown'
      }),
      body: pickTri(mode, {
        ur: `کل ${enriched.length} اسٹورز میں سے ${new30.length} نئے (30 دن کے اندر) اور ${oldOver30.length} پرانے یوزرز ہیں۔`,
        roman_ur: `Kul ${enriched.length} stores mein se ${new30.length} New Users (pichle 30 din) aur ${oldOver30.length} Old Users (30 din se purane) hain.`,
        en: `Out of ${enriched.length} total stores, ${new30.length} are New (last 30 days) and ${oldOver30.length} are Old (30+ days).`
      }),
      rows,
      verifiedLabel: saVerifiedLabel
    };
  }

  // 4. PACKAGE TIER REPORT (FREE / BASIC / PRO)
  const asksPackages =
    /\b(free\s*(?:package|plan|users?|shops?|stores?)|basic\s*(?:package|plan|users?|shops?|stores?)|pro\s*(?:package|plan|users?|shops?|stores?)|paid\s*(?:users?|shops?|stores?)|package\s*(?:breakdown|summary|users?|kitne|hisab)|packages?\s+par\s+kitne)\b|فری\s*(?:یوزر|پیکج)|بیسک\s*(?:یوزر|پیکج)|پرو\s*(?:یوزر|پیکج)|پیکجز/i.test(
      qLower
    );

  if (asksPackages) {
    const freeList = enriched.filter(e => e.effectivePkg === 'free');
    const basicList = enriched.filter(e => e.effectivePkg === 'basic');
    const proList = enriched.filter(e => e.effectivePkg === 'pro');

    const wantsOnlyPro = /\bpro\b|پرو/i.test(qLower) && !/\b(free|basic)\b|فری|بیسک/i.test(qLower);
    const wantsOnlyBasic = /\bbasic\b|بیسک/i.test(qLower) && !/\b(free|pro)\b|فری|پرو/i.test(qLower);
    const wantsOnlyFree = /\bfree\b|فری/i.test(qLower) && !/\b(basic|pro)\b|بیسک|پرو/i.test(qLower);

    const rows: SmartAssistantRow[] = [
      {
        label: 'FREE Package Users',
        value: `${freeList.length} (${enriched.length ? Math.round((freeList.length / enriched.length) * 100) : 0}%)`
      },
      {
        label: 'BASIC Package Users',
        value: `${basicList.length} (${enriched.length ? Math.round((basicList.length / enriched.length) * 100) : 0}%)`,
        emphasis: basicList.length > 0 ? 'positive' : 'neutral'
      },
      {
        label: 'PRO Package Users',
        value: `${proList.length} (${enriched.length ? Math.round((proList.length / enriched.length) * 100) : 0}%)`,
        emphasis: proList.length > 0 ? 'positive' : 'neutral'
      }
    ];

    const focusList = wantsOnlyPro
      ? proList
      : wantsOnlyBasic
      ? basicList
      : wantsOnlyFree
      ? freeList
      : [...proList, ...basicList];

    for (const item of focusList.slice(0, 7)) {
      rows.push({
        label: `${item.shop.shop_name} (${item.effectivePkg.toUpperCase()})`,
        value: item.formattedExpiry
          ? `Exp: ${item.formattedExpiry}`
          : formatShortDate(item.createdMs),
        emphasis: item.isExpired ? 'danger' : item.isExpiringSoon ? 'warning' : 'neutral'
      });
    }

    const focusTitle = wantsOnlyPro
      ? `PRO Package Users (${proList.length})`
      : wantsOnlyBasic
      ? `BASIC Package Users (${basicList.length})`
      : wantsOnlyFree
      ? `FREE Package Users (${freeList.length})`
      : `Packages Breakdown (${enriched.length} Stores)`;

    return {
      intent: 'super_admin_packages_breakdown',
      langMode: mode,
      usesRecords: true,
      title: focusTitle,
      body: pickTri(mode, {
        ur: `کل ${enriched.length} اسٹورز: فری ${freeList.length}، بیسک ${basicList.length} اور پرو ${proList.length} (کل پیڈ: ${basicList.length + proList.length})۔`,
        roman_ur: `Kul ${enriched.length} stores: Free ${freeList.length}, Basic ${basicList.length}, aur Pro ${proList.length} (Kul Paid: ${basicList.length + proList.length}).`,
        en: `Total ${enriched.length} stores: ${freeList.length} Free, ${basicList.length} Basic, and ${proList.length} Pro (${basicList.length + proList.length} Paid).`
      }),
      rows,
      verifiedLabel: saVerifiedLabel
    };
  }

  // 5. EXPIRING SOON / EXPIRED / LOCKED / INACTIVE STORES
  const asksAttention =
    /\b(expir(?:ing|ed)?|khatam\s+hone|renew|lock(?:ed)?|suspend(?:ed)?|band\s+(?:shop|store|account)|inactive|active\s+nahi)\b|ایکسپائر|لاکڈ|بند\s*اکاؤنٹ/i.test(
      qLower
    );

  if (asksAttention) {
    const locked = enriched.filter(e => !e.shop.is_active);
    const expired = enriched.filter(e => e.shop.is_active && e.isExpired);
    const expiringSoon = enriched.filter(e => e.shop.is_active && e.isExpiringSoon);
    const inactive7d = enriched.filter(
      e => e.shop.is_active && Math.max(e.lastActivityMs, e.createdMs) < nowMs - 7 * dayMs
    );

    const rows: SmartAssistantRow[] = [
      { label: 'Locked / Suspended Stores', value: String(locked.length), emphasis: locked.length > 0 ? 'danger' : 'positive' },
      { label: 'Expired Paid Packages', value: String(expired.length), emphasis: expired.length > 0 ? 'danger' : 'positive' },
      { label: 'Expiring Within 14 Days', value: String(expiringSoon.length), emphasis: expiringSoon.length > 0 ? 'warning' : 'positive' },
      { label: 'Inactive (7+ Days)', value: String(inactive7d.length), emphasis: inactive7d.length > 0 ? 'warning' : 'neutral' }
    ];

    const urgent = [...expired, ...expiringSoon, ...locked].slice(0, 6);
    for (const item of urgent) {
      rows.push({
        label: item.shop.shop_name,
        value: !item.shop.is_active
          ? 'LOCKED'
          : item.isExpired
          ? `EXPIRED (${item.configuredPkg.toUpperCase()})`
          : `${item.remainingDays ?? '?'}d left (${item.configuredPkg.toUpperCase()})`,
        emphasis: !item.shop.is_active || item.isExpired ? 'danger' : 'warning'
      });
    }

    return {
      intent: 'super_admin_attention_stores',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: 'ایکسپائر ہونے والے اور لاکڈ اکاؤنٹس',
        roman_ur: 'Expiring, Expired & Locked Accounts',
        en: 'Expiring, Expired & Locked Accounts'
      }),
      body: pickTri(mode, {
        ur: `${expired.length} پیکج ایکسپائر، ${expiringSoon.length} جلد ایکسپائر ہونے والے، اور ${locked.length} اسٹورز لاک ہیں۔`,
        roman_ur: `${expired.length} packages expire ho chuke hain, ${expiringSoon.length} agle 14 dinon mein expire hone wale hain, aur ${locked.length} stores locked hain.`,
        en: `${expired.length} expired, ${expiringSoon.length} expiring within 14 days, and ${locked.length} locked stores.`
      }),
      rows,
      verifiedLabel: saVerifiedLabel
    };
  }

  // 6. TOTAL USERS / PLATFORM SUMMARY
  const asksTotalPlatform =
    /\b(total\s*(?:users?|shops?|stores?|accounts?|customers?\s*on\s*platform)|kitne\s*(?:users?|shops?|stores?)|all\s*(?:users?|shops?|stores?)|platform\s*(?:summary|stats|report|overview|haal)|kitnay\s*(?:users?|shops?|stores?))\b|کل\s*(?:یوزرز|اسٹورز|دکانیں)|کتنے\s*(?:یوزرز|اسٹورز)/i.test(
      qLower
    );

  if (asksTotalPlatform) {
    const activeCount = enriched.filter(e => e.shop.is_active).length;
    const lockedCount = enriched.length - activeCount;
    const freeCount = enriched.filter(e => e.effectivePkg === 'free').length;
    const basicCount = enriched.filter(e => e.effectivePkg === 'basic').length;
    const proCount = enriched.filter(e => e.effectivePkg === 'pro').length;
    const new7 = enriched.filter(e => e.createdMs >= nowMs - 7 * dayMs).length;
    const new30 = enriched.filter(e => e.createdMs >= nowMs - 30 * dayMs).length;
    const totalStaff = enriched.reduce((sum, e) => sum + (Number(e.shop.total_staff) || 0), 0);
    const withPhone = enriched.filter(e => Boolean(e.waPhone)).length;

    return {
      intent: 'super_admin_platform_overview',
      langMode: mode,
      usesRecords: true,
      title: pickTri(mode, {
        ur: `پلیٹ فارم خلاصہ — کل ${enriched.length} اسٹورز`,
        roman_ur: `Platform Summary — Kul ${enriched.length} Stores`,
        en: `Platform Summary — ${enriched.length} Total Stores`
      }),
      body: pickTri(mode, {
        ur: `اس وقت کل ${enriched.length} رجسٹرڈ اسٹورز (${activeCount} ایکٹو، ${lockedCount} لاکڈ) اور ${totalStaff} اسٹاف اکاؤنٹس موجود ہیں۔`,
        roman_ur: `Is waqt kul ${enriched.length} registered stores (${activeCount} active, ${lockedCount} locked) aur ${totalStaff} staff accounts mojood hain.`,
        en: `There are currently ${enriched.length} registered stores (${activeCount} active, ${lockedCount} locked) and ${totalStaff} staff accounts.`
      }),
      rows: [
        { label: 'Total Registered Stores', value: String(enriched.length), emphasis: 'positive' },
        { label: 'Active / Locked Stores', value: `${activeCount} Active · ${lockedCount} Locked` },
        { label: 'Free / Basic / Pro', value: `${freeCount} Free · ${basicCount} Basic · ${proCount} Pro`, emphasis: 'positive' },
        { label: 'New Signups (7d / 30d)', value: `${new7} (7d) · ${new30} (30d)` },
        { label: 'WhatsApp Numbers Available', value: `${withPhone} / ${enriched.length}` }
      ],
      verifiedLabel: saVerifiedLabel
    };
  }

  // 7. SPECIFIC SHOP LOOKUP BY NAME / OWNER / EMAIL / PHONE
  const shopLookupMatch = q.match(
    /^(?:shop|store|user|owner)\s+(?:info|check|detail|details|find|search|batao)\s+(.+)$/i
  );
  if (shopLookupMatch && shopLookupMatch[1].trim().length >= 2) {
    const term = shopLookupMatch[1].trim().toLowerCase();
    const hits = enriched.filter(
      e =>
        (e.shop.shop_name || '').toLowerCase().includes(term) ||
        (e.shop.owner_name || '').toLowerCase().includes(term) ||
        (e.shop.owner_email || '').toLowerCase().includes(term) ||
        (e.shop.phone || '').includes(term)
    );

    if (hits.length === 0) {
      return {
        intent: 'super_admin_shop_lookup_empty',
        langMode: mode,
        title: pickTri(mode, { ur: 'اسٹور نہیں ملا', roman_ur: 'Store Nahi Mila', en: 'Store Not Found' }),
        body: pickTri(mode, {
          ur: `"${shopLookupMatch[1].trim()}" کے نام سے کوئی رجسٹرڈ اسٹور نہیں ملا۔`,
          roman_ur: `"${shopLookupMatch[1].trim()}" ke naam se koi registered store nahi mila.`,
          en: `No registered store matched "${shopLookupMatch[1].trim()}".`
        }),
        verifiedLabel: saVerifiedLabel
      };
    }

    const top = hits[0];
    const rows: SmartAssistantRow[] = [
      { label: 'Shop Name', value: top.shop.shop_name },
      { label: 'Owner Name', value: top.shop.owner_name || 'N/A' },
      { label: 'Email', value: top.shop.owner_email || 'N/A' },
      { label: 'Phone', value: top.shop.phone || 'Not saved' },
      {
        label: 'Package & Status',
        value: `${top.effectivePkg.toUpperCase()} · ${top.shop.is_active ? 'Active' : 'LOCKED'}`,
        emphasis: top.shop.is_active ? 'positive' : 'danger'
      },
      { label: 'Joined Date', value: formatShortDate(top.createdMs) }
    ];
    if (top.formattedExpiry) {
      rows.push({ label: 'Package Expiry', value: top.formattedExpiry });
    }

    const msgText = formatBroadcastMessageForShop(buildDefaultUpdateTemplate(mode), {
      ownerName: top.shop.owner_name,
      shopName: top.shop.shop_name,
      packageType: top.effectivePkg,
      formattedExpiry: top.formattedExpiry || undefined
    });

    return {
      intent: 'super_admin_shop_lookup',
      langMode: mode,
      usesRecords: true,
      title: `${top.shop.shop_name}${hits.length > 1 ? ` (+${hits.length - 1} more)` : ''}`,
      body: pickTri(mode, {
        ur: `${top.shop.shop_name} کی مکمل تفصیل:`,
        roman_ur: `${top.shop.shop_name} ki tafseel:`,
        en: `Details for ${top.shop.shop_name}:`
      }),
      rows,
      whatsappReminder: top.waPhone
        ? {
            accountType: 'customer',
            partyName: top.shop.owner_name || top.shop.shop_name,
            phone: top.shop.phone,
            messageText: msgText,
            whatsappUrl: `https://wa.me/${top.waPhone}?text=${encodeURIComponent(msgText)}`
          }
        : undefined,
      verifiedLabel: saVerifiedLabel
    };
  }

  return null;
}
