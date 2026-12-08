/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  BellRing,
  HardDrive,
  History,
  ShieldAlert,
  UserCheck
} from 'lucide-react';
import type {
  AuditLogsReportResult,
  DriveVaultLogReportResult,
  RemindersFollowUpReportResult,
  StaffPerformanceReportResult
} from '../../core/allModulesReportsEngine';

function formatRs(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `Rs. ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ============================================================================
// 1.10 REMINDERS & RECOVERY FOLLOW-UP REPORT VIEW
// ============================================================================
interface RemindersFollowUpSectionProps {
  report: RemindersFollowUpReportResult;
  statusFilter: 'all' | 'pending' | 'overdue' | 'completed' | 'incomplete';
  onStatusFilterChange: (val: 'all' | 'pending' | 'overdue' | 'completed' | 'incomplete') => void;
  typeFilter: string;
  onTypeFilterChange: (val: string) => void;
}

export const RemindersFollowUpSection: React.FC<RemindersFollowUpSectionProps> = ({
  report,
  statusFilter,
  onStatusFilterChange,
  typeFilter,
  onTypeFilterChange
}) => {
  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: `All (${report.totals.total})` },
              { id: 'pending', label: `Pending (${report.totals.pending})` },
              { id: 'overdue', label: `Overdue (${report.totals.overdue})` },
              { id: 'completed', label: `Completed (${report.totals.completed})` },
              { id: 'incomplete', label: `Incomplete (${report.totals.incomplete})` }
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

        <select
          value={typeFilter}
          onChange={e => onTypeFilterChange(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 self-start sm:self-auto"
        >
          <option value="all">All Reminder Types</option>
          <option value="recovery_amount">Recovery Amount</option>
          <option value="expired_items">Expired Items</option>
          <option value="returned_items">Returned Items</option>
          <option value="damaged_item">Damaged Item</option>
          <option value="broken_items">Broken Items</option>
          <option value="not_ordered">Not Ordered</option>
          <option value="over_order">Over Order</option>
          <option value="low_order">Low Order</option>
          <option value="others">Others / General</option>
        </select>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-amber-200 p-3.5">
          <div className="text-[11px] font-semibold text-amber-700">Pending Alerts</div>
          <div className="text-lg font-bold font-mono text-amber-700 mt-0.5">
            {report.totals.pending}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-3.5">
          <div className="text-[11px] font-semibold text-rose-700">Overdue</div>
          <div className="text-lg font-bold font-mono text-rose-700 mt-0.5">
            {report.totals.overdue}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Completed</div>
          <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
            {report.totals.completed}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Incomplete</div>
          <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
            {report.totals.incomplete}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-600" />
            <span>Reminders &amp; Recovery Follow-Up Audit ({report.items.length})</span>
          </h2>
        </div>

        {report.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No reminders found matching selected status/filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3 whitespace-nowrap">Schedule</th>
                  <th className="py-2.5 px-3">Type / Status</th>
                  <th className="py-2.5 px-3">Message</th>
                  <th className="py-2.5 px-3">Assigned To</th>
                  <th className="py-2.5 px-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.items.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      <div>{r.scheduled_date}</div>
                      <div className="text-[10px] text-slate-400">{r.scheduled_time_12h}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-bold text-slate-800 capitalize">
                        {String(r.type || 'others').replace(/_/g, ' ')}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          r.isOverdue
                            ? 'bg-rose-100 text-rose-800'
                            : r.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'incomplete'
                            ? 'bg-slate-200 text-slate-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.isOverdue ? 'OVERDUE' : r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-800 max-w-xs break-words">{r.message}</td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      <div>{r.target_user_name}</div>
                      <div className="text-[10px] text-slate-400">By {r.created_by_name}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 max-w-xs break-words">
                      {r.response_remarks || '—'}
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
// 1.11 AUDIT, EDIT HISTORY & DELETED LOGS REPORT VIEW (OWNER ONLY)
// ============================================================================
interface AuditLogsSectionProps {
  report: AuditLogsReportResult;
}

export const AuditLogsSection: React.FC<AuditLogsSectionProps> = ({ report }) => {
  const [subTab, setSubTab] = useState<'edits' | 'deletes'>('edits');

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-indigo-200 p-3.5">
          <div className="text-[11px] font-semibold text-indigo-700">Amount / Date Edits</div>
          <div className="text-lg font-bold font-mono text-indigo-800 mt-0.5">
            {report.totals.editCount} logs
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-3.5">
          <div className="text-[11px] font-semibold text-rose-700">Deleted Records (90d)</div>
          <div className="text-lg font-bold font-mono text-rose-700 mt-0.5">
            {report.totals.deleteCount} logs
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5">
          <div className="text-[11px] font-semibold text-slate-300">Deleted Value Total</div>
          <div className="text-lg font-bold font-mono text-amber-300 mt-0.5">
            {formatRs(report.totals.totalDeletedValue)}
          </div>
        </div>
      </section>

      <div className="flex items-center gap-1.5 print:hidden">
        <button
          type="button"
          onClick={() => setSubTab('edits')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
            subTab === 'edits' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          Edit History ({report.edits.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('deletes')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
            subTab === 'deletes' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          Deleted Logs ({report.deletes.length})
        </button>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            {subTab === 'edits' ? (
              <History className="w-4 h-4 text-indigo-600" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-rose-600" />
            )}
            <span>
              {subTab === 'edits'
                ? `Edit History Trail (${report.edits.length})`
                : `Deleted Records Audit (${report.deletes.length})`}
            </span>
          </h2>
        </div>

        {subTab === 'edits' ? (
          report.edits.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No edit history records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Edited By</th>
                    <th className="py-2.5 px-3">Note</th>
                    <th className="py-2.5 px-3 text-right">Old → New</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.edits.map(e => (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {(e.edited_at || '').slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-indigo-700">
                        {e.source}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-semibold">{e.edited_by}</td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-xs break-words">{e.note || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        <span className="text-slate-400 line-through mr-1.5">
                          {formatRs(e.old_amount)}
                        </span>
                        <span className="font-bold text-indigo-700">{formatRs(e.new_amount)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : report.deletes.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No deleted records found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Deleted At</th>
                  <th className="py-2.5 px-3">Source / Type</th>
                  <th className="py-2.5 px-3">Deleted By</th>
                  <th className="py-2.5 px-3">Details / Note</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.deletes.map(d => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {(d.deleted_at || '').slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-rose-700">
                      {d.source} · {d.type}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 font-semibold">{d.deleted_by}</td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-xs break-words">{d.note || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                      {formatRs(d.amount)}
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
// 1.12 STAFF ACTIVITY & COUNTER PERFORMANCE REPORT VIEW (OWNER ONLY)
// ============================================================================
interface StaffPerformanceSectionProps {
  report: StaffPerformanceReportResult;
}

export const StaffPerformanceSection: React.FC<StaffPerformanceSectionProps> = ({ report }) => {
  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Active Users / Staff</div>
          <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
            {report.totals.staffCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-indigo-200 p-3.5">
          <div className="text-[11px] font-semibold text-indigo-700">Total Actions Logged</div>
          <div className="text-lg font-bold font-mono text-indigo-700 mt-0.5">
            {report.totals.totalActions}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Total Counter Cash In</div>
          <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
            {formatRs(report.totals.totalCashHandled)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5">
          <div className="text-[11px] font-semibold text-slate-300">Recoveries Collected</div>
          <div className="text-lg font-bold font-mono text-emerald-300 mt-0.5">
            {formatRs(report.totals.totalRecoveries)}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>Staff Activity &amp; Counter Performance ({report.rows.length})</span>
          </h2>
        </div>

        {report.rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No staff activity found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">User / Role</th>
                  <th className="py-2.5 px-3 text-right">Daily Cash</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Cash In Handled</th>
                  <th className="py-2.5 px-3 text-right text-blue-700">Recoveries</th>
                  <th className="py-2.5 px-3 text-right text-rose-700">Expenses</th>
                  <th className="py-2.5 px-3 text-right">Back Cash</th>
                  <th className="py-2.5 px-3 text-right">Stock</th>
                  <th className="py-2.5 px-3 text-right font-black text-slate-900">Total Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.map(r => (
                  <tr key={r.userKey} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{r.userName}</div>
                      <div className="text-[10px] uppercase text-slate-400 font-semibold">{r.role}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">{r.dailyTxCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                      {formatRs(r.cashInHandled)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-blue-700">
                      {formatRs(r.recoveriesCollected)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-700">
                      {formatRs(r.expensesRecorded)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">{r.backCashCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                      {r.stockActionsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-indigo-700">
                      {r.totalActions}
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
// 1.13 GOOGLE DRIVE RECEIPT VAULT LOG REPORT VIEW (0 EXTRA API CALLS)
// ============================================================================
interface DriveVaultLogSectionProps {
  report: DriveVaultLogReportResult;
  categoryFilter: string;
  onCategoryFilterChange: (val: string) => void;
}

export const DriveVaultLogSection: React.FC<DriveVaultLogSectionProps> = ({
  report,
  categoryFilter,
  onCategoryFilterChange
}) => {
  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: 'All Categories' },
              { id: 'sending', label: 'Sending' },
              { id: 'receiving', label: 'Receiving' },
              { id: 'bill_payment', label: 'Bills' },
              { id: 'loan_repayment', label: 'Loan Repayment' },
              { id: 'easyload', label: 'EasyLoad' },
              { id: 'other', label: 'Other' }
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onCategoryFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === opt.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
          0 Extra Drive API Calls (Local Metadata)
        </span>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Logged Receipt Proofs</div>
          <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
            {report.totals.totalFiles} files
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700">Total Receipt Amount</div>
          <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
            {formatRs(report.totals.totalAmount)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-3.5">
          <div className="text-[11px] font-semibold text-slate-300">Total Vault File Size</div>
          <div className="text-lg font-bold font-mono text-amber-300 mt-0.5">
            {formatBytes(report.totals.totalSizeBytes)}
          </div>
        </div>
      </section>

      {report.categorySummary.length > 0 && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {report.categorySummary.map(c => (
            <div key={c.category} className="bg-white rounded-2xl border border-slate-200 p-3">
              <div className="text-[11px] font-bold uppercase text-slate-500 truncate">
                {c.category.replace(/_/g, ' ')}
              </div>
              <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                {formatRs(c.totalAmount)}
              </div>
              <div className="text-[10px] text-slate-400">{c.count} receipt(s)</div>
            </div>
          ))}
        </section>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-emerald-600" />
            <span>Google Drive Receipt Vault Metadata Log ({report.receipts.length})</span>
          </h2>
        </div>

        {report.receipts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No cached Drive Vault receipts found on this device for the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Title / Note</th>
                  <th className="py-2.5 px-3">Category / Bank</th>
                  <th className="py-2.5 px-3">Uploaded By</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.receipts.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {r.transactionDate}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{r.title}</div>
                      <div className="text-[10px] text-slate-400">
                        {r.referenceNote || r.fileName}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                        {r.category.replace(/_/g, ' ')}
                      </span>
                      {r.loanBankName && (
                        <span className="ml-1.5 text-[11px] font-bold text-indigo-700">
                          {r.loanBankName}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      <div>{r.uploadedByName}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[160px]">
                        {r.uploaderDriveEmail}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                      {formatRs(r.amount)}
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
