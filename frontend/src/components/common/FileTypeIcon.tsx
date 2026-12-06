import { FileText, Image as ImageIcon, FileSpreadsheet, FileCode2 } from 'lucide-react';

export function FileTypeIcon({
  fileType,
  fileName,
  size = 'md',
}: {
  fileType?: string;
  fileName?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const type = (fileType || '').toLowerCase();
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';

  const dims =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-12 w-12 rounded-2xl'
        : 'h-10 w-10 rounded-xl';

  const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-[18px] w-[18px]';

  if (type.includes('pdf') || ext === 'pdf') {
    return (
      <div
        className={`${dims} flex items-center justify-center bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-500/25 shrink-0`}
      >
        <FileText className={iconSize} strokeWidth={1.75} />
      </div>
    );
  }

  if (type.includes('image') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return (
      <div
        className={`${dims} flex items-center justify-center bg-sky-50 dark:bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#409CFF] border border-sky-200/60 dark:border-[#0A84FF]/25 shrink-0`}
      >
        <ImageIcon className={iconSize} strokeWidth={1.75} />
      </div>
    );
  }

  if (type.includes('csv') || ext === 'csv') {
    return (
      <div
        className={`${dims} flex items-center justify-center bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-500/25 shrink-0`}
      >
        <FileSpreadsheet className={iconSize} strokeWidth={1.75} />
      </div>
    );
  }

  if (type.includes('html') || ext === 'html') {
    return (
      <div
        className={`${dims} flex items-center justify-center bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-500/25 shrink-0`}
      >
        <FileCode2 className={iconSize} strokeWidth={1.75} />
      </div>
    );
  }

  return (
    <div
      className={`${dims} flex items-center justify-center bg-zinc-100 dark:bg-[#232329] text-zinc-700 dark:text-zinc-300 border border-zinc-200/80 dark:border-white/[0.08] shrink-0`}
    >
      <FileText className={iconSize} strokeWidth={1.75} />
    </div>
  );
}
