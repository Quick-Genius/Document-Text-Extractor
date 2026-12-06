import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Check, FileSearch, Sparkles, Tag, Zap } from 'lucide-react';
import { FileUploader } from '../components/upload/FileUploader';
import type { DocumentRecord } from '../types/document';

export function UploadPage() {
  const navigate = useNavigate();
  const [queuedDocs, setQueuedDocs] = useState<DocumentRecord[]>([]);

  return (
    <div className="mx-auto w-full max-w-4xl px-5 sm:px-8 pt-12 sm:pt-16 pb-24">
      {/* Header */}
      <div className="text-center mb-10 sm:mb-12">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#141417] border border-black/[0.07] dark:border-white/[0.1] px-3 py-1 text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA] shadow-2xs mb-5">
          <Sparkles className="h-3.5 w-3.5 text-[#0071E3] dark:text-[#0A84FF]" />
          Intelligent Ingestion
        </div>
        <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F7]">
          Upload your documents
        </h1>
        <p className="mt-3 text-sm sm:text-base text-[#6B7280] dark:text-[#A1A1AA] max-w-lg mx-auto leading-relaxed">
          Drop raw files below. We’ll parse the text, classify the content, and stream live updates to your dashboard.
        </p>
      </div>

      {/* Main Card */}
      <AnimatePresence mode="wait">
        {queuedDocs.length === 0 ? (
          <motion.section
            key="uploader"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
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
              {queuedDocs.length} {queuedDocs.length === 1 ? 'document has' : 'documents have'} been queued for background processing.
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

      {/* Subtle Feature Row */}
      <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white/80 dark:bg-[#141417] border border-black/[0.05] dark:border-white/[0.08] p-5">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#111111] dark:text-[#F5F5F7]">
            <FileSearch className="h-4 w-4 text-[#0071E3] dark:text-[#0A84FF]" />
            OCR &amp; Parsing
          </div>
          <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#A1A1AA] leading-relaxed">
            Extracts clean text from native PDFs, DOCX files, and scanned images.
          </p>
        </div>
        <div className="rounded-2xl bg-white/80 dark:bg-[#141417] border border-black/[0.05] dark:border-white/[0.08] p-5">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#111111] dark:text-[#F5F5F7]">
            <Tag className="h-4 w-4 text-[#0071E3] dark:text-[#0A84FF]" />
            Auto-Classification
          </div>
          <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#A1A1AA] leading-relaxed">
            Detects categories, key entities, and concise executive summaries.
          </p>
        </div>
        <div className="rounded-2xl bg-white/80 dark:bg-[#141417] border border-black/[0.05] dark:border-white/[0.08] p-5">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#111111] dark:text-[#F5F5F7]">
            <Zap className="h-4 w-4 text-[#0071E3] dark:text-[#0A84FF]" />
            Real-time Progress
          </div>
          <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#A1A1AA] leading-relaxed">
            Watch every pipeline stage live via WebSocket updates.
          </p>
        </div>
      </div>
    </div>
  );
}
