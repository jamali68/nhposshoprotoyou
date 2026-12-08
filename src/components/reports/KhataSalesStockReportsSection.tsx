/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  DollarSign,
  ShoppingCart,
  Tag,
  Truck,
  Users
} from 'lucide-react';
import type {
  CustomerKhataReportResult,
  InventoryValuationReportResult,
  PosSalesReportResult,
  PriceMarginReportResult,
  WholesalerPayablesReportResult
} from '../../core/allModulesReportsEngine';

function formatRs(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `Rs. ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

// ============================================================================
// 1.4 CUSTOMER UDHAR KHATA (RECEIVABLES) REPORT VIEW
// ============================================================================
interface CustomerKhataSectionProps {
  report: CustomerKhataReportResult;
  statusFilter: 'all' | 'pending' | 'paid';
  onStatusFilterChange: (val: 'all' | 'pending' | 'paid') => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export const CustomerKhataSection: React.FC<CustomerKhataSectionProps> = ({
  report,
  statusFilter,
  onStatusFilterChange,
  onResetFilters,
  hasActiveFilters
}) => {
  const [subTab, setSubTab] = useState<'bills' | 'recoveries'>('bills');

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Customers' },
              { id: 'pending', label: 'Pending Udhar Only' },
              { id: 'paid', label: 'Paid / Clear Only' }
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onStatusFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === opt.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('bills')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'bills' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Customer Bills ({report.bills.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('recoveries')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'recoveries' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Recovery History ({report.recoveryHistory.length})
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Total Billed</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatRs(report.totals.totalBilled)}
          </div>
          <div className="text-[11px] text-slate-400">{report.totals.totalBillsCount} bills</div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Total Received</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatRs(report.totals.totalReceived)}
          </div>
          <div className="text-[11px] text-emerald-600">{report.totals.paidCount} paid clear</div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-3.5">
          <div className="text-[11px] font-semibold text-rose-700">Remaining Udhar</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">
            {formatRs(report.totals.totalRemaining)}
          </div>
          <div className="text-[11px] text-rose-600">{report.totals.pendingCount} pending</div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5">
          <div className="text-[11px] font-semibold text-slate-300">Period Recovery (Wasooli)</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-300 mt-1">
            {formatRs(report.totals.recoveryInPeriod)}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <span>
              {subTab === 'bills'
                ? `Customer Udhar Khata Statement (${report.bills.length})`
                : `Customer Recovery Payments (${report.recoveryHistory.length})`}
            </span>
          </h2>
        </div>

        {(subTab === 'bills' ? report.bills.length : report.recoveryHistory.length) === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-700">No customer records found.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : subTab === 'bills' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Invoice / Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Total Bill</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Received</th>
                  <th className="py-2.5 px-3 text-right text-rose-700">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.bills.map(c => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{c.customer_name}</div>
                      <div className="text-[11px] text-slate-400">{c.phone_number || 'No phone'}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      <div>{c.invoice_number || '—'}</div>
                      <div className="text-[10px] text-slate-400">{c.created_date}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          c.status === 'paid' || c.remaining_balance <= 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {c.remaining_balance <= 0 ? 'PAID' : 'PENDING'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {formatRs(c.total_bill)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatRs(c.computedReceived)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-rose-700">
                      {formatRs(c.remaining_balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="py-2.5 px-3">By</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.recoveryHistory.map(tx => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {tx.transaction_date}
                    </td>
                    <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-blue-700">
                      {tx.type}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{tx.description}</td>
                    <td className="py-2.5 px-3 text-slate-500">{tx.created_by_name || tx.created_by}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                      {formatRs(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 1.5 WHOLESALER & DEALER PAYABLES REPORT VIEW
// ============================================================================
interface WholesalerPayablesSectionProps {
  report: WholesalerPayablesReportResult;
  statusFilter: 'all' | 'pending' | 'paid';
  onStatusFilterChange: (val: 'all' | 'pending' | 'paid') => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export const WholesalerPayablesSection: React.FC<WholesalerPayablesSectionProps> = ({
  report,
  statusFilter,
  onStatusFilterChange,
  onResetFilters,
  hasActiveFilters
}) => {
  const [subTab, setSubTab] = useState<'bills' | 'payments'>('bills');

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Agencies' },
              { id: 'pending', label: 'Pending Payable Only' },
              { id: 'paid', label: 'Settled Only' }
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onStatusFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === opt.id
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('bills')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'bills' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Agency Bills ({report.bills.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('payments')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'payments' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Supplier Payments ({report.paymentHistory.length})
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Total Purchase Billed</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatRs(report.totals.totalBilled)}
          </div>
          <div className="text-[11px] text-slate-400">{report.totals.totalBillsCount} bills</div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Total Paid</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatRs(report.totals.totalPaid)}
          </div>
          <div className="text-[11px] text-emerald-600">{report.totals.paidCount} settled</div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-3.5">
          <div className="text-[11px] font-semibold text-amber-700">Remaining Payable</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
            {formatRs(report.totals.totalRemaining)}
          </div>
          <div className="text-[11px] text-amber-600">{report.totals.pendingCount} pending</div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5">
          <div className="text-[11px] font-semibold text-slate-300">Paid in Date Range</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-300 mt-1">
            {formatRs(report.totals.paidInPeriod)}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <Truck className="w-4 h-4 text-amber-600" />
            <span>
              {subTab === 'bills'
                ? `Wholesaler & Dealer Payables (${report.bills.length})`
                : `Supplier Payment Ledger (${report.paymentHistory.length})`}
            </span>
          </h2>
        </div>

        {(subTab === 'bills' ? report.bills.length : report.paymentHistory.length) === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-700">No wholesaler records found.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : subTab === 'bills' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Agency / Wholesaler</th>
                  <th className="py-2.5 px-3">Invoice / Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Total Billed</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Paid</th>
                  <th className="py-2.5 px-3 text-right text-amber-700">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.bills.map(w => (
                  <tr key={w.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{w.customer_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {w.agency_dealer_number || w.supplier_number || '—'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      <div>{w.invoice_number || '—'}</div>
                      <div className="text-[10px] text-slate-400">{w.created_date}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          w.status === 'paid' || w.remaining_balance <= 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {w.remaining_balance <= 0 ? 'SETTLED' : 'PENDING'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {formatRs(w.total_bill)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatRs(w.computedPaid)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-amber-700">
                      {formatRs(w.remaining_balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="py-2.5 px-3">By</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.paymentHistory.map(tx => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {tx.transaction_date}
                    </td>
                    <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-amber-700">
                      {tx.type}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{tx.description}</td>
                    <td className="py-2.5 px-3 text-slate-500">{tx.created_by_name || tx.created_by}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                      {formatRs(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 1.6 POS COUNTER SALES & TOP-SELLING ITEMS REPORT VIEW
// ============================================================================
interface PosSalesSectionProps {
  report: PosSalesReportResult;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export const PosSalesSection: React.FC<PosSalesSectionProps> = ({
  report,
  onResetFilters,
  hasActiveFilters
}) => {
  const [subTab, setSubTab] = useState<'invoices' | 'top_items' | 'cashiers'>('invoices');

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">POS Invoices</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
            {report.totals.invoiceCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Counter Sales Total</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatRs(report.totals.totalCounterSales)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 p-3.5">
          <div className="text-[11px] font-semibold text-blue-700">Average Ticket</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-blue-700 mt-1">
            {formatRs(report.totals.averageTicket)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5">
          <div className="text-[11px] font-semibold text-slate-300">Units Dispatched</div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-300 mt-1">
            {report.totals.totalUnitsSold} units
          </div>
        </div>
      </section>

      <div className="flex items-center gap-1.5 overflow-x-auto print:hidden">
        <button
          type="button"
          onClick={() => setSubTab('invoices')}
          className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
            subTab === 'invoices' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          POS Invoices ({report.invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('top_items')}
          className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
            subTab === 'top_items' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          Top-Selling Items ({report.topItems.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('cashiers')}
          className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
            subTab === 'cashiers' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          Cashier Summary ({report.cashiers.length})
        </button>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-emerald-600" />
            <span>
              {subTab === 'invoices'
                ? 'POS Counter Invoices'
                : subTab === 'top_items'
                ? 'Top-Selling Products Breakdown'
                : 'Cashier Billing Summary'}
            </span>
          </h2>
        </div>

        {subTab === 'invoices' && (
          report.invoices.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm text-slate-600">No POS invoices recorded in this range.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Invoice / Items</th>
                    <th className="py-2.5 px-3">Cashier</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.invoices.map(inv => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {inv.transaction_date}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800">{inv.description}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {inv.created_by_name || inv.created_by || 'Cashier'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                        {formatRs(inv.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {subTab === 'top_items' && (
          report.topItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No stock-out product sales logged in this range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-3">Item Name</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Qty Sold</th>
                    <th className="py-2.5 px-3 text-right">Unit Price</th>
                    <th className="py-2.5 px-3 text-right text-emerald-700">Est. Revenue</th>
                    <th className="py-2.5 px-3 text-right text-amber-700">Est. Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.topItems.map(item => (
                    <tr key={item.itemId || item.itemName} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-bold text-slate-900">{item.itemName}</td>
                      <td className="py-2.5 px-3 text-slate-500">{item.category}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                        {item.qtySold}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                        {formatRs(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                        {formatRs(item.estimatedRevenue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                        +{formatRs(item.estimatedProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {subTab === 'cashiers' && (
          report.cashiers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No cashier activity found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-3">Cashier / Staff</th>
                    <th className="py-2.5 px-3 text-right">Invoices Count</th>
                    <th className="py-2.5 px-3 text-right text-emerald-700">Total Counter Sales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.cashiers.map(c => (
                    <tr key={c.userName} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-bold text-slate-900">{c.userName}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                        {c.invoiceCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                        {formatRs(c.salesTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 1.7 BOTTLE STOCK, CRATES & INVENTORY VALUATION REPORT VIEW
// ============================================================================
interface InventoryValuationSectionProps {
  report: InventoryValuationReportResult;
  stockStatusFilter: 'all' | 'low' | 'out' | 'healthy';
  onStockStatusFilterChange: (val: 'all' | 'low' | 'out' | 'healthy') => void;
}

export const InventoryValuationSection: React.FC<InventoryValuationSectionProps> = ({
  report,
  stockStatusFilter,
  onStockStatusFilterChange
}) => {
  const [subTab, setSubTab] = useState<'valuation' | 'movements'>('valuation');

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Stock' },
              { id: 'out', label: 'Out of Stock (0)' },
              { id: 'low', label: 'Low Stock (1–5)' },
              { id: 'healthy', label: 'Healthy (>5)' }
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onStockStatusFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                stockStatusFilter === opt.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('valuation')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'valuation' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Stock &amp; Valuation ({report.items.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('movements')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'movements' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Stock Movements ({report.movements.length})
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">SKUs / Total Units</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
            {report.totals.totalSkus} / {report.totals.totalUnitsInStock}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-3.5">
          <div className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            <span>Out / Low Alert</span>
          </div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-rose-700 mt-1">
            {report.totals.outOfStockCount} out · {report.totals.lowStockCount} low
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 p-3.5">
          <div className="text-[11px] font-semibold text-blue-700">Wholesale Stock Value</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-blue-700 mt-1">
            {formatRs(report.totals.totalWholesaleValue)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Retail Stock Value</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatRs(report.totals.totalRetailValue)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold text-slate-300">Expected Profit</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-300 mt-1">
            +{formatRs(report.totals.expectedProfitValue)}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <Boxes className="w-4 h-4 text-emerald-600" />
            <span>
              {subTab === 'valuation'
                ? `Inventory Valuation & Reorder List (${report.items.length})`
                : `Stock In / Out / Reverse History (${report.movements.length})`}
            </span>
          </h2>
        </div>

        {subTab === 'valuation' ? (
          report.items.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No inventory items match.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-3">Item Name</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Stock Qty</th>
                    <th className="py-2.5 px-3 text-right">Retail / Cost</th>
                    <th className="py-2.5 px-3 text-right text-blue-700">Wholesale Val</th>
                    <th className="py-2.5 px-3 text-right text-emerald-700">Retail Val</th>
                    <th className="py-2.5 px-3 text-right text-amber-700">Exp. Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.items.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{item.item_name}</div>
                        <div className="text-[10px] text-slate-400">{item.category}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            item.stockStatus === 'out'
                              ? 'bg-rose-100 text-rose-800'
                              : item.stockStatus === 'low'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {item.stockStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                        {item.total_stock}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                        {formatRs(item.unit_price)} / {formatRs(item.commission_per_unit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-blue-700">
                        {formatRs(item.wholesaleValue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700">
                        {formatRs(item.retailValue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                        +{formatRs(item.expectedProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : report.movements.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No stock movement transactions found in this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Date / Time</th>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.movements.map(m => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {(m.created_at || '').slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{m.item_name}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          m.action_type === 'add'
                            ? 'bg-emerald-100 text-emerald-800'
                            : m.action_type === 'remove'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {m.action_type}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                      {m.quantity}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{m.user_name}</td>
                    <td className="py-2.5 px-3 text-slate-500">{m.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 1.8 ITEMS PRICE LIST & MARGIN SHEET REPORT VIEW
// ============================================================================
interface PriceMarginSheetSectionProps {
  report: PriceMarginReportResult;
  categoryFilter: string;
  onCategoryFilterChange: (val: string) => void;
}

export const PriceMarginSheetSection: React.FC<PriceMarginSheetSectionProps> = ({
  report,
  categoryFilter,
  onCategoryFilterChange
}) => {
  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <Tag className="w-4 h-4 text-emerald-600" />
          <span>Category:</span>
          <select
            value={categoryFilter}
            onChange={e => onCategoryFilterChange(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
          >
            <option value="all">All Categories ({report.categories.length})</option>
            {report.categories.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg font-mono">
          Avg Margin: {report.totals.avgMarginPercent}% ({report.totals.totalItems} items)
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <span>Printable Items Price List &amp; Margin Sheet ({report.items.length})</span>
          </h2>
        </div>

        {report.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No catalog items found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Item Name</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Retail Rate</th>
                  <th className="py-2.5 px-3 text-right">Wholesale Cost</th>
                  <th className="py-2.5 px-3 text-right">Salesman Rate</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Margin / Unit</th>
                  <th className="py-2.5 px-3 text-right text-amber-700">Margin %</th>
                  <th className="py-2.5 px-3 text-right">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.items.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-900">{item.item_name}</td>
                    <td className="py-2.5 px-3 text-slate-500">{item.category}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {formatRs(item.unit_price)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                      {formatRs(item.commission_per_unit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-blue-700">
                      {formatRs(item.salesman_price)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                      +{formatRs(item.perUnitMargin)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                      {item.marginPercent}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                      {item.total_stock}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
