import React, { useState, useEffect } from 'react';
import {
  X,
  Smartphone,
  Monitor,
  Share,
  MoreVertical,
  PlusSquare,
  ArrowDownToLine,
  CheckCircle2,
  Copy,
  Check,
  AlertTriangle,
  Globe
} from 'lucide-react';
import { TajLogo } from './TajLogo';

interface PWAInstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNativeInstall?: () => Promise<boolean | void> | void;
  canNativeInstall?: boolean;
}

interface DetectedBrowserEnv {
  device: 'android' | 'ios' | 'desktop';
  browser: 'safari' | 'chrome_ios' | 'firefox_ios' | 'edge_ios' | 'chrome' | 'samsung' | 'firefox' | 'edge' | 'in_app' | 'other';
  isInApp: boolean;
  browserLabel: string;
}

function detectBrowserEnv(): DetectedBrowserEnv {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { device: 'desktop', browser: 'other', isInApp: false, browserLabel: 'Browser' };
  }
  const ua = navigator.userAgent || '';
  const lower = ua.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(lower) ||
    (/macintosh/.test(lower) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(lower);
  const device: 'android' | 'ios' | 'desktop' = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';

  const isInApp =
    /fban|fbav|instagram|whatsapp|line\/|snapchat|tiktok|bytedance|musical_ly|micromessenger|wv\)/.test(lower);

  if (isInApp) {
    return { device, browser: 'in_app', isInApp: true, browserLabel: 'In-App Browser' };
  }

  if (isIOS) {
    if (/crios/.test(lower)) return { device, browser: 'chrome_ios', isInApp: false, browserLabel: 'Chrome (iPhone)' };
    if (/fxios/.test(lower)) return { device, browser: 'firefox_ios', isInApp: false, browserLabel: 'Firefox (iPhone)' };
    if (/edgios/.test(lower)) return { device, browser: 'edge_ios', isInApp: false, browserLabel: 'Edge (iPhone)' };
    return { device, browser: 'safari', isInApp: false, browserLabel: 'Safari (iPhone)' };
  }

  if (/samsungbrowser/.test(lower)) return { device, browser: 'samsung', isInApp: false, browserLabel: 'Samsung Internet' };
  if (/firefox|fxios/.test(lower)) return { device, browser: 'firefox', isInApp: false, browserLabel: 'Firefox' };
  if (/edg\//.test(lower) || /edga\//.test(lower)) return { device, browser: 'edge', isInApp: false, browserLabel: 'Microsoft Edge' };
  if (/chrome|chromium/.test(lower)) return { device, browser: 'chrome', isInApp: false, browserLabel: 'Chrome' };
  if (/safari/.test(lower)) return { device, browser: 'safari', isInApp: false, browserLabel: 'Safari' };

  return { device, browser: 'other', isInApp: false, browserLabel: 'Browser' };
}

export const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  isOpen,
  onClose,
  onNativeInstall,
  canNativeInstall = false
}) => {
  const [env, setEnv] = useState<DetectedBrowserEnv>(() => detectBrowserEnv());
  const [deviceType, setDeviceType] = useState<'android' | 'ios' | 'desktop'>(() => detectBrowserEnv().device);
  const [liveCanPrompt, setLiveCanPrompt] = useState<boolean>(canNativeInstall);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const detected = detectBrowserEnv();
    setEnv(detected);
    setDeviceType(detected.device);
    const hasPrompt = Boolean(canNativeInstall || (window as any).deferredInstallPrompt);
    setLiveCanPrompt(hasPrompt && detected.device !== 'ios');
    setCopiedLink(false);

    const onPromptReady = () => {
      if (detected.device !== 'ios') {
        setLiveCanPrompt(Boolean((window as any).deferredInstallPrompt));
      }
    };
    window.addEventListener('beforeinstallprompt', onPromptReady);
    window.addEventListener('taj_pwa_prompt_ready', onPromptReady);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPromptReady);
      window.removeEventListener('taj_pwa_prompt_ready', onPromptReady);
    };
  }, [isOpen, canNativeInstall]);

  const handleCopyUrl = async () => {
    const url = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : 'https://nhposshop.netlify.app/';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {}
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90dvh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#1b263b] via-[#2c3e50] to-[#1b263b] text-white p-4 sm:p-5 flex items-center justify-between gap-2 relative shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md p-1.5 flex items-center justify-center border border-white/20 shadow-inner shrink-0">
              <TajLogo size="sm" showSubtitle={false} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black tracking-tight leading-tight truncate">
                NH POS Shop ایپ انسٹال کریں
              </h3>
              <p className="text-[11px] text-emerald-400 font-medium truncate">
                {env.browserLabel} • فون اور کمپیوٹر دونوں پر سپورٹڈ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-slate-100 bg-slate-50/80 p-1.5 gap-1.5 text-[11px] sm:text-xs font-bold text-slate-600 shrink-0">
          <button
            type="button"
            onClick={() => setDeviceType('android')}
            className={`flex-1 py-2 px-2 sm:px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              deviceType === 'android'
                ? 'bg-white text-emerald-700 shadow-xs border border-emerald-500/20'
                : 'hover:bg-slate-200/60 text-slate-500'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Android</span>
          </button>
          <button
            type="button"
            onClick={() => setDeviceType('ios')}
            className={`flex-1 py-2 px-2 sm:px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              deviceType === 'ios'
                ? 'bg-white text-blue-700 shadow-xs border border-blue-500/20'
                : 'hover:bg-slate-200/60 text-slate-500'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>iPhone / iPad</span>
          </button>
          <button
            type="button"
            onClick={() => setDeviceType('desktop')}
            className={`flex-1 py-2 px-2 sm:px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              deviceType === 'desktop'
                ? 'bg-white text-indigo-700 shadow-xs border border-indigo-500/20'
                : 'hover:bg-slate-200/60 text-slate-500'
            }`}
          >
            <Monitor className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>PC / Mac</span>
          </button>
        </div>

        {/* Instructions Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-slate-700 text-xs leading-relaxed">
          {/* In-App Browser Warning (WhatsApp / Facebook / Instagram) */}
          {env.isInApp && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-2xl space-y-2 text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-black text-xs">
                    {deviceType === 'ios'
                      ? 'پہلے Safari براؤزر میں کھولیں!'
                      : 'پہلے Chrome براؤزر میں کھولیں!'}
                  </p>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    WhatsApp / Facebook / Instagram کے اندرونی براؤزر میں ایپ انسٹال نہیں ہوتی۔ کونے میں <strong>⋯ / ⋮</strong> دبا کر{' '}
                    <strong>{deviceType === 'ios' ? '"Open in Safari"' : '"Open in Chrome"'}</strong> منتخب کریں یا لنک کاپی کریں۔
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="w-full py-2 px-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? '✓ لنک کاپی ہو گیا — اب Safari/Chrome میں پیسٹ کریں' : 'ایپ کا لنک کاپی کریں (Copy Link)'}</span>
              </button>
            </div>
          )}

          {/* Direct 1-Tap Native Install Button — ONLY shown when browser actually supports 1-tap prompt (Chromium Android/Desktop) */}
          {liveCanPrompt && deviceType !== 'ios' && (
            <div className="p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl flex flex-col items-center text-center gap-2">
              <span className="text-emerald-950 font-bold text-xs">
                1-کلک فوری انسٹالیشن دستیاب ہے:
              </span>
              <button
                type="button"
                onClick={async () => {
                  if (onNativeInstall) {
                    const res = await onNativeInstall();
                    if (Boolean(res)) {
                      onClose();
                      return;
                    }
                  }
                  if (typeof (window as any).triggerPwaInstall === 'function') {
                    const res = await (window as any).triggerPwaInstall();
                    if (res) {
                      onClose();
                      return;
                    }
                  }
                  setLiveCanPrompt(false);
                }}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white font-black text-xs rounded-xl shadow-md shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <ArrowDownToLine className="w-4 h-4 animate-bounce" />
                <span>ابھی ایپ انسٹال کریں (Install Now)</span>
              </button>
            </div>
          )}

          {/* Android Step-by-Step */}
          {deviceType === 'android' && (
            <div className="space-y-2.5">
              {!liveCanPrompt && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200/80 rounded-xl text-[11px] text-emerald-900 font-semibold">
                  {env.browser === 'samsung'
                    ? 'Samsung Internet میں نیچے مینو (≡) → "Add page to" → "Home screen" پر ٹیپ کریں۔'
                    : env.browser === 'firefox'
                    ? 'Firefox میں اوپر/نیچے 3 ڈاٹس (⋮) → "Install" پر ٹیپ کریں۔'
                    : 'Chrome / Edge میں 3 ڈاٹس (⋮) سے "Install app" یا "Add to Home screen" دبائیں:'}
                </div>
              )}

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-800 font-black flex items-center justify-center shrink-0 text-xs">
                  1
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">براؤزر کے کونے میں مینو آئیکن (⋮ یا ≡) پر کلک کریں</p>
                  <p className="text-slate-500 text-[11px] mt-0.5 flex items-center gap-1 flex-wrap">
                    Chrome / Edge / Firefox: <MoreVertical className="w-3.5 h-3.5 text-slate-700 inline" /> <strong>(Menu)</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-800 font-black flex items-center justify-center shrink-0 text-xs">
                  2
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">"Install app" یا "Add to Home screen" منتخب کریں</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    مینو میں <strong>"Install app"</strong>، <strong>"Install"</strong> یا <strong>"Add to Home screen"</strong> پر ٹیپ کریں۔
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-800 font-black flex items-center justify-center shrink-0 text-xs">
                  3
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">"Install" بٹن پر کلک کریں</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    چند سیکنڈ میں NH POS Shop کا آئیکن آپ کی ہوم اسکرین پر عام ایپ کی طرح آ جائے گا۔
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* iPhone / iPad Step-by-Step (Safari, Chrome iOS, Edge iOS, Firefox iOS) */}
          {deviceType === 'ios' && (
            <div className="space-y-2.5">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl text-[11px] text-blue-950 space-y-1">
                <p className="font-black text-xs text-blue-900 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>iPhone / iPad پر انسٹال کرنے کا صحیح طریقہ:</span>
                </p>
                <p className="text-blue-900/90 leading-relaxed">
                  Apple iOS پالیسی کی وجہ سے iPhone پر کوئی بھی ویب سائٹ براہِ راست 1-کلک پاپ اپ سے انسٹال نہیں ہو سکتی — صرف نیچے دیے گئے <strong>3 آسان اسٹیپس</strong> (Share بٹن) سے 5 سیکنڈ میں Home Screen پر انسٹال ہوتی ہے۔
                </p>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-800 font-black flex items-center justify-center shrink-0 text-xs">
                  1
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">
                    {env.browser === 'chrome_ios' || env.browser === 'edge_ios' || env.browser === 'firefox_ios'
                      ? 'ایڈریس بار (اوپر دائیں کونے) میں "Share" بٹن پر ٹیپ کریں'
                      : 'Safari کے نیچے درمیان میں "Share" بٹن پر ٹیپ کریں'}
                  </p>
                  <p className="text-slate-500 text-[11px] mt-0.5 flex items-center gap-1 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                      <Share className="w-3.5 h-3.5" /> Share Icon
                    </span>
                    <span>
                      {env.browser === 'chrome_ios'
                        ? '(Chrome iPhone میں اوپر URL بار کے دائیں طرف)'
                        : '(iPhone پر نیچے درمیان میں، iPad پر اوپر)'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-800 font-black flex items-center justify-center shrink-0 text-xs">
                  2
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">تھوڑا نیچے اسکرول کریں اور "Add to Home Screen" دبائیں</p>
                  <p className="text-slate-500 text-[11px] mt-0.5 flex items-center gap-1 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-bold">
                      <PlusSquare className="w-3.5 h-3.5" /> Add to Home Screen
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-800 font-black flex items-center justify-center shrink-0 text-xs">
                  3
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">اوپر دائیں کونے میں "Add" پر ٹیپ کریں</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    NH POS Shop فل اسکرین ایپ آئیکن آپ کے iPhone کی ہوم اسکرین پر محفوظ ہو جائے گا!
                  </p>
                </div>
              </div>

              {env.browser !== 'safari' && (
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="w-full py-2 px-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold text-[11px] rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedLink
                      ? '✓ لنک کاپی ہو گیا — اب Safari میں پیسٹ کریں'
                      : 'اگر Add to Home Screen نہ دکھے تو لنک کاپی کر کے Safari میں کھولیں'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Desktop Step-by-Step */}
          {deviceType === 'desktop' && (
            <div className="space-y-2.5">
              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-800 font-black flex items-center justify-center shrink-0 text-xs">
                  1
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">Chrome / Edge: ایڈریس بار کے دائیں طرف انسٹال آئیکن دبائیں</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    URL بار کے آخر میں <strong>[⊕ Install]</strong> آئیکن یا مینو (⋮) → <strong>"Cast, save, and share → Install page as app"</strong> منتخب کریں۔
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-800 font-black flex items-center justify-center shrink-0 text-xs">
                  2
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900">Mac Safari: File → Add to Dock</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    Mac پر Safari میں <strong>Share</strong> یا <strong>File → Add to Dock</strong> پر کلک کریں۔
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Benefits */}
          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 space-y-1.5">
            <span className="text-[11px] font-bold text-slate-800 block">انسٹال کرنے کے فائدے:</span>
            <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-600">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> فل اسکرین، بغیر براؤزر بار
              </span>
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> آف لائن کیش بک سپورٹ
              </span>
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> فوری 1-کلک اوپن
              </span>
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> iPhone, Android اور PC پر
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-slate-200 hover:bg-slate-300 active:scale-95 text-slate-800 font-bold text-xs rounded-xl transition-all cursor-pointer text-center"
          >
            سمجھ آ گئی (Close)
          </button>
        </div>
      </div>
    </div>
  );
};
