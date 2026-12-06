import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  MoreHorizontal,
  Eye,
  StopCircle,
  RotateCcw,
  Trash2,
  Play,
  Loader2,
} from 'lucide-react';
import { ConfirmDialog } from '../common/ConfirmDialog';
import type { DocumentRecord } from '../../types/document';

interface ActionButtonsProps {
  document: DocumentRecord;
  onProcess?: (id: string) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
  onRetry: (id: string) => Promise<void>;
  onDelete: (id: string, permanent: boolean) => Promise<void>;
}

export function ActionButtons({
  document,
  onProcess,
  onCancel,
  onRetry,
  onDelete,
}: ActionButtonsProps) {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    kind: 'cancel' | 'delete' | 'permanent';
  } | null>(null);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, right: 0 });

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    window.document.addEventListener('mousedown', handleOutside);
    return () => window.document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const runAction = async (fn: () => Promise<void>) => {
    setLoading(true);
    setIsOpen(false);
    try {
      await fn();
    } finally {
      setLoading(false);
      setConfirmState(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-8 w-8 items-center justify-center">
        <Loader2 className="h-4 w-4 animate-spin text-[#0071E3] dark:text-[#0A84FF]" />
      </div>
    );
  }

  const isInFlight =
    document.status === 'PENDING' ||
    document.status === 'QUEUED' ||
    document.status === 'PROCESSING';
  const canRetry =
    document.status === 'FAILED' ||
    document.status === 'CANCELLED' ||
    document.status === 'COMPLETED';
  const isFileRemoved = !document.filePath;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Actions for ${document.originalName}`}
        onClick={(e) => {
          e.stopPropagation();
          if (!isOpen && buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect();
            setPos({
              top: rect.bottom + 6,
              right: Math.max(12, window.innerWidth - rect.right),
            });
          }
          setIsOpen((prev) => !prev);
        }}
        className="flex h-8 w-8 items-center justify-center rounded-full text-[#6B7280] dark:text-[#A1A1AA] hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-[#111111] dark:hover:text-white transition-colors"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            style={{ position: 'fixed', top: pos.top, right: pos.right, width: '12.5rem' }}
            className="z-50 rounded-2xl bg-white dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.1] shadow-xl py-1.5 text-sm"
          >
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate(`/documents/${document.id}`);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-white/[0.06] transition-colors"
            >
              <Eye className="h-4 w-4 text-[#6B7280] dark:text-[#A1A1AA]" />
              Inspect
            </button>

            {document.status === 'PENDING' && onProcess && (
              <button
                type="button"
                onClick={() => runAction(() => onProcess(document.id))}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#0071E3] dark:text-[#409CFF] hover:bg-zinc-50 dark:hover:bg-white/[0.06] transition-colors"
              >
                <Play className="h-4 w-4" />
                Start Extraction
              </button>
            )}

            {isInFlight && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setConfirmState({ open: true, kind: 'cancel' });
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-amber-700 dark:text-amber-400 hover:bg-amber-50/60 dark:hover:bg-amber-500/10 transition-colors"
              >
                <StopCircle className="h-4 w-4" />
                Cancel Job
              </button>
            )}

            {canRetry && (
              <button
                type="button"
                onClick={() => runAction(() => onRetry(document.id))}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111111] dark:text-[#F5F5F7] hover:bg-zinc-50 dark:hover:bg-white/[0.06] transition-colors"
              >
                <RotateCcw className="h-4 w-4 text-[#6B7280] dark:text-[#A1A1AA]" />
                Reprocess
              </button>
            )}

            <div className="my-1 border-t border-black/[0.06] dark:border-white/[0.08]" />

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setConfirmState({
                  open: true,
                  kind: isFileRemoved ? 'permanent' : 'delete',
                });
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 className="h-4 w-4" />
              {isFileRemoved ? 'Remove Record' : 'Delete File'}
            </button>
          </div>,
          window.document.body
        )}

      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        tone={confirmState?.kind === 'cancel' ? 'primary' : 'danger'}
        isLoading={loading}
        title={
          confirmState?.kind === 'cancel'
            ? 'Cancel document processing?'
            : confirmState?.kind === 'permanent'
              ? 'Remove document record?'
              : 'Delete stored document?'
        }
        description={
          confirmState?.kind === 'cancel'
            ? 'This will revoke the active background task and mark the document as cancelled.'
            : confirmState?.kind === 'permanent'
              ? 'This permanently removes the record and extracted data. This action cannot be undone.'
              : 'This permanently deletes the uploaded file from storage while keeping the metadata record.'
        }
        confirmLabel={
          confirmState?.kind === 'cancel'
            ? 'Cancel Job'
            : confirmState?.kind === 'permanent'
              ? 'Remove Permanently'
              : 'Delete File'
        }
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (confirmState?.kind === 'cancel') {
            runAction(() => onCancel(document.id));
          } else if (confirmState?.kind === 'permanent') {
            runAction(() => onDelete(document.id, true));
          } else if (confirmState?.kind === 'delete') {
            runAction(() => onDelete(document.id, false));
          }
        }}
      />
    </>
  );
}
