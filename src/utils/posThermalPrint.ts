/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PosBillPaymentMethod, PosPrintSettings } from '../types/pos';

export type ThermalPaperSize = '58mm' | '63mm' | '80mm' | 'a4' | 'custom';

export interface CustomPaperConfig {
  widthMm: number;
  marginMm: number;
  fontSizePx: number;
  footerNote?: string;
}

export interface ThermalReceiptPayload {
  shopName: string;
  shopCity?: string;
  shopPhone?: string;
  billId: string;
  customerName: string;
  customerPhone?: string;
  cashierName: string;
  paymentMethod?: PosBillPaymentMethod;
  createdAt: string;
  items: Array<{
    name: string;
    unitLabel?: string;
    qty: number;
    unitRate: number;
    lineTotal: number;
  }>;
  subtotal: number;
  discount: number;
  grandTotal: number;
  cashReceived: number;
  changeReturn: number;
  footerNote?: string;
}

export const POS_PRINT_SETTINGS_UPDATED_EVENT = 'nh_pos_print_settings_updated';

const PAPER_PREF_KEY = 'nh_pos_thermal_paper_size_v1';
const CUSTOM_PAPER_KEY = 'nh_pos_custom_paper_config_v1';

export const DEFAULT_CUSTOM_PAPER_CONFIG: CustomPaperConfig = {
  widthMm: 76,
  marginMm: 2,
  fontSizePx: 10.5,
  footerNote: ''
};

export function clampCustomPaperConfig(raw?: Partial<CustomPaperConfig> | null): CustomPaperConfig {
  const widthRaw = Number(raw?.widthMm);
  const marginRaw = Number(raw?.marginMm);
  const fontRaw = Number(raw?.fontSizePx);
  const widthMm = Number.isFinite(widthRaw)
    ? Math.max(40, Math.min(210, Math.round(widthRaw * 10) / 10))
    : DEFAULT_CUSTOM_PAPER_CONFIG.widthMm;
  const maxSafeMargin = Math.max(0, Math.floor((widthMm - 32) / 2));
  const marginMm = Number.isFinite(marginRaw)
    ? Math.max(0, Math.min(Math.min(15, maxSafeMargin), Math.round(marginRaw * 10) / 10))
    : DEFAULT_CUSTOM_PAPER_CONFIG.marginMm;
  const fontSizePx = Number.isFinite(fontRaw)
    ? Math.max(8, Math.min(16, Math.round(fontRaw * 2) / 2))
    : DEFAULT_CUSTOM_PAPER_CONFIG.fontSizePx;
  const footerNote = typeof raw?.footerNote === 'string' ? raw.footerNote.trim().slice(0, 160) : '';
  return { widthMm, marginMm, fontSizePx, footerNote };
}

export function getSavedThermalPaperSize(): ThermalPaperSize {
  try {
    const raw = localStorage.getItem(PAPER_PREF_KEY);
    if (raw === '58mm' || raw === '63mm' || raw === '80mm' || raw === 'a4' || raw === 'custom') {
      return raw;
    }
  } catch {}
  return '58mm';
}

export function saveThermalPaperSize(size: ThermalPaperSize): void {
  try {
    localStorage.setItem(PAPER_PREF_KEY, size);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(POS_PRINT_SETTINGS_UPDATED_EVENT));
    }
  } catch {}
}

export function getSavedCustomPaperConfig(): CustomPaperConfig {
  try {
    const raw = localStorage.getItem(CUSTOM_PAPER_KEY);
    if (raw) {
      return clampCustomPaperConfig(JSON.parse(raw));
    }
  } catch {}
  return { ...DEFAULT_CUSTOM_PAPER_CONFIG };
}

export function saveCustomPaperConfig(cfg: Partial<CustomPaperConfig>): CustomPaperConfig {
  const normalized = clampCustomPaperConfig(cfg);
  try {
    localStorage.setItem(CUSTOM_PAPER_KEY, JSON.stringify(normalized));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(POS_PRINT_SETTINGS_UPDATED_EVENT));
    }
  } catch {}
  return normalized;
}

export function resolveShopPrintSettings(shopSettings?: PosPrintSettings | null): {
  paperSize: ThermalPaperSize;
  customConfig: CustomPaperConfig;
} {
  if (shopSettings && shopSettings.defaultPaperSize) {
    const validSize: ThermalPaperSize =
      shopSettings.defaultPaperSize === '58mm' ||
      shopSettings.defaultPaperSize === '63mm' ||
      shopSettings.defaultPaperSize === '80mm' ||
      shopSettings.defaultPaperSize === 'a4' ||
      shopSettings.defaultPaperSize === 'custom'
        ? shopSettings.defaultPaperSize
        : getSavedThermalPaperSize();
    return {
      paperSize: validSize,
      customConfig: clampCustomPaperConfig({
        widthMm: shopSettings.customWidthMm,
        marginMm: shopSettings.customMarginMm,
        fontSizePx: shopSettings.customFontSizePx,
        footerNote: shopSettings.footerNote
      })
    };
  }
  return {
    paperSize: getSavedThermalPaperSize(),
    customConfig: getSavedCustomPaperConfig()
  };
}

export function getPaperSizeDisplayLabel(
  size: ThermalPaperSize,
  customConfig?: Partial<CustomPaperConfig>
): string {
  if (size === 'custom') {
    const cfg = clampCustomPaperConfig(customConfig || getSavedCustomPaperConfig());
    return `Custom (${cfg.widthMm}mm)`;
  }
  return size.toUpperCase();
}

export function getPaymentMethodLabel(method?: PosBillPaymentMethod): string {
  switch (method) {
    case 'jazzcash':
      return 'JazzCash';
    case 'easypaisa':
      return 'EasyPaisa';
    case 'bank':
      return 'Bank Transfer';
    case 'udhar':
      return 'Udhar / Credit';
    case 'cash':
    default:
      return 'Cash';
  }
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatReceiptDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

/**
 * Generates clean WhatsApp-ready plain text summary of an item-wise POS bill.
 */
export function buildWhatsAppBillText(bill: ThermalReceiptPayload): string {
  const lines: string[] = [];
  lines.push(`*${bill.shopName}*`);
  if (bill.shopCity) lines.push(bill.shopCity);
  if (bill.shopPhone) lines.push(`Tel: ${bill.shopPhone}`);
  lines.push('------------------------');
  lines.push(`Bill No: #${bill.billId}`);
  lines.push(`Date: ${formatReceiptDate(bill.createdAt)}`);
  lines.push(`Customer: ${bill.customerName}`);
  if (bill.customerPhone) lines.push(`Phone: ${bill.customerPhone}`);
  lines.push(`Payment: ${getPaymentMethodLabel(bill.paymentMethod)}`);
  lines.push('------------------------');
  bill.items.forEach((it, idx) => {
    lines.push(
      `${idx + 1}. ${it.name} (${it.qty} ${it.unitLabel || 'Pcs'} x Rs.${it.unitRate.toLocaleString()}) = Rs.${it.lineTotal.toLocaleString()}`
    );
  });
  lines.push('------------------------');
  lines.push(`Subtotal: Rs. ${bill.subtotal.toLocaleString()}`);
  if (bill.discount > 0) {
    lines.push(`Discount: - Rs. ${bill.discount.toLocaleString()}`);
  }
  lines.push(`*GRAND TOTAL: Rs. ${bill.grandTotal.toLocaleString()}*`);
  lines.push(`Paid: Rs. ${bill.cashReceived.toLocaleString()}`);
  if (bill.changeReturn > 0) {
    lines.push(`Change Return: Rs. ${bill.changeReturn.toLocaleString()}`);
  }
  const remainingDue = Math.max(0, Math.round((bill.grandTotal - bill.cashReceived) * 100) / 100);
  if (remainingDue > 0) {
    lines.push(`Remaining Due: Rs. ${remainingDue.toLocaleString()}`);
  }
  lines.push('------------------------');
  lines.push(bill.footerNote || 'Shukriya! Dobara tashreef laayein.');
  return lines.join('\n');
}

/**
 * Builds the exact self-contained printable HTML document for 58mm, 63mm, 80mm, A4, or Custom mm paper.
 */
export function buildThermalReceiptHtml(
  bill: ThermalReceiptPayload,
  paperSize: ThermalPaperSize,
  customConfigOverride?: Partial<CustomPaperConfig>
): string {
  const customCfg = clampCustomPaperConfig(customConfigOverride || getSavedCustomPaperConfig());

  const is58 = paperSize === '58mm';
  const is63 = paperSize === '63mm';
  const is80 = paperSize === '80mm';
  const isCustom = paperSize === 'custom';
  const isWideInvoice = paperSize === 'a4' || (isCustom && customCfg.widthMm >= 140);
  const isThermal = !isWideInvoice;
  const useCompactTwoLineItems = is58 || (isCustom && customCfg.widthMm <= 60);

  // Accurate printable widths accounting for standard thermal printhead margins
  const pageRule = is58
    ? 'size: 58mm auto; margin: 0;'
    : is63
    ? 'size: 63mm auto; margin: 0;'
    : is80
    ? 'size: 80mm auto; margin: 0;'
    : isCustom
    ? `size: ${customCfg.widthMm}mm auto; margin: 0;`
    : 'size: A4 portrait; margin: 12mm;';

  const contentWidth = is58
    ? '52mm'
    : is63
    ? '57mm'
    : is80
    ? '72mm'
    : isCustom
    ? `${Math.max(32, Math.round((customCfg.widthMm - customCfg.marginMm * 2) * 10) / 10)}mm`
    : '180mm';

  const baseFontSize = is58
    ? '10px'
    : is63
    ? '10.5px'
    : is80
    ? '11.5px'
    : isCustom
    ? `${customCfg.fontSizePx}px`
    : '13px';

  const titleFontSize = is58
    ? '13px'
    : is63
    ? '14px'
    : is80
    ? '16px'
    : isCustom
    ? `${Math.round((customCfg.fontSizePx + (customCfg.widthMm >= 100 ? 5 : 3)) * 10) / 10}px`
    : '22px';

  const grandTotalSize = is58
    ? '13px'
    : is63
    ? '14px'
    : is80
    ? '15px'
    : isCustom
    ? `${Math.round((customCfg.fontSizePx + 3) * 10) / 10}px`
    : '18px';

  const paperLabel = isCustom ? `CUSTOM ${customCfg.widthMm}MM` : paperSize.toUpperCase();
  const resolvedFooter =
    (bill.footerNote && bill.footerNote.trim()) ||
    (customCfg.footerNote && customCfg.footerNote.trim()) ||
    'Shukriya! Dobara tashreef laayein.';

  const itemsHtml = useCompactTwoLineItems
    ? // Ultra-clean 2-line layout per item for <=60mm so long product names NEVER clip or crush numbers
      bill.items
        .map(
          (it, idx) => `
        <div class="item-block">
          <div class="item-name">${idx + 1}. ${escapeHtml(it.name)}</div>
          <div class="item-calc">
            <span>${it.qty} ${escapeHtml(it.unitLabel || '')} x ${it.unitRate.toLocaleString()}</span>
            <strong>${it.lineTotal.toLocaleString()}</strong>
          </div>
        </div>`
        )
        .join('')
    : // 63mm / 80mm / Custom >60mm / A4 structured 4-column table
      `<table class="items-table">
        <thead>
          <tr>
            <th class="col-name">ITEM</th>
            <th class="col-qty">QTY</th>
            <th class="col-rate">RATE</th>
            <th class="col-total">TOTAL</th>
          </tr>
        </thead>
        <tbody>
          ${bill.items
            .map(
              it => `
            <tr>
              <td class="col-name">${escapeHtml(it.name)}</td>
              <td class="col-qty">${it.qty}</td>
              <td class="col-rate">${it.unitRate.toLocaleString()}</td>
              <td class="col-total"><strong>${it.lineTotal.toLocaleString()}</strong></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;

  const remainingDue = Math.max(0, Math.round((bill.grandTotal - bill.cashReceived) * 100) / 100);

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Bill #${escapeHtml(bill.billId)}</title>
<style>
  @page {
    ${pageRule}
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #000000;
    font-family: ${isThermal ? "'Courier New', 'Lucida Console', monospace" : "system-ui, -apple-system, sans-serif"};
    font-size: ${baseFontSize};
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
  }
  .slip {
    width: ${contentWidth};
    margin: 0 auto;
    padding: ${isThermal ? (isCustom ? '2.5mm 0 6mm' : '2.5mm 1.5mm 6mm') : '4mm 2mm'};
  }
  .center { text-align: center; }
  .shop-name {
    font-family: system-ui, -apple-system, sans-serif;
    font-size: ${titleFontSize};
    font-weight: 800;
    letter-spacing: -0.01em;
    margin: 0 0 2px;
  }
  .muted { color: #222222; font-size: ${useCompactTwoLineItems ? '9px' : '10px'}; }
  .hr {
    border: 0;
    border-top: 1px dashed #000000;
    margin: ${isThermal ? '5px 0' : '10px 0'};
  }
  .hr-solid {
    border: 0;
    border-top: 1.5px solid #000000;
    margin: ${isThermal ? '5px 0' : '10px 0'};
  }
  .meta-row {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    margin: 1.5px 0;
  }
  .item-block {
    padding: 3px 0;
    border-bottom: 1px dotted #999999;
  }
  .item-block:last-child { border-bottom: 0; }
  .item-name {
    font-weight: 700;
    word-break: break-word;
  }
  .item-calc {
    display: flex;
    justify-content: space-between;
    margin-top: 1px;
  }
  .items-table {
    width: 100%;
    border-collapse: collapse;
    margin: 2px 0;
  }
  .items-table th {
    border-bottom: 1px solid #000000;
    padding: 3px 2px;
    font-size: ${is63 ? '9px' : '10px'};
    font-weight: 800;
  }
  .items-table td {
    padding: ${isThermal ? '3px 2px' : '6px 4px'};
    border-bottom: 1px dotted #cccccc;
    vertical-align: top;
  }
  .col-name { text-align: left; word-break: break-word; }
  .col-qty { text-align: center; white-space: nowrap; }
  .col-rate { text-align: right; white-space: nowrap; }
  .col-total { text-align: right; white-space: nowrap; }
  .grand-row {
    display: flex;
    justify-content: space-between;
    font-size: ${grandTotalSize};
    font-weight: 900;
    margin: 4px 0;
  }
  .barcode-text {
    letter-spacing: 2px;
    font-size: ${useCompactTwoLineItems ? '9px' : '10px'};
    margin-top: 4px;
  }
  .footer-msg {
    margin-top: 6px;
    font-weight: 600;
    font-size: ${useCompactTwoLineItems ? '9.5px' : '11px'};
  }
</style>
</head>
<body>
  <div class="slip">
    <div class="center">
      <div class="shop-name">${escapeHtml(bill.shopName)}</div>
      ${bill.shopCity ? `<div class="muted">${escapeHtml(bill.shopCity)}</div>` : ''}
      ${bill.shopPhone ? `<div class="muted">Tel: ${escapeHtml(bill.shopPhone)}</div>` : ''}
    </div>

    <hr class="hr" />

    <div class="meta-row"><span>Bill No:</span><strong>#${escapeHtml(bill.billId)}</strong></div>
    <div class="meta-row"><span>Date:</span><span>${escapeHtml(formatReceiptDate(bill.createdAt))}</span></div>
    <div class="meta-row"><span>Customer:</span><strong>${escapeHtml(bill.customerName)}</strong></div>
    ${bill.customerPhone ? `<div class="meta-row"><span>Phone:</span><span>${escapeHtml(bill.customerPhone)}</span></div>` : ''}
    <div class="meta-row"><span>Payment:</span><strong>${escapeHtml(getPaymentMethodLabel(bill.paymentMethod))}</strong></div>
    <div class="meta-row"><span>Cashier:</span><span>${escapeHtml(bill.cashierName)}</span></div>

    <hr class="hr" />

    ${itemsHtml}

    <hr class="hr" />

    <div class="meta-row"><span>Items (${bill.items.reduce((a, b) => a + b.qty, 0)}):</span><span>Rs. ${bill.subtotal.toLocaleString()}</span></div>
    ${bill.discount > 0 ? `<div class="meta-row"><span>Discount:</span><span>- Rs. ${bill.discount.toLocaleString()}</span></div>` : ''}

    <hr class="hr-solid" />
    <div class="grand-row">
      <span>GRAND TOTAL</span>
      <span>Rs. ${bill.grandTotal.toLocaleString()}</span>
    </div>
    <hr class="hr-solid" />

    <div class="meta-row"><span>Paid (${escapeHtml(getPaymentMethodLabel(bill.paymentMethod))}):</span><span>Rs. ${bill.cashReceived.toLocaleString()}</span></div>
    ${bill.changeReturn > 0 ? `<div class="meta-row"><strong>Change Return:</strong><strong>Rs. ${bill.changeReturn.toLocaleString()}</strong></div>` : ''}
    ${remainingDue > 0 ? `<div class="meta-row"><strong>Remaining Due:</strong><strong>Rs. ${remainingDue.toLocaleString()}</strong></div>` : ''}

    <hr class="hr" />

    <div class="center">
      <div class="barcode-text">*${escapeHtml(bill.billId)}*</div>
      <div class="footer-msg">${escapeHtml(resolvedFooter)}</div>
      <div class="muted" style="margin-top:3px;">Paper: ${paperLabel}</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Prints an exact-width receipt (58mm, 63mm, 80mm, A4, or Custom mm paper)
 * using an isolated hidden iframe so no sidebar/page chrome leaks onto the slip
 * and no popup blocker (window.open) is triggered.
 */
export function printThermalPosReceipt(
  bill: ThermalReceiptPayload,
  paperSize: ThermalPaperSize,
  customConfigOverride?: Partial<CustomPaperConfig>
): boolean {
  if (typeof document === 'undefined') return false;

  const html = buildThermalReceiptHtml(bill, paperSize, customConfigOverride);

  // Clean up any previous print iframe
  const prevFrame = document.getElementById('nh-pos-thermal-print-frame');
  if (prevFrame) prevFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'nh-pos-thermal-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.print();
    }
    setTimeout(() => {
      try {
        iframe.remove();
      } catch {}
    }, 60_000);
  };

  // Allow layout to settle before triggering print
  setTimeout(triggerPrint, 180);
  return true;
}

/**
 * Plays a crisp, unobtrusive short POS scanner confirmation beep via Web Audio API.
 */
export function playPosScanBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.085);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 150);
  } catch {}
}

/**
 * Evaluates an item's expiry status using normalized local calendar days (no timezone off-by-one).
 */
export function evaluateItemExpiry(
  expiryDate?: string,
  alertDaysInput?: number,
  nowRef: Date = new Date()
): {
  expiryDate: string;
  alertDays: number;
  daysLeft: number | null;
  status: 'none' | 'expired' | 'expiring_soon' | 'ok';
} {
  const cleanDate = (expiryDate || '').trim();
  const alertDays =
    typeof alertDaysInput === 'number' && Number.isFinite(alertDaysInput) && alertDaysInput >= 0
      ? Math.floor(alertDaysInput)
      : 15;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return { expiryDate: '', alertDays, daysLeft: null, status: 'none' };
  }

  const [y, m, d] = cleanDate.split('-').map(Number);
  const expLocal = new Date(y, m - 1, d);
  if (
    Number.isNaN(expLocal.getTime()) ||
    expLocal.getFullYear() !== y ||
    expLocal.getMonth() !== m - 1 ||
    expLocal.getDate() !== d
  ) {
    return { expiryDate: '', alertDays, daysLeft: null, status: 'none' };
  }

  const todayLocal = new Date(nowRef.getFullYear(), nowRef.getMonth(), nowRef.getDate());
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.round((expLocal.getTime() - todayLocal.getTime()) / msPerDay);

  if (daysLeft < 0) {
    return { expiryDate: cleanDate, alertDays, daysLeft, status: 'expired' };
  }
  if (daysLeft <= alertDays) {
    return { expiryDate: cleanDate, alertDays, daysLeft, status: 'expiring_soon' };
  }
  return { expiryDate: cleanDate, alertDays, daysLeft, status: 'ok' };
}
