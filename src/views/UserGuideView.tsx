/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  Circle,
  HelpCircle,
  Lightbulb,
  Search,
  Sparkles,
  X
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import { GuideGroup, GuideLang, SafeGuideActionView } from '../guide/types';
import {
  CURRENT_GUIDE_VERSION,
  GUIDE_GROUPS,
  getFilteredChecklist,
  getFilteredGuideChapters,
  getWhatsNewChapters,
  loadCompletedChecklistIds,
  normalizeGuideRole,
  saveCompletedChecklistIds,
  searchGuideChapters
} from '../guide/userGuideEngine';
import {
  SMART_BOT_TOGGLE_EVENT,
  getSmartBotEnabled,
  getSmartBotLang,
  setSmartBotEnabled,
  setSmartBotLang
} from '../core/localSmartAssistant';

export const UserGuideView: React.FC = () => {
  const { currentUser, currentShop, setActiveView } = usePOS();
  const [lang, setLang] = useState<GuideLang>(() => getSmartBotLang());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<'all' | GuideGroup>('all');
  const [showWhatsNewOnly, setShowWhatsNewOnly] = useState(false);
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>('dashboard');
  const [botEnabled, setBotEnabled] = useState<boolean>(() => getSmartBotEnabled());
  const [showChecklist, setShowChecklist] = useState<boolean>(true);

  const effectiveShopId = currentShop?.id || currentUser?.shopId || 'default';
  const [completedChecklist, setCompletedChecklist] = useState<string[]>(() =>
    loadCompletedChecklistIds(effectiveShopId)
  );

  useEffect(() => {
    setCompletedChecklist(loadCompletedChecklistIds(effectiveShopId));
  }, [effectiveShopId]);

  useEffect(() => {
    const syncToggle = (ev: Event) => {
      const custom = ev as CustomEvent<{ enabled?: boolean }>;
      if (typeof custom.detail?.enabled === 'boolean') {
        setBotEnabled(custom.detail.enabled);
      } else {
        setBotEnabled(getSmartBotEnabled());
      }
    };
    window.addEventListener(SMART_BOT_TOGGLE_EVENT, syncToggle);
    return () => window.removeEventListener(SMART_BOT_TOGGLE_EVENT, syncToggle);
  }, []);

  const userWithShop = useMemo(
    () => (currentUser ? { ...currentUser, shopId: effectiveShopId } : null),
    [currentUser, effectiveShopId]
  );

  const userRole = useMemo(
    () => normalizeGuideRole(currentUser?.role, currentUser?.isGoogleUser),
    [currentUser?.role, currentUser?.isGoogleUser]
  );

  const lockChecker = useMemo(
    () => (moduleId: string) => superAdminService.isModuleUnlockedForUser(moduleId, userWithShop),
    [userWithShop]
  );

  const roleFilteredChapters = useMemo(
    () =>
      getFilteredGuideChapters({
        role: userRole,
        group: activeGroup,
        isModuleUnlocked: lockChecker
      }),
    [userRole, activeGroup, lockChecker]
  );

  const whatsNewCount = useMemo(
    () => getWhatsNewChapters(roleFilteredChapters).length,
    [roleFilteredChapters]
  );

  const visibleChapters = useMemo(() => {
    const base = showWhatsNewOnly
      ? getWhatsNewChapters(roleFilteredChapters)
      : roleFilteredChapters;

    if (!searchQuery.trim()) return base;
    return searchGuideChapters(base, searchQuery, 30).map(m => m.chapter);
  }, [roleFilteredChapters, showWhatsNewOnly, searchQuery]);

  const checklistItems = useMemo(
    () => getFilteredChecklist({ role: userRole, isModuleUnlocked: lockChecker }),
    [userRole, lockChecker]
  );

  const completedCount = useMemo(
    () => checklistItems.filter(item => completedChecklist.includes(item.id)).length,
    [checklistItems, completedChecklist]
  );

  const handleToggleChecklist = (id: string) => {
    setCompletedChecklist(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      saveCompletedChecklistIds(next, effectiveShopId);
      return next;
    });
  };

  const handleLanguageChange = (nextLang: GuideLang) => {
    setLang(nextLang);
    setSmartBotLang(nextLang);
  };

  const handleToggleBot = () => {
    const next = !botEnabled;
    setBotEnabled(next);
    setSmartBotEnabled(next);
  };

  const handleOpenScreen = (view: SafeGuideActionView) => {
    setActiveView(view);
  };

  const isUr = lang === 'ur';

  return (
    <div className="space-y-5 pb-16" dir={isUr ? 'rtl' : 'ltr'}>
      {/* Top Training Center Header */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-snug">
                {isUr ? 'یوزر گائیڈ اور ٹریننگ سینٹر' : 'User Guide & Training Center'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                {isUr
                  ? 'کریانہ، ایزی لوڈ، جاز کیش سینڈنگ/ریسیونگ، ہول سیلر اور کسٹمر کھاتہ کی مکمل آف لائن رہنمائی۔'
                  : 'Complete step-by-step offline guide for Karyana POS, EasyLoad, JazzCash transfers, Wholesalers, and Customer Khata.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Bilingual Toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  !isUr ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('ur')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  isUr ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                اردو
              </button>
            </div>

            {/* Synced Smart Assistant ON/OFF Control */}
            <button
              type="button"
              role="switch"
              aria-checked={botEnabled}
              onClick={handleToggleBot}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                botEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Bot className={`w-4 h-4 ${botEnabled ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>{isUr ? 'AI اسسٹنٹ' : 'AI Assistant'}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                  botEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-400 text-white'
                }`}
              >
                {botEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* Search Input + What's New Filter */}
        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                isUr ? 'right-3.5' : 'left-3.5'
              }`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={
                isUr
                  ? 'کسی بھی فیچر، ایزی لوڈ، کھاتہ، اسٹاک یا سوال کو تلاش کریں...'
                  : 'Search any module, EasyLoad, JazzCash, khata, stock, or FAQ...'
              }
              className={`w-full py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition-all ${
                isUr ? 'pr-10 pl-9' : 'pl-10 pr-9'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className={`absolute top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer ${
                  isUr ? 'left-2.5' : 'right-2.5'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowWhatsNewOnly(prev => !prev)}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showWhatsNewOnly
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:text-emerald-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isUr ? `نئے فیچرز (v${CURRENT_GUIDE_VERSION})` : `What's New (v${CURRENT_GUIDE_VERSION})`}
            </span>
            <span className="font-mono tabular-nums text-[11px] opacity-85">({whatsNewCount})</span>
          </button>
        </div>

        {/* Section Group Filter Tabs */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
          {GUIDE_GROUPS.map(grp => {
            const active = activeGroup === grp.id;
            return (
              <button
                key={grp.id}
                type="button"
                onClick={() => setActiveGroup(grp.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {isUr ? grp.labelUr : grp.labelEn}
              </button>
            );
          })}
        </div>
      </section>

      {/* Day-1 Setup Checklist */}
      {checklistItems.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowChecklist(prev => !prev)}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className={isUr ? 'text-right' : 'text-left'}>
                <h2 className="text-sm font-bold text-slate-900">
                  {isUr ? 'پہلے دن کی سیٹ اپ چیک لسٹ' : 'Day-1 Shop Setup Checklist'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isUr
                    ? 'دکان شروع کرنے کیلئے بنیادی مراحل مکمل کریں'
                    : 'Complete these quick steps to get your shop counter running cleanly'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                {completedCount}/{checklistItems.length}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showChecklist ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {showChecklist && (
            <div className="border-t border-slate-100 divide-y divide-slate-100">
              {checklistItems.map(item => {
                const done = completedChecklist.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="px-4 sm:px-5 py-3 flex items-start sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleChecklist(item.id)}
                      className="flex items-start gap-3 flex-1 min-w-0 text-start cursor-pointer"
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-semibold ${
                            done ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {isUr ? item.titleUr : item.titleEn}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                          {isUr ? item.detailUr : item.detailEn}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenScreen(item.actionView)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <span>{isUr ? 'کھولیں' : 'Open'}</span>
                      <ArrowRight className={`w-3.5 h-3.5 ${isUr ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Chapters List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {isUr
              ? `دستیاب گائیڈ سیکشنز (${visibleChapters.length})`
              : `Available Guide Chapters (${visibleChapters.length})`}
          </h2>
          <span className="text-xs text-slate-500">
            {isUr ? `آپ کا رول: ${userRole.toUpperCase()}` : `Filtered for role: ${userRole.toUpperCase()}`}
          </span>
        </div>

        {visibleChapters.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              {isUr
                ? 'آپ کی تلاش کے مطابق کوئی گائیڈ سیکشن نہیں ملا۔'
                : 'No guide chapters matched your current filter or search.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveGroup('all');
                setShowWhatsNewOnly(false);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {isUr ? 'تمام گائیڈز دکھائیں' : 'Show All Guides'}
            </button>
          </div>
        ) : (
          visibleChapters.map(ch => {
            const isOpen = expandedChapterId === ch.id;
            return (
              <article
                key={ch.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setExpandedChapterId(isOpen ? null : ch.id)}
                  className="w-full px-4 sm:px-5 py-4 flex items-start justify-between gap-3 hover:bg-slate-50/80 transition-colors cursor-pointer text-start"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold tabular-nums text-emerald-700">
                        #{String(ch.order).padStart(2, '0')}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {isUr ? ch.titleUr : ch.titleEn}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {isUr ? ch.summaryUr : ch.summaryEn}
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-400 shrink-0 mt-0.5 transition-transform ${
                      isOpen ? 'rotate-180 text-emerald-600' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-slate-100 space-y-4">
                    {/* When To Use */}
                    <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                        {isUr ? 'کب استعمال کریں' : 'When to use'}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {isUr ? ch.whenToUseUr : ch.whenToUseEn}
                      </p>
                    </div>

                    {/* Step-by-step instructions */}
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        {isUr ? 'مرحلہ وار طریقہ کار' : 'Step-by-Step Instructions'}
                      </div>
                      <ol className="space-y-2">
                        {ch.steps.map((step, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-3 p-3 rounded-xl border border-slate-100 bg-white"
                          >
                            <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white text-xs font-mono font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs sm:text-sm font-bold text-slate-900">
                                {isUr ? step.headingUr : step.headingEn}
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {isUr ? step.detailUr : step.detailEn}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>

                    {/* Practical Real-World Example */}
                    {(isUr ? ch.exampleUr : ch.exampleEn) && (
                      <div className="p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-200/80 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                          {isUr ? 'عملی مثال (Practical Example)' : 'Practical Example'}
                        </div>
                        <p className="text-xs text-emerald-950 leading-relaxed whitespace-pre-line font-medium">
                          {isUr ? ch.exampleUr : ch.exampleEn}
                        </p>
                      </div>
                    )}

                    {/* Pro Tip */}
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
                      <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-950 leading-relaxed">
                        <strong className="font-bold">
                          {isUr ? 'اہم مشورہ: ' : 'Pro Tip: '}
                        </strong>
                        {isUr ? ch.tipsUr : ch.tipsEn}
                      </div>
                    </div>

                    {/* FAQs */}
                    {ch.faqs.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>{isUr ? 'عام سوالات (FAQs)' : 'Frequently Asked Questions'}</span>
                        </div>
                        <div className="space-y-2">
                          {ch.faqs.map((faq, idx) => (
                            <div
                              key={idx}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1"
                            >
                              <div className="text-xs font-bold text-slate-900">
                                {isUr ? faq.qUr : faq.qEn}
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {isUr ? faq.aUr : faq.aEn}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="pt-1 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-400 font-mono">
                        v{ch.addedInVersion}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenScreen(ch.actionView)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <span>{isUr ? 'یہ اسکرین کھولیں' : 'Open Screen'}</span>
                        <ArrowRight className={`w-3.5 h-3.5 ${isUr ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
