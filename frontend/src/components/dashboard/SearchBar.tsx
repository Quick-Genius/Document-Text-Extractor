import { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onSearch: (query: string) => void;
}

export function SearchBar({ value, onSearch }: SearchBarProps) {
  const [query, setQuery] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (query !== value) {
        onSearch(query);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, value, onSearch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF] dark:text-zinc-500" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search documents..."
        aria-label="Search documents"
        className="w-full rounded-full bg-[#FAFAFA] dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.1] pl-9 pr-14 py-2 text-sm text-[#111111] dark:text-[#F5F5F7] placeholder-[#9CA3AF] dark:placeholder-zinc-500 focus:bg-white dark:focus:bg-[#232329] focus:border-[#0071E3] dark:focus:border-[#0A84FF] focus:outline-none transition-all"
      />
      {query ? (
        <button
          type="button"
          onClick={() => setQuery('')}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#9CA3AF] hover:text-[#111111] dark:hover:text-white transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 items-center rounded border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#141417] px-1.5 py-0.5 text-[10px] font-medium text-[#9CA3AF] dark:text-zinc-500">
          /
        </kbd>
      )}
    </div>
  );
}
