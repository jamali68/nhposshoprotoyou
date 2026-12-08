/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Moon,
  RotateCcw,
  Send,
  Sun,
  X
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import { SafeGuideActionView } from '../guide/types';
import { normalizeGuideRole } from '../guide/userGuideEngine';
import {
  AssistantLangMode,
  SMART_BOT_TOGGLE_EVENT,
  SmartAssistantReply,
  getQuickSuggestionChips,
  getSmartBotEnabled,
  getSmartBotLangMode,
  getSmartBotTheme,
  hasUrduScript,
  processSmartAssistantQuery,
  setSmartBotEnabled,
  setSmartBotLangMode,
  setSmartBotTheme
} from '../core/localSmartAssistant';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text?: string;
  reply?: SmartAssistantReply;
  isWelcome?: boolean;
}

const RobotAvatarSvg: React.FC<{ className?: string; darkEyes?: boolean }> = ({
  className = 'w-7 h-7',
  darkEyes = true
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Antenna */}
    <line x1="20" y1="6.5" x2="20" y2="11" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="20" cy="5" r="2.2" fill="currentColor" />
    {/* Ears */}
    <rect x="4.5" y="18.5" width="3" height="7" rx="1.5" fill="currentColor" />
    <rect x="32.5" y="18.5" width="3" height="7" rx="1.5" fill="currentColor" />
    {/* Head */}
    <rect x="8.5" y="11" width="23" height="20" rx="6.5" fill="currentColor" />
    {/* Visor / Eyes */}
    <circle
      cx="15.5"
      cy="20.5"
      r="2.4"
      fill={darkEyes ? '#065f46' : '#0f172a'}
      className="nh-robot-eye"
    />
    <circle
      cx="24.5"
      cy="20.5"
      r="2.4"
      fill={darkEyes ? '#065f46' : '#0f172a'}
      className="nh-robot-eye"
    />
    {/* Friendly Smile */}
    <path
      d="M16.5 26C17.6 27.1 18.8 27.6 20 27.6C21.2 27.6 22.4 27.1 23.5 26"
      stroke={darkEyes ? '#065f46' : '#0f172a'}
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

function buildWelcomeMessage(mode: AssistantLangMode): ChatMessage {
  return {
    id: `welcome_${mode}`,
    sender: 'bot',
    isWelcome: true,
    reply: {
      intent: 'welcome',
      langMode: mode,
      title:
        mode === 'ur'
          ? 'السلام علیکم! NH POS Shop AI اسسٹنٹ'
          : 'Assalam-o-Alaikum! NH POS Shop AI Assistant',
      body:
        mode === 'ur'
          ? 'میں NH POS Shop کا AI اسسٹنٹ ہوں۔ بتائیے میں آپ کی دکان کے حساب کتاب، کیش بک، کھاتہ، ایزی لوڈ/جاز کیش یا ایپ استعمال کرنے میں کیا مدد کر سکتا ہوں؟'
          : mode === 'roman_ur'
          ? 'Main NH POS Shop ka AI Assistant hoon. Aap mujh se Roman Urdu mein apni dukan ki aaj ki sale, galla hisab, customer udhar (khata), wholesaler baqaya, EasyLoad/JazzCash commission, stock, ya app use karne ka tareeqa pooch sakte hain.'
          : 'I am the AI Assistant for NH POS Shop. Ask me about your Cash Book, Customer & Wholesaler Khata, EasyLoad/JazzCash, Stock, Reports, or how to start using the app.',
      verifiedLabel: 'NH POS AI'
    }
  };
}

export const SmartAssistantWidget: React.FC = () => {
  const {
    currentUser,
    currentShop,
    activeView,
    setActiveView,
    registerBackHandler,
    dailyTransactions,
    backCashTransactions,
    customers,
    wholesalers,
    easyloadRecords,
    easyloadCommissionConfig,
    bottleItems,
    reminders,
    isAppInstalled
  } = usePOS();

  const [botEnabled, setBotEnabled] = useState<boolean>(() => getSmartBotEnabled());
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [lang, setLang] = useState<AssistantLangMode>(() => getSmartBotLangMode());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSmartBotTheme());
  const [inputValue, setInputValue] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [thinkingLangMode, setThinkingLangMode] = useState<AssistantLangMode>(() =>
    getSmartBotLangMode()
  );
  const [activeChipId, setActiveChipId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildWelcomeMessage(getSmartBotLangMode())
  ]);
  const [installBannerDismissed, setInstallBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('taj_pwa_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const replyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onDismiss = () => setInstallBannerDismissed(true);
    const onInstalled = () => setInstallBannerDismissed(true);
    window.addEventListener('taj_pwa_banner_dismissed', onDismiss);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('taj_pwa_app_installed', onInstalled);
    return () => {
      window.removeEventListener('taj_pwa_banner_dismissed', onDismiss);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('taj_pwa_app_installed', onInstalled);
    };
  }, []);

  // Sync with Sidebar / User Guide ON-OFF toggle
  useEffect(() => {
    const onToggle = (ev: Event) => {
      const custom = ev as CustomEvent<{ enabled?: boolean }>;
      const next =
        typeof custom.detail?.enabled === 'boolean'
          ? custom.detail.enabled
          : getSmartBotEnabled();
      setBotEnabled(next);
      if (!next) {
        setIsOpen(false);
      }
    };
    window.addEventListener(SMART_BOT_TOGGLE_EVENT, onToggle);
    return () => window.removeEventListener(SMART_BOT_TOGGLE_EVENT, onToggle);
  }, []);

  // Register Android / Browser hardware Back button handler when open
  useEffect(() => {
    if (!isOpen) return;
    return registerBackHandler(() => {
      setIsOpen(false);
      return true;
    });
  }, [isOpen, registerBackHandler]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isThinking, isOpen]);

  // Clean up any pending timer on unmount
  useEffect(() => {
    return () => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, []);

  const effectiveShopId = currentShop?.id || currentUser?.shopId || 'default';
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

  const quickChips = useMemo(
    () => getQuickSuggestionChips({ role: userRole, isModuleUnlocked: lockChecker }),
    [userRole, lockChecker]
  );

  // Never render on unauthenticated screens, Super Admin portal, or when disabled
  if (!currentUser || activeView === 'super_admin' || !botEnabled) {
    return null;
  }

  const isUr = lang === 'ur';
  const isRoman = lang === 'roman_ur';
  const isDark = theme === 'dark';

  const handleSelectLangMode = (target: AssistantLangMode) => {
    const next: AssistantLangMode =
      target === lang
        ? lang === 'roman_ur'
          ? 'ur'
          : lang === 'ur'
          ? 'en'
          : 'roman_ur'
        : target;
    setLang(next);
    setThinkingLangMode(next);
    setSmartBotLangMode(next);
    setMessages(prev =>
      prev.length === 1 && prev[0].isWelcome ? [buildWelcomeMessage(next)] : prev
    );
  };

  const handleToggleTheme = () => {
    const next = isDark ? 'light' : 'dark';
    setTheme(next);
    setSmartBotTheme(next);
  };

  const handleClearChat = () => {
    setActiveChipId(null);
    setIsThinking(false);
    setMessages([buildWelcomeMessage(lang)]);
  };

  const handleTurnOffBot = () => {
    setIsOpen(false);
    setBotEnabled(false);
    setSmartBotEnabled(false);
  };

  const handleNavigateAction = (view?: SafeGuideActionView) => {
    if (!view) return;
    setActiveView(view);
    setIsOpen(false);
  };

  const sendQuery = (rawText: string, chipId?: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isThinking) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: 'user',
      text: trimmed
    };

    setMessages(prev => [...prev, userMsg]);
    setInputValue('');
    setActiveChipId(chipId || null);

    // Pre-compute reply cleanly, then display after a natural 1–3s professional thinking state
    const computedReply = processSmartAssistantQuery({
      rawQuery: trimmed,
      lang,
      role: currentUser.role,
      isGoogleUser: currentUser.isGoogleUser,
      username: currentUser.username,
      isModuleUnlocked: lockChecker,
      snapshot: {
        shopId: effectiveShopId,
        shopName: currentShop?.shop_name || currentUser.shopName || 'NH POS Shop',
        dailyTransactions,
        backCashTransactions,
        customerBills: customers,
        wholesalerBills: wholesalers,
        easyloadRecords,
        easyloadCommissionConfig,
        bottleItems,
        reminders
      }
    });

    setThinkingLangMode(computedReply.langMode || lang);
    setIsThinking(true);

    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
    }

    // Random realistic thinking duration between 1000ms and 3000ms
    const thinkingDelayMs = 1000 + Math.floor(Math.random() * 2001);

    replyTimerRef.current = window.setTimeout(() => {
      setIsThinking(false);
      setMessages(prev => [
        ...prev,
        {
          id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sender: 'bot',
          reply: computedReply
        }
      ]);
      replyTimerRef.current = null;
    }, thinkingDelayMs);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuery(inputValue);
  };

  const headerSubtitle = isThinking
    ? thinkingLangMode === 'ur'
      ? 'سوچ رہا ہے...'
      : 'Thinking...'
    : isUr
    ? 'NH POS بزنس اسسٹنٹ'
    : isRoman
    ? 'NH POS Roman Urdu Assistant'
    : 'NH POS Business Assistant';

  return (
    <>
      {/* Closed State: Floating Bottom-Right Emerald Green Robot FAB */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            window.setTimeout(() => inputRef.current?.focus(), 120);
          }}
          aria-label="Open NH POS AI Assistant"
          title={isUr ? 'NH POS AI اسسٹنٹ کھولیں' : 'Open NH POS AI Assistant'}
          className="fixed right-4 sm:right-6 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-[#008069] to-[#059669] hover:from-[#075e54] hover:to-[#047857] text-white shadow-xl shadow-emerald-950/30 flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer border-2 border-white/80"
          style={{
            bottom:
              !isAppInstalled && !installBannerDismissed
                ? 'calc(4.75rem + env(safe-area-inset-bottom, 0px))'
                : 'calc(1.25rem + env(safe-area-inset-bottom, 0px))'
          }}
        >
          <RobotAvatarSvg className="w-8 h-8 text-white" darkEyes />
          {/* Always-Online Status Indicator Dot */}
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white"
          />
        </button>
      )}

      {/* Open State: WhatsApp-Style Chat Panel (Full-screen on Mobile, Floating Card on Desktop) */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="NH POS AI Assistant"
          className={`fixed inset-0 sm:inset-auto sm:bottom-5 sm:right-6 z-50 sm:w-[400px] sm:h-[620px] sm:max-h-[86vh] sm:rounded-2xl sm:shadow-2xl flex flex-col overflow-hidden border ${
            isDark
              ? 'bg-[#0b141a] border-slate-800 text-slate-100'
              : 'bg-[#efeae2] border-slate-300/80 text-slate-900'
          }`}
        >
          {/* WhatsApp Emerald Header */}
          <header
            className={`px-3.5 py-3 flex items-center justify-between gap-2 shrink-0 text-white shadow-sm ${
              isDark ? 'bg-[#1f2c34]' : 'bg-[#075e54]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <RobotAvatarSvg className="w-6 h-6 text-white" darkEyes />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold leading-tight truncate">
                  NH POS AI Assistant
                </h2>
                <p className="text-[11px] text-emerald-100/90 leading-tight truncate mt-0.5">
                  {headerSubtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* 3-Mode Language Switcher (Roman Urdu / اردو / EN) */}
              <div
                role="group"
                aria-label="Select Assistant Language"
                className="inline-flex items-center rounded-full bg-black/20 p-0.5 border border-white/20"
              >
                <button
                  type="button"
                  onClick={() => handleSelectLangMode('roman_ur')}
                  title="Roman Urdu mein jawab lein (Recommended)"
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold transition-all cursor-pointer ${
                    lang === 'roman_ur'
                      ? 'bg-white text-[#075e54] shadow-xs'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  Roman
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLangMode('ur')}
                  title="اردو میں جواب لیں"
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold transition-all cursor-pointer ${
                    lang === 'ur'
                      ? 'bg-white text-[#075e54] shadow-xs'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  اردو
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLangMode('en')}
                  title="Reply in English"
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold transition-all cursor-pointer ${
                    lang === 'en'
                      ? 'bg-white text-[#075e54] shadow-xs'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  EN
                </button>
              </div>

              {/* Light / Dark WhatsApp Mode */}
              <button
                type="button"
                onClick={handleToggleTheme}
                title={isDark ? 'Light WhatsApp Mode' : 'Dark WhatsApp Mode'}
                aria-label="Toggle Light/Dark theme"
                className="w-7 h-7 rounded-full bg-white/12 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>

              {/* Clear Chat */}
              <button
                type="button"
                onClick={handleClearChat}
                title={isUr ? 'چیٹ صاف کریں' : 'Clear Chat'}
                aria-label="Clear chat"
                className="w-7 h-7 rounded-full bg-white/12 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              {/* Quick OFF Button (matches reference video) */}
              <button
                type="button"
                onClick={handleTurnOffBot}
                title={isUr ? 'بوٹ بند کریں (سائیڈ بار یا گائیڈ سے دوبارہ آن کریں)' : 'Turn OFF bot (re-enable anytime in Sidebar or User Guide)'}
                className="px-2 py-1 rounded-full bg-white/15 hover:bg-rose-500/80 border border-white/20 text-[10px] font-extrabold tracking-wide text-white transition-colors cursor-pointer"
              >
                OFF
              </button>

              {/* Close Panel */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat"
                className="w-7 h-7 rounded-full bg-white/12 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Chat Messages Scroll Canvas */}
          <div
            className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3 relative"
            dir={isUr ? 'rtl' : 'ltr'}
          >
            {messages.map(msg => {
              if (msg.sender === 'user') {
                const userTextIsUr = hasUrduScript(msg.text || '');
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div
                      dir={userTextIsUr ? 'rtl' : 'ltr'}
                      className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed shadow-xs ${
                        isDark
                          ? 'bg-[#005c4b] text-slate-50 rounded-br-sm'
                          : 'bg-[#d9fdd3] text-slate-900 rounded-br-sm'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              }

              const reply = msg.reply;
              if (!reply) return null;
              const replyMode: AssistantLangMode = reply.langMode || (isUr ? 'ur' : 'en');
              const msgIsUr = replyMode === 'ur';

              return (
                <div key={msg.id} className="flex justify-start">
                  <div
                    dir={msgIsUr ? 'rtl' : 'ltr'}
                    className={`max-w-[90%] w-full sm:w-auto px-3.5 py-3 rounded-2xl shadow-xs space-y-2 border ${
                      isDark
                        ? 'bg-[#202c33] border-slate-700/80 text-slate-100 rounded-bl-sm'
                        : 'bg-white border-slate-200/80 text-slate-900 rounded-bl-sm'
                    }`}
                  >
                    {/* Reply Title */}
                    <div className="text-sm font-bold leading-snug">
                      {reply.title}
                    </div>

                    {/* Reply Body */}
                    <p
                      className={`text-xs sm:text-[13px] leading-relaxed ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {reply.body}
                    </p>

                    {/* Structured Key-Value Financial / Record Rows */}
                    {reply.rows && reply.rows.length > 0 && (
                      <div
                        className={`rounded-xl border divide-y overflow-hidden ${
                          isDark
                            ? 'bg-[#111b21] border-slate-700/70 divide-slate-800'
                            : 'bg-slate-50/90 border-slate-200/80 divide-slate-200/70'
                        }`}
                      >
                        {reply.rows.map((row, idx) => (
                          <div
                            key={idx}
                            className="px-2.5 py-1.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <span
                              className={`truncate ${
                                isDark ? 'text-slate-300' : 'text-slate-600'
                              }`}
                            >
                              {row.label}
                            </span>
                            <span
                              className={`font-mono font-bold tabular-nums shrink-0 ${
                                row.emphasis === 'positive'
                                  ? isDark
                                    ? 'text-emerald-400'
                                    : 'text-emerald-700'
                                  : row.emphasis === 'danger'
                                  ? isDark
                                    ? 'text-rose-400'
                                    : 'text-rose-600'
                                  : row.emphasis === 'warning'
                                  ? isDark
                                    ? 'text-amber-400'
                                    : 'text-amber-700'
                                  : isDark
                                  ? 'text-slate-100'
                                  : 'text-slate-900'
                              }`}
                            >
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Numbered Guide Steps (for Q&A replies) */}
                    {reply.steps && reply.steps.length > 0 && (
                      <ol className="space-y-1.5 pt-0.5">
                        {reply.steps.map((stepText, idx) => (
                          <li
                            key={idx}
                            className={`text-xs leading-relaxed flex items-start gap-2 ${
                              isDark ? 'text-slate-200' : 'text-slate-700'
                            }`}
                          >
                            <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span>{stepText}</span>
                          </li>
                        ))}
                      </ol>
                    )}

                    {/* Practical Example Box (for Guide Q&A replies) */}
                    {reply.exampleText && (
                      <div
                        className={`p-2.5 rounded-xl border text-xs leading-relaxed whitespace-pre-line ${
                          isDark
                            ? 'bg-emerald-950/35 border-emerald-800/60 text-emerald-100'
                            : 'bg-emerald-50/85 border-emerald-200/80 text-emerald-950'
                        }`}
                      >
                        <div
                          className={`text-[10.5px] font-bold uppercase tracking-wide mb-1 ${
                            isDark ? 'text-emerald-300' : 'text-emerald-800'
                          }`}
                        >
                          {replyMode === 'ur'
                            ? 'عملی مثال'
                            : replyMode === 'roman_ur'
                            ? 'Amali Misal'
                            : 'Practical Example'}
                        </div>
                        <div>{reply.exampleText}</div>
                      </div>
                    )}

                    {/* Footer: Verified Timestamp + Allowlisted Open Screen Button */}
                    {(reply.verifiedLabel || reply.actionView) && (
                      <div
                        className={`pt-2 border-t flex items-center justify-between gap-2 flex-wrap ${
                          isDark ? 'border-slate-700/70' : 'border-slate-100'
                        }`}
                      >
                        <span
                          className={`text-[10.5px] font-medium ${
                            isDark ? 'text-slate-400' : 'text-slate-400'
                          }`}
                        >
                          {reply.verifiedLabel || 'NH POS AI'}
                        </span>

                        {reply.actionView && reply.actionLabel && (
                          <button
                            type="button"
                            onClick={() => handleNavigateAction(reply.actionView)}
                            className={`inline-flex items-center gap-1 text-xs font-bold transition-colors cursor-pointer ${
                              isDark
                                ? 'text-emerald-400 hover:text-emerald-300'
                                : 'text-[#008069] hover:text-[#075e54]'
                            }`}
                          >
                            <span>{reply.actionLabel.replace(/\s*[→←]\s*$/, '')}</span>
                            <ArrowRight className={`w-3.5 h-3.5 ${msgIsUr ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Professional Animated Thinking Bubble (1–3s realistic delay) */}
            {isThinking && (
              <div className="flex justify-start">
                <div
                  dir={thinkingLangMode === 'ur' ? 'rtl' : 'ltr'}
                  className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl rounded-bl-sm shadow-xs border text-xs font-semibold ${
                    isDark
                      ? 'bg-[#202c33] border-slate-700/80 text-slate-200'
                      : 'bg-white border-slate-200/80 text-slate-700'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-emerald-500/30 border-t-emerald-500 animate-spin shrink-0" />
                  <span className="tracking-wide">
                    {thinkingLangMode === 'ur' ? 'سوچ رہا ہے...' : 'Thinking...'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 nh-thinking-dot-1" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 nh-thinking-dot-2" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 nh-thinking-dot-3" />
                  </span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} className="h-10" />
          </div>

          {/* Floating "close chat" pill + Robot Close Badge (matching reference video) */}
          <div className="px-3.5 pb-2 flex justify-end pointer-events-none -mt-12 relative z-10">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="pointer-events-auto inline-flex items-center gap-2 cursor-pointer group"
            >
              <span className="px-3 py-1 rounded-lg bg-slate-900/90 text-white text-xs font-semibold shadow-md group-hover:bg-slate-950 transition-colors">
                {isUr ? 'چیٹ بند کریں' : 'close chat'}
              </span>
              <span className="relative w-10 h-10 rounded-full bg-gradient-to-br from-[#008069] to-[#059669] text-white shadow-lg flex items-center justify-center border-2 border-white">
                <RobotAvatarSvg className="w-6 h-6 text-white" darkEyes />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 border border-white text-white flex items-center justify-center">
                  <X className="w-2.5 h-2.5" />
                </span>
              </span>
            </button>
          </div>

          {/* Bottom Dock: Quick Suggestion Chips + Input Bar */}
          <div
            className={`shrink-0 border-t px-3 pt-2.5 pb-3 space-y-2.5 ${
              isDark
                ? 'bg-[#1f2c34] border-slate-800'
                : 'bg-[#f8f9fa] border-slate-200/90'
            }`}
          >
            {/* Horizontally Scrollable Role-Based 1-Tap Chips (Roman Urdu / اردو / English) */}
            {quickChips.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {quickChips.map(chip => {
                  const isActiveChip = activeChipId === chip.id;
                  const chipQuery =
                    lang === 'ur'
                      ? chip.queryUr
                      : lang === 'roman_ur'
                      ? chip.queryRoman
                      : chip.queryEn;
                  const chipLabel =
                    lang === 'ur'
                      ? chip.labelUr
                      : lang === 'roman_ur'
                      ? chip.labelRoman
                      : chip.labelEn;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      disabled={isThinking}
                      onClick={() => sendQuery(chipQuery, chip.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border disabled:opacity-50 ${
                        isActiveChip
                          ? isDark
                            ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300'
                            : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : isDark
                          ? 'bg-[#2a3942] border-slate-700 text-slate-200 hover:border-emerald-500/60'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400 hover:text-emerald-800'
                      }`}
                    >
                      {chipLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Input Form */}
            <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                maxLength={300}
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                dir={isUr ? 'rtl' : 'ltr'}
                placeholder={
                  isUr
                    ? 'باقی ادھار، آج کی سیل، ایزی لوڈ یا کم اسٹاک پوچھیں...'
                    : isRoman
                    ? 'Roman Urdu mein poochein: aaj ki sale, baqi udhar, easyload...'
                    : 'Ask pending khata, today sale, easyload, low stock...'
                }
                className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl text-sm border focus:outline-none transition-all ${
                  isDark
                    ? 'bg-[#2a3942] border-slate-700 text-white placeholder:text-slate-400 focus:border-emerald-500'
                    : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15'
                }`}
              />

              <button
                type="submit"
                disabled={isThinking || !inputValue.trim()}
                aria-label="Send message"
                className={`h-10 px-3.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer disabled:opacity-60 ${
                  isThinking
                    ? 'bg-[#075e54] text-white'
                    : 'bg-[#008069] hover:bg-[#075e54] text-white active:scale-95'
                }`}
              >
                {isThinking ? (
                  <>
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                    <span className="hidden xs:inline">{isUr ? 'انتظار...' : 'Thinking...'}</span>
                  </>
                ) : (
                  <Send className={`w-4 h-4 ${isUr ? 'rotate-180' : ''}`} />
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
