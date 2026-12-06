import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  X,
  ArrowRight,
  ArrowLeft,
  Check,
  Sparkles,
  AlertCircle,
  Loader2,
  FileText,
} from 'lucide-react';
import { uploadDocuments, processDocumentsBatch } from '../../services/documentService';
import { useApi } from '../../hooks/useApi';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { formatFileSize } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';
import type { DocumentRecord } from '../../types/document';

interface FileUploaderProps {
  onUploadComplete: (documents: DocumentRecord[]) => void;
}

type Step = 'select' | 'uploaded';

const FORMAT_CHIPS = ['PDF', 'DOCX', 'PNG / JPG', 'TXT', 'CSV', 'HTML'];

export function FileUploader({ onUploadComplete }: FileUploaderProps) {
  const api = useApi();
  const [files, setFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [step, setStep] = useState<Step>('select');
  const [uploadedDocs, setUploadedDocs] = useState<DocumentRecord[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    setFiles((prev) => [...prev, ...acceptedFiles].slice(0, 10));
    setUploadError(null);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
      'text/csv': ['.csv'],
      'text/html': ['.html'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
    },
    maxSize: 50 * 1024 * 1024,
    maxFiles: 10,
    disabled: step !== 'select' || isUploading,
  });

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadProgress(0);
    setUploadError(null);

    try {
      const response = await uploadDocuments(api, files, (p) => setUploadProgress(p));
      setUploadedDocs(response.documents);
      setStep('uploaded');
      setFiles([]);
    } catch (err: unknown) {
      setUploadError(
        getErrorMessage(err, 'Upload failed. Please check the file format and try again.')
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleProcess = async () => {
    setIsProcessing(true);
    setProcessError(null);

    try {
      const ids = uploadedDocs.map((d) => d.id);
      await processDocumentsBatch(api, ids);
      onUploadComplete(uploadedDocs);
    } catch (err: unknown) {
      setProcessError(
        getErrorMessage(err, 'Could not queue documents for processing. Please try again.')
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setStep('select');
    setUploadedDocs([]);
    setFiles([]);
    setUploadError(null);
    setProcessError(null);
  };

  if (step === 'uploaded') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-6"
      >
        {/* Stepper */}
        <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              </span>
              <span className="text-xs font-medium text-[#111111] dark:text-[#F5F5F7]">
                Uploaded
              </span>
            </div>
            <div className="h-px w-8 bg-zinc-200 dark:bg-zinc-700" />
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0071E3] dark:bg-[#0A84FF] text-white text-xs font-semibold">
                2
              </span>
              <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F7]">
                Start Extraction
              </span>
            </div>
          </div>
          <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
            {uploadedDocs.length} ready
          </span>
        </div>

        {/* Ready Banner */}
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-4 py-3.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white shrink-0">
            <Check className="h-4 w-4" strokeWidth={2.5} />
          </div>
          <div>
            <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
              {uploadedDocs.length} {uploadedDocs.length === 1 ? 'file' : 'files'} staged safely
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Up to 4 files process concurrently; any additional files queue automatically in FIFO order.
            </p>
          </div>
        </div>

        {/* Staged Files */}
        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {uploadedDocs.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between gap-4 rounded-2xl bg-[#F8F8FA] dark:bg-[#1B1B20] border border-black/[0.06] dark:border-white/[0.08] px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileTypeIcon fileType={doc.fileType} fileName={doc.originalName} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111111] dark:text-[#F5F5F7] truncate">
                    {doc.originalName}
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
                    {formatFileSize(doc.fileSize)}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-white dark:bg-[#232329] border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Ready
              </span>
            </div>
          ))}
        </div>

        <AnimatePresence>
          {processError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-start gap-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 p-4 text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <p className="text-sm">{processError}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleReset}
            disabled={isProcessing}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-zinc-100 dark:bg-[#232329] hover:bg-zinc-200/80 dark:hover:bg-[#2E2E36] px-5 py-3 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] transition-colors disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Choose different files
          </button>
          <button
            type="button"
            onClick={handleProcess}
            disabled={isProcessing}
            className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#111111] dark:bg-[#F5F5F7] hover:bg-[#262626] dark:hover:bg-white px-6 py-3 text-sm font-medium text-white dark:text-[#0A0A0C] shadow-sm transition-all active:scale-[0.99] disabled:opacity-70"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Queueing extraction...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Start extraction
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stepper Header */}
      <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C] text-xs font-semibold">
              1
            </span>
            <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F7]">
              Select Files
            </span>
          </div>
          <div className="h-px w-8 bg-zinc-200 dark:bg-zinc-700" />
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 dark:bg-[#232329] text-[#6B7280] dark:text-[#A1A1AA] text-xs font-semibold">
              2
            </span>
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              Extract
            </span>
          </div>
        </div>
        <span className="text-xs text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
          {files.length} / 10 selected
        </span>
      </div>

      {/* Dropzone */}
      <div
        {...getRootProps()}
        className={`group relative overflow-hidden rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-all cursor-pointer ${
          isDragActive
            ? 'border-[#0071E3] dark:border-[#0A84FF] bg-[#0071E3]/[0.05] dark:bg-[#0A84FF]/[0.1]'
            : 'border-zinc-200/90 dark:border-white/[0.12] bg-[#F9FAFB] dark:bg-[#18181D] hover:border-[#0071E3]/50 dark:hover:border-[#0A84FF]/50 hover:bg-blue-50/30 dark:hover:bg-[#1B1C22]'
        }`}
      >
        <input {...getInputProps()} />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-2xl border transition-all duration-200 group-hover:scale-105 ${
              isDragActive
                ? 'bg-[#0071E3] dark:bg-[#0A84FF] text-white border-[#0071E3] dark:border-[#0A84FF] shadow-lg shadow-blue-500/20'
                : 'bg-white dark:bg-[#131316] text-[#111111] dark:text-[#F5F5F7] border-black/[0.08] dark:border-white/[0.1] shadow-sm'
            }`}
          >
            <UploadCloud className="h-7 w-7" strokeWidth={1.65} />
          </div>
          <div className="space-y-1.5">
            <p className="text-base sm:text-lg font-semibold text-[#111111] dark:text-[#F5F5F7] tracking-tight">
              {isDragActive ? 'Drop files to add them' : 'Drag & drop files here, or browse'}
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA]">
              Up to 10 files at once · Maximum 50 MB per file
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            {FORMAT_CHIPS.map((fmt) => (
              <span
                key={fmt}
                className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#232329] border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-[#6B7280] dark:text-[#A1A1AA]"
              >
                <FileText className="h-2.5 w-2.5 opacity-60" />
                {fmt}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Files */}
      <AnimatePresence>
        {files.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-2 max-h-60 overflow-y-auto pr-1"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA] px-1">
              <span>{files.length} ready to upload</span>
              {!isUploading && (
                <button
                  type="button"
                  onClick={() => setFiles([])}
                  className="hover:text-[#111111] dark:hover:text-white transition-colors"
                >
                  Clear all
                </button>
              )}
            </div>
            {files.map((file, index) => (
              <div
                key={`${file.name}-${file.size}-${index}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8F8FA] dark:bg-[#1B1B20] border border-black/[0.06] dark:border-white/[0.08] px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileTypeIcon fileType={file.type} fileName={file.name} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111111] dark:text-[#F5F5F7] truncate">
                      {file.name}
                    </p>
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
                      {formatFileSize(file.size)}
                    </p>
                  </div>
                </div>
                {!isUploading && (
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFile(index);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[#6B7280] dark:text-[#A1A1AA] hover:bg-zinc-200/70 dark:hover:bg-white/10 hover:text-[#111111] dark:hover:text-white transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error */}
      <AnimatePresence>
        {uploadError && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-start gap-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 p-4 text-rose-800 dark:text-rose-200"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <p className="text-sm">{uploadError}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upload Progress */}
      {isUploading && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-[#111111] dark:text-[#F5F5F7] flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3] dark:text-[#0A84FF]" />
              Uploading to workspace...
            </span>
            <span className="text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
              {uploadProgress}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0071E3] dark:bg-[#0A84FF] transition-all duration-200 ease-out"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={handleUpload}
        disabled={files.length === 0 || isUploading}
        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-6 py-3.5 text-sm font-medium text-white dark:text-[#0A0A0C] shadow-sm hover:bg-[#262626] dark:hover:bg-white transition-all active:scale-[0.99] disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-500 dark:disabled:text-zinc-500 disabled:shadow-none disabled:cursor-not-allowed"
      >
        {isUploading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Uploading...
          </>
        ) : (
          <>
            Upload{' '}
            {files.length > 0
              ? `${files.length} ${files.length === 1 ? 'document' : 'documents'}`
              : 'documents'}
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </div>
  );
}
