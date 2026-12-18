/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  SimNetworkMeta,
  SimPackageRecord,
  getSimPackageAllowanceSpecs,
  sanitizeSimPackageShareLinks
} from '../services/simPackagesService';

export const DEFAULT_SIM_PACKAGE_WEBSITE_LINK = 'https://nhposshop.netlify.app';

function getEffectiveShareLinks(websiteLinks: string[]): string[] {
  const clean = sanitizeSimPackageShareLinks(websiteLinks);
  return clean.length > 0 ? clean : [DEFAULT_SIM_PACKAGE_WEBSITE_LINK];
}

export interface SimPackageSharePreviewPayload {
  record: SimPackageRecord;
  netMeta: SimNetworkMeta;
  categoryLabel: string;
  websiteLinks: string[];
  dataUrl: string;
  fileName: string;
  whatsappText: string;
  whatsappUrl: string;
}

function getHeroSummary(item: SimPackageRecord, categoryLabel: string): { value: string; label: string } {
  if (item.data_allowance && item.data_allowance.trim()) {
    return { value: item.data_allowance.trim(), label: 'INTERNET / DATA' };
  }
  if (item.on_net_mins && item.on_net_mins.trim()) {
    return { value: item.on_net_mins.trim(), label: 'ON-NET MINUTES' };
  }
  if (item.off_net_mins && item.off_net_mins.trim()) {
    return { value: item.off_net_mins.trim(), label: 'ALL-NET MINUTES' };
  }
  if (item.sms_allowance && item.sms_allowance.trim()) {
    return { value: item.sms_allowance.trim(), label: 'SMS BUNDLE' };
  }
  if (item.social_data && item.social_data.trim()) {
    return { value: item.social_data.trim(), label: 'SOCIAL DATA' };
  }
  if (item.gaming_data && item.gaming_data.trim()) {
    return { value: item.gaming_data.trim(), label: 'GAMING DATA' };
  }
  return {
    value: item.validity_label,
    label: (categoryLabel || 'MOBILE PACKAGE').toUpperCase()
  };
}

export function buildSimPackageWhatsAppText(
  item: SimPackageRecord,
  netMeta: SimNetworkMeta,
  websiteLinks: string[],
  viewerShopName?: string
): string {
  const effectiveLinks = getEffectiveShareLinks(websiteLinks);
  const lines: string[] = [];

  lines.push(`*NH POS Shop — ${netMeta.label} Offer*`);
  lines.push(`*${item.package_name}*`);
  lines.push(
    `Price: *Rs. ${item.price_rs.toLocaleString()}*${
      item.load_required_rs !== undefined ? ` (Load: Rs. ${item.load_required_rs.toLocaleString()})` : ''
    }`
  );
  lines.push(`Validity: ${item.validity_label}`);
  lines.push(`Subscribe Code: *${item.activation_code}*`);

  const specs = getSimPackageAllowanceSpecs(item);
  if (specs.length > 0) {
    lines.push('------------------------');
    for (const spec of specs) {
      lines.push(`- ${spec.label}: *${spec.value}*`);
    }
  }

  if (item.status_code) lines.push(`Check Status: ${item.status_code}`);
  if (item.unsubscribe_code) lines.push(`Unsubscribe: ${item.unsubscribe_code}`);
  if (item.region && item.region !== 'All Pakistan') lines.push(`Area: ${item.region}`);
  if (item.details_note) lines.push(`Note: ${item.details_note}`);

  lines.push('------------------------');
  if (viewerShopName && viewerShopName.trim()) {
    lines.push(`Shared by: ${viewerShopName.trim()}`);
  }
  lines.push('Powered by *NH POS Shop*');
  for (const link of effectiveLinks) {
    lines.push(`Website -> ${link}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function sanitizeFilePart(text: string): string {
  return (
    String(text || 'package')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42) || 'package'
  );
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array<ArrayBuffer> {
  const base64 = dataUrl.split(',')[1] || '';
  const binStr = atob(base64);
  const len = binStr.length;
  const buffer = new ArrayBuffer(len);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const raw = String(text || '').trim();
  if (!raw) return [];
  const words = raw.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        // Long token without spaces
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
          if (lines.length >= maxLines) break;
        }
        current = chunk;
      }
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -3)}...` : `${last}...`;
  }

  return lines;
}

/**
 * Renders ONE unified, crisp, branded SIM Package Share Card on an HTML5 canvas:
 * - Subtle dim diagonal + center "NH POS Shop" watermark in the card background
 * - Network-colored header banner, package title, validity & category
 * - Hero offer callout + bold Price badge
 * - All labeled specs (Data, On-Net, Other Net, SMS, Social Data + apps, Gaming + games, Custom Fields)
 * - High-contrast dark Dial Code strip
 * - Branded "NH POS Shop" + Super Admin website link(s) publicity footer
 */
export function renderSimPackageShareCardCanvas(
  item: SimPackageRecord,
  netMeta: SimNetworkMeta,
  categoryLabel: string,
  websiteLinks: string[],
  viewerShopName?: string
): HTMLCanvasElement {
  const effectiveLinks = getEffectiveShareLinks(websiteLinks);
  const specs = getSimPackageAllowanceSpecs(item);
  const hero = getHeroSummary(item, categoryLabel);

  const canvas = document.createElement('canvas');
  const outerW = 900;
  const outerPad = 32;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = outerW - outerPad * 2; // 836
  const innerX = cardX + 36;
  const innerW = cardW - 72; // 764

  // Pre-measure heights using a scratch context
  const ctx = canvas.getContext('2d')!;

  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  const titleLines = wrapTextLines(ctx, item.package_name, cardW - 72, 2);

  // Measure spec rows (2 columns)
  const colGap = 16;
  const colW = (innerW - colGap) / 2;
  const specBlocks = specs.map(spec => {
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    const valLines = wrapTextLines(ctx, spec.value, colW - 28, 3);
    const boxH = 44 + valLines.length * 25;
    return { spec, valLines, boxH };
  });

  const specRows: Array<{ left: (typeof specBlocks)[0]; right?: (typeof specBlocks)[0]; rowH: number }> = [];
  for (let i = 0; i < specBlocks.length; i += 2) {
    const left = specBlocks[i];
    const right = specBlocks[i + 1];
    const rowH = Math.max(left.boxH, right ? right.boxH : 0);
    specRows.push({ left, right, rowH });
  }

  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  const noteLines = item.details_note ? wrapTextLines(ctx, item.details_note, innerW - 28, 3) : [];
  const hasCodesStrip = Boolean(item.status_code || item.unsubscribe_code || (item.region && item.region !== 'All Pakistan'));

  const headerH = 98 + titleLines.length * 36;
  const heroBandH = 128;
  const specsTotalH =
    specRows.length > 0
      ? specRows.reduce((sum, r) => sum + r.rowH, 0) + (specRows.length - 1) * 14 + 16
      : 54;
  const dialBarH = 92;
  const metaH = hasCodesStrip ? 42 : 0;
  const noteH = noteLines.length > 0 ? 32 + noteLines.length * 24 : 0;
  const linkRowsH = 50 + effectiveLinks.length * 32;
  const footerH = 60 + linkRowsH + 22;

  const cardH = headerH + heroBandH + specsTotalH + dialBarH + metaH + noteH + footerH + 28;
  const totalH = cardH + outerPad * 2;

  canvas.width = outerW;
  canvas.height = totalH;

  // Outer canvas background
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, outerW, totalH);

  // Subtle card shadow
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  drawRoundedRectPath(ctx, cardX + 2, cardY + 8, cardW, cardH, 28);
  ctx.fill();
  ctx.restore();

  // Main white card surface + clip
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Dim diagonal background watermarks ("NH POS Shop") behind the body
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.048)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 42px system-ui, -apple-system, sans-serif';
  const wmStartY = cardY + headerH + 60;
  const wmEndY = cardY + cardH - 40;
  for (let wy = wmStartY; wy <= wmEndY; wy += 170) {
    for (let wx = cardX + 120; wx <= cardX + cardW - 60; wx += 340) {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(-0.34);
      ctx.fillText('NH POS Shop', 0, 0);
      ctx.restore();
    }
  }
  // Larger subtle center focal watermark
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.04)';
  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.translate(cardX + cardW / 2, cardY + headerH + (cardH - headerH) * 0.44);
  ctx.rotate(-0.3);
  ctx.fillText('NH POS Shop', 0, 0);
  ctx.restore();
  ctx.restore();

  // 1) Top Network-Branded Banner
  const accent = netMeta.accentHex || '#0F172A';
  ctx.fillStyle = accent;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Top subtle watermark inside banner too
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.font = '800 16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NH POS SHOP · OFFICIAL OFFER', innerX, cardY + 34);
  ctx.restore();

  // Validity pill top-right
  ctx.save();
  ctx.font = '800 17px system-ui, -apple-system, sans-serif';
  const valLabel = item.validity_label.toUpperCase();
  const valBadgeW = Math.min(280, ctx.measureText(valLabel).width + 30);
  drawRoundedRectPath(ctx, cardX + cardW - 36 - valBadgeW, cardY + 18, valBadgeW, 32, 10);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(valLabel, cardX + cardW - 36 - valBadgeW / 2, cardY + 34);
  ctx.restore();

  // Network & Category line
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${netMeta.label}  ·  ${categoryLabel}`, innerX, cardY + 66);

  // Package Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  let curY = cardY + 106;
  for (const tLine of titleLines) {
    ctx.fillText(tLine, innerX, curY);
    curY += 36;
  }

  // 2) Hero Highlight + Bold Price Split Section
  const heroY = cardY + headerH + 22;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(hero.label, innerX, heroY + 22);

  ctx.fillStyle = accent;
  ctx.font = '900 40px system-ui, -apple-system, sans-serif';
  const heroValueLines = wrapTextLines(ctx, hero.value, innerW - 265, 1);
  ctx.fillText(heroValueLines[0] || hero.value, innerX, heroY + 68);

  // Price card on right
  const priceBoxW = 240;
  const priceBoxH = item.load_required_rs !== undefined ? 92 : 80;
  const priceBoxX = innerX + innerW - priceBoxW;
  drawRoundedRectPath(ctx, priceBoxX, heroY + 2, priceBoxW, priceBoxH, 16);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.font = '800 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('PRICE (INCL. TAX)', priceBoxX + priceBoxW / 2, heroY + 26);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 31px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Rs. ${item.price_rs.toLocaleString()}`, priceBoxX + priceBoxW / 2, heroY + 62);

  if (item.load_required_rs !== undefined) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `Load Req: Rs. ${item.load_required_rs.toLocaleString()}`,
      priceBoxX + priceBoxW / 2,
      heroY + 83
    );
  }

  // Divider line
  let bodyY = cardY + headerH + heroBandH;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, bodyY);
  ctx.lineTo(innerX + innerW, bodyY);
  ctx.stroke();

  bodyY += 18;

  // 3) 2-Column Allowance Specs (Semi-transparent fill so dim "NH POS Shop" watermark shows behind)
  ctx.textAlign = 'left';
  if (specRows.length > 0) {
    for (const row of specRows) {
      const drawSpecCard = (blk: (typeof specBlocks)[0], bx: number, bw: number) => {
        drawRoundedRectPath(ctx, bx, bodyY, bw, row.rowH, 14);
        ctx.fillStyle = 'rgba(248, 250, 252, 0.84)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#64748B';
        ctx.font = '700 14px system-ui, -apple-system, sans-serif';
        ctx.fillText(blk.spec.label.toUpperCase(), bx + 14, bodyY + 24);

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 20px system-ui, -apple-system, sans-serif';
        let vy = bodyY + 50;
        for (const vLine of blk.valLines) {
          ctx.fillText(vLine, bx + 14, vy);
          vy += 25;
        }
      };

      if (row.right) {
        drawSpecCard(row.left, innerX, colW);
        drawSpecCard(row.right, innerX + colW + colGap, colW);
      } else {
        drawSpecCard(row.left, innerX, innerW);
      }
      bodyY += row.rowH + 14;
    }
    bodyY += 4;
  } else {
    ctx.fillStyle = '#475569';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${categoryLabel} · ${item.validity_label}`, innerX, bodyY + 22);
    bodyY += 46;
  }

  // 4) High-Contrast Dark Dial Code Bar
  drawRoundedRectPath(ctx, innerX, bodyY, innerW, 76, 16);
  ctx.fillStyle = '#0F172A';
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('SUBSCRIBE CODE', innerX + 22, bodyY + 44);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FCD34D';
  ctx.font = '900 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(item.activation_code, innerX + innerW - 22, bodyY + 48);

  bodyY += 92;

  // 5) Optional Status / Unsub / Region row
  if (hasCodesStrip) {
    const parts: string[] = [];
    if (item.status_code) parts.push(`Check: ${item.status_code}`);
    if (item.unsubscribe_code) parts.push(`Unsub: ${item.unsubscribe_code}`);
    if (item.region && item.region !== 'All Pakistan') parts.push(`Area: ${item.region}`);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(parts.join('   ·   '), innerX + 4, bodyY + 20);
    bodyY += 40;
  }

  // 6) Optional Details Note
  if (noteLines.length > 0) {
    drawRoundedRectPath(ctx, innerX, bodyY, innerW, 20 + noteLines.length * 24, 12);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#334155';
    ctx.font = '500 17px system-ui, -apple-system, sans-serif';
    let ny = bodyY + 24;
    for (const nLine of noteLines) {
      ctx.fillText(nLine, innerX + 14, ny);
      ny += 24;
    }
    bodyY += 32 + noteLines.length * 24;
  }

  // 7) Footer: Shop attribution + Branded "NH POS Shop" & Website Links Strip
  const footerTop = cardY + cardH - footerH;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footerTop);
  ctx.lineTo(innerX + innerW, footerTop);
  ctx.stroke();

  const shopDisplay = (viewerShopName || item.added_by_shop_name || 'NH POS Shop').trim();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Shared by: ${shopDisplay}`, innerX, footerTop + 34);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748B';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('NH POS Shop', innerX + innerW, footerTop + 34);

  // Bottom Publicity Bar with NH POS Shop + Website Link(s)
  const pubBoxY = footerTop + 52;
  const pubBoxH = linkRowsH;
  drawRoundedRectPath(ctx, innerX, pubBoxY, innerW, pubBoxH, 14);
  ctx.fillStyle = '#EEF2FF';
  ctx.fill();
  ctx.strokeStyle = '#C7D2FE';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Accent bar on left of publicity box
  drawRoundedRectPath(ctx, innerX, pubBoxY, 8, pubBoxH, 4);
  ctx.fillStyle = '#4F46E5';
  ctx.fill();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#312E81';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('POWERED BY NH POS SHOP', innerX + 22, pubBoxY + 30);

  let ly = pubBoxY + 60;
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  for (const link of effectiveLinks) {
    const linkLabel = `Website -> ${link}`;
    const displayLink = wrapTextLines(ctx, linkLabel, innerW - 44, 1)[0] || linkLabel;
    ctx.fillText(displayLink, innerX + 22, ly);
    ly += 32;
  }

  ctx.restore();

  // Crisp outer border around card
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.stroke();

  return canvas;
}

export function generateSimPackageShareCardPreview(
  item: SimPackageRecord,
  netMeta: SimNetworkMeta,
  categoryLabel: string,
  websiteLinks: string[],
  viewerShopName?: string
): SimPackageSharePreviewPayload {
  const effectiveLinks = getEffectiveShareLinks(websiteLinks);
  const canvas = renderSimPackageShareCardCanvas(
    item,
    netMeta,
    categoryLabel,
    effectiveLinks,
    viewerShopName
  );
  const dataUrl = canvas.toDataURL('image/png');
  const whatsappText = buildSimPackageWhatsAppText(item, netMeta, effectiveLinks, viewerShopName);
  const whatsappUrl = buildWhatsAppShareUrl(whatsappText);
  const fileName = `NH_POS_${sanitizeFilePart(netMeta.shortLabel)}_${sanitizeFilePart(item.package_name)}.png`;

  return {
    record: item,
    netMeta,
    categoryLabel,
    websiteLinks: effectiveLinks,
    dataUrl,
    fileName,
    whatsappText,
    whatsappUrl
  };
}

export function openExternalLinkViaAnchor(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    try {
      document.body.removeChild(link);
    } catch {}
  }, 500);
}

/**
 * Generates the unified NH POS Shop branded package PNG card synchronously
 * and immediately invokes native Share Sheet (sending PNG card + caption to WhatsApp on mobile),
 * or falls back cleanly to opening WhatsApp via `https://wa.me/?text=...` without using `window.open`.
 */
export async function shareSimPackageOnWhatsApp(
  preview: SimPackageSharePreviewPayload
): Promise<'shared_card' | 'opened_whatsapp' | 'cancelled'> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      const bytes = dataUrlToUint8Array(preview.dataUrl);
      const pngFile = new File([bytes], preview.fileName, { type: 'image/png' });
      if (navigator.canShare({ files: [pngFile] })) {
        await navigator.share({
          title: `${preview.netMeta.label} — ${preview.record.package_name}`,
          text: preview.whatsappText,
          files: [pngFile]
        });
        return 'shared_card';
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return 'cancelled';
    }
  }

  try {
    await navigator.clipboard?.writeText(preview.whatsappText);
  } catch {}

  openExternalLinkViaAnchor(preview.whatsappUrl);
  return 'opened_whatsapp';
}
