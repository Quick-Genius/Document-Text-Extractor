import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-[#0D0D10]">
      <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-5 sm:px-8 py-7 text-[13px] text-[#6B7280] dark:text-[#A1A1AA]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#111111] dark:text-[#F5F5F7]">DocFlow</span>
          <span>·</span>
          <span>Document Intelligence Platform</span>
        </div>
        <div className="flex items-center gap-6">
          <Link to="/" className="hover:text-[#111111] dark:hover:text-white transition-colors">
            Upload
          </Link>
          <Link to="/dashboard" className="hover:text-[#111111] dark:hover:text-white transition-colors">
            Documents
          </Link>
          <Link to="/history" className="hover:text-[#111111] dark:hover:text-white transition-colors">
            History
          </Link>
          <Link to="/overview" className="hover:text-[#111111] dark:hover:text-white transition-colors">
            Overview
          </Link>
        </div>
      </div>
    </footer>
  );
}
