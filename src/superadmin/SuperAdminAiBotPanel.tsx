/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  MessageCircle,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  Trash2,
  X
} from 'lucide-react';
import {
  AiBotFeedbackEntry,
  SmartAssistantTaughtQaRule,
  deleteAiBotFeedbackEntry,
  deleteTaughtQaRule,
  extractSuggestedKeywords,
  fetchAiBotFeedbackInbox,
  fetchAllTaughtQaRulesForSuperAdmin,
  getCachedTaughtQaRules,
  saveTaughtQaRule,
  toggleTaughtQaRuleActive,
  updateAiBotFeedbackStatus
} from '../core/smartAssistantLearning';
import { TenantShopInfo } from './types';
import { formatSaWhatsAppNumber } from './subscriptionPaymentService';
import { autoDraftMultiLangBotAnswer } from './storeCrmNotesService';

interface SuperAdminAiBotPanelProps {
  isFirebaseMasterVerified: boolean;
  isVerifyingCloudAuth: boolean;
  onVerifyMasterGoogleCloudAuth: () => void;
  currentAdminEmail?: string;
  shops?: TenantShopInfo[];
}

type InboxFilter = 'all' | 'open' | 'high' | 'pain_point' | 'unanswered' | 'done';

function formatShortDateTime(iso?: string): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' +
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  );
}

export const SuperAdminAiBotPanel: React.FC<SuperAdminAiBotPanelProps> = ({
  isFirebaseMasterVerified,
  isVerifyingCloudAuth,
  onVerifyMasterGoogleCloudAuth,
  currentAdminEmail,
  shops = []
}) => {
  const [subTab, setSubTab] = useState<'inbox' | 'rules'>('inbox');
  const [feedbackEntries, setFeedbackEntries] = useState<AiBotFeedbackEntry[]>([]);
  const [taughtRules, setTaughtRules] = useState<SmartAssistantTaughtQaRule[]>(() =>
    getCachedTaughtQaRules()
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Filters & search
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('open');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // 1-Click Teach Bot / Edit Rule Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRuleCreatedAt, setEditingRuleCreatedAt] = useState<string | undefined>(undefined);
  const [sourceFeedback, setSourceFeedback] = useState<AiBotFeedbackEntry | null>(null);
  const [sampleQuestionDraft, setSampleQuestionDraft] = useState<string>('');
  const [keywordsDraft, setKeywordsDraft] = useState<string>('');
  const [titleRomanDraft, setTitleRomanDraft] = useState<string>('');
  const [answerRomanDraft, setAnswerRomanDraft] = useState<string>('');
  const [stepsRomanDraft, setStepsRomanDraft] = useState<string>('');
  const [showMultiLangFields, setShowMultiLangFields] = useState<boolean>(false);
  const [titleUrDraft, setTitleUrDraft] = useState<string>('');
  const [answerUrDraft, setAnswerUrDraft] = useState<string>('');
  const [stepsUrDraft, setStepsUrDraft] = useState<string>('');
  const [titleEnDraft, setTitleEnDraft] = useState<string>('');
  const [answerEnDraft, setAnswerEnDraft] = useState<string>('');
  const [stepsEnDraft, setStepsEnDraft] = useState<string>('');
  const [isSavingRule, setIsSavingRule] = useState<boolean>(false);

  const showToast = (ok: boolean, text: string) => {
    setBanner({ ok, text });
    window.setTimeout(() => {
      setBanner(prev => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const loadAllData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [inbox, rules] = await Promise.all([
        fetchAiBotFeedbackInbox(),
        fetchAllTaughtQaRulesForSuperAdmin()
      ]);
      setFeedbackEntries(inbox);
      setTaughtRules(rules);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toLowerCase().includes('permission')) {
        setLoadError(
          'Master Google Cloud Auth required to load Super Admin AI Bot Inbox. Click "Verify Cloud Auth" above.'
        );
      } else {
        setLoadError('Could not load AI Bot Learning data. Please check internet and tap Refresh.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isFirebaseMasterVerified) {
      void loadAllData();
    }
  }, [isFirebaseMasterVerified]);

  // Compute frequency statistics across all entries with same normalized_key
  const frequencyByNormKey = useMemo(() => {
    const map = new Map<string, { totalAsks: number; shopCount: number }>();
    const shopsPerKey = new Map<string, Set<string>>();
    for (const entry of feedbackEntries) {
      const key = entry.normalized_key || entry.id;
      const cur = map.get(key) || { totalAsks: 0, shopCount: 0 };
      cur.totalAsks += Math.max(1, entry.ask_count || 1);
      const shopSet = shopsPerKey.get(key) || new Set<string>();
      shopSet.add(entry.shop_id || entry.shop_name);
      shopsPerKey.set(key, shopSet);
      cur.shopCount = shopSet.size;
      map.set(key, cur);
    }
    return map;
  }, [feedbackEntries]);

  // Compute top repeated open pain-points / unanswered gaps digest (priority sorted)
  const topPainDigest = useMemo(() => {
    const cluster = new Map<
      string,
      { key: string; sample: AiBotFeedbackEntry; totalAsks: number; shops: Set<string> }
    >();
    feedbackEntries
      .filter(e => e.status === 'open')
      .forEach(entry => {
        const key = entry.normalized_key || entry.id;
        const cur = cluster.get(key) || {
          key,
          sample: entry,
          totalAsks: 0,
          shops: new Set<string>()
        };
        cur.totalAsks += Math.max(1, entry.ask_count || 1);
        cur.shops.add(entry.shop_id || entry.shop_name);
        if (entry.priority === 'high' && cur.sample.priority !== 'high') {
          cur.sample = entry;
        }
        cluster.set(key, cur);
      });
    return Array.from(cluster.values())
      .sort((a, b) => {
        if (b.shops.size !== a.shops.size) return b.shops.size - a.shops.size;
        return b.totalAsks - a.totalAsks;
      })
      .slice(0, 4);
  }, [feedbackEntries]);

  const shopByIdMap = useMemo(() => {
    const map = new Map<string, TenantShopInfo>();
    shops.forEach(s => map.set(s.id, s));
    return map;
  }, [shops]);

  const buildSupportReplyUrl = (entry: AiBotFeedbackEntry): string | null => {
    const matchedShop =
      shopByIdMap.get(entry.shop_id) ||
      shops.find(
        s => s.shop_name.trim().toLowerCase() === (entry.shop_name || '').trim().toLowerCase()
      );
    const waPhone = formatSaWhatsAppNumber(matchedShop?.phone);
    if (!waPhone) return null;
    const owner = matchedShop?.owner_name || entry.shop_name;
    const issueSummary = (entry.user_note || entry.masked_query || '').slice(0, 140);
    const msg = `Assalam-o-Alaikum ${owner} (${entry.shop_name}), aap ne NH POS AI Bot par sawal/masla bheja tha: "${issueSummary}". Main aap ki madad ke liye hazir hoon — baraye meherbani batayein kya issue aa raha hai?`;
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
  };

  const kpi = useMemo(() => {
    const openCount = feedbackEntries.filter(e => e.status === 'open').length;
    const highOpenCount = feedbackEntries.filter(
      e => e.status === 'open' && (e.priority === 'high' || e.kind === 'frustration')
    ).length;
    const painPointCount = feedbackEntries.filter(
      e => e.kind === 'pain_point' || e.kind === 'thumbs_down' || Boolean(e.user_note)
    ).length;
    const activeRulesCount = taughtRules.filter(r => r.is_active).length;
    return { openCount, highOpenCount, painPointCount, activeRulesCount };
  }, [feedbackEntries, taughtRules]);

  const filteredInbox = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return feedbackEntries
      .filter(entry => {
        if (inboxFilter === 'open' && entry.status !== 'open') return false;
        if (
          inboxFilter === 'high' &&
          !(entry.priority === 'high' || entry.kind === 'frustration')
        ) {
          return false;
        }
        if (
          inboxFilter === 'pain_point' &&
          !(entry.kind === 'pain_point' || entry.kind === 'thumbs_down' || Boolean(entry.user_note))
        ) {
          return false;
        }
        if (inboxFilter === 'unanswered' && entry.kind !== 'unanswered') return false;
        if (inboxFilter === 'done' && entry.status === 'open') return false;
        if (!q) return true;
        return (
          entry.masked_query.toLowerCase().includes(q) ||
          (entry.user_note || '').toLowerCase().includes(q) ||
          entry.shop_name.toLowerCase().includes(q) ||
          entry.user_role.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Prioritize open high-priority items & higher frequency
        if (a.status === 'open' && b.status !== 'open') return -1;
        if (a.status !== 'open' && b.status === 'open') return 1;
        if (a.priority === 'high' && b.priority !== 'high') return -1;
        if (a.priority !== 'high' && b.priority === 'high') return 1;
        return (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at);
      });
  }, [feedbackEntries, inboxFilter, searchTerm]);

  const filteredRules = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return taughtRules;
    return taughtRules.filter(
      r =>
        r.title_roman.toLowerCase().includes(q) ||
        r.answer_roman.toLowerCase().includes(q) ||
        r.sample_question.toLowerCase().includes(q) ||
        r.keywords.some(k => k.toLowerCase().includes(q))
    );
  }, [taughtRules, searchTerm]);

  const openTeachFromFeedback = (entry: AiBotFeedbackEntry) => {
    const suggested = extractSuggestedKeywords(entry.masked_query);
    setEditingRuleId(null);
    setEditingRuleCreatedAt(undefined);
    setSourceFeedback(entry);
    setSampleQuestionDraft(entry.masked_query);
    setKeywordsDraft(suggested.join(', '));
    setTitleRomanDraft(entry.masked_query.slice(0, 80));
    setAnswerRomanDraft('');
    setStepsRomanDraft('');
    setShowMultiLangFields(false);
    setTitleUrDraft('');
    setAnswerUrDraft('');
    setStepsUrDraft('');
    setTitleEnDraft('');
    setAnswerEnDraft('');
    setStepsEnDraft('');
    setModalOpen(true);
  };

  const openNewRuleModal = () => {
    setEditingRuleId(null);
    setEditingRuleCreatedAt(undefined);
    setSourceFeedback(null);
    setSampleQuestionDraft('');
    setKeywordsDraft('');
    setTitleRomanDraft('');
    setAnswerRomanDraft('');
    setStepsRomanDraft('');
    setShowMultiLangFields(false);
    setTitleUrDraft('');
    setAnswerUrDraft('');
    setStepsUrDraft('');
    setTitleEnDraft('');
    setAnswerEnDraft('');
    setStepsEnDraft('');
    setModalOpen(true);
  };

  const openEditRuleModal = (rule: SmartAssistantTaughtQaRule) => {
    setEditingRuleId(rule.id);
    setEditingRuleCreatedAt(rule.created_at);
    setSourceFeedback(null);
    setSampleQuestionDraft(rule.sample_question);
    setKeywordsDraft(rule.keywords.join(', '));
    setTitleRomanDraft(rule.title_roman);
    setAnswerRomanDraft(rule.answer_roman);
    setStepsRomanDraft(rule.steps_roman || '');
    const hasCustomMulti =
      (rule.answer_ur && rule.answer_ur !== rule.answer_roman) ||
      (rule.answer_en && rule.answer_en !== rule.answer_roman);
    setShowMultiLangFields(Boolean(hasCustomMulti));
    setTitleUrDraft(rule.title_ur === rule.title_roman ? '' : rule.title_ur);
    setAnswerUrDraft(rule.answer_ur === rule.answer_roman ? '' : rule.answer_ur);
    setStepsUrDraft(rule.steps_ur || '');
    setTitleEnDraft(rule.title_en === rule.title_roman ? '' : rule.title_en);
    setAnswerEnDraft(rule.answer_en === rule.answer_roman ? '' : rule.answer_en);
    setStepsEnDraft(rule.steps_en || '');
    setModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRule) return;

    const kwList = keywordsDraft
      .split(/[,|\n]+/)
      .map(s => s.trim())
      .filter(s => s.length >= 2);
    if (kwList.length === 0) {
      showToast(false, 'Kam az kam 1 keyword likhein (comma se alag karein).');
      return;
    }
    if (!titleRomanDraft.trim() || !answerRomanDraft.trim()) {
      showToast(false, 'Title aur Answer (Roman Urdu) zaroori hain.');
      return;
    }

    setIsSavingRule(true);
    try {
      const saved = await saveTaughtQaRule({
        id: editingRuleId || undefined,
        existing_created_at: editingRuleCreatedAt,
        keywords: kwList,
        sample_question: sampleQuestionDraft.trim() || kwList[0],
        title_roman: titleRomanDraft.trim(),
        title_ur: titleUrDraft.trim() || undefined,
        title_en: titleEnDraft.trim() || undefined,
        answer_roman: answerRomanDraft.trim(),
        answer_ur: answerUrDraft.trim() || undefined,
        answer_en: answerEnDraft.trim() || undefined,
        steps_roman: stepsRomanDraft.trim() || undefined,
        steps_ur: stepsUrDraft.trim() || undefined,
        steps_en: stepsEnDraft.trim() || undefined,
        is_active: true,
        source_feedback_id: sourceFeedback?.id,
        created_by: currentAdminEmail || 'super_admin'
      });

      setTaughtRules(prev => [saved, ...prev.filter(r => r.id !== saved.id)]);

      // Mark the originating feedback (plus any open duplicates with same normalized_key) as 'taught'
      if (sourceFeedback) {
        const matchingOpen = feedbackEntries.filter(
          item =>
            item.status === 'open' &&
            (item.id === sourceFeedback.id || item.normalized_key === sourceFeedback.normalized_key)
        );
        const updatedIds = new Set<string>();
        for (const item of matchingOpen) {
          try {
            await updateAiBotFeedbackStatus(item, 'taught');
            updatedIds.add(item.id);
          } catch {
            // Best-effort status update
          }
        }
        if (updatedIds.size > 0) {
          setFeedbackEntries(prev =>
            prev.map(item =>
              updatedIds.has(item.id)
                ? { ...item, status: 'taught', updated_at: new Date().toISOString() }
                : item
            )
          );
        }
      }

      setModalOpen(false);
      showToast(
        true,
        editingRuleId
          ? 'Rule update ho gaya! Sab shops ka AI Bot ab naya jawab dega.'
          : 'Zabardast! AI Bot ko naya jawab sikha diya gaya hai — sab shops par live ho gaya!'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(
        false,
        msg.toLowerCase().includes('permission')
          ? 'Cloud permission error — pehle Master Google Cloud Auth verify karein.'
          : 'Rule save nahi ho saka. Internet check kar ke dobara koshish karein.'
      );
    } finally {
      setIsSavingRule(false);
    }
  };

  const handleToggleFeedbackStatus = async (entry: AiBotFeedbackEntry) => {
    setBusyId(entry.id);
    const nextStatus = entry.status === 'open' ? 'resolved' : 'open';
    try {
      const updated = await updateAiBotFeedbackStatus(entry, nextStatus);
      setFeedbackEntries(prev => prev.map(e => (e.id === entry.id ? updated : e)));
      showToast(true, nextStatus === 'resolved' ? 'Entry resolved mark ho gayi.' : 'Entry reopen ho gayi.');
    } catch {
      showToast(false, 'Status update nahi ho saka.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFeedback = async (entryId: string) => {
    setBusyId(entryId);
    try {
      await deleteAiBotFeedbackEntry(entryId);
      setFeedbackEntries(prev => prev.filter(e => e.id !== entryId));
      showToast(true, 'Feedback entry delete ho gayi.');
    } catch {
      showToast(false, 'Entry delete nahi ho saki.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRuleActive = async (rule: SmartAssistantTaughtQaRule) => {
    setBusyId(rule.id);
    try {
      const updated = await toggleTaughtQaRuleActive(rule);
      setTaughtRules(prev => prev.map(r => (r.id === rule.id ? updated : r)));
      showToast(
        true,
        updated.is_active ? 'Rule active ho gaya (Bot use karega).' : 'Rule hide ho gaya.'
      );
    } catch {
      showToast(false, 'Rule status change nahi ho saka.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    setBusyId(ruleId);
    try {
      await deleteTaughtQaRule(ruleId);
      setTaughtRules(prev => prev.filter(r => r.id !== ruleId));
      showToast(true, 'Taught Q&A rule delete ho gaya.');
    } catch {
      showToast(false, 'Rule delete nahi ho saka.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Master Cloud Auth Gate Banner */}
      {!isFirebaseMasterVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-amber-900">
                Master Google Cloud Auth Verification Required
              </h3>
              <p className="text-xs text-amber-800 mt-0.5">
                AI Bot Learning Inbox (unanswered user queries, pain points) aur 1-Click Teach Bot rules sync karne ke liye apna Master Gmail verify karein.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onVerifyMasterGoogleCloudAuth}
            disabled={isVerifyingCloudAuth}
            className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isVerifyingCloudAuth ? 'Verifying...' : 'Verify Cloud Auth'}
          </button>
        </div>
      )}

      {/* Toast Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Open Queries</span>
            <MessageSquareWarning className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5">{kpi.openCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Unresolved user gaps</div>
        </div>

        <div className="bg-white border border-rose-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-600">
            <span>High Priority / Struggle</span>
            <Flame className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-1.5">{kpi.highOpenCount}</div>
          <div className="text-[11px] text-rose-500 mt-0.5">Repeated confusion / complaints</div>
        </div>

        <div className="bg-white border border-amber-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
            <span>Pain Points & Thumbs Down</span>
            <ThumbsDown className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1.5">{kpi.painPointCount}</div>
          <div className="text-[11px] text-amber-600 mt-0.5">Direct user feedback notes</div>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>Active Taught Rules</span>
            <Sparkles className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1.5">{kpi.activeRulesCount}</div>
          <div className="text-[11px] text-emerald-600 mt-0.5">Live offline & online on all shops</div>
        </div>
      </div>

      {/* Main Card: Sub-Tab Bar + Search + Action Controls */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSubTab('inbox')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                subTab === 'inbox'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Bot className="w-4 h-4" />
              <span>Learning Inbox ({feedbackEntries.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('rules')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                subTab === 'rules'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Taught Bot Rules ({taughtRules.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:flex-initial min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search query, shop, keyword..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="button"
              onClick={loadAllData}
              disabled={isLoading}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={openNewRuleModal}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Teach New Q&A</span>
            </button>
          </div>
        </div>

        {/* Sub-Tab 1: Unanswered Queries & Pain Points Inbox */}
        {subTab === 'inbox' && (
          <div className="p-4 space-y-4">
            {/* Top Repeated Pain Points Digest */}
            {topPainDigest.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-900 inline-flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-rose-600" />
                    <span>Top Repeated User Gaps / Pain Points</span>
                  </span>
                  <span className="text-[11px] text-amber-800 font-medium">
                    1-Click Teach se sab shops par issue solve karein
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {topPainDigest.map(item => (
                    <div
                      key={item.key}
                      className="p-2.5 rounded-lg bg-white border border-amber-200/80 flex flex-col justify-between gap-2"
                    >
                      <div className="text-[11.5px] font-semibold text-slate-900 line-clamp-2">
                        &ldquo;{item.sample.masked_query}&rdquo;
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-mono font-bold text-slate-600">
                          {item.totalAsks}x · {item.shops.size} {item.shops.size === 1 ? 'shop' : 'shops'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openTeachFromFeedback(item.sample)}
                          className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Teach
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filter Bar */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'open', label: 'Open Only' },
                  { id: 'high', label: 'High Priority / Struggle' },
                  { id: 'pain_point', label: 'Pain Points & Thumbs Down' },
                  { id: 'unanswered', label: 'Unanswered Auto-Logs' },
                  { id: 'done', label: 'Taught & Resolved' },
                  { id: 'all', label: 'All' }
                ] as Array<{ id: InboxFilter; label: string }>
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setInboxFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                    inboxFilter === f.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {loadError && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {loadError}
              </div>
            )}

            {isLoading && feedbackEntries.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                <span className="text-xs font-medium">Loading AI Bot Learning Inbox...</span>
              </div>
            ) : filteredInbox.length === 0 ? (
              <div className="py-12 text-center space-y-1.5">
                <Bot className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">Koi entry nahi mili</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Jab bhi koi shop user aisa sawal poochega jo AI Bot na samajh sake, ya Thumbs Down / masla bhejega, woh privacy-masked ho kar foran yahan show hoga.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredInbox.map(entry => {
                  const freq = frequencyByNormKey.get(entry.normalized_key || entry.id);
                  const totalAsks = freq?.totalAsks || entry.ask_count || 1;
                  const shopCount = freq?.shopCount || 1;
                  const isBusy = busyId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className={`p-4 rounded-xl border transition-colors ${
                        entry.status !== 'open'
                          ? 'bg-slate-50/70 border-slate-200'
                          : entry.priority === 'high' || entry.kind === 'frustration'
                          ? 'bg-rose-50/40 border-rose-200'
                          : 'bg-white border-slate-200 hover:border-indigo-200'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                        <div className="space-y-2 min-w-0 flex-1">
                          {/* Badges Row */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {entry.kind === 'frustration' && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-rose-600 text-white">
                                Struggle Alert
                              </span>
                            )}
                            {entry.kind === 'pain_point' && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-amber-600 text-white">
                                User Pain Point
                              </span>
                            )}
                            {entry.kind === 'thumbs_down' && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-orange-100 text-orange-800 border border-orange-200">
                                Thumbs Down
                              </span>
                            )}
                            {entry.kind === 'unanswered' && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Unanswered
                              </span>
                            )}

                            {entry.priority === 'high' && entry.status === 'open' && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                HIGH PRIORITY
                              </span>
                            )}

                            {totalAsks > 1 && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-slate-900 text-white">
                                Asked {totalAsks}x {shopCount > 1 ? `· ${shopCount} shops` : ''}
                              </span>
                            )}

                            {entry.status === 'taught' && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
                                <Check className="w-3 h-3" /> Taught Bot
                              </span>
                            )}
                            {entry.status === 'resolved' && (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-slate-200 text-slate-700">
                                Resolved
                              </span>
                            )}
                          </div>

                          {/* Masked User Query */}
                          <div className="text-sm font-bold text-slate-900 break-words">
                            &ldquo;{entry.masked_query}&rdquo;
                          </div>

                          {/* User Pain-Point Note */}
                          {entry.user_note && (
                            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
                              <span className="font-bold">User Note / Masla: </span>
                              {entry.user_note}
                            </div>
                          )}

                          {/* Bot Reply Title (if thumbs down on an existing answer) */}
                          {entry.bot_reply_title && entry.kind !== 'unanswered' && (
                            <div className="text-[11px] text-slate-500">
                              <span className="font-semibold">Bot ne yeh jawab diya tha: </span>
                              {entry.bot_reply_title}
                            </div>
                          )}

                          {/* Metadata Footer */}
                          <div className="flex items-center gap-2.5 flex-wrap text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">{entry.shop_name}</span>
                            <span>·</span>
                            <span className="uppercase">{entry.user_role}</span>
                            <span>·</span>
                            <span>Lang: {entry.lang_mode}</span>
                            <span>·</span>
                            <span>{formatShortDateTime(entry.updated_at || entry.created_at)}</span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => openTeachFromFeedback(entry)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>1-Click Teach Bot</span>
                          </button>

                          {(() => {
                            const supportWaUrl = buildSupportReplyUrl(entry);
                            return supportWaUrl ? (
                              <a
                                href={supportWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold inline-flex items-center gap-1"
                                title="Send WhatsApp Support Reply directly to this store"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp User</span>
                              </a>
                            ) : null;
                          })()}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleFeedbackStatus(entry)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {entry.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteFeedback(entry.id)}
                            title="Delete entry"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Sub-Tab 2: Taught Q&A Rules */}
        {subTab === 'rules' && (
          <div className="p-4 space-y-3">
            {filteredRules.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">Abhi koi custom rule save nahi hai</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Learning Inbox se kisi bhi sawal par &ldquo;1-Click Teach Bot&rdquo; dabayein ya &ldquo;Teach New Q&A&rdquo; se naya jawab add karein — sab shops ke AI Bot foran seekh lenge!
                </p>
              </div>
            ) : (
              filteredRules.map(rule => {
                const isBusy = busyId === rule.id;
                return (
                  <div
                    key={rule.id}
                    className={`p-4 rounded-xl border ${
                      rule.is_active
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-50 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-slate-900">{rule.title_roman}</h4>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                              rule.is_active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {rule.is_active ? 'Active (Live)' : 'Hidden'}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                          {rule.answer_roman}
                        </p>

                        {rule.steps_roman && (
                          <div className="text-[11.5px] text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 whitespace-pre-line">
                            <span className="font-bold text-slate-700 block mb-1">Steps:</span>
                            {rule.steps_roman}
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                          {rule.keywords.map((kw, i) => (
                            <span
                              key={`${rule.id}_kw_${i}`}
                              className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>

                        <div className="text-[11px] text-slate-400">
                          Updated: {formatShortDateTime(rule.updated_at || rule.created_at)} · By {rule.created_by}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditRuleModal(rule)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleRuleActive(rule)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {rule.is_active ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Activate</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteRule(rule.id)}
                          title="Delete rule"
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* 1-Click Teach Bot Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-emerald-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingRuleId ? 'Edit Taught AI Bot Answer' : '1-Click Teach AI Bot'}
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Save karte hi sab shops ke AI Bot ko offline & online yeh jawab yaad ho jayega.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="p-5 overflow-y-auto space-y-4">
              {sourceFeedback?.user_note && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                  <span className="font-bold">User ka Masla: </span>
                  {sourceFeedback.user_note}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Sample User Question
                </label>
                <input
                  type="text"
                  value={sampleQuestionDraft}
                  onChange={e => setSampleQuestionDraft(e.target.value)}
                  placeholder="e.g. Bluetooth thermal printer kaise connect karein?"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Match Keywords (comma separated) *
                </label>
                <input
                  type="text"
                  required
                  value={keywordsDraft}
                  onChange={e => setKeywordsDraft(e.target.value)}
                  placeholder="bluetooth printer, thermal printer, printer connect, receipt print"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Jab user in mein se koi lafz ya phrase likhega (spelling thori ghalat bhi ho tab bhi), Bot aap ka jawab dikhayega.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reply Title (Roman Urdu) *
                </label>
                <input
                  type="text"
                  required
                  value={titleRomanDraft}
                  onChange={e => setTitleRomanDraft(e.target.value)}
                  placeholder="e.g. Bluetooth Thermal Printer Connect Karne ka Tareeqa"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Bot Answer (Roman Urdu) *
                </label>
                <textarea
                  required
                  rows={4}
                  value={answerRomanDraft}
                  onChange={e => setAnswerRomanDraft(e.target.value)}
                  placeholder="Saaf aur asaan Roman Urdu mein jawab likhein jo Bot user ko batayega..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Optional Step-by-Step Lines (1 step per line)
                </label>
                <textarea
                  rows={3}
                  value={stepsRomanDraft}
                  onChange={e => setStepsRomanDraft(e.target.value)}
                  placeholder={'Mobile Bluetooth ON karein aur printer pair karein\nPOS Bill screen par Print Receipt button dabayein\nPrinter select kar ke test receipt nikal lein'}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>

              {/* Optional Urdu & English Overrides */}
              <div className="border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowMultiLangFields(v => !v)}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                  >
                    {showMultiLangFields
                      ? '− Hide Custom Urdu & English Translations'
                      : '+ Optional: Add Separate Urdu & English Translations'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const drafted = autoDraftMultiLangBotAnswer({
                        titleRoman: titleRomanDraft,
                        answerRoman: answerRomanDraft,
                        stepsRoman: stepsRomanDraft
                      });
                      setTitleUrDraft(drafted.titleUr);
                      setTitleEnDraft(drafted.titleEn);
                      setAnswerUrDraft(drafted.answerUr);
                      setAnswerEnDraft(drafted.answerEn);
                      setStepsUrDraft(drafted.stepsUr);
                      setStepsEnDraft(drafted.stepsEn);
                      setShowMultiLangFields(true);
                    }}
                    disabled={!titleRomanDraft.trim() && !answerRomanDraft.trim()}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-Fill Urdu &amp; English</span>
                  </button>
                </div>

                {showMultiLangFields && (
                  <div className="mt-3 space-y-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Title (Urdu)
                        </label>
                        <input
                          type="text"
                          dir="rtl"
                          value={titleUrDraft}
                          onChange={e => setTitleUrDraft(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Title (English)
                        </label>
                        <input
                          type="text"
                          value={titleEnDraft}
                          onChange={e => setTitleEnDraft(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Answer (Urdu)
                        </label>
                        <textarea
                          rows={3}
                          dir="rtl"
                          value={answerUrDraft}
                          onChange={e => setAnswerUrDraft(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Answer (English)
                        </label>
                        <textarea
                          rows={3}
                          value={answerEnDraft}
                          onChange={e => setAnswerEnDraft(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Steps (Urdu, 1 per line)
                        </label>
                        <textarea
                          rows={2}
                          dir="rtl"
                          value={stepsUrDraft}
                          onChange={e => setStepsUrDraft(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Steps (English, 1 per line)
                        </label>
                        <textarea
                          rows={2}
                          value={stepsEnDraft}
                          onChange={e => setStepsEnDraft(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingRule}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSavingRule ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{editingRuleId ? 'Save Changes' : 'Save & Teach Bot'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
