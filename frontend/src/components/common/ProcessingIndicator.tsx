import type { ReactNode } from 'react';

interface ProcessingIconFrameProps {
  isProcessing: boolean;
  isQueued?: boolean;
  children: ReactNode;
}

/**
 * Wraps FileTypeIcon with a subtle scanning laser beam & halo when actively processing.
 */
export function ProcessingIconFrame({
  isProcessing,
  isQueued = false,
  children,
}: ProcessingIconFrameProps) {
  if (!isProcessing && !isQueued) {
    return <>{children}</>;
  }

  if (isQueued) {
    return (
      <div className="relative shrink-0">
        <div className="ring-2 ring-amber-400/35 dark:ring-amber-400/25 rounded-xl animate-pulse">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="relative shrink-0">
      <div className="relative overflow-hidden rounded-xl ring-2 ring-[#0071E3]/45 dark:ring-[#0A84FF]/50 shadow-[0_0_16px_-2px_rgba(0,113,227,0.35)] dark:shadow-[0_0_18px_-2px_rgba(10,132,255,0.4)]">
        {children}
        {/* Vertical optical scan beam */}
        <span
          aria-hidden="true"
          className="doc-scan-beam pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-b from-transparent via-[#0071E3] to-transparent dark:via-[#409CFF]"
        />
      </div>
    </div>
  );
}

/**
 * Compact live animated progress bar & waveform shown in table/list rows while extracting.
 */
export function ProcessingActivityMeter({
  status,
  compact = false,
}: {
  status: string;
  compact?: boolean;
}) {
  if (status === 'QUEUED' || status === 'PENDING') {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
          <span className="inline-flex items-center gap-0.5">
            <span className="h-1 w-1 rounded-full bg-amber-500 animate-bounce [animation-delay:-0.2s]" />
            <span className="h-1 w-1 rounded-full bg-amber-500 animate-bounce [animation-delay:-0.1s]" />
            <span className="h-1 w-1 rounded-full bg-amber-500 animate-bounce" />
          </span>
          <span>{status === 'PENDING' ? 'Staging slot' : 'Waiting in FIFO'}</span>
        </div>
        {!compact && (
          <div className="h-1 w-24 rounded-full bg-amber-200/60 dark:bg-amber-500/20 overflow-hidden">
            <div className="h-full w-1/3 rounded-full bg-amber-500/70 animate-pulse" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-[#0071E3] dark:text-[#409CFF]">
        {/* Animated 3-bar activity wave */}
        <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
          <span className="eq-bar-1 w-[2.5px] h-3 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
          <span className="eq-bar-2 w-[2.5px] h-3 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
          <span className="eq-bar-3 w-[2.5px] h-3 rounded-full bg-[#0071E3] dark:bg-[#409CFF]" />
        </span>
        <span>Extracting...</span>
      </div>
      {!compact && (
        <div className="processing-bar-track h-1.5 w-28 rounded-full bg-[#0071E3]/15 dark:bg-[#0A84FF]/20">
          <div className="processing-bar-fill bg-gradient-to-r from-[#0071E3]/40 via-[#0071E3] to-[#409CFF] dark:from-[#0A84FF]/40 dark:via-[#409CFF] dark:to-[#64D2FF]" />
        </div>
      )}
    </div>
  );
}
