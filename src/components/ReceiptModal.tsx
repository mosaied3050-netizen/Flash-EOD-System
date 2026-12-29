import { useEffect, useState } from 'react';
import { Plus, Printer, X } from 'lucide-react';
import type { BusinessSettings, TransactionRecord } from '../types';
import { formatMoney, formatRepReceiptName } from '../utils/ledger';

interface ReceiptModalProps {
  record: TransactionRecord | null;
  settings: BusinessSettings;
  justSubmitted?: boolean;
  onClose: () => void;
  onNewEntry?: () => void;
}

export function ReceiptModal({
  record,
  settings,
  justSubmitted = false,
  onClose,
  onNewEntry,
}: ReceiptModalProps) {
  const [format, setFormat] = useState<'thermal' | 'a5'>('thermal');

  useEffect(() => {
    if (!record) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [record, onClose]);

  if (!record) return null;

  const formattedTime = (() => {
    if (!record.timestamp) return record.date || '—';
    const d = new Date(record.timestamp);
    if (Number.isNaN(d.getTime())) return record.date || record.timestamp;
    return `${record.date || d.toLocaleDateString('en-CA')} · ${d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  })();

  const handlePrint = () => {
    window.print();
  };

  const displayBranch = record.branch?.trim() || settings.defaultBranch?.trim() || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[1px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#1c1f24] border border-zinc-700 rounded-xl shadow-2xl overflow-hidden my-auto">
        {/* Toolbar (hidden during print) */}
        <div className="no-print bg-[#181b20] border-b border-zinc-700 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h2 id="receipt-modal-title" className="text-sm font-semibold text-white whitespace-nowrap">
              {justSubmitted ? 'Entry Saved · Customer Receipt' : 'Transaction Receipt'}
            </h2>
            <div className="flex items-center gap-1 p-0.5 bg-zinc-800 rounded-lg border border-zinc-700">
              <button
                type="button"
                onClick={() => setFormat('thermal')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  format === 'thermal'
                    ? 'bg-cyan-400 text-zinc-950 font-semibold'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Thermal 80mm
              </button>
              <button
                type="button"
                onClick={() => setFormat('a5')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  format === 'a5'
                    ? 'bg-cyan-400 text-zinc-950 font-semibold'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                A5 Standard
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt preview"
            className="text-zinc-400 hover:text-white p-1 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable receipt sheet — ALWAYS White background with Black text */}
        <div className="receipt-scroll-shell p-6 flex justify-center items-start max-h-[80vh] overflow-y-auto bg-zinc-800/70">
          <div
            id="print-root"
            className={`bg-white text-black border border-neutral-300 shadow-md font-mono h-fit shrink-0 ${
              format === 'thermal'
                ? 'receipt-thermal w-full max-w-[320px] px-5 pt-5 pb-8 text-[12px]'
                : 'receipt-a5 w-full max-w-[480px] p-8 text-[13px]'
            }`}
          >
            <div className="text-center pb-4 border-b border-dashed border-neutral-500">
              <p
                className="text-lg font-bold tracking-tight text-black"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {settings.businessName || 'K-Electronics'}
              </p>
              {displayBranch && (
                <p className="text-[12px] font-semibold text-black mt-0.5">{displayBranch}</p>
              )}
              {settings.businessSubtitle && (
                <p className="text-[11px] text-black mt-0.5">{settings.businessSubtitle}</p>
              )}
              <p className="text-[12px] font-bold text-black mt-2 tabular-nums">
                No. #{record.autoNo}
              </p>
              <p className="text-[11px] text-black tabular-nums">{formattedTime}</p>
            </div>

            {/* Transaction items & service metadata */}
            <div className="py-4 border-b border-dashed border-neutral-500 space-y-2 text-black">
              {displayBranch && (
                <div className="flex items-start justify-between gap-3">
                  <span>Branch</span>
                  <span className="font-semibold text-right break-words">{displayBranch}</span>
                </div>
              )}
              {record.serviceOrderNo && (
                <div className="flex items-start justify-between gap-3">
                  <span>Service Order</span>
                  <span className="font-semibold text-right break-all">{record.serviceOrderNo}</span>
                </div>
              )}
              {record.partSale && (
                <div className="flex items-start justify-between gap-3">
                  <span>Part Sale</span>
                  <span className="font-semibold text-right break-words">{record.partSale}</span>
                </div>
              )}
              {record.screenProtector && (
                <div className="flex items-start justify-between gap-3">
                  <span>Screen Protector</span>
                  <span className="font-semibold text-right break-words">{record.screenProtector}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 pt-1">
                <span>Service Level</span>
                <span className="font-medium">{record.lv3 ? 'Lv3' : 'Standard'}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Assigned to:</span>
                <span className="font-semibold">{formatRepReceiptName(record.by) || '—'}</span>
              </div>
            </div>

            {/* Payment breakdown — no indicator letters */}
            <div className="py-4 border-b border-dashed border-neutral-500 space-y-1.5 tabular-nums text-black">
              <div className="flex items-center justify-between gap-3">
                <span>Cash</span>
                <span>{formatMoney(record.cash, settings.currency)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Visa</span>
                <span>{formatMoney(record.visa, settings.currency)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Installment</span>
                <span>{formatMoney(record.installment, settings.currency)}</span>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2.5 mt-2 border-t border-black text-sm font-bold text-black">
                <span>Order Value</span>
                <span>{formatMoney(record.orderValue, settings.currency)}</span>
              </div>
            </div>

            {/* Deposit & Actual Cash reconciliation — no indicator letters */}
            <div className="py-3.5 border-b border-dashed border-neutral-500 space-y-1.5 tabular-nums text-black">
              <div className="flex items-center justify-between gap-3">
                <span>Deposit Paid (Cash)</span>
                <span>{formatMoney(record.deposit, settings.currency)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 font-semibold text-black">
                <span>Actual Cash</span>
                <span>{formatMoney(record.actualCash, settings.currency)}</span>
              </div>
            </div>

            {settings.receiptFooter && (
              <p className="pt-4 text-center text-[11px] text-black leading-relaxed">
                {settings.receiptFooter}
              </p>
            )}
          </div>
        </div>

        {/* Footer actions (hidden during print) */}
        <div className="no-print bg-[#181b20] border-t border-zinc-700 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-zinc-400 tabular-nums">
            Auto No. #{record.autoNo} · Sheet row #{record.rowNumber}
          </p>
          <div className="flex items-center gap-2.5">
            {onNewEntry && (
              <button
                type="button"
                onClick={onNewEntry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-zinc-200 bg-zinc-800 border border-zinc-600 rounded-lg hover:bg-zinc-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                New Entry
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
