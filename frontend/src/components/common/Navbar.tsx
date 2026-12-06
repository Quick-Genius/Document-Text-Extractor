import { Link, useLocation } from 'react-router-dom';
import { UserButton } from '@clerk/clerk-react';
import { FileStack, Upload, LayoutGrid, Sparkles, Moon, Sun } from 'lucide-react';
import { useAppAuth } from '../../context/authState';
import { useTheme } from '../../context/themeState';

export function Navbar() {
  const { isSignedIn, isClerkEnabled } = useAppAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <header className="sticky top-0 z-40 w-full frosted-nav border-b border-black/[0.06] dark:border-white/[0.08]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 group focus-visible:outline-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C] shadow-sm transition-transform duration-200 group-hover:scale-105">
            <FileStack className="h-4 w-4" strokeWidth={2} />
          </div>
          <span className="text-[17px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F5F7]">
            DocFlow
          </span>
        </Link>

        {/* Center Segmented Navigation */}
        {isSignedIn && (
          <nav
            aria-label="Primary"
            className="hidden sm:flex items-center gap-1 rounded-full bg-zinc-100/90 dark:bg-[#141417] p-1 border border-black/[0.04] dark:border-white/[0.08]"
          >
            <Link
              to="/"
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium transition-all ${
                isActive('/')
                  ? 'bg-white dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.9} />
              Upload
            </Link>
            <Link
              to="/dashboard"
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium transition-all ${
                isActive('/dashboard') || isActive('/documents')
                  ? 'bg-white dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.9} />
              Documents
            </Link>
            <Link
              to="/overview"
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium transition-all ${
                isActive('/overview')
                  ? 'bg-white dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />
              Overview
            </Link>
          </nav>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to night mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to night mode'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#141417] text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#1C1C21] transition-colors"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {isClerkEnabled ? (
            isSignedIn ? (
              <UserButton
                afterSignOutUrl="/"
                appearance={{
                  elements: {
                    avatarBox: 'h-8 w-8 ring-1 ring-black/10 dark:ring-white/15',
                  },
                }}
              />
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/sign-in"
                  className="px-4 py-1.5 rounded-full text-[13px] font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-100 dark:hover:bg-[#1C1C21] transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  to="/sign-up"
                  className="px-4 py-1.5 rounded-full text-[13px] font-medium bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-all active:scale-[0.98]"
                >
                  Get started
                </Link>
              </div>
            )
          ) : (
            <div className="flex items-center gap-2">
              <div className="hidden md:flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-3 py-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Local Workspace
              </div>
              <Link
                to="/dashboard"
                className="sm:hidden px-3.5 py-1.5 rounded-full text-[13px] font-medium bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C]"
              >
                Documents
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Nav */}
      {isSignedIn && (
        <div className="flex sm:hidden items-center justify-center gap-1 px-4 pb-2.5">
          <Link
            to="/"
            className={`flex-1 text-center rounded-full py-1.5 text-xs font-medium transition-all ${
              isActive('/')
                ? 'bg-white dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7] shadow-xs border border-black/[0.06] dark:border-white/[0.08]'
                : 'text-[#6B7280] dark:text-[#A1A1AA]'
            }`}
          >
            Upload
          </Link>
          <Link
            to="/dashboard"
            className={`flex-1 text-center rounded-full py-1.5 text-xs font-medium transition-all ${
              isActive('/dashboard') || isActive('/documents')
                ? 'bg-white dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7] shadow-xs border border-black/[0.06] dark:border-white/[0.08]'
                : 'text-[#6B7280] dark:text-[#A1A1AA]'
            }`}
          >
            Documents
          </Link>
          <Link
            to="/overview"
            className={`flex-1 text-center rounded-full py-1.5 text-xs font-medium transition-all ${
              isActive('/overview')
                ? 'bg-white dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7] shadow-xs border border-black/[0.06] dark:border-white/[0.08]'
                : 'text-[#6B7280] dark:text-[#A1A1AA]'
            }`}
          >
            Overview
          </Link>
        </div>
      )}
    </header>
  );
}
