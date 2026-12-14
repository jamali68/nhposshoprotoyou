/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const BASE_TITLE = 'NH POS Shop – Free Karyana POS, JazzCash & Load Software';
const BASE_DESCRIPTION =
  'NH POS Shop: free Karyana POS, inventory, JazzCash sending & receiving, Jazz/Zong/Ufone/Telenor load register, daily cash book & khata software app.';

const VIEW_TITLE_MAP: Record<string, string> = {
  dashboard: 'Dashboard – NH POS Shop',
  daily_cash: 'Daily Cash Book – NH POS Shop',
  back_cash: 'Back Cash Manager – NH POS Shop',
  easyload: 'Easy Load Ledger – NH POS Shop',
  bottle_stock: 'Bottle Stock & Crates – NH POS Shop',
  items_price: 'Items Price List – NH POS Shop',
  wholesaler: 'Wholesaler Ledger – NH POS Shop',
  customer: 'Customer Khata – NH POS Shop',
  pos: 'POS Billing Counter – NH POS Shop',
  monthly_summary: 'Monthly Summary & Profit – NH POS Shop',
  staff_management: 'Staff & Permissions – NH POS Shop',
  permissions: 'Staff & Permissions – NH POS Shop',
  google_drive_vault: '15GB Google Drive Vault – NH POS Shop',
  reminders: 'Reminders & Alerts – NH POS Shop',
  expenses: 'Expenses – NH POS Shop',
  edit_logs: 'Edit History Logs – NH POS Shop',
  deleted_history: 'Deleted Logs – NH POS Shop',
  reports: 'Reports Center – NH POS Shop',
  user_guide: 'User Guide & Training – NH POS Shop',
  video_guide: 'Video Guide – NH POS Shop',
  packages_info: 'Packages Information – NH POS Shop',
  super_admin: 'Super Admin Portal – NH POS Shop'
};

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(url: string): void {
  if (typeof document === 'undefined') return;
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

/**
 * Synchronizes dynamic `<title>`, canonical URL, `og:url`, `og:image`, and robots directive
 * cleanly across Landing Page, Sign In, and authenticated POS views.
 */
export function syncPageSeoMetadata(options: {
  screen: 'landing' | 'login' | 'app';
  activeView?: string;
}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const isLocalHost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const currentUrl = isLocalHost
    ? 'https://nhposshop.netlify.app/'
    : `${window.location.origin}${window.location.pathname}`;
  const originBase = isLocalHost ? 'https://nhposshop.netlify.app' : window.location.origin;
  const ogImageUrl = `${originBase.replace(/\/$/, '')}/og-image.jpg`;

  upsertCanonicalLink(currentUrl);
  upsertMetaTag('property', 'og:url', currentUrl);
  upsertMetaTag('property', 'og:image', ogImageUrl);
  upsertMetaTag('name', 'twitter:image', ogImageUrl);

  if (options.screen === 'landing') {
    document.title = BASE_TITLE;
    upsertMetaTag('name', 'description', BASE_DESCRIPTION);
    upsertMetaTag('property', 'og:title', BASE_TITLE);
    upsertMetaTag('property', 'og:description', BASE_DESCRIPTION);
    upsertMetaTag('name', 'twitter:title', BASE_TITLE);
    upsertMetaTag('name', 'twitter:description', BASE_DESCRIPTION);
    upsertMetaTag(
      'name',
      'robots',
      'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );
    return;
  }

  if (options.screen === 'login') {
    const loginTitle = 'Sign In or Create Shop – NH POS Shop';
    document.title = loginTitle;
    upsertMetaTag('property', 'og:title', loginTitle);
    upsertMetaTag('name', 'twitter:title', loginTitle);
    upsertMetaTag('name', 'robots', 'noindex, follow');
    return;
  }

  const viewTitle =
    (options.activeView && VIEW_TITLE_MAP[options.activeView]) || BASE_TITLE;
  document.title = viewTitle;
  upsertMetaTag('name', 'robots', 'noindex, nofollow');
}
