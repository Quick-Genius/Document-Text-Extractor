import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Check, Copy, Lock, Plus, ShieldCheck, X, Loader2 } from 'lucide-react';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { formatConfidencePercent } from '../../utils/format';
import type { ProcessedData } from '../../types/document';

interface EditFormValues {
  title: string;
  category: string;
  summary: string;
  extractedText: string;
}

interface EditFormProps {
  data: ProcessedData;
  isReadOnly?: boolean;
  isSaving?: boolean;
  isFinalizing?: boolean;
  onSave: (payload: EditFormValues & { keywords: string[] }) => void;
  onFinalize?: () => void;
}

export function EditForm({
  data,
  isReadOnly = false,
  isSaving = false,
  isFinalizing = false,
  onSave,
  onFinalize,
}: EditFormProps) {
  const {
    register,
    handleSubmit,
    formState: { isDirty },
  } = useForm<EditFormValues>({
    defaultValues: {
      title: data.title || '',
      category: data.category || '',
      summary: data.summary || '',
      extractedText: data.extractedText || '',
    },
  });

  const [keywords, setKeywords] = useState<string[]>(data.keywords || []);
  const [newKeyword, setNewKeyword] = useState('');
  const [keywordsDirty, setKeywordsDirty] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [confirmFinalize, setConfirmFinalize] = useState(false);

  const anyDirty = isDirty || keywordsDirty;

  const addKeyword = () => {
    const trimmed = newKeyword.trim();
    if (!trimmed || keywords.includes(trimmed)) {
      setNewKeyword('');
      return;
    }
    setKeywords((prev) => [...prev, trimmed]);
    setKeywordsDirty(true);
    setNewKeyword('');
  };

  const removeKeyword = (kw: string) => {
    setKeywords((prev) => prev.filter((item) => item !== kw));
    setKeywordsDirty(true);
  };

  const copyExtractedText = async () => {
    try {
      await navigator.clipboard.writeText(data.extractedText || '');
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const confidencePct = formatConfidencePercent(data.confidenceScore) ?? 0;

  return (
    <>
      <form
        onSubmit={handleSubmit((values) => onSave({ ...values, keywords }))}
        className="space-y-6"
      >
        {/* Top Row: Title & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
              Document Title
            </label>
            <input
              {...register('title')}
              disabled={isReadOnly}
              placeholder="Untitled document"
              className="w-full rounded-xl bg-[#FAFAFA] dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.1] px-3.5 py-2.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] placeholder-[#9CA3AF] dark:placeholder-zinc-500 focus:bg-white dark:focus:bg-[#232329] focus:border-[#0071E3] dark:focus:border-[#0A84FF] focus:outline-none disabled:opacity-65 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
              Category
            </label>
            <input
              {...register('category')}
              disabled={isReadOnly}
              placeholder="e.g. invoice"
              className="w-full rounded-xl bg-[#FAFAFA] dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.1] px-3.5 py-2.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] placeholder-[#9CA3AF] dark:placeholder-zinc-500 focus:bg-white dark:focus:bg-[#232329] focus:border-[#0071E3] dark:focus:border-[#0A84FF] focus:outline-none disabled:opacity-65 transition-all capitalize"
            />
          </div>
        </div>

        {/* Confidence Bar */}
        {typeof data.confidenceScore === 'number' && data.confidenceScore > 0 && (
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#1C1C21] border border-black/[0.06] dark:border-white/[0.08] px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Extraction Confidence
            </div>
            <div className="flex items-center gap-3">
              <div className="w-24 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${Math.min(100, confidencePct)}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F7] tabular-nums">
                {confidencePct}%
              </span>
            </div>
          </div>
        )}

        {/* Summary */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
            Executive Summary
          </label>
          <textarea
            {...register('summary')}
            disabled={isReadOnly}
            rows={4}
            placeholder="Concise summary of the document..."
            className="w-full rounded-2xl bg-[#FAFAFA] dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.1] px-4 py-3 text-sm leading-relaxed text-[#111111] dark:text-[#F5F5F7] placeholder-[#9CA3AF] dark:placeholder-zinc-500 focus:bg-white dark:focus:bg-[#232329] focus:border-[#0071E3] dark:focus:border-[#0A84FF] focus:outline-none disabled:opacity-65 resize-y transition-all"
          />
        </div>

        {/* Keywords */}
        <div className="space-y-2">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
            Keywords
          </label>
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.1] p-3">
            {keywords.length === 0 && isReadOnly && (
              <span className="text-xs text-[#9CA3AF] dark:text-zinc-500">
                No keywords extracted
              </span>
            )}
            {keywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#232329] border border-black/[0.07] dark:border-white/[0.1] px-3 py-1 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] shadow-2xs"
              >
                {kw}
                {!isReadOnly && (
                  <button
                    type="button"
                    aria-label={`Remove keyword ${kw}`}
                    onClick={() => removeKeyword(kw)}
                    className="rounded-full p-0.5 text-[#9CA3AF] hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
            {!isReadOnly && (
              <div className="inline-flex items-center gap-1 ml-1">
                <input
                  type="text"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addKeyword();
                    }
                  }}
                  placeholder="Add keyword..."
                  className="w-28 bg-transparent text-xs text-[#111111] dark:text-[#F5F5F7] placeholder-[#9CA3AF] dark:placeholder-zinc-500 focus:outline-none px-1 py-1"
                />
                {newKeyword.trim() && (
                  <button
                    type="button"
                    onClick={addKeyword}
                    className="inline-flex items-center gap-0.5 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-white dark:text-[#0A0A0C]"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Extracted Text */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
              Extracted Text
            </label>
            {(data.extractedText || '').trim().length > 0 && (
              <button
                type="button"
                onClick={copyExtractedText}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#6B7280] dark:text-[#A1A1AA] hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-[#111111] dark:hover:text-white transition-colors"
              >
                {copiedText ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy text
                  </>
                )}
              </button>
            )}
          </div>
          <textarea
            {...register('extractedText')}
            disabled={isReadOnly}
            rows={(data.extractedText || '').trim().length > 0 ? 12 : 3}
            placeholder="No readable text present — see Executive Summary above."
            className="w-full rounded-2xl bg-[#FAFAFA] dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.1] px-4 py-3 font-mono text-[12.5px] leading-relaxed text-[#111111] dark:text-[#F5F5F7] placeholder-[#9CA3AF] dark:placeholder-zinc-500 focus:bg-white dark:focus:bg-[#232329] focus:border-[#0071E3] dark:focus:border-[#0A84FF] focus:outline-none disabled:opacity-65 resize-y transition-all"
          />
        </div>

        {/* Footer Actions */}
        {!isReadOnly && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div className="text-xs">
              {anyDirty ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Unsaved changes
                </span>
              ) : (
                <span className="text-[#9CA3AF] dark:text-zinc-500">All changes saved</span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={!anyDirty || isSaving}
                className="rounded-full bg-white dark:bg-[#1C1C21] border border-black/[0.1] dark:border-white/[0.12] px-5 py-2.5 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#232329] transition-all disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
              >
                {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save changes
              </button>

              {onFinalize && (
                <button
                  type="button"
                  disabled={isFinalizing}
                  onClick={() => setConfirmFinalize(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] dark:bg-[#F5F5F7] hover:bg-[#262626] dark:hover:bg-white px-5 py-2.5 text-xs font-medium text-white dark:text-[#0A0A0C] transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Finalize &amp; lock
                </button>
              )}
            </div>
          </div>
        )}
      </form>

      <ConfirmDialog
        open={confirmFinalize}
        title="Finalize extracted results?"
        description="Finalizing locks this document from further edits so it is ready for downstream export and audit."
        confirmLabel="Finalize & lock"
        isLoading={isFinalizing}
        onCancel={() => setConfirmFinalize(false)}
        onConfirm={() => {
          setConfirmFinalize(false);
          onFinalize?.();
        }}
      />
    </>
  );
}
