const CATEGORY_STYLES: Record<string, string> = {
  invoice:
    'bg-blue-50 text-blue-700 border-blue-200/70 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  contract:
    'bg-violet-50 text-violet-700 border-violet-200/70 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
  report:
    'bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  resume:
    'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  receipt:
    'bg-amber-50 text-amber-800 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  legal:
    'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  letter:
    'bg-teal-50 text-teal-700 border-teal-200/70 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  photo:
    'bg-sky-50 text-sky-700 border-sky-200/70 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  scene:
    'bg-cyan-50 text-cyan-700 border-cyan-200/70 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
  portrait:
    'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200/70 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30',
  screenshot:
    'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
  certificate:
    'bg-amber-50 text-amber-800 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  diagram:
    'bg-purple-50 text-purple-700 border-purple-200/70 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  chart:
    'bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
};

export function CategoryBadge({ category }: { category?: string | null }) {
  if (!category) return null;
  const key = category.toLowerCase();
  const style =
    CATEGORY_STYLES[key] ||
    'bg-zinc-100 text-zinc-700 border-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize tracking-tight ${style}`}
    >
      {category}
    </span>
  );
}
