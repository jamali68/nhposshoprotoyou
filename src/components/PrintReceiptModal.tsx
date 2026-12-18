/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { MessageCircle, Printer, X, Check } from 'lucide-react';
import { TajLogo } from './TajLogo';
import { usePOS } from '../context/POSContext';
import {
  LedgerExportPayload,
  shareLedgerOnWhatsApp
} from '../utils/ledgerExport';

export type ReceiptPaperSize = 'thermal' | 'a4' | 'legal';

interface PrintReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  billNumber?: string;
  customerName?: string;
  partyLabel?: string;
  dateStr?: string;
  items: Array<{ name: string; price: number; qty: number }>;
  totalAmount: number;
  paidAmount?: number;
  remainingBalance?: number;
  shopName?: string;
  shopPhone?: string;
  ledgerPayload?: LedgerExportPayload;
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEntryAmountLabel(entry: LedgerExportPayload['entries'][number]): {
  text: string;
  color: string;
} {
  if (entry.amountLabel) {
    const colorMap: Record<string, string> = {
      emerald: '#047857',
      rose: '#be123c',
      blue: '#1d4ed8',
      slate: '#475569'
    };
    return {
      text: entry.amountLabel,
      color: colorMap[entry.amountTone || 'slate'] || '#0f172a'
    };
  }
  const amt = Number(entry.amount) || 0;
  if (amt === 0 || entry.type === 'opening') {
    return { text: `Rs. ${amt.toLocaleString()} (Opening)`, color: '#475569' };
  }
  if (entry.type === 'in') {
    return { text: `Received: - Rs. ${amt.toLocaleString()}`, color: '#047857' };
  }
  return { text: `Given: + Rs. ${amt.toLocaleString()}`, color: '#be123c' };
}

function printHtmlViaIframe(html: string): void {
  const prev = document.getElementById('nh-pos-receipt-print-frame');
  if (prev) prev.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'nh-pos-receipt-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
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
  }, 180);
}

export const PrintReceiptModal: React.FC<PrintReceiptModalProps> = ({
  isOpen,
  onClose,
  billNumber = 'BILL-001',
  customerName = 'Counter Customer',
  partyLabel = 'Customer',
  dateStr = new Date().toLocaleDateString('en-GB'),
  items,
  totalAmount,
  paidAmount = totalAmount,
  remainingBalance = 0,
  shopName,
  shopPhone,
  ledgerPayload
}) => {
  const { currentShop, currentUser } = usePOS();
  const [paperSize, setPaperSize] = useState<ReceiptPaperSize>('thermal');
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  const resolvedShopName = (
    shopName ||
    ledgerPayload?.shopName ||
    currentShop?.shop_name ||
    currentUser?.shopName ||
    'NH POS Shop'
  ).trim();

  const resolvedShopPhone = (
    shopPhone ||
    ledgerPayload?.shopPhone ||
    currentShop?.phone ||
    ''
  ).trim();

  const effectiveLedgerPayload: LedgerExportPayload = useMemo(() => {
    if (ledgerPayload) {
      return {
        ...ledgerPayload,
        shopName: resolvedShopName,
        shopPhone: resolvedShopPhone || ledgerPayload.shopPhone,
        invoiceNumber: billNumber
      };
    }
    return {
      shopName: resolvedShopName,
      shopPhone: resolvedShopPhone || undefined,
      partyTypeLabel: partyLabel,
      partyName: customerName,
      invoiceNumber: billNumber,
      totalGivenLabel: 'Total Bill',
      totalReceivedLabel: 'Paid Amount',
      remainingLabel: 'Remaining Balance',
      totalGiven: totalAmount,
      totalReceived: paidAmount,
      remaining: remainingBalance,
      entries: items.map(it => ({
        description: `${it.name}${it.qty > 1 ? ` (x${it.qty})` : ''}`,
        date: dateStr,
        type: 'out',
        amount: it.price * it.qty,
        amountLabel: `Rs. ${(it.price * it.qty).toLocaleString()}`,
        amountTone: 'slate' as const
      }))
    };
  }, [
    ledgerPayload,
    resolvedShopName,
    resolvedShopPhone,
    billNumber,
    partyLabel,
    customerName,
    totalAmount,
    paidAmount,
    remainingBalance,
    items,
    dateStr
  ]);

  if (!isOpen) return null;

  const isSheetMode = paperSize === 'a4' || paperSize === 'legal';

  const buildThermalPrintHtml = (): string => {
    const itemRows = items
      .map(
        it => `
        <tr>
          <td style="padding:3px 0;font-weight:600;word-break:break-word;">${escapeHtml(it.name)}</td>
          <td style="padding:3px 4px;text-align:center;">${it.qty}</td>
          <td style="padding:3px 0;text-align:right;font-weight:700;">Rs. ${(it.price * it.qty).toLocaleString()}</td>
        </tr>`
      )
      .join('');

    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(resolvedShopName)} - ${escapeHtml(billNumber)}</title>
  <style>
    @page { size: 80mm auto; margin: 3mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      width: 74mm;
      margin: 0 auto;
      padding: 2mm 1mm;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      color: #0f172a;
      background: #ffffff;
    }
    .center { text-align: center; }
    .shop-title {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 16px;
      font-weight: 900;
      margin: 0 0 2px;
      color: #0f172a;
      line-height: 1.2;
    }
    .shop-phone { font-size: 10px; color: #475569; margin: 0; }
    .sep { border-top: 1px dashed #94a3b8; margin: 8px 0; }
    .meta-row { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; font-size: 10.5px; }
    .meta-label { color: #475569; }
    .meta-val { font-weight: 700; text-align: right; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th {
      text-align: left;
      font-size: 9.5px;
      color: #475569;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 3px;
    }
    .tot-row { display: flex; justify-content: space-between; margin: 3px 0; font-size: 11px; }
    .grand { font-size: 13px; font-weight: 900; border-top: 1.5px solid #0f172a; padding-top: 5px; margin-top: 4px; }
    .rem { color: #be123c; font-weight: 800; }
    .barcode {
      height: 26px;
      width: 170px;
      margin: 6px auto 4px;
      background: repeating-linear-gradient(90deg,#000,#000 2px,#fff 2px,#fff 4px,#000 4px,#000 7px,#fff 7px,#fff 9px);
    }
    .footer-brand { font-family: system-ui, -apple-system, sans-serif; font-size: 10px; font-weight: 800; color: #0f172a; margin: 4px 0 2px; }
    .footer-thanks { font-family: system-ui, -apple-system, sans-serif; font-size: 10px; color: #334155; margin: 0; }
  </style>
</head>
<body>
  <div class="center">
    <h1 class="shop-title">${escapeHtml(resolvedShopName)}</h1>
    ${resolvedShopPhone ? `<p class="shop-phone">Tel: ${escapeHtml(resolvedShopPhone)}</p>` : ''}
  </div>
  <div class="sep"></div>
  <div>
    <div class="meta-row"><span class="meta-label">Invoice:</span><span class="meta-val">${escapeHtml(billNumber)}</span></div>
    <div class="meta-row"><span class="meta-label">${escapeHtml(partyLabel)}:</span><span class="meta-val">${escapeHtml(customerName)}</span></div>
    ${effectiveLedgerPayload.partyPhone ? `<div class="meta-row"><span class="meta-label">Phone:</span><span class="meta-val">${escapeHtml(effectiveLedgerPayload.partyPhone)}</span></div>` : ''}
    <div class="meta-row"><span class="meta-label">Date/Time:</span><span class="meta-val">${escapeHtml(dateStr)}</span></div>
  </div>
  <div class="sep"></div>
  <table>
    <thead>
      <tr>
        <th style="width:52%;">ITEM</th>
        <th style="width:16%;text-align:center;">QTY</th>
        <th style="width:32%;text-align:right;">TOTAL</th>
      </tr>
    </thead>
    <tbody>${itemRows}</tbody>
  </table>
  <div class="sep"></div>
  <div>
    <div class="tot-row grand"><span>GRAND TOTAL:</span><span>Rs. ${totalAmount.toLocaleString()}</span></div>
    <div class="tot-row"><span>${escapeHtml(effectiveLedgerPayload.totalReceivedLabel)}:</span><span>Rs. ${paidAmount.toLocaleString()}</span></div>
    ${remainingBalance > 0 ? `<div class="tot-row rem"><span>${escapeHtml(effectiveLedgerPayload.remainingLabel)}:</span><span>Rs. ${remainingBalance.toLocaleString()}</span></div>` : ''}
  </div>
  <div class="sep"></div>
  <div class="center">
    <div class="barcode"></div>
    <div style="font-size:9.5px;letter-spacing:1.5px;color:#475569;">*${escapeHtml(billNumber)}*</div>
    <p class="footer-brand">Powered by NH POS Shop</p>
    <p class="footer-thanks">Thanks for Visiting and Purchasing</p>
  </div>
</body>
</html>`;
  };

  const buildSheetPrintHtml = (targetSize: 'a4' | 'legal'): string => {
    const pageCssSize = targetSize === 'legal' ? 'legal portrait' : 'A4 portrait';
    const entries = effectiveLedgerPayload.entries;
    const rowsHtml =
      entries.length > 0
        ? entries
            .map((entry, idx) => {
              const formatted = formatEntryAmountLabel(entry);
              const typeBadge =
                entry.amount === 0 || entry.type === 'opening'
                  ? 'OPENING'
                  : entry.type === 'in'
                  ? 'RECEIVED / IN'
                  : 'BILLED / OUT';
              return `
              <tr>
                <td style="text-align:center;color:#64748b;font-family:monospace;">${idx + 1}</td>
                <td style="white-space:nowrap;font-family:monospace;">${escapeHtml(entry.date)}</td>
                <td style="font-weight:600;color:#0f172a;word-break:break-word;">${escapeHtml(entry.description)}</td>
                <td style="color:#475569;">${escapeHtml(entry.by || '-')}</td>
                <td style="text-align:center;font-size:9px;font-weight:700;color:#334155;">${typeBadge}</td>
                <td style="text-align:right;font-weight:800;font-family:monospace;white-space:nowrap;color:${formatted.color};">${escapeHtml(formatted.text)}</td>
              </tr>`;
            })
            .join('')
        : `<tr><td colspan="6" style="text-align:center;padding:18px;color:#64748b;">No transactions recorded yet.</td></tr>`;

    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(resolvedShopName)} - ${escapeHtml(billNumber)} (${targetSize.toUpperCase()})</title>
  <style>
    @page { size: ${pageCssSize}; margin: 8mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      margin: 0;
      padding: 0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 10.5px;
      line-height: 1.3;
    }
    .header {
      background: #0f172a;
      color: #ffffff;
      padding: 12px 16px;
      border-radius: 8px;
      border-top: 4px solid #10b981;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 10px;
    }
    .shop-name { font-size: 20px; font-weight: 900; margin: 0; letter-spacing: -0.2px; }
    .shop-sub { font-size: 10px; color: #cbd5e1; margin: 3px 0 0; }
    .inv-box { text-align: right; }
    .inv-badge {
      display: inline-block;
      background: #10b981;
      color: #052e16;
      font-family: monospace;
      font-weight: 900;
      font-size: 12px;
      padding: 3px 9px;
      border-radius: 5px;
    }
    .inv-date { font-size: 10px; color: #cbd5e1; margin-top: 4px; }
    .party-strip {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      margin-bottom: 10px;
      font-size: 10.5px;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 10px;
    }
    .sum-card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 7px 10px;
      text-align: center;
      background: #ffffff;
    }
    .sum-label { font-size: 9.5px; font-weight: 700; color: #475569; text-transform: uppercase; }
    .sum-val { font-size: 14px; font-weight: 900; font-family: monospace; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th {
      background: #1e293b;
      color: #ffffff;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 5px 7px;
      text-align: left;
      border: 1px solid #1e293b;
    }
    td {
      padding: 4.5px 7px;
      border-bottom: 1px solid #e2e8f0;
      border-left: 1px solid #f1f5f9;
      border-right: 1px solid #f1f5f9;
      font-size: 10px;
      vertical-align: top;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .footer {
      border-top: 1.5px solid #0f172a;
      padding-top: 8px;
      text-align: center;
      margin-top: 6px;
    }
    .footer-brand { font-size: 11px; font-weight: 800; color: #0f172a; margin: 0 0 2px; }
    .footer-thanks { font-size: 10px; color: #475569; margin: 0; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="shop-name">${escapeHtml(resolvedShopName)}</h1>
      <p class="shop-sub">${escapeHtml(partyLabel)} Ledger Statement (${targetSize.toUpperCase()})${resolvedShopPhone ? ` · Tel: ${escapeHtml(resolvedShopPhone)}` : ''}</p>
    </div>
    <div class="inv-box">
      <div class="inv-badge">${escapeHtml(billNumber)}</div>
      <div class="inv-date">Date: ${escapeHtml(dateStr)}</div>
    </div>
  </div>

  <div class="party-strip">
    <div><strong>${escapeHtml(partyLabel)}:</strong> ${escapeHtml(customerName)}</div>
    ${effectiveLedgerPayload.partyPhone ? `<div><strong>Phone:</strong> ${escapeHtml(effectiveLedgerPayload.partyPhone)}</div>` : ''}
    ${effectiveLedgerPayload.address ? `<div><strong>Address:</strong> ${escapeHtml(effectiveLedgerPayload.address)}</div>` : ''}
    ${effectiveLedgerPayload.extraMeta ? `<div><strong>Schedule:</strong> ${escapeHtml(effectiveLedgerPayload.extraMeta)}</div>` : ''}
    <div><strong>Entries:</strong> ${entries.length}</div>
  </div>

  <div class="summary-grid">
    <div class="sum-card">
      <div class="sum-label">${escapeHtml(effectiveLedgerPayload.totalGivenLabel)}</div>
      <div class="sum-val" style="color:#0f172a;">Rs. ${effectiveLedgerPayload.totalGiven.toLocaleString()}</div>
    </div>
    <div class="sum-card">
      <div class="sum-label">${escapeHtml(effectiveLedgerPayload.totalReceivedLabel)}</div>
      <div class="sum-val" style="color:#047857;">Rs. ${effectiveLedgerPayload.totalReceived.toLocaleString()}</div>
    </div>
    <div class="sum-card">
      <div class="sum-label">${escapeHtml(effectiveLedgerPayload.remainingLabel)}</div>
      <div class="sum-val" style="color:${effectiveLedgerPayload.remaining > 0 ? '#be123c' : '#047857'};">Rs. ${effectiveLedgerPayload.remaining.toLocaleString()}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:32px;text-align:center;">Sr#</th>
        <th style="width:78px;">Date</th>
        <th>Description / Particulars</th>
        <th style="width:82px;">By</th>
        <th style="width:78px;text-align:center;">Type</th>
        <th style="width:125px;text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="footer">
    <p class="footer-brand">Powered by NH POS Shop</p>
    <p class="footer-thanks">Thanks for Visiting and Purchasing</p>
  </div>
</body>
</html>`;
  };

  const handlePrint = () => {
    const html =
      paperSize === 'thermal'
        ? buildThermalPrintHtml()
        : buildSheetPrintHtml(paperSize);
    printHtmlViaIframe(html);
  };

  const handleShareWhatsApp = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      const outcome = await shareLedgerOnWhatsApp(effectiveLedgerPayload);
      setShareToast(
        outcome === 'shared_file'
          ? 'HD JPG Ledger ready to share!'
          : 'HD JPG Downloaded & Opening WhatsApp...'
      );
      setTimeout(() => setShareToast(null), 2800);
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className={`bg-white text-slate-900 w-full rounded-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh] transition-all ${
          isSheetMode ? 'max-w-3xl' : 'max-w-sm'
        }`}
      >
        {/* Top Control Bar */}
        <div className="bg-slate-900 text-white px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-100">
              {isSheetMode ? `${paperSize.toUpperCase()} Ledger` : 'Thermal Slip'}
            </span>

            {/* Paper Size Selector (Thermal default + A4 + Legal) */}
            <div className="inline-flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
              {(
                [
                  { id: 'thermal', label: 'Thermal' },
                  { id: 'a4', label: 'A4' },
                  { id: 'legal', label: 'Legal' }
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperSize(opt.id)}
                  className={`px-2 py-1 rounded-md text-[10px] font-extrabold transition-colors cursor-pointer ${
                    paperSize === opt.id
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isSharing}
              onClick={() => void handleShareWhatsApp()}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              title="Share HD JPG Ledger on WhatsApp"
            >
              {shareToast ? <Check className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5" />}
              <span>{isSharing ? 'Preparing...' : 'WhatsApp'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print {isSheetMode ? paperSize.toUpperCase() : 'Slip'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {shareToast && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-3 py-1.5 text-center text-[11px] font-bold text-emerald-800 print:hidden">
            {shareToast}
          </div>
        )}

        {/* Scrollable Preview Body */}
        <div className="overflow-y-auto flex-1 bg-white">
          {!isSheetMode ? (
            /* ================= 80MM THERMAL SLIP PREVIEW (DEFAULT) ================= */
            <div className="p-6 font-mono text-xs bg-white space-y-4">
              {/* Header: Shop Name Only */}
              <div className="text-center space-y-1 pb-3 border-b border-dashed border-slate-300">
                <TajLogo size="sm" className="mx-auto mb-1" />
                <h2 className="text-base font-black tracking-tight font-sans text-slate-900">
                  {resolvedShopName}
                </h2>
                {resolvedShopPhone && (
                  <p className="text-[11px] text-slate-500 font-sans">Tel: {resolvedShopPhone}</p>
                )}
              </div>

              {/* Meta Info */}
              <div className="text-[11px] space-y-0.5 pb-2 border-b border-dashed border-slate-300">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Invoice:</span>
                  <span className="font-bold select-none">{billNumber}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{partyLabel}:</span>
                  <span className="font-bold text-right">{customerName}</span>
                </div>
                {effectiveLedgerPayload.partyPhone && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Phone:</span>
                    <span className="text-right">{effectiveLedgerPayload.partyPhone}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Date/Time:</span>
                  <span>{dateStr}</span>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-1.5 pb-3 border-b border-dashed border-slate-300">
                <div className="flex justify-between font-bold text-[10px] text-slate-500 pb-1 border-b border-slate-200">
                  <span className="w-1/2">ITEM</span>
                  <span className="w-1/4 text-center">QTY</span>
                  <span className="w-1/4 text-right">TOTAL</span>
                </div>

                {items.map((it, idx) => (
                  <div key={idx} className="flex justify-between text-[11px]">
                    <span className="w-1/2 truncate font-medium">{it.name}</span>
                    <span className="w-1/4 text-center">{it.qty}</span>
                    <span className="w-1/4 text-right font-bold">Rs. {(it.price * it.qty).toLocaleString()}</span>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="space-y-1 pt-1 text-xs">
                <div className="flex justify-between text-sm font-black border-t border-slate-800 pt-1.5">
                  <span>GRAND TOTAL:</span>
                  <span>Rs. {totalAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{effectiveLedgerPayload.totalReceivedLabel}:</span>
                  <span>Rs. {paidAmount.toLocaleString()}</span>
                </div>
                {remainingBalance > 0 && (
                  <div className="flex justify-between font-bold text-rose-600">
                    <span>{effectiveLedgerPayload.remainingLabel}:</span>
                    <span>Rs. {remainingBalance.toLocaleString()}</span>
                  </div>
                )}
              </div>

              {/* Barcode + Branded Footer */}
              <div className="pt-3 text-center border-t border-dashed border-slate-300 space-y-1">
                <div className="h-8 bg-[repeating-linear-gradient(90deg,#000,#000_2px,#fff_2px,#fff_4px,#000_4px,#000_7px,#fff_7px,#fff_9px)] mx-auto w-48 opacity-80" />
                <div className="text-[10px] tracking-widest text-slate-500 font-mono">*{billNumber}*</div>
                <p className="text-[11px] font-extrabold text-slate-900 font-sans pt-1">
                  Powered by NH POS Shop
                </p>
                <p className="text-[10px] text-slate-600 font-sans">
                  Thanks for Visiting and Purchasing
                </p>
              </div>
            </div>
          ) : (
            /* ================= A4 / LEGAL FULL LEDGER PREVIEW ================= */
            <div className="p-4 sm:p-6 space-y-4 bg-white">
              <div className="bg-slate-900 text-white rounded-xl p-4 border-t-4 border-emerald-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-black tracking-tight">{resolvedShopName}</h2>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    {partyLabel} Ledger Statement ({paperSize.toUpperCase()})
                    {resolvedShopPhone ? ` · Tel: ${resolvedShopPhone}` : ''}
                  </p>
                </div>
                <div className="sm:text-right">
                  <span className="inline-block bg-emerald-400 text-slate-950 font-mono font-black text-xs px-2.5 py-1 rounded-md select-none">
                    {billNumber}
                  </span>
                  <p className="text-[11px] text-slate-300 mt-1">Date: {dateStr}</p>
                </div>
              </div>

              {/* Party Meta Strip */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    <strong className="text-slate-600">{partyLabel}:</strong>{' '}
                    <strong className="text-slate-900">{customerName}</strong>
                  </span>
                  {effectiveLedgerPayload.partyPhone && (
                    <span>
                      <strong className="text-slate-600">Phone:</strong> {effectiveLedgerPayload.partyPhone}
                    </span>
                  )}
                  {effectiveLedgerPayload.address && (
                    <span>
                      <strong className="text-slate-600">Address:</strong> {effectiveLedgerPayload.address}
                    </span>
                  )}
                  {effectiveLedgerPayload.extraMeta && (
                    <span>
                      <strong className="text-slate-600">Schedule:</strong> {effectiveLedgerPayload.extraMeta}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  {effectiveLedgerPayload.entries.length} Entries
                </span>
              </div>

              {/* 3 Summary Cards */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 p-2.5 text-center bg-white">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                    {effectiveLedgerPayload.totalGivenLabel}
                  </span>
                  <span className="block text-sm sm:text-base font-black font-mono text-slate-900 mt-0.5">
                    Rs. {effectiveLedgerPayload.totalGiven.toLocaleString()}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 p-2.5 text-center bg-white">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                    {effectiveLedgerPayload.totalReceivedLabel}
                  </span>
                  <span className="block text-sm sm:text-base font-black font-mono text-emerald-700 mt-0.5">
                    Rs. {effectiveLedgerPayload.totalReceived.toLocaleString()}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 p-2.5 text-center bg-white">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                    {effectiveLedgerPayload.remainingLabel}
                  </span>
                  <span
                    className={`block text-sm sm:text-base font-black font-mono mt-0.5 ${
                      effectiveLedgerPayload.remaining > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    Rs. {effectiveLedgerPayload.remaining.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Full High-Density Ledger Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-800 text-white text-[10px] uppercase tracking-wider">
                      <th className="py-2 px-2.5 text-center w-10">Sr#</th>
                      <th className="py-2 px-2.5 w-24">Date</th>
                      <th className="py-2 px-2.5">Description / Particulars</th>
                      <th className="py-2 px-2.5 w-24">By</th>
                      <th className="py-2 px-2.5 text-right w-32">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {effectiveLedgerPayload.entries.length > 0 ? (
                      effectiveLedgerPayload.entries.map((entry, idx) => {
                        const formatted = formatEntryAmountLabel(entry);
                        return (
                          <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                            <td className="py-1.5 px-2.5 text-center font-mono text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono whitespace-nowrap text-slate-700">
                              {entry.date}
                            </td>
                            <td className="py-1.5 px-2.5 font-semibold text-slate-900 break-words">
                              {entry.description}
                            </td>
                            <td className="py-1.5 px-2.5 text-slate-500 truncate max-w-[110px]">
                              {entry.by || '-'}
                            </td>
                            <td
                              className="py-1.5 px-2.5 text-right font-mono font-extrabold whitespace-nowrap"
                              style={{ color: formatted.color }}
                            >
                              {formatted.text}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          No transactions recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              <div className="pt-3 border-t border-slate-300 text-center space-y-0.5">
                <p className="text-xs font-extrabold text-slate-900">Powered by NH POS Shop</p>
                <p className="text-[11px] text-slate-600">Thanks for Visiting and Purchasing</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
