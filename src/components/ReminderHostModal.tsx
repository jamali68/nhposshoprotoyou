/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Global Reminder Host:
 * 1. Quick Create Reminder Modal (opened from any transaction's "Reminder" button or Reminders View)
 * 2. Push Notification Style Top Alert Banner (when a reminder becomes due OR when someone replies Complete/Incomplete with Remarks)
 * 3. Bell Icon (🔔) Popup Modal (shows Reminder Text, Date & Time AM/PM, Sender, and Complete / Incomplete + Remarks buttons)
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bell,
  X,
  CheckCircle2,
  XCircle,
  Send,
  Clock,
  Calendar,
  User as UserIcon,
  Users,
  AlertTriangle,
  MessageSquare,
  Sparkles,
  ExternalLink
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
  formatFriendlyReminderDate,
  isReminderDueForUser,
  isReminderFeedbackUnreadForUser,
  playReminderAlertChime,
  triggerReminderOsNotification
} from '../services/reminderService';
import { superAdminService } from '../superadmin/superAdminService';

interface ReminderHostModalProps {
  isBellModalOpen: boolean;
  onCloseBellModal: () => void;
  onOpenBellModal: () => void;
}

export const ReminderHostModal: React.FC<ReminderHostModalProps> = ({
  isBellModalOpen,
  onCloseBellModal,
  onOpenBellModal
}) => {
  const {
    currentUser,
    currentShop,
    staffAccounts,
    reminders,
    reminderModalOpen,
    reminderModalSeed,
    closeReminderModal,
    addReminder,
    respondToReminder,
    acknowledgeReminderResponse,
    setActiveView
  } = usePOS();

  const myKey = useMemo(() => getCurrentReminderUserKey(currentUser), [currentUser]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Tick every 5 seconds so scheduled time reminders fire right on time
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Track which due reminder IDs and response feedback IDs have already triggered a live push toast in this session
  const toastedDueIdsRef = useRef<Set<string>>(new Set());
  const toastedFeedbackIdsRef = useRef<Set<string>>(new Set());

  const [activePushBanner, setActivePushBanner] = useState<{
    kind: 'due_reminder' | 'response_feedback';
    reminder: ShopReminder;
  } | null>(null);

  // Incomplete Remarks state inside Bell Popup / Push Popup
  const [incompleteTargetId, setIncompleteTargetId] = useState<string | null>(null);
  const [incompleteRemarks, setIncompleteRemarks] = useState<string>('');
  const [incompleteError, setIncompleteError] = useState<string>('');
  const [isRespondingId, setIsRespondingId] = useState<string | null>(null);

  // Due pending reminders for current user (or All)
  const dueRemindersForMe = useMemo(() => {
    if (!myKey) return [];
    return reminders.filter(r => isReminderDueForUser(r, myKey, nowMs));
  }, [reminders, myKey, nowMs]);

  // Unread Complete/Incomplete feedback notifications for creator (or All)
  const unreadFeedbackForMe = useMemo(() => {
    if (!myKey) return [];
    return reminders.filter(r => isReminderFeedbackUnreadForUser(r, myKey));
  }, [reminders, myKey]);

  const [, setPermTick] = useState(0);
  useEffect(() => {
    const onUpdate = () => setPermTick(t => t + 1);
    window.addEventListener('taj_module_control_updated', onUpdate);
    return () => window.removeEventListener('taj_module_control_updated', onUpdate);
  }, []);

  const isRemindersUnlocked = Boolean(
    currentUser &&
      ((currentUser.role === 'super_admin' &&
        superAdminService.isMasterAdminEmail(currentUser.email)) ||
        superAdminService.isModuleUnlockedForUser('reminders', {
          ...currentUser,
          shopId: currentShop?.id || currentUser.shopId
        }).unlocked)
  );

  // Trigger Push Notification banner + sound chime when a new reminder becomes due or a response arrives
  useEffect(() => {
    if (!currentUser || !myKey || !isRemindersUnlocked) return;

    // 1. Check for newly arrived Complete / Incomplete response feedback first
    for (const fb of unreadFeedbackForMe) {
      const fbKey = `${fb.id}:${fb.status}:${fb.responded_at_ms || ''}`;
      if (!toastedFeedbackIdsRef.current.has(fbKey)) {
        toastedFeedbackIdsRef.current.add(fbKey);
        setActivePushBanner({ kind: 'response_feedback', reminder: fb });
        playReminderAlertChime();
        const meta = getReminderTypeMeta(fb.type);
        const statusTitle =
          fb.status === 'completed'
            ? `✅ Reminder Completed by ${fb.responded_by_name || 'User'}`
            : `⚠️ Reminder Incomplete — ${fb.responded_by_name || 'User'}`;
        const bodyText =
          fb.status === 'incomplete' && fb.response_remarks
            ? `Remarks: ${fb.response_remarks} (${meta.label})`
            : `${meta.label}: ${fb.message}`;
        triggerReminderOsNotification(statusTitle, bodyText, `nh-rem-fb-${fb.id}`);
        return;
      }
    }

    // 2. Check for due reminders
    for (const rem of dueRemindersForMe) {
      if (!toastedDueIdsRef.current.has(rem.id)) {
        toastedDueIdsRef.current.add(rem.id);
        setActivePushBanner({ kind: 'due_reminder', reminder: rem });
        playReminderAlertChime();
        const meta = getReminderTypeMeta(rem.type);
        triggerReminderOsNotification(
          `🔔 ${meta.emoji} ${meta.label} (${rem.scheduled_time_12h})`,
          `${rem.message} — From: ${rem.created_by_name}`,
          `nh-rem-due-${rem.id}`
        );
        return;
      }
    }
  }, [dueRemindersForMe, unreadFeedbackForMe, currentUser, myKey, isRemindersUnlocked]);

  // ============================================================================
  // QUICK CREATE REMINDER MODAL STATE
  // ============================================================================
  const [remType, setRemType] = useState<ReminderType>('recovery_amount');
  const [remMessage, setRemMessage] = useState<string>('');
  const [sendMode, setSendMode] = useState<'instant' | 'scheduled'>('instant');
  const [schedDate, setSchedDate] = useState<string>(() => getNow12HourParts().date);
  const [schedHour12, setSchedHour12] = useState<number>(() => getNow12HourParts().hour12);
  const [schedMinute, setSchedMinute] = useState<number>(() => getNow12HourParts().minute);
  const [schedPeriod, setSchedPeriod] = useState<'AM' | 'PM'>(() => getNow12HourParts().period);
  const [targetUserKey, setTargetUserKey] = useState<string>('all');
  const [createError, setCreateError] = useState<string>('');
  const [isCreating, setIsCreating] = useState<boolean>(false);

  // Build available recipient options (All Users, Shop Admin, and every active Staff Member)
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

  // Populate seed whenever Quick Create Modal opens
  useEffect(() => {
    if (reminderModalOpen) {
      const nowParts = getNow12HourParts();
      setRemType(reminderModalSeed?.type || 'recovery_amount');
      setRemMessage(reminderModalSeed?.message || '');
      setSendMode('instant');
      setSchedDate(nowParts.date);
      setSchedHour12(nowParts.hour12);
      setSchedMinute(nowParts.minute);
      setSchedPeriod(nowParts.period);
      setTargetUserKey('all');
      setCreateError('');
      setIsCreating(false);
    }
  }, [reminderModalOpen, reminderModalSeed]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');

    const cleanMsg = remMessage.trim();
    if (!cleanMsg) {
      setCreateError('براہ کرم ریمائنڈر کا میسج / تفصیل لکھیں (Please enter reminder text).');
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

    setIsCreating(true);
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
        linked_source: reminderModalSeed?.linked_source || 'manual',
        linked_tx_id: reminderModalSeed?.linked_tx_id,
        linked_summary: reminderModalSeed?.linked_summary,
        linked_amount: reminderModalSeed?.linked_amount
      });
      closeReminderModal();
    } finally {
      setIsCreating(false);
    }
  };

  const handleMarkCompleted = async (rem: ShopReminder) => {
    setIsRespondingId(rem.id);
    try {
      await respondToReminder(rem.id, 'completed');
      if (activePushBanner?.reminder.id === rem.id) {
        setActivePushBanner(null);
      }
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
      setIncompleteError('براہ کرم کام مکمل نہ ہونے کی وجہ / ریمارکس لکھیں (Please enter remarks).');
      return;
    }
    setIncompleteError('');
    setIsRespondingId(rem.id);
    try {
      await respondToReminder(rem.id, 'incomplete', cleanRem);
      setIncompleteTargetId(null);
      setIncompleteRemarks('');
      if (activePushBanner?.reminder.id === rem.id) {
        setActivePushBanner(null);
      }
    } finally {
      setIsRespondingId(null);
    }
  };

  if (!isRemindersUnlocked) {
    return null;
  }

  return (
    <>
      {/* =====================================================================
          1. PUSH NOTIFICATION STYLE TOP BANNER (Due Reminder OR Response Reply)
      ====================================================================== */}
      {activePushBanner && (
        <div
          className="fixed top-2.5 inset-x-0 z-[10000] flex justify-center px-3 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-200"
          role="alert"
        >
          <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-[#111827] text-white shadow-2xl border border-amber-400/50 overflow-hidden">
            {/* Top Status Strip */}
            <div
              className={`px-3.5 py-2 flex items-center justify-between text-xs font-black ${
                activePushBanner.kind === 'response_feedback'
                  ? activePushBanner.reminder.status === 'completed'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-700'
                    : 'bg-gradient-to-r from-rose-600 to-amber-700'
                  : 'bg-gradient-to-r from-amber-500 via-orange-600 to-rose-600'
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                <Bell className="w-4 h-4 animate-bounce shrink-0" />
                <span className="truncate">
                  {activePushBanner.kind === 'response_feedback'
                    ? activePushBanner.reminder.status === 'completed'
                      ? `✅ Reminder Completed by ${activePushBanner.reminder.responded_by_name}`
                      : `⚠️ Incomplete Reply from ${activePushBanner.reminder.responded_by_name}`
                    : `🔔 Reminder Alert — ${getReminderTypeMeta(activePushBanner.reminder.type).label}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (activePushBanner.kind === 'response_feedback') {
                    void acknowledgeReminderResponse(activePushBanner.reminder.id);
                  }
                  setActivePushBanner(null);
                }}
                className="p-1 rounded-lg hover:bg-black/20 text-white/90 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Banner Body */}
            <div className="p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-amber-300 font-bold text-[10px]">
                  {getReminderTypeMeta(activePushBanner.reminder.type).emoji}{' '}
                  {getReminderTypeMeta(activePushBanner.reminder.type).label} (
                  {getReminderTypeMeta(activePushBanner.reminder.type).labelUrdu})
                </span>
                <span className="text-[10px] font-mono text-slate-300 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-400" />
                  {formatFriendlyReminderDate(activePushBanner.reminder.scheduled_date)} •{' '}
                  {activePushBanner.reminder.scheduled_time_12h}
                </span>
              </div>

              <p className="text-sm font-bold text-white leading-snug break-words">
                {activePushBanner.reminder.message}
              </p>

              {activePushBanner.reminder.linked_summary && (
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-[11px] text-amber-200 font-semibold">
                  📌 {activePushBanner.reminder.linked_summary}
                </div>
              )}

              {activePushBanner.kind === 'response_feedback' && (
                <div
                  className={`p-2.5 rounded-xl border text-xs ${
                    activePushBanner.reminder.status === 'completed'
                      ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                  }`}
                >
                  <div className="font-black">
                    {activePushBanner.reminder.status === 'completed'
                      ? `✓ ${activePushBanner.reminder.responded_by_name} نے یہ کام مکمل (Complete) کر دیا ہے۔`
                      : `⚠️ ${activePushBanner.reminder.responded_by_name} نے Incomplete مارک کیا ہے:`}
                  </div>
                  {activePushBanner.reminder.response_remarks && (
                    <p className="mt-1 font-bold text-white bg-black/30 p-2 rounded-lg">
                      💬 Remarks: &ldquo;{activePushBanner.reminder.response_remarks}&rdquo;
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                <span>From: <strong className="text-slate-200">{activePushBanner.reminder.created_by_name}</strong></span>
                <span>For: <strong className="text-amber-300">{activePushBanner.reminder.target_user_name}</strong></span>
              </div>

              {/* Action Buttons directly inside the Push Banner */}
              {activePushBanner.kind === 'due_reminder' ? (
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isRespondingId === activePushBanner.reminder.id}
                    onClick={() => handleMarkCompleted(activePushBanner.reminder)}
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Complete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const remId = activePushBanner.reminder.id;
                      setActivePushBanner(null);
                      setIncompleteTargetId(remId);
                      setIncompleteRemarks('');
                      setIncompleteError('');
                      onOpenBellModal();
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Incomplete</span>
                  </button>
                </div>
              ) : (
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void acknowledgeReminderResponse(activePushBanner.reminder.id);
                      setActivePushBanner(null);
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                  >
                    ✓ ٹھیک ہے (Acknowledge)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void acknowledgeReminderResponse(activePushBanner.reminder.id);
                      setActivePushBanner(null);
                      setActiveView('reminders');
                    }}
                    className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                  >
                    View All
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          2. BELL ICON (🔔) POPUP MODAL (Next to Online/Offline Circle)
      ====================================================================== */}
      {isBellModalOpen && (
        <div className="fixed inset-0 z-[9995] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="bg-gradient-to-r from-[#1e293b] via-[#0f172a] to-[#1e293b] text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base flex items-center gap-2">
                    <span>Active Reminders &amp; Alerts</span>
                    {dueRemindersForMe.length + unreadFeedbackForMe.length > 0 && (
                      <span className="px-2 py-0.5 text-[11px] rounded-full bg-rose-600 text-white font-mono">
                        {dueRemindersForMe.length + unreadFeedbackForMe.length}
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    ریمائنڈر ٹیکسٹ، وقت اور Complete / Incomplete جواب
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseBellModal}
                className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body List */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1 bg-slate-50">
              {/* Section A: Unread Complete / Incomplete Responses */}
              {unreadFeedbackForMe.map(fb => {
                const meta = getReminderTypeMeta(fb.type);
                return (
                  <div
                    key={`fb-${fb.id}`}
                    className={`rounded-2xl p-4 border-2 shadow-sm space-y-2.5 ${
                      fb.status === 'completed'
                        ? 'bg-emerald-50/90 border-emerald-300'
                        : 'bg-rose-50/90 border-rose-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                          fb.status === 'completed'
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : 'bg-rose-600 text-white border-rose-700'
                        }`}
                      >
                        {fb.status === 'completed'
                          ? `✓ COMPLETED BY ${fb.responded_by_name?.toUpperCase()}`
                          : `✕ INCOMPLETE — ${fb.responded_by_name?.toUpperCase()}`}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-slate-600">
                        {formatFriendlyReminderDate(fb.scheduled_date)} • {fb.scheduled_time_12h}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-slate-600">
                      {meta.emoji} {meta.label} ({meta.labelUrdu})
                    </div>

                    <p className="text-sm font-black text-slate-900 break-words">
                      {fb.message}
                    </p>

                    {fb.response_remarks && (
                      <div className="p-3 rounded-xl bg-white border border-rose-200 text-xs space-y-1">
                        <div className="font-black text-rose-700 flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Remarks / جواب ({fb.responded_by_name}):</span>
                        </div>
                        <p className="font-bold text-slate-800 break-words">
                          &ldquo;{fb.response_remarks}&rdquo;
                        </p>
                      </div>
                    )}

                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => acknowledgeReminderResponse(fb.id)}
                        className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs cursor-pointer"
                      >
                        ✓ پڑھ لیا (Dismiss Notification)
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Section B: Due Pending Reminders for Current User / All */}
              {dueRemindersForMe.map(rem => {
                const meta = getReminderTypeMeta(rem.type);
                const isEnteringRemarks = incompleteTargetId === rem.id;
                return (
                  <div
                    key={rem.id}
                    className="bg-white rounded-2xl p-4 border-2 border-amber-300 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${meta.badgeClass}`}>
                        {meta.emoji} {meta.label} ({meta.labelUrdu})
                      </span>
                      <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-600" />
                        {formatFriendlyReminderDate(rem.scheduled_date)} • {rem.scheduled_time_12h}
                      </span>
                    </div>

                    <p className="text-sm sm:text-base font-black text-slate-900 leading-snug break-words bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                      {rem.message}
                    </p>

                    {rem.linked_summary && (
                      <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-900">
                        📌 Transaction: {rem.linked_summary}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold flex-wrap gap-2">
                      <span>
                        بھیجنے والا (From): <strong className="text-slate-800">{rem.created_by_name}</strong>
                      </span>
                      <span>
                        برائے (To): <strong className="text-indigo-700">{rem.target_user_name}</strong>
                      </span>
                    </div>

                    {/* Remarks Input Box when "Incomplete" is pressed */}
                    {isEnteringRemarks ? (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5 animate-in fade-in duration-150">
                        <label className="block text-xs font-black text-rose-800">
                          ⚠️ کام مکمل نہ ہونے کی وجہ / Remarks لکھیں (بھیجنے والے کو فوراً نوٹیفکیشن جائے گا):
                        </label>
                        <textarea
                          rows={2}
                          value={incompleteRemarks}
                          onChange={e => {
                            setIncompleteRemarks(e.target.value);
                            setIncompleteError('');
                          }}
                          placeholder="یہاں ریمارکس یا جواب لکھیں (مثلاً: کسٹمر نے کل کا ٹائم دیا ہے / مال ابھی نہیں آیا)..."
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
                            className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send Remarks &amp; Mark Incomplete</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Complete & Incomplete Buttons */
                      <div className="pt-1 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={isRespondingId === rem.id}
                          onClick={() => handleMarkCompleted(rem)}
                          className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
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
                          className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>Incomplete (نامکمل)</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {dueRemindersForMe.length === 0 && unreadFeedbackForMe.length === 0 && (
                <div className="text-center py-10 space-y-2">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-black text-slate-800">
                    اس وقت کوئی پینڈنگ ریمائنڈر نہیں ہے!
                  </p>
                  <p className="text-xs text-slate-500">
                    نیا ریمائنڈر لگانے یا تمام ریمائنڈرز دیکھنے کیلئے نیچے بٹن دبائیں۔
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onCloseBellModal();
                  setActiveView('reminders');
                }}
                className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-black text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Full Reminders Module</span>
              </button>
              <button
                type="button"
                onClick={onCloseBellModal}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          3. QUICK CREATE REMINDER MODAL (From Transaction Entry or Module)
      ====================================================================== */}
      {reminderModalOpen && (
        <div className="fixed inset-0 z-[9996] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-white" />
                <div>
                  <h3 className="font-black text-base leading-tight">
                    Set Reminder (ریمائنڈر لگائیں)
                  </h3>
                  <p className="text-[11px] text-amber-100">
                    ایڈمن، اسٹاف یا تمام یوزرز کو فوری یا مقررہ وقت پر الرٹ بھیجیں
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeReminderModal}
                className="p-1 rounded-xl text-amber-100 hover:text-white hover:bg-black/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              {reminderModalSeed?.linked_summary && (
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 font-bold text-xs flex items-center justify-between gap-2">
                  <span className="truncate">📌 Linked Entry: {reminderModalSeed.linked_summary}</span>
                </div>
              )}

              {/* 1. Reminder Type */}
              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase mb-1.5">
                  1. Reminder Type (ریمائنڈر کی قسم) <span className="text-rose-500">*</span>
                </label>
                <select
                  value={remType}
                  onChange={e => setRemType(e.target.value as ReminderType)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
                >
                  {REMINDER_TYPE_OPTIONS.map(opt => (
                    <option key={opt.id} value={opt.id}>
                      {opt.emoji} {opt.label} — ({opt.labelUrdu})
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Target User / All */}
              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase mb-1.5">
                  2. Send To (کس یوزر کو بھیجنا ہے؟) <span className="text-rose-500">*</span>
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
              </div>

              {/* 3. Reminder Message Box */}
              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase mb-1.5">
                  3. Reminder Text / Details (پیغام لکھیں) <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={remMessage}
                  onChange={e => setRemMessage(e.target.value)}
                  placeholder="ریمائنڈر کی تفصیل لکھیں (مثلاً: کسٹمر سے 5,000 ریکوری کرنی ہے / ایکسپائر مال واپس کرنا ہے)..."
                  required
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
                />
              </div>

              {/* 4. Instant vs Scheduled Date & Time (AM/PM) */}
              <div className="space-y-2.5">
                <label className="block text-[11px] font-black text-slate-700 uppercase">
                  4. Delivery Time (فوری بھیجیں یا وقت مقرر کریں)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSendMode('instant')}
                    className={`py-2.5 px-3 rounded-xl font-black text-xs border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      sendMode === 'instant'
                        ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                        : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Instantly (فوراً)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendMode('scheduled')}
                    className={`py-2.5 px-3 rounded-xl font-black text-xs border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      sendMode === 'scheduled'
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                        : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Set Date &amp; Time</span>
                  </button>
                </div>

                {sendMode === 'scheduled' && (
                  <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3 animate-in fade-in duration-150">
                    <div>
                      <label className="block text-[10px] font-black text-indigo-900 uppercase mb-1">
                        Date (تاریخ)
                      </label>
                      <input
                        type="date"
                        value={schedDate}
                        onChange={e => setSchedDate(e.target.value)}
                        required
                        className="w-full p-2 rounded-xl bg-white border border-indigo-200 font-bold text-slate-900 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-black text-indigo-900 uppercase mb-1">
                        Time (وقت — Hour : Minute AM/PM)
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={schedHour12}
                          onChange={e => setSchedHour12(Number(e.target.value))}
                          className="p-2 rounded-xl bg-white border border-indigo-200 font-black text-slate-900 text-xs text-center"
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
                          className="p-2 rounded-xl bg-white border border-indigo-200 font-black text-slate-900 text-xs text-center"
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
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeReminderModal}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  <span>
                    {isCreating
                      ? 'Sending...'
                      : sendMode === 'instant'
                      ? 'Send Reminder Now'
                      : 'Schedule Reminder'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
