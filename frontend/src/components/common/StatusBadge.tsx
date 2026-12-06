import { Loader2 } from 'lucide-react';
import type { DocumentStatus } from '../../types/document';

const STATUS_STYLES: Record<
  string,
  { bg: string; text: string; dot: string; label: string; pulse?: boolean }
> = {
  PENDING: {
    bg: 'bg-zinc-100 dark:bg-zinc-800/80 border-zinc-200/80 dark:border-zinc-700',
    text: 'text-zinc-700 dark:text-zinc-300',
    dot: 'bg-zinc-400',
    label: 'Pending',
  },
  QUEUED: {
    bg: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/30',
    text: 'text-amber-800 dark:text-amber-300',
    dot: 'bg-amber-500',
    label: 'Queued',
    pulse: true,
  },
  PROCESSING: {
    bg: 'bg-gradient-to-r from-blue-50 via-sky-100/90 to-blue-50 dark:from-[#0A84FF]/15 dark:via-[#38BDF8]/25 dark:to-[#0A84FF]/15 border-blue-300/80 dark:border-[#0A84FF]/45 processing-shimmer shadow-[0_0_12px_-3px_rgba(0,113,227,0.28)]',
    text: 'text-[#0071E3] dark:text-[#60A5FA]',
    dot: 'bg-[#0071E3] dark:bg-[#0A84FF]',
    label: 'Processing',
    pulse: true,
  },
  COMPLETED: {
    bg: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/80 dark:border-emerald-500/30',
    text: 'text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    label: 'Completed',
  },
  FAILED: {
    bg: 'bg-rose-50 dark:bg-rose-500/15 border-rose-200/80 dark:border-rose-500/30',
    text: 'text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
    label: 'Failed',
  },
  CANCELLED: {
    bg: 'bg-zinc-100 dark:bg-zinc-800/80 border-zinc-200/80 dark:border-zinc-700',
    text: 'text-zinc-500 dark:text-zinc-400',
    dot: 'bg-zinc-400',
    label: 'Cancelled',
  },
};

export function StatusBadge({
  status,
  queuePosition,
}: {
  status: DocumentStatus | string;
  queuePosition?: number | null;
}) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.QUEUED;
  const isProcessing = status === 'PROCESSING';

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium tracking-tight ${style.bg} ${style.text}`}
      >
        {isProcessing ? (
          <Loader2 className="h-3 w-3 animate-spin text-[#0071E3] dark:text-[#409CFF] shrink-0" />
        ) : (
          <span className="relative flex h-1.5 w-1.5">
            {style.pulse && (
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${style.dot}`}
              />
            )}
            <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${style.dot}`} />
          </span>
        )}
        <span>{style.label}</span>
        {isProcessing && (
          <span className="inline-flex items-end gap-[1.5px] h-2.5 ml-0.5" aria-hidden="true">
            <span className="eq-bar-1 w-[2px] h-2.5 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
            <span className="eq-bar-2 w-[2px] h-2.5 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
            <span className="eq-bar-3 w-[2px] h-2.5 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
          </span>
        )}
      </span>
      {(status === 'PENDING' || status === 'QUEUED') && typeof queuePosition === 'number' && (
        <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
          #{queuePosition}
        </span>
      )}
    </div>
  );
}
