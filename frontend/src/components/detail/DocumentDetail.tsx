import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Check,
  Copy,
  Cpu,
  Download,
  FileJson,
  Lock,
  PanelLeft,
  Play,
  RotateCcw,
  StopCircle,
  Trash2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useDocument } from '../../hooks/useDocuments';
import { useApi } from '../../hooks/useApi';
import { useAppAuth } from '../../context/authState';
import {
  cancelDocument,
  deleteDocument,
  finalizeDocument,
  getDocumentPreviewUrl,
  processDocument,
  retryDocument,
  updateProcessedData,
} from '../../services/documentService';
import { exportToJson } from '../../services/exportService';
import { ProgressTracker } from './ProgressTracker';
import { EditForm } from './EditForm';
import { StatusBadge } from '../common/StatusBadge';
import { CategoryBadge } from '../common/CategoryBadge';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { ProcessingIconFrame } from '../common/ProcessingIndicator';
import { formatDuration, formatFileSize } from '../../utils/format';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface DocumentDetailProps {
  documentId: string;
}

export function DocumentDetail({ documentId }: DocumentDetailProps) {
  const navigate = useNavigate();
  const api = useApi();
  const queryClient = useQueryClient();
  const { getToken } = useAppAuth();

  const { data: document, isLoading, error } = useDocument(documentId);
  const [token, setToken] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(true);
  const [copiedId, setCopiedId] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [choreographyActive, setChoreographyActive] = useState(false);

  const handlePipelineStart = useCallback(() => {
    setChoreographyActive(true);
  }, []);

  const handlePipelineFinish = useCallback(() => {
    setChoreographyActive(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    getToken()
      .then((t) => {
        if (mounted) setToken(t);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [getToken]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['document', documentId] });
    queryClient.invalidateQueries({ queryKey: ['documents'] });
    queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
  };

  const updateMutation = useMutation({
    mutationFn: (payload: {
      title?: string;
      category?: string;
      summary?: string;
      keywords?: string[];
      extractedText?: string;
    }) => updateProcessedData(api, documentId, payload),
    onSuccess: invalidate,
  });

  const finalizeMutation = useMutation({
    mutationFn: () => finalizeDocument(api, documentId),
    onSuccess: invalidate,
  });

  const retryMutation = useMutation({
    mutationFn: () => retryDocument(api, documentId),
    onSuccess: invalidate,
  });

  const processMutation = useMutation({
    mutationFn: () => processDocument(api, documentId),
    onSuccess: invalidate,
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelDocument(api, documentId),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteDocument(api, documentId, !document?.filePath),
    onSuccess: () => {
      invalidate();
      navigate('/dashboard');
    },
  });

  const handleDownload = async () => {
    const authToken = await getToken();
    const url = getDocumentPreviewUrl(documentId, authToken, true);
    const a = window.document.createElement('a');
    a.href = url;
    a.download = document?.originalName || 'document';
    a.click();
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(documentId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-36 gap-3 text-[#6B7280] dark:text-[#A1A1AA]">
        <Loader2 className="h-6 w-6 animate-spin text-[#0071E3] dark:text-[#0A84FF]" />
        <p className="text-sm font-medium">Loading document workspace...</p>
      </div>
    );
  }

  if (error || !document) {
    return (
      <div className="mx-auto max-w-md py-28 text-center px-4">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[#111111] dark:text-[#F5F5F7]">
          Document not found
        </h2>
        <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#A1A1AA]">
          This document may have been removed or is unavailable.
        </p>
        <Link
          to="/dashboard"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-5 py-2.5 text-xs font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Documents
        </Link>
      </div>
    );
  }

  const isCompleted = document.status === 'COMPLETED';
  const showPipelineTracker =
    Boolean(document.job) && (!isCompleted || choreographyActive);
  const showExtractedPanel = isCompleted && Boolean(document.processedData) && !choreographyActive;
  const headerBadgeStatus =
    choreographyActive && isCompleted ? 'PROCESSING' : document.status;
  const isFinalized = Boolean(document.processedData?.isFinalized);
  const isInFlight =
    document.status === 'PENDING' ||
    document.status === 'QUEUED' ||
    document.status === 'PROCESSING';
  const canRetry =
    document.status === 'FAILED' ||
    document.status === 'CANCELLED' ||
    document.status === 'COMPLETED';

  const hasStoredFile = Boolean(document.filePath);
  const previewUrl = hasStoredFile ? getDocumentPreviewUrl(documentId, token, false) : '';
  const isImage = document.fileType.toLowerCase().includes('image');
  const isIframePreviewable =
    document.fileType.toLowerCase().includes('pdf') ||
    document.fileType.toLowerCase().includes('text');

  const meta = document.processedData?.metadata as Record<string, unknown> | undefined | null;
  const aiModelRaw =
    (typeof meta?.ai_model === 'string' && meta.ai_model) ||
    (typeof meta?.vision_model === 'string' && meta.vision_model) ||
    (typeof meta?.summary_model === 'string' && meta.summary_model) ||
    '';
  const extractedByLabel =
    aiModelRaw ||
    (meta?.vision_used ? 'Groq Vision AI' : meta?.ocr_used ? 'Tesseract OCR' : '');

  return (
    <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 pt-8 sm:pt-12 pb-24 space-y-7">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Documents
        </Link>
        <Link
          to="/history"
          className="text-xs font-medium text-[#0071E3] dark:text-[#409CFF] hover:underline"
        >
          View Processing History
        </Link>
      </div>

      {/* Document Header */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-black/[0.07] dark:border-white/[0.08]">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <ProcessingIconFrame
            isProcessing={document.status === 'PROCESSING'}
            isQueued={document.status === 'QUEUED' || document.status === 'PENDING'}
          >
            <FileTypeIcon
              fileType={document.fileType}
              fileName={document.originalName}
              size="lg"
            />
          </ProcessingIconFrame>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#111111] dark:text-[#F5F5F7] truncate max-w-2xl">
                {document.processedData?.title || document.originalName}
              </h1>
              <StatusBadge
                status={headerBadgeStatus}
                queuePosition={document.queuePosition}
              />
              {document.processedData?.category && (
                <CategoryBadge category={document.processedData.category} />
              )}
              {isFinalized && (
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 dark:bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-white dark:text-[#0A0A0C]">
                  <Lock className="h-3 w-3" />
                  Finalized
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280] dark:text-[#A1A1AA]">
              <span className="truncate max-w-[240px]">{document.originalName}</span>
              <span>·</span>
              <span className="tabular-nums">{formatFileSize(document.fileSize)}</span>
              <span>·</span>
              <span>{format(new Date(document.uploadedAt), 'MMM d, yyyy · h:mm a')}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {hasStoredFile && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                showPreview
                  ? 'bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C] border-[#111111] dark:border-[#F5F5F7]'
                  : 'bg-white dark:bg-[#141417] text-[#111111] dark:text-[#F5F5F7] border-black/[0.09] dark:border-white/[0.12] hover:bg-zinc-50 dark:hover:bg-[#1C1C21]'
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" />
              {showPreview ? 'Hide preview' : 'Show preview'}
            </button>
          )}

          {document.status === 'PENDING' && (
            <button
              type="button"
              onClick={() => processMutation.mutate()}
              disabled={processMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] dark:bg-[#0A84FF] hover:bg-[#0062C4] dark:hover:bg-[#409CFF] px-4 py-2 text-xs font-medium text-white transition-colors disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Start extraction
            </button>
          )}

          {isInFlight && document.status !== 'PENDING' && (
            <button
              type="button"
              onClick={() => cancelMutation.mutate()}
              disabled={cancelMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#141417] border border-black/[0.09] dark:border-white/[0.12] hover:bg-zinc-50 dark:hover:bg-[#1C1C21] px-3.5 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 transition-colors disabled:opacity-50"
            >
              <StopCircle className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}

          {canRetry && (
            <button
              type="button"
              onClick={() => retryMutation.mutate()}
              disabled={retryMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#141417] border border-black/[0.09] dark:border-white/[0.12] hover:bg-zinc-50 dark:hover:bg-[#1C1C21] px-3.5 py-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] transition-colors disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {retryMutation.isPending ? 'Queueing...' : 'Reprocess'}
            </button>
          )}

          {hasStoredFile && (
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#141417] border border-black/[0.09] dark:border-white/[0.12] hover:bg-zinc-50 dark:hover:bg-[#1C1C21] px-3.5 py-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          )}

          <button
            type="button"
            disabled={!isCompleted}
            onClick={() => exportToJson(api, documentId)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#141417] border border-black/[0.09] dark:border-white/[0.12] hover:bg-zinc-50 dark:hover:bg-[#1C1C21] px-3.5 py-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/30 hover:bg-rose-100/80 dark:hover:bg-rose-500/25 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </section>

      {/* Pipeline Tracker (smooth enter & smooth collapse on completion) */}
      <AnimatePresence>
        {showPipelineTracker && document.job && (
          <ProgressTracker
            key={`${documentId}-${document.job.id}`}
            job={document.job}
            documentId={documentId}
            documentStatus={document.status}
            onPipelineStart={handlePipelineStart}
            onPipelineFinish={handlePipelineFinish}
          />
        )}
      </AnimatePresence>

      {/* Split Workspace */}
      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          showPreview && hasStoredFile ? 'lg:grid-cols-12' : ''
        }`}
      >
        {/* Left: Source Preview */}
        {showPreview && hasStoredFile && (
          <div className="lg:col-span-5 surface-card rounded-3xl overflow-hidden lg:sticky lg:top-24">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#1C1C21]">
              <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F7]">
                Source Preview
              </span>
              <span className="text-[11px] text-[#6B7280] dark:text-[#A1A1AA] font-mono truncate max-w-[180px]">
                {document.fileType}
              </span>
            </div>
            <div className="bg-[#F4F4F5] dark:bg-[#0E0E11] min-h-[420px] max-h-[680px] flex items-center justify-center overflow-auto">
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={document.originalName}
                  className="max-w-full max-h-[660px] object-contain p-4"
                />
              ) : isIframePreviewable ? (
                <iframe
                  title={document.originalName}
                  src={previewUrl}
                  className="w-full h-[620px] bg-white border-0"
                />
              ) : (
                <div className="p-8 text-center space-y-3">
                  <FileTypeIcon
                    fileType={document.fileType}
                    fileName={document.originalName}
                    size="lg"
                  />
                  <p className="text-sm font-medium text-[#111111] dark:text-[#F5F5F7]">
                    Inline preview unavailable for this format
                  </p>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-4 py-2 text-xs font-medium text-white dark:text-[#0A0A0C]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download original
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right: Structured Intelligence + Metadata */}
        <div
          className={
            showPreview && hasStoredFile ? 'lg:col-span-7 space-y-6' : 'space-y-6'
          }
        >
          <AnimatePresence mode="wait">
            {showExtractedPanel && document.processedData ? (
              <motion.div
                key="extracted-panel"
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.985 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="surface-card rounded-3xl p-6 sm:p-8"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
                  <div>
                    <h2 className="text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
                      Extracted Intelligence
                    </h2>
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA] mt-0.5">
                      {isFinalized
                        ? 'This document is finalized and locked.'
                        : 'Review, edit, or finalize the structured output.'}
                    </p>
                  </div>
                  {extractedByLabel && (
                    <span
                      title={typeof meta?.parser === 'string' ? `Parser: ${meta.parser}` : 'Extraction Engine'}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F7] dark:bg-[#1E1E24] border border-black/[0.06] dark:border-white/[0.09] px-2.5 py-1 text-[11px] font-medium text-[#52525B] dark:text-[#D4D4D8] font-mono shrink-0"
                    >
                      <Cpu className="h-3 w-3 text-[#0071E3] dark:text-[#409CFF]" />
                      {extractedByLabel}
                    </span>
                  )}
                </div>

                <EditForm
                  key={`${document.processedData.id}-${document.updatedAt || ''}-${String(isFinalized)}`}
                  data={document.processedData}
                  isReadOnly={isFinalized}
                  isSaving={updateMutation.isPending}
                  isFinalizing={finalizeMutation.isPending}
                  onSave={(payload) => updateMutation.mutate(payload)}
                  onFinalize={() => finalizeMutation.mutate()}
                />
              </motion.div>
            ) : isInFlight || choreographyActive ? (
              <motion.div
                key="synthesizing-panel"
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.985 }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="surface-card rounded-3xl p-6 sm:p-7 space-y-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
                      Synthesizing Structured Intelligence
                    </h2>
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA] mt-0.5">
                      Structured fields will appear here automatically as soon as the worker commits.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-[#0A84FF]/15 px-3 py-1 text-[11px] font-medium text-[#0071E3] dark:text-[#409CFF]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Generating
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.04] dark:border-white/[0.06] p-4 space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500">
                      Suggested Title &amp; Category
                    </div>
                    <div className="h-5 w-2/3 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
                    <div className="flex gap-2 pt-1">
                      <div className="h-5 w-20 rounded-full bg-blue-100/80 dark:bg-[#0A84FF]/20 animate-pulse" />
                      <div className="h-5 w-24 rounded-full bg-emerald-100/70 dark:bg-emerald-500/20 animate-pulse" />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.04] dark:border-white/[0.06] p-4 space-y-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500">
                      Executive Summary
                    </div>
                    <div className="h-3.5 w-full rounded-md bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
                    <div className="h-3.5 w-5/6 rounded-md bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
                    <div className="h-3.5 w-3/5 rounded-md bg-zinc-200/60 dark:bg-zinc-800/70 animate-pulse" />
                  </div>

                  <div className="rounded-2xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.04] dark:border-white/[0.06] p-4 space-y-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500">
                      Keywords &amp; Entities
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[64, 88, 72, 96, 68].map((w, idx) => (
                        <div
                          key={idx}
                          style={{ width: `${w}px` }}
                          className="h-6 rounded-full bg-zinc-200/80 dark:bg-zinc-800 animate-pulse"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* Metadata Card */}
          <div className="surface-card rounded-3xl p-6">
            <h3 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F7] mb-4">
              Record Metadata
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-2xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.05] dark:border-white/[0.08] p-3.5">
                <dt className="text-[#6B7280] dark:text-[#A1A1AA] font-medium">Document ID</dt>
                <dd className="mt-1 flex items-center justify-between gap-2 font-mono text-[#111111] dark:text-[#F5F5F7]">
                  <span className="truncate">{documentId}</span>
                  <button
                    type="button"
                    onClick={copyId}
                    aria-label="Copy document ID"
                    className="shrink-0 rounded-md p-1 text-[#6B7280] dark:text-[#A1A1AA] hover:bg-zinc-200/70 dark:hover:bg-white/10 hover:text-[#111111] dark:hover:text-white"
                  >
                    {copiedId ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </dd>
              </div>

              <div className="rounded-2xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.05] dark:border-white/[0.08] p-3.5">
                <dt className="text-[#6B7280] dark:text-[#A1A1AA] font-medium">Job Status &amp; Retries</dt>
                <dd className="mt-1 flex items-center justify-between gap-2 font-medium text-[#111111] dark:text-[#F5F5F7]">
                  <span>{document.job?.status || 'Not queued'}</span>
                  <span className="text-[11px] text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
                    {document.job?.retryCount ?? 0} / {document.job?.maxRetries ?? 3} retries
                  </span>
                </dd>
              </div>

              {document.job?.startedAt && (
                <div className="rounded-2xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.05] dark:border-white/[0.08] p-3.5">
                  <dt className="text-[#6B7280] dark:text-[#A1A1AA] font-medium">Started</dt>
                  <dd className="mt-1 font-medium text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                    {format(new Date(document.job.startedAt), 'MMM d, HH:mm:ss')}
                  </dd>
                </div>
              )}

              {(document.job?.completedAt || document.job?.failedAt) && (
                <div className="rounded-2xl bg-[#F7F7F9] dark:bg-[#19191E] border border-black/[0.05] dark:border-white/[0.08] p-3.5">
                  <dt className="text-[#6B7280] dark:text-[#A1A1AA] font-medium">
                    {document.job?.failedAt ? 'Failed' : 'Completed'}
                  </dt>
                  <dd className="mt-1 flex items-center justify-between gap-2 font-medium text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                    <span>
                      {format(
                        new Date(document.job.completedAt || document.job.failedAt || ''),
                        'MMM d, HH:mm:ss'
                      )}
                    </span>
                    {formatDuration(
                      document.job?.startedAt,
                      document.job?.completedAt || document.job?.failedAt
                    ) && (
                      <span className="rounded-full bg-white dark:bg-[#232329] px-2 py-0.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                        {formatDuration(
                          document.job?.startedAt,
                          document.job?.completedAt || document.job?.failedAt
                        )}
                      </span>
                    )}
                  </dd>
                </div>
              )}

              {document.job?.errorMessage && (
                <div className="sm:col-span-2 rounded-2xl bg-rose-50/90 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 p-3.5">
                  <dt className="text-rose-700 dark:text-rose-300 font-medium">Error Details</dt>
                  <dd className="mt-1 text-rose-800 dark:text-rose-200 leading-relaxed">
                    {document.job.errorMessage}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        tone="danger"
        isLoading={deleteMutation.isPending}
        title={hasStoredFile ? 'Delete stored document?' : 'Remove document record?'}
        description={
          hasStoredFile
            ? 'This permanently deletes the uploaded file from storage while keeping the record.'
            : 'This permanently removes the record and all extracted data.'
        }
        confirmLabel={hasStoredFile ? 'Delete File' : 'Remove Permanently'}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  );
}
