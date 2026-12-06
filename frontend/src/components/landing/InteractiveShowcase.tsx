import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import { CategoryBadge } from '../common/CategoryBadge';

interface SampleDoc {
  id: string;
  label: string;
  fileName: string;
  fileSize: string;
  duration: string;
  category: string;
  confidence: number;
  title: string;
  summary: string;
  keywords: string[];
  rawLines: string[];
  stages: string[];
}

const SAMPLES: SampleDoc[] = [
  {
    id: 'invoice',
    label: 'Vendor Invoice',
    fileName: 'aws_cloud_inv_4092.pdf',
    fileSize: '412 KB',
    duration: '1.4s',
    category: 'Invoice',
    confidence: 98,
    title: 'Amazon Web Services — October Infrastructure Statement',
    summary:
      'Monthly cloud compute and S3 storage invoice totaling $4,280.50 USD, due within 30 days on net terms.',
    keywords: ['AWS', 'Infrastructure', '$4,280.50', 'Net-30', 'Q4'],
    stages: ['PDF Parsed', 'Classified', 'Extracted'],
    rawLines: [
      'INVOICE #INV-2026-4092',
      'Bill To: Meridian Labs Inc.',
      'Billing Period: Oct 1 – Oct 31',
      'Compute (EC2 / Workers) ..... $3,140.00',
      'Object Storage (S3) ......... $1,140.50',
      'Total Due (USD) ............. $4,280.50',
    ],
  },
  {
    id: 'contract',
    label: 'Service Agreement',
    fileName: 'enterprise_msa_v3.docx',
    fileSize: '1.18 MB',
    duration: '2.1s',
    category: 'Contract',
    confidence: 96,
    title: 'Master Services Agreement — Northstar Partners',
    summary:
      'Twelve-month SaaS licensing agreement with automatic annual renewal, 99.95% uptime SLA, and mutual confidentiality clauses.',
    keywords: ['MSA', '99.95% SLA', 'Confidentiality', 'Annual Renewal'],
    stages: ['DOCX Parsed', 'Classified', 'Extracted'],
    rawLines: [
      'MASTER SERVICES AGREEMENT',
      'Effective Date: November 1, 2026',
      'Term: 12 Months (Auto-Renewing)',
      'Section 4.2 — Service Level: 99.95% monthly',
      'uptime commitment across primary regions.',
      'Governing Law: State of California',
    ],
  },
  {
    id: 'resume',
    label: 'Candidate Resume',
    fileName: 'elena_rostova_cv.pdf',
    fileSize: '286 KB',
    duration: '1.1s',
    category: 'Resume',
    confidence: 95,
    title: 'Elena Rostova — Staff Distributed Systems Engineer',
    summary:
      '9+ years architecting low-latency event pipelines in Python, Rust, and PostgreSQL across high-throughput fintech platforms.',
    keywords: ['Distributed Systems', 'Python', 'Rust', 'PostgreSQL', 'Staff'],
    stages: ['OCR + Layout', 'Classified', 'Extracted'],
    rawLines: [
      'ELENA ROSTOVA',
      'Staff Software Engineer · San Francisco',
      'Experience: Stripe (2022–Present)',
      '• Led async ledger ingestion at 45k req/s',
      '• Reduced tail latency p99 by 62%',
      'Education: M.S. Computer Science, Stanford',
    ],
  },
];

export function InteractiveShowcase() {
  const [activeId, setActiveId] = useState<string>('invoice');
  const active = SAMPLES.find((s) => s.id === activeId) ?? SAMPLES[0];

  return (
    <div className="surface-card rounded-3xl p-3 sm:p-5 overflow-hidden">
      {/* Window Chrome + Sample Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 sm:px-3 pt-1 pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 mr-1">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70 dark:bg-rose-500/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70 dark:bg-amber-500/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70 dark:bg-emerald-500/60" />
          </div>
          <span className="text-xs font-medium text-[#374151] dark:text-[#D4D4D8] font-mono">
            {active.fileName}
          </span>
          <span className="hidden md:inline-block text-[11px] text-[#9CA3AF] dark:text-zinc-500 tabular-nums">
            · {active.fileSize}
          </span>
          <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-zinc-100 dark:bg-[#1E1E24] px-2 py-0.5 text-[10px] font-medium text-[#6B7280] dark:text-[#A1A1AA] tabular-nums">
            <Clock className="h-2.5 w-2.5" />
            {active.duration}
          </span>
        </div>

        <div className="inline-flex items-center gap-1 rounded-full bg-[#EFEFF2] dark:bg-[#1C1C22] p-1 self-start sm:self-auto border border-black/[0.05] dark:border-white/[0.06]">
          {SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => setActiveId(sample.id)}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-all ${
                sample.id === activeId
                  ? 'bg-white dark:bg-[#2A2A32] text-[#111111] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6B7280] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split Preview */}
      <AnimatePresence mode="wait">
        <motion.div
          key={active.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4"
        >
          {/* Left: Raw Document Paper */}
          <div className="lg:col-span-5 rounded-2xl bg-[#F4F4F7] dark:bg-[#19191E] border border-black/[0.06] dark:border-white/[0.07] p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A1AA]">
                  <FileText className="h-3.5 w-3.5" />
                  Source Document
                </span>
                <span className="text-[11px] font-medium text-[#9CA3AF] dark:text-zinc-500">
                  Page 1 of 1
                </span>
              </div>

              <div className="relative rounded-xl bg-white dark:bg-[#111115] border border-black/[0.07] dark:border-white/[0.08] p-4 shadow-xs space-y-2 font-mono text-[12px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                {active.rawLines.map((line, i) => (
                  <p
                    key={i}
                    className={
                      i === 0
                        ? 'font-semibold text-[#111111] dark:text-[#F5F5F7] pb-2 border-b border-zinc-100 dark:border-white/[0.08]'
                        : ''
                    }
                  >
                    {line}
                  </p>
                ))}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-black/[0.05] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#A1A1AA]">
              <div className="flex items-center gap-1.5">
                {active.stages.map((stage, idx) => (
                  <span key={stage} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="text-zinc-300 dark:text-zinc-600">→</span>}
                    <span className="font-medium text-[#374151] dark:text-zinc-300">{stage}</span>
                  </span>
                ))}
              </div>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Verified
              </span>
            </div>
          </div>

          {/* Right: Structured Output */}
          <div className="lg:col-span-7 rounded-2xl bg-[#FAFAFC] dark:bg-[#16161B] border border-black/[0.06] dark:border-white/[0.08] p-5 sm:p-6 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3]/10 dark:bg-[#0A84FF]/15 px-3 py-1 text-xs font-medium text-[#0071E3] dark:text-[#409CFF]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Extracted Intelligence
                </span>
                <div className="flex items-center gap-2">
                  <CategoryBadge category={active.category} />
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {active.confidence}% match
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#111115] border border-black/[0.05] dark:border-white/[0.07] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500">
                  Suggested Title
                </p>
                <h3 className="mt-1 text-base sm:text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F7]">
                  {active.title}
                </h3>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500">
                  Executive Summary
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4B5563] dark:text-[#A1A1AA]">
                  {active.summary}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-zinc-500 mb-2 flex items-center gap-1">
                  <Tag className="h-3 w-3" />
                  Keywords
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {active.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-full bg-white dark:bg-[#232329] border border-black/[0.06] dark:border-white/[0.08] px-3 py-1 text-xs font-medium text-[#111111] dark:text-[#E4E4E7]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-xs text-[#6B7280] dark:text-[#A1A1AA]">
              <span>Ready for review, history archive &amp; export</span>
              <span className="font-mono text-[11px] text-[#9CA3AF] dark:text-zinc-500">
                JSON · CSV
              </span>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
