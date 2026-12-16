/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  RotateCcw,
  Search,
  Trash2
} from 'lucide-react';
import type {
  AssistantLangMode,
  SmartAssistantBroadcastQueue,
  SmartAssistantBroadcastRecipient,
  SuperAdminBroadcastAudience
} from '../core/localSmartAssistant';
import { formatBroadcastMessageForShop } from '../core/localSmartAssistant';

interface SmartAssistantBroadcastCardProps {
  queue: SmartAssistantBroadcastQueue;
  replyMode: AssistantLangMode;
  isDark: boolean;
}

const SA_BROADCAST_LOG_KEY = 'nh_sa_broadcast_log_v1';

interface BroadcastSentLogRecord {
  lastSentAtMs: number;
  count: number;
}

function loadBroadcastLog(): Record<string, BroadcastSentLogRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SA_BROADCAST_LOG_KEY);
    return raw ? (JSON.parse(raw) as Record<string, BroadcastSentLogRecord>) : {};
  } catch {
    return {};
  }
}

function saveBroadcastLog(log: Record<string, BroadcastSentLogRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SA_BROADCAST_LOG_KEY, JSON.stringify(log));
  } catch {}
}

function formatAgoShort(ms?: number): string {
  if (!ms) return '';
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  return `${diffDays}d ago`;
}

const AUDIENCE_OPTIONS: Array<{ id: SuperAdminBroadcastAudience; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pro', label: 'Pro' },
  { id: 'basic', label: 'Basic' },
  { id: 'free', label: 'Free' },
  { id: 'new_10d', label: 'New 10d' },
  { id: 'new_30d', label: 'New 30d' },
  { id: 'expiring', label: 'Expiring' },
  { id: 'locked', label: 'Locked' }
];

export const SmartAssistantBroadcastCard: React.FC<SmartAssistantBroadcastCardProps> = ({
  queue,
  replyMode,
  isDark
}) => {
  const [audience, setAudience] = useState<SuperAdminBroadcastAudience>(queue.defaultAudience);
  const [cityFilter, setCityFilter] = useState<string>(queue.defaultCityFilter || 'ALL');
  const [messageTemplate, setMessageTemplate] = useState<string>(queue.defaultMessage);
  const [searchText, setSearchText] = useState<string>('');
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [historyLog, setHistoryLog] = useState<Record<string, BroadcastSentLogRecord>>(() =>
    loadBroadcastLog()
  );
  const [attachedImageFile, setAttachedImageFile] = useState<File | null>(null);
  const [attachedImageUrl, setAttachedImageUrl] = useState<string | null>(null);
  const [imageCopyNotice, setImageCopyNotice] = useState<string | null>(null);
  const [copiedShopId, setCopiedShopId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (attachedImageUrl) {
        URL.revokeObjectURL(attachedImageUrl);
      }
    };
  }, [attachedImageUrl]);

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    queue.recipients.forEach(r => {
      if (r.city && r.city.trim()) set.add(r.city.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [queue.recipients]);

  const filteredRecipients = useMemo(() => {
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const q = searchText.trim().toLowerCase();

    return queue.recipients.filter(rec => {
      if (audience === 'active' && !rec.isActive) return false;
      if (audience === 'locked' && rec.isActive) return false;
      if (audience === 'pro' && rec.packageType !== 'pro') return false;
      if (audience === 'basic' && rec.packageType !== 'basic') return false;
      if (audience === 'free' && rec.packageType !== 'free') return false;
      if (audience === 'new_10d' && rec.createdAtMs < nowMs - 10 * dayMs) return false;
      if (audience === 'new_30d' && rec.createdAtMs < nowMs - 30 * dayMs) return false;
      if (audience === 'expiring' && !rec.isExpiringOrExpired) return false;

      if (cityFilter !== 'ALL') {
        const locStr = `${rec.city || ''} ${rec.province || ''}`.toLowerCase();
        if (!locStr.includes(cityFilter.toLowerCase())) return false;
      }

      if (!q) return true;
      return (
        rec.shopName.toLowerCase().includes(q) ||
        rec.ownerName.toLowerCase().includes(q) ||
        rec.phone.toLowerCase().includes(q) ||
        (rec.city || '').toLowerCase().includes(q)
      );
    });
  }, [queue.recipients, audience, cityFilter, searchText]);

  const sentCount = useMemo(
    () => filteredRecipients.filter(r => sentIds[r.shopId]).length,
    [filteredRecipients, sentIds]
  );

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (attachedImageUrl) {
      URL.revokeObjectURL(attachedImageUrl);
    }
    const objUrl = URL.createObjectURL(file);
    setAttachedImageFile(file);
    setAttachedImageUrl(objUrl);
    setImageCopyNotice(null);
  };

  const handleClearImage = () => {
    if (attachedImageUrl) {
      URL.revokeObjectURL(attachedImageUrl);
    }
    setAttachedImageFile(null);
    setAttachedImageUrl(null);
    setImageCopyNotice(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCopyImageToClipboard = async () => {
    if (!attachedImageFile || !attachedImageUrl) return;
    try {
      const ClipboardItemCtor = (window as any).ClipboardItem;
      if (!navigator.clipboard?.write || !ClipboardItemCtor) {
        setImageCopyNotice('Browser clipboard image copy support nahi karta — WhatsApp mein directly attach karein.');
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = attachedImageUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0);
      const pngBlob: Blob = await new Promise((resolve, reject) => {
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('PNG encode failed'))), 'image/png');
      });

      await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': pngBlob })]);
      setImageCopyNotice('Image copy ho gayi! WhatsApp khulte hi Ctrl+V / Paste kar ke Send karein.');
    } catch {
      setImageCopyNotice('Image direct copy allow nahi hui — WhatsApp mein gallery se select kar lein.');
    }
  };

  const buildWaUrl = (rec: SmartAssistantBroadcastRecipient): string => {
    const personalized = formatBroadcastMessageForShop(messageTemplate, rec);
    return `https://wa.me/${rec.waPhone}?text=${encodeURIComponent(personalized)}`;
  };

  const handleCopyShopMessage = (rec: SmartAssistantBroadcastRecipient) => {
    const personalized = formatBroadcastMessageForShop(messageTemplate, rec);
    try {
      navigator.clipboard?.writeText(personalized);
      setCopiedShopId(rec.shopId);
      window.setTimeout(() => {
        setCopiedShopId(prev => (prev === rec.shopId ? null : prev));
      }, 1600);
    } catch {}
  };

  const markSent = (shopId: string) => {
    setSentIds(prev => ({ ...prev, [shopId]: true }));
    setHistoryLog(prev => {
      const existing = prev[shopId];
      const next: Record<string, BroadcastSentLogRecord> = {
        ...prev,
        [shopId]: {
          lastSentAtMs: Date.now(),
          count: (existing?.count || 0) + 1
        }
      };
      saveBroadcastLog(next);
      return next;
    });
  };

  const toggleSent = (shopId: string) => {
    setSentIds(prev => ({ ...prev, [shopId]: !prev[shopId] }));
  };

  return (
    <div
      className={`rounded-xl border p-2.5 space-y-2.5 ${
        isDark
          ? 'bg-[#111b21] border-emerald-700/60 text-slate-100'
          : 'bg-emerald-50/60 border-emerald-200 text-slate-900'
      }`}
    >
      {/* Audience Filter Pills */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wide opacity-80">
          <span>
            {replyMode === 'ur'
              ? 'آڈینس منتخب کریں'
              : replyMode === 'roman_ur'
              ? 'Audience Chunein'
              : 'Target Audience'}
          </span>
          <span className="text-emerald-600 dark:text-emerald-400">
            Sent {sentCount}/{filteredRecipients.length}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {AUDIENCE_OPTIONS.map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setAudience(opt.id)}
              className={`px-2 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer border ${
                audience === opt.id
                  ? 'bg-[#008069] border-[#008069] text-white'
                  : isDark
                  ? 'bg-[#202c33] border-slate-700 text-slate-300 hover:border-emerald-500'
                  : 'bg-white border-emerald-200 text-slate-700 hover:bg-emerald-100/60'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* City / Location Filter */}
      {availableCities.length > 0 && (
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <select
            value={cityFilter}
            onChange={e => setCityFilter(e.target.value)}
            aria-label="Filter by city"
            className={`flex-1 px-2 py-1 rounded-lg border text-[11px] font-semibold outline-none ${
              isDark
                ? 'bg-[#202c33] border-slate-700 text-slate-100'
                : 'bg-white border-emerald-200 text-slate-800'
            }`}
          >
            <option value="ALL">All Cities ({queue.recipients.length})</option>
            {availableCities.map(city => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Editable Update Message Prompt */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10.5px] font-bold opacity-80">
          <span>
            {replyMode === 'ur'
              ? 'واٹس ایپ میسج ({owner_name}, {shop_name}, {expiry_date})'
              : 'Message ({owner_name}, {shop_name}, {expiry_date})'}
          </span>
        </div>
        <textarea
          rows={3}
          value={messageTemplate}
          onChange={e => setMessageTemplate(e.target.value)}
          className={`w-full rounded-lg border px-2.5 py-1.5 text-[11.5px] leading-snug outline-none resize-y ${
            isDark
              ? 'bg-[#202c33] border-slate-700 text-slate-100 focus:border-emerald-500'
              : 'bg-white border-emerald-200 text-slate-800 focus:border-emerald-600'
          }`}
        />
      </div>

      {/* Update Image Attachment + 1-Click Copy Image */}
      <div
        className={`rounded-lg border p-2 space-y-2 ${
          isDark ? 'bg-[#182229] border-slate-700/80' : 'bg-white border-emerald-200/80'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleSelectImage}
          className="hidden"
        />
        {!attachedImageUrl ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`w-full py-1.5 px-2.5 rounded-lg border border-dashed text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              isDark
                ? 'border-emerald-600/60 text-emerald-300 hover:bg-emerald-950/40'
                : 'border-emerald-400 text-emerald-800 hover:bg-emerald-50'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>
              {replyMode === 'ur'
                ? 'اپڈیٹ بینر / تصویر اٹیچ کریں (اختیاری)'
                : 'Update Image / Banner Attach Karein (Optional)'}
            </span>
          </button>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <img
                src={attachedImageUrl}
                alt="Update attachment preview"
                className="w-12 h-12 rounded-lg object-cover border border-emerald-300/60 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[11px] font-bold truncate">
                  {attachedImageFile?.name || 'Update Banner'}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopyImageToClipboard}
                    className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Image (Paste in WA)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearImage}
                    className={`p-1 rounded-md cursor-pointer ${
                      isDark ? 'bg-slate-700 text-rose-300' : 'bg-rose-50 text-rose-600'
                    }`}
                    title="Remove image"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
            {imageCopyNotice && (
              <div className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                {imageCopyNotice}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Search + Reset Progress */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            placeholder="Filter shop / phone / city..."
            className={`w-full pl-7 pr-2.5 py-1 text-[11px] rounded-lg border outline-none ${
              isDark
                ? 'bg-[#202c33] border-slate-700 text-slate-100'
                : 'bg-white border-emerald-200 text-slate-800'
            }`}
          />
        </div>
        {sentCount > 0 && (
          <button
            type="button"
            onClick={() => setSentIds({})}
            title="Reset session sent checkmarks"
            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer border ${
              isDark
                ? 'bg-[#202c33] border-slate-700 text-slate-300'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Click-by-Click Recipient Queue + Follow-Up Sent Log */}
      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
        {filteredRecipients.length === 0 ? (
          <div className="text-center py-4 text-[11px] opacity-75">
            Is filter mein koi valid WhatsApp number wala store nahi mila.
          </div>
        ) : (
          filteredRecipients.map((rec, idx) => {
            const isSent = Boolean(sentIds[rec.shopId]);
            const prevLog = historyLog[rec.shopId];
            return (
              <div
                key={rec.shopId}
                className={`p-2 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                  isSent
                    ? isDark
                      ? 'bg-emerald-950/35 border-emerald-800/50 opacity-80'
                      : 'bg-emerald-100/60 border-emerald-300 opacity-85'
                    : isDark
                    ? 'bg-[#202c33] border-slate-700/80'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold opacity-60">{idx + 1}.</span>
                    <span className="text-[11.5px] font-bold truncate">{rec.shopName}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold uppercase ${
                        rec.packageType === 'pro'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'
                          : rec.packageType === 'basic'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {rec.packageType}
                    </span>
                    {prevLog && (
                      <span className="px-1.5 py-0.2 rounded text-[9.5px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300">
                        Sent {formatAgoShort(prevLog.lastSentAtMs)}
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] opacity-75 truncate">
                    {rec.ownerName} · {rec.phone}
                    {rec.city ? ` · ${rec.city}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyShopMessage(rec)}
                    title="Copy personalized message"
                    className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                      copiedShopId === rec.shopId
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : isDark
                        ? 'bg-[#111b21] border-slate-700 text-slate-300 hover:border-emerald-500'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-emerald-50'
                    }`}
                  >
                    {copiedShopId === rec.shopId ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>

                  <a
                    href={buildWaUrl(rec)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markSent(rec.shopId)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 transition-colors ${
                      isSent
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[#008069] hover:bg-[#075e54] text-white'
                    }`}
                  >
                    {isSent ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Sent</span>
                      </>
                    ) : (
                      <>
                        <MessageCircle className="w-3 h-3" />
                        <span>Send</span>
                      </>
                    )}
                  </a>

                  {isSent && (
                    <button
                      type="button"
                      onClick={() => toggleSent(rec.shopId)}
                      title="Unmark sent"
                      className="text-[10px] opacity-60 hover:opacity-100 px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
