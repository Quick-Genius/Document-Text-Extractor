import { useEffect, useState } from 'react';
import { animate, AnimatePresence, motion, useMotionValue } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  Clock,
  Cpu,
  Database,
  FileSearch,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { useWebSocket } from '../../hooks/useWebSocket';
import { useAppAuth } from '../../context/authState';
import type { JobInfo } from '../../types/document';

interface ProgressTrackerProps {
  job: JobInfo;
  documentId?: string;
  documentStatus?: string;
  onPipelineStart?: () => void;
  onPipelineFinish?: () => void;
}

const STAGES = [
  {
    id: 'job_started',
    label: 'Queue Gate',
    headline: 'Acquiring 4-slot worker lane',
    sublabel: 'FIFO dispatch',
    targetProgress: 14,
    icon: Play,
  },
  {
    id: 'parsing',
    label: 'Parse & OCR',
    headline: 'Reading document layout & text',
    sublabel: 'Structure & scan',
    targetProgress: 38,
    icon: FileSearch,
  },
  {
    id: 'extraction',
    label: 'AI Intelligence',
    headline: 'Classifying & synthesizing summary',
    sublabel: 'Entities & tags',
    targetProgress: 68,
    icon: Cpu,
  },
  {
    id: 'storing_results',
    label: 'Persist Store',
    headline: 'Indexing structured metadata',
    sublabel: 'Commit record',
    targetProgress: 90,
    icon: Database,
  },
  {
    id: 'job_completed',
    label: 'Ready',
    headline: 'Extraction complete',
    sublabel: 'Verified output',
    targetProgress: 100,
    icon: Check,
  },
];

const STEP_DELAY_MS = 780;
const COMPLETE_HOLD_MS = 850;
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function resolveStageIndex(
  statusKey: string,
  jobStatus: string,
  docStatus?: string
): number {
  if (
    statusKey === 'job_completed' ||
    jobStatus === 'COMPLETED' ||
    docStatus === 'COMPLETED'
  ) {
    return 4;
  }
  if (statusKey === 'storing_results') return 3;
  if (statusKey === 'extraction_started' || statusKey === 'extraction_completed') {
    return 2;
  }
  if (statusKey === 'parsing_started' || statusKey === 'parsing_completed') {
    return 1;
  }
  if (jobStatus === 'PROCESSING' || docStatus === 'PROCESSING') return 1;
  return 0;
}

function SmoothPercent({ value }: { value: number }) {
  const mv = useMotionValue(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const controls = animate(mv, value, {
      duration: 0.65,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [mv, value]);

  return (
    <span className="text-2xl sm:text-3xl font-semibold tracking-tight bg-gradient-to-r from-[#111111] to-[#0071E3] dark:from-[#F5F5F7] dark:to-[#409CFF] bg-clip-text text-transparent tabular-nums">
      {display}%
    </span>
  );
}

function LiveElapsedClock({
  startedAt,
  stopped,
}: {
  startedAt?: string | null;
  stopped: boolean;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (stopped) return;
    const anchor = startedAt ? new Date(startedAt).getTime() : Date.now();
    const id = window.setInterval(() => {
      const diff = Math.max(0, (Date.now() - anchor) / 1000);
      setElapsedSec(diff);
    }, 100);
    return () => window.clearInterval(id);
  }, [startedAt, stopped]);

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100/90 dark:bg-[#1E1E24] border border-black/[0.06] dark:border-white/[0.08] px-3 py-1 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] tabular-nums">
      <Clock className="h-3 w-3 text-[#0071E3] dark:text-[#409CFF]" />
      {elapsedSec > 0 ? `${elapsedSec.toFixed(1)}s elapsed` : 'Starting...'}
    </span>
  );
}

export function ProgressTracker({
  job,
  documentId,
  documentStatus,
  onPipelineStart,
  onPipelineFinish,
}: ProgressTrackerProps) {
  const queryClient = useQueryClient();
  const { userId } = useAppAuth();
  const { isConnected, subscribe, unsubscribe, lastMessage } = useWebSocket(
    userId || 'dev-user-id'
  );

  // Step-by-step animated stage index so fast backend transitions still play smoothly sequentially
  const [visualStage, setVisualStage] = useState(0);

  useEffect(() => {
    if (!job.id) return;
    subscribe(job.id);
    return () => unsubscribe(job.id);
  }, [job.id, subscribe, unsubscribe]);

  // Notify parent on mount that an active pipeline choreography is running
  useEffect(() => {
    if (!onPipelineStart) return;
    const t = window.setTimeout(() => onPipelineStart(), 0);
    return () => window.clearTimeout(t);
  }, [onPipelineStart]);

  const msg = lastMessage && lastMessage.jobId === job.id ? lastMessage : null;

  const statusKey =
    msg?.eventType || msg?.data?.status || msg?.type || job.status;

  // Immediately refresh document payload when terminal WebSocket event lands
  useEffect(() => {
    if (statusKey === 'job_completed' || statusKey === 'job_failed') {
      if (documentId) {
        queryClient.invalidateQueries({ queryKey: ['document', documentId] });
      }
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    }
  }, [statusKey, documentId, queryClient]);

  const isFailed =
    statusKey === 'job_failed' || job.status === 'FAILED' || documentStatus === 'FAILED';
  const backendDone =
    statusKey === 'job_completed' ||
    job.status === 'COMPLETED' ||
    documentStatus === 'COMPLETED';

  const targetStage = resolveStageIndex(statusKey, job.status, documentStatus);

  // Advance visualStage strictly one step at a time with STEP_DELAY_MS pacing
  useEffect(() => {
    if (isFailed) return;
    if (visualStage >= targetStage) return;

    const timer = window.setTimeout(() => {
      setVisualStage((curr) => Math.min(targetStage, curr + 1));
    }, STEP_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [visualStage, targetStage, isFailed]);

  // Trigger smooth exit callback after holding cleanly at Stage 5 (Ready)
  const visualDone = !isFailed && backendDone && visualStage >= STAGES.length - 1;

  useEffect(() => {
    if (!visualDone || !onPipelineFinish) return;
    const timer = window.setTimeout(() => {
      onPipelineFinish();
    }, COMPLETE_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [visualDone, onPipelineFinish]);

  const activeIndex = isFailed ? targetStage : Math.min(visualStage, STAGES.length - 1);
  const currentStage = STAGES[activeIndex] ?? STAGES[0];
  const ActiveStageIcon = currentStage.icon;

  const rawProgress =
    typeof msg?.progress === 'number'
      ? msg.progress
      : typeof msg?.data?.progress === 'number'
        ? msg.data.progress
        : currentStage.targetProgress;

  const displayProgress = visualDone
    ? 100
    : activeIndex < targetStage
      ? currentStage.targetProgress
      : Math.max(currentStage.targetProgress, rawProgress);

  const message = isFailed
    ? msg?.error || job.errorMessage || 'Processing encountered an error'
    : activeIndex < targetStage
      ? currentStage.headline
      : msg?.message || msg?.data?.message || currentStage.headline;

  const errorText =
    msg?.error || (statusKey === 'job_failed' ? message : '') || job.errorMessage;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        y: -12,
        scale: 0.985,
        height: 0,
        marginTop: 0,
        marginBottom: 0,
      }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="relative surface-card rounded-3xl overflow-hidden"
    >
      <div className="p-6 sm:p-8 relative">
        {/* Subtle Ambient Aura + Grid while active */}
        {!isFailed && (
          <motion.div
            animate={{ opacity: visualDone ? 0 : 1 }}
            transition={{ duration: 0.5 }}
            aria-hidden="true"
            className="pointer-events-none"
          >
            <div className="absolute inset-0 subtle-grid opacity-55 [mask-image:radial-gradient(ellipse_at_top_right,black_15%,transparent_75%)]" />
            <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#0071E3]/[0.12] dark:bg-[#0A84FF]/[0.18] blur-3xl" />
            <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-indigo-500/[0.08] dark:bg-indigo-500/[0.14] blur-3xl" />
          </motion.div>
        )}

        <div className="relative space-y-7">
          {/* Hero Header with Orbital Scanner Core */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              {/* Orbital Scanner Core */}
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                {!visualDone && !isFailed && (
                  <>
                    <motion.span
                      aria-hidden="true"
                      animate={{ scale: [1, 1.18, 1], opacity: [0.42, 0.1, 0.42] }}
                      transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                      className="absolute inset-0 rounded-2xl bg-[#0071E3]/25 dark:bg-[#0A84FF]/25"
                    />
                    <motion.span
                      aria-hidden="true"
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 3.2, ease: 'linear' }}
                      className="absolute inset-0 rounded-2xl border-2 border-transparent border-t-[#0071E3] border-r-[#38BDF8] dark:border-t-[#0A84FF] dark:border-r-[#64D2FF]"
                    />
                  </>
                )}

                <div
                  className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border shadow-sm transition-colors duration-500 ${
                    isFailed
                      ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400'
                      : visualDone
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                        : 'bg-white dark:bg-[#191920] border-[#0071E3]/25 dark:border-[#0A84FF]/35 text-[#0071E3] dark:text-[#409CFF]'
                  }`}
                >
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={isFailed ? 'failed' : visualDone ? 'done' : currentStage.id}
                      initial={{ opacity: 0, scale: 0.72 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.72 }}
                      transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                      className="flex items-center justify-center"
                    >
                      {isFailed ? (
                        <AlertCircle className="h-5 w-5" />
                      ) : visualDone ? (
                        <Check className="h-5 w-5" strokeWidth={2.5} />
                      ) : (
                        <ActiveStageIcon className="h-5 w-5" />
                      )}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </div>

              <div className="min-w-0">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={isFailed ? 'failed-text' : visualDone ? 'done-text' : currentStage.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                          isFailed
                            ? 'text-rose-600 dark:text-rose-400'
                            : visualDone
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[#0071E3] dark:text-[#409CFF]'
                        }`}
                      >
                        <Sparkles className="h-3 w-3" />
                        {isFailed
                          ? 'Pipeline Halted'
                          : visualDone
                            ? 'Pipeline Complete'
                            : `Step ${activeIndex + 1} of ${STAGES.length} · ${currentStage.label}`}
                      </span>
                    </div>
                    <h2 className="mt-0.5 text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F5F7]">
                      {isFailed ? 'Extraction Interrupted' : currentStage.headline}
                    </h2>
                    <p className="mt-0.5 text-xs sm:text-sm text-[#6B7280] dark:text-[#A1A1AA] flex items-center gap-2">
                      {!isFailed && !visualDone && (
                        <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                          <span className="eq-bar-1 w-[2.5px] h-3 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
                          <span className="eq-bar-2 w-[2.5px] h-3 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
                          <span className="eq-bar-3 w-[2.5px] h-3 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
                        </span>
                      )}
                      <span>{message}</span>
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Telemetry Cluster */}
            <div className="flex flex-wrap items-center gap-3 self-start md:self-center">
              {!isFailed && (
                <LiveElapsedClock startedAt={job.startedAt} stopped={visualDone || isFailed} />
              )}

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
                  isConnected
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-[#6B7280] dark:text-[#A1A1AA]'
                }`}
              >
                <Wifi className="h-3 w-3" />
                {isConnected ? 'Live Stream' : 'Auto Sync'}
              </span>

              <div className="rounded-2xl bg-[#F4F4F7] dark:bg-[#1B1B22] border border-black/[0.06] dark:border-white/[0.08] px-4 py-1.5 min-w-[82px] text-center">
                <SmoothPercent value={displayProgress} />
              </div>
            </div>
          </div>

          {/* Glowing Smooth Progress Beam */}
          <div className="space-y-2">
            <div className="relative h-3 w-full rounded-full bg-[#E9E9EE] dark:bg-[#23232A] overflow-hidden p-0.5">
              <motion.div
                className={`relative h-full rounded-full ${
                  isFailed
                    ? 'bg-rose-500'
                    : !visualDone
                      ? 'bg-gradient-to-r from-[#0071E3] via-[#38BDF8] to-[#6366F1] dark:from-[#0A84FF] dark:via-[#64D2FF] dark:to-[#818CF8] processing-shimmer shadow-[0_0_14px_rgba(0,113,227,0.45)]'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_14px_rgba(16,185,129,0.4)]'
                }`}
                initial={{ width: '0%' }}
                animate={{ width: `${Math.max(2, Math.min(100, displayProgress))}%` }}
                transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
              >
                {!isFailed && !visualDone && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_8px_2px_rgba(255,255,255,0.9)]"
                  />
                )}
              </motion.div>
            </div>
          </div>

          {/* 5 Stage Bento Cards — illuminate & crossfade cleanly step-by-step */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const completed = visualDone || idx < activeIndex;
              const current = !visualDone && !isFailed && idx === activeIndex;
              const failedHere = isFailed && idx === activeIndex;
              const stateKey = failedHere
                ? 'failed'
                : completed
                  ? 'completed'
                  : current
                    ? 'current'
                    : 'pending';

              return (
                <motion.div
                  key={stage.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{
                    y: 0,
                    scale: current ? 1.025 : 1,
                    opacity: completed || current || failedHere ? 1 : 0.6,
                  }}
                  transition={{
                    duration: 0.38,
                    delay: idx * 0.04,
                    ease: EASE_OUT_EXPO,
                  }}
                  className={`relative rounded-2xl p-3.5 border transition-all duration-500 ease-out overflow-hidden ${
                    failedHere
                      ? 'bg-rose-50/90 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40'
                      : current
                        ? 'bg-gradient-to-br from-blue-50/95 via-white to-sky-50/90 dark:from-[#0A84FF]/20 dark:via-[#191920] dark:to-indigo-500/15 border-[#0071E3]/45 dark:border-[#0A84FF]/55 shadow-[0_6px_22px_-8px_rgba(0,113,227,0.35)]'
                        : completed
                          ? 'bg-[#F8FAFC] dark:bg-[#191920] border-emerald-500/30 dark:border-emerald-500/35'
                          : 'bg-[#F8F8FA]/70 dark:bg-[#17171B]/60 border-black/[0.05] dark:border-white/[0.06]'
                  }`}
                >
                  {current && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      aria-hidden="true"
                      className="processing-shimmer pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#0071E3] to-transparent dark:via-[#64D2FF]"
                    />
                  )}

                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors duration-500 ${
                        failedHere
                          ? 'bg-rose-500 text-white'
                          : completed
                            ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                            : current
                              ? 'bg-[#0071E3] dark:bg-[#0A84FF] text-white shadow-xs'
                              : 'bg-zinc-200/70 dark:bg-zinc-800 text-[#6B7280] dark:text-zinc-400'
                      }`}
                    >
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={stateKey}
                          initial={{ opacity: 0, scale: 0.7 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.7 }}
                          transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                          className="flex items-center justify-center"
                        >
                          {current ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : completed ? (
                            <Check className="h-4 w-4" strokeWidth={2.5} />
                          ) : failedHere ? (
                            <AlertCircle className="h-4 w-4" />
                          ) : (
                            <Icon className="h-4 w-4" strokeWidth={1.75} />
                          )}
                        </motion.span>
                      </AnimatePresence>
                    </div>

                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider transition-colors duration-300 ${
                        failedHere
                          ? 'text-rose-600 dark:text-rose-400'
                          : completed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : current
                              ? 'text-[#0071E3] dark:text-[#409CFF]'
                              : 'text-[#9CA3AF] dark:text-zinc-500'
                      }`}
                    >
                      {failedHere
                        ? 'Failed'
                        : completed
                          ? 'Done'
                          : current
                            ? 'Active'
                            : `0${idx + 1}`}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F7]">
                    {stage.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#A1A1AA] truncate">
                    {stage.sublabel}
                  </p>
                </motion.div>
              );
            })}
          </div>

          {/* Footer Execution Strip */}
          {!isFailed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F6F6F9] dark:bg-[#19191F] border border-black/[0.05] dark:border-white/[0.07] px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-[#52525B] dark:text-[#D4D4D8]">
                <Layers className="h-3.5 w-3.5 text-[#0071E3] dark:text-[#409CFF] shrink-0" />
                <span>
                  4-slot bounded FIFO worker pool · Tesseract OCR + GPT-OSS-120B intelligence
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#9CA3AF] dark:text-zinc-500">
                Job {job.id.slice(0, 8)}
              </span>
            </div>
          ) : (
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
      </div>
    </motion.div>
  );
}
