import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CheckCircle2, Download, HardDrive, Plus, Loader2 } from 'lucide-react';
import { DocumentList } from '../components/dashboard/DocumentList';
import { useDashboardStats } from '../hooks/useDocuments';
import { exportToCsv } from '../services/exportService';
import { useApi } from '../hooks/useApi';

function formatStorage(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export function DashboardPage() {
  const api = useApi();
  const { data: stats } = useDashboardStats();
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

  return (
    <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 pt-10 sm:pt-14 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA] mb-2">
            Workspace
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F7]">
            Documents
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#141417] border border-black/[0.09] dark:border-white/[0.12] px-4 py-2.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#1C1C21] transition-all active:scale-[0.98] disabled:opacity-50"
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

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Active Jobs
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#409CFF]">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
              {stats ? stats.active_jobs : '—'}
            </span>
            {stats && stats.active_jobs > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] dark:text-[#409CFF]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0071E3] dark:bg-[#0A84FF] animate-pulse" />
                Live
              </span>
            )}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Storage Used
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7]">
              <HardDrive className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
              {stats ? formatStorage(stats.storage_used_mb) : '—'}
            </span>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Success Rate
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
              {stats ? `${stats.success_rate.toFixed(1)}%` : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Table Surface */}
      <div className="surface-card rounded-3xl overflow-hidden">
        <DocumentList />
      </div>
    </div>
  );
}
