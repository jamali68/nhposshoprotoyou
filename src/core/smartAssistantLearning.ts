/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { limit } from 'firebase/firestore';
import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where
} from '../firebase';
import { AssistantLangMode, normalizeQueryFuzzy } from './smartAssistantDictionary';
import { fuzzyTextMatch } from './smartAssistantAdvanced';

/* -------------------------------------------------------------------------- */
/* Structured Firestore Error Reporting (Per Firebase Integration Policy)     */
/* -------------------------------------------------------------------------- */

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const user = auth.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map(p => ({
          providerId: p.providerId,
          email: p.email
        })) || []
    }
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/* -------------------------------------------------------------------------- */
/* Types & Storage Constants                                                  */
/* -------------------------------------------------------------------------- */

export type AiBotFeedbackKind = 'unanswered' | 'thumbs_down' | 'pain_point' | 'frustration';
export type AiBotFeedbackPriority = 'normal' | 'high';
export type AiBotFeedbackStatus = 'open' | 'taught' | 'resolved';

export interface AiBotFeedbackEntry {
  id: string;
  normalized_key: string;
  masked_query: string;
  kind: AiBotFeedbackKind;
  priority: AiBotFeedbackPriority;
  status: AiBotFeedbackStatus;
  ask_count: number;
  lang_mode: AssistantLangMode;
  shop_id: string;
  shop_name: string;
  user_role: string;
  user_note?: string;
  bot_reply_title?: string;
  created_at: string;
  updated_at: string;
}

export interface SmartAssistantTaughtQaRule {
  id: string;
  keywords: string[];
  sample_question: string;
  title_roman: string;
  title_ur: string;
  title_en: string;
  answer_roman: string;
  answer_ur: string;
  answer_en: string;
  steps_roman?: string;
  steps_ur?: string;
  steps_en?: string;
  is_active: boolean;
  source_feedback_id?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export const AI_BOT_FEEDBACK_COLLECTION = 'ai_bot_feedback';
export const AI_BOT_CUSTOM_QA_COLLECTION = 'ai_bot_custom_qa';

const FEEDBACK_QUEUE_STORAGE_KEY = 'nh_smart_bot_feedback_queue_v1';
const FEEDBACK_RECENT_COOLDOWN_KEY = 'nh_smart_bot_feedback_cooldown_v1';
const TAUGHT_QA_CACHE_KEY = 'nh_smart_bot_taught_qa_v1';
const TAUGHT_QA_LAST_FETCH_KEY = 'nh_smart_bot_taught_qa_fetched_at_v1';
const TAUGHT_QA_UPDATED_EVENT = 'nh_smart_bot_taught_qa_updated';

const TAUGHT_QA_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes (quota-friendly)
const MAX_LOCAL_QUEUE_ITEMS = 60;
const SAME_QUERY_COOLDOWN_MS = 10 * 60 * 1000; // Prevent duplicate writes if same shop repeats same gap within 10 mins

/* -------------------------------------------------------------------------- */
/* Privacy Auto-Masking Engine                                                */
/* -------------------------------------------------------------------------- */

/**
 * Masks sensitive PII / financial / credential patterns before storing or syncing
 * any user query or feedback note to the Super Admin Learning Inbox.
 */
export function maskSensitiveQueryText(raw: string): string {
  const input = String(raw || '').trim();
  if (!input) return '';

  let masked = input
    // Email addresses
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email-masked]')
    // Passwords / PINs / OTPs / Secret keys explicitly mentioned after labels
    .replace(
      /\b(password|passcode|pass|pin|otp|secret|code|mpin|tpin)\s*[:=\-]?\s*([a-zA-Z0-9@#$%^&*!?._-]{3,32})/gi,
      '$1: [secret-masked]'
    )
    // Pakistani CNIC (12345-1234567-1)
    .replace(/\b\d{5}[-\s]?\d{7}[-\s]?\d\b/g, '[cnic-masked]')
    // Pakistani / international phone numbers (+92..., 03XX-XXXXXXX, 923XX...)
    .replace(/(?:\+?92|0)3\d{2}[-\s]?\d{7}\b/g, '[phone-masked]')
    .replace(/\+\d{1,3}[-\s]?\d{2,4}[-\s]?\d{6,10}\b/g, '[phone-masked]')
    // Long account / card / IBAN numbers (PK... or 8+ consecutive digits)
    .replace(/\bPK\d{2}[A-Z]{4}\d{10,20}\b/gi, '[iban-masked]')
    .replace(/\b\d{8,20}\b/g, '[number-masked]');

  masked = masked.replace(/\s+/g, ' ').trim();
  return masked.slice(0, 480);
}

export function buildNormalizedFeedbackKey(maskedQuery: string): string {
  const base = normalizeQueryFuzzy(maskedQuery)
    .toLowerCase()
    .replace(/\[[^\]]+\]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!base) return 'general_query';

  const slug = base
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join('_')
    .slice(0, 48);

  // Deterministic lightweight hash so Urdu-only queries also get stable grouping keys
  let hash = 2166136261;
  for (let i = 0; i < base.length; i += 1) {
    hash ^= base.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(36);
  return slug ? `${slug}_${hex}` : `q_${hex}`;
}

export function extractSuggestedKeywords(rawQuestion: string): string[] {
  const stopWords = new Set([
    'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'me', 'par', 'pe', 'ya', 'aur',
    'kya', 'kaise', 'kesay', 'kese', 'karna', 'karein', 'karen', 'karo', 'batao', 'bataen',
    'batayein', 'mujhe', 'mujay', 'mera', 'meri', 'hamara', 'aap', 'ap', 'ye', 'yeh', 'wo',
    'woh', 'is', 'us', 'ko', 'ho', 'hota', 'hoti', 'the', 'is', 'are', 'how', 'to', 'what',
    'can', 'do', 'i', 'my', 'for', 'of', 'in', 'on', 'with', 'please', 'plz', 'pls', 'bhai',
    'yaar', 'sir', 'ji', 'nh', 'pos', 'app', 'bot'
  ]);

  const cleaned = maskSensitiveQueryText(rawQuestion)
    .replace(/\[[^\]]+\]/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const tokens = cleaned
    .split(' ')
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !stopWords.has(t));

  const keywords: string[] = [];
  if (cleaned.length >= 4 && cleaned.length <= 75) {
    keywords.push(cleaned);
  }
  for (const token of tokens) {
    if (!keywords.includes(token) && keywords.length < 10) {
      keywords.push(token);
    }
  }
  return keywords.slice(0, 10);
}

function makeValidDocId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
}

function sanitizeSafeId(raw: string | undefined, fallback: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._@-]/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

/* -------------------------------------------------------------------------- */
/* Local Offline Queue + Firestore Sync for Feedback & Unanswered Queries     */
/* -------------------------------------------------------------------------- */

function loadLocalFeedbackQueue(): AiBotFeedbackEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FEEDBACK_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalFeedbackQueue(items: AiBotFeedbackEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      FEEDBACK_QUEUE_STORAGE_KEY,
      JSON.stringify(items.slice(-MAX_LOCAL_QUEUE_ITEMS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function isWithinCooldown(cooldownKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(FEEDBACK_RECENT_COOLDOWN_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    const last = map[cooldownKey] || 0;
    return Date.now() - last < SAME_QUERY_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function markCooldown(cooldownKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(FEEDBACK_RECENT_COOLDOWN_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    // Prune expired entries
    const next: Record<string, number> = {};
    for (const [k, ts] of Object.entries(map)) {
      if (now - ts < SAME_QUERY_COOLDOWN_MS) {
        next[k] = ts;
      }
    }
    next[cooldownKey] = now;
    window.localStorage.setItem(FEEDBACK_RECENT_COOLDOWN_KEY, JSON.stringify(next));
  } catch {}
}

function buildFeedbackFirestorePayload(entry: AiBotFeedbackEntry): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: entry.id,
    normalized_key: entry.normalized_key.slice(0, 96),
    masked_query: entry.masked_query.slice(0, 480),
    kind: entry.kind,
    priority: entry.priority,
    status: entry.status,
    ask_count: Math.max(1, Math.min(500, Math.round(entry.ask_count || 1))),
    lang_mode: entry.lang_mode,
    shop_id: sanitizeSafeId(entry.shop_id, 'local_shop'),
    shop_name: String(entry.shop_name || 'NH POS Shop').trim().slice(0, 180) || 'NH POS Shop',
    user_role: String(entry.user_role || 'user').trim().slice(0, 40) || 'user',
    created_at: entry.created_at,
    updated_at: entry.updated_at
  };

  if (entry.user_note && entry.user_note.trim()) {
    payload.user_note = maskSensitiveQueryText(entry.user_note).slice(0, 800);
  }
  if (entry.bot_reply_title && entry.bot_reply_title.trim()) {
    payload.bot_reply_title = entry.bot_reply_title.trim().slice(0, 200);
  }
  return payload;
}

/**
 * Logs an unanswered query, frustration alert, thumbs-down, or explicit pain-point note.
 * Privacy-masks the query first, writes to the offline queue, and syncs cleanly to Firestore.
 */
export async function logAiBotFeedbackOrGap(params: {
  rawQuery: string;
  kind: AiBotFeedbackKind;
  priority?: AiBotFeedbackPriority;
  langMode: AssistantLangMode;
  shopId?: string;
  shopName?: string;
  userRole?: string;
  userNote?: string;
  botReplyTitle?: string;
  skipCooldown?: boolean;
}): Promise<{ queued: boolean; synced: boolean; entry?: AiBotFeedbackEntry }> {
  const maskedQuery = maskSensitiveQueryText(params.rawQuery);
  const maskedNote = params.userNote ? maskSensitiveQueryText(params.userNote) : '';

  if (!maskedQuery && !maskedNote) {
    return { queued: false, synced: false };
  }

  const finalQuery = maskedQuery || maskedNote.slice(0, 160);
  const normalizedKey = buildNormalizedFeedbackKey(finalQuery);
  const shopId = sanitizeSafeId(params.shopId, 'local_shop');
  const cooldownKey = `${shopId}:${params.kind}:${normalizedKey}`;

  // Avoid noisy duplicate logging for automatic unanswered captures within 10 mins
  const isManualFeedback =
    params.skipCooldown || params.kind === 'pain_point' || params.kind === 'thumbs_down';
  if (!isManualFeedback && isWithinCooldown(cooldownKey)) {
    return { queued: false, synced: false };
  }

  const nowIso = new Date().toISOString();
  const entry: AiBotFeedbackEntry = {
    id: makeValidDocId('fb'),
    normalized_key: normalizedKey,
    masked_query: finalQuery,
    kind: params.kind,
    priority:
      params.priority ||
      (params.kind === 'frustration' || params.kind === 'pain_point' ? 'high' : 'normal'),
    status: 'open',
    ask_count: 1,
    lang_mode: params.langMode || 'roman_ur',
    shop_id: shopId,
    shop_name: String(params.shopName || 'NH POS Shop').trim().slice(0, 180) || 'NH POS Shop',
    user_role: String(params.userRole || 'user').trim().slice(0, 40) || 'user',
    ...(maskedNote ? { user_note: maskedNote.slice(0, 800) } : {}),
    ...(params.botReplyTitle ? { bot_reply_title: params.botReplyTitle.trim().slice(0, 200) } : {}),
    created_at: nowIso,
    updated_at: nowIso
  };

  if (!isManualFeedback) {
    markCooldown(cooldownKey);
  }

  // Always save to offline queue first so nothing is lost if internet is down
  const queue = loadLocalFeedbackQueue();
  const existingQueueIdx = queue.findIndex(
    q => q.normalized_key === entry.normalized_key && q.kind === entry.kind && !entry.user_note
  );
  if (existingQueueIdx >= 0) {
    const existing = queue[existingQueueIdx];
    queue[existingQueueIdx] = {
      ...existing,
      ask_count: Math.min(50, (existing.ask_count || 1) + 1),
      priority: entry.priority === 'high' ? 'high' : existing.priority,
      updated_at: nowIso
    };
  } else {
    queue.push(entry);
  }
  saveLocalFeedbackQueue(queue);

  const synced = await flushAiBotFeedbackQueue();
  return { queued: true, synced, entry };
}

let isFlushingFeedback = false;

/**
 * Flushes locally queued AI Bot feedback / unanswered query entries to Firestore.
 * Safe offline — silently keeps unsent entries in localStorage until online.
 */
export async function flushAiBotFeedbackQueue(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (isFlushingFeedback) return false;

  const queue = loadLocalFeedbackQueue();
  if (queue.length === 0) return true;

  isFlushingFeedback = true;
  const remaining: AiBotFeedbackEntry[] = [];
  let anySynced = false;

  try {
    // Bound flush per trigger to max 10 docs to keep quota ultra-lean
    const batch = queue.slice(0, 10);
    const overflow = queue.slice(10);

    for (const item of batch) {
      const path = `${AI_BOT_FEEDBACK_COLLECTION}/${item.id}`;
      try {
        await setDoc(doc(db, AI_BOT_FEEDBACK_COLLECTION, item.id), buildFeedbackFirestorePayload(item));
        anySynced = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // Log structured diagnostics for permission issues without crashing offline POS UX
        if (msg.toLowerCase().includes('permission')) {
          console.error(
            'Firestore Error: ',
            JSON.stringify(buildFirestoreErrorInfo(err, OperationType.CREATE, path))
          );
        }
        remaining.push(item);
      }
    }

    saveLocalFeedbackQueue([...remaining, ...overflow]);
    return anySynced || remaining.length === 0;
  } finally {
    isFlushingFeedback = false;
  }
}

/* -------------------------------------------------------------------------- */
/* Custom Taught Q&A Rules (Super Admin -> All Shops Offline + Online Cache)  */
/* -------------------------------------------------------------------------- */

export function getCachedTaughtQaRules(): SmartAssistantTaughtQaRule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TAUGHT_QA_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is SmartAssistantTaughtQaRule =>
        Boolean(r && typeof r.id === 'string' && Array.isArray(r.keywords) && r.keywords.length > 0)
    );
  } catch {
    return [];
  }
}

function saveCachedTaughtQaRules(rules: SmartAssistantTaughtQaRule[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TAUGHT_QA_CACHE_KEY, JSON.stringify(rules));
    window.localStorage.setItem(TAUGHT_QA_LAST_FETCH_KEY, String(Date.now()));
    window.dispatchEvent(new CustomEvent(TAUGHT_QA_UPDATED_EVENT, { detail: rules }));
  } catch {}
}

export function subscribeTaughtQaUpdates(
  cb: (rules: SmartAssistantTaughtQaRule[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<SmartAssistantTaughtQaRule[]>).detail;
    cb(Array.isArray(detail) ? detail : getCachedTaughtQaRules());
  };
  window.addEventListener(TAUGHT_QA_UPDATED_EVENT, handler);
  return () => window.removeEventListener(TAUGHT_QA_UPDATED_EVENT, handler);
}

/**
 * Quota-friendly one-time fetch of active Super Admin taught Q&A rules.
 * Cached in localStorage for 30 minutes so shops never burn reads on every chat message.
 */
export async function fetchActiveTaughtQaRules(options?: {
  force?: boolean;
}): Promise<SmartAssistantTaughtQaRule[]> {
  const cached = getCachedTaughtQaRules();
  if (typeof window === 'undefined') return cached;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return cached;

  if (!options?.force) {
    try {
      const lastFetch = Number(window.localStorage.getItem(TAUGHT_QA_LAST_FETCH_KEY) || 0);
      if (lastFetch > 0 && Date.now() - lastFetch < TAUGHT_QA_CACHE_TTL_MS && cached.length > 0) {
        return cached;
      }
    } catch {}
  }

  try {
    const q = query(
      collection(db, AI_BOT_CUSTOM_QA_COLLECTION),
      where('is_active', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    const loaded: SmartAssistantTaughtQaRule[] = [];
    snap.forEach(d => {
      const data = d.data() as Partial<SmartAssistantTaughtQaRule>;
      if (data && Array.isArray(data.keywords) && data.keywords.length > 0) {
        loaded.push({
          id: data.id || d.id,
          keywords: data.keywords.map(k => String(k).trim()).filter(Boolean).slice(0, 20),
          sample_question: String(data.sample_question || ''),
          title_roman: String(data.title_roman || data.title_en || 'Smart Bot Answer'),
          title_ur: String(data.title_ur || data.title_roman || data.title_en || 'اسمارٹ بوٹ جواب'),
          title_en: String(data.title_en || data.title_roman || 'Smart Bot Answer'),
          answer_roman: String(data.answer_roman || data.answer_en || ''),
          answer_ur: String(data.answer_ur || data.answer_roman || data.answer_en || ''),
          answer_en: String(data.answer_en || data.answer_roman || ''),
          ...(data.steps_roman ? { steps_roman: String(data.steps_roman) } : {}),
          ...(data.steps_ur ? { steps_ur: String(data.steps_ur) } : {}),
          ...(data.steps_en ? { steps_en: String(data.steps_en) } : {}),
          is_active: data.is_active !== false,
          ...(data.source_feedback_id ? { source_feedback_id: String(data.source_feedback_id) } : {}),
          created_by: String(data.created_by || 'super_admin'),
          created_at: String(data.created_at || ''),
          updated_at: String(data.updated_at || '')
        });
      }
    });
    saveCachedTaughtQaRules(loaded);
    return loaded;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('permission')) {
      console.error(
        'Firestore Error: ',
        JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, AI_BOT_CUSTOM_QA_COLLECTION))
      );
    }
    return cached;
  }
}

/**
 * Matches a user query offline against all active Super Admin taught Q&A rules
 * using exact phrase, keyword overlap, and fuzzy typo tolerance.
 */
export function matchTaughtQaRule(
  rawQuery: string,
  sanitizedQuery: string,
  rules?: SmartAssistantTaughtQaRule[]
): SmartAssistantTaughtQaRule | null {
  const pool = (rules && rules.length > 0 ? rules : getCachedTaughtQaRules()).filter(
    r => r.is_active !== false
  );
  if (pool.length === 0) return null;

  const qLower = rawQuery.trim().toLowerCase();
  const qNorm = normalizeQueryFuzzy(sanitizedQuery || rawQuery).toLowerCase();
  const qTokens = qNorm.split(/\s+/).filter(t => t.length >= 2);
  if (!qLower || qLower.length < 2) return null;

  let bestRule: SmartAssistantTaughtQaRule | null = null;
  let bestScore = 0;

  for (const rule of pool) {
    let score = 0;
    const sampleLower = (rule.sample_question || '').trim().toLowerCase();
    const sampleNorm = normalizeQueryFuzzy(sampleLower).toLowerCase();

    if (sampleLower && (qLower === sampleLower || qNorm === sampleNorm)) {
      score += 30;
    } else if (sampleNorm && sampleNorm.length >= 6 && (qNorm.includes(sampleNorm) || sampleNorm.includes(qNorm))) {
      score += 18;
    }

    let matchedKeywordHits = 0;
    for (const rawKw of rule.keywords || []) {
      const kw = rawKw.trim().toLowerCase();
      if (!kw || kw.length < 2) continue;
      const kwNorm = normalizeQueryFuzzy(kw).toLowerCase();

      if (qLower === kw || qNorm === kwNorm) {
        score += 24;
        matchedKeywordHits += 2;
      } else if (kw.includes(' ')) {
        // Multi-word phrase match
        if (qLower.includes(kw) || qNorm.includes(kwNorm)) {
          score += 16;
          matchedKeywordHits += 2;
        } else {
          const kwWords = kwNorm.split(/\s+/).filter(w => w.length >= 2);
          const hitWords = kwWords.filter(w => qNorm.includes(w) || qTokens.some(t => fuzzyTextMatch(t, w)));
          if (kwWords.length >= 2 && hitWords.length === kwWords.length) {
            score += 14;
            matchedKeywordHits += 2;
          } else if (kwWords.length >= 3 && hitWords.length >= kwWords.length - 1) {
            score += 9;
            matchedKeywordHits += 1;
          }
        }
      } else {
        // Single-word keyword match (exact token or fuzzy typo match)
        const exactToken = qTokens.includes(kw) || qTokens.includes(kwNorm);
        if (exactToken) {
          score += 7;
          matchedKeywordHits += 1;
        } else if (kw.length >= 4 && qTokens.some(t => t.length >= 4 && fuzzyTextMatch(t, kwNorm))) {
          score += 5;
          matchedKeywordHits += 1;
        }
      }
    }

    // Require a confident match so short single-word coincidences don't hijack unrelated queries
    const minRequired = (rule.keywords?.length || 0) <= 1 ? 10 : 12;
    if (score >= minRequired && matchedKeywordHits >= 1 && score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  return bestRule;
}

/* -------------------------------------------------------------------------- */
/* Super Admin Inbox & 1-Click Teach Bot Management APIs                      */
/* -------------------------------------------------------------------------- */

export async function fetchAiBotFeedbackInbox(): Promise<AiBotFeedbackEntry[]> {
  const localQueue = loadLocalFeedbackQueue();
  try {
    const q = query(collection(db, AI_BOT_FEEDBACK_COLLECTION), limit(150));
    const snap = await getDocs(q);
    const byId = new Map<string, AiBotFeedbackEntry>();

    snap.forEach(d => {
      const data = d.data() as Partial<AiBotFeedbackEntry>;
      if (!data) return;
      const entry: AiBotFeedbackEntry = {
        id: data.id || d.id,
        normalized_key: String(data.normalized_key || 'general'),
        masked_query: String(data.masked_query || ''),
        kind: (data.kind as AiBotFeedbackKind) || 'unanswered',
        priority: (data.priority as AiBotFeedbackPriority) || 'normal',
        status: (data.status as AiBotFeedbackStatus) || 'open',
        ask_count: Math.max(1, Number(data.ask_count) || 1),
        lang_mode: (data.lang_mode as AssistantLangMode) || 'roman_ur',
        shop_id: String(data.shop_id || 'local_shop'),
        shop_name: String(data.shop_name || 'NH POS Shop'),
        user_role: String(data.user_role || 'user'),
        ...(data.user_note ? { user_note: String(data.user_note) } : {}),
        ...(data.bot_reply_title ? { bot_reply_title: String(data.bot_reply_title) } : {}),
        created_at: String(data.created_at || ''),
        updated_at: String(data.updated_at || data.created_at || '')
      };
      byId.set(entry.id, entry);
    });

    // Also merge any unsynced local entries so Super Admin testing locally sees them immediately
    for (const localItem of localQueue) {
      if (!byId.has(localItem.id)) {
        byId.set(localItem.id, localItem);
      }
    }

    return Array.from(byId.values()).sort((a, b) =>
      (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, AI_BOT_FEEDBACK_COLLECTION);
  }
}

export async function updateAiBotFeedbackStatus(
  entry: AiBotFeedbackEntry,
  nextStatus: AiBotFeedbackStatus
): Promise<AiBotFeedbackEntry> {
  const updated: AiBotFeedbackEntry = {
    ...entry,
    status: nextStatus,
    updated_at: new Date().toISOString()
  };

  const path = `${AI_BOT_FEEDBACK_COLLECTION}/${entry.id}`;
  try {
    await updateDoc(doc(db, AI_BOT_FEEDBACK_COLLECTION, entry.id), {
      status: nextStatus,
      updated_at: updated.updated_at
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  // Keep local queue in sync if item also existed locally
  const queue = loadLocalFeedbackQueue().filter(q => q.id !== entry.id);
  saveLocalFeedbackQueue(queue);
  return updated;
}

export async function deleteAiBotFeedbackEntry(entryId: string): Promise<void> {
  const path = `${AI_BOT_FEEDBACK_COLLECTION}/${entryId}`;
  try {
    await deleteDoc(doc(db, AI_BOT_FEEDBACK_COLLECTION, entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  const queue = loadLocalFeedbackQueue().filter(q => q.id !== entryId);
  saveLocalFeedbackQueue(queue);
}

export async function fetchAllTaughtQaRulesForSuperAdmin(): Promise<SmartAssistantTaughtQaRule[]> {
  try {
    const q = query(collection(db, AI_BOT_CUSTOM_QA_COLLECTION), limit(150));
    const snap = await getDocs(q);
    const rules: SmartAssistantTaughtQaRule[] = [];
    snap.forEach(d => {
      const data = d.data() as Partial<SmartAssistantTaughtQaRule>;
      if (!data) return;
      rules.push({
        id: data.id || d.id,
        keywords: Array.isArray(data.keywords)
          ? data.keywords.map(k => String(k).trim()).filter(Boolean)
          : [],
        sample_question: String(data.sample_question || ''),
        title_roman: String(data.title_roman || ''),
        title_ur: String(data.title_ur || ''),
        title_en: String(data.title_en || ''),
        answer_roman: String(data.answer_roman || ''),
        answer_ur: String(data.answer_ur || ''),
        answer_en: String(data.answer_en || ''),
        ...(data.steps_roman ? { steps_roman: String(data.steps_roman) } : {}),
        ...(data.steps_ur ? { steps_ur: String(data.steps_ur) } : {}),
        ...(data.steps_en ? { steps_en: String(data.steps_en) } : {}),
        is_active: data.is_active !== false,
        ...(data.source_feedback_id ? { source_feedback_id: String(data.source_feedback_id) } : {}),
        created_by: String(data.created_by || 'super_admin'),
        created_at: String(data.created_at || ''),
        updated_at: String(data.updated_at || '')
      });
    });

    const sorted = rules.sort((a, b) =>
      (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at)
    );
    saveCachedTaughtQaRules(sorted.filter(r => r.is_active));
    return sorted;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, AI_BOT_CUSTOM_QA_COLLECTION);
  }
}

export async function saveTaughtQaRule(input: {
  id?: string;
  keywords: string[];
  sample_question: string;
  title_roman: string;
  title_ur?: string;
  title_en?: string;
  answer_roman: string;
  answer_ur?: string;
  answer_en?: string;
  steps_roman?: string;
  steps_ur?: string;
  steps_en?: string;
  is_active?: boolean;
  source_feedback_id?: string;
  created_by?: string;
  existing_created_at?: string;
}): Promise<SmartAssistantTaughtQaRule> {
  const nowIso = new Date().toISOString();
  const id = input.id ? sanitizeSafeId(input.id, makeValidDocId('qa')) : makeValidDocId('qa');
  const cleanKeywords = input.keywords
    .map(k => k.trim().toLowerCase().slice(0, 80))
    .filter(k => k.length >= 2)
    .slice(0, 20);

  if (cleanKeywords.length === 0) {
    throw new Error('At least 1 valid keyword (2+ chars) is required.');
  }

  const titleRoman = input.title_roman.trim().slice(0, 160);
  const answerRoman = input.answer_roman.trim().slice(0, 2000);
  if (!titleRoman || !answerRoman) {
    throw new Error('Title and Answer are required.');
  }

  const rule: SmartAssistantTaughtQaRule = {
    id,
    keywords: cleanKeywords,
    sample_question: (input.sample_question || cleanKeywords[0]).trim().slice(0, 300),
    title_roman: titleRoman,
    title_ur: (input.title_ur || titleRoman).trim().slice(0, 160),
    title_en: (input.title_en || titleRoman).trim().slice(0, 160),
    answer_roman: answerRoman,
    answer_ur: (input.answer_ur || answerRoman).trim().slice(0, 2000),
    answer_en: (input.answer_en || answerRoman).trim().slice(0, 2000),
    ...(input.steps_roman?.trim() ? { steps_roman: input.steps_roman.trim().slice(0, 1500) } : {}),
    ...(input.steps_ur?.trim() ? { steps_ur: input.steps_ur.trim().slice(0, 1500) } : {}),
    ...(input.steps_en?.trim() ? { steps_en: input.steps_en.trim().slice(0, 1500) } : {}),
    is_active: input.is_active !== false,
    ...(input.source_feedback_id ? { source_feedback_id: sanitizeSafeId(input.source_feedback_id, '') } : {}),
    created_by: (input.created_by || auth.currentUser?.email || 'super_admin').trim().slice(0, 160),
    created_at: input.existing_created_at || nowIso,
    updated_at: nowIso
  };

  const payload: Record<string, unknown> = {
    id: rule.id,
    keywords: rule.keywords,
    sample_question: rule.sample_question,
    title_roman: rule.title_roman,
    title_ur: rule.title_ur,
    title_en: rule.title_en,
    answer_roman: rule.answer_roman,
    answer_ur: rule.answer_ur,
    answer_en: rule.answer_en,
    is_active: rule.is_active,
    created_by: rule.created_by,
    created_at: rule.created_at,
    updated_at: rule.updated_at
  };

  if (rule.steps_roman) payload.steps_roman = rule.steps_roman;
  if (rule.steps_ur) payload.steps_ur = rule.steps_ur;
  if (rule.steps_en) payload.steps_en = rule.steps_en;
  if (rule.source_feedback_id) payload.source_feedback_id = rule.source_feedback_id;

  const path = `${AI_BOT_CUSTOM_QA_COLLECTION}/${rule.id}`;
  try {
    await setDoc(doc(db, AI_BOT_CUSTOM_QA_COLLECTION, rule.id), payload);
  } catch (err) {
    handleFirestoreError(err, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  // Immediately update local cache so current device's AI Bot learns it right away
  const cached = getCachedTaughtQaRules().filter(r => r.id !== rule.id);
  if (rule.is_active) {
    cached.unshift(rule);
  }
  saveCachedTaughtQaRules(cached);
  return rule;
}

export async function toggleTaughtQaRuleActive(
  rule: SmartAssistantTaughtQaRule
): Promise<SmartAssistantTaughtQaRule> {
  const nextActive = !rule.is_active;
  const updatedAt = new Date().toISOString();
  const path = `${AI_BOT_CUSTOM_QA_COLLECTION}/${rule.id}`;
  try {
    await updateDoc(doc(db, AI_BOT_CUSTOM_QA_COLLECTION, rule.id), {
      is_active: nextActive,
      updated_at: updatedAt
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  const nextRule: SmartAssistantTaughtQaRule = {
    ...rule,
    is_active: nextActive,
    updated_at: updatedAt
  };
  const cached = getCachedTaughtQaRules().filter(r => r.id !== rule.id);
  if (nextActive) cached.unshift(nextRule);
  saveCachedTaughtQaRules(cached);
  return nextRule;
}

export async function deleteTaughtQaRule(ruleId: string): Promise<void> {
  const path = `${AI_BOT_CUSTOM_QA_COLLECTION}/${ruleId}`;
  try {
    await deleteDoc(doc(db, AI_BOT_CUSTOM_QA_COLLECTION, ruleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  const cached = getCachedTaughtQaRules().filter(r => r.id !== ruleId);
  saveCachedTaughtQaRules(cached);
}
