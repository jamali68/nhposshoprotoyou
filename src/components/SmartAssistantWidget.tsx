/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  ChevronUp,
  Cloud,
  Compass,
  FileBarChart2,
  Globe,
  Home,
  Lock,
  Moon,
  MoreVertical,
  Power,
  Receipt,
  Send,
  ShoppingCart,
  Smartphone,
  Sun,
  Tags,
  Trash2,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Wine,
  X
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import { SafeGuideActionView } from '../guide/types';
import { normalizeGuideRole } from '../guide/userGuideEngine';
import {
  AssistantLangMode,
  SMART_BOT_TOGGLE_EVENT,
  SidebarHowToMenuItem,
  SmartAssistantReply,
  getQuickSuggestionChips,
  getSidebarHowToItems,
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

const BroomSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Angled broom handle */}
    <path d="M19 3L12.5 9.5" />
    {/* Binding collar */}
    <path d="M9.5 8.5L15.5 14.5" />
    {/* Sweeping bristles */}
    <path d="M10.5 9.5L4.5 13.5C3.7 14.1 3.6 15.2 4.3 15.9L8.1 19.7C8.8 20.4 9.9 20.3 10.5 19.5L14.5 13.5" />
    <path d="M6.8 18.2L9.4 15.6" />
    <path d="M5.2 16.4L7.8 13.8" />
  </svg>
);

function getHowToModuleIcon(item: SidebarHowToMenuItem): React.ReactNode {
  const cls = 'w-4 h-4 shrink-0';
  if (item.guideId === 'onboarding_start') {
    return <Compass className={cls} />;
  }
  switch (item.actionView) {
    case 'dashboard':
      return <Home className={cls} />;
    case 'daily_cash':
      return <Wallet className={cls} />;
    case 'back_cash':
      return <Building2 className={cls} />;
    case 'expenses':
      return <Receipt className={cls} />;
    case 'easyload':
      return <Smartphone className={cls} />;
    case 'bottle_stock':
      return <Wine className={cls} />;
    case 'items_price':
      return <Tags className={cls} />;
    case 'wholesaler':
      return <Truck className={cls} />;
    case 'customer':
      return <Users className={cls} />;
    case 'pos':
      return <ShoppingCart className={cls} />;
    case 'monthly_summary':
      return <TrendingUp className={cls} />;
    case 'reports':
      return <FileBarChart2 className={cls} />;
    case 'google_drive_vault':
      return <Cloud className={cls} />;
    case 'reminders':
      return <Bell className={cls} />;
    case 'staff_management':
      return <UserCheck className={cls} />;
    case 'permissions':
      return <Lock className={cls} />;
    case 'deleted_history':
      return <Trash2 className={cls} />;
    case 'user_guide':
    default:
      return <BookOpen className={cls} />;
  }
}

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
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [howToMenuOpen, setHowToMenuOpen] = useState<boolean>(false);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const [installBannerDismissed, setInstallBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('taj_pwa_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  const [customPos, setCustomPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const howToContainerRef = useRef<HTMLDivElement | null>(null);
  const fabButtonRef = useRef<HTMLButtonElement | null>(null);
  const moveCountRef = useRef<number>(0);
  const resetPosTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);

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

  // Close header dropdown on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(ev.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [menuOpen]);

  // Close How-To drop-up menu on outside click
  useEffect(() => {
    if (!howToMenuOpen) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (
        howToContainerRef.current &&
        !howToContainerRef.current.contains(ev.target as Node)
      ) {
        setHowToMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [howToMenuOpen]);

  // Register Android / Browser hardware Back button handler when open
  useEffect(() => {
    if (!isOpen) return;
    return registerBackHandler(() => {
      if (showClearConfirm) {
        setShowClearConfirm(false);
        return true;
      }
      if (howToMenuOpen) {
        setHowToMenuOpen(false);
        return true;
      }
      if (menuOpen) {
        setMenuOpen(false);
        return true;
      }
      setIsOpen(false);
      return true;
    });
  }, [isOpen, menuOpen, howToMenuOpen, showClearConfirm, registerBackHandler]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isThinking, isOpen]);

  // Keep dragged FAB within viewport bounds if screen size / orientation changes
  useEffect(() => {
    if (!customPos) return;
    const handleResize = () => {
      const btn = fabButtonRef.current;
      const btnW = btn?.offsetWidth || 56;
      const btnH = btn?.offsetHeight || 56;
      const maxX = Math.max(12, window.innerWidth - btnW - 12);
      const maxY = Math.max(12, window.innerHeight - btnH - 12);
      setCustomPos(prev =>
        prev
          ? {
              x: Math.min(maxX, Math.max(12, prev.x)),
              y: Math.min(maxY, Math.max(12, prev.y))
            }
          : null
      );
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [customPos !== null]);

  // Clean up any pending timers / drag listeners on unmount
  useEffect(() => {
    return () => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
      if (resetPosTimerRef.current !== null) {
        window.clearTimeout(resetPosTimerRef.current);
      }
      if (activeDragCleanupRef.current) {
        activeDragCleanupRef.current();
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

  const howToItems = useMemo(
    () => getSidebarHowToItems({ role: userRole, isModuleUnlocked: lockChecker }),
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
    if (target === lang) return;
    setLang(target);
    setThinkingLangMode(target);
    setSmartBotLangMode(target);
    setMessages(prev =>
      prev.length === 1 && prev[0].isWelcome ? [buildWelcomeMessage(target)] : prev
    );
  };

  const handleToggleTheme = () => {
    const next = isDark ? 'light' : 'dark';
    setTheme(next);
    setSmartBotTheme(next);
    setMenuOpen(false);
  };

  const handleRequestClearChat = () => {
    setMenuOpen(false);
    setHowToMenuOpen(false);
    setShowClearConfirm(true);
  };

  const handleConfirmClearChat = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setActiveChipId(null);
    setIsThinking(false);
    setMessages([buildWelcomeMessage(lang)]);
    setShowClearConfirm(false);
  };

  const handleTurnOffBot = () => {
    setMenuOpen(false);
    setHowToMenuOpen(false);
    setShowClearConfirm(false);
    setIsOpen(false);
    setBotEnabled(false);
    setSmartBotEnabled(false);
  };

  const handleNavigateAction = (view?: SafeGuideActionView) => {
    if (!view) return;
    setHowToMenuOpen(false);
    setMenuOpen(false);
    setActiveView(view);
    setIsOpen(false);
  };

  const sendQuery = (rawText: string, chipId?: string, forcedGuideId?: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isThinking) return;

    setHowToMenuOpen(false);
    setMenuOpen(false);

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
      forcedGuideId,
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

  const handleFabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const btn = fabButtonRef.current;
    if (!btn) return;

    if (activeDragCleanupRef.current) {
      activeDragCleanupRef.current();
      activeDragCleanupRef.current = null;
    }

    const rect = btn.getBoundingClientRect();
    const pointerId = e.pointerId;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;
    const btnW = rect.width || 56;
    const btnH = rect.height || 56;
    let hasMoved = false;

    const handlePointerMove = (moveEv: PointerEvent) => {
      if (moveEv.pointerId !== pointerId) return;
      const dx = moveEv.clientX - startClientX;
      const dy = moveEv.clientY - startClientY;

      if (!hasMoved) {
        if (Math.hypot(dx, dy) < 7) return;
        hasMoved = true;
        suppressNextClickRef.current = true;
        setIsDragging(true);
      }

      if (moveEv.cancelable) {
        moveEv.preventDefault();
      }

      const maxX = Math.max(12, window.innerWidth - btnW - 12);
      const maxY = Math.max(12, window.innerHeight - btnH - 12);
      const nextX = Math.min(maxX, Math.max(12, startLeft + dx));
      const nextY = Math.min(maxY, Math.max(12, startTop + dy));
      setCustomPos({ x: nextX, y: nextY });
    };

    const finishDrag = (endEv: PointerEvent) => {
      if (endEv.pointerId !== pointerId) return;
      cleanup();
      setIsDragging(false);

      if (hasMoved) {
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 180);

        if (resetPosTimerRef.current !== null) {
          window.clearTimeout(resetPosTimerRef.current);
          resetPosTimerRef.current = null;
        }

        moveCountRef.current += 1;
        const count = moveCountRef.current;

        if (count === 1) {
          // 1st move: stay at moved location for 1 minute, then return to default
          resetPosTimerRef.current = window.setTimeout(() => {
            setCustomPos(null);
            resetPosTimerRef.current = null;
          }, 60_000);
        } else if (count === 2) {
          // 2nd move: stay at newly moved location for 5 minutes, then return to default
          resetPosTimerRef.current = window.setTimeout(() => {
            setCustomPos(null);
            resetPosTimerRef.current = null;
          }, 300_000);
        }
        // 3rd+ move: stay at moved location for the entire current session until app is closed & reopened
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      activeDragCleanupRef.current = null;
    };

    activeDragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  return (
    <>
      {/* Closed State: Floating Moveable Emerald Green Robot FAB */}
      {!isOpen && (
        <button
          ref={fabButtonRef}
          type="button"
          onPointerDown={handleFabPointerDown}
          onClick={() => {
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            setIsOpen(true);
            window.setTimeout(() => inputRef.current?.focus(), 120);
          }}
          aria-label="Open NH POS AI Assistant"
          title={isUr ? 'NH POS AI اسسٹنٹ کھولیں (ڈریگ کر کے جگہ تبدیل کریں)' : 'Open NH POS AI Assistant (Drag to move)'}
          className={`fixed z-40 w-14 h-14 rounded-full bg-gradient-to-br from-[#008069] to-[#059669] hover:from-[#075e54] hover:to-[#047857] text-white shadow-xl shadow-emerald-950/30 flex items-center justify-center border-2 border-white/80 select-none ${
            customPos ? '' : 'right-4 sm:right-6'
          } ${
            isDragging
              ? 'scale-105 cursor-grabbing transition-none shadow-2xl'
              : 'transition-all hover:scale-105 active:scale-95 cursor-grab'
          }`}
          style={{
            touchAction: 'none',
            ...(customPos
              ? {
                  left: `${customPos.x}px`,
                  top: `${customPos.y}px`
                }
              : {
                  bottom:
                    !isAppInstalled && !installBannerDismissed
                      ? 'calc(4.75rem + env(safe-area-inset-bottom, 0px))'
                      : 'calc(1.25rem + env(safe-area-inset-bottom, 0px))'
                })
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

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Settings Dropdown (Language, Day/Night Mode, Clear Chat, Turn OFF) */}
              <div ref={menuContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setHowToMenuOpen(false);
                    setMenuOpen(prev => !prev);
                  }}
                  aria-label="Assistant menu"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  title={isUr ? 'مینو (زبان، موڈ، چیٹ صاف)' : isRoman ? 'Menu (Zaban, Mode, Clear Chat)' : 'Menu (Language, Mode, Clear Chat)'}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-white transition-colors cursor-pointer ${
                    menuOpen ? 'bg-white/25' : 'bg-white/12 hover:bg-white/25'
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    dir={isUr ? 'rtl' : 'ltr'}
                    className={`absolute right-0 mt-2 w-64 rounded-2xl shadow-2xl border overflow-hidden z-50 ${
                      isDark
                        ? 'bg-[#202c33] border-slate-700 text-slate-100'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    {/* Language Mode Section */}
                    <div
                      className={`px-3.5 py-3 border-b ${
                        isDark ? 'border-slate-700/80' : 'border-slate-100'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide mb-2 ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5 text-emerald-500" />
                        <span>
                          {isUr ? 'زبان منتخب کریں' : isRoman ? 'Zaban / Language' : 'Language Mode'}
                        </span>
                      </div>
                      <div
                        role="group"
                        aria-label="Select Assistant Language"
                        className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${
                          isDark ? 'bg-[#111b21]' : 'bg-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectLangMode('roman_ur')}
                          className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            lang === 'roman_ur'
                              ? 'bg-[#008069] text-white shadow-xs'
                              : isDark
                              ? 'text-slate-300 hover:bg-white/5'
                              : 'text-slate-600 hover:bg-white'
                          }`}
                        >
                          Roman
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectLangMode('ur')}
                          className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            lang === 'ur'
                              ? 'bg-[#008069] text-white shadow-xs'
                              : isDark
                              ? 'text-slate-300 hover:bg-white/5'
                              : 'text-slate-600 hover:bg-white'
                          }`}
                        >
                          اردو
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectLangMode('en')}
                          className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            lang === 'en'
                              ? 'bg-[#008069] text-white shadow-xs'
                              : isDark
                              ? 'text-slate-300 hover:bg-white/5'
                              : 'text-slate-600 hover:bg-white'
                          }`}
                        >
                          EN
                        </button>
                      </div>
                    </div>

                    {/* Menu Actions */}
                    <div className="p-1.5 space-y-0.5">
                      {/* Day / Night Mode */}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleToggleTheme}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isDark
                            ? 'text-slate-100 hover:bg-white/8'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          {isDark ? (
                            <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : (
                            <Moon className="w-4 h-4 text-indigo-500 shrink-0" />
                          )}
                          <span>
                            {isDark
                              ? isUr
                                ? 'ڈے موڈ (لائٹ)'
                                : isRoman
                                ? 'Day Mode (Light)'
                                : 'Day Mode (Light)'
                              : isUr
                              ? 'نائٹ موڈ (ڈارک)'
                              : isRoman
                              ? 'Night Mode (Dark)'
                              : 'Night Mode (Dark)'}
                          </span>
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            isDark
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-indigo-50 text-indigo-600'
                          }`}
                        >
                          {isDark ? (isUr ? 'ڈارک' : 'Dark') : isUr ? 'لائٹ' : 'Light'}
                        </span>
                      </button>

                      {/* Clear Chat (Broom / Jharoo Icon + Confirm Popup) */}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleRequestClearChat}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isDark
                            ? 'text-amber-300 hover:bg-amber-500/10'
                            : 'text-amber-700 hover:bg-amber-50'
                        }`}
                      >
                        <BroomSvg className="w-4 h-4 shrink-0" />
                        <span>
                          {isUr
                            ? 'چیٹ صاف کریں'
                            : isRoman
                            ? 'Chat Clear Karein'
                            : 'Clear Chat'}
                        </span>
                      </button>

                      {/* Turn OFF Assistant */}
                      <div
                        className={`my-1 border-t ${
                          isDark ? 'border-slate-700/80' : 'border-slate-100'
                        }`}
                      />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleTurnOffBot}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isDark
                            ? 'text-rose-400 hover:bg-rose-500/10'
                            : 'text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        <Power className="w-4 h-4 shrink-0" />
                        <span>
                          {isUr
                            ? 'اسسٹنٹ بند کریں (OFF)'
                            : isRoman
                            ? 'Assistant Band Karein (OFF)'
                            : 'Turn Off Assistant (OFF)'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Close Panel (Single Clean Top X Button) */}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setHowToMenuOpen(false);
                  setShowClearConfirm(false);
                  setIsOpen(false);
                }}
                aria-label="Close chat"
                title={isUr ? 'بند کریں' : isRoman ? 'Band Karein' : 'Close'}
                className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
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

                    {/* Locked Module / Package Upgrade Notice (Shows full info + prompts Super Admin upgrade) */}
                    {reply.lockedUpgradeNotice && (
                      <div
                        className={`p-2.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2 ${
                          isDark
                            ? 'bg-amber-950/35 border-amber-700/60 text-amber-200'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        <Lock
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            isDark ? 'text-amber-400' : 'text-amber-600'
                          }`}
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-[10.5px] font-bold uppercase tracking-wide mb-0.5 ${
                              isDark ? 'text-amber-300' : 'text-amber-800'
                            }`}
                          >
                            {replyMode === 'ur'
                              ? 'لاک ماڈیول — پیکج اپ گریڈ'
                              : replyMode === 'roman_ur'
                              ? 'Locked Module — Package Upgrade'
                              : 'Locked Module — Upgrade Package'}
                          </div>
                          <div>{reply.lockedUpgradeNotice}</div>
                        </div>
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

            <div ref={scrollEndRef} className="h-2" />
          </div>

          {/* Bottom Dock: Upward How-To Sheet + Quick Suggestion Chips + Input Bar */}
          <div
            ref={howToContainerRef}
            className={`relative shrink-0 border-t px-3 pt-2.5 pb-3 space-y-2.5 ${
              isDark
                ? 'bg-[#1f2c34] border-slate-800'
                : 'bg-[#f8f9fa] border-slate-200/90'
            }`}
          >
            {/* Upward "How To" Drop-Up Module Selector Panel */}
            {howToMenuOpen && howToItems.length > 0 && (
              <div
                role="menu"
                aria-label={
                  isUr
                    ? 'تمام ماڈیولز استعمال گائیڈ'
                    : isRoman
                    ? 'Tamam Modules How To Guide'
                    : 'All Modules How To Guide'
                }
                dir={isUr ? 'rtl' : 'ltr'}
                className={`absolute bottom-full left-2.5 right-2.5 mb-2 z-40 rounded-2xl shadow-2xl border overflow-hidden ${
                  isDark
                    ? 'bg-[#202c33] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {/* Drop-Up Sheet Header */}
                <div
                  className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
                    isDark
                      ? 'bg-[#182229] border-slate-700/80'
                      : 'bg-emerald-50/90 border-emerald-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isDark
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-[#008069] text-white'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight truncate">
                        {isUr
                          ? 'تمام ماڈیولز — استعمال کا طریقہ'
                          : isRoman
                          ? 'Tamam Modules — Kaise Use Karein'
                          : 'All Modules — How To Guide'}
                      </div>
                      <div
                        className={`text-[10.5px] leading-tight truncate mt-0.5 ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {isUr
                          ? 'کسی بھی ماڈیول پر کلک کریں، مکمل رہنمائی پائیں'
                          : isRoman
                          ? 'Kisi bhi module par tap karein, sahi jawab haasil karein'
                          : 'Tap any module for an accurate step-by-step guide'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHowToMenuOpen(false)}
                    aria-label="Close How To menu"
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      isDark
                        ? 'hover:bg-white/10 text-slate-300'
                        : 'hover:bg-emerald-100 text-slate-600'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Scrollable Sidebar Modules List */}
                <div
                  className={`max-h-[52vh] sm:max-h-[340px] overflow-y-auto divide-y ${
                    isDark ? 'divide-slate-700/60' : 'divide-slate-100'
                  }`}
                >
                  {howToItems.map(item => {
                    const itemLabel =
                      lang === 'ur'
                        ? item.labelUr
                        : lang === 'roman_ur'
                        ? item.labelRoman
                        : item.labelEn;
                    const itemQuery =
                      lang === 'ur'
                        ? item.queryUr
                        : lang === 'roman_ur'
                        ? item.queryRoman
                        : item.queryEn;
                    const isStart = item.guideId === 'onboarding_start';
                    const isSelected = activeChipId === `howto_${item.guideId}`;

                    return (
                      <button
                        key={item.guideId}
                        type="button"
                        role="menuitem"
                        disabled={isThinking}
                        onClick={() => sendQuery(itemQuery, `howto_${item.guideId}`, item.guideId)}
                        className={`w-full px-3.5 py-2.5 flex items-center gap-2.5 text-start transition-colors cursor-pointer disabled:opacity-50 ${
                          isSelected
                            ? isDark
                              ? 'bg-emerald-950/50'
                              : 'bg-emerald-50/80'
                            : isDark
                            ? 'hover:bg-white/5 active:bg-white/10'
                            : 'hover:bg-slate-50 active:bg-emerald-50/60'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            item.locked
                              ? isDark
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-amber-50 text-amber-600'
                              : isStart
                              ? 'bg-[#008069] text-white'
                              : isDark
                              ? 'bg-[#2a3942] text-emerald-400'
                              : 'bg-emerald-50 text-[#008069]'
                          }`}
                        >
                          {getHowToModuleIcon(item)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold leading-snug truncate">
                              {itemLabel}
                            </span>
                            {item.locked && (
                              <Lock
                                className={`w-3 h-3 shrink-0 ${
                                  isDark ? 'text-amber-400' : 'text-amber-600'
                                }`}
                              />
                            )}
                          </div>
                          <div
                            className={`text-[11px] leading-tight truncate mt-0.5 ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {itemQuery}
                          </div>
                        </div>
                        <ArrowRight
                          className={`w-3.5 h-3.5 shrink-0 opacity-60 ${
                            isUr ? 'rotate-180' : ''
                          } ${isDark ? 'text-emerald-400' : 'text-[#008069]'}`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Horizontally Scrollable Role-Based 1-Tap Chips (First Pill = How To Drop-Up) */}
            {(howToItems.length > 0 || quickChips.length > 0) && (
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {howToItems.length > 0 && (
                  <button
                    type="button"
                    disabled={isThinking}
                    aria-expanded={howToMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => {
                      setMenuOpen(false);
                      setHowToMenuOpen(prev => !prev);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border inline-flex items-center gap-1.5 disabled:opacity-50 ${
                      howToMenuOpen
                        ? 'bg-[#008069] border-[#008069] text-white shadow-xs'
                        : isDark
                        ? 'bg-emerald-950/70 border-emerald-500/70 text-emerald-300 hover:bg-emerald-900/70'
                        : 'bg-emerald-50 border-emerald-500 text-[#008069] hover:bg-emerald-100/80'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isUr
                        ? 'استعمال گائیڈ'
                        : isRoman
                        ? 'How To Guide'
                        : 'How To'}
                    </span>
                    <ChevronUp
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                        howToMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}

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
          {/* Localized Clear Chat Confirmation Pop-up (Roman Urdu / Pure Urdu / English) */}
          {showClearConfirm && (
            <div
              role="alertdialog"
              aria-modal="true"
              aria-label={
                isUr ? 'چیٹ صاف کرنے کی تصدیق' : isRoman ? 'Chat Clear Confirmation' : 'Confirm Clear Chat'
              }
              className="absolute inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
              onClick={() => setShowClearConfirm(false)}
            >
              <div
                dir={isUr ? 'rtl' : 'ltr'}
                onClick={e => e.stopPropagation()}
                className={`w-full max-w-xs rounded-2xl p-5 shadow-2xl border space-y-4 ${
                  isDark
                    ? 'bg-[#202c33] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    <BroomSvg className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold leading-snug">
                      {isUr
                        ? 'چیٹ صاف کریں؟'
                        : isRoman
                        ? 'Chat Clear Karein?'
                        : 'Clear Chat?'}
                    </h3>
                    <p
                      className={`text-xs leading-relaxed mt-1 ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {isUr
                        ? 'کیا آپ واقعی پوری چیٹ صاف کرنا چاہتے ہیں؟'
                        : isRoman
                        ? 'Kya aap waqai poori chat clear karna chahte hain?'
                        : 'Are you sure you want to clear the chat?'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm(false)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-slate-700/80 hover:bg-slate-700 text-slate-200'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {isUr ? 'نہیں' : isRoman ? 'Nahi' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmClearChat}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#075e54] text-white shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <BroomSvg className="w-3.5 h-3.5" />
                    <span>
                      {isUr
                        ? 'جی ہاں، صاف کریں'
                        : isRoman
                        ? 'Haan, Clear Karein'
                        : 'Yes, Clear'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
