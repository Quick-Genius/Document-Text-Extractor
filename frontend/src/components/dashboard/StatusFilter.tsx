interface StatusFilterProps {
  selected: string[];
  onChange: (status: string[]) => void;
}

const STATUS_OPTIONS = [
  { label: 'Queued', value: 'QUEUED' },
  { label: 'Processing', value: 'PROCESSING' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Failed', value: 'FAILED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

export function StatusFilter({ selected, onChange }: StatusFilterProps) {
  const toggle = (value: string) => {
    const next = selected.includes(value)
      ? selected.filter((item) => item !== value)
      : [...selected, value];
    onChange(next);
  };

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
      <button
        type="button"
        onClick={() => onChange([])}
        className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
          selected.length === 0
            ? 'bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C] shadow-2xs'
            : 'bg-[#FAFAFA] dark:bg-[#1C1C21] text-[#6B7280] dark:text-[#A1A1AA] border border-black/[0.06] dark:border-white/[0.08] hover:text-[#111111] dark:hover:text-white'
        }`}
      >
        All
      </button>
      {STATUS_OPTIONS.map((opt) => {
        const active = selected.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => toggle(opt.value)}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
              active
                ? 'bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C] shadow-2xs'
                : 'bg-[#FAFAFA] dark:bg-[#1C1C21] text-[#6B7280] dark:text-[#A1A1AA] border border-black/[0.06] dark:border-white/[0.08] hover:text-[#111111] dark:hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
