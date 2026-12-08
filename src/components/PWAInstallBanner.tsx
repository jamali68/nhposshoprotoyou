import React, { useState, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { PWAInstallGuideModal } from './PWAInstallGuideModal';
import { TajLogo } from './TajLogo';

export const PWAInstallBanner: React.FC = () => {
  const { isAppInstalled, installApp } = usePOS();
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('taj_pwa_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);

  const isIOSDevice =
    typeof navigator !== 'undefined' &&
    (/iphone|ipad|ipod/i.test(navigator.userAgent || '') ||
      (/macintosh/i.test(navigator.userAgent || '') &&
        typeof navigator.maxTouchPoints === 'number' &&
        navigator.maxTouchPoints > 1));

  useEffect(() => {
    const checkPrompt = () => {
      setCanPrompt(!isIOSDevice && Boolean((window as any).deferredInstallPrompt));
    };
    const handleInstalled = () => {
      setShowGuideModal(false);
      setCanPrompt(false);
    };
    checkPrompt();
    window.addEventListener('beforeinstallprompt', checkPrompt);
    window.addEventListener('taj_pwa_prompt_ready', checkPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('taj_pwa_app_installed', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', checkPrompt);
      window.removeEventListener('taj_pwa_prompt_ready', checkPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('taj_pwa_app_installed', handleInstalled);
    };
  }, [isIOSDevice]);

  // If app is running inside standalone installed window, do not render banner at all
  if (isAppInstalled || isDismissed) {
    return (
      <PWAInstallGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        onNativeInstall={installApp}
        canNativeInstall={canPrompt}
      />
    );
  }

  const handleInstallClick = async () => {
    // On iOS/iPadOS, Apple WebKit never supports beforeinstallprompt — open the clear iPhone Share guide immediately
    if (isIOSDevice) {
      setShowGuideModal(true);
      return;
    }
    const success = await installApp();
    if (!success) {
      setShowGuideModal(true);
    }
  };

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      sessionStorage.setItem('taj_pwa_banner_dismissed', 'true');
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent('taj_pwa_banner_dismissed'));
    } catch {}
  };

  return (
    <>
      <div
        className="fixed left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-[45] animate-in slide-in-from-bottom-4 duration-300"
        style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="bg-gradient-to-r from-[#1b263b] via-[#2c3e50] to-[#1b263b] text-white p-3 sm:p-3.5 rounded-2xl shadow-2xl border border-emerald-500/30 flex items-center justify-between gap-2.5 backdrop-blur-md">
          {/* Logo & Text */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 p-1 flex items-center justify-center shrink-0 border border-white/20 shadow-inner">
              <TajLogo size="sm" showSubtitle={false} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black tracking-tight text-white truncate">
                  NH POS Shop ایپ انسٹال کریں
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 text-[9px] font-bold uppercase tracking-wider shrink-0 border border-emerald-400/30">
                  App
                </span>
              </div>
              <p className="text-[10px] text-slate-300 truncate">
                {isIOSDevice
                  ? 'iPhone / iPad کی ہوم اسکرین پر ایپ شامل کریں'
                  : 'فون اور کمپیوٹر میں بغیر براؤزر تیز چلائیں'}
              </p>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="py-1.5 px-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-xl text-xs font-black shadow-md shadow-emerald-500/30 active:scale-95 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>انسٹال</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              title="Dismiss"
              aria-label="Dismiss install banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <PWAInstallGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        onNativeInstall={installApp}
        canNativeInstall={canPrompt}
      />
    </>
  );
};
