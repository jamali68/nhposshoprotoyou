// NH POS Shop — Externalized CSP-Safe PWA Bootstrap & Watchdog (Zero inline scripts or inline onclick handlers)
(function () {
  document.title = 'NH POS Shop';
  window.deferredInstallPrompt = null;

  function isPwaStandalone() {
    return Boolean(
      window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: window-controls-overlay)').matches ||
        window.matchMedia('(display-mode: minimal-ui)').matches ||
        window.navigator.standalone === true ||
        (document.referrer && document.referrer.indexOf('android-app://') !== -1)
    );
  }

  // Desktop / PC / Laptop / Chromebook Auto-Open Startup Guard (Default: ON)
  try {
    var ua = (navigator.userAgent || '').toLowerCase();
    var isMobilePhone =
      /android|iphone|ipad|ipod|iemobile|opera mini|mobile/.test(ua) && !/cros/.test(ua);
    if (!isMobilePhone) {
      var storedAutoOpen = localStorage.getItem('taj_pos_pc_auto_open');
      if (storedAutoOpen === null) {
        localStorage.setItem('taj_pos_pc_auto_open', 'true');
      } else if (storedAutoOpen === 'false') {
        var qs = (window.location.search || '').toLowerCase();
        var isOsAutoLoginLaunch =
          qs.indexOf('os_login') !== -1 ||
          qs.indexOf('autostart') !== -1 ||
          qs.indexOf('startup') !== -1 ||
          (document.referrer && document.referrer.toLowerCase().indexOf('os-login') !== -1);
        if (isOsAutoLoginLaunch && isPwaStandalone()) {
          window.close();
        }
      }
    }
  } catch (e) {}

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.deferredInstallPrompt = e;
    window.dispatchEvent(new CustomEvent('taj_pwa_prompt_ready', { detail: e }));
  });

  window.addEventListener('appinstalled', function () {
    window.deferredInstallPrompt = null;
    try {
      localStorage.setItem('taj_pos_installed', 'true');
      if (localStorage.getItem('taj_pos_pc_auto_open') === null) {
        localStorage.setItem('taj_pos_pc_auto_open', 'true');
      }
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('taj_pwa_app_installed'));
  });

  // Global direct install runner called by in-app buttons
  window.triggerPwaInstall = async function () {
    if (window.deferredInstallPrompt) {
      try {
        await window.deferredInstallPrompt.prompt();
        var choice = await window.deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          try {
            localStorage.setItem('taj_pos_installed', 'true');
          } catch (e) {}
          window.deferredInstallPrompt = null;
          window.dispatchEvent(new CustomEvent('taj_pwa_app_installed'));
          return true;
        }
      } catch (err) {
        console.warn('Install prompt error:', err);
      }
    }
    return false;
  };

  function revealFallbackIfSplashActive() {
    var fallback = document.getElementById('pwa-splash-fallback');
    if (fallback && document.getElementById('pwa-splash')) {
      fallback.style.display = 'block';
    }
  }

  function wireFallbackButtons() {
    var reloadBtn = document.getElementById('pwa-splash-reload-btn');
    if (reloadBtn) {
      reloadBtn.addEventListener('click', function () {
        window.location.reload();
      });
    }

    var resetBtn = document.getElementById('pwa-splash-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', async function () {
        try {
          if ('serviceWorker' in navigator) {
            var regs = await navigator.serviceWorker.getRegistrations();
            for (var i = 0; i < regs.length; i++) {
              await regs[i].unregister();
            }
          }
          if ('caches' in window) {
            var keys = await caches.keys();
            for (var j = 0; j < keys.length; j++) {
              await caches.delete(keys[j]);
            }
          }
        } catch (e) {}
        window.location.reload();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireFallbackButtons);
  } else {
    wireFallbackButtons();
  }

  setTimeout(revealFallbackIfSplashActive, 4000);
  window.addEventListener('error', revealFallbackIfSplashActive);
})();
