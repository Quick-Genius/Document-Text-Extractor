import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Download,
  HardDrive,
  History,
  Layers,
  Loader2,
  Plus,
} from 'lucide-react';
import { DocumentList } from '../components/dashboard/DocumentList';
import { useDashboardStats, useDocuments } from '../hooks/useDocuments';
import { exportToCsv } from '../services/exportService';
import { useApi } from '../hooks/useApi';
import { formatStorage } from '../utils/format';

export function DashboardPage() {
  const api = useApi();
  const { data: stats, isLoading: statsLoading } = useDashboardStats();
  const { data: processedSummary, isLoading: historyLoading } = useDocuments({
    status: 'COMPLETED,FAILED,CANCELLED',
    limit: 1,
  });
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await exportToCsv(api);
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      setIsExporting(false);
    }
  };

  const processedTotal = processedSummary?.pagination?.total ?? 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 pt-10 sm:pt-12 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0071E3] dark:text-[#0A84FF] mb-2">
            Workspace
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F7]">
            Documents
          </h1>
          <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#A1A1AA]">
            Manage active uploads, inspect extraction results, and monitor live worker progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/history"
            className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#131316] border border-black/[0.09] dark:border-white/[0.12] px-4 py-2.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#1C1C22] transition-all active:scale-[0.98]"
          >
            <History className="h-4 w-4 text-[#6B7280] dark:text-[#A1A1AA]" />
            History
          </Link>

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#131316] border border-black/[0.09] dark:border-white/[0.12] px-4 py-2.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#1C1C22] transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4 text-[#6B7280] dark:text-[#A1A1AA]" />
            )}
            Export CSV
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-5 py-2.5 text-sm font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-all active:scale-[0.98] shadow-xs"
          >
            <Plus className="h-4 w-4" />
            Upload
          </Link>
        </div>
      </div>

      {/* KPI Row (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Active Jobs */}
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Active Jobs
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#409CFF]">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            {statsLoading ? (
              <div className="h-8 w-14 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <>
                <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                  {stats ? stats.active_jobs : 0}
                </span>
                {stats && stats.active_jobs > 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] dark:text-[#409CFF]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0071E3] dark:bg-[#0A84FF] animate-pulse" />
                    Live
                  </span>
                ) : (
                  <span className="text-xs text-[#9CA3AF] dark:text-zinc-500">
                    4 slots ready
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Storage Used */}
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Storage Used
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7]">
              <HardDrive className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            {statsLoading ? (
              <div className="h-8 w-20 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                {stats ? formatStorage(stats.storage_used_mb) : '0.0 MB'}
              </span>
            )}
          </div>
        </div>

        {/* Success Rate */}
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Success Rate
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            {statsLoading ? (
              <div className="h-8 w-20 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                {stats ? `${stats.success_rate.toFixed(1)}%` : '0.0%'}
              </span>
            )}
          </div>
        </div>

        {/* Processed History Archive */}
        <Link
          to="/history"
          className="surface-card surface-card-hover rounded-2xl p-5 group block"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Processed Archive
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            {historyLoading ? (
              <div className="h-8 w-16 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                {processedTotal}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] dark:text-[#409CFF] group-hover:translate-x-0.5 transition-transform">
              Audit log
              <ArrowRight className="h-3 w-3" />
            </span>
          </div>
        </Link>
      </div>

      {/* Live Queue Activity Banner */}
      {stats && stats.active_jobs > 0 && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#0071E3]/[0.07] dark:bg-[#0A84FF]/10 border border-[#0071E3]/20 dark:border-[#0A84FF]/25 px-5 py-3.5 text-sm">
          <div className="flex items-center gap-2.5 text-[#111111] dark:text-[#F5F5F7]">
            <span className="h-2 w-2 rounded-full bg-[#0071E3] dark:bg-[#0A84FF] animate-pulse shrink-0" />
            <span className="font-medium">
              {stats.active_jobs} active job{stats.active_jobs === 1 ? '' : 's'} running in the 4-slot FIFO pipeline.
            </span>
          </div>
          <span className="text-xs text-[#4B5563] dark:text-[#A1A1AA]">
            Completed runs move automatically to History.
          </span>
        </div>
      )}

      {/* Table Surface */}
      <div className="surface-card rounded-3xl overflow-hidden">
        <DocumentList />
      </div>
    </div>
  );
}
