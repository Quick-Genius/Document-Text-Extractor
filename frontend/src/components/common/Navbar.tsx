import { Link, useLocation } from 'react-router-dom';
import { UserButton } from '@clerk/clerk-react';
import { motion } from 'framer-motion';
import {
  FileStack,
  Upload,
  LayoutGrid,
  History,
  Sparkles,
  Moon,
  Sun,
} from 'lucide-react';
import { useAppAuth } from '../../context/authState';
import { useTheme } from '../../context/themeState';
import { useDashboardStats } from '../../hooks/useDocuments';

const NAV_ITEMS = [
  { to: '/', label: 'Upload', icon: Upload },
  { to: '/dashboard', label: 'Documents', icon: LayoutGrid },
  { to: '/history', label: 'History', icon: History },
  { to: '/overview', label: 'Overview', icon: Sparkles },
];

export function Navbar() {
  const { isSignedIn, isClerkEnabled } = useAppAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const { data: stats } = useDashboardStats();

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    if (path === '/dashboard') {
      return (
        location.pathname.startsWith('/dashboard') ||
        location.pathname.startsWith('/documents')
      );
    }
    return location.pathname.startsWith(path);
  };

  const activeJobs = stats?.active_jobs ?? 0;

  return (
    <header className="sticky top-0 z-40 w-full frosted-nav border-b border-black/[0.06] dark:border-white/[0.08]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 group focus-visible:outline-none"
        >
          <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-[#111111] dark:bg-[#F5F5F7] text-white dark:text-[#0A0A0C] shadow-sm transition-transform duration-200 group-hover:scale-105">
            <FileStack className="h-4 w-4" strokeWidth={2} />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#0071E3] dark:bg-[#0A84FF] ring-2 ring-[#F5F5F7] dark:ring-[#09090B]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[17px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F5F7]">
              DocFlow
            </span>
          </div>
        </Link>

        {/* Center Animated Segmented Navigation */}
        {isSignedIn && (
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1 rounded-full bg-white/80 dark:bg-[#141417]/90 p-1 border border-black/[0.06] dark:border-white/[0.08] shadow-2xs"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
                    active
                      ? 'text-[#111111] dark:text-[#F5F5F7]'
                      : 'text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#F2F3F5] dark:bg-[#232329] border border-black/[0.05] dark:border-white/[0.08] shadow-2xs"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" strokeWidth={1.9} />
                  <span className="relative z-10">{item.label}</span>
                  {item.to === '/dashboard' && activeJobs > 0 && (
                    <span className="relative z-10 ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0071E3] dark:bg-[#0A84FF] px-1 text-[10px] font-semibold text-white tabular-nums">
                      {activeJobs}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {isSignedIn && activeJobs > 0 && (
            <Link
              to="/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-[#0A84FF]/15 border border-blue-200/70 dark:border-[#0A84FF]/30 px-3 py-1 text-[12px] font-medium text-[#0071E3] dark:text-[#409CFF]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#0071E3] dark:bg-[#0A84FF] animate-pulse" />
              <span className="tabular-nums">{activeJobs} running</span>
            </Link>
          )}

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
                  className="px-4 py-1.5 rounded-full text-[13px] font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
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
            <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-3 py-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Local Workspace
            </div>
          )}
        </div>
      </div>

      {/* Mobile Nav */}
      {isSignedIn && (
        <div className="flex md:hidden items-center justify-center gap-1 px-4 pb-2.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex-1 text-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? 'bg-white dark:bg-[#232329] text-[#111111] dark:text-[#F5F5F7] shadow-2xs border border-black/[0.06] dark:border-white/[0.08]'
                    : 'text-[#6B7280] dark:text-[#A1A1AA]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
