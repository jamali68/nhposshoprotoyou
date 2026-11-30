/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Full-Featured Reminders & Team Alerts Module
 * - Create reminders with 9 business types (Recovery Amount, Expired Items, Returned Items,
 *   Damaged Item, Broken Items, Not Ordered, Over Order, Low Order, Others)
 * - Send Instantly or Schedule with Date + 12-Hour AM/PM Time
 * - Multi-directional targeting: Admin <-> Staff, Staff <-> Staff, or Broadcast to All Users
 * - Interactive Complete / Incomplete (+ Remarks reply) workflow
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Bell,
  Plus,
  Send,
  Clock,
  CheckCircle2,
  XCircle,
  Trash2,
  MessageSquare,
  ArrowLeft,
  Users,
  User as UserIcon,
  AlertTriangle,
  Calendar
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { ReminderType, ShopReminder } from '../types/pos';
import {
  REMINDER_TYPE_OPTIONS,
  getReminderTypeMeta,
  getCurrentReminderUserKey,
  buildScheduledTimestampMs,
  format12HourTime,
  getNow12HourParts,
  formatFriendlyReminderDate
} from '../services/reminderService';
import { showAppConfirm } from '../components/AppDialogHost';

export const RemindersView: React.FC = () => {
  const {
    currentUser,
    currentShop,
    staffAccounts,
    reminders,
    addReminder,
    respondToReminder,
    acknowledgeReminderResponse,
    deleteReminder,
    goBack
  } = usePOS();

  const myKey = useMemo(() => getCurrentReminderUserKey(currentUser), [currentUser]);
  const isStoreAdmin = Boolean(
    currentUser?.isGoogleUser || currentUser?.role === 'admin' || currentUser?.role === 'super_admin'
  );

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  // Form State
  const [remType, setRemType] = useState<ReminderType>('recovery_amount');
  const [remMessage, setRemMessage] = useState<string>('');
  const [sendMode, setSendMode] = useState<'instant' | 'scheduled'>('instant');
  const [schedDate, setSchedDate] = useState<string>(() => getNow12HourParts().date);
  const [schedHour12, setSchedHour12] = useState<number>(() => getNow12HourParts().hour12);
  const [schedMinute, setSchedMinute] = useState<number>(() => getNow12HourParts().minute);
  const [schedPeriod, setSchedPeriod] = useState<'AM' | 'PM'>(() => getNow12HourParts().period);
  const [targetUserKey, setTargetUserKey] = useState<string>('all');
  const [formError, setFormError] = useState<string>('');
  const [formSuccess, setFormSuccess] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Filter Tabs
  const [activeTab, setActiveTab] = useState<'for_me' | 'sent_by_me' | 'all_history'>('for_me');

  // Incomplete Remarks state
  const [incompleteTargetId, setIncompleteTargetId] = useState<string | null>(null);
  const [incompleteRemarks, setIncompleteRemarks] = useState<string>('');
  const [incompleteError, setIncompleteError] = useState<string>('');
  const [isRespondingId, setIsRespondingId] = useState<string | null>(null);

  const recipientOptions = useMemo(() => {
    const ownerName = currentShop?.owner_name || 'Shop Admin';
    const list: Array<{ key: string; label: string; targetType: 'all' | 'user'; cleanName: string }> = [
      {
        key: 'all',
        label: '👥 All Users (سب کیلئے — Admin & All Staff)',
        targetType: 'all',
        cleanName: 'All Users (سب کیلئے)'
      },
      {
        key: 'admin',
        label: `👑 Shop Admin (${ownerName})`,
        targetType: 'user',
        cleanName: `Admin (${ownerName})`
      }
    ];

    for (const s of staffAccounts) {
      if (!s || !s.username) continue;
      const uKey = s.username.trim().toLowerCase();
      list.push({
        key: uKey,
        label: `👤 ${s.name} (${s.username} — ${s.role.toUpperCase()})`,
        targetType: 'user',
        cleanName: `${s.name} (${s.username})`
      });
    }
    return list;
  }, [currentShop?.owner_name, staffAccounts]);

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const cleanMsg = remMessage.trim();
    if (!cleanMsg) {
      setFormError('براہ کرم ریمائنڈر کا ٹیکسٹ / تفصیل لکھیں۔');
      return;
    }

    const chosenRecipient =
      recipientOptions.find(o => o.key === targetUserKey) || recipientOptions[0];

    const nowParts = getNow12HourParts();
    const effectiveDate = sendMode === 'instant' ? nowParts.date : schedDate;
    const effectiveTime12h =
      sendMode === 'instant'
        ? format12HourTime(nowParts.hour12, nowParts.minute, nowParts.period)
        : format12HourTime(schedHour12, schedMinute, schedPeriod);
    const effectiveAtMs =
      sendMode === 'instant'
        ? Date.now()
        : buildScheduledTimestampMs(schedDate, schedHour12, schedMinute, schedPeriod);

    setIsSubmitting(true);
    try {
      await addReminder({
        type: remType,
        message: cleanMsg,
        send_mode: sendMode,
        scheduled_date: effectiveDate,
        scheduled_time_12h: effectiveTime12h,
        scheduled_at_ms: effectiveAtMs,
        target_type: chosenRecipient.targetType,
        target_user_key: chosenRecipient.key,
        target_user_name: chosenRecipient.cleanName,
        linked_source: 'manual'
      });
      setRemMessage('');
      setFormSuccess(
        sendMode === 'instant'
          ? `✓ ریمائنڈر فوری طور پر (${chosenRecipient.cleanName}) کو بھیج دیا گیا ہے!`
          : `✓ ریمائنڈر (${formatFriendlyReminderDate(effectiveDate)} • ${effectiveTime12h}) کیلئے سیٹ کر دیا گیا ہے!`
      );
      setTimeout(() => setFormSuccess(''), 4500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkCompleted = async (rem: ShopReminder) => {
    setIsRespondingId(rem.id);
    try {
      await respondToReminder(rem.id, 'completed');
      if (incompleteTargetId === rem.id) {
        setIncompleteTargetId(null);
        setIncompleteRemarks('');
      }
    } finally {
      setIsRespondingId(null);
    }
  };

  const handleConfirmIncomplete = async (rem: ShopReminder) => {
    const cleanRem = incompleteRemarks.trim();
    if (!cleanRem) {
      setIncompleteError('براہ کرم کام مکمل نہ ہونے کی وجہ / Remarks لکھیں۔');
      return;
    }
    setIncompleteError('');
    setIsRespondingId(rem.id);
    try {
      await respondToReminder(rem.id, 'incomplete', cleanRem);
      setIncompleteTargetId(null);
      setIncompleteRemarks('');
    } finally {
      setIsRespondingId(null);
    }
  };

  const filteredReminders = useMemo(() => {
    const myLower = (myKey || '').toLowerCase();
    if (activeTab === 'for_me') {
      return reminders.filter(
        r =>
          r.target_type === 'all' ||
          (r.target_user_key || '').toLowerCase() === myLower
      );
    }
    if (activeTab === 'sent_by_me') {
      return reminders.filter(
        r => (r.created_by_key || '').toLowerCase() === myLower
      );
    }
    return reminders;
  }, [reminders, activeTab, myKey]);

  const counts = useMemo(() => {
    const myLower = (myKey || '').toLowerCase();
    const forMePending = reminders.filter(
      r =>
        r.status === 'pending' &&
        (r.target_type === 'all' || (r.target_user_key || '').toLowerCase() === myLower)
    ).length;
    const sentByMe = reminders.filter(
      r => (r.created_by_key || '').toLowerCase() === myLower
    ).length;
    return { forMePending, sentByMe, total: reminders.length };
  }, [reminders, myKey]);

  return (
    <div className="space-y-4 pb-12">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200/80 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
            title="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-base sm:text-xl font-black text-slate-900 flex items-center gap-2">
              <Bell className="w-5 h-5 text-amber-600" />
              <span>Reminders &amp; Team Alerts (ریمائنڈر ماڈیول)</span>
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              ریکوری، ایکسپائر، واپسی، ڈیمیج یا آرڈر کا ریمائنڈر کسی بھی یوزر یا سب کیلئے سیٹ کریں
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
            🔔 Pending For You: <strong>{counts.forMePending}</strong>
          </span>
        </div>
      </div>

      {/* Create New Reminder Card */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
        <div className="bg-gradient-to-r from-[#1e293b] via-[#0f172a] to-[#1e293b] text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-amber-400" />
            <h3 className="font-black text-sm">Create New Reminder (نیا ریمائنڈر بنائیں)</h3>
          </div>
          <span className="text-[11px] text-amber-300 font-semibold">
            Logged in as: {currentUser?.name || currentUser?.username || 'Admin'}
          </span>
        </div>

        <form onSubmit={handleCreateReminder} className="p-4 sm:p-5 space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{formSuccess}</span>
            </div>
          )}

          {/* Quick Type Pills */}
          <div>
            <label className="block text-[11px] font-black text-slate-700 uppercase mb-2">
              1. Select Reminder Type (ریمائنڈر کی قسم منتخب کریں)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {REMINDER_TYPE_OPTIONS.map(opt => {
                const isSelected = remType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRemType(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-amber-600 text-white border-amber-700 shadow-sm font-black'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200 font-bold'
                    }`}
                  >
                    <span className="text-base shrink-0">{opt.emoji}</span>
                    <div className="min-w-0">
                      <div className="text-xs truncate">{opt.label}</div>
                      <div className={`text-[10px] truncate ${isSelected ? 'text-amber-100' : 'text-slate-500'}`}>
                        {opt.labelUrdu}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Box */}
          <div>
            <label className="block text-[11px] font-black text-slate-700 uppercase mb-1.5">
              2. Reminder Text / Details (ریمائنڈر کی تفصیل لکھیں) <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={remMessage}
              onChange={e => setRemMessage(e.target.value)}
              placeholder="یہاں ریمائنڈر لکھیں (مثلاً: فلاں کسٹمر سے ریکوری لینی ہے، یا ایکسپائر آئٹمز کمپنی کو واپس کرنے ہیں)..."
              required
              className="w-full p-3 rounded-xl bg-slate-50 border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
            />
          </div>

          {/* Target User & Delivery Mode Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase mb-1.5">
                3. Send Reminder To (کس کو بھیجنا ہے؟)
              </label>
              <select
                value={targetUserKey}
                onChange={e => setTargetUserKey(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
              >
                {recipientOptions.map(opt => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                • ایڈمن کسی بھی یوزر کو، یوزر ایڈمن کو، ایک یوزر دوسرے یوزر کو، یا سب (All) کو بھیج سکتا ہے۔
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase mb-1.5">
                4. Send Instantly or Set Time (فوراً یا مقررہ وقت پر)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSendMode('instant')}
                  className={`py-2.5 px-3 rounded-xl font-black text-xs border flex items-center justify-center gap-1.5 cursor-pointer ${
                    sendMode === 'instant'
                      ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Instantly</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSendMode('scheduled')}
                  className={`py-2.5 px-3 rounded-xl font-black text-xs border flex items-center justify-center gap-1.5 cursor-pointer ${
                    sendMode === 'scheduled'
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Set Date &amp; Time</span>
                </button>
              </div>
            </div>
          </div>

          {/* Date & Time (AM/PM) Picker when Scheduled */}
          {sendMode === 'scheduled' && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in duration-150">
              <div>
                <label className="block text-[10px] font-black text-indigo-900 uppercase mb-1">
                  Reminder Date (تاریخ)
                </label>
                <input
                  type="date"
                  value={schedDate}
                  onChange={e => setSchedDate(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl bg-white border border-indigo-200 font-bold text-slate-900 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-indigo-900 uppercase mb-1">
                  Reminder Time (وقت — AM / PM)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={schedHour12}
                    onChange={e => setSchedHour12(Number(e.target.value))}
                    className="p-2.5 rounded-xl bg-white border border-indigo-200 font-black text-slate-900 text-xs text-center"
                  >
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')} hr
                      </option>
                    ))}
                  </select>

                  <select
                    value={schedMinute}
                    onChange={e => setSchedMinute(Number(e.target.value))}
                    className="p-2.5 rounded-xl bg-white border border-indigo-200 font-black text-slate-900 text-xs text-center"
                  >
                    {Array.from({ length: 60 }, (_, i) => i).map(m => (
                      <option key={m} value={m}>
                        {String(m).padStart(2, '0')} min
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 rounded-xl overflow-hidden border border-indigo-300 bg-white">
                    <button
                      type="button"
                      onClick={() => setSchedPeriod('AM')}
                      className={`font-black text-xs py-2 cursor-pointer ${
                        schedPeriod === 'AM'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      AM
                    </button>
                    <button
                      type="button"
                      onClick={() => setSchedPeriod('PM')}
                      className={`font-black text-xs py-2 cursor-pointer ${
                        schedPeriod === 'PM'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      PM
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Sending Reminder...'
                  : sendMode === 'instant'
                  ? 'Send Reminder Instantly (فوراً بھیجیں)'
                  : 'Schedule Reminder (وقت پر سیٹ کریں)'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-3 gap-2 bg-slate-900 p-1.5 rounded-2xl text-xs font-black">
        <button
          type="button"
          onClick={() => setActiveTab('for_me')}
          className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'for_me'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <span>For Me / All</span>
          <span className="px-1.5 py-0.2 rounded-full bg-black/25 text-[10px] font-mono">
            {counts.forMePending}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sent_by_me')}
          className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'sent_by_me'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <span>Sent By Me</span>
          <span className="px-1.5 py-0.2 rounded-full bg-black/25 text-[10px] font-mono">
            {counts.sentByMe}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('all_history')}
          className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'all_history'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <span>All Reminders</span>
          <span className="px-1.5 py-0.2 rounded-full bg-black/25 text-[10px] font-mono">
            {counts.total}
          </span>
        </button>
      </div>

      {/* Reminders List */}
      <div className="space-y-3">
        {filteredReminders.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-200/80 space-y-2">
            <Bell className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-black text-slate-700">کوئی ریمائنڈر موجود نہیں ہے</p>
            <p className="text-xs text-slate-500">
              اوپر فارم سے یا کسی بھی ٹرانزیکشن میں Reminder بٹن دبا کر نیا ریمائنڈر لگائیں۔
            </p>
          </div>
        ) : (
          filteredReminders.map(rem => {
            const meta = getReminderTypeMeta(rem.type);
            const isEnteringRemarks = incompleteTargetId === rem.id;
            const isScheduledFuture =
              rem.status === 'pending' && rem.send_mode === 'scheduled' && nowMs < rem.scheduled_at_ms;
            const canDelete =
              isStoreAdmin || (rem.created_by_key || '').toLowerCase() === (myKey || '').toLowerCase();

            return (
              <div
                key={rem.id}
                className={`bg-white rounded-2xl p-4 shadow-xs border-2 space-y-3 ${
                  rem.status === 'completed'
                    ? 'border-emerald-300 bg-emerald-50/20'
                    : rem.status === 'incomplete'
                    ? 'border-rose-300 bg-rose-50/20'
                    : isScheduledFuture
                    ? 'border-indigo-200'
                    : 'border-amber-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${meta.badgeClass}`}>
                      {meta.emoji} {meta.label} ({meta.labelUrdu})
                    </span>

                    {rem.status === 'completed' && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-600 text-white">
                        ✓ COMPLETED
                      </span>
                    )}
                    {rem.status === 'incomplete' && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-600 text-white">
                        ✕ INCOMPLETE
                      </span>
                    )}
                    {rem.status === 'pending' && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                          isScheduledFuture
                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                      >
                        {isScheduledFuture ? '⏳ Scheduled' : '🔔 Active / Due Now'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-600" />
                      {formatFriendlyReminderDate(rem.scheduled_date)} • {rem.scheduled_time_12h}
                    </span>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await showAppConfirm({
                            title: 'Delete Reminder',
                            message: 'کیا آپ واقعی یہ ریمائنڈر حذف کرنا چاہتے ہیں؟',
                            confirmText: 'Delete',
                            variant: 'danger'
                          });
                          if (ok) {
                            await deleteReminder(rem.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 border border-rose-200 cursor-pointer"
                        title="Delete Reminder"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm font-black text-slate-900 leading-snug break-words bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  {rem.message}
                </p>

                {rem.linked_summary && (
                  <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-900">
                    📌 Linked Transaction: {rem.linked_summary}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-slate-600 font-semibold flex-wrap gap-2">
                  <span>
                    بھیجنے والا (From): <strong className="text-slate-900">{rem.created_by_name}</strong>
                  </span>
                  <span>
                    برائے (To): <strong className="text-indigo-700">{rem.target_user_name}</strong>
                  </span>
                </div>

                {/* Response Summary if Completed or Incomplete */}
                {(rem.status === 'completed' || rem.status === 'incomplete') && (
                  <div
                    className={`p-3 rounded-xl border text-xs space-y-1 ${
                      rem.status === 'completed'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="font-black">
                      {rem.status === 'completed'
                        ? `✓ Completed by: ${rem.responded_by_name || 'User'}`
                        : `✕ Marked Incomplete by: ${rem.responded_by_name || 'User'}`}
                    </div>
                    {rem.response_remarks && (
                      <p className="font-bold text-slate-900 bg-white/90 p-2 rounded-lg border border-rose-200">
                        💬 Remarks / جواب: &ldquo;{rem.response_remarks}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {/* Complete / Incomplete Action Buttons for Pending Reminders */}
                {rem.status === 'pending' && (
                  isEnteringRemarks ? (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                      <label className="block text-xs font-black text-rose-800">
                        ⚠️ کام مکمل نہ ہونے کی وجہ / Remarks لکھیں:
                      </label>
                      <textarea
                        rows={2}
                        value={incompleteRemarks}
                        onChange={e => {
                          setIncompleteRemarks(e.target.value);
                          setIncompleteError('');
                        }}
                        placeholder="یہاں ریمارکس لکھیں تاکہ بھیجنے والے کو نوٹیفکیشن مل جائے..."
                        className="w-full p-2.5 rounded-xl bg-white border border-rose-300 text-xs font-bold text-slate-900 focus:outline-none focus:border-rose-600"
                        autoFocus
                      />
                      {incompleteError && (
                        <p className="text-[11px] font-bold text-rose-600">{incompleteError}</p>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIncompleteTargetId(null);
                            setIncompleteRemarks('');
                            setIncompleteError('');
                          }}
                          className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isRespondingId === rem.id}
                          onClick={() => handleConfirmIncomplete(rem)}
                          className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Remarks &amp; Mark Incomplete</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-1 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={isRespondingId === rem.id}
                        onClick={() => handleMarkCompleted(rem)}
                        className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Complete (مکمل)</span>
                      </button>
                      <button
                        type="button"
                        disabled={isRespondingId === rem.id}
                        onClick={() => {
                          setIncompleteTargetId(rem.id);
                          setIncompleteRemarks('');
                          setIncompleteError('');
                        }}
                        className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Incomplete (نامکمل)</span>
                      </button>
                    </div>
                  )
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
