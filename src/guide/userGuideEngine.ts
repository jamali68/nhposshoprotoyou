/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ALL_CONTROLLABLE_MODULES } from '../superadmin/superAdminService';
import {
  ALLOWLISTED_ACTION_VIEWS,
  GuideCategory,
  GuideChapter,
  GuideChecklistItem,
  GuideGroup,
  GuideRole,
  GuideSearchMatch,
  ModuleLockChecker,
  SafeGuideActionView
} from './types';
import { USER_GUIDE_UNIVERSAL_CHAPTERS } from './userGuideUniversal';
import { USER_GUIDE_KARYANA_PACK } from './userGuideKaryanaPack';
import { USER_GUIDE_JAZZCASH_LOAD_PACK } from './userGuideJazzCashLoadPack';
import { DAY_ONE_SETUP_CHECKLIST, USER_GUIDE_ROLES_CHAPTERS } from './userGuideRoles';

export const CURRENT_GUIDE_VERSION = '18.6.0';

export const GUIDE_GROUPS: Array<{
  id: 'all' | GuideGroup;
  labelEn: string;
  labelUr: string;
}> = [
  { id: 'all', labelEn: 'All Sections', labelUr: 'تمام سیکشنز' },
  { id: 'daily-ops', labelEn: 'Daily Operations', labelUr: 'روزمرہ کام' },
  { id: 'karyana-khata', labelEn: 'Karyana & Khata', labelUr: 'کریانہ اور کھاتہ' },
  { id: 'jazzcash-load', labelEn: 'JazzCash & Load', labelUr: 'جاز کیش اور لوڈ' },
  { id: 'inventory', labelEn: 'Stock & Prices', labelUr: 'اسٹاک اور ریٹ' },
  { id: 'reports-backup', labelEn: 'Reports & Vault', labelUr: 'رپورٹس اور بیک اپ' },
  { id: 'roles', labelEn: 'Role Guides', labelUr: 'عملہ گائیڈز' }
];

export function normalizeGuideRole(rawRole?: string | null, isGoogleUser?: boolean): GuideRole {
  const clean = (rawRole || '').trim().toLowerCase();
  if (isGoogleUser || clean === 'admin' || clean === 'owner' || clean === 'super_admin') {
    return 'admin';
  }
  if (clean === 'manager') return 'manager';
  if (clean === 'salesman') return 'salesman';
  if (clean === 'user') return 'user';
  return 'cashier';
}

export function isAllowlistedActionView(view: string): view is SafeGuideActionView {
  return ALLOWLISTED_ACTION_VIEWS.has(view as SafeGuideActionView);
}

/**
 * Auto-Sync Guard:
 * Merges all hand-crafted modular guide packs AND automatically synthesizes
 * a clean bilingual fallback chapter for any future module added to
 * ALL_CONTROLLABLE_MODULES that does not yet have a manual guide chapter.
 */
export function getAllRegisteredChapters(
  extraModules: ReadonlyArray<{
    id: string;
    label: string;
    urduLabel: string;
    description: string;
  }> = ALL_CONTROLLABLE_MODULES
): GuideChapter[] {
  const manualChapters: GuideChapter[] = [
    ...USER_GUIDE_UNIVERSAL_CHAPTERS,
    ...USER_GUIDE_KARYANA_PACK,
    ...USER_GUIDE_JAZZCASH_LOAD_PACK,
    ...USER_GUIDE_ROLES_CHAPTERS
  ];

  const coveredModuleIds = new Set<string>(manualChapters.map(ch => ch.moduleId));
  const autoChapters: GuideChapter[] = [];
  let nextOrder = manualChapters.reduce((max, c) => Math.max(max, c.order), 0) + 1;

  for (const mod of extraModules) {
    if (coveredModuleIds.has(mod.id)) continue;
    const safeView: SafeGuideActionView = isAllowlistedActionView(mod.id) ? mod.id : 'dashboard';
    autoChapters.push({
      id: `auto_${mod.id}`,
      moduleId: mod.id,
      order: nextOrder++,
      group: 'daily-ops',
      categories: ['all'],
      roles: ['admin', 'manager', 'cashier'],
      actionView: safeView,
      titleEn: mod.label,
      titleUr: mod.urduLabel || mod.label,
      summaryEn: mod.description || `Manage ${mod.label} records cleanly inside NH POS Shop.`,
      summaryUr: `${mod.urduLabel || mod.label} کا مکمل ریکارڈ این ایچ پی او ایس شاپ میں باآسانی منظم کریں۔`,
      whenToUseEn: `Open ${mod.label} whenever you need to add, review, or update related shop entries.`,
      whenToUseUr: `متعلقہ ریکارڈ شامل کرنے یا چیک کرنے کیلئے ${mod.urduLabel || mod.label} اسکرین کھولیں۔`,
      steps: [
        {
          headingEn: `Open ${mod.label}`,
          headingUr: `${mod.urduLabel || mod.label} کھولیں`,
          detailEn: `Navigate to ${mod.label} from the sidebar menu or tap Open Screen below.`,
          detailUr: `سائیڈ بار یا نیچے موجود Open Screen بٹن سے ${mod.urduLabel || mod.label} کھولیں۔`
        },
        {
          headingEn: 'Add or Review Offline-First Entries',
          headingUr: 'آف لائن انٹریز شامل یا چیک کریں',
          detailEn: 'Every entry saves instantly on your device and syncs automatically when online.',
          detailUr: 'ہر انٹری پہلے آپ کی ڈیوائس پر محفوظ ہوتی ہے اور آن لائن ہونے پر خودکار سنک ہو جاتی ہے۔'
        }
      ],
      tipsEn: 'Auto-generated guide chapter by NH POS Auto-Sync Guard.',
      tipsUr: 'یہ گائیڈ این ایچ پی او ایس آٹو سنک گارڈ نے خودکار طریقے سے تیار کیا ہے۔',
      exampleEn: `Example: Open "${mod.label}" from the sidebar, enter a shop record, tap Save — the entry immediately appears on your device (even offline) and queues for automatic cloud sync.`,
      exampleUr: `مثال: سائیڈ بار سے "${mod.urduLabel || mod.label}" کھولیں، دکان کی انٹری درج کر کے Save دبائیں — ریکارڈ فوراً آپ کی ڈیوائس پر محفوظ ہو جائے گا اور آن لائن ہونے پر خودکار کلاؤڈ سنک ہو جائے گا۔`,
      faqs: [
        {
          qEn: `How do I access ${mod.label}?`,
          qUr: `${mod.urduLabel || mod.label} کیسے کھولیں؟`,
          aEn: `Select ${mod.label} from the left navigation sidebar if unlocked for your role.`,
          aUr: `اگر آپ کے اکاؤنٹ کیلئے ان لاک ہے تو بائیں سائیڈ بار سے ${mod.urduLabel || mod.label} منتخب کریں۔`
        }
      ],
      keywords: [mod.id, mod.label.toLowerCase(), mod.urduLabel],
      addedInVersion: CURRENT_GUIDE_VERSION,
      autoGenerated: true
    });
  }

  return [...manualChapters, ...autoChapters].sort((a, b) => a.order - b.order);
}

/**
 * Returns strictly filtered chapters for the current user's Role, Category,
 * Group, and Module Lock Status (Super Admin & Store Admin locks respected).
 */
export function getFilteredGuideChapters(options: {
  role: GuideRole;
  group?: 'all' | GuideGroup;
  category?: GuideCategory;
  isModuleUnlocked?: ModuleLockChecker;
  extraModules?: ReadonlyArray<{
    id: string;
    label: string;
    urduLabel: string;
    description: string;
  }>;
}): GuideChapter[] {
  const { role, group = 'all', category = 'all', isModuleUnlocked, extraModules } = options;
  const all = getAllRegisteredChapters(extraModules);

  return all.filter(ch => {
    // 1. Strict Role Isolation
    if (!ch.roles.includes(role)) {
      return false;
    }

    // 2. Strict Global & Admin Feature-Flag / Module Lock Respect
    if (isModuleUnlocked && ch.moduleId !== 'dashboard' && ch.moduleId !== 'user_guide') {
      const check = isModuleUnlocked(ch.moduleId);
      if (!check.unlocked) {
        return false;
      }
    }

    // 3. Allowlisted actionView safety guard
    if (!isAllowlistedActionView(ch.actionView)) {
      return false;
    }

    // 4. Group & Category Isolation
    if (group !== 'all' && ch.group !== group) {
      return false;
    }
    if (category !== 'all' && !ch.categories.includes('all') && !ch.categories.includes(category)) {
      return false;
    }

    return true;
  });
}

export function getWhatsNewChapters(chapters: GuideChapter[]): GuideChapter[] {
  return chapters.filter(ch => {
    const ver = ch.addedInVersion || '18.0.0';
    return ver >= '18.5.0';
  });
}

export function getFilteredChecklist(options: {
  role: GuideRole;
  isModuleUnlocked?: ModuleLockChecker;
}): GuideChecklistItem[] {
  const { role, isModuleUnlocked } = options;
  return DAY_ONE_SETUP_CHECKLIST.filter(item => {
    if (!item.roles.includes(role)) return false;
    if (item.moduleId && isModuleUnlocked) {
      const check = isModuleUnlocked(item.moduleId);
      if (!check.unlocked) return false;
    }
    return isAllowlistedActionView(item.actionView);
  }).sort((a, b) => a.order - b.order);
}

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'to', 'how', 'do', 'i', 'can', 'a', 'an', 'in', 'on', 'of', 'for', 'my',
  'me', 'what', 'where', 'with', 'and', 'or', 'please', 'tell', 'show', 'give',
  'kaise', 'kesay', 'kese', 'kya', 'keya', 'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'se', 'say',
  'mein', 'main', 'par', 'per', 'batao', 'batayein', 'dikhao', 'karna', 'karein', 'kar', 'ho',
  'مجھے', 'کیسے', 'کیا', 'ہے', 'ہیں', 'کا', 'کی', 'کے', 'کو', 'سے', 'میں', 'پر', 'بتائیں', 'دکھائیں'
]);

export function tokenizeQuery(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s#-]/gu, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t));
}

/**
 * Bilingual keyword-scored search engine used by BOTH the User Guide page
 * AND Stage 4 of the Offline Smart Assistant.
 */
export function searchGuideChapters(
  chapters: GuideChapter[],
  rawQuery: string,
  limit = 5
): GuideSearchMatch[] {
  const cleanQuery = rawQuery.trim().toLowerCase();
  if (!cleanQuery) {
    return chapters.slice(0, limit).map(chapter => ({ chapter, score: 1 }));
  }

  const tokens = tokenizeQuery(cleanQuery);
  const effectiveTokens = tokens.length > 0 ? tokens : [cleanQuery];

  const matches: GuideSearchMatch[] = [];

  for (const ch of chapters) {
    let score = 0;
    const titleHay = `${ch.titleEn} ${ch.titleUr} ${ch.id} ${ch.moduleId}`.toLowerCase();
    const summaryHay = `${ch.summaryEn} ${ch.summaryUr} ${ch.whenToUseEn} ${ch.whenToUseUr}`.toLowerCase();
    const exampleHay = `${ch.exampleEn || ''} ${ch.exampleUr || ''}`.toLowerCase();
    const keywordsHay = (ch.keywords || []).join(' ').toLowerCase();
    const stepsHay = ch.steps
      .map(s => `${s.headingEn} ${s.headingUr} ${s.detailEn} ${s.detailUr}`)
      .join(' ')
      .toLowerCase();

    if (titleHay.includes(cleanQuery)) score += 18;
    if (keywordsHay.includes(cleanQuery)) score += 14;
    if (summaryHay.includes(cleanQuery)) score += 10;
    if (exampleHay && exampleHay.includes(cleanQuery)) score += 8;

    for (const tok of effectiveTokens) {
      if (titleHay.includes(tok)) score += 8;
      if (keywordsHay.includes(tok)) score += 7;
      if (summaryHay.includes(tok)) score += 4;
      if (stepsHay.includes(tok)) score += 3;
      if (exampleHay && exampleHay.includes(tok)) score += 2;
    }

    let bestFaq: GuideSearchMatch['matchedFaq'];
    let bestFaqScore = 0;
    for (const faq of ch.faqs) {
      const faqHay = `${faq.qEn} ${faq.qUr} ${faq.aEn} ${faq.aUr}`.toLowerCase();
      let fScore = 0;
      if (faqHay.includes(cleanQuery)) fScore += 14;
      for (const tok of effectiveTokens) {
        if (faqHay.includes(tok)) fScore += 5;
      }
      if (fScore > bestFaqScore) {
        bestFaqScore = fScore;
        bestFaq = faq;
      }
    }

    score += bestFaqScore;

    if (score > 0) {
      matches.push({
        chapter: ch,
        score,
        matchedFaq: bestFaqScore >= 5 ? bestFaq : undefined
      });
    }
  }

  return matches
    .sort((a, b) => b.score - a.score || a.chapter.order - b.chapter.order)
    .slice(0, limit);
}

/**
 * Persists Day-1 setup checklist completion per shop in localStorage (0 cloud writes).
 */
export function loadCompletedChecklistIds(shopId?: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = `nh_guide_checklist_${shopId || 'default'}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCompletedChecklistIds(ids: string[], shopId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `nh_guide_checklist_${shopId || 'default'}`;
    window.localStorage.setItem(key, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore private-mode storage quota errors safely
  }
}
