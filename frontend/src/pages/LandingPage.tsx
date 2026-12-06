import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Cpu,
  FileCheck2,
  FileSearch,
  History,
  Layers,
  Lock,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { InteractiveShowcase } from '../components/landing/InteractiveShowcase';
import { useAppAuth } from '../context/authState';

const STEPS = [
  {
    num: '01',
    title: 'Drop & stage files',
    body: 'Batch-upload up to 10 PDFs, Word docs, scans, or text files with instant format checks and queue pacing.',
    icon: UploadCloud,
    badge: 'PDF · DOCX · PNG · CSV',
  },
  {
    num: '02',
    title: '4-slot async pipeline',
    body: 'Celery and RabbitMQ run up to 4 extractions concurrently while queued files drain cleanly in strict FIFO order.',
    icon: Cpu,
    badge: 'OCR + GPT-OSS-120B',
  },
  {
    num: '03',
    title: 'Audit, review & export',
    body: 'Verify extracted fields beside the source document preview, inspect full processing history, and export CSV or JSON.',
    icon: FileCheck2,
    badge: 'Side-by-side studio',
  },
];

const CAPABILITIES = [
  {
    icon: FileSearch,
    title: 'Layout-aware text & vision OCR',
    body: 'Extracts selectable text from PDFs and DOCX tables, and invokes vision + Tesseract OCR automatically when scanned pages contain little selectable text.',
  },
  {
    icon: Zap,
    title: 'Real-time WebSocket stream',
    body: 'Subscribe directly to background job IDs over Redis Pub/Sub to watch parsing, classification, and completion progress live.',
  },
  {
    icon: Layers,
    title: 'Deadlock-free bounded queue',
    body: 'Redis-backed 4-slot concurrency gate with automatic FIFO promotion, heartbeat leases, and stuck-job recovery sweeps.',
  },
  {
    icon: History,
    title: 'Processing history & audit log',
    body: 'Every completed, failed, and cancelled run is archived with duration timings, retry telemetry, category badges, and one-click reprocess.',
  },
];

export function LandingPage() {
  const { isClerkEnabled, isSignedIn } = useAppAuth();

  const primaryHref = isClerkEnabled && !isSignedIn ? '/sign-up' : '/';
  const primaryLabel = isClerkEnabled && !isSignedIn ? 'Get started free' : 'Open workspace';
  const secondaryHref = isClerkEnabled && !isSignedIn ? '/sign-in' : '/history';
  const secondaryLabel = isClerkEnabled && !isSignedIn ? 'Sign in' : 'View history';

  return (
    <div className="relative overflow-hidden">
      {/* Architectural Grid + Radial Top Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] subtle-grid [mask-image:linear-gradient(to_bottom,black_40%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] overflow-hidden"
      >
        <div className="mx-auto h-full max-w-5xl bg-[radial-gradient(ellipse_at_top,rgba(0,113,227,0.12),transparent_68%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(10,132,255,0.18),transparent_68%)]" />
      </div>

      {/* Hero Section */}
      <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 pt-12 sm:pt-18 pb-16">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-white/95 dark:bg-[#141418]/95 border border-black/[0.08] dark:border-white/[0.1] px-3.5 py-1.5 text-xs font-medium text-[#4B5563] dark:text-[#A1A1AA] shadow-xs mb-7">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0071E3] dark:bg-[#0A84FF] opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0071E3] dark:bg-[#0A84FF]" />
            </span>
            Intelligent Document Pipeline
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-[64px] font-semibold tracking-[-0.04em] text-[#111111] dark:text-[#F5F5F7] leading-[1.04]">
            Every document, distilled into structured clarity.
          </h1>

          <p className="mt-6 text-base sm:text-lg text-[#52525B] dark:text-[#A1A1AA] leading-relaxed max-w-2xl mx-auto">
            Upload PDFs, Word documents, scans, or spreadsheets. DocFlow parses raw text, classifies document types, extracts summaries and keywords, and logs every run in your audit history.
          </p>

          <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to={primaryHref}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#111111] dark:bg-[#F5F5F7] px-7 py-3.5 text-sm font-medium text-white dark:text-[#0A0A0C] hover:bg-[#262626] dark:hover:bg-white transition-all active:scale-[0.98] shadow-sm"
            >
              {primaryLabel}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#demo"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-full bg-white dark:bg-[#141418] border border-black/[0.09] dark:border-white/[0.12] px-7 py-3.5 text-sm font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-[#1C1C22] transition-all active:scale-[0.98] shadow-2xs"
            >
              Explore interactive demo
            </a>
            <Link
              to={secondaryHref}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-full px-5 py-3.5 text-sm font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white transition-colors"
            >
              {secondaryLabel}
            </Link>
          </div>

          {/* Spec Strip */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
            {['PDF · DOCX · PNG · JPG · TXT · CSV', '4 Concurrent Worker Slots', 'Real-time WebSocket Stream', 'Full History Audit Trail'].map(
              (item) => (
                <span
                  key={item}
                  className="rounded-full bg-white/80 dark:bg-[#141418]/80 border border-black/[0.06] dark:border-white/[0.08] px-3 py-1 font-medium"
                >
                  {item}
                </span>
              )
            )}
          </div>
        </motion.div>

        {/* Interactive Showcase */}
        <motion.div
          id="demo"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="mt-14 sm:mt-16 scroll-mt-24"
        >
          <InteractiveShowcase />
        </motion.div>
      </section>

      {/* 3-Step Workflow */}
      <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 py-16 sm:py-20 border-t border-black/[0.06] dark:border-white/[0.06]">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0071E3] dark:text-[#0A84FF]">
            How it works
          </p>
          <h2 className="mt-2 text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F7]">
            From raw upload to verified archive in three calm steps.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="surface-card surface-card-hover rounded-3xl p-7 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F4F4F6] dark:bg-[#1C1C22] border border-black/[0.05] dark:border-white/[0.06] text-[#111111] dark:text-[#F5F5F7]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} />
                    </div>
                    <span className="font-mono text-xs font-medium text-[#9CA3AF] dark:text-zinc-500">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    {step.body}
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-black/[0.05] dark:border-white/[0.06]">
                  <span className="inline-flex items-center rounded-full bg-[#F4F4F6] dark:bg-[#1C1C22] px-2.5 py-1 text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    {step.badge}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Capabilities Bento */}
      <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 pb-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0071E3] dark:text-[#0A84FF]">
            Platform architecture
          </p>
          <h2 className="mt-2 text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F7]">
            Engineered for throughput, verification, and trace clarity.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="surface-card surface-card-hover rounded-3xl p-7 flex items-start gap-4"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0071E3]/10 dark:bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#409CFF]">
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
                    {cap.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    {cap.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Review Workflow Highlight */}
        <div className="mt-5 surface-card rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Lock className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h3 className="text-base font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
                Finalized review &amp; clean exports
              </h3>
              <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">
                Edit titles, categories, summaries, and keywords inline beside the original document, then finalize for CSV and JSON exports.
              </p>
            </div>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 shrink-0 rounded-full bg-[#F4F4F6] dark:bg-[#1E1E24] px-4 py-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-200 dark:hover:bg-[#27272E] transition-colors"
          >
            Inspect documents
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 pb-24">
        <div className="rounded-3xl bg-[#111111] dark:bg-[#141418] border border-black/10 dark:border-white/[0.08] px-7 py-12 sm:px-12 sm:py-14 flex flex-col md:flex-row md:items-center justify-between gap-8 text-white shadow-xl">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 mb-3">
              <Sparkles className="h-3.5 w-3.5 text-[#0A84FF]" />
              Ready when you are
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em]">
              Start extracting structured data in seconds.
            </h2>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
              Upload documents, monitor 4-slot live worker throughput, browse full processing history, and export verified JSON or CSV.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to={primaryHref}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-[#111111] hover:bg-zinc-100 transition-all active:scale-[0.98]"
            >
              {primaryLabel}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
