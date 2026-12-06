import { useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Cpu,
  Database,
  FileSearch,
  Loader2,
  Play,
  AlertCircle,
  Wifi,
} from 'lucide-react';
import { useWebSocket } from '../../hooks/useWebSocket';
import { useAppAuth } from '../../context/authState';
import type { JobInfo } from '../../types/document';

interface ProgressTrackerProps {
  job: JobInfo;
  documentStatus?: string;
}

const STAGES = [
  { id: 'job_started', label: 'Queued', icon: Play },
  { id: 'parsing', label: 'Parsing', icon: FileSearch },
  { id: 'extraction', label: 'Extracting', icon: Cpu },
  { id: 'storing_results', label: 'Saving', icon: Database },
  { id: 'job_completed', label: 'Done', icon: Check },
];

function resolveStageIndex(statusKey: string, jobStatus: string): number {
  if (statusKey === 'job_completed' || jobStatus === 'COMPLETED') return 4;
  if (statusKey === 'storing_results') return 3;
  if (statusKey === 'extraction_started' || statusKey === 'extraction_completed') return 2;
  if (statusKey === 'parsing_started' || statusKey === 'parsing_completed') return 1;
  return 0;
}

export function ProgressTracker({ job, documentStatus }: ProgressTrackerProps) {
  const { userId } = useAppAuth();
  const { isConnected, subscribe, unsubscribe, lastMessage } = useWebSocket(
    userId || 'dev-user-id'
  );

  useEffect(() => {
    if (!job.id) return;
    subscribe(job.id);
    return () => unsubscribe(job.id);
  }, [job.id, subscribe, unsubscribe]);

  const msg = lastMessage && lastMessage.jobId === job.id ? lastMessage : null;

  const statusKey =
    msg?.eventType || msg?.data?.status || msg?.type || job.status;

  const progress =
    typeof msg?.progress === 'number'
      ? msg.progress
      : typeof msg?.data?.progress === 'number'
        ? msg.data.progress
        : job.status === 'COMPLETED' || documentStatus === 'COMPLETED'
          ? 100
          : job.status === 'PROCESSING'
            ? 15
            : 0;

  const message =
    msg?.message ||
    msg?.data?.message ||
    msg?.error ||
    (job.status === 'FAILED'
      ? job.errorMessage || 'Processing failed'
      : job.status === 'QUEUED'
        ? 'Waiting for available worker...'
        : job.status === 'PENDING'
          ? 'Ready to start extraction'
          : 'Processing document...');

  const errorText = msg?.error || (statusKey === 'job_failed' ? message : '') || job.errorMessage;

  const isFailed =
    statusKey === 'job_failed' || job.status === 'FAILED' || documentStatus === 'FAILED';
  const isDone =
    statusKey === 'job_completed' ||
    job.status === 'COMPLETED' ||
    documentStatus === 'COMPLETED';

  const activeIndex = resolveStageIndex(statusKey, job.status);
  const linePercent = (activeIndex / (STAGES.length - 1)) * 100;

  return (
    <div className="surface-card rounded-3xl p-6 sm:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
            Extraction Pipeline
          </h2>
          <p className="text-xs text-[#6B7280] dark:text-[#A1A1AA] mt-0.5">{message}</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium border ${
              isConnected
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-[#6B7280] dark:text-[#A1A1AA]'
            }`}
          >
            <Wifi className="h-3 w-3" />
            {isConnected ? 'Live' : 'Polling'}
          </span>
          <span className="text-2xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7] tabular-nums">
            {progress}%
          </span>
        </div>
      </div>

      {/* Stepper */}
      <div className="relative pt-1">
        <div className="absolute left-5 right-5 top-5 h-0.5 bg-zinc-100 dark:bg-zinc-800" />
        <motion.div
          className={`absolute left-5 top-5 h-0.5 ${isFailed ? 'bg-rose-500' : 'bg-[#0071E3] dark:bg-[#0A84FF]'}`}
          initial={{ width: 0 }}
          animate={{ width: `calc(${linePercent}% - 2.5rem * ${linePercent / 100})` }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        />

        <div className="relative flex justify-between">
          {STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const completed = isDone || idx < activeIndex;
            const current = !isDone && !isFailed && idx === activeIndex;

            return (
              <div key={stage.id} className="flex flex-col items-center gap-2.5 z-10">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
                    completed
                      ? 'bg-[#0071E3] dark:bg-[#0A84FF] border-[#0071E3] dark:border-[#0A84FF] text-white shadow-xs'
                      : current
                        ? 'bg-white dark:bg-[#141417] border-[#0071E3] dark:border-[#0A84FF] text-[#0071E3] dark:text-[#409CFF] ring-4 ring-[#0071E3]/10 dark:ring-[#0A84FF]/20'
                        : 'bg-white dark:bg-[#141417] border-zinc-200 dark:border-zinc-700 text-[#9CA3AF] dark:text-zinc-500'
                  }`}
                >
                  {current ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : completed ? (
                    <Check className="h-4 w-4" strokeWidth={2.5} />
                  ) : (
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  )}
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    completed || current
                      ? 'text-[#111111] dark:text-[#F5F5F7]'
                      : 'text-[#9CA3AF] dark:text-zinc-500'
                  }`}
                >
                  {stage.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="relative h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${
            isFailed
              ? 'bg-rose-500'
              : !isDone
                ? 'bg-gradient-to-r from-[#0071E3] via-[#38BDF8] to-[#0071E3] dark:from-[#0A84FF] dark:via-[#64D2FF] dark:to-[#0A84FF] processing-shimmer'
                : 'bg-[#0071E3] dark:bg-[#0A84FF]'
          }`}
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          transition={{ type: 'spring', stiffness: 80, damping: 20 }}
        />
      </div>

      {isFailed && (
        <div className="flex items-start gap-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 p-4 text-rose-900 dark:text-rose-200">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="text-sm">
            <p className="font-semibold">Processing failed</p>
            <p className="mt-0.5 text-rose-800/90 dark:text-rose-200/90">
              {errorText || 'An unexpected error occurred while processing this document.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
