import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: Array<{ label: string; value: string }>;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  isWorking?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  details,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isWorking = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isWorking) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isWorking, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md bg-[#1c1f24] border border-zinc-700 rounded-xl shadow-2xl p-6 text-slate-100">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex items-center gap-2.5">
            {variant === 'danger' && (
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" aria-hidden="true" />
            )}
            <h2 id="confirm-dialog-title" className="text-lg font-semibold text-white">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isWorking}
            aria-label="Close dialog"
            className="text-zinc-400 hover:text-white transition-colors p-1 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-zinc-300 leading-relaxed mb-4">{description}</p>

        {details && details.length > 0 && (
          <dl className="mb-5 border border-zinc-700 rounded-lg divide-y divide-zinc-800 bg-[#14171c] px-3.5 py-1 text-sm">
            {details.map((row) => (
              <div key={row.label} className="py-2 flex items-center justify-between gap-4">
                <dt className="text-zinc-400 text-xs">{row.label}</dt>
                <dd className="font-mono text-xs font-medium text-white text-right tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isWorking}
            className="px-4 py-2 text-sm font-medium text-zinc-200 bg-zinc-800 border border-zinc-600 rounded-lg hover:bg-zinc-700 transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isWorking}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 ${
              variant === 'danger'
                ? 'bg-red-500 text-white hover:bg-red-400'
                : 'bg-cyan-400 text-zinc-950 hover:bg-cyan-300'
            }`}
          >
            {isWorking ? 'Updating Sheet...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
