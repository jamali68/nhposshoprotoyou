/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shop Team Reminder & Push Alert Engine
 * - Supports 9 business reminder types (Recovery Amount, Expired Items, Returned Items,
 *   Damaged Item, Broken Items, Not Ordered, Over Order, Low Order, Others).
 * - Multi-directional targeting: Admin -> Staff, Staff -> Admin, Staff -> Staff, Anyone -> All.
 * - Instant send OR scheduled Date + 12-hour AM/PM Time.
 * - Real-time Firestore `onSnapshot` sync across devices + localStorage offline persistence.
 * - Complete / Incomplete (+ mandatory Remarks) feedback loop back to creator / all.
 */

import {
  db,
  doc,
  collection,
  setDoc,
  deleteDoc,
  onSnapshot
} from '../firebase';
import { ReminderType, ShopReminder, User } from '../types/pos';

export interface ReminderTypeMeta {
  id: ReminderType;
  label: string;
  labelUrdu: string;
  emoji: string;
  badgeClass: string;
  accentBg: string;
}

export const REMINDER_TYPE_OPTIONS: ReminderTypeMeta[] = [
  {
    id: 'recovery_amount',
    label: 'Recovery Amount',
    labelUrdu: 'ریکوری رقم',
    emoji: '💰',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    accentBg: 'bg-emerald-600'
  },
  {
    id: 'expired_items',
    label: 'Expired Items',
    labelUrdu: 'ایکسپائر آئٹمز',
    emoji: '⏳',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    accentBg: 'bg-rose-600'
  },
  {
    id: 'returned_items',
    label: 'Returned Items',
    labelUrdu: 'واپسی مال',
    emoji: '↩️',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    accentBg: 'bg-amber-600'
  },
  {
    id: 'damaged_item',
    label: 'Damaged Item',
    labelUrdu: 'خراب / ڈیمیج آئٹم',
    emoji: '⚠️',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    accentBg: 'bg-orange-600'
  },
  {
    id: 'broken_items',
    label: 'Broken Items',
    labelUrdu: 'ٹوٹے ہوئے آئٹمز',
    emoji: '🧱',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
    accentBg: 'bg-red-600'
  },
  {
    id: 'not_ordered',
    label: 'Not Ordered',
    labelUrdu: 'آرڈر نہیں ہوا',
    emoji: '📋',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    accentBg: 'bg-indigo-600'
  },
  {
    id: 'over_order',
    label: 'Over Order',
    labelUrdu: 'زیادہ آرڈر',
    emoji: '📦',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    accentBg: 'bg-purple-600'
  },
  {
    id: 'low_order',
    label: 'Low Order',
    labelUrdu: 'کم آرڈر / اسٹاک کم',
    emoji: '📉',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    accentBg: 'bg-sky-600'
  },
  {
    id: 'others',
    label: 'Others',
    labelUrdu: 'دیگر ریمائنڈر',
    emoji: '🔔',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    accentBg: 'bg-slate-700'
  }
];

export const getReminderTypeMeta = (type: ReminderType | string): ReminderTypeMeta => {
  return REMINDER_TYPE_OPTIONS.find(t => t.id === type) || REMINDER_TYPE_OPTIONS[REMINDER_TYPE_OPTIONS.length - 1];
};

/**
 * Canonical key representing the currently logged-in shop user for reminder targeting.
 * - Shop Owner / Admin / Super Admin => 'admin'
 * - Staff Member => lowercase NH username (e.g. 'nh-sharafatali077')
 */
export const getCurrentReminderUserKey = (user: User | null | undefined): string => {
  if (!user) return '';
  if (user.isGoogleUser || user.role === 'admin' || user.role === 'super_admin') {
    return 'admin';
  }
  return (user.username || '').trim().toLowerCase();
};

/**
 * Convert YYYY-MM-DD + 12-hour (hour 1-12, minute 0-59, AM/PM) into local epoch milliseconds.
 */
export const buildScheduledTimestampMs = (
  dateStr: string,
  hour12: number,
  minute: number,
  period: 'AM' | 'PM'
): number => {
  const [y, m, d] = (dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return Date.now();
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  const dt = new Date(y, m - 1, d, h24, minute, 0, 0);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : Date.now();
};

export const format12HourTime = (hour12: number, minute: number, period: 'AM' | 'PM'): string => {
  const hh = String(Math.max(1, Math.min(12, hour12))).padStart(2, '0');
  const mm = String(Math.max(0, Math.min(59, minute))).padStart(2, '0');
  return `${hh}:${mm} ${period}`;
};

export const getNow12HourParts = (): { date: string; hour12: number; minute: number; period: 'AM' | 'PM' } => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h24 = now.getHours();
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    date: `${y}-${m}-${d}`,
    hour12,
    minute: now.getMinutes(),
    period
  };
};

export const formatFriendlyReminderDate = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Check if a pending reminder is currently DUE and targeted to `myKey`.
 */
export const isReminderDueForUser = (
  r: ShopReminder,
  myKey: string,
  nowMs: number
): boolean => {
  if (!r || !myKey || r.status !== 'pending') return false;
  if (r.send_mode === 'scheduled' && nowMs < r.scheduled_at_ms) return false;
  if (r.target_type === 'all') return true;
  return (r.target_user_key || '').toLowerCase() === myKey.toLowerCase();
};

/**
 * Check if a completed/incomplete reminder has an unread feedback/remarks reply for `myKey`.
 * Sent back to the original creator, AND to everyone if the reminder was created for 'all'.
 */
export const isReminderFeedbackUnreadForUser = (
  r: ShopReminder,
  myKey: string
): boolean => {
  if (!r || !myKey) return false;
  if (r.status !== 'completed' && r.status !== 'incomplete') return false;
  const responderKey = (r.responded_by_key || '').toLowerCase();
  const myLower = myKey.toLowerCase();
  if (responderKey && responderKey === myLower) return false;

  const isCreator = (r.created_by_key || '').toLowerCase() === myLower;
  const isAllBroadcast = r.target_type === 'all';
  if (!isCreator && !isAllBroadcast) return false;

  const acked = Array.isArray(r.response_acked_by)
    ? r.response_acked_by.map(k => String(k).toLowerCase())
    : [];
  return !acked.includes(myLower);
};

// Local storage cache helpers
const getLocalRemindersKey = (shopId: string) => `taj_pos_${shopId}_reminders`;

export const loadLocalReminders = (shopId: string): ShopReminder[] => {
  if (!shopId) return [];
  try {
    const raw = localStorage.getItem(getLocalRemindersKey(shopId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveLocalReminders = (shopId: string, list: ShopReminder[]): void => {
  if (!shopId) return;
  try {
    localStorage.setItem(getLocalRemindersKey(shopId), JSON.stringify(list));
  } catch {}
};

// Firestore strip undefined helper
const stripUndefined = (obj: Record<string, any>): Record<string, any> => {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
};

/**
 * Persist a reminder immediately to Firestore `shops/{shopId}/reminders/{id}` for real-time delivery.
 */
export const saveReminderToCloud = async (shopId: string, reminder: ShopReminder): Promise<void> => {
  if (!shopId || !reminder?.id) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    const clean = stripUndefined({ ...reminder, shop_id: shopId });
    await setDoc(doc(db, 'shops', shopId, 'reminders', reminder.id), clean);
  } catch (err) {
    console.warn('Reminder cloud sync notice:', err);
  }
};

export const deleteReminderFromCloud = async (shopId: string, reminderId: string): Promise<void> => {
  if (!shopId || !reminderId) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await deleteDoc(doc(db, 'shops', shopId, 'reminders', reminderId));
  } catch (err) {
    console.warn('Reminder cloud delete notice:', err);
  }
};

/**
 * Subscribe to live real-time reminder updates for a shop across Admin and Staff devices.
 */
export const subscribeToShopReminders = (
  shopId: string,
  onUpdate: (reminders: ShopReminder[]) => void
): (() => void) => {
  if (!shopId) return () => {};
  try {
    const colRef = collection(db, 'shops', shopId, 'reminders');
    return onSnapshot(
      colRef,
      snap => {
        const list: ShopReminder[] = [];
        snap.forEach(d => {
          const data = d.data() as ShopReminder;
          if (data && data.id) {
            list.push(data);
          }
        });
        list.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
        onUpdate(list);
      },
      err => {
        console.warn('Reminders onSnapshot notice:', err?.code || err?.message);
      }
    );
  } catch {
    return () => {};
  }
};

/**
 * Gentle Web Audio API chime (zero external audio asset, 100% CSP compliant)
 */
export const playReminderAlertChime = (): void => {
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, dur: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    playTone(880, now, 0.16, 0.14);
    playTone(1174.66, now + 0.15, 0.24, 0.16);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    // Ignore autoplay restrictions
  }
};

/**
 * Trigger native OS/browser Push Notification if permission is already granted.
 */
export const triggerReminderOsNotification = (title: string, body: string, tag: string): void => {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg && typeof reg.showNotification === 'function') {
          reg.showNotification(title, {
            body,
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            tag,
            renotify: true
          } as NotificationOptions);
        } else {
          new Notification(title, { body, icon: '/icon-192.png', tag });
        }
      }).catch(() => {
        try {
          new Notification(title, { body, icon: '/icon-192.png', tag });
        } catch {}
      });
    } else {
      new Notification(title, { body, icon: '/icon-192.png', tag });
    }
  } catch {
    // Ignore notification restrictions
  }
};
