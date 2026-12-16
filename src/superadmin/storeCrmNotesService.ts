/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { collection, deleteDoc, doc, getDocs, query, setDoc, auth, db } from '../firebase';
import { limit, orderBy } from 'firebase/firestore';
import { TenantShopInfo } from './types';

export type SaStoreNoteTag = 'follow_up' | 'called' | 'payment_promised' | 'vip' | 'issue';

export interface SaStoreCrmNote {
  id: string;
  shop_id: string;
  shop_name: string;
  tag: SaStoreNoteTag;
  note_text: string;
  follow_up_date?: string;
  created_by: string;
  created_at: string;
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || false
    },
    operationType,
    path
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const NOTES_COLLECTION = 'sa_store_notes';
const NOTES_CACHE_KEY = 'nh_sa_store_notes_v1';

export function getCachedSaStoreNotes(): SaStoreCrmNote[] {
  try {
    const raw = localStorage.getItem(NOTES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SaStoreCrmNote[]) : [];
  } catch {
    return [];
  }
}

function saveCachedSaStoreNotes(items: SaStoreCrmNote[]): void {
  try {
    localStorage.setItem(NOTES_CACHE_KEY, JSON.stringify(items.slice(0, 250)));
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchSaStoreNotes(): Promise<SaStoreCrmNote[]> {
  try {
    const q = query(collection(db, NOTES_COLLECTION), orderBy('created_at', 'desc'), limit(250));
    const snap = await getDocs(q);
    const list: SaStoreCrmNote[] = [];
    snap.forEach(docSnap => {
      const data = docSnap.data() as SaStoreCrmNote;
      if (data && data.id && data.shop_id && data.note_text) {
        list.push(data);
      }
    });
    saveCachedSaStoreNotes(list);
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, NOTES_COLLECTION);
    return getCachedSaStoreNotes();
  }
}

export async function saveSaStoreCrmNote(input: {
  shop: Pick<TenantShopInfo, 'id' | 'shop_name'>;
  tag: SaStoreNoteTag;
  note_text: string;
  follow_up_date?: string;
  created_by: string;
}): Promise<SaStoreCrmNote> {
  const nowIso = new Date().toISOString();
  const cleanId = `crm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`.replace(
    /[^a-zA-Z0-9._@-]/g,
    ''
  );
  const payload: SaStoreCrmNote = {
    id: cleanId,
    shop_id: String(input.shop.id).slice(0, 128),
    shop_name: String(input.shop.shop_name || 'Shop').trim().slice(0, 200),
    tag: input.tag,
    note_text: String(input.note_text || '').trim().slice(0, 600),
    ...(input.follow_up_date?.trim()
      ? { follow_up_date: input.follow_up_date.trim().slice(0, 32) }
      : {}),
    created_by: String(input.created_by || 'super_admin').trim().slice(0, 160),
    created_at: nowIso
  };

  try {
    await setDoc(doc(db, NOTES_COLLECTION, payload.id), payload);
    const cached = getCachedSaStoreNotes().filter(n => n.id !== payload.id);
    saveCachedSaStoreNotes([payload, ...cached]);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${NOTES_COLLECTION}/${payload.id}`);
    throw err;
  }
}

export async function deleteSaStoreCrmNote(noteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, NOTES_COLLECTION, noteId));
    const updated = getCachedSaStoreNotes().filter(n => n.id !== noteId);
    saveCachedSaStoreNotes(updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${NOTES_COLLECTION}/${noteId}`);
  }
}

export function formatCrmTagLabel(tag: SaStoreNoteTag): string {
  switch (tag) {
    case 'follow_up':
      return 'Follow-Up';
    case 'called':
      return 'Called';
    case 'payment_promised':
      return 'Payment Promised';
    case 'vip':
      return 'VIP / Loyal';
    case 'issue':
      return 'Support Issue';
    default:
      return tag;
  }
}

/**
 * Exports clean UTF-8 BOM CSV compatible with Microsoft Excel (Urdu, Roman Urdu & English)
 */
export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    const cleaned = str.replace(/\r?\n/g, ' ');
    if (/[",]/.test(cleaned)) {
      return `"${cleaned.replace(/"/g, '""')}"`;
    }
    return cleaned;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map(row => row.map(escapeCell).join(','))
  ];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Offline Roman-Urdu -> English & Urdu draft helper for 1-Click Teach Bot rules.
 * Keeps product terminology intact while helping Super Admin populate all 3 languages fast.
 */
const POS_PHRASE_MAP: Array<{
  regex: RegExp;
  en: string;
  ur: string;
}> = [
  { regex: /\bkaise\s+karein\b/gi, en: 'how to do', ur: 'کیسے کریں' },
  { regex: /\bkaise\s+banayein\b/gi, en: 'how to create', ur: 'کیسے بنائیں' },
  { regex: /\bkaise\s+nikalein\b/gi, en: 'how to generate', ur: 'کیسے نکالیں' },
  { regex: /\bkhan\s+se\b|\bkahan\s+se\b/gi, en: 'from where', ur: 'کہاں سے' },
  { regex: /\bopen\s+karein\b/gi, en: 'open', ur: 'کھولیں' },
  { regex: /\bclick\s+karein\b|\bdabayein\b/gi, en: 'tap', ur: 'دبائیں' },
  { regex: /\bsave\s+karein\b/gi, en: 'save', ur: 'محفوظ کریں' },
  { regex: /\bselect\s+karein\b/gi, en: 'select', ur: 'منتخب کریں' },
  { regex: /\bconnect\s+karein\b/gi, en: 'connect', ur: 'کنیکٹ کریں' },
  { regex: /\bcheck\s+karein\b|\bdekh\s+sakte\s+hain\b/gi, en: 'check', ur: 'چیک کریں' },
  { regex: /\badd\s+karein\b/gi, en: 'add', ur: 'شامل کریں' },
  { regex: /\bdelete\s+karein\b/gi, en: 'delete', ur: 'ڈیلیٹ کریں' },
  { regex: /\bedit\s+karein\b/gi, en: 'edit', ur: 'ترمیم کریں' },
  { regex: /\bupdate\s+karein\b/gi, en: 'update', ur: 'اپڈیٹ کریں' },
  { regex: /\bsync\s+karein\b/gi, en: 'sync', ur: 'سنک کریں' },
  { regex: /\bprint\s+karein\b/gi, en: 'print', ur: 'پرنٹ کریں' },
  { regex: /\bforan\b/gi, en: 'instantly', ur: 'فوراً' },
  { regex: /\bpehle\b/gi, en: 'first', ur: 'پہلے' },
  { regex: /\bphir\b|\buske\s+baad\b/gi, en: 'then', ur: 'پھر' },
  { regex: /\bkhata\b/gi, en: 'ledger (Khata)', ur: 'کھاتہ' },
  { regex: /\budhaar\b/gi, en: 'credit (Udhaar)', ur: 'ادھار' },
  { regex: /\bbill\b/gi, en: 'bill', ur: 'بل' },
  { regex: /\breceipt\b/gi, en: 'receipt', ur: 'رسید' },
  { regex: /\bdukaan\b|\bshop\b/gi, en: 'shop', ur: 'دکان' },
  { regex: /\bgahak\b|\bcustomer\b/gi, en: 'customer', ur: 'گاہک' },
  { regex: /\bprinter\b/gi, en: 'printer', ur: 'پرنٹر' },
  { regex: /\bbackup\b/gi, en: 'backup', ur: 'بیک اپ' },
  { regex: /\bmasla\b/gi, en: 'issue', ur: 'مسئلہ' },
  { regex: /\bkar\s+sakte\s+hain\b/gi, en: 'can do', ur: 'کر سکتے ہیں' },
  { regex: /\bho\s+jayega\b/gi, en: 'will be completed', ur: 'ہو جائے گا' },
  { regex: /\bbutton\b/gi, en: 'button', ur: 'بٹن' },
  { regex: /\bscreen\s+par\b/gi, en: 'on the screen', ur: 'اسکرین پر' },
  { regex: /\bmenu\s+mein\b|\bsidebar\s+mein\b/gi, en: 'in the sidebar menu', ur: 'سائیڈ بار مینو میں' },
  { regex: /\baap\b/gi, en: 'you', ur: 'آپ' },
  { regex: /\baur\b/gi, en: 'and', ur: 'اور' },
  { regex: /\bya\b/gi, en: 'or', ur: 'یا' },
  { regex: /\bmein\b/gi, en: 'in', ur: 'میں' },
  { regex: /\bpar\b/gi, en: 'on', ur: 'پر' },
  { regex: /\bse\b/gi, en: 'from', ur: 'سے' },
  { regex: /\bka\b|\bki\b|\bke\b/gi, en: 'of', ur: 'کا' },
  { regex: /\bhai\b|\bhain\b/gi, en: 'is', ur: 'ہے' }
];

function translateTextDraft(input: string, target: 'en' | 'ur'): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  let out = trimmed;
  for (const rule of POS_PHRASE_MAP) {
    out = out.replace(rule.regex, target === 'en' ? rule.en : rule.ur);
  }
  out = out.replace(/\s{2,}/g, ' ').trim();
  if (target === 'en' && out.length > 0) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }
  return out;
}

export function autoDraftMultiLangBotAnswer(input: {
  titleRoman: string;
  answerRoman: string;
  stepsRoman: string;
}): {
  titleUr: string;
  titleEn: string;
  answerUr: string;
  answerEn: string;
  stepsUr: string;
  stepsEn: string;
} {
  const stepsLines = input.stepsRoman
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  return {
    titleUr: translateTextDraft(input.titleRoman, 'ur'),
    titleEn: translateTextDraft(input.titleRoman, 'en'),
    answerUr: translateTextDraft(input.answerRoman, 'ur'),
    answerEn: translateTextDraft(input.answerRoman, 'en'),
    stepsUr: stepsLines.map(line => translateTextDraft(line, 'ur')).join('\n'),
    stepsEn: stepsLines.map(line => translateTextDraft(line, 'en')).join('\n')
  };
}
