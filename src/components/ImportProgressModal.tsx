/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Database,
  FileJson,
  Layers,
  SkipForward,
  UploadCloud,
  Users,
  FileText,
  X,
  ArrowRight,
  Loader2
} from 'lucide-react';
import type { JsonImportReport } from '../context/POSContext';

interface ImportProgressModalProps {
  isOpen: boolean;
  fileName: string;
  report: JsonImportReport | null;
  onClose: () => void;
  onGoToDashboard?: () => void;
  primaryActionLabel?: string;
}

const PROCESS_STAGES = [
  { threshold: 22, label: 'Validating file structure & backup schema' },
  { threshold: 52, label: 'Scanning existing store accounts & entries for duplicates' },
  { threshold: 82, label: 'Skipping duplicates & uploading new records' },
  { threshold: 100, label: 'Saving store data & generating final report' }
];

export const ImportProgressModal: React.FC<ImportProgressModalProps> = ({
  isOpen,
  fileName,
  report,
  onClose,
  onGoToDashboard,
  primaryActionLabel = 'Open Dashboard'
}) => {
  const [progress, setProgress] = useState<number>(0);
  const [isFinished, setIsFinished] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !report) {
      setProgress(0);
      setIsFinished(false);
      return;
    }

    setProgress(0);
    setIsFinished(false);

    // Guaranteed minimum 2.2 seconds (2200ms); scales smoothly up to 4.5s for larger files
    const totalRecords = Math.max(1, report.totalInFile || 0);
    const durationMs = Math.max(2200, Math.min(4500, 2200 + Math.round(totalRecords * 1.5)));
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const linear = Math.min(1, elapsed / durationMs);
      // Smooth ease-out curve so progress moves steadily from 0% to 100%
      const eased = 1 - Math.pow(1 - linear, 2.1);
      const pct = linear >= 1 ? 100 : Math.min(99, Math.round(eased * 100));
      setProgress(pct);

      if (linear < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setProgress(100);
        setIsFinished(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, report]);

  if (!isOpen || !report) return null;

  const remainingPct = Math.max(0, 100 - progress);
  const totalInFile = report.totalInFile || 0;
  const processedCount = isFinished
    ? totalInFile
    : Math.min(totalInFile, Math.round((progress / 100) * totalInFile));
  const remainingCount = Math.max(0, totalInFile - processedCount);

  const activeStageLabel = isFinished
    ? report.success
      ? 'Process Completed Successfully'
      : 'Import Failed'
    : (PROCESS_STAGES.find(s => progress < s.threshold)?.label || PROCESS_STAGES[PROCESS_STAGES.length - 1].label);

  const allSkipped = report.success && report.totalNewlyAdded === 0 && report.totalExistingSkipped > 0;
  const partialSkipped = report.success && report.totalNewlyAdded > 0 && report.totalExistingSkipped > 0;
  const nonEmptyCategories = report.categories.filter(c => c.totalInFile > 0);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700/80 rounded-2xl shadow-2xl text-slate-100 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Top Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-[#162238] to-slate-900 border-b border-slate-700/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                !isFinished
                  ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                  : !report.success
                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                  : allSkipped
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
              }`}
            >
              {!isFinished ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : !report.success ? (
                <AlertTriangle className="w-5 h-5" />
              ) : allSkipped ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white tracking-tight">
                  {!isFinished
                    ? 'Uploading & Processing Data...'
                    : report.success
                    ? 'Process Completed'
                    : 'Upload Failed'}
                </h2>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider ${
                    !isFinished
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : !report.success
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : allSkipped
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  {!isFinished
                    ? `${progress}% Done`
                    : !report.success
                    ? 'Error'
                    : allSkipped
                    ? 'Duplicates Skipped'
                    : '100% Completed'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5 truncate">
                <FileJson className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="truncate font-mono">{fileName || 'Backup File'}</span>
              </div>
            </div>
          </div>

          {isFinished && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Progress Bar Section (Always visible, transitions cleanly to 100% Completed) */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {!isFinished ? 'Current Status' : 'Final Status'}
                </p>
                <p className="text-sm font-bold text-white truncate mt-0.5">{activeStageLabel}</p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-2xl font-black font-mono tabular-nums text-white leading-none">
                  {progress}%
                </div>
                <div className="text-[11px] font-semibold text-slate-400 font-mono tabular-nums mt-1">
                  {isFinished ? '0% Remaining' : `${remainingPct}% Remaining`}
                </div>
              </div>
            </div>

            {/* Smooth Animated Progress Bar */}
            <div className="w-full h-3.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700/80 p-0.5">
              <div
                className={`h-full rounded-full transition-[width] duration-75 ease-out ${
                  !report.success && isFinished
                    ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                    : allSkipped && isFinished
                    ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500'
                    : isFinished
                    ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500'
                    : 'bg-gradient-to-r from-blue-600 via-cyan-400 to-emerald-400'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Processed vs Remaining Counters */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span className="text-cyan-300 font-semibold">
                  Processed: {processedCount.toLocaleString()} / {totalInFile.toLocaleString()}
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-300 font-semibold">
                  Remaining: {remainingCount.toLocaleString()}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">
                {isFinished ? 'Completed' : 'In Progress...'}
              </span>
            </div>

            {/* Live Stage Checklist while Running */}
            {!isFinished && (
              <div className="pt-2 border-t border-slate-800/90 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PROCESS_STAGES.map((stage, idx) => {
                  const prevThreshold = idx === 0 ? 0 : PROCESS_STAGES[idx - 1].threshold;
                  const stageDone = progress >= stage.threshold;
                  const stageActive = progress >= prevThreshold && progress < stage.threshold;
                  return (
                    <div
                      key={stage.label}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] border ${
                        stageDone
                          ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-300'
                          : stageActive
                          ? 'bg-cyan-950/40 border-cyan-500/40 text-cyan-200 font-semibold'
                          : 'bg-slate-950/40 border-slate-800 text-slate-500'
                      }`}
                    >
                      {stageDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : stageActive ? (
                        <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-slate-700 shrink-0" />
                      )}
                      <span className="truncate">{stage.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Final Detailed Report (Shown once Progress hits 100%) */}
          {isFinished && !report.success && (
            <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/50 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-sm text-rose-200">
                <p className="font-bold">Unable to Import File</p>
                <p className="text-xs text-rose-300/90 mt-1 leading-relaxed">
                  {report.error || 'Invalid file format. Please choose a valid NH POS backup JSON or SQL file.'}
                </p>
              </div>
            </div>
          )}

          {isFinished && report.success && (
            <>
              {/* Duplicate Notice / Completion Banner */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  allSkipped
                    ? 'bg-amber-950/35 border-amber-500/50 text-amber-100'
                    : partialSkipped
                    ? 'bg-cyan-950/35 border-cyan-500/45 text-cyan-100'
                    : 'bg-emerald-950/35 border-emerald-500/50 text-emerald-100'
                }`}
              >
                {allSkipped ? (
                  <SkipForward className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div className="text-xs sm:text-sm space-y-1">
                  <p className="font-bold">
                    {allSkipped
                      ? 'Process Completed — Duplicate Records Skipped'
                      : partialSkipped
                      ? 'Process Completed — New Records Uploaded & Duplicates Skipped'
                      : 'Process Completed — All New Records Uploaded Successfully'}
                  </p>
                  <p className="text-xs opacity-90 leading-relaxed">
                    {allSkipped
                      ? `Duplicates are not allowed. All ${report.totalExistingSkipped.toLocaleString()} record(s) in this file already exist in your store and were automatically skipped.`
                      : partialSkipped
                      ? `Duplicates are not allowed. ${report.totalExistingSkipped.toLocaleString()} record(s) already existed and were skipped, while ${report.totalNewlyAdded.toLocaleString()} new record(s) were uploaded.`
                      : `${report.totalNewlyAdded.toLocaleString()} new record(s) have been uploaded to your store with no duplicates found.`}
                  </p>
                </div>
              </div>

              {/* 4 KPI Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                    <Database className="w-3.5 h-3.5 text-blue-400" />
                    <span>Total in File</span>
                  </div>
                  <div className="text-xl font-black font-mono tabular-nums text-white mt-1">
                    {report.totalInFile.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Scanned Records</div>
                </div>

                <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                    <UploadCloud className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Newly Uploaded</span>
                  </div>
                  <div className="text-xl font-black font-mono tabular-nums text-emerald-300 mt-1">
                    {report.totalNewlyAdded.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-emerald-300/80 mt-0.5">Added Now</div>
                </div>

                <div className="bg-amber-950/30 border border-amber-500/35 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                    <SkipForward className="w-3.5 h-3.5 text-amber-400" />
                    <span>Already Existed</span>
                  </div>
                  <div className="text-xl font-black font-mono tabular-nums text-amber-300 mt-1">
                    {report.totalExistingSkipped.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-amber-300/80 mt-0.5">Duplicates Skipped</div>
                </div>

                <div className="bg-cyan-950/30 border border-cyan-500/35 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                    <Layers className="w-3.5 h-3.5 text-cyan-400" />
                    <span>New Split</span>
                  </div>
                  <div className="text-sm font-black font-mono tabular-nums text-cyan-200 mt-1.5 leading-snug">
                    {report.newAccountsCount} Acc / {report.newEntriesCount} Ent
                  </div>
                  <div className="text-[10px] text-cyan-300/80 mt-0.5">Accounts &amp; Entries</div>
                </div>
              </div>

              {/* Accounts vs Entries Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-300 font-semibold">
                    <Users className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Accounts &amp; Items</span>
                  </div>
                  <div className="font-mono text-[11px] font-bold flex items-center gap-2">
                    <span className="text-emerald-400">+{report.newAccountsCount} New</span>
                    <span className="text-slate-600">|</span>
                    <span className="text-amber-400">{report.existingAccountsCount} Skipped</span>
                  </div>
                </div>
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-300 font-semibold">
                    <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>Entries &amp; Logs</span>
                  </div>
                  <div className="font-mono text-[11px] font-bold flex items-center gap-2">
                    <span className="text-emerald-400">+{report.newEntriesCount} New</span>
                    <span className="text-slate-600">|</span>
                    <span className="text-amber-400">{report.existingEntriesCount} Skipped</span>
                  </div>
                </div>
              </div>

              {/* Detailed Category Breakdown Table */}
              {nonEmptyCategories.length > 0 && (
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200">
                      Detailed Upload Breakdown (Accounts &amp; Entries)
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                      {nonEmptyCategories.length} Categories
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800/90 text-[10px] uppercase tracking-wider text-slate-400 bg-slate-950/40">
                          <th className="py-2 px-3.5 font-semibold">Category</th>
                          <th className="py-2 px-2.5 text-right font-semibold">In File</th>
                          <th className="py-2 px-2.5 text-right font-semibold text-amber-300">Already Existed (Skipped)</th>
                          <th className="py-2 px-3.5 text-right font-semibold text-emerald-300">Newly Uploaded</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {nonEmptyCategories.map(cat => (
                          <tr key={cat.key} className="hover:bg-slate-800/35 transition-colors">
                            <td className="py-2 px-3.5 font-medium text-slate-200">
                              <div className="flex items-center gap-2">
                                <span>{cat.label}</span>
                                <span
                                  className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                    cat.kind === 'account'
                                      ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                      : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                  }`}
                                >
                                  {cat.kind === 'account' ? 'Account' : 'Entry'}
                                </span>
                              </div>
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-semibold text-slate-300 tabular-nums">
                              {cat.totalInFile.toLocaleString()}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-semibold text-amber-300 tabular-nums">
                              {cat.existingSkipped.toLocaleString()}
                            </td>
                            <td className="py-2 px-3.5 text-right font-mono font-bold text-emerald-300 tabular-nums">
                              +{cat.newlyAdded.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400">
            {!isFinished
              ? 'Please wait while records are verified and saved...'
              : report.success
              ? 'Duplicate protection active • Store data updated'
              : 'No changes were applied to your store'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isFinished && report.success && onGoToDashboard && (
              <button
                type="button"
                onClick={onGoToDashboard}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-950/40 transition-all cursor-pointer active:scale-95"
              >
                <span>{primaryActionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={!isFinished}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
            >
              {isFinished ? 'Close' : 'Processing...'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
