import { useState, useMemo, useCallback } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  getSortedRowModel,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useNavigate, Link } from 'react-router-dom';
import { format } from 'date-fns';
import {
  ArrowUpDown,
  CheckCircle2,
  AlertCircle,
  FileSearch,
  ChevronLeft,
  ChevronRight,
  Lock,
  X,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useDocuments } from '../../hooks/useDocuments';
import { useApi } from '../../hooks/useApi';
import {
  cancelDocument,
  retryDocument,
  deleteDocument,
  processDocument,
} from '../../services/documentService';
import { StatusFilter } from './StatusFilter';
import { SearchBar } from './SearchBar';
import { ActionButtons } from './ActionButtons';
import { StatusBadge } from '../common/StatusBadge';
import { CategoryBadge } from '../common/CategoryBadge';
import { FileTypeIcon } from '../common/FileTypeIcon';
import {
  ProcessingActivityMeter,
  ProcessingIconFrame,
} from '../common/ProcessingIndicator';
import { formatConfidencePercent, formatDuration, formatFileSize } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';
import type { DocumentRecord } from '../../types/document';

export function DocumentList() {
  const api = useApi();
  const navigate = useNavigate();

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const filters = useMemo(
    () => ({
      status: selectedStatuses.length > 0 ? selectedStatuses.join(',') : undefined,
      search: searchQuery || undefined,
      sort_by: 'uploadedAt',
      order: 'desc' as const,
      page,
      limit: 10,
    }),
    [selectedStatuses, searchQuery, page]
  );

  const { data, isLoading, error, refetch } = useDocuments(filters);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  }, []);

  const handleProcess = useCallback(
    async (documentId: string) => {
      try {
        await processDocument(api, documentId);
        showToast('success', 'Extraction queued');
        refetch();
      } catch (err: unknown) {
        showToast('error', getErrorMessage(err, 'Failed to start extraction'));
        throw err;
      }
    },
    [api, refetch, showToast]
  );

  const handleCancel = useCallback(
    async (documentId: string) => {
      try {
        await cancelDocument(api, documentId);
        showToast('success', 'Processing cancelled');
        refetch();
      } catch (err: unknown) {
        showToast('error', getErrorMessage(err, 'Failed to cancel document'));
        throw err;
      }
    },
    [api, refetch, showToast]
  );

  const handleRetry = useCallback(
    async (documentId: string) => {
      try {
        await retryDocument(api, documentId);
        showToast('success', 'Document queued for reprocessing');
        refetch();
      } catch (err: unknown) {
        showToast('error', getErrorMessage(err, 'Failed to reprocess document'));
        throw err;
      }
    },
    [api, refetch, showToast]
  );

  const handleDelete = useCallback(
    async (documentId: string, permanent: boolean) => {
      try {
        await deleteDocument(api, documentId, permanent);
        showToast(
          'success',
          permanent ? 'Record permanently removed' : 'File deleted from storage'
        );
        refetch();
      } catch (err: unknown) {
        showToast('error', getErrorMessage(err, 'Failed to delete document'));
        throw err;
      }
    },
    [api, refetch, showToast]
  );

  const columns = useMemo<ColumnDef<DocumentRecord>[]>(
    () => [
      {
        accessorKey: 'originalName',
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting()}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white transition-colors"
          >
            Document
            <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        cell: ({ row }) => {
          const doc = row.original;
          const isProcessing = doc.status === 'PROCESSING';
          const isQueued = doc.status === 'QUEUED' || doc.status === 'PENDING';
          return (
            <div className="flex items-center gap-3.5 min-w-0">
              <ProcessingIconFrame isProcessing={isProcessing} isQueued={isQueued}>
                <FileTypeIcon fileType={doc.fileType} fileName={doc.originalName} />
              </ProcessingIconFrame>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm text-[#111111] dark:text-[#F5F5F7] truncate max-w-[260px]">
                    {doc.processedData?.title || doc.originalName}
                  </span>
                  {doc.processedData?.isFinalized && (
                    <span
                      title="Finalized"
                      className="inline-flex items-center gap-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280] dark:text-[#A1A1AA]"
                    >
                      <Lock className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-[#6B7280] dark:text-[#A1A1AA] mt-0.5">
                  <span className="truncate max-w-[200px]">{doc.originalName}</span>
                  <span>·</span>
                  <span className="tabular-nums shrink-0">{formatFileSize(doc.fileSize)}</span>
                </div>
                {isProcessing && (
                  <div className="mt-1.5 processing-bar-track h-1 w-36 rounded-full bg-[#0071E3]/15 dark:bg-[#0A84FF]/20">
                    <div className="processing-bar-fill bg-gradient-to-r from-[#0071E3]/40 via-[#0071E3] to-[#409CFF] dark:from-[#0A84FF]/40 dark:via-[#409CFF] dark:to-[#64D2FF]" />
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'category',
        header: () => (
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
            Category
          </span>
        ),
        cell: ({ row }) => {
          const category = row.original.processedData?.category;
          return category ? (
            <CategoryBadge category={category} />
          ) : (
            <span className="text-xs text-[#9CA3AF] dark:text-zinc-600">Unclassified</span>
          );
        },
      },
      {
        accessorKey: 'status',
        header: () => (
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
            Status
          </span>
        ),
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.status}
            queuePosition={row.original.queuePosition}
          />
        ),
      },
      {
        id: 'telemetry',
        header: () => (
          <span className="hidden md:inline-block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
            Run Info
          </span>
        ),
        cell: ({ row }) => {
          const doc = row.original;
          const isProcessing = doc.status === 'PROCESSING';
          const isQueued = doc.status === 'QUEUED' || doc.status === 'PENDING';
          if (isProcessing || isQueued) {
            return (
              <div className="hidden md:flex">
                <ProcessingActivityMeter status={doc.status} />
              </div>
            );
          }

          const duration = formatDuration(
            doc.job?.startedAt,
            doc.job?.completedAt || doc.job?.failedAt
          );
          const confidencePct = formatConfidencePercent(doc.processedData?.confidenceScore);
          return (
            <div className="hidden md:flex flex-col gap-0.5 text-xs tabular-nums">
              {confidencePct != null ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-3 w-3" />
                  {confidencePct}% match
                </span>
              ) : (
                <span className="text-[#9CA3AF] dark:text-zinc-500">—</span>
              )}
              {duration && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] dark:text-[#A1A1AA]">
                  <Clock className="h-2.5 w-2.5" />
                  {duration}
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'uploadedAt',
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting()}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white transition-colors"
          >
            Uploaded
            <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        cell: ({ row }) => {
          const dt = new Date(row.original.uploadedAt);
          return (
            <div className="text-sm tabular-nums">
              <p className="font-medium text-[#111111] dark:text-[#F5F5F7]">
                {format(dt, 'MMM d, yyyy')}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA]">
                {format(dt, 'h:mm a')}
              </p>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => (
          <span className="block text-right text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
            Actions
          </span>
        ),
        cell: ({ row }) => (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <ActionButtons
              document={row.original}
              onProcess={handleProcess}
              onCancel={handleCancel}
              onRetry={handleRetry}
              onDelete={handleDelete}
            />
          </div>
        ),
      },
    ],
    [handleProcess, handleCancel, handleRetry, handleDelete]
  );

  const table = useReactTable({
    data: data?.documents || [],
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const handleStatusChange = useCallback((statuses: string[]) => {
    setSelectedStatuses(statuses);
    setPage(1);
  }, []);

  const handleSearchChange = useCallback((query: string) => {
    setSearchQuery(query);
    setPage(1);
  }, []);

  const totalPages = data?.pagination?.pages ?? 0;

  return (
    <div className="flex flex-col w-full">
      {/* Toast */}
      {toast && (
        <div
          className={`mx-5 mt-5 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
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

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-6 py-5 border-b border-black/[0.06] dark:border-white/[0.08]">
        <StatusFilter selected={selectedStatuses} onChange={handleStatusChange} />
        <SearchBar value={searchQuery} onSearch={handleSearchChange} />
      </div>

      {/* Loading / Error / Table */}
      {isLoading ? (
        <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          <div className="px-6 py-3.5 bg-[#FAFAFA]/80 dark:bg-[#1C1C21]/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500">
            <span>Loading workspace records...</span>
            <span>Syncing</span>
          </div>
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="h-10 w-10 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 animate-pulse shrink-0" />
                <div className="space-y-2 flex-1 max-w-xs">
                  <div className="h-4 w-3/4 rounded-md bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
                  <div className="h-3 w-1/2 rounded-md bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
                </div>
              </div>
              <div className="hidden sm:block h-6 w-20 rounded-full bg-zinc-200/70 dark:bg-zinc-800 animate-pulse" />
              <div className="h-6 w-24 rounded-full bg-zinc-200/70 dark:bg-zinc-800 animate-pulse" />
              <div className="hidden md:block h-8 w-24 rounded-md bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
              <div className="h-8 w-16 rounded-full bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="py-20 px-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-[#111111] dark:text-[#F5F5F7]">
            Could not load documents
          </h3>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#A1A1AA] max-w-sm mx-auto">
            Verify that the backend API is running and try refreshing.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-5 py-2 text-xs font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-colors"
            >
              Try again
            </button>
            <Link
              to="/overview"
              className="rounded-full bg-zinc-100 dark:bg-[#232329] px-5 py-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-200 dark:hover:bg-[#2C2C34] transition-colors"
            >
              Explore demo
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-b border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAFA]/80 dark:bg-[#1C1C21]/70"
                >
                  {headerGroup.headers.map((header) => (
                    <th key={header.id} className="px-6 py-3.5 font-normal">
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {table.getRowModel().rows.length > 0 ? (
                table.getRowModel().rows.map((row) => {
                  const status = row.original.status;
                  const rowHighlight =
                    status === 'PROCESSING'
                      ? 'bg-[#0071E3]/[0.04] dark:bg-[#0A84FF]/[0.07] hover:bg-[#0071E3]/[0.07] dark:hover:bg-[#0A84FF]/[0.11] border-l-2 border-l-[#0071E3] dark:border-l-[#0A84FF]'
                      : status === 'QUEUED'
                        ? 'bg-amber-50/40 dark:bg-amber-500/[0.04] hover:bg-amber-50/70 dark:hover:bg-amber-500/[0.08]'
                        : 'hover:bg-[#F8F8FA] dark:hover:bg-[#1C1C22]/70';
                  return (
                    <tr
                      key={row.id}
                      onClick={() => navigate(`/documents/${row.original.id}`)}
                      className={`group cursor-pointer transition-colors ${rowHighlight}`}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-6 py-4 align-middle">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={columns.length} className="px-6 py-20 text-center">
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-[#232329] text-[#6B7280] dark:text-[#A1A1AA]">
                      <FileSearch className="h-6 w-6" strokeWidth={1.75} />
                    </div>
                    <h4 className="text-base font-semibold text-[#111111] dark:text-[#F5F5F7]">
                      No documents yet
                    </h4>
                    <p className="mt-1 text-sm text-[#6B7280] dark:text-[#A1A1AA] max-w-sm mx-auto">
                      {searchQuery || selectedStatuses.length > 0
                        ? 'Try clearing your search or status filters.'
                        : 'Upload your first PDF, DOCX, or image to start extracting structured data.'}
                    </p>
                    {!searchQuery && selectedStatuses.length === 0 && (
                      <Link
                        to="/"
                        className="mt-5 inline-flex items-center rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-5 py-2 text-xs font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-colors"
                      >
                        Upload document
                      </Link>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.08] text-xs text-[#6B7280] dark:text-[#A1A1AA]">
          <span className="tabular-nums">
            Page {page} of {totalPages} · {data?.pagination?.total ?? 0} total
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1C21] text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#232329] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1C21] text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#232329] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
