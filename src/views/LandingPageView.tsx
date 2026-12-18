/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Bot,
  Building2,
  Check,
  Copy,
  Database,
  Download,
  Home,
  Lock,
  MessageCircle,
  Phone,
  Play,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tags,
  Trash2,
  TrendingUp,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Wine,
  X
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import {
  superAdminService,
  DEFAULT_PACKAGE_POLICIES
} from '../superadmin/superAdminService';
import { ShopPackageType } from '../superadmin/types';
import { PWAInstallGuideModal } from '../components/PWAInstallGuideModal';
import heroRetailImg from '../assets/images/hero_nhpos_retail_counter_1796097080090.jpg';
import vaultCloudImg from '../assets/images/feature_cloud_drive_vault_1796097095776.jpg';
import teamWorkflowImg from '../assets/images/feature_team_pos_workflow_1796097096952.jpg';

const HERO_IMG_PATH = heroRetailImg;
const VAULT_IMG_PATH = vaultCloudImg;
const TEAM_IMG_PATH = teamWorkflowImg;

const OWNER_NAME = 'Jam Imtiaz Ali';

const CONTACT_DISPLAY = '+92 334 6800959';
const CONTACT_RAW = '+923346800959';
const CONTACT_WA_INTL = '923346800959';

const CONTACT_DISPLAY_2 = '+92 300 1516637';
const CONTACT_RAW_2 = '+923001516637';
const CONTACT_WA_INTL_2 = '923001516637';

export interface LandingPageViewProps {
  onOpenAuth: (tab?: 'login' | 'signup' | 'staff_login' | 'demo_store') => void;
}

/** Official multi-color Google Drive brand icon SVG */
const GoogleDriveLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 87.3 78"
    className={className}
    role="img"
    aria-label="Google Drive"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
      fill="#0066da"
    />
    <path
      d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
      fill="#00ac47"
    />
    <path
      d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
      fill="#ea4335"
    />
    <path
      d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
      fill="#00832d"
    />
    <path
      d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
      fill="#2684fc"
    />
    <path
      d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
      fill="#ffba00"
    />
  </svg>
);

/** Matching NH Smart Bot Robot Avatar SVG for Landing Page launcher */
const LandingRobotAvatarSvg: React.FC<{ className?: string }> = ({
  className = 'w-8 h-8'
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <line x1="20" y1="6.5" x2="20" y2="11" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="20" cy="5" r="2.2" fill="currentColor" />
    <rect x="4.5" y="18.5" width="3" height="7" rx="1.5" fill="currentColor" />
    <rect x="32.5" y="18.5" width="3" height="7" rx="1.5" fill="currentColor" />
    <rect x="8.5" y="11" width="23" height="20" rx="6.5" fill="currentColor" />
    <circle cx="15.5" cy="20.5" r="2.4" fill="#065f46" />
    <circle cx="24.5" cy="20.5" r="2.4" fill="#065f46" />
    <path
      d="M16.5 26C17.6 27.1 18.8 27.6 20 27.6C21.2 27.6 22.4 27.1 23.5 26"
      stroke="#065f46"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

interface SidebarModuleShowcaseItem {
  id: string;
  index: string;
  category: 'cash_billing' | 'ledgers_stock' | 'cloud_team';
  title: string;
  urduTitle: string;
  summary: string;
  highlights: string[];
  icon: 'google_drive' | React.ComponentType<{ className?: string }>;
  iconColor: string;
  iconBg: string;
}

const SIDEBAR_MODULES: SidebarModuleShowcaseItem[] = [
  {
    id: 'dashboard',
    index: '01',
    category: 'cash_billing',
    title: 'Dashboard & Live Overview',
    urduTitle: 'ڈیش بورڈ اور فوری رپورٹ',
    summary:
      'Real-time summary of daily cash in hand, total sales, customer recoveries, wholesaler payables, and quick-access shortcuts.',
    highlights: ['Live opening & closing totals', 'Instant shift status', 'Fast navigation to all modules'],
    icon: Home,
    iconColor: 'text-emerald-700',
    iconBg: 'bg-emerald-50 border-emerald-200/80'
  },
  {
    id: 'daily_cash',
    index: '02',
    category: 'cash_billing',
    title: 'Daily Cash Book (Roznamcha)',
    urduTitle: 'ڈیلی کیش بُک (روزنامچہ)',
    summary:
      'Complete IN/OUT cash register with opening cash, multi-shift closing counts, edit history tracking, reminders, and WhatsApp statement sharing.',
    highlights: ['Shift closing reconciliation', 'Edit & history logs per entry', 'One-tap WhatsApp summary'],
    icon: Wallet,
    iconColor: 'text-emerald-800',
    iconBg: 'bg-emerald-50 border-emerald-200/80'
  },
  {
    id: 'back_cash',
    index: '03',
    category: 'cash_billing',
    title: 'Back Cash Manager',
    urduTitle: 'بیک کیش مینیجر',
    summary:
      'Dedicated vault and back-office cash ledger to separate owner reserves, safe deposits, and wholesale transfers from counter cash.',
    highlights: ['Separate owner safe balance', 'Transfer link with daily cash', 'Transaction-level reminders'],
    icon: Building2,
    iconColor: 'text-slate-700',
    iconBg: 'bg-slate-100 border-slate-200'
  },
  {
    id: 'easyload',
    index: '04',
    category: 'cash_billing',
    title: 'Easy Load & Mobile Ledger',
    urduTitle: 'ایزی لوڈ اور موبائل کھاتہ',
    summary:
      'Track Jazz, Telenor, Zong, Ufone load stocks, JazzCash / Easypaisa floats, daily commission earnings, and net closing.',
    highlights: ['Multi-network balance register', 'Commission & profit tracking', 'Daily opening/closing check'],
    icon: Smartphone,
    iconColor: 'text-sky-700',
    iconBg: 'bg-sky-50 border-sky-200/80'
  },
  {
    id: 'pos',
    index: '05',
    category: 'cash_billing',
    title: 'New Sale (POS Counter)',
    urduTitle: 'پوائنٹ آف سیل (بلنگ کاؤنٹر)',
    summary:
      'Fast counter billing with instant item search, quantity & discount controls, cash or credit checkout, and receipt generation.',
    highlights: ['Rapid item billing', 'Auto-posts to Cash or Customer Khata', 'Thermal & A4 receipt ready'],
    icon: ShoppingCart,
    iconColor: 'text-emerald-700',
    iconBg: 'bg-emerald-50 border-emerald-200/80'
  },
  {
    id: 'customer',
    index: '06',
    category: 'ledgers_stock',
    title: 'Customer Ledger (Khata)',
    urduTitle: 'گاہک کھاتہ اور وصولی',
    summary:
      'Manage credit customers, itemized bills, partial payments, recovery reminders, and printable/WhatsApp account statements.',
    highlights: ['Live remaining balance', 'Itemized bill history', 'Attach recovery reminders'],
    icon: Users,
    iconColor: 'text-indigo-700',
    iconBg: 'bg-indigo-50 border-indigo-200/80'
  },
  {
    id: 'wholesaler',
    index: '07',
    category: 'ledgers_stock',
    title: 'Wholesaler Ledger',
    urduTitle: 'ہول سیلر اور سپلائر کھاتہ',
    summary:
      'Record distributor invoices, cash or back-cash payments, return adjustments, and remaining supplier payables accurately.',
    highlights: ['Supplier payable tracking', 'Direct payment deduction from cash', 'Complete invoice audit trail'],
    icon: Truck,
    iconColor: 'text-amber-700',
    iconBg: 'bg-amber-50 border-amber-200/80'
  },
  {
    id: 'bottle_stock',
    index: '08',
    category: 'ledgers_stock',
    title: 'Bottle Stock & Empties',
    urduTitle: 'بوتل اسٹاک اور کریٹ حساب',
    summary:
      'Specialized inventory manager for beverage crates, empty bottles issued to customers, and supplier crate returns.',
    highlights: ['Full & empty crate counts', 'Company-wise stock tracking', 'Zero lost empties'],
    icon: Wine,
    iconColor: 'text-teal-700',
    iconBg: 'bg-teal-50 border-teal-200/80'
  },
  {
    id: 'items_price',
    index: '09',
    category: 'ledgers_stock',
    title: 'Items Price List',
    urduTitle: 'آئٹمز ریٹ لسٹ',
    summary:
      'Central catalog storing purchase rates, retail sale prices, profit margins, and quick lookup for staff at the counter.',
    highlights: ['Instant price lookup', 'Cost vs. retail rate control', 'Feeds POS counter directly'],
    icon: Tags,
    iconColor: 'text-orange-700',
    iconBg: 'bg-orange-50 border-orange-200/80'
  },
  {
    id: 'monthly_summary',
    index: '10',
    category: 'ledgers_stock',
    title: 'Monthly Cash & Trends',
    urduTitle: 'ماہانہ رپورٹ اور خلاصہ',
    summary:
      'Visual monthly profit, inflow/outflow comparisons, category expense analysis, and long-term store performance insights.',
    highlights: ['Month-over-month charts', 'Net cashflow breakdown', 'Owner decision reports'],
    icon: TrendingUp,
    iconColor: 'text-emerald-700',
    iconBg: 'bg-emerald-50 border-emerald-200/80'
  },
  {
    id: 'google_drive_vault',
    index: '11',
    category: 'cloud_team',
    title: 'Google Drive Receipt Vault',
    urduTitle: 'گوگل ڈرائیو رسید والٹ',
    summary:
      'Save supplier bills, payment screenshots, and receipts directly inside your own isolated Google Drive folder — inspect staff uploads anytime.',
    highlights: ['Isolated Google Drive OAuth', 'Direct backup in owner Gmail Drive', 'Filter uploads by staff member'],
    icon: 'google_drive',
    iconColor: 'text-slate-900',
    iconBg: 'bg-white border-slate-200'
  },
  {
    id: 'reminders',
    index: '12',
    category: 'cloud_team',
    title: 'Smart Reminders & Push Alerts',
    urduTitle: 'اسمارٹ ریمائنڈر اور نوٹیفکیشن',
    summary:
      'Set scheduled or instant reminders for Recovery, Expired, Damaged, Returned, Broken, Low/Over Order — target specific staff, Admin, or everyone with Complete/Incomplete remarks.',
    highlights: ['Attach to any transaction', 'Header bell & push alert popup', 'Complete / Incomplete remarks reply'],
    icon: Bell,
    iconColor: 'text-amber-700',
    iconBg: 'bg-amber-50 border-amber-200/80'
  },
  {
    id: 'staff_management',
    index: '13',
    category: 'cloud_team',
    title: 'Staff & Multi-User Accounts',
    urduTitle: 'اسٹاف اور یوزر مینجمنٹ',
    summary:
      'Create dedicated Staff IDs (Manager, Cashier, Salesman) with isolated logins so every bill and cash entry records who made it.',
    highlights: ['Role-based staff accounts', 'Individual login passwords', 'Full accountability per shift'],
    icon: UserCheck,
    iconColor: 'text-blue-700',
    iconBg: 'bg-blue-50 border-blue-200/80'
  },
  {
    id: 'permissions',
    index: '14',
    category: 'cloud_team',
    title: 'Permissions (Lock / Unlock)',
    urduTitle: 'پرمیشن کنٹرول (لاک / ان لاک)',
    summary:
      'Shop Admin controls exactly which sidebar modules and which Add, Edit, or Delete actions each role or individual staff member can use.',
    highlights: ['Per-module Lock/Unlock switch', 'Control Add / Edit / Delete rights', 'Live cloud sync to staff devices'],
    icon: Lock,
    iconColor: 'text-rose-700',
    iconBg: 'bg-rose-50 border-rose-200/80'
  },
  {
    id: 'deleted_history',
    index: '15',
    category: 'cloud_team',
    title: 'Deleted Logs, Backup & SQL Import',
    urduTitle: 'ڈیلیٹڈ ہسٹری اور کلاؤڈ بیک اپ',
    summary:
      'Every deleted or edited transaction is preserved with timestamps and actor logs, paired with JSON/SQL backup and offline-first auto cloud sync.',
    highlights: ['Forensic edit & trash history', 'JSON backup & SQL data import', 'Offline-first auto sync timer'],
    icon: Trash2,
    iconColor: 'text-slate-700',
    iconBg: 'bg-slate-100 border-slate-200'
  },
  {
    id: 'ai_smart_bot',
    index: '16',
    category: 'cloud_team',
    title: 'AI Smart Bot & Bilingual User Guide',
    urduTitle: 'AI سمارٹ بوٹ اور مکمل یوزر گائیڈ',
    summary:
      'Built-in offline & online AI Assistant in English and Urdu that answers live sales, khata, EasyLoad, and stock questions from your local shop records and explains every module with practical examples.',
    highlights: [
      'Works offline & online from shop records',
      'Instant English & Urdu step-by-step guide',
      'Zero-Trust security & staff role lock'
    ],
    icon: Bot,
    iconColor: 'text-emerald-700',
    iconBg: 'bg-emerald-50 border-emerald-200/80'
  }
];

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}

const SafeShowcaseImage: React.FC<SafeImageProps> = ({ src, alt, className = '', fallbackTitle }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-600 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ShieldCheck className="w-10 h-10 text-emerald-700 mb-2" />
        <span className="text-sm font-semibold text-slate-800">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const LandingPageView: React.FC<LandingPageViewProps> = ({ onOpenAuth }) => {
  const { loginDemoStore, isAppInstalled, installApp } = usePOS();
  const [moduleConfig, setModuleConfig] = useState(() => superAdminService.getModuleControlConfig());
  const [activeCategory, setActiveCategory] = useState<'all' | 'cash_billing' | 'ledgers_stock' | 'cloud_team'>('all');
  const [matrixFilter, setMatrixFilter] = useState<'all' | 'free_only' | 'paid_extras'>('all');
  const [copiedPhone, setCopiedPhone] = useState<'primary' | 'secondary' | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [isLaunchingDemo, setIsLaunchingDemo] = useState(false);
  const [highlightAiBotCard, setHighlightAiBotCard] = useState(false);
  const [isPwaBannerDismissed, setIsPwaBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('taj_pwa_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  const handleJumpToAiBotShowcase = () => {
    const target = document.getElementById('ai-smart-bot-showcase');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightAiBotCard(true);
      window.setTimeout(() => setHighlightAiBotCard(false), 1800);
    }
  };

  // Interactive Inquiry / Activation Form State
  const [leadShopName, setLeadShopName] = useState('');
  const [leadOwnerName, setLeadOwnerName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadPlan, setLeadPlan] = useState<'free' | 'trial' | 'basic' | 'pro'>('basic');
  const [leadNote, setLeadNote] = useState('');
  const [leadError, setLeadError] = useState('');
  const [leadSubmittedUrls, setLeadSubmittedUrls] = useState<{
    primary: string;
    secondary: string;
  } | null>(null);

  useEffect(() => {
    return superAdminService.subscribeModuleControlFromCloud(cfg => {
      setModuleConfig(cfg);
    });
  }, []);

  useEffect(() => {
    const onBannerDismissed = () => setIsPwaBannerDismissed(true);
    window.addEventListener('taj_pwa_banner_dismissed', onBannerDismissed);
    return () => window.removeEventListener('taj_pwa_banner_dismissed', onBannerDismissed);
  }, []);

  const filteredModules = useMemo(() => {
    if (activeCategory === 'all') return SIDEBAR_MODULES;
    return SIDEBAR_MODULES.filter(m => m.category === activeCategory);
  }, [activeCategory]);

  // Live Package Tier Details (synced with Super Admin settings)
  const packageCards = useMemo(() => {
    const tiers: ShopPackageType[] = ['free', 'basic', 'pro'];
    return tiers.map(tier => {
      const def = moduleConfig.packageDefaults?.[tier] || DEFAULT_PACKAGE_POLICIES[tier];
      const fallbackPrice = tier === 'pro' ? 1000 : tier === 'basic' ? 500 : 0;
      const fallbackStaff = tier === 'pro' ? 20 : tier === 'basic' ? 5 : 0;
      const origPrice = typeof def.originalPricePkr === 'number' ? def.originalPricePkr : fallbackPrice;
      const offerActive = Boolean(def.isSpecialOfferActive);
      const offerPrice =
        typeof def.specialOfferPricePkr === 'number' ? def.specialOfferPricePkr : origPrice;
      const hasDiscount = offerActive && origPrice > 0 && offerPrice < origPrice;
      const discountPct = hasDiscount
        ? Math.max(1, Math.min(99, Math.round(((origPrice - offerPrice) / origPrice) * 100)))
        : 0;
      const effectivePrice = hasDiscount ? offerPrice : origPrice;
      const maxStaff = typeof def.maxStaffUsers === 'number' ? def.maxStaffUsers : fallbackStaff;
      const breakdown = superAdminService.getPackagePermissionsBreakdown(tier, undefined, false);
      const unlockedCount = breakdown.filter(row => row.unlocked).length;
      const driveBreakdownRow = breakdown.find(row => row.id === 'google_drive_vault');
      const allowDriveVault = Boolean(driveBreakdownRow?.unlocked);

      return {
        tier,
        label: def.label || DEFAULT_PACKAGE_POLICIES[tier].label,
        urduLabel: def.urduLabel || DEFAULT_PACKAGE_POLICIES[tier].urduLabel,
        origPrice,
        effectivePrice,
        hasDiscount,
        discountPct,
        offerLabel: def.specialOfferLabel || 'Special Offer',
        autoSyncMinutes: def.autoSyncIntervalMinutes,
        dailyBypassLimit: def.dailyManualBypassLimit,
        maxStaff,
        allowDriveVault,
        breakdown,
        unlockedCount,
        totalPermissions: breakdown.length
      };
    });
  }, [moduleConfig]);

  // Complete Permission Matrix Rows — 100% live 1-to-1 mirror of Super Admin's Package Module checkboxes
  const permissionMatrixRows = useMemo(() => {
    const freeMap = new Map(packageCards[0].breakdown.map(r => [r.id, r.unlocked]));
    const basicMap = new Map(packageCards[1].breakdown.map(r => [r.id, r.unlocked]));
    const proMap = new Map(packageCards[2].breakdown.map(r => [r.id, r.unlocked]));

    const moduleRows = packageCards[2].breakdown.map(row => ({
      id: row.id,
      label: row.label,
      urduLabel: row.urduLabel,
      isDrive: row.id === 'google_drive_vault',
      free: Boolean(freeMap.get(row.id)),
      basic: Boolean(basicMap.get(row.id)),
      pro: Boolean(proMap.get(row.id))
    }));

    if (matrixFilter === 'free_only') {
      return moduleRows.filter(r => r.free);
    }
    if (matrixFilter === 'paid_extras') {
      return moduleRows.filter(r => !r.free && (r.basic || r.pro));
    }
    return moduleRows;
  }, [packageCards, matrixFilter]);

  const handleCopyPhone = async (which: 'primary' | 'secondary' = 'primary') => {
    const rawNumber = which === 'secondary' ? CONTACT_RAW_2 : CONTACT_RAW;
    try {
      await navigator.clipboard.writeText(rawNumber);
      setCopiedPhone(which);
      setTimeout(() => setCopiedPhone(prev => (prev === which ? null : prev)), 2200);
    } catch {
      setCopiedPhone(which);
      setTimeout(() => setCopiedPhone(prev => (prev === which ? null : prev)), 2200);
    }
  };

  const handleStartDemo = async () => {
    if (isLaunchingDemo) return;
    setIsLaunchingDemo(true);
    try {
      await loginDemoStore();
    } finally {
      setIsLaunchingDemo(false);
    }
  };

  const buildWhatsAppLink = (customMessage: string, waIntl: string = CONTACT_WA_INTL) =>
    `https://wa.me/${waIntl}?text=${encodeURIComponent(customMessage)}`;

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError('');
    setLeadSubmittedUrls(null);

    const cleanShop = leadShopName.trim();
    const cleanOwner = leadOwnerName.trim();
    const cleanPhone = leadPhone.replace(/[^0-9+]/g, '');

    if (cleanShop.length < 2) {
      setLeadError('Please enter your shop name.');
      return;
    }
    if (cleanOwner.length < 2) {
      setLeadError('Please enter the owner or admin name.');
      return;
    }
    if (cleanPhone.length < 10) {
      setLeadError('Please enter a valid 11-digit mobile or WhatsApp number.');
      return;
    }

    const planNames: Record<typeof leadPlan, string> = {
      free: 'Free Plan',
      trial: '7-Day Free Trial',
      basic: 'Basic Package',
      pro: 'Pro Package'
    };

    const msgLines = [
      `Hi NH POS Team, I need to activate the ${planNames[leadPlan]} on NH POS Shop for my business.`,
      `Shop Name: ${cleanShop}`,
      `Owner Name: ${cleanOwner}`,
      `Contact Number: ${cleanPhone}`,
      `Requested Package: ${planNames[leadPlan]}`,
      ...(leadNote.trim() ? [`Details: ${leadNote.trim()}`] : [])
    ];
    const messageText = msgLines.join('\n');
    setLeadSubmittedUrls({
      primary: buildWhatsAppLink(messageText, CONTACT_WA_INTL),
      secondary: buildWhatsAppLink(messageText, CONTACT_WA_INTL_2)
    });
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F8FAFC] text-slate-900 font-landing antialiased selection:bg-[#1E5631] selection:text-white">
      {/* =================================================================== */}
      {/* TOP BAR CONTRACT: Exact 3 Zones separated by gap-8                  */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-2.5 text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap min-w-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E5631] rounded-md"
          >
            <img
              src="icon-192.png"
              alt="NH POS Shop"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-contain shrink-0"
            />
            <span className="truncate">NH POS Shop</span>
          </a>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#modules"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Modules
            </a>
            <a
              href="#permissions"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Permissions
            </a>
            <a
              href="#packages"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Packages
            </a>
            <a
              href="#contact"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E5631] hover:bg-[#164225] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E5631]"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="w-full max-w-full overflow-x-clip">
        {/* ================================================================= */}
        {/* 1. HERO SECTION: Split 2-Column Proposition + Dominant 16:9 Photo */}
        {/* ================================================================= */}
        <section className="bg-white border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-16 lg:pb-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              {/* Left Copy & Conversion Anchor */}
              <div className="lg:col-span-6 min-w-0 flex flex-col justify-center space-y-6">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#1E5631]">
                  <span>NH POS Shop</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>Karyana POS &amp; Inventory</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>JazzCash Send &amp; Receive</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>Jazz, Zong, Ufone &amp; Telenor Load</span>
                </div>

                <h1
                  className="font-extrabold text-slate-950 tracking-tight leading-[1.08] text-balance break-words"
                  style={{ fontSize: 'clamp(1.75rem, 4.2vw, 3.5rem)' }}
                >
                  NH POS: Free Karyana POS, JazzCash &amp; Mobile Load Software App
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  NH POS Shop is a free offline-ready POS and inventory management software app built for Karyana stores, JazzCash sending &amp; receiving shops, and Jazz, Zong, Ufone &amp; Telenor EasyLoad registers — with daily cash book, customer &amp; wholesaler khata, stock control, built-in AI Smart Bot (English &amp; Urdu), and Google Drive receipt backup.
                </p>

                <p className="text-sm sm:text-base text-slate-700 font-urdu leading-loose max-w-xl" dir="rtl">
                  کریانہ اسٹور، جیز کیش سینڈنگ و ریسیونگ اور جیز، زونگ، یوفون، ٹیلی نار ایزی لوڈ دکانداروں کے لیے مکمل فری پی او ایس، انوینٹری، روزنامچہ، بیک کیش، کسٹمر و ہول سیلر کھاتہ، بلٹ ان AI سمارٹ بوٹ (انگلش و اردو) اور گوگل ڈرائیو رسید بیک اپ سافٹ ویئر۔
                </p>

                {/* Primary CTA + Clean Secondary Links */}
                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="px-5 sm:px-6 py-3.5 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg transition-colors duration-150 inline-flex items-center justify-center gap-2 text-center max-w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E5631]"
                  >
                    <span>Create Free Shop Account</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={handleStartDemo}
                    disabled={isLaunchingDemo}
                    className="px-4 sm:px-5 py-3.5 bg-slate-100 hover:bg-slate-200/80 text-slate-900 border border-slate-300 text-sm font-semibold rounded-lg transition-colors duration-150 inline-flex items-center justify-center gap-2 text-center max-w-full cursor-pointer disabled:opacity-60"
                  >
                    <Play className="w-4 h-4 text-[#1E5631] shrink-0" />
                    <span>{isLaunchingDemo ? 'Opening Demo...' : 'Try Live Demo'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenAuth('staff_login')}
                    className="px-4 py-3.5 text-slate-700 hover:text-slate-950 text-sm font-semibold hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Staff Login
                  </button>
                </div>

                {/* Direct Contact Line + Optional PWA Install Action */}
                <div className="pt-2 flex flex-wrap items-start sm:items-center gap-x-4 gap-y-2 text-xs text-slate-600 border-t border-slate-200/80">
                  <div className="inline-flex items-start sm:items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-[#1E5631] shrink-0 mt-0.5 sm:mt-0" />
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-2.5 gap-y-0.5">
                      <span className="font-semibold text-slate-800 whitespace-nowrap">WhatsApp Support:</span>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-x-2 gap-y-0.5">
                        <a
                          href={buildWhatsAppLink(
                            'Hi NH POS Team, I need details about NH POS Shop packages, 7-Day Free Trial, and package activation.',
                            CONTACT_WA_INTL
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-landing-mono font-bold text-slate-950 hover:text-[#1E5631] transition-colors whitespace-nowrap"
                        >
                          {CONTACT_DISPLAY}
                        </a>
                        <span className="hidden sm:inline text-slate-300">|</span>
                        <a
                          href={buildWhatsAppLink(
                            'Hi NH POS Team, I need details about NH POS Shop packages, 7-Day Free Trial, and package activation.',
                            CONTACT_WA_INTL_2
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-landing-mono font-bold text-slate-950 hover:text-[#1E5631] transition-colors whitespace-nowrap"
                        >
                          {CONTACT_DISPLAY_2}
                        </a>
                      </div>
                    </div>
                  </div>
                  {!isAppInstalled && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await installApp();
                        if (!ok) setShowInstallGuide(true);
                      }}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#1E5631] hover:underline underline-offset-4 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Install Mobile / PC App</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right Focal Visual Carrier (16:9 Editorial Counter Photograph) */}
              <div className="lg:col-span-6 min-w-0 flex">
                <div className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 relative min-h-[260px] sm:min-h-[340px]">
                  <SafeShowcaseImage
                    src={HERO_IMG_PATH}
                    alt="Modern retail shop counter running NH POS Shop tablet billing and cash register"
                    fallbackTitle="NH POS Shop — Cloud Retail Counter"
                    className="w-full h-full object-cover lg:h-full"
                  />
                  {/* Measured Bottom Contrast Scrim with Quiet Key Facts */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-5 sm:p-6 text-white">
                    <p className="text-xs font-medium text-slate-200">
                      Built for Karyana, Mobile &amp; Wholesale Retailers across Pakistan
                    </p>
                    <p className="text-sm sm:text-base font-bold text-white mt-0.5">
                      Offline-First Counter Speed · Live Cloud Sync · Direct Google Drive Archiving
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column Quantitative Proof Strip Below Hero Split */}
            <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8">
              <div className="space-y-1 min-w-0">
                <p className="text-base sm:text-2xl lg:text-3xl font-extrabold text-slate-950 font-landing-mono break-words">
                  16 Modules
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  Cash Book, Khata, POS, EasyLoad, Reports &amp; AI Smart Bot unified
                </p>
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-base sm:text-2xl lg:text-3xl font-extrabold text-slate-950 font-landing-mono break-words">
                  Up to 20 Staff
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  Role-based accounts with per-module Lock &amp; Unlock control
                </p>
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-base sm:text-2xl lg:text-3xl font-extrabold text-slate-950 font-landing-mono break-words">
                  100% Own Drive
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  Receipts &amp; bill images stored directly in your Google Drive
                </p>
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-base sm:text-2xl lg:text-3xl font-extrabold text-slate-950 font-landing-mono break-words">
                  Trial + 1–24M
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  Flexible Free, Trial, Basic &amp; Pro subscription validity
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 2. ALL SIDEBAR MODULES & CAPABILITIES (Bento + Complete 15 Grid)  */}
        {/* ================================================================= */}
        <section id="modules" className="py-16 lg:py-20 bg-[#F8FAFC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            {/* Section Header */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl space-y-2.5 min-w-0">
                <p className="text-xs font-semibold text-[#1E5631]">
                  Complete Sidebar Suite · All 16 Built-In Modules + AI Bot
                </p>
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-950 tracking-tight text-balance">
                  Every Register, Ledger &amp; Control Your Shop Needs
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Explore every operational module included inside the NH POS Shop sidebar — designed for fast daily counter entries, zero calculation mistakes, and complete owner visibility.
                </p>
              </div>

              {/* Interactive Category Filter Control (Functional Segmented Buttons) */}
              <div
                role="tablist"
                aria-label="Filter modules by category"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg self-start lg:self-auto max-w-full"
              >
                {[
                  { id: 'all', label: 'All 16 Modules' },
                  { id: 'cash_billing', label: 'Cash & Billing' },
                  { id: 'ledgers_stock', label: 'Ledgers & Stock' },
                  { id: 'cloud_team', label: 'Cloud & Team' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeCategory === tab.id}
                    onClick={() =>
                      setActiveCategory(
                        tab.id as 'all' | 'cash_billing' | 'ledgers_stock' | 'cloud_team'
                      )
                    }
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeCategory === tab.id
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Asymmetric 2-Column Marquee Spotlight (Google Drive Receipt Vault + Team Permissions & Reminders) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Marquee 1: Google Drive Receipt Vault (7 cols) */}
              <article className="lg:col-span-7 min-w-0 bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
                <div className="sm:col-span-6 min-w-0 p-6 sm:p-7 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                        <GoogleDriveLogo className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-500">Cloud Storage Integration</p>
                        <h3 className="text-lg font-bold text-slate-950 leading-snug">
                          Google Drive Receipt Vault
                        </h3>
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Connect your Gmail strictly for Drive backup without affecting your POS login. Every supplier bill, JazzCash/Easypaisa screenshot, and staff receipt uploads straight into your private Google Drive vault folder.
                    </p>
                    <ul className="space-y-2 text-xs font-medium text-slate-700 pt-1">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#1E5631] shrink-0" />
                        <span>Separate isolated Google Drive login &amp; account switch</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#1E5631] shrink-0" />
                        <span>Shop Admin inspects every staff member&apos;s uploaded bills</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#1E5631] shrink-0" />
                        <span>Real-time Drive storage quota meter &amp; instant folder sync</span>
                      </li>
                    </ul>
                  </div>
                  <p className="text-xs text-slate-500 font-urdu" dir="rtl">
                    اپنے سپلائر بلز اور ادائیگی کے اسکرین شاٹس محفوظ طریقے سے اپنی گوگل ڈرائیو میں رکھیں۔
                  </p>
                </div>
                <div className="sm:col-span-6 min-w-0 min-h-[220px] bg-slate-100">
                  <SafeShowcaseImage
                    src={VAULT_IMG_PATH}
                    alt="Google Drive receipt vault archiving retail bills and cash book reports"
                    fallbackTitle="Google Drive Receipt Vault"
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>

              {/* Marquee 2: Team Governance, Permissions & Smart Reminders (5 cols) */}
              <article className="lg:col-span-5 min-w-0 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="h-44 sm:h-48 bg-slate-100 shrink-0">
                  <SafeShowcaseImage
                    src={TEAM_IMG_PATH}
                    alt="Shop owner managing staff permissions, reminders, and cash reports"
                    fallbackTitle="Staff Permissions & Smart Reminders"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4 min-w-0">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-500">
                      Team Accountability · Push Alerts
                    </p>
                    <h3 className="text-lg font-bold text-slate-950">
                      Permission Control &amp; Smart Reminders
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Lock or unlock any sidebar screen or Edit/Delete button per staff user, and send scheduled or instant reminders with header bell alerts and Complete/Incomplete remarks.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
                    <span>Manager · Cashier · Salesman</span>
                    <a
                      href="#permissions"
                      className="font-semibold text-[#1E5631] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                    >
                      View Permission Matrix
                    </a>
                  </div>
                </div>
              </article>
            </div>

            {/* Marquee 3: Built-in Offline AI Smart Bot & Bilingual User Guide */}
            <article
              id="ai-smart-bot-showcase"
              className={`bg-white rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch transition-all duration-300 min-w-0 ${
                highlightAiBotCard
                  ? 'border-2 border-emerald-500 ring-4 ring-emerald-500/20 shadow-xl'
                  : 'border border-slate-200'
              }`}
            >
              <div className="lg:col-span-7 min-w-0 p-6 sm:p-7 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-[#1E5631] flex items-center justify-center shrink-0">
                      <Bot className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1E5631]">
                        Built-In AI Smart Bot · Offline &amp; Online Ready
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold text-slate-950 leading-snug">
                        AI Smart Assistant &amp; Interactive User Guide (EN / اردو)
                      </h3>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Ask your built-in AI Bot anything about your shop in English, Roman Urdu, or Urdu — check today&apos;s sales, pending customer &amp; wholesaler khata, EasyLoad &amp; JazzCash commission, or low stock directly from your offline database, and get step-by-step guidance with practical examples for every module.
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-medium text-slate-700 pt-1">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#1E5631] shrink-0" />
                      <span>Instant live answers from offline shop records</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#1E5631] shrink-0" />
                      <span>Complete English &amp; Urdu guide for all 16 modules</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#1E5631] shrink-0" />
                      <span>Zero-Trust security &amp; staff role permission lock</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#1E5631] shrink-0" />
                      <span>1-click toggle ON/OFF from Sidebar or User Guide</span>
                    </li>
                  </ul>
                </div>
                <p className="text-xs text-slate-500 font-urdu leading-relaxed" dir="rtl">
                  اب ہر دکاندار اور اسٹاف کے لیے بلٹ ان AI سمارٹ بوٹ — سیل، کھاتہ، ایزی لوڈ کمیشن اور کسی بھی ماڈیول کے استعمال کا مکمل طریقہ مثالوں کے ساتھ فوری حاصل کریں۔
                </p>
              </div>

              <div className="lg:col-span-5 min-w-0 bg-slate-900 text-white p-5 sm:p-7 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold tracking-wide text-slate-100">
                      NH Smart Bot Preview
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-400">
                    Offline + Online
                  </span>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="bg-slate-800/90 border border-slate-700/80 rounded-xl p-3 space-y-1">
                    <p className="text-slate-300 font-semibold">
                      &ldquo;Aaj ki sale aur EasyLoad commission kitna hai?&rdquo;
                    </p>
                    <p className="text-emerald-300 font-landing-mono text-[11px]">
                      Instant summary of Today Sales, 4-Network Load &amp; Commission directly from local records.
                    </p>
                  </div>

                  <div className="bg-slate-800/90 border border-slate-700/80 rounded-xl p-3 space-y-1">
                    <p className="text-slate-300 font-semibold">
                      &ldquo;Customer udhaar aur low stock items dikhao&rdquo;
                    </p>
                    <p className="text-emerald-300 font-landing-mono text-[11px]">
                      Lists total pending receivables, wholesaler payables &amp; out-of-stock alerts in 1 tap.
                    </p>
                  </div>

                  <div className="bg-slate-800/90 border border-slate-700/80 rounded-xl p-3 space-y-1">
                    <p className="text-slate-300 font-semibold font-urdu text-right" dir="rtl">
                      &ldquo;ایزی لوڈ کمیشن % کیسے تبدیل کریں؟&rdquo;
                    </p>
                    <p className="text-slate-300 font-urdu text-right text-[11px]" dir="rtl">
                      مکمل اسٹیپ بائی اسٹیپ گائیڈ اور عملی مثال کے ساتھ فوری جواب۔
                    </p>
                  </div>
                </div>

                {/* Attractive Account Required + Try Bot Action Card */}
                <div className="mt-1 rounded-xl bg-gradient-to-br from-emerald-950/90 via-slate-800/95 to-slate-900 border border-emerald-500/40 p-3.5 space-y-3 shadow-lg shadow-emerald-950/30">
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                      <Lock className="w-3.5 h-3.5" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-bold text-white leading-snug">
                        Create Your Free Shop Account to Use AI Bot
                      </p>
                      <p className="text-[11px] text-emerald-200/90 leading-relaxed">
                        AI Bot ko use karney ke liye pehle apna free account create karein — tab hi aap apni shop ke live records ke sath AI Smart Bot use kar sakein gay.
                      </p>
                      <p className="text-[11px] text-slate-300 font-urdu leading-relaxed" dir="rtl">
                        AI بوٹ استعمال کرنے کے لیے اپنا فری شاپ اکاؤنٹ بنائیں، تب ہی آپ اس سہولت کو استعمال کر سکیں گے۔
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs shadow-md shadow-emerald-500/25 transition-all active:scale-[0.98] cursor-pointer text-center"
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" />
                      <span>Create Account to Use Bot</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartDemo}
                      disabled={isLaunchingDemo}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-emerald-400/40 text-emerald-200 hover:text-white font-bold text-xs transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 text-center"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{isLaunchingDemo ? 'Opening Demo...' : 'Try Bot in Live Demo'}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 pt-0.5">
                    <span>Zero cloud leak · Role protected</span>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="font-semibold text-emerald-300 hover:text-emerald-200 hover:underline underline-offset-4 cursor-pointer"
                    >
                      Already have account? Sign In
                    </button>
                  </div>
                </div>
              </div>
            </article>

            {/* Complete 16 Sidebar Modules Structured Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredModules.map(mod => {
                const IconComp = mod.icon === 'google_drive' ? null : mod.icon;
                return (
                  <article
                    key={mod.id}
                    className="min-w-0 bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors duration-150"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${mod.iconBg}`}
                          >
                            {mod.icon === 'google_drive' ? (
                              <GoogleDriveLogo className="w-5 h-5" />
                            ) : (
                              IconComp && <IconComp className={`w-5 h-5 ${mod.iconColor}`} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-bold text-slate-950 leading-snug">
                              {mod.index}. {mod.title}
                            </h3>
                            <p className="text-xs text-slate-500 font-urdu leading-relaxed" dir="rtl">
                              {mod.urduTitle}
                            </p>
                          </div>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {mod.summary}
                      </p>
                    </div>

                    <ul className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-700">
                      {mod.highlights.map(point => (
                        <li key={point} className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#1E5631] shrink-0" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 3. LIVE PACKAGES & FULL PERMISSION-BASED TICK / CROSS MATRIX      */}
        {/* ================================================================= */}
        <section id="packages" className="py-16 lg:py-20 bg-white border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            {/* Pricing Header */}
            <div className="max-w-3xl space-y-2.5">
              <p className="text-xs font-semibold text-[#1E5631]">
                Transparent PKR Plans · Trial (7 Days) &amp; 1 to 24 Months Validity
              </p>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-950 tracking-tight text-balance">
                Flexible Packages Built for Small Counters to Multi-Staff Stores
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Start free today or request a 7-Day Trial on Basic or Pro. Every package displays its live Active Date, Expiry Date, Remaining Days, and a 3-day advance renewal notice before shifting safely to the Free Plan.
              </p>
            </div>

            {/* 3 Live Package Cards (Synced directly with Super Admin Settings) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {packageCards.map(pkg => {
                const isPro = pkg.tier === 'pro';
                const isBasic = pkg.tier === 'basic';
                return (
                  <div
                    key={pkg.tier}
                    className={`min-w-0 rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-6 border ${
                      isPro
                        ? 'bg-[#0F172A] text-white border-slate-800'
                        : isBasic
                        ? 'bg-slate-50/70 text-slate-950 border-[#1E5631]/40'
                        : 'bg-white text-slate-950 border-slate-200'
                    }`}
                  >
                    <div className="space-y-5 min-w-0">
                      {/* Plan Title & Metadata */}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                          <span className={isPro ? 'text-amber-400' : 'text-[#1E5631]'}>
                            {isPro
                              ? pkg.allowDriveVault
                                ? 'Full Suite · Google Drive Vault Included'
                                : 'Full Suite · High-Speed Multi-Staff'
                              : isBasic
                              ? pkg.allowDriveVault
                                ? 'Growing Shops · Google Drive Included'
                                : 'Popular for Growing Shops'
                              : pkg.allowDriveVault
                              ? 'Starter Counter · Google Drive Included'
                              : 'Starter Solo Counter'}
                          </span>
                          <span
                            className={`font-landing-mono ${
                              isPro ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {pkg.unlockedCount}/{pkg.totalPermissions} Modules
                          </span>
                        </div>
                        <h3 className="text-xl font-extrabold tracking-tight">{pkg.label}</h3>
                        <p
                          className={`text-xs font-urdu ${
                            isPro ? 'text-slate-300' : 'text-slate-600'
                          }`}
                          dir="rtl"
                        >
                          {pkg.urduLabel}
                        </p>
                      </div>

                      {/* Live PKR Price Display */}
                      <div className="pb-5 border-b border-current/10">
                        {pkg.hasDiscount ? (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-amber-500">
                              {pkg.offerLabel} · Save {pkg.discountPct}%
                            </p>
                            <div className="flex items-baseline gap-2.5 flex-wrap">
                              <span
                                className={`text-sm font-landing-mono line-through ${
                                  isPro ? 'text-rose-400' : 'text-rose-600'
                                }`}
                              >
                                PKR {pkg.origPrice.toLocaleString()}
                              </span>
                              <span className="text-3xl font-extrabold font-landing-mono">
                                PKR {pkg.effectivePrice.toLocaleString()}
                              </span>
                              <span
                                className={`text-xs ${
                                  isPro ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                / month
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-extrabold font-landing-mono">
                              {pkg.origPrice === 0
                                ? 'PKR 0'
                                : `PKR ${pkg.origPrice.toLocaleString()}`}
                            </span>
                            <span
                              className={`text-xs ${
                                isPro ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              {pkg.origPrice === 0 ? 'Forever Free' : '/ month'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Key Operational Capacities */}
                      <dl className="space-y-2.5 text-xs sm:text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <dt className={isPro ? 'text-slate-300' : 'text-slate-600'}>
                            Max Staff Users
                          </dt>
                          <dd className="font-landing-mono font-bold">
                            {pkg.maxStaff === 0 ? 'Owner Only (0 Staff)' : `Up to ${pkg.maxStaff} Staff`}
                          </dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <dt className={isPro ? 'text-slate-300' : 'text-slate-600'}>
                            Auto Cloud Sync Timer
                          </dt>
                          <dd className="font-landing-mono font-bold">
                            Every {pkg.autoSyncMinutes} min
                          </dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <dt className={isPro ? 'text-slate-300' : 'text-slate-600'}>
                            Shared Daily Sync Bypass
                          </dt>
                          <dd className="font-landing-mono font-bold">
                            {pkg.dailyBypassLimit} / day
                          </dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <dt className={`inline-flex items-center gap-1.5 ${isPro ? 'text-slate-300' : 'text-slate-600'}`}>
                            <GoogleDriveLogo className="w-3.5 h-3.5 shrink-0" />
                            <span>Google Drive Receipt Vault</span>
                          </dt>
                          <dd className="inline-flex items-center gap-1.5 font-semibold">
                            {pkg.allowDriveVault ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-500" strokeWidth={3} />
                                <span className={isPro ? 'text-emerald-300' : 'text-[#1E5631]'}>
                                  Included
                                </span>
                              </>
                            ) : (
                              <>
                                <X className="w-4 h-4 text-rose-500" strokeWidth={2.75} />
                                <span className={isPro ? 'text-rose-300' : 'text-rose-600'}>
                                  Locked
                                </span>
                              </>
                            )}
                          </dd>
                        </div>
                      </dl>
                      {/* Live Allowed & Locked Modules directly from Super Admin Package Settings */}
                      <div className="pt-4 border-t border-current/10 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                          <span className={isPro ? 'text-slate-200' : 'text-slate-700'}>
                            Included Modules ({pkg.unlockedCount}/{pkg.totalPermissions})
                          </span>
                          <span className={isPro ? 'text-slate-400' : 'text-slate-500'}>
                            Live Plan Settings
                          </span>
                        </div>
                        <ul className="space-y-1.5 text-xs">
                          {pkg.breakdown.map(item => (
                            <li
                              key={item.id}
                              className={`flex items-center justify-between gap-2 ${
                                item.unlocked
                                  ? isPro
                                    ? 'text-slate-100'
                                    : 'text-slate-800'
                                  : isPro
                                  ? 'text-slate-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                {item.id === 'google_drive_vault' ? (
                                  <GoogleDriveLogo className="w-3.5 h-3.5 shrink-0" />
                                ) : item.unlocked ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" strokeWidth={3} />
                                ) : (
                                  <X className="w-3.5 h-3.5 text-rose-500 shrink-0" strokeWidth={2.5} />
                                )}
                                <span className={`truncate ${!item.unlocked ? 'line-through' : ''}`}>
                                  {item.label}
                                </span>
                              </span>
                              <span
                                className={`text-[11px] font-semibold shrink-0 ${
                                  item.unlocked
                                    ? isPro
                                      ? 'text-emerald-300'
                                      : 'text-[#1E5631]'
                                    : isPro
                                    ? 'text-rose-400'
                                    : 'text-rose-500'
                                }`}
                              >
                                {item.unlocked ? '✓' : '✕'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Package Action Button */}
                    <div className="pt-2 space-y-2">
                      {pkg.tier === 'free' ? (
                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="w-full py-3 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors text-center cursor-pointer"
                        >
                          Start Free Shop Account
                        </button>
                      ) : (
                        <>
                          <a
                            href={buildWhatsAppLink(
                              `Hi NH POS Team, I need to activate the ${pkg.label} (PKR ${pkg.effectivePrice.toLocaleString()}/month) or a 7-Day Free Trial on NH POS Shop.`,
                              CONTACT_WA_INTL
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`w-full py-3 px-3.5 sm:px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 text-center ${
                              isPro
                                ? 'bg-[#1E5631] hover:bg-[#15803D] text-white'
                                : 'bg-[#1E5631] hover:bg-[#164225] text-white'
                            }`}
                          >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>Activate {pkg.label} ({CONTACT_DISPLAY})</span>
                          </a>
                          <a
                            href={buildWhatsAppLink(
                              `Hi NH POS Team, I need to activate the ${pkg.label} (PKR ${pkg.effectivePrice.toLocaleString()}/month) or a 7-Day Free Trial on NH POS Shop.`,
                              CONTACT_WA_INTL_2
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2.5 px-3.5 sm:px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 text-center bg-emerald-50 hover:bg-emerald-100 text-[#1E5631] border border-emerald-200"
                          >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>WhatsApp {CONTACT_DISPLAY_2}</span>
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* =============================================================== */}
            {/* COMPLETE SHOP ADMIN PERMISSION-BASED TICK (✓) & CROSS (✕) TABLE */}
            {/* =============================================================== */}
            <div id="permissions" className="pt-4 space-y-5 min-w-0 w-full max-w-full">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold text-[#1E5631]">
                    Shop Admin Permission Matrix · Live Package Breakdown
                  </p>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                    Exact Module &amp; Permission Comparison (✓ Included vs ✕ Locked)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                    Every Shop Admin permission across modules, staff governance, reminders, backups, and Google Drive Vault is enforced directly by your active plan.
                  </p>
                </div>

                {/* Matrix Filter Buttons */}
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start md:self-auto max-w-full">
                  {[
                    { id: 'all', label: 'All Permissions' },
                    { id: 'free_only', label: 'Included in Free' },
                    { id: 'paid_extras', label: 'Basic & Pro Upgrades' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setMatrixFilter(tab.id as 'all' | 'free_only' | 'paid_extras')
                      }
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        matrixFilter === tab.id
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white w-full max-w-full min-w-0">
                <div className="w-full max-w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="bg-slate-900 text-white text-xs">
                        <th className="py-4 px-5 font-bold w-[46%]">
                          Shop Admin Permission / Sidebar Module
                        </th>
                        <th className="py-4 px-4 font-bold text-center w-[18%]">
                          <div>Free Plan</div>
                          <div className="font-landing-mono text-[11px] font-medium text-slate-300 mt-0.5">
                            PKR {packageCards[0].effectivePrice.toLocaleString()}
                          </div>
                        </th>
                        <th className="py-4 px-4 font-bold text-center w-[18%] bg-slate-800/80">
                          <div>Basic Plan</div>
                          <div className="font-landing-mono text-[11px] font-medium text-emerald-300 mt-0.5">
                            PKR {packageCards[1].effectivePrice.toLocaleString()}/mo
                          </div>
                        </th>
                        <th className="py-4 px-4 font-bold text-center w-[18%] bg-[#1E5631]">
                          <div>Pro Plan</div>
                          <div className="font-landing-mono text-[11px] font-medium text-amber-200 mt-0.5">
                            PKR {packageCards[2].effectivePrice.toLocaleString()}/mo
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {/* Numeric Limit Rows First */}
                      <tr className="bg-slate-50/80">
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-slate-900">Maximum Staff Users Limit</div>
                          <div className="text-xs text-slate-500 font-urdu" dir="rtl">
                            زیادہ سے زیادہ اسٹاف یوزرز کی حد
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center font-landing-mono text-xs font-bold text-slate-700">
                          {packageCards[0].maxStaff} Users
                        </td>
                        <td className="py-3.5 px-4 text-center font-landing-mono text-xs font-bold text-slate-900 bg-slate-50">
                          {packageCards[1].maxStaff} Users
                        </td>
                        <td className="py-3.5 px-4 text-center font-landing-mono text-xs font-bold text-[#1E5631] bg-emerald-50/40">
                          {packageCards[2].maxStaff} Users
                        </td>
                      </tr>
                      <tr className="bg-slate-50/40">
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-slate-900">
                            Auto Cloud Sync &amp; Daily Manual Bypass
                          </div>
                          <div className="text-xs text-slate-500 font-urdu" dir="rtl">
                            آٹو کلاؤڈ سنک ٹائمر اور روزانہ مینوئل بائی پاس
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center font-landing-mono text-xs font-semibold text-slate-700">
                          {packageCards[0].autoSyncMinutes}m · {packageCards[0].dailyBypassLimit}/day
                        </td>
                        <td className="py-3.5 px-4 text-center font-landing-mono text-xs font-semibold text-slate-900 bg-slate-50">
                          {packageCards[1].autoSyncMinutes}m · {packageCards[1].dailyBypassLimit}/day
                        </td>
                        <td className="py-3.5 px-4 text-center font-landing-mono text-xs font-bold text-[#1E5631] bg-emerald-50/40">
                          {packageCards[2].autoSyncMinutes}m · {packageCards[2].dailyBypassLimit}/day
                        </td>
                      </tr>

                      {/* Boolean Permission Tick / Cross Rows */}
                      {permissionMatrixRows.map(row => (
                        <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-2.5">
                              {row.isDrive && <GoogleDriveLogo className="w-5 h-5 shrink-0" />}
                              <div>
                                <div className="font-semibold text-slate-900 text-xs sm:text-sm">
                                  {row.label}
                                </div>
                                <div className="text-xs text-slate-500 font-urdu" dir="rtl">
                                  {row.urduLabel}
                                </div>
                              </div>
                            </div>
                          </td>
                          {([row.free, row.basic, row.pro] as boolean[]).map((allowed, colIdx) => (
                            <td
                              key={`${row.id}-${colIdx}`}
                              className={`py-3.5 px-4 text-center ${
                                colIdx === 2
                                  ? 'bg-emerald-50/35'
                                  : colIdx === 1
                                  ? 'bg-slate-50/50'
                                  : ''
                              }`}
                            >
                              {allowed ? (
                                <span className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#1E5631]">
                                  <span className="w-5 h-5 rounded-full bg-emerald-100 border border-emerald-300 inline-flex items-center justify-center">
                                    <Check className="w-3.5 h-3.5 text-[#1E5631]" strokeWidth={3} />
                                  </span>
                                  <span>Yes</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-600">
                                  <span className="w-5 h-5 rounded-full bg-rose-50 border border-rose-200 inline-flex items-center justify-center">
                                    <X className="w-3.5 h-3.5 text-rose-600" strokeWidth={2.75} />
                                  </span>
                                  <span>No</span>
                                </span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 4. CONTACT, WHATSAPP ACTIVATION (03346800959) & ONBOARDING FORM   */}
        {/* ================================================================= */}
        <section id="contact" className="py-16 lg:py-20 bg-[#F8FAFC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* Left Direct Contact & WhatsApp Desk */}
              <div className="lg:col-span-5 space-y-6 min-w-0">
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#1E5631]">
                    Direct Sales, Setup &amp; Package Activation
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight text-balance">
                    Talk Directly on WhatsApp or Call for Instant Shop Setup
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Need help activating a 7-Day Trial, renewing your monthly or annual Basic/Pro subscription, or onboarding your staff? Reach our support desk directly.
                  </p>
                </div>

                {/* High-Visibility Contact Card */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="space-y-2 pb-3.5 border-b border-slate-200/80">
                    <p className="text-xs font-semibold text-slate-500">
                      Founder &amp; Owner · Official Contact
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-base sm:text-lg font-extrabold text-slate-950">
                        Owner: {OWNER_NAME}
                      </p>
                      <span className="text-xs font-semibold text-[#1E5631] font-landing-mono">
                        WhatsApp: {CONTACT_RAW}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-urdu pt-0.5" dir="rtl">
                      پیکج ایکٹیویشن، ٹرائل اور سپورٹ کے لیے براہِ راست واٹس ایپ یا کال کریں۔
                    </p>
                  </div>

                  {/* Primary WhatsApp Number */}
                  <div className="space-y-2.5">
                    <a
                      href={buildWhatsAppLink(
                        'Hi NH POS Team, I need help with NH POS Shop setup, 7-Day Free Trial, or package activation.',
                        CONTACT_WA_INTL
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-xl sm:text-3xl font-extrabold font-landing-mono text-slate-950 hover:text-[#1E5631] tracking-tight transition-colors break-words"
                    >
                      {CONTACT_RAW}
                    </a>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                      <a
                        href={buildWhatsAppLink(
                          'Hi NH POS Team, I need help with NH POS Shop setup, 7-Day Free Trial, or package activation.',
                          CONTACT_WA_INTL
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 px-4 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>WhatsApp Chat</span>
                      </a>

                      <a
                        href={`tel:+${CONTACT_WA_INTL}`}
                        className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Phone className="w-4 h-4 text-[#1E5631] shrink-0" />
                        <span>Call Now</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopyPhone('primary')}
                        className="py-2.5 px-3.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        {copiedPhone === 'primary' ? (
                          <>
                            <Check className="w-4 h-4 text-[#1E5631]" />
                            <span className="text-[#1E5631]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Secondary WhatsApp Number */}
                  <div className="pt-4 border-t border-slate-200/80 space-y-2.5">
                    <a
                      href={buildWhatsAppLink(
                        'Hi NH POS Team, I need help with NH POS Shop setup, 7-Day Free Trial, or package activation.',
                        CONTACT_WA_INTL_2
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-xl sm:text-3xl font-extrabold font-landing-mono text-slate-950 hover:text-[#1E5631] tracking-tight transition-colors break-words"
                    >
                      {CONTACT_DISPLAY_2}
                    </a>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                      <a
                        href={buildWhatsAppLink(
                          'Hi NH POS Team, I need help with NH POS Shop setup, 7-Day Free Trial, or package activation.',
                          CONTACT_WA_INTL_2
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 px-4 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>WhatsApp Chat</span>
                      </a>

                      <a
                        href={`tel:+${CONTACT_WA_INTL_2}`}
                        className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Phone className="w-4 h-4 text-[#1E5631] shrink-0" />
                        <span>Call Now</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopyPhone('secondary')}
                        className="py-2.5 px-3.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        {copiedPhone === 'secondary' ? (
                          <>
                            <Check className="w-4 h-4 text-[#1E5631]" />
                            <span className="text-[#1E5631]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Operational Highlights */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-xs text-slate-600">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <RefreshCw className="w-4 h-4 text-[#1E5631] shrink-0" />
                      <span>Offline-First Sync</span>
                    </div>
                    <p>Keep billing even when internet drops; data syncs automatically once online.</p>
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <Database className="w-4 h-4 text-[#1E5631] shrink-0" />
                      <span>Full Data Ownership</span>
                    </div>
                    <p>Export JSON backups, import SQL records, and archive receipts in your Google Drive.</p>
                  </div>
                </div>
              </div>

              {/* Right Validated Shop Activation Request Form */}
              <div className="lg:col-span-7 min-w-0 bg-white border border-slate-200 rounded-2xl p-5 sm:p-8">
                <div className="space-y-1 mb-6">
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-950">
                    Request Package Activation or 7-Day Trial
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Fill in your shop details below to generate a pre-filled WhatsApp request directly to
                    <span className="hidden sm:inline"> </span>
                    <span className="mt-1 flex flex-col sm:inline-flex sm:flex-row sm:items-center sm:mt-0 gap-y-0.5 sm:gap-x-1.5">
                      <span className="font-landing-mono font-semibold text-slate-900 whitespace-nowrap">{CONTACT_DISPLAY}</span>
                      <span className="hidden sm:inline text-slate-600">or</span>
                      <span className="font-landing-mono font-semibold text-slate-900 whitespace-nowrap">{CONTACT_DISPLAY_2}</span>
                      <span className="hidden sm:inline">.</span>
                    </span>
                  </p>
                </div>

                <form onSubmit={handleLeadSubmit} className="space-y-4" noValidate>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="lead-shop" className="text-xs font-semibold text-slate-700 block">
                        Shop Name
                      </label>
                      <input
                        id="lead-shop"
                        type="text"
                        value={leadShopName}
                        onChange={e => setLeadShopName(e.target.value)}
                        placeholder="e.g. Al-Madina Karyana & Mobile"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#1E5631] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="lead-owner" className="text-xs font-semibold text-slate-700 block">
                        Owner / Admin Name
                      </label>
                      <input
                        id="lead-owner"
                        type="text"
                        value={leadOwnerName}
                        onChange={e => setLeadOwnerName(e.target.value)}
                        placeholder="e.g. Muhammad Ali"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#1E5631] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="lead-phone" className="text-xs font-semibold text-slate-700 block">
                        Your Mobile / WhatsApp Number
                      </label>
                      <input
                        id="lead-phone"
                        type="tel"
                        value={leadPhone}
                        onChange={e => setLeadPhone(e.target.value)}
                        placeholder="03XX-XXXXXXX"
                        className="w-full px-3.5 py-2.5 text-sm font-landing-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#1E5631] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="lead-plan" className="text-xs font-semibold text-slate-700 block">
                        Preferred Package
                      </label>
                      <select
                        id="lead-plan"
                        value={leadPlan}
                        onChange={e =>
                          setLeadPlan(e.target.value as 'free' | 'trial' | 'basic' | 'pro')
                        }
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-[#1E5631] focus:outline-none"
                      >
                        <option value="trial">7-Day Trial (Test Paid Features)</option>
                        <option value="basic">
                          Basic Plan — PKR {packageCards[1].effectivePrice.toLocaleString()}/month
                        </option>
                        <option value="pro">
                          Pro Plan — PKR {packageCards[2].effectivePrice.toLocaleString()}/month
                        </option>
                        <option value="free">Free Plan — PKR 0</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="lead-note" className="text-xs font-semibold text-slate-700 block">
                      Additional Note (Optional)
                    </label>
                    <textarea
                      id="lead-note"
                      rows={3}
                      value={leadNote}
                      onChange={e => setLeadNote(e.target.value)}
                      placeholder="Number of staff counters, city, or questions about Google Drive backup..."
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#1E5631] focus:outline-none resize-none"
                    />
                  </div>

                  {leadError && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700"
                    >
                      {leadError}
                    </div>
                  )}

                  {leadSubmittedUrls && (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                      <p className="text-xs sm:text-sm font-bold text-[#1E5631]">
                        Request ready! Click below to send your details directly on WhatsApp:
                      </p>
                      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                        <a
                          href={leadSubmittedUrls.primary}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1E5631] hover:bg-[#164225] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors text-center"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>Send on WhatsApp ({CONTACT_DISPLAY})</span>
                        </a>
                        <a
                          href={leadSubmittedUrls.secondary}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-emerald-100 text-[#1E5631] border border-emerald-300 text-xs sm:text-sm font-semibold rounded-lg transition-colors text-center"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>Send on WhatsApp ({CONTACT_DISPLAY_2})</span>
                        </a>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="submit"
                      className="px-6 py-3 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      Prepare WhatsApp Request
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-[#1E5631] hover:underline underline-offset-4 cursor-pointer text-left"
                    >
                      Or register your shop online immediately
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* =================================================================== */}
      {/* QUIET EDITORIAL FOOTER                                              */}
      {/* =================================================================== */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1 min-w-0 max-w-full">
            <div className="flex items-center gap-2 font-extrabold text-slate-950">
              <img
                src="icon-192.png"
                alt="NH POS Shop"
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-contain"
              />
              <span>NH POS Shop</span>
            </div>
            <p className="text-xs text-slate-500">
              <span>Owner: <strong className="text-slate-800">{OWNER_NAME}</strong> · Official WhatsApp: </span>
              <span className="mt-1 flex flex-col sm:inline-flex sm:flex-row sm:items-center sm:mt-0 sm:ml-1 gap-y-0.5 sm:gap-x-1.5">
                <a
                  href={buildWhatsAppLink(
                    'Hi NH POS Team, I need help with NH POS Shop packages, 7-Day Free Trial, or package activation.',
                    CONTACT_WA_INTL
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-landing-mono font-semibold text-slate-700 hover:text-[#1E5631] whitespace-nowrap w-fit"
                >
                  {CONTACT_RAW}
                </a>
                <span className="hidden sm:inline">·</span>
                <a
                  href={buildWhatsAppLink(
                    'Hi NH POS Team, I need help with NH POS Shop packages, 7-Day Free Trial, or package activation.',
                    CONTACT_WA_INTL_2
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-landing-mono font-semibold text-slate-700 hover:text-[#1E5631] whitespace-nowrap w-fit"
                >
                  {CONTACT_DISPLAY_2}
                </a>
              </span>
            </p>
            <p className="text-[11px] text-slate-500">
              Cloud POS, Daily Cash Book, Khata &amp; Google Drive Receipt Vault · Official Website: https://nhposshop.netlify.app/
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
            <a href="#modules" className="hover:text-slate-950 whitespace-nowrap">
              Modules
            </a>
            <a href="#permissions" className="hover:text-slate-950 whitespace-nowrap">
              Permissions
            </a>
            <a href="#packages" className="hover:text-slate-950 whitespace-nowrap">
              Packages
            </a>
            <a href="#contact" className="hover:text-slate-950 whitespace-nowrap">
              Contact
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-950 cursor-pointer whitespace-nowrap font-semibold text-[#1E5631]"
            >
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('staff_login')}
              className="hover:text-slate-950 cursor-pointer whitespace-nowrap"
            >
              Staff Login
            </button>
            <button
              type="button"
              onClick={handleStartDemo}
              className="hover:text-slate-950 cursor-pointer whitespace-nowrap"
            >
              Live Demo
            </button>
          </div>
        </div>
      </footer>

      {/* Floating Landing Page AI Smart Bot Launcher Icon (Scrolls straight to AI Bot showcase section — does not open live chat until signed in) */}
      <button
        type="button"
        onClick={handleJumpToAiBotShowcase}
        aria-label="Learn about NH POS AI Smart Bot"
        title="Built-In AI Smart Bot — Click to view details"
        style={{
          bottom:
            !isAppInstalled && !isPwaBannerDismissed
              ? 'calc(5.75rem + env(safe-area-inset-bottom, 0px))'
              : 'calc(1.25rem + env(safe-area-inset-bottom, 0px))'
        }}
        className="fixed right-4 sm:right-6 z-50 group flex items-center gap-2.5 p-1.5 sm:pl-3 sm:pr-2 sm:py-2 max-w-[calc(100vw-2rem)] rounded-full bg-slate-900/95 hover:bg-slate-900 text-white shadow-2xl shadow-emerald-950/35 border border-emerald-400/50 transition-all hover:scale-105 active:scale-95 cursor-pointer"
      >
        <span className="hidden sm:flex flex-col items-end text-right leading-tight pl-1">
          <span className="text-[11px] font-extrabold text-white tracking-tight">
            AI Smart Bot
          </span>
          <span className="text-[9.5px] font-semibold text-emerald-300">
            Click to View
          </span>
        </span>
        <span className="relative w-11 h-11 rounded-full bg-gradient-to-br from-[#008069] to-[#059669] flex items-center justify-center border-2 border-white/85 shrink-0 shadow-md">
          <LandingRobotAvatarSvg className="w-7 h-7 text-white" />
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white"
          />
        </span>
      </button>

      <PWAInstallGuideModal
        isOpen={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
        onNativeInstall={installApp}
        canNativeInstall={Boolean((window as any).deferredInstallPrompt)}
      />
    </div>
  );
};
