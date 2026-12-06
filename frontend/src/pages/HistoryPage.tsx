import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format, isToday, isYesterday } from 'date-fns';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileJson,
  FileSearch,
  History as HistoryIcon,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Timer,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useDocuments } from '../hooks/useDocuments';
import { useApi } from '../hooks/useApi';
import { useAppAuth } from '../context/authState';
import {
  getDocumentPreviewUrl,
  retryDocument,
} from '../services/documentService';
import { exportToCsv, exportToJson } from '../services/exportService';
import { StatusBadge } from '../components/common/StatusBadge';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { FileTypeIcon } from '../components/common/FileTypeIcon';
import { formatConfidencePercent, formatDuration, formatFileSize } from '../utils/format';
import { getErrorMessage } from '../utils/error';
import type { DocumentRecord } from '../types/document';

type OutcomeFilter = 'ALL' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

const OUTCOME_TABS: { value: OutcomeFilter; label: string }[] = [
  { value: 'ALL', label: 'All Processed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function getRunTimestamp(doc: DocumentRecord): Date {
  const raw =
    doc.job?.completedAt ||
    doc.job?.failedAt ||
    doc.updatedAt ||
    doc.uploadedAt;
  return new Date(raw);
}

function getDateGroupLabel(dt: Date): string {
  if (isToday(dt)) return 'Today';
  if (isYesterday(dt)) return 'Yesterday';
  return format(dt, 'MMMM d, yyyy');
}

export function HistoryPage() {
  const api = useApi();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { getToken } = useAppAuth();

  const [outcome, setOutcome] = useState<OutcomeFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const statusParam =
    outcome === 'ALL' ? 'COMPLETED,FAILED,CANCELLED' : outcome;

  const { data, isLoading, error, refetch } = useDocuments({
    status: statusParam,
    search: searchQuery || undefined,
    sort_by: 'uploadedAt',
    order: 'desc',
    page,
    limit: 50,
  });

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  };

  const rawDocs = useMemo(() => data?.documents ?? [], [data?.documents]);

  // Unique categories present in loaded records
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const doc of rawDocs) {
      const cat = doc.processedData?.category?.trim();
      if (cat) set.add(cat.toLowerCase());
    }
    return Array.from(set).sort();
  }, [rawDocs]);

  // Client-side category filter & enriched search match
  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawDocs.filter((doc) => {
      if (categoryFilter !== 'ALL') {
        const cat = doc.processedData?.category?.trim().toLowerCase();
        if (cat !== categoryFilter) return false;
      }
      if (q) {
        const title = (doc.processedData?.title || '').toLowerCase();
        const name = doc.originalName.toLowerCase();
        const summary = (doc.processedData?.summary || '').toLowerCase();
        const keywords = (doc.processedData?.keywords || []).join(' ').toLowerCase();
        return (
          title.includes(q) ||
          name.includes(q) ||
          summary.includes(q) ||
          keywords.includes(q)
        );
      }
      return true;
    });
  }, [rawDocs, categoryFilter, searchQuery]);

  // Chronological grouping by day
  const groupedDocs = useMemo(() => {
    const groups: { label: string; docs: DocumentRecord[] }[] = [];
    const indexMap = new Map<string, number>();

    const sorted = [...filteredDocs].sort(
      (a, b) => getRunTimestamp(b).getTime() - getRunTimestamp(a).getTime()
    );

    for (const doc of sorted) {
      const label = getDateGroupLabel(getRunTimestamp(doc));
      const existingIdx = indexMap.get(label);
      if (existingIdx !== undefined) {
        groups[existingIdx].docs.push(doc);
      } else {
        indexMap.set(label, groups.length);
        groups.push({ label, docs: [doc] });
      }
    }
    return groups;
  }, [filteredDocs]);

  // Computed history metrics from processed records
  const metrics = useMemo(() => {
    const completed = rawDocs.filter((d) => d.status === 'COMPLETED').length;
    const failed = rawDocs.filter((d) => d.status === 'FAILED').length;
    const cancelled = rawDocs.filter((d) => d.status === 'CANCELLED').length;

    const durationsMs: number[] = [];
    for (const d of rawDocs) {
      if (d.job?.startedAt) {
        const end = d.job.completedAt || d.job.failedAt;
        if (end) {
          const diff = new Date(end).getTime() - new Date(d.job.startedAt).getTime();
          if (diff >= 0 && Number.isFinite(diff)) {
            durationsMs.push(diff);
          }
        }
      }
    }

    let avgDurationLabel = '—';
    if (durationsMs.length > 0) {
      const avg = durationsMs.reduce((a, b) => a + b, 0) / durationsMs.length;
      if (avg < 1000) {
        avgDurationLabel = `${Math.round(avg)}ms`;
      } else if (avg < 60_000) {
        avgDurationLabel = `${(avg / 1000).toFixed(1)}s`;
      } else {
        avgDurationLabel = `${Math.floor(avg / 60_000)}m ${Math.round((avg % 60_000) / 1000)}s`;
      }
    }

    const latestRun =
      rawDocs.length > 0
        ? format(
            new Date(
              Math.max(...rawDocs.map((d) => getRunTimestamp(d).getTime()))
            ),
            'MMM d, h:mm a'
          )
        : 'No runs yet';

    return {
      total: data?.pagination?.total ?? rawDocs.length,
      completed,
      failedOrCancelled: failed + cancelled,
      avgDurationLabel,
      latestRun,
    };
  }, [rawDocs, data?.pagination?.total]);

  const handleRetry = async (documentId: string) => {
    setRetryingId(documentId);
    try {
      await retryDocument(api, documentId);
      showToast('success', 'Document queued for reprocessing');
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      refetch();
    } catch (err: unknown) {
      showToast('error', getErrorMessage(err, 'Failed to reprocess document'));
    } finally {
      setRetryingId(null);
    }
  };

  const handleDownload = async (doc: DocumentRecord) => {
    try {
      const authToken = await getToken();
      const url = getDocumentPreviewUrl(doc.id, authToken, true);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = doc.originalName;
      a.click();
    } catch (err: unknown) {
      showToast('error', getErrorMessage(err, 'Download failed'));
    }
  };

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    try {
      await exportToCsv(api);
    } catch (err: unknown) {
      showToast('error', getErrorMessage(err, 'CSV export failed'));
    } finally {
      setIsExportingCsv(false);
    }
  };

  const totalPages = data?.pagination?.pages ?? 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 pt-10 sm:pt-12 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0071E3] dark:text-[#0A84FF] mb-2">
            Audit Trail
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F7]">
            Processing History
          </h1>
          <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#A1A1AA]">
            Complete timeline of extracted, failed, and cancelled runs with timings, metadata, and one-click reprocess.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={isExportingCsv}
            className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#131316] border border-black/[0.09] dark:border-white/[0.12] px-4 py-2.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#1C1C22] transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {isExportingCsv ? (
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
            New Upload
          </Link>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Total Runs Logged
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7]">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <div className="h-8 w-14 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                {metrics.total}
              </span>
            )}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Completed Extractions
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            {isLoading ? (
              <div className="h-8 w-16 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <>
                <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                  {metrics.completed}
                </span>
                {metrics.failedOrCancelled > 0 && (
                  <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {metrics.failedOrCancelled} halted
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Avg Run Duration
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#409CFF]">
              <Timer className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <div className="h-8 w-20 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <span className="text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                {metrics.avgDurationLabel}
              </span>
            )}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Last Completed Activity
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <HistoryIcon className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <div className="h-8 w-32 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <span className="text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums block pt-1">
                {metrics.latestRun}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`mb-5 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200/70 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span className="font-medium">{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded-full p-1 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="surface-card rounded-3xl p-4 sm:p-5 mb-7 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Outcome Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[#EFEFF2] dark:bg-[#1C1C22] p-1 border border-black/[0.04] dark:border-white/[0.06] self-start">
            {OUTCOME_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setOutcome(tab.value);
                  setPage(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  outcome === tab.value
                    ? 'bg-white dark:bg-[#2A2A32] text-[#111111] dark:text-[#F5F5F7] shadow-xs'
                    : 'text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF] dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, filename, summary..."
              className="w-full rounded-full bg-[#F4F4F7] dark:bg-[#1C1C22] border border-black/[0.07] dark:border-white/[0.08] pl-10 pr-8 py-2 text-xs text-[#111111] dark:text-[#F5F5F7] placeholder:text-[#9CA3AF] dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#0071E3]/25 dark:focus:ring-[#0A84FF]/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#6B7280] hover:text-[#111111] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500 mr-1.5 flex items-center gap-1">
              <Tag className="h-3 w-3" />
              Category
            </span>
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                categoryFilter === 'ALL'
                  ? 'bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C]'
                  : 'bg-zinc-100 dark:bg-[#232329] text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize transition-colors ${
                  categoryFilter === cat
                    ? 'bg-[#0071E3] dark:bg-[#0A84FF] text-white'
                    : 'bg-zinc-100 dark:bg-[#232329] text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="surface-card rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="h-10 w-10 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
                  <div className="space-y-2">
                    <div className="h-4 w-56 rounded-md bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
                    <div className="h-3 w-36 rounded-md bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
                  </div>
                </div>
                <div className="h-6 w-24 rounded-full bg-zinc-200/70 dark:bg-zinc-800 animate-pulse" />
              </div>
              <div className="h-4 w-full rounded-md bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
              <div className="h-4 w-2/3 rounded-md bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="surface-card rounded-3xl py-20 px-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-[#111111] dark:text-[#F5F5F7]">
            Could not load processing history
          </h3>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#A1A1AA] max-w-sm mx-auto">
            Verify that the backend API is running and try refreshing.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-5 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-5 py-2 text-xs font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-colors"
          >
            Try again
          </button>
        </div>
      ) : groupedDocs.length === 0 ? (
        <div className="surface-card rounded-3xl py-20 px-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-[#232329] text-[#6B7280] dark:text-[#A1A1AA]">
            <FileSearch className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <h3 className="text-base font-semibold text-[#111111] dark:text-[#F5F5F7]">
            No processed history matches
          </h3>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#A1A1AA] max-w-sm mx-auto">
            {searchQuery || outcome !== 'ALL' || categoryFilter !== 'ALL'
              ? 'Try clearing your search or filters to view all processed documents.'
              : 'Once a document finishes extraction (or fails/cancels), it will appear here with full run telemetry.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            {(searchQuery || outcome !== 'ALL' || categoryFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setOutcome('ALL');
                  setCategoryFilter('ALL');
                  setSearchQuery('');
                }}
                className="rounded-full bg-zinc-100 dark:bg-[#232329] px-4 py-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F7]"
              >
                Reset filters
              </button>
            )}
            <Link
              to="/"
              className="rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-5 py-2 text-xs font-medium text-white dark:text-[#0A0A0C]"
            >
              Upload document
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedDocs.map((group) => (
            <section key={group.label}>
              <div className="flex items-center gap-3 mb-3.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
                  {group.label}
                </h2>
                <span className="rounded-full bg-zinc-200/70 dark:bg-[#232329] px-2 py-0.5 text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA] tabular-nums">
                  {group.docs.length}
                </span>
                <div className="h-px flex-1 bg-black/[0.06] dark:bg-white/[0.08]" />
              </div>

              <div className="space-y-3.5">
                {group.docs.map((doc) => {
                  const runDt = getRunTimestamp(doc);
                  const duration = formatDuration(
                    doc.job?.startedAt,
                    doc.job?.completedAt || doc.job?.failedAt
                  );
                  const confidencePct = formatConfidencePercent(doc.processedData?.confidenceScore);
                  const retries = doc.job?.retryCount ?? 0;

                  return (
                    <article
                      key={doc.id}
                      onClick={() => navigate(`/documents/${doc.id}`)}
                      className="surface-card surface-card-hover rounded-2xl p-5 sm:p-6 cursor-pointer transition-all"
                    >
                      {/* Top Row */}
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <FileTypeIcon
                            fileType={doc.fileType}
                            fileName={doc.originalName}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-semibold text-[#111111] dark:text-[#F5F5F7] truncate max-w-xl">
                                {doc.processedData?.title || doc.originalName}
                              </h3>
                              {doc.processedData?.isFinalized && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                  <Lock className="h-2.5 w-2.5" />
                                  Finalized
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6B7280] dark:text-[#A1A1AA]">
                              <span className="font-mono text-[11px] truncate max-w-[240px]">
                                {doc.originalName}
                              </span>
                              <span>·</span>
                              <span className="tabular-nums">
                                {formatFileSize(doc.fileSize)}
                              </span>
                              <span>·</span>
                              <span className="tabular-nums">
                                {format(runDt, 'MMM d, yyyy · h:mm a')}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right Telemetry Chips */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <StatusBadge status={doc.status} />
                          {doc.processedData?.category && (
                            <CategoryBadge category={doc.processedData.category} />
                          )}
                          {confidencePct != null && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                              <ShieldCheck className="h-3 w-3" />
                              {confidencePct}%
                            </span>
                          )}
                          {duration && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 dark:bg-[#232329] px-2.5 py-0.5 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] tabular-nums">
                              <Clock className="h-3 w-3" />
                              {duration}
                            </span>
                          )}
                          {retries > 0 && (
                            <span className="inline-flex items-center rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                              {retries} {retries === 1 ? 'retry' : 'retries'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Middle: Summary or Error */}
                      {doc.status === 'FAILED' && doc.job?.errorMessage ? (
                        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-50/90 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
                          <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">
                            {doc.job.errorMessage}
                          </span>
                        </div>
                      ) : doc.processedData?.summary ? (
                        <div className="mt-4 rounded-xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.04] dark:border-white/[0.06] px-4 py-3">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#0071E3] dark:text-[#409CFF] mb-1">
                            <Sparkles className="h-3 w-3" />
                            Extracted Summary
                          </div>
                          <p className="text-sm text-[#374151] dark:text-[#D4D4D8] line-clamp-2 leading-relaxed">
                            {doc.processedData.summary}
                          </p>
                        </div>
                      ) : null}

                      {/* Bottom Row: Keywords & Quick Actions */}
                      <div
                        className="mt-4 pt-3.5 border-t border-black/[0.05] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {doc.processedData?.keywords &&
                          doc.processedData.keywords.length > 0 ? (
                            doc.processedData.keywords.slice(0, 6).map((kw) => (
                              <span
                                key={kw}
                                className="rounded-full bg-zinc-100 dark:bg-[#232329] px-2.5 py-0.5 text-[11px] font-medium text-[#52525B] dark:text-[#D4D4D8]"
                              >
                                {kw}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-[#9CA3AF] dark:text-zinc-500">
                              No extracted keywords
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Link
                            to={`/documents/${doc.id}`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 dark:bg-[#232329] px-3 py-1.5 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-200 dark:hover:bg-[#2D2D35] transition-colors"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Inspect
                          </Link>

                          {doc.filePath && (
                            <button
                              type="button"
                              onClick={() => handleDownload(doc)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 dark:bg-[#232329] px-3 py-1.5 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-200 dark:hover:bg-[#2D2D35] transition-colors"
                            >
                              <Download className="h-3 w-3" />
                              Source
                            </button>
                          )}

                          {doc.status === 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => exportToJson(api, doc.id)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 dark:bg-[#232329] px-3 py-1.5 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-200 dark:hover:bg-[#2D2D35] transition-colors"
                            >
                              <FileJson className="h-3 w-3" />
                              JSON
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRetry(doc.id)}
                            disabled={retryingId === doc.id || !doc.filePath}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-colors disabled:opacity-40"
                          >
                            {retryingId === doc.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3 w-3" />
                            )}
                            Reprocess
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-[#6B7280] dark:text-[#A1A1AA]">
              <span className="tabular-nums">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-full bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.1] px-4 py-1.5 font-medium text-[#111111] dark:text-[#F5F5F7] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-full bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.1] px-4 py-1.5 font-medium text-[#111111] dark:text-[#F5F5F7] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
