/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  Check,
  ChevronUp,
  Cloud,
  Compass,
  Copy,
  FileBarChart2,
  Globe,
  Home,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  MoreVertical,
  Pause,
  Pin,
  Play,
  Power,
  Receipt,
  SendHorizontal,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Square,
  Sun,
  Tags,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Wine,
  X
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import type { TenantShopInfo } from '../superadmin/types';
import { SafeGuideActionView } from '../guide/types';
import { normalizeGuideRole } from '../guide/userGuideEngine';
import {
  AssistantLangMode,
  SMART_BOT_TOGGLE_EVENT,
  SUPER_ADMIN_QUICK_CHIPS,
  SidebarHowToMenuItem,
  SmartAssistantAccountChoice,
  SmartAssistantPendingAction,
  SmartAssistantPinnedQuery,
  SmartAssistantReply,
  SmartAssistantTaughtQaRule,
  getQuickSuggestionChips,
  getSidebarHowToItems,
  getSmartAssistantAutocompleteSuggestions,
  getSmartBotEnabled,
  getSmartBotLangMode,
  getSmartBotTheme,
  hasUrduScript,
  processSmartAssistantQuery,
  setSmartBotEnabled,
  setSmartBotLangMode,
  setSmartBotTheme
} from '../core/localSmartAssistant';
import {
  fetchActiveTaughtQaRules,
  flushAiBotFeedbackQueue,
  getCachedTaughtQaRules,
  logAiBotFeedbackOrGap,
  subscribeTaughtQaUpdates
} from '../core/smartAssistantLearning';
import {
  VoiceLangCode,
  SmartVoiceSessionHandle,
  SpeechVoiceProfile,
  ensureMicrophonePermission,
  getLocalizedVoiceError,
  getSavedMicPermissionState,
  getSavedVoiceAutoSend,
  isWebSpeechSupported,
  prepareSpeechTextForMode,
  prewarmSpeechRecognitionSupport,
  saveVoiceAutoSend,
  selectBestFemaleSpeechProfile,
  startSmartVoiceSession,
  transliterateUrduToRoman
} from '../core/smartAssistantVoice';
import { SmartAssistantBroadcastCard } from './SmartAssistantBroadcastCard';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot' | 'system';
  text?: string;
  originalText?: string;
  reply?: SmartAssistantReply;
  isWelcome?: boolean;
  sourceQuery?: string;
  forcedGuideId?: string;
  systemLangMode?: AssistantLangMode;
  systemTimeLabel?: string;
  showFrustrationEscalate?: boolean;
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
  if (item.guideId === 'guide_inventory_dashboard') {
    return <TrendingUp className={cls} />;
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
    stockTransactions,
    reminders,
    addDailyTransaction,
    addBackCash,
    addReminder,
    payWholesaler,
    receiveCustomerPayment,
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
  const [pendingAccountChoices, setPendingAccountChoices] = useState<SmartAssistantAccountChoice[]>([]);
  const [pendingAccountLangMode, setPendingAccountLangMode] = useState<AssistantLangMode | undefined>(undefined);
  const [lastViewedAccount, setLastViewedAccount] = useState<SmartAssistantAccountChoice | undefined>(undefined);
  const [actionStatuses, setActionStatuses] = useState<Record<string, 'confirmed' | 'cancelled'>>({});
  const [copiedReminderMsgId, setCopiedReminderMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isRequestingMicPerm, setIsRequestingMicPerm] = useState<boolean>(false);
  const [voiceAutoSend, setVoiceAutoSend] = useState<boolean>(() => getSavedVoiceAutoSend());
  const [voiceLocalHint, setVoiceLocalHint] = useState<boolean>(false);
  const [voiceNotice, setVoiceNotice] = useState<{
    text: string;
    actionKind?: 'retry_perm' | 'focus_keyboard' | 'switch_en';
  } | null>(null);
  const [voiceSeconds, setVoiceSeconds] = useState<number>(0);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isSpeechPaused, setIsSpeechPaused] = useState<boolean>(false);
  const speechSessionTokenRef = useRef<number>(0);
  const speechChunksRef = useRef<string[]>([]);
  const speechChunkIndexRef = useRef<number>(0);
  const speechProfileRef = useRef<SpeechVoiceProfile>({
    voice: null,
    langTag: 'en-IN',
    rate: 0.93,
    pitch: 0.87
  });
  const speechMsgIdRef = useRef<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('nh_smart_bot_autospeak_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [pinnedQueries, setPinnedQueries] = useState<SmartAssistantPinnedQuery[]>([]);
  const [taughtQaRules, setTaughtQaRules] = useState<SmartAssistantTaughtQaRule[]>(() =>
    getCachedTaughtQaRules()
  );
  const [feedbackStates, setFeedbackStates] = useState<
    Record<string, 'up' | 'down_form' | 'sent'>
  >({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [sendingFeedbackMsgId, setSendingFeedbackMsgId] = useState<string | null>(null);
  const consecutiveFallbackRef = useRef<number>(0);
  const [superAdminShops, setSuperAdminShops] = useState<TenantShopInfo[]>([]);
  const [superAdminShopsLoaded, setSuperAdminShopsLoaded] = useState<boolean>(false);
  const lastSaShopsFetchRef = useRef<number>(0);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildWelcomeMessage(getSmartBotLangMode())
  ]);
  const [historyHydratedShop, setHistoryHydratedShop] = useState<string>('');
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [howToMenuOpen, setHowToMenuOpen] = useState<boolean>(false);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const voiceSessionRef = useRef<SmartVoiceSessionHandle | null>(null);
  const voiceBasePrefixRef = useRef<string>('');
  const voiceDiscardOnSubmitRef = useRef<boolean>(false);
  const micLaunchInFlightRef = useRef<boolean>(false);
  const voiceAutoSendRef = useRef<boolean>(voiceAutoSend);
  const langRef = useRef<AssistantLangMode>(lang);
  useEffect(() => {
    voiceAutoSendRef.current = voiceAutoSend;
  }, [voiceAutoSend]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useEffect(() => {
    if (!isListening) {
      setVoiceSeconds(0);
      return;
    }
    setVoiceSeconds(0);
    const timer = window.setInterval(() => {
      setVoiceSeconds(prev => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isListening]);
  const speechSupported = useMemo(() => isWebSpeechSupported(), []);
  const ttsSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }, []);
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
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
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

  // Keep Super Admin taught Q&A cache synced & flush queued offline feedback when online/open
  useEffect(() => {
    const unsub = subscribeTaughtQaUpdates(rules => setTaughtQaRules(rules));
    const handleOnline = () => {
      void flushAiBotFeedbackQueue();
      void fetchActiveTaughtQaRules().then(setTaughtQaRules);
    };
    window.addEventListener('online', handleOnline);
    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void fetchActiveTaughtQaRules().then(setTaughtQaRules);
    void flushAiBotFeedbackQueue();
  }, [isOpen]);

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

  // Auto-expand chat input textarea vertically as spoken or typed text grows
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 140;
    const nextHeight = Math.min(Math.max(el.scrollHeight, 40), maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [inputValue, isOpen]);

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

  // Triple-verified Super Admin gate: role + Google Auth + Master Email + valid signed Super Admin session
  const isVerifiedSuperAdmin = useMemo(
    () =>
      Boolean(
        currentUser?.role === 'super_admin' &&
          currentUser?.isGoogleUser === true &&
          superAdminService.isMasterAdminEmail(currentUser?.email) &&
          superAdminService.getSession()
      ),
    [currentUser?.role, currentUser?.isGoogleUser, currentUser?.email, activeView]
  );
  const isSuperAdminPortalMode = isVerifiedSuperAdmin && activeView === 'super_admin';

  // Fetch all registered shops strictly for verified Super Admin (never runs for regular shop users)
  useEffect(() => {
    if (!isVerifiedSuperAdmin) {
      if (superAdminShops.length > 0) setSuperAdminShops([]);
      if (superAdminShopsLoaded) setSuperAdminShopsLoaded(false);
      return;
    }
    if (!isOpen) return;
    const stale = Date.now() - lastSaShopsFetchRef.current > 3 * 60 * 1000;
    if (superAdminShopsLoaded && !stale) return;
    let active = true;
    void superAdminService
      .fetchAllShops()
      .then(list => {
        if (!active) return;
        setSuperAdminShops(Array.isArray(list) ? list : []);
        setSuperAdminShopsLoaded(true);
        lastSaShopsFetchRef.current = Date.now();
      })
      .catch(() => {
        // Keep last cached list if temporarily offline
      });
    return () => {
      active = false;
    };
  }, [isVerifiedSuperAdmin, isOpen, superAdminShopsLoaded, superAdminShops.length]);

  const effectiveShopId = currentShop?.id || currentUser?.shopId || 'default';
  const storageScopeId = isSuperAdminPortalMode ? 'superadmin_master' : effectiveShopId;
  const historyStorageKey = `nh_smart_bot_history_v1_${storageScopeId}`;
  const pinnedStorageKey = `nh_smart_bot_pinned_v1_${storageScopeId}`;

  // Hydrate saved chat history & pinned queries per active shop (completely isolated from Super Admin mode)
  useEffect(() => {
    if (!storageScopeId) return;
    try {
      const rawHist = window.localStorage.getItem(historyStorageKey);
      if (rawHist) {
        const parsed = JSON.parse(rawHist);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed.slice(-25));
        } else {
          setMessages([buildWelcomeMessage(getSmartBotLangMode())]);
        }
      } else {
        setMessages([buildWelcomeMessage(getSmartBotLangMode())]);
      }
    } catch {
      setMessages([buildWelcomeMessage(getSmartBotLangMode())]);
    }

    try {
      const rawPins = window.localStorage.getItem(pinnedStorageKey);
      if (rawPins) {
        const parsedPins = JSON.parse(rawPins);
        setPinnedQueries(Array.isArray(parsedPins) ? parsedPins.slice(0, 8) : []);
      } else {
        setPinnedQueries([]);
      }
    } catch {
      setPinnedQueries([]);
    }

    setHistoryHydratedShop(storageScopeId);
  }, [storageScopeId, historyStorageKey, pinnedStorageKey]);

  // Persist last 25 chat messages locally for active scope
  useEffect(() => {
    if (historyHydratedShop !== storageScopeId) return;
    try {
      window.localStorage.setItem(historyStorageKey, JSON.stringify(messages.slice(-25)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, storageScopeId, historyHydratedShop, historyStorageKey]);

  // Pre-warm browser SpeechSynthesis voices list & passive mic permission / offline speech status (zero popups)
  useEffect(() => {
    if (isOpen && speechSupported) {
      void prewarmSpeechRecognitionSupport(['ur-PK', 'en-PK', 'en-US']);
    }
    if (!ttsSupported) return;
    try {
      window.speechSynthesis.getVoices();
    } catch {}
    const onVoicesChanged = () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {}
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, [isOpen, speechSupported, ttsSupported]);

  useEffect(() => {
    if (!isOpen && ttsSupported) {
      speechSessionTokenRef.current += 1;
      speechChunksRef.current = [];
      speechChunkIndexRef.current = 0;
      speechMsgIdRef.current = null;
      try {
        window.speechSynthesis.cancel();
      } catch {}
      setSpeakingMsgId(null);
      setIsSpeechPaused(false);
    }
  }, [isOpen, ttsSupported]);

  useEffect(() => {
    return () => {
      speechSessionTokenRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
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

  const quickChips = useMemo(
    () =>
      isSuperAdminPortalMode
        ? SUPER_ADMIN_QUICK_CHIPS
        : getQuickSuggestionChips({ role: userRole, isModuleUnlocked: lockChecker }),
    [isSuperAdminPortalMode, userRole, lockChecker]
  );

  const howToItems = useMemo(
    () => getSidebarHowToItems({ role: userRole, isModuleUnlocked: lockChecker }),
    [userRole, lockChecker]
  );

  const stopVoiceListening = (discardForSubmit = false) => {
    micLaunchInFlightRef.current = false;
    if (discardForSubmit) {
      voiceDiscardOnSubmitRef.current = true;
      voiceBasePrefixRef.current = '';
    }
    if (voiceSessionRef.current) {
      try {
        if (discardForSubmit) {
          voiceSessionRef.current.abort();
        } else {
          voiceSessionRef.current.stop();
        }
      } catch {
        // Ignore stop/abort errors
      }
      voiceSessionRef.current = null;
    }
    setIsListening(false);
    setIsRequestingMicPerm(false);
  };

  useEffect(() => {
    if (!isOpen && (isListening || isRequestingMicPerm)) {
      stopVoiceListening(true);
    }
  }, [isOpen, isListening, isRequestingMicPerm]);

  useEffect(() => {
    return () => {
      stopVoiceListening(true);
    };
  }, []);

  const autocompleteSuggestions = useMemo(() => {
    if (!isOpen || howToMenuOpen || isThinking || isListening) return [];
    const trimmed = inputValue.trim();
    if (trimmed.length < 2) return [];
    return getSmartAssistantAutocompleteSuggestions({
      input: trimmed,
      lang,
      customers,
      wholesalers,
      items: bottleItems,
      unlocked: {
        customer: lockChecker('customer').unlocked,
        wholesaler: lockChecker('wholesaler').unlocked,
        items: lockChecker('items_price').unlocked
      }
    });
  }, [isOpen, howToMenuOpen, isThinking, isListening, inputValue, lang, customers, wholesalers, bottleItems, lockChecker]);

  // Never render on unauthenticated screens, when disabled, or on Super Admin portal for non-Super-Admins
  if (!currentUser || (activeView === 'super_admin' && !isVerifiedSuperAdmin) || !botEnabled) {
    return null;
  }

  const isUr = lang === 'ur';
  const isRoman = lang === 'roman_ur';
  const isDark = theme === 'dark';

  const handleSelectLangMode = (target: AssistantLangMode) => {
    if (target === lang) return;
    speechSessionTokenRef.current += 1;
    speechChunksRef.current = [];
    speechChunkIndexRef.current = 0;
    speechMsgIdRef.current = null;
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setSpeakingMsgId(null);
    setIsSpeechPaused(false);
    setLang(target);
    langRef.current = target;
    setThinkingLangMode(target);
    setSmartBotLangMode(target);
    if (target === 'roman_ur' && hasUrduScript(inputValue)) {
      const romanized = transliterateUrduToRoman(inputValue);
      setInputValue(romanized.slice(0, 600));
      voiceBasePrefixRef.current = romanized.trim();
    }

    const nowDate = new Date();
    const timeStr = `${String(nowDate.getHours()).padStart(2, '0')}:${String(
      nowDate.getMinutes()
    ).padStart(2, '0')}`;

    setMessages(prev => {
      if (prev.length <= 1 && prev[0]?.isWelcome) {
        return [buildWelcomeMessage(target)];
      }

      const translated = prev.map(msg => {
        if (msg.sender === 'system') {
          return msg;
        }
        if (msg.sender === 'user') {
          const orig = msg.originalText ?? msg.text ?? '';
          const nextText =
            target === 'roman_ur' && hasUrduScript(orig)
              ? transliterateUrduToRoman(orig)
              : target === 'ur' && hasUrduScript(orig)
              ? orig
              : msg.text || orig;
          return {
            ...msg,
            originalText: orig,
            text: nextText
          };
        }
        if (msg.isWelcome) {
          return {
            ...buildWelcomeMessage(target),
            id: msg.id
          };
        }
        if ((msg.sourceQuery || msg.forcedGuideId) && msg.reply) {
          const rawForTranslation =
            target === 'roman_ur' && msg.sourceQuery && hasUrduScript(msg.sourceQuery)
              ? transliterateUrduToRoman(msg.sourceQuery)
              : msg.sourceQuery || '';
          const reRendered = processSmartAssistantQuery({
            rawQuery: rawForTranslation,
            lang: target,
            forceLangMode: target,
            forcedGuideId: msg.forcedGuideId,
            bypassRateLimit: true,
            role: currentUser.role,
            isGoogleUser: currentUser.isGoogleUser,
            username: currentUser.username,
            isModuleUnlocked: lockChecker,
            lastViewedAccount,
            taughtQaRules,
            ...(isVerifiedSuperAdmin
              ? {
                  superAdminMode: true,
                  superAdminVerifiedEmail: currentUser.email,
                  superAdminShops
                }
              : {}),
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
              stockTransactions,
              reminders
            }
          });
          return {
            ...msg,
            reply: {
              ...reRendered,
              verifiedLabel: msg.reply.verifiedLabel || reRendered.verifiedLabel
            }
          };
        }
        return msg;
      });

      const trimmedBase =
        translated.length > 0 && translated[translated.length - 1].sender === 'system'
          ? translated.slice(0, -1)
          : translated;

      const dividerMsg: ChatMessage = {
        id: `sys_lang_${Date.now()}`,
        sender: 'system',
        systemLangMode: target,
        systemTimeLabel: timeStr
      };

      return [...trimmedBase, dividerMsg];
    });
    setMenuOpen(false);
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

  const splitSpeechIntoChunks = (raw: string): string[] => {
    const cleaned = raw
      .replace(/[→←•*#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return [];
    const sentences = cleaned
      .split(/(?<=[.!?۔\n])\s+/)
      .map(s => s.trim())
      .filter(Boolean);
    const out: string[] = [];
    for (const sentence of sentences) {
      if (sentence.length <= 130) {
        out.push(sentence);
      } else {
        const subParts = sentence.split(/(?<=[,،;:])\s+/);
        let buf = '';
        for (const part of subParts) {
          if ((buf ? `${buf} ${part}` : part).length <= 130) {
            buf = buf ? `${buf} ${part}` : part;
          } else {
            if (buf) out.push(buf);
            if (part.length <= 130) {
              buf = part;
            } else {
              const words = part.split(/\s+/);
              let wBuf = '';
              for (const w of words) {
                if ((wBuf ? `${wBuf} ${w}` : w).length <= 120) {
                  wBuf = wBuf ? `${wBuf} ${w}` : w;
                } else {
                  if (wBuf) out.push(wBuf);
                  wBuf = w;
                }
              }
              buf = wBuf;
            }
          }
        }
        if (buf) out.push(buf);
      }
    }
    return out.length > 0 ? out : [cleaned];
  };

  const stopVoiceSpeaking = () => {
    speechSessionTokenRef.current += 1;
    speechChunksRef.current = [];
    speechChunkIndexRef.current = 0;
    speechMsgIdRef.current = null;
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setSpeakingMsgId(null);
    setIsSpeechPaused(false);
  };

  const speakChunkAtIndex = (msgId: string, chunkIdx: number, token: number) => {
    if (!ttsSupported || speechSessionTokenRef.current !== token) return;
    const chunks = speechChunksRef.current;
    if (chunkIdx >= chunks.length) {
      speechChunksRef.current = [];
      speechChunkIndexRef.current = 0;
      speechMsgIdRef.current = null;
      setSpeakingMsgId(prev => (prev === msgId ? null : prev));
      setIsSpeechPaused(false);
      return;
    }

    try {
      speechChunkIndexRef.current = chunkIdx;
      const profile = speechProfileRef.current;
      const utterance = new SpeechSynthesisUtterance(chunks[chunkIdx]);
      if (profile.voice) {
        utterance.voice = profile.voice;
      }
      utterance.lang = profile.langTag;
      utterance.rate = profile.rate;
      utterance.pitch = profile.pitch;
      utterance.onend = () => {
        if (speechSessionTokenRef.current !== token) return;
        window.setTimeout(() => {
          if (speechSessionTokenRef.current !== token) return;
          speakChunkAtIndex(msgId, chunkIdx + 1, token);
        }, 40);
      };
      utterance.onerror = () => {
        if (speechSessionTokenRef.current !== token) return;
        stopVoiceSpeaking();
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      stopVoiceSpeaking();
    }
  };

  const pauseVoiceSpeaking = () => {
    if (!ttsSupported || !speechMsgIdRef.current) return;
    speechSessionTokenRef.current += 1;
    try {
      window.speechSynthesis.cancel();
    } catch {}
    setIsSpeechPaused(true);
  };

  const resumeVoiceSpeaking = () => {
    if (!ttsSupported || !speechMsgIdRef.current || speechChunksRef.current.length === 0) {
      stopVoiceSpeaking();
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {}
    const token = ++speechSessionTokenRef.current;
    setIsSpeechPaused(false);
    speakChunkAtIndex(speechMsgIdRef.current, speechChunkIndexRef.current, token);
  };

  const speakBotReply = (msgId: string, reply: SmartAssistantReply) => {
    if (!ttsSupported) return;
    if (speakingMsgId === msgId) {
      if (isSpeechPaused) {
        resumeVoiceSpeaking();
      } else {
        pauseVoiceSpeaking();
      }
      return;
    }

    stopVoiceSpeaking();

    try {
      const replyLang = reply.langMode || lang;
      const allRowsText = (reply.rows || [])
        .map(r => `${r.label}: ${r.value}`)
        .join('. ');
      const allStepsText = (reply.steps || []).join('. ');
      const rawSpeech = [
        reply.title,
        reply.body,
        allRowsText,
        allStepsText,
        reply.exampleText,
        reply.lockedUpgradeNotice
      ]
        .filter(Boolean)
        .join('. ')
        .trim();
      const normalizedSpeech = prepareSpeechTextForMode(rawSpeech, replyLang);
      const chunks = splitSpeechIntoChunks(normalizedSpeech);
      if (chunks.length === 0) return;

      speechProfileRef.current = selectBestFemaleSpeechProfile(replyLang);
      speechChunksRef.current = chunks;
      speechChunkIndexRef.current = 0;
      speechMsgIdRef.current = msgId;

      const token = ++speechSessionTokenRef.current;
      setSpeakingMsgId(msgId);
      setIsSpeechPaused(false);
      speakChunkAtIndex(msgId, 0, token);
    } catch {
      stopVoiceSpeaking();
    }
  };

  const handleToggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    if (!next) stopVoiceSpeaking();
    try {
      window.localStorage.setItem('nh_smart_bot_autospeak_v1', next ? 'true' : 'false');
    } catch {}
  };

  const handleTogglePinQuery = (queryText: string) => {
    const clean = queryText.trim();
    if (!clean) return;
    const normKey = clean.toLowerCase();
    setPinnedQueries(prev => {
      const exists = prev.some(p => p.query.toLowerCase() === normKey);
      const next = exists
        ? prev.filter(p => p.query.toLowerCase() !== normKey)
        : [
            {
              id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              label: clean.length > 26 ? `${clean.slice(0, 24)}…` : clean,
              query: clean
            },
            ...prev
          ].slice(0, 8);
      try {
        window.localStorage.setItem(pinnedStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleUnpinById = (pinId: string) => {
    setPinnedQueries(prev => {
      const next = prev.filter(p => p.id !== pinId);
      try {
        window.localStorage.setItem(pinnedStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleConfirmClearChat = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    stopVoiceSpeaking();
    setActiveChipId(null);
    setPendingAccountChoices([]);
    setPendingAccountLangMode(undefined);
    setLastViewedAccount(undefined);
    setActionStatuses({});
    setIsThinking(false);
    const freshWelcome = [buildWelcomeMessage(lang)];
    setMessages(freshWelcome);
    try {
      window.localStorage.setItem(historyStorageKey, JSON.stringify(freshWelcome));
    } catch {}
    setShowClearConfirm(false);
  };

  const handleTurnOffBot = () => {
    stopVoiceSpeaking();
    setMenuOpen(false);
    setHowToMenuOpen(false);
    setShowClearConfirm(false);
    setIsOpen(false);
    setBotEnabled(false);
    setSmartBotEnabled(false);
  };

  const handleNavigateAction = (view?: SafeGuideActionView) => {
    if (!view) return;
    stopVoiceSpeaking();
    setHowToMenuOpen(false);
    setMenuOpen(false);
    setActiveView(view);
    setIsOpen(false);
  };

  const handleCopyReminderText = async (msgId: string, text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedReminderMsgId(msgId);
      window.setTimeout(() => {
        setCopiedReminderMsgId(prev => (prev === msgId ? null : prev));
      }, 2200);
    } catch {
      // Ignore restricted clipboard environments
    }
  };

  const handleConfirmQuickAction = async (msgId: string, action: SmartAssistantPendingAction) => {
    if (actionStatuses[msgId]) return;
    const myDisplayName = currentUser.name || currentUser.username || 'Admin';
    const myRole = currentUser.role || 'admin';
    const myUserKey = myRole === 'admin' ? 'admin' : (currentUser.username || 'staff').toLowerCase();

    try {
      if (action.kind === 'add_expense') {
        const fullDescription = action.note
          ? `[${action.expenseType}] ${action.note}`
          : `[${action.expenseType}]`;
        const expenseExtraFields = {
          is_expense: true,
          expense_account: action.accountCategory,
          expense_type: action.expenseType,
          expense_user_key: myUserKey,
          expense_user_name: myDisplayName,
          expense_user_role: myRole
        };

        if (action.accountCategory === 'shop_cash') {
          addDailyTransaction({
            type: 'out',
            amount: action.amount,
            description: fullDescription,
            transaction_date: action.entryDate,
            created_by_name: myDisplayName,
            party_type: 'none',
            extra_fields: expenseExtraFields
          });
        } else {
          addBackCash({
            type: 'out',
            amount: action.amount,
            note: fullDescription,
            transaction_date: action.entryDate,
            created_by_name: myDisplayName,
            created_by_role: myRole,
            extra_fields: expenseExtraFields
          });
        }
      } else if (action.kind === 'add_reminder') {
        const inferredType = /\b(pay|payment|wasooli|udhar|recovery|bill|khata)\b|ادھار|پیمنٹ|وصولی/i.test(
          action.message
        )
          ? 'recovery_amount'
          : 'others';
        await addReminder({
          type: inferredType,
          message: action.message,
          send_mode: 'scheduled',
          scheduled_date: action.scheduledDate,
          scheduled_time_12h: action.scheduledTime12h,
          scheduled_at_ms: action.scheduledAtMs,
          target_type: 'user',
          target_user_key: myUserKey,
          target_user_name: myDisplayName,
          linked_source: 'manual'
        });
      } else if (action.kind === 'customer_recovery') {
        for (const alloc of action.allocations) {
          if (alloc.amount > 0) {
            receiveCustomerPayment(alloc.billId, alloc.amount);
          }
        }
      } else if (action.kind === 'wholesaler_payment') {
        for (const alloc of action.allocations) {
          if (alloc.amount > 0) {
            payWholesaler(alloc.billId, alloc.amount);
          }
        }
      } else if (action.kind === 'sa_update_package' && isVerifiedSuperAdmin) {
        const effPolicy = superAdminService.getShopEffectiveSyncPolicy(action.shopId);
        await superAdminService.saveShopPackageAndSyncPolicy(action.shopId, {
          packageType: action.targetPackage,
          autoSyncIntervalMinutes: effPolicy.autoSyncIntervalMinutes,
          dailyManualBypassLimit: effPolicy.dailyManualBypassLimit,
          maxStaffUsers: effPolicy.maxStaffUsers,
          allowGoogleDriveVault: effPolicy.allowGoogleDriveVault,
          packageActivatedAt: action.activatedAt,
          packageExpiresAt: action.expiresAt,
          packageDurationPreset: action.durationPreset,
          packageDurationLabel: action.durationLabel,
          packageIsTrial: false,
          updatedBy: currentUser?.email || 'super_admin'
        });
        superAdminService
          .fetchAllShops()
          .then(list => setSuperAdminShops(Array.isArray(list) ? list : []))
          .catch(() => {});
      } else if (action.kind === 'sa_set_shop_status' && isVerifiedSuperAdmin) {
        await superAdminService.setShopStatus(action.shopId, action.nextActive);
        superAdminService
          .fetchAllShops()
          .then(list => setSuperAdminShops(Array.isArray(list) ? list : []))
          .catch(() => {});
      }
      setActionStatuses(prev => ({ ...prev, [msgId]: 'confirmed' }));
    } catch {
      // Leave actionable on transient failure
    }
  };

  const handleCancelQuickAction = (msgId: string) => {
    if (actionStatuses[msgId]) return;
    setActionStatuses(prev => ({ ...prev, [msgId]: 'cancelled' }));
  };

  const beginSpeechSessionNow = (targetLang: VoiceLangCode) => {
    voiceDiscardOnSubmitRef.current = false;
    const formatSpokenText = (raw: string) =>
      langRef.current === 'roman_ur' ? transliterateUrduToRoman(raw) : raw;
    voiceBasePrefixRef.current = formatSpokenText(inputValue.trim());

    const handle = startSmartVoiceSession({
      langCode: targetLang,
      silenceStopMs: voiceAutoSendRef.current ? 3200 : 6500,
      onStart: (_activeLang, isLocalHint) => {
        micLaunchInFlightRef.current = false;
        if (voiceDiscardOnSubmitRef.current) return;
        setIsListening(true);
        setVoiceLocalHint(isLocalHint);
      },
      onInterimText: (transcript) => {
        if (voiceDiscardOnSubmitRef.current) return;
        const formatted = formatSpokenText(transcript);
        const combined = [voiceBasePrefixRef.current, formatted].filter(Boolean).join(' ').trim();
        setInputValue(combined.slice(0, 600));
      },
      onError: (code, activeLang) => {
        micLaunchInFlightRef.current = false;
        voiceSessionRef.current = null;
        setIsListening(false);
        if (code === 'aborted' || voiceDiscardOnSubmitRef.current) return;
        setVoiceNotice({
          text: getLocalizedVoiceError(code, lang, activeLang),
          actionKind:
            code === 'not-allowed'
              ? 'retry_perm'
              : code === 'network' || code === 'language-not-supported'
              ? 'switch_en'
              : 'focus_keyboard'
        });
      },
      onEnd: (finalTranscript) => {
        micLaunchInFlightRef.current = false;
        voiceSessionRef.current = null;
        setIsListening(false);
        if (voiceDiscardOnSubmitRef.current) {
          voiceDiscardOnSubmitRef.current = false;
          voiceBasePrefixRef.current = '';
          return;
        }
        const formatted = formatSpokenText(finalTranscript);
        const combined = [voiceBasePrefixRef.current, formatted]
          .filter(Boolean)
          .join(' ')
          .trim()
          .slice(0, 600);
        if (combined) {
          setInputValue(combined);
          if (voiceAutoSendRef.current && formatted.trim().length > 0) {
            sendQuery(combined);
            return;
          }
        }
        inputRef.current?.focus();
      }
    });

    voiceSessionRef.current = handle;
  };

  const launchVoiceCapture = async (langOverride?: VoiceLangCode, isManualRetry = false) => {
    if (micLaunchInFlightRef.current) return;
    const targetLang: VoiceLangCode =
      langOverride || (langRef.current === 'en' ? 'en-US' : 'ur-PK');
    setVoiceNotice(null);
    stopVoiceSpeaking();

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setVoiceNotice({
        text:
          lang === 'ur'
            ? 'مائیک استعمال کرنے کے لیے HTTPS کنکشن ضروری ہے۔'
            : lang === 'roman_ur'
            ? 'Mic permission ke liye HTTPS secure site zaroori hai — keyboard se type karein.'
            : 'Microphone access requires a secure HTTPS connection.',
        actionKind: 'focus_keyboard'
      });
      return;
    }

    if (!speechSupported) {
      setVoiceNotice({
        text: getLocalizedVoiceError('unsupported', lang, targetLang),
        actionKind: 'focus_keyboard'
      });
      inputRef.current?.focus();
      return;
    }

    micLaunchInFlightRef.current = true;

    // Fast synchronous path when mic was already granted on this device (no async gap, no extra popup)
    const savedPerm = getSavedMicPermissionState();
    if (savedPerm === 'granted' && !isManualRetry) {
      beginSpeechSessionNow(targetLang);
      return;
    }

    // Read-only permission check (never calls getUserMedia, so browser prompts at most once via SpeechRecognition)
    setIsRequestingMicPerm(true);
    const perm = await ensureMicrophonePermission();
    setIsRequestingMicPerm(false);

    if (perm === 'denied') {
      micLaunchInFlightRef.current = false;
      setVoiceNotice({
        text: getLocalizedVoiceError('not-allowed', lang, targetLang),
        actionKind: 'retry_perm'
      });
      return;
    }
    if (perm === 'no_device') {
      micLaunchInFlightRef.current = false;
      setVoiceNotice({
        text: getLocalizedVoiceError('audio-capture', lang, targetLang),
        actionKind: 'focus_keyboard'
      });
      return;
    }
    if (perm === 'insecure') {
      micLaunchInFlightRef.current = false;
      setVoiceNotice({
        text:
          lang === 'ur'
            ? 'مائیک استعمال کرنے کے لیے HTTPS کنکشن ضروری ہے۔'
            : lang === 'roman_ur'
            ? 'Mic permission ke liye HTTPS secure site zaroori hai — keyboard se type karein.'
            : 'Microphone access requires a secure HTTPS connection.',
        actionKind: 'focus_keyboard'
      });
      return;
    }

    beginSpeechSessionNow(targetLang);
  };

  const handleToggleVoiceInput = () => {
    if (isThinking || isRequestingMicPerm) return;
    if (isListening) {
      stopVoiceListening(false);
      return;
    }
    void launchVoiceCapture();
  };

  const sendQuery = (
    rawText: string,
    chipId?: string,
    forcedGuideId?: string,
    overrideAccountChoices?: SmartAssistantAccountChoice[],
    overrideAccountLangMode?: AssistantLangMode
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed || isThinking) return;

    stopVoiceListening(true);
    setHowToMenuOpen(false);
    setMenuOpen(false);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: 'user',
      text: trimmed,
      originalText: trimmed
    };

    setMessages(prev => [...prev, userMsg]);
    voiceBasePrefixRef.current = '';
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
      pendingAccountChoices: overrideAccountChoices ?? pendingAccountChoices,
      pendingAccountLangMode: overrideAccountLangMode ?? pendingAccountLangMode,
      lastViewedAccount,
      taughtQaRules,
      ...(isVerifiedSuperAdmin
        ? {
            superAdminMode: true,
            superAdminVerifiedEmail: currentUser.email,
            superAdminShops
          }
        : {}),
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
        stockTransactions,
        reminders
      }
    });

    // Self-Learning Gap & Frustration Detector (privacy-masked, offline-queued -> Firestore)
    let triggerFrustrationPrompt = false;
    if (computedReply.intent === 'out_of_scope' && !computedReply.blockedReason) {
      consecutiveFallbackRef.current += 1;
      const isFrustrated = consecutiveFallbackRef.current >= 2;
      triggerFrustrationPrompt = isFrustrated;
      void logAiBotFeedbackOrGap({
        rawQuery: trimmed,
        kind: isFrustrated ? 'frustration' : 'unanswered',
        priority: isFrustrated ? 'high' : 'normal',
        langMode: computedReply.langMode || lang,
        shopId: effectiveShopId,
        shopName: currentShop?.shop_name || currentUser.shopName || 'NH POS Shop',
        userRole: currentUser.role || 'user',
        botReplyTitle: computedReply.title
      });
    } else if (!computedReply.blockedReason) {
      consecutiveFallbackRef.current = 0;
    }

    if (computedReply.accountChoices && computedReply.accountChoices.length > 0) {
      setPendingAccountChoices(computedReply.accountChoices);
      setPendingAccountLangMode(computedReply.langMode || lang);
    } else {
      setPendingAccountChoices([]);
      setPendingAccountLangMode(undefined);
    }

    if (computedReply.activeAccount) {
      setLastViewedAccount(computedReply.activeAccount);
    }

    setThinkingLangMode(computedReply.langMode || lang);
    setIsThinking(true);

    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
    }

    // Random realistic thinking duration between 1000ms and 3000ms
    const thinkingDelayMs = 1000 + Math.floor(Math.random() * 2001);

    replyTimerRef.current = window.setTimeout(() => {
      const botMsgId = `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setIsThinking(false);
      setMessages(prev => [
        ...prev,
        {
          id: botMsgId,
          sender: 'bot',
          reply: computedReply,
          sourceQuery: trimmed,
          forcedGuideId,
          showFrustrationEscalate: triggerFrustrationPrompt
        }
      ]);
      if (autoSpeak && ttsSupported) {
        speakBotReply(botMsgId, computedReply);
      }
      replyTimerRef.current = null;
    }, thinkingDelayMs);
  };

  const handleSubmitBotFeedback = async (
    msg: ChatMessage,
    kindOverride?: 'thumbs_down' | 'pain_point' | 'frustration'
  ) => {
    if (!msg.reply || sendingFeedbackMsgId === msg.id) return;
    const note = (feedbackDrafts[msg.id] || '').trim();
    const resolvedKind = kindOverride || (note ? 'pain_point' : 'thumbs_down');
    setSendingFeedbackMsgId(msg.id);
    try {
      await logAiBotFeedbackOrGap({
        rawQuery: msg.sourceQuery || msg.reply.title || 'User feedback',
        kind: resolvedKind,
        priority: 'high',
        langMode: msg.reply.langMode || lang,
        shopId: effectiveShopId,
        shopName: currentShop?.shop_name || currentUser?.shopName || 'NH POS Shop',
        userRole: currentUser?.role || 'user',
        userNote: note || undefined,
        botReplyTitle: msg.reply.title,
        skipCooldown: true
      });
      setFeedbackStates(prev => ({ ...prev, [msg.id]: 'sent' }));
      setFeedbackDrafts(prev => {
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
    } finally {
      setSendingFeedbackMsgId(null);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuery(inputValue);
  };

  const headerSubtitle = isThinking
    ? thinkingLangMode === 'ur'
      ? 'سوچ رہا ہے...'
      : 'Thinking...'
    : isSuperAdminPortalMode
    ? `Super Admin Command Mode · ${superAdminShops.length} Stores`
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
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-bold leading-tight truncate">
                    NH POS AI Assistant
                  </h2>
                  {isSuperAdminPortalMode && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold bg-amber-400/20 text-amber-200 border border-amber-300/40 shrink-0">
                      <ShieldCheck className="w-2.5 h-2.5" />
                      MASTER
                    </span>
                  )}
                </div>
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

                      {/* Auto-Speak Voice Reply Toggle */}
                      {ttsSupported && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleToggleAutoSpeak}
                          className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                            isDark
                              ? 'text-slate-200 hover:bg-white/5'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            {autoSpeak ? (
                              <Volume2 className="w-4 h-4 shrink-0 text-emerald-500" />
                            ) : (
                              <VolumeX className="w-4 h-4 shrink-0 opacity-70" />
                            )}
                            <span>
                              {isUr
                                ? 'خودکار آواز جواب'
                                : isRoman
                                ? 'Auto Voice Reply'
                                : 'Auto Voice Reply'}
                            </span>
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                              autoSpeak
                                ? 'bg-emerald-500/20 text-emerald-500'
                                : isDark
                                ? 'bg-slate-700 text-slate-400'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {autoSpeak ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      )}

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
              if (msg.sender === 'system') {
                const sysMode = msg.systemLangMode || lang;
                const sysIsUr = sysMode === 'ur';
                const bannerText =
                  sysMode === 'ur'
                    ? 'زبان تبدیل: اب سے ساری گفتگو اردو میں ہوگی'
                    : sysMode === 'roman_ur'
                    ? 'Zaban Tabdeel: Ab se sari guftagu Roman Urdu mein hogi'
                    : 'Language Switched: Conversation is now in English';
                return (
                  <div
                    key={msg.id}
                    dir={sysIsUr ? 'rtl' : 'ltr'}
                    className="flex items-center gap-2 py-1 my-1 select-none"
                  >
                    <div
                      className={`flex-1 h-px ${
                        isDark ? 'bg-slate-700/80' : 'bg-slate-300/80'
                      }`}
                    />
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-semibold border shadow-2xs ${
                        isDark
                          ? 'bg-[#202c33] border-emerald-700/50 text-emerald-300'
                          : 'bg-white/95 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      <Globe className="w-3 h-3 shrink-0" />
                      <span>{bannerText}</span>
                      {msg.systemTimeLabel && (
                        <span className="opacity-65 font-normal">· {msg.systemTimeLabel}</span>
                      )}
                    </div>
                    <div
                      className={`flex-1 h-px ${
                        isDark ? 'bg-slate-700/80' : 'bg-slate-300/80'
                      }`}
                    />
                  </div>
                );
              }

              if (msg.sender === 'user') {
                const userTextIsUr = hasUrduScript(msg.text || '');
                const cleanMsgText = (msg.text || '').trim();
                const isPinned = pinnedQueries.some(
                  p => p.query.toLowerCase() === cleanMsgText.toLowerCase()
                );
                return (
                  <div key={msg.id} className="flex justify-end items-end gap-1.5 group">
                    {cleanMsgText.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => handleTogglePinQuery(cleanMsgText)}
                        title={
                          isPinned
                            ? isUr
                              ? 'پن ہٹائیں'
                              : 'Unpin query'
                            : isUr
                            ? 'پسندیدہ میں پن کریں'
                            : isRoman
                            ? 'Favorite mein Pin karein'
                            : 'Pin favorite query'
                        }
                        aria-label={isPinned ? 'Unpin query' : 'Pin query'}
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                          isPinned
                            ? 'bg-amber-500/20 text-amber-500 opacity-100'
                            : isDark
                            ? 'text-slate-400 hover:bg-white/10 hover:text-amber-400 opacity-65 group-hover:opacity-100'
                            : 'text-slate-400 hover:bg-slate-200/80 hover:text-amber-600 opacity-65 group-hover:opacity-100'
                        }`}
                      >
                        <Pin className={`w-3 h-3 ${isPinned ? 'fill-current' : ''}`} />
                      </button>
                    )}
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

                    {/* Numbered Multi-Account Disambiguation List (Tap or Type Number 1..N) */}
                    {reply.accountChoices && reply.accountChoices.length > 0 && (
                      <div
                        className={`rounded-xl border divide-y overflow-hidden ${
                          isDark
                            ? 'bg-[#111b21] border-slate-700/70 divide-slate-800'
                            : 'bg-slate-50/90 border-slate-200/80 divide-slate-200/70'
                        }`}
                      >
                        {reply.accountChoices.map(choice => {
                          const isWholesaler = choice.accountType === 'wholesaler';
                          const hasBalance = choice.remainingBalance > 0;
                          const roleText = isWholesaler
                            ? replyMode === 'ur'
                              ? 'ہول سیلر'
                              : 'Wholesaler'
                            : replyMode === 'ur'
                            ? 'کسٹمر'
                            : 'Customer';

                          return (
                            <button
                              key={`${choice.accountType}_${choice.index}_${choice.displayName}`}
                              type="button"
                              disabled={isThinking}
                              onClick={() =>
                                sendQuery(
                                  String(choice.index),
                                  undefined,
                                  undefined,
                                  reply.accountChoices,
                                  replyMode
                                )
                              }
                              className={`w-full px-2.5 py-2 flex items-center justify-between gap-2.5 text-start transition-colors cursor-pointer disabled:opacity-50 ${
                                isDark
                                  ? 'hover:bg-white/5 active:bg-white/10'
                                  : 'hover:bg-emerald-50/70 active:bg-emerald-100/60'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 h-5 rounded-full bg-[#008069] text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0">
                                  {choice.index}
                                </span>
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs font-bold leading-snug truncate ${
                                      isDark ? 'text-slate-100' : 'text-slate-900'
                                    }`}
                                  >
                                    {choice.displayName}
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                    <span
                                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                        isWholesaler
                                          ? isDark
                                            ? 'bg-amber-500/15 text-amber-300'
                                            : 'bg-amber-100 text-amber-800'
                                          : isDark
                                          ? 'bg-sky-500/15 text-sky-300'
                                          : 'bg-sky-100 text-sky-800'
                                      }`}
                                    >
                                      {roleText}
                                    </span>
                                    {choice.phone && (
                                      <span
                                        className={`text-[10.5px] font-mono truncate ${
                                          isDark ? 'text-slate-400' : 'text-slate-500'
                                        }`}
                                      >
                                        {choice.phone}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="text-end shrink-0">
                                <div
                                  className={`text-xs font-mono font-bold tabular-nums ${
                                    hasBalance
                                      ? isWholesaler
                                        ? isDark
                                          ? 'text-amber-400'
                                          : 'text-amber-700'
                                        : isDark
                                        ? 'text-rose-400'
                                        : 'text-rose-600'
                                      : isDark
                                      ? 'text-emerald-400'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  Rs. {Math.round(choice.remainingBalance).toLocaleString()}
                                </div>
                                <div
                                  className={`text-[10px] ${
                                    isDark ? 'text-slate-400' : 'text-slate-500'
                                  }`}
                                >
                                  {choice.billsCount}{' '}
                                  {replyMode === 'ur'
                                    ? 'بل'
                                    : choice.billsCount === 1
                                    ? 'bill'
                                    : 'bills'}
                                </div>
                              </div>
                            </button>
                          );
                        })}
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

                    {/* Instant WhatsApp Reminder & Payment Slip Actions */}
                    {reply.whatsappReminder && (
                      <div
                        className={`p-2.5 rounded-xl border space-y-2 ${
                          isDark
                            ? 'bg-emerald-950/30 border-emerald-800/60'
                            : 'bg-emerald-50/75 border-emerald-200/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10.5px] font-bold uppercase tracking-wide ${
                              isDark ? 'text-emerald-300' : 'text-emerald-800'
                            }`}
                          >
                            {replyMode === 'ur'
                              ? 'واٹس ایپ ریمائنڈر / سلپ'
                              : replyMode === 'roman_ur'
                              ? 'WhatsApp Reminder / Slip'
                              : 'WhatsApp Reminder / Slip'}
                          </span>
                        </div>
                        <p
                          className={`text-[11px] leading-relaxed whitespace-pre-line line-clamp-3 ${
                            isDark ? 'text-emerald-100/90' : 'text-emerald-950/90'
                          }`}
                        >
                          {reply.whatsappReminder.messageText}
                        </p>
                        <div className="flex items-center gap-2 flex-wrap pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyReminderText(msg.id, reply.whatsappReminder!.messageText)
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                              copiedReminderMsgId === msg.id
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : isDark
                                ? 'bg-[#111b21] border-slate-700 text-slate-200 hover:border-emerald-500'
                                : 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100/70'
                            }`}
                          >
                            {copiedReminderMsgId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {replyMode === 'ur'
                                    ? 'کاپی ہو گیا!'
                                    : replyMode === 'roman_ur'
                                    ? 'Copy Ho Gaya!'
                                    : 'Copied!'}
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>
                                  {replyMode === 'ur'
                                    ? 'میسج کاپی کریں'
                                    : replyMode === 'roman_ur'
                                    ? 'Message Copy Karein'
                                    : 'Copy Message'}
                                </span>
                              </>
                            )}
                          </button>

                          {reply.whatsappReminder.whatsappUrl && (
                            <a
                              href={reply.whatsappReminder.whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 bg-[#008069] hover:bg-[#075e54] text-white transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>
                                {replyMode === 'ur'
                                  ? 'واٹس ایپ بھیجیں'
                                  : replyMode === 'roman_ur'
                                  ? 'WhatsApp Bhejein'
                                  : 'Send on WhatsApp'}
                              </span>
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Super Admin Interactive Click-by-Click WhatsApp Broadcast Queue + Image Copy */}
                    {reply.broadcastQueue && isVerifiedSuperAdmin && (
                      <SmartAssistantBroadcastCard
                        queue={reply.broadcastQueue}
                        replyMode={replyMode}
                        isDark={isDark}
                      />
                    )}

                    {/* Confirmed Quick Action (Expense / Reminder — Never saves without explicit Confirm tap) */}
                    {reply.pendingAction && (
                      <div
                        className={`p-2.5 rounded-xl border ${
                          isDark
                            ? 'bg-[#111b21] border-slate-700/80'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        {actionStatuses[msg.id] === 'confirmed' ? (
                          <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            <Check className="w-4 h-4 shrink-0" />
                            <span>
                              {replyMode === 'ur'
                                ? 'کامیابی سے محفوظ ہو گیا!'
                                : replyMode === 'roman_ur'
                                ? 'Kamyabi se Save Ho Gaya!'
                                : 'Saved successfully!'}
                            </span>
                          </div>
                        ) : actionStatuses[msg.id] === 'cancelled' ? (
                          <div
                            className={`text-xs font-semibold ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {replyMode === 'ur'
                              ? 'یہ انٹری منسوخ کر دی گئی۔'
                              : replyMode === 'roman_ur'
                              ? 'Entry cancel kar di gayi.'
                              : 'Action cancelled.'}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() =>
                                handleConfirmQuickAction(msg.id, reply.pendingAction!)
                              }
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#008069] hover:bg-[#075e54] text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {replyMode === 'ur'
                                  ? 'تصدیق اور محفوظ کریں'
                                  : replyMode === 'roman_ur'
                                  ? 'Confirm & Save'
                                  : 'Confirm & Save'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelQuickAction(msg.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                isDark
                                  ? 'bg-slate-700/80 hover:bg-slate-700 text-slate-200'
                                  : 'bg-slate-200/80 hover:bg-slate-200 text-slate-700'
                              }`}
                            >
                              {replyMode === 'ur'
                                ? 'منسوخ'
                                : replyMode === 'roman_ur'
                                ? 'Cancel'
                                : 'Cancel'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Frustration Auto-Escalation Prompt (shown when 2+ consecutive questions go unanswered) */}
                    {msg.showFrustrationEscalate &&
                      feedbackStates[msg.id] !== 'sent' &&
                      feedbackStates[msg.id] !== 'down_form' && (
                        <div
                          className={`p-2.5 rounded-xl border space-y-2 ${
                            isDark
                              ? 'bg-amber-950/35 border-amber-700/50 text-amber-100'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <div className="flex items-start gap-2 text-[11.5px] leading-snug">
                            <AlertCircle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                            <span>
                              {replyMode === 'ur'
                                ? 'لگتا ہے میں آپ کا سوال ٹھیک سے سمجھ نہیں پا رہا۔ کیا آپ اپنا مسئلہ سپر ایڈمن کو بھیجنا چاہتے ہیں؟'
                                : replyMode === 'roman_ur'
                                ? 'Lagta hai main aap ka sawal theek se samajh nahi pa raha — kya aap apna masla seedha Super Admin ko bhejna chahte hain?'
                                : 'It looks like I am having trouble answering this — would you like to report this issue directly to the Super Admin?'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFeedbackStates(prev => ({ ...prev, [msg.id]: 'down_form' }))
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer"
                          >
                            {replyMode === 'ur'
                              ? 'مسئلہ سپر ایڈمن کو بھیجیں'
                              : replyMode === 'roman_ur'
                              ? 'Super Admin ko Masla Bhejein'
                              : 'Send Issue to Super Admin'}
                          </button>
                        </div>
                      )}

                    {/* Inline Pain-Point / Not-Helpful Feedback Form */}
                    {feedbackStates[msg.id] === 'down_form' && (
                      <div
                        className={`p-2.5 rounded-xl border space-y-2 ${
                          isDark
                            ? 'bg-[#111b21] border-rose-800/60 text-slate-200'
                            : 'bg-rose-50/70 border-rose-200 text-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-bold">
                          {replyMode === 'ur'
                            ? 'کیا مسئلہ آیا یا آپ کون سا جواب چاہتے تھے؟ (پرائیویٹ نمبرز خودکار چھپا دیے جائیں گے)'
                            : replyMode === 'roman_ur'
                            ? 'Kya masla aya ya kya jawab chahiye tha? (Phone/PIN auto-hide ho jayega)'
                            : 'What went wrong or what answer did you need? (Sensitive info is auto-masked)'}
                        </div>
                        <textarea
                          rows={2}
                          value={feedbackDrafts[msg.id] || ''}
                          onChange={e =>
                            setFeedbackDrafts(prev => ({
                              ...prev,
                              [msg.id]: e.target.value.slice(0, 400)
                            }))
                          }
                          placeholder={
                            replyMode === 'ur'
                              ? 'مثال: بلیوٹوتھ پرنٹر کنیکٹ نہیں ہو رہا یا ایزی لوڈ رپورٹ میں مسئلہ...'
                              : replyMode === 'roman_ur'
                              ? 'Misal: Bluetooth printer connect nahi ho raha ya mujhe X feature chahiye...'
                              : 'Example: Bluetooth printer setup steps or missing report...'
                          }
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none resize-none ${
                            isDark
                              ? 'bg-[#202c33] border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-emerald-500'
                              : 'bg-white border-rose-200 text-slate-800 placeholder:text-slate-400 focus:border-emerald-600'
                          }`}
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={sendingFeedbackMsgId === msg.id}
                            onClick={() => handleSubmitBotFeedback(msg)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#008069] hover:bg-[#075e54] text-white transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {sendingFeedbackMsgId === msg.id
                              ? replyMode === 'ur'
                                ? 'بھیجا جا رہا ہے...'
                                : 'Sending...'
                              : replyMode === 'ur'
                              ? 'سپر ایڈمن کو بھیجیں'
                              : replyMode === 'roman_ur'
                              ? 'Super Admin ko Bhejein'
                              : 'Send to Super Admin'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFeedbackStates(prev => {
                                const next = { ...prev };
                                delete next[msg.id];
                                return next;
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                              isDark
                                ? 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {replyMode === 'ur' ? 'منسوخ' : 'Cancel'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Feedback Sent Confirmation */}
                    {feedbackStates[msg.id] === 'sent' && (
                      <div
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 ${
                          isDark
                            ? 'bg-emerald-950/50 text-emerald-300 border border-emerald-800/50'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {replyMode === 'ur'
                            ? 'شکریہ! آپ کا پیغام سپر ایڈمن کو بھیج دیا گیا ہے تاکہ بوٹ مزید بہتر ہو سکے۔'
                            : replyMode === 'roman_ur'
                            ? 'Shukriya! Aap ka masla Super Admin ko bhej diya gaya hai taake AI Bot mazeed smart ho sake.'
                            : 'Thank you! Your note was sent to the Super Admin to train the AI Bot.'}
                        </span>
                      </div>
                    )}

                    {/* Footer: Verified Timestamp + Voice Speak + Helpful Feedback + Allowlisted Open Screen Button */}
                    {(reply.verifiedLabel || reply.actionView || ttsSupported || !msg.isWelcome) && (
                      <div
                        className={`pt-2 border-t flex items-center justify-between gap-2 flex-wrap ${
                          isDark ? 'border-slate-700/70' : 'border-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10.5px] font-medium ${
                              isDark ? 'text-slate-400' : 'text-slate-400'
                            }`}
                          >
                            {reply.verifiedLabel || 'NH POS AI'}
                          </span>
                          {ttsSupported && (
                            speakingMsgId === msg.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    isSpeechPaused ? resumeVoiceSpeaking() : pauseVoiceSpeaking()
                                  }
                                  title={
                                    isSpeechPaused
                                      ? isUr
                                        ? 'دوبارہ چلائیں (Play)'
                                        : isRoman
                                        ? 'Dobara Play Karein'
                                        : 'Resume audio'
                                      : isUr
                                      ? 'تھوڑی دیر روکیں (Pause)'
                                      : isRoman
                                      ? 'Pause Karein'
                                      : 'Pause audio'
                                  }
                                  aria-label={isSpeechPaused ? 'Play audio' : 'Pause audio'}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                    isSpeechPaused
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      : 'bg-amber-500 hover:bg-amber-600 text-white'
                                  }`}
                                >
                                  {isSpeechPaused ? (
                                    <Play className="w-3 h-3 fill-current" />
                                  ) : (
                                    <Pause className="w-3 h-3 fill-current" />
                                  )}
                                  <span>
                                    {isSpeechPaused
                                      ? isUr
                                        ? 'چلائیں'
                                        : 'Play'
                                      : isUr
                                      ? 'روکیں (پاز)'
                                      : 'Pause'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={stopVoiceSpeaking}
                                  title={isUr ? 'مکمل بند کریں (Stop)' : 'Stop audio'}
                                  aria-label="Stop audio"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
                                >
                                  <Square className="w-2.5 h-2.5 fill-current" />
                                  <span>{isUr ? 'بند' : 'Stop'}</span>
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => speakBotReply(msg.id, reply)}
                                title={
                                  isUr
                                    ? 'سنیں (Voice Reply)'
                                    : isRoman
                                    ? 'Bol kar sunayein'
                                    : 'Read aloud'
                                }
                                aria-label="Read aloud"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                  isDark
                                    ? 'bg-slate-700/70 text-slate-300 hover:text-emerald-300'
                                    : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-[#008069]'
                                }`}
                              >
                                <Volume2 className="w-3 h-3" />
                                <span>
                                  {isUr
                                    ? 'سنیں'
                                    : isRoman
                                    ? 'Sunein'
                                    : 'Listen'}
                                </span>
                              </button>
                            )
                          )}

                          {/* Helpful / Not Helpful Feedback Buttons (non-welcome bot replies) */}
                          {!msg.isWelcome && feedbackStates[msg.id] !== 'sent' && (
                            <div className="inline-flex items-center gap-1">
                              {feedbackStates[msg.id] === 'up' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                  <Check className="w-2.5 h-2.5" />
                                  {replyMode === 'ur' ? 'شکریہ' : 'Shukriya'}
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFeedbackStates(prev => ({ ...prev, [msg.id]: 'up' }))
                                    }
                                    title={
                                      replyMode === 'ur'
                                        ? 'جواب اچھا تھا'
                                        : replyMode === 'roman_ur'
                                        ? 'Jawab sahi tha'
                                        : 'Helpful answer'
                                    }
                                    aria-label="Helpful"
                                    className={`p-1 rounded-full transition-colors cursor-pointer ${
                                      isDark
                                        ? 'text-slate-400 hover:bg-emerald-500/15 hover:text-emerald-400'
                                        : 'text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                                    }`}
                                  >
                                    <ThumbsUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFeedbackStates(prev => {
                                        if (prev[msg.id] === 'down_form') {
                                          const next = { ...prev };
                                          delete next[msg.id];
                                          return next;
                                        }
                                        return { ...prev, [msg.id]: 'down_form' };
                                      })
                                    }
                                    title={
                                      replyMode === 'ur'
                                        ? 'جواب صحیح نہیں / مسئلہ بتائیں'
                                        : replyMode === 'roman_ur'
                                        ? 'Jawab sahi nahi / Masla batayein'
                                        : 'Not helpful / Report issue'
                                    }
                                    aria-label="Not helpful"
                                    className={`p-1 rounded-full transition-colors cursor-pointer ${
                                      feedbackStates[msg.id] === 'down_form'
                                        ? 'bg-rose-500/15 text-rose-500'
                                        : isDark
                                        ? 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-400'
                                        : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                                    }`}
                                  >
                                    <ThumbsDown className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>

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

                {pinnedQueries.map(pin => (
                  <div
                    key={pin.id}
                    className={`inline-flex items-center rounded-full border shrink-0 overflow-hidden ${
                      isDark
                        ? 'bg-amber-950/50 border-amber-500/60 text-amber-200'
                        : 'bg-amber-50 border-amber-300 text-amber-900'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isThinking}
                      onClick={() => sendQuery(pin.query, pin.id)}
                      className="pl-2.5 pr-1.5 py-1.5 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Pin className="w-3 h-3 shrink-0 fill-current" />
                      <span>{pin.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUnpinById(pin.id)}
                      aria-label={`Unpin ${pin.label}`}
                      className={`pr-2 pl-1 py-1.5 cursor-pointer transition-colors ${
                        isDark ? 'hover:text-white' : 'hover:text-rose-600'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}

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

            {/* Live Offline Autocomplete Popup (Accounts, Items & Smart Commands) */}
            {autocompleteSuggestions.length > 0 && (
              <div
                dir={isUr ? 'rtl' : 'ltr'}
                className={`rounded-xl border shadow-lg divide-y overflow-hidden ${
                  isDark
                    ? 'bg-[#202c33] border-slate-700 divide-slate-700/70 text-slate-100'
                    : 'bg-white border-slate-200 divide-slate-100 text-slate-900'
                }`}
              >
                {autocompleteSuggestions.map(sug => (
                  <button
                    key={sug.id}
                    type="button"
                    onClick={() => sendQuery(sug.query)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-white/5' : 'hover:bg-emerald-50/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{sug.label}</div>
                      <div
                        className={`text-[10.5px] truncate ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {sug.sublabel}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                        sug.badgeTone === 'amber'
                          ? isDark
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-amber-100 text-amber-800'
                          : sug.badgeTone === 'sky'
                          ? isDark
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-sky-100 text-sky-800'
                          : sug.badgeTone === 'emerald'
                          ? isDark
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-emerald-100 text-emerald-800'
                          : isDark
                          ? 'bg-slate-700 text-slate-300'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {sug.badge}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Live Voice Control & Permission / Offline Guidance Bars */}
            {(isRequestingMicPerm || isListening) && (
              <div
                className={`mb-2 px-2.5 py-2 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                  isDark
                    ? 'bg-rose-950/50 border-rose-700/60 text-rose-100'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping shrink-0" />
                  <span>
                    {isRequestingMicPerm
                      ? isUr
                        ? 'مائیک کی اجازت چیک ہو رہی ہے — Allow دبائیں...'
                        : isRoman
                        ? 'Mic permission check ho rahi hai — Allow dabayein...'
                        : 'Checking mic permission — tap Allow...'
                      : isUr
                      ? 'سن رہا ہے... جو بولیں گے اردو میں لکھا جائے گا'
                      : isRoman
                      ? 'Sun raha hai — Roman Urdu mein likha jayega'
                      : 'Listening — speak clearly...'}
                  </span>
                  {isListening && (
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                        isDark ? 'bg-rose-500/25 text-rose-200' : 'bg-rose-600/15 text-rose-700'
                      }`}
                    >
                      {Math.floor(voiceSeconds / 60)}:{String(voiceSeconds % 60).padStart(2, '0')}
                    </span>
                  )}
                  {voiceLocalHint && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-bold">
                      Offline
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !voiceAutoSend;
                      setVoiceAutoSend(next);
                      saveVoiceAutoSend(next);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                      voiceAutoSend
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : isDark
                        ? 'bg-slate-800 text-slate-300 border-slate-700'
                        : 'bg-white text-slate-600 border-rose-200'
                    }`}
                    title="Auto-send message when you stop speaking"
                  >
                    {voiceAutoSend ? 'Auto-Send ON' : 'Manual Send'}
                  </button>

                  {isListening && (
                    <button
                      type="button"
                      onClick={() => stopVoiceListening(false)}
                      className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            )}

            {voiceNotice && !isListening && !isRequestingMicPerm && (
              <div
                className={`mb-2 px-3 py-2 rounded-xl border text-[11px] flex flex-col gap-1.5 ${
                  isDark
                    ? 'bg-amber-950/60 border-amber-700/60 text-amber-100'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="leading-snug">{voiceNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setVoiceNotice(null)}
                    className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {voiceNotice.actionKind === 'retry_perm' && (
                    <button
                      type="button"
                      onClick={() => void launchVoiceCapture(undefined, true)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold cursor-pointer"
                    >
                      {isUr ? 'مائیک Allow / دوبارہ کوشش' : 'Allow Mic / Retry'}
                    </button>
                  )}
                  {voiceNotice.actionKind === 'switch_en' && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceNotice(null);
                        void launchVoiceCapture('en-PK');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-bold cursor-pointer"
                    >
                      Try English Voice
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceNotice(null);
                      inputRef.current?.focus();
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer border ${
                      isDark
                        ? 'bg-slate-800 text-slate-200 border-slate-700'
                        : 'bg-white text-slate-700 border-amber-300'
                    }`}
                  >
                    {isUr ? 'کی بورڈ مائیک کھولیں' : 'Open Keyboard Mic'}
                  </button>
                </div>
              </div>
            )}

            {/* Auto-Expanding Multiline Input Form with Voice Mic Button & 1-Tap Clear */}
            <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
              <div className="relative flex-1 min-w-0">
                <textarea
                  ref={inputRef}
                  rows={1}
                  maxLength={600}
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendQuery(inputValue);
                    }
                  }}
                  dir={isUr || hasUrduScript(inputValue) ? 'rtl' : 'ltr'}
                  placeholder={
                    isListening
                      ? isUr
                        ? 'سن رہا ہے... اب بولیں'
                        : isRoman
                        ? 'Sun raha hai... ab bolein'
                        : 'Listening... speak now'
                      : isUr
                      ? 'خلاصہ، ادھار، موازنہ، ریٹ یا خرچہ/ریمائنڈر پوچھیں...'
                      : isRoman
                      ? 'Poochein: aaj ka khulasa, Ali Raza, 500 bijli kharcha add...'
                      : 'Ask briefing, customer/wholesaler, item margin, add expense...'
                  }
                  className={`w-full block resize-none py-2.5 rounded-xl text-sm leading-snug border focus:outline-none transition-colors ${
                    inputValue.length > 0
                      ? isUr || hasUrduScript(inputValue)
                        ? 'pr-3.5 pl-9'
                        : 'pl-3.5 pr-9'
                      : 'px-3.5'
                  } ${
                    isListening
                      ? 'border-rose-500 ring-2 ring-rose-500/20'
                      : ''
                  } ${
                    isDark
                      ? 'bg-[#2a3942] border-slate-700 text-white placeholder:text-slate-400 focus:border-emerald-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15'
                  }`}
                />
                {inputValue.length > 0 && !isThinking && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isListening) {
                        stopVoiceListening(true);
                      } else {
                        voiceBasePrefixRef.current = '';
                      }
                      setInputValue('');
                      inputRef.current?.focus();
                    }}
                    title={isUr ? 'لکھا ہوا صاف کریں' : 'Clear text'}
                    aria-label={isUr ? 'لکھا ہوا صاف کریں' : 'Clear text'}
                    className={`absolute bottom-2 ${
                      isUr || hasUrduScript(inputValue) ? 'left-2' : 'right-2'
                    } w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:text-white hover:bg-slate-700'
                        : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={isThinking || isRequestingMicPerm}
                onClick={handleToggleVoiceInput}
                title={
                  isListening
                    ? isUr
                      ? 'مائیک بند کریں'
                      : 'Stop voice input'
                    : isUr
                    ? 'بول کر سوال پوچھیں'
                    : isRoman
                    ? 'Bol kar sawal poochein (Mic)'
                    : 'Speak your question'
                }
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer border disabled:opacity-50 ${
                  isListening
                    ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
                    : isRequestingMicPerm
                    ? 'bg-amber-500 border-amber-500 text-white animate-pulse'
                    : isDark
                    ? 'bg-[#2a3942] border-slate-700 text-slate-200 hover:border-emerald-500 hover:text-emerald-400'
                    : 'bg-white border-slate-300 text-slate-600 hover:border-[#008069] hover:text-[#008069]'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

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
                  <SendHorizontal className="w-4 h-4" />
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
