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
  window.__NH_POS_AUTO_OPEN_BLOCKED__ = false;

  function detectDesktopForBootstrap() {
    var ua = (navigator.userAgent || '').toLowerCase();
    // Chromebook (CrOS) is always desktop
    if (/cros/.test(ua)) return true;
    // Exclude phones & tablets (including modern iPadOS reporting Macintosh with touch)
    if (/android|iphone|ipad|ipod|iemobile|opera mini|mobile/.test(ua)) return false;
    if (/macintosh/.test(ua) && navigator.maxTouchPoints && navigator.maxTouchPoints > 1) {
      return false;
    }
    return true;
  }

  function buildCleanNonAutostartUrl() {
    try {
      var u = new URL(window.location.href);
      u.searchParams.delete('autostart');
      u.searchParams.delete('os_login');
      u.searchParams.delete('startup');
      return u.pathname + (u.search ? u.search : '') + (u.hash ? u.hash : '');
    } catch (e) {
      return '/';
    }
  }

  function renderAutoOpenBlockedScreen() {
    var root = document.getElementById('root');
    if (!root) return;
    while (root.firstChild) {
      root.removeChild(root.firstChild);
    }

    var wrap = document.createElement('div');
    wrap.style.cssText =
      'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0d1b2a;color:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box;';

    var card = document.createElement('div');
    card.style.cssText =
      'max-width:380px;width:100%;background:#1e293b;border:1px solid #334155;border-radius:20px;padding:24px;box-shadow:0 20px 40px rgba(0,0,0,0.35);';

    var title = document.createElement('h2');
    title.textContent = 'PC Auto-Open OFF ہے';
    title.style.cssText = 'margin:0 0 8px;font-size:18px;font-weight:800;color:#ffffff;';

    var desc = document.createElement('p');
    desc.textContent =
      'آپ نے کمپیوٹر آٹو اوپن بند (OFF) کیا ہوا ہے، اس لیے ایپ خودکار نہیں کھولی گئی۔ آپ یہ ونڈو بند کر سکتے ہیں یا دستی طور پر ایپ کھول سکتے ہیں۔';
    desc.style.cssText = 'margin:0 0 18px;font-size:13px;line-height:1.6;color:#cbd5e1;';

    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

    var openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.textContent = 'ایپ کھولیں (Open NH POS Shop)';
    openBtn.style.cssText =
      'width:100%;padding:11px 16px;border:none;border-radius:12px;background:#10b981;color:#ffffff;font-size:13px;font-weight:700;cursor:pointer;';
    openBtn.addEventListener('click', function () {
      window.location.replace(buildCleanNonAutostartUrl());
    });

    var enableBtn = document.createElement('button');
    enableBtn.type = 'button';
    enableBtn.textContent = 'PC Auto-Open آن کریں اور کھولیں';
    enableBtn.style.cssText =
      'width:100%;padding:10px 16px;border:1px solid #475569;border-radius:12px;background:#0f172a;color:#e2e8f0;font-size:12px;font-weight:700;cursor:pointer;';
    enableBtn.addEventListener('click', function () {
      try {
        localStorage.setItem('taj_pos_pc_auto_open', 'true');
      } catch (e) {}
      window.location.replace(buildCleanNonAutostartUrl());
    });

    btnRow.appendChild(openBtn);
    btnRow.appendChild(enableBtn);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(btnRow);
    wrap.appendChild(card);
    root.appendChild(wrap);
  }

  try {
    if (detectDesktopForBootstrap()) {
      var storedAutoOpen = localStorage.getItem('taj_pos_pc_auto_open');
      if (storedAutoOpen === null) {
        localStorage.setItem('taj_pos_pc_auto_open', 'true');
        storedAutoOpen = 'true';
      }

      var qs = (window.location.search || '').toLowerCase();
      var isOsAutoLoginLaunch =
        qs.indexOf('os_login') !== -1 ||
        qs.indexOf('autostart') !== -1 ||
        qs.indexOf('startup') !== -1 ||
        (document.referrer && document.referrer.toLowerCase().indexOf('os-login') !== -1);

      if (isOsAutoLoginLaunch) {
        if (storedAutoOpen === 'false') {
          window.__NH_POS_AUTO_OPEN_BLOCKED__ = true;
          try {
            window.close();
          } catch (e) {}
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', renderAutoOpenBlockedScreen);
          } else {
            renderAutoOpenBlockedScreen();
          }
        } else {
          // Clean startup query params when ON so later manual refreshes won't re-trigger startup guard
          try {
            var cleanUrl = buildCleanNonAutostartUrl();
            window.history.replaceState(null, '', cleanUrl);
          } catch (e) {}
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
