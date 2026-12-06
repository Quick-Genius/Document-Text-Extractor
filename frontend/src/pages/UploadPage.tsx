import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import {
  Activity,
  ArrowRight,
  Check,
  Clock,
  Cpu,
  History,
  Sparkles,
} from 'lucide-react';
import { FileUploader } from '../components/upload/FileUploader';
import { useDashboardStats, useDocuments } from '../hooks/useDocuments';
import { FileTypeIcon } from '../components/common/FileTypeIcon';
import { StatusBadge } from '../components/common/StatusBadge';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { ProcessingIconFrame } from '../components/common/ProcessingIndicator';
import type { DocumentRecord } from '../types/document';

export function UploadPage() {
  const navigate = useNavigate();
  const [queuedDocs, setQueuedDocs] = useState<DocumentRecord[]>([]);

  const { data: stats } = useDashboardStats();
  const { data: recentData, isLoading: recentLoading } = useDocuments({
    sort_by: 'uploadedAt',
    order: 'desc',
    page: 1,
    limit: 5,
  });

  const recentDocs = recentData?.documents ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 pt-10 sm:pt-14 pb-24">
      {/* Studio Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#131316] border border-black/[0.07] dark:border-white/[0.1] px-3 py-1 text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA] shadow-2xs mb-4">
            <Sparkles className="h-3.5 w-3.5 text-[#0071E3] dark:text-[#0A84FF]" />
            Ingest Studio
          </div>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F7]">
            Upload &amp; extract documents
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#6B7280] dark:text-[#A1A1AA] max-w-2xl">
            Stage up to 10 files per batch. Up to 4 documents run concurrently while remaining files queue cleanly in FIFO order.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/history"
            className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#131316] border border-black/[0.09] dark:border-white/[0.12] px-4 py-2.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#1C1C21] transition-colors"
          >
            <History className="h-4 w-4 text-[#6B7280] dark:text-[#A1A1AA]" />
            History
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-5 py-2.5 text-sm font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-colors"
          >
            Dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Main Uploader */}
        <div className="lg:col-span-7">
          <AnimatePresence mode="wait">
            {queuedDocs.length === 0 ? (
              <motion.section
                key="uploader"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="surface-card rounded-3xl p-6 sm:p-8"
              >
                <FileUploader onUploadComplete={setQueuedDocs} />
              </motion.section>
            ) : (
              <motion.section
                key="queued"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="surface-card rounded-3xl p-8 sm:p-12 text-center"
              >
                <motion.div
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1, type: 'spring', stiffness: 260, damping: 20 }}
                  className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                >
                  <Check className="h-7 w-7" strokeWidth={2.5} />
                </motion.div>

                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
                  Extraction started
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-[#6B7280] dark:text-[#A1A1AA] max-w-md mx-auto">
                  {queuedDocs.length}{' '}
                  {queuedDocs.length === 1 ? 'document has' : 'documents have'} been queued for background extraction.
                </p>

                <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQueuedDocs([])}
                    className="w-full sm:w-auto rounded-full bg-zinc-100 dark:bg-[#232329] hover:bg-zinc-200/80 dark:hover:bg-[#2E2E36] px-6 py-3 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] transition-colors"
                  >
                    Upload more
                  </button>
                  {queuedDocs.length === 1 && (
                    <button
                      type="button"
                      onClick={() => navigate(`/documents/${queuedDocs[0].id}`)}
                      className="w-full sm:w-auto rounded-full bg-white dark:bg-[#1C1C21] border border-black/[0.09] dark:border-white/[0.12] hover:bg-zinc-50 dark:hover:bg-[#232329] px-6 py-3 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] transition-colors"
                    >
                      Inspect document
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#111111] dark:bg-[#F5F5F7] hover:bg-[#262626] dark:hover:bg-white px-6 py-3 text-sm font-medium text-white dark:text-[#0A0A0C] transition-all active:scale-[0.98]"
                  >
                    Open dashboard
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Pipeline Capacity & Recent History */}
        <aside className="lg:col-span-5 space-y-5">
          {/* Worker Capacity Card */}
          <div className="surface-card rounded-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#409CFF]">
                  <Cpu className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F7]">
                    Pipeline Capacity
                  </h2>
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA]">
                    4 concurrent worker slots
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <Activity className="h-3 w-3" />
                {stats ? `${stats.active_jobs} active` : 'Ready'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl bg-[#F8F8FA] dark:bg-[#1B1B20] border border-black/[0.05] dark:border-white/[0.07] p-3.5">
                <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#A1A1AA]">
                  Success Rate
                </p>
                <p className="mt-1 text-xl font-semibold text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                  {stats ? `${stats.success_rate.toFixed(1)}%` : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8F8FA] dark:bg-[#1B1B20] border border-black/[0.05] dark:border-white/[0.07] p-3.5">
                <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#A1A1AA]">
                  OCR &amp; AI Fallback
                </p>
                <p className="mt-1 text-sm font-semibold text-[#111111] dark:text-[#F5F5F7]">
                  Tesseract + Groq
                </p>
              </div>
            </div>
          </div>

          {/* Recent Activity / History Feed */}
          <div className="surface-card rounded-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#6B7280] dark:text-[#A1A1AA]" />
                <h2 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F7]">
                  Recent Activity
                </h2>
              </div>
              <Link
                to="/history"
                className="text-xs font-medium text-[#0071E3] dark:text-[#409CFF] hover:underline inline-flex items-center gap-1"
              >
                Full history
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {recentLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-14 rounded-2xl bg-zinc-100 dark:bg-[#1B1B20] animate-pulse"
                  />
                ))}
              </div>
            ) : recentDocs.length === 0 ? (
              <div className="rounded-2xl bg-[#F8F8FA] dark:bg-[#1B1B20] border border-dashed border-black/[0.08] dark:border-white/[0.08] p-6 text-center">
                <p className="text-sm font-medium text-[#111111] dark:text-[#F5F5F7]">
                  No recent documents yet
                </p>
                <p className="mt-1 text-xs text-[#6B7280] dark:text-[#A1A1AA]">
                  Uploaded and processed files will show up here for quick access.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentDocs.map((doc) => (
                  <Link
                    key={doc.id}
                    to={`/documents/${doc.id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8F8FA] dark:bg-[#1B1B20] border border-black/[0.05] dark:border-white/[0.07] px-3.5 py-3 hover:border-black/[0.12] dark:hover:border-white/[0.16] transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ProcessingIconFrame
                        isProcessing={doc.status === 'PROCESSING'}
                        isQueued={doc.status === 'QUEUED' || doc.status === 'PENDING'}
                      >
                        <FileTypeIcon
                          fileType={doc.fileType}
                          fileName={doc.originalName}
                          size="sm"
                        />
                      </ProcessingIconFrame>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F7] truncate">
                          {doc.processedData?.title || doc.originalName}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#6B7280] dark:text-[#A1A1AA]">
                          <span>
                            {formatDistanceToNow(new Date(doc.uploadedAt), {
                              addSuffix: true,
                            })}
                          </span>
                          {doc.processedData?.category && (
                            <>
                              <span>·</span>
                              <CategoryBadge category={doc.processedData.category} />
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge
                        status={doc.status}
                        queuePosition={doc.queuePosition}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
