import { useMemo, useState } from 'react';
import {
  Download,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BusinessSettings, DateRangePreset, TransactionInput, TransactionRecord } from '../types';
import {
  calculateActualCash,
  calculateOrderValue,
  computeLedgerTotals,
  filterTransactions,
  findDuplicateEntryValue,
  formatMoney,
  formatNumber,
  parseMoney,
  transactionsToCsv,
  validateTransactionInput,
} from '../utils/ledger';
import { ConfirmDialog } from './ConfirmDialog';

interface TransactionsViewProps {
  records: TransactionRecord[];
  isLoading: boolean;
  settings: BusinessSettings;
  repOptions: string[];
  branchOptions?: string[];
  canShowActions?: boolean;
  onRefresh: () => void;
  onGoToEntry: () => void;
  onPrintReceipt: (record: TransactionRecord) => void;
  onUpdateRow: (record: TransactionRecord, input: TransactionInput) => Promise<void>;
  onDeleteRow: (record: TransactionRecord) => Promise<void>;
}

export function TransactionsView({
  records,
  isLoading,
  settings,
  repOptions,
  branchOptions = [],
  canShowActions = false,
  onRefresh,
  onGoToEntry,
  onPrintReceipt,
  onUpdateRow,
  onDeleteRow,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [repFilter, setRepFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');

  const [editingRecord, setEditingRecord] = useState<TransactionRecord | null>(null);
  const [editDraft, setEditDraft] = useState<{
    serviceOrderNo: string;
    partSale: string;
    screenProtector: string;
    cash: string;
    visa: string;
    installment: string;
    deposit: string;
    by: string;
    lv3: boolean;
    date: string;
    branch: string;
  } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [pendingUpdateConfirm, setPendingUpdateConfirm] = useState<TransactionInput | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const [deletingRecord, setDeletingRecord] = useState<TransactionRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filtered = useMemo(() => {
    const list = filterTransactions(records, {
      datePreset,
      rep: repFilter,
      branch: branchFilter,
      lv3: 'all',
      inputType: 'all',
      search,
    });
    return [...list].sort((a, b) => b.rowNumber - a.rowNumber);
  }, [records, datePreset, repFilter, branchFilter, search]);

  const filteredTotals = useMemo(() => computeLedgerTotals(filtered), [filtered]);

  const startEdit = (record: TransactionRecord) => {
    if (!canShowActions) return;
    setEditingRecord(record);
    setEditError(null);
    setEditDraft({
      serviceOrderNo: record.serviceOrderNo,
      partSale: record.partSale,
      screenProtector: record.screenProtector,
      cash: String(record.cash),
      visa: String(record.visa),
      installment: String(record.installment),
      deposit: String(record.deposit),
      by: record.by,
      lv3: record.lv3,
      date: record.date,
      branch: record.branch || '',
    });
  };

  const handleRequestSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !editDraft) return;
    const input: TransactionInput = {
      serviceOrderNo: editDraft.serviceOrderNo,
      partSale: editDraft.partSale,
      screenProtector: editDraft.screenProtector,
      cash: parseMoney(editDraft.cash),
      visa: parseMoney(editDraft.visa),
      installment: parseMoney(editDraft.installment),
      deposit: parseMoney(editDraft.deposit),
      by: editDraft.by,
      lv3: editDraft.lv3,
      date: editDraft.date,
      receiptNo: editingRecord.receiptNo,
      branch: editDraft.branch.trim(),
      autoNo: editingRecord.autoNo,
    };
    const check = validateTransactionInput(input);
    if (!check.valid) {
      setEditError(Object.values(check.errors)[0] || 'Check form values.');
      return;
    }
    const duplicate = findDuplicateEntryValue(input, records, editingRecord.rowNumber);
    if (duplicate.hasDuplicate && duplicate.message) {
      setEditError(duplicate.message);
      return;
    }
    setEditError(null);
    setPendingUpdateConfirm(input);
  };

  const handleConfirmUpdate = async () => {
    if (!editingRecord || !pendingUpdateConfirm) return;
    setIsUpdating(true);
    try {
      await onUpdateRow(editingRecord, pendingUpdateConfirm);
      setPendingUpdateConfirm(null);
      setEditingRecord(null);
      setEditDraft(null);
    } catch (err) {
      setPendingUpdateConfirm(null);
      setEditError(err instanceof Error ? err.message : 'Failed to update row in Google Sheets.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canShowActions || !deletingRecord) return;
    setIsDeleting(true);
    try {
      await onDeleteRow(deletingRecord);
      setDeletingRecord(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = transactionsToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `k-electronics-transactions.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatRowRef = (r: TransactionRecord) =>
    [r.serviceOrderNo, r.partSale, r.screenProtector].filter(Boolean).join(' · ') || `No. #${r.autoNo}`;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Toolbar */}
      <div className="bg-[#1c1f24] border border-zinc-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order, part, rep, branch..."
              aria-label="Search transactions"
              className="w-full pl-9 pr-3 py-2 text-xs border border-zinc-700 rounded-lg bg-[#121417] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>

          <select
            aria-label="Filter by date"
            value={datePreset}
            onChange={(e) => setDatePreset(e.target.value as DateRangePreset)}
            className="px-3 py-2 text-xs font-medium border border-zinc-700 rounded-lg bg-[#121417] text-zinc-200"
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <select
            aria-label="Filter by rep"
            value={repFilter}
            onChange={(e) => setRepFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-zinc-700 rounded-lg bg-[#121417] text-zinc-200"
          >
            <option value="all">All Reps</option>
            {repOptions.map((rep) => (
              <option key={rep} value={rep}>
                {rep}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-zinc-700 rounded-lg bg-[#121417] text-zinc-200"
          >
            <option value="all">All Branches</option>
            {branchOptions.map((branch) => (
              <option key={branch} value={branch}>
                {branch}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Summary Counts & Totals */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-[#1c1f24] border border-cyan-400/35 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-cyan-300">Service Order</p>
          <p
            data-testid="tx-count-service-order"
            className="text-xl font-bold font-mono text-white mt-0.5 tabular-nums"
          >
            {filteredTotals.serviceOrderCount}
          </p>
        </div>
        <div className="bg-[#1c1f24] border border-cyan-400/35 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-cyan-300">Part Sale</p>
          <p
            data-testid="tx-count-part-sale"
            className="text-xl font-bold font-mono text-white mt-0.5 tabular-nums"
          >
            {filteredTotals.partSaleCount}
          </p>
        </div>
        <div className="bg-[#1c1f24] border border-cyan-400/35 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-cyan-300">Screen Prot.</p>
          <p
            data-testid="tx-count-screen-prot"
            className="text-xl font-bold font-mono text-white mt-0.5 tabular-nums"
          >
            {filteredTotals.screenProtectorCount}
          </p>
        </div>
        <div className="bg-[#1c1f24] border border-purple-400/35 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-purple-300">Order Value</p>
          <p
            data-testid="tx-sum-order-value"
            className="text-lg font-bold font-mono text-white mt-0.5 tabular-nums truncate"
            title={formatMoney(filteredTotals.orderValue, settings.currency)}
          >
            {formatMoney(filteredTotals.orderValue, settings.currency)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-[#1c1f24] border border-sky-400/35 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-sky-300">Actual Cash</p>
          <p
            data-testid="tx-sum-actual-cash"
            className={`text-lg font-bold font-mono mt-0.5 tabular-nums truncate ${
              filteredTotals.actualCash < 0 ? 'text-red-400' : 'text-cyan-300'
            }`}
            title={formatMoney(filteredTotals.actualCash, settings.currency)}
          >
            {formatMoney(filteredTotals.actualCash, settings.currency)}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-[#1c1f24] border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
          <span className="tabular-nums">
            Showing {filtered.length} of {records.length} rows
          </span>
          <span>Currency: {settings.currency}</span>
        </div>

        {isLoading && records.length === 0 ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-9 bg-zinc-800 rounded" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <h2 className="text-base font-semibold text-white">
              {records.length === 0 ? 'Sheet is empty' : 'No matching rows'}
            </h2>
            <p className="text-sm text-zinc-400 mt-1">
              {records.length === 0
                ? 'Log your first transaction and it will appear here and in Google Sheets.'
                : 'Adjust your search or filters to see transactions.'}
            </p>
            {records.length === 0 && (
              <button
                type="button"
                onClick={onGoToEntry}
                className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300"
              >
                <Plus className="w-4 h-4" />
                Add Transaction
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#14171c] border-b border-zinc-800 font-medium text-zinc-400">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap text-sky-300">No.</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-sky-300">Branch</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-cyan-300">Service Order</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-cyan-300">Part Sale</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-cyan-300">Screen Prot.</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-purple-300">Cash</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-purple-300">Visa</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-purple-300">Inst.</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-yellow-300">Deposit</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Order Value</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-cyan-300">
                    Actual Cash
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-orange-300">By</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-orange-300">Level</th>
                  {canShowActions && (
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 tabular-nums">
                {filtered.map((r) => (
                  <tr key={`${r.rowNumber}-${r.receiptNo}`} className="hover:bg-zinc-800/40">
                    <td className="py-2.5 px-3 font-mono font-semibold text-sky-300 whitespace-nowrap">
                      #{r.autoNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-zinc-400 whitespace-nowrap">
                      {r.date || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-300 whitespace-nowrap">
                      {r.branch || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-white whitespace-nowrap">
                      {r.serviceOrderNo || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">
                      {r.partSale || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">
                      {r.screenProtector || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-zinc-200">
                      {formatNumber(r.cash)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-zinc-200">
                      {formatNumber(r.visa)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-zinc-200">
                      {formatNumber(r.installment)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-yellow-300">
                      {formatNumber(r.deposit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-white">
                      {formatNumber(r.orderValue)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-semibold ${
                        r.actualCash < 0 ? 'text-red-400' : 'text-cyan-300'
                      }`}
                    >
                      {formatNumber(r.actualCash)}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-orange-200 whitespace-nowrap">
                      {r.by}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-400 whitespace-nowrap">
                      {r.lv3 ? 'Lv3' : 'Standard'}
                    </td>
                    {canShowActions && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onPrintReceipt(r)}
                            aria-label={`Print receipt for ${formatRowRef(r)}`}
                            title="Print Receipt"
                            className="p-1.5 text-zinc-400 hover:text-cyan-300 hover:bg-cyan-400/10 rounded-md transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(r)}
                            aria-label={`Edit ${formatRowRef(r)}`}
                            title="Edit Row"
                            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded-md transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRecord(r)}
                            aria-label={`Delete ${formatRowRef(r)}`}
                            title="Delete Row"
                            className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#14171c] border-t border-zinc-700 font-mono text-xs tabular-nums">
                <tr>
                  <td colSpan={3} className="py-3 px-3 font-sans font-semibold text-zinc-300 whitespace-nowrap">
                    Totals / Counts
                  </td>
                  <td className="py-3 px-3 font-semibold text-cyan-300 whitespace-nowrap">
                    {filteredTotals.serviceOrderCount}
                  </td>
                  <td className="py-3 px-3 font-semibold text-cyan-300 whitespace-nowrap">
                    {filteredTotals.partSaleCount}
                  </td>
                  <td className="py-3 px-3 font-semibold text-cyan-300 whitespace-nowrap">
                    {filteredTotals.screenProtectorCount}
                  </td>
                  <td colSpan={4} className="py-3 px-3" />
                  <td className="py-3 px-3 text-right font-bold text-white whitespace-nowrap">
                    {formatNumber(filteredTotals.orderValue)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-bold whitespace-nowrap ${
                      filteredTotals.actualCash < 0 ? 'text-red-400' : 'text-cyan-300'
                    }`}
                  >
                    {formatNumber(filteredTotals.actualCash)}
                  </td>
                  <td colSpan={canShowActions ? 3 : 2} className="py-3 px-3" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {canShowActions && editingRecord && editDraft && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[1px] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-row-title"
        >
          <form
            onSubmit={handleRequestSaveEdit}
            className="w-full max-w-xl bg-[#1c1f24] border border-zinc-700 rounded-xl shadow-2xl p-6 space-y-5 my-auto text-slate-100"
          >
            <div className="flex items-center justify-between border-b border-zinc-700 pb-3">
              <div>
                <h2 id="edit-row-title" className="text-base font-semibold text-white">
                  Edit Row #{editingRecord.rowNumber} (Auto No. #{editingRecord.autoNo})
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  You will confirm the exact changes before updating the spreadsheet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setEditDraft(null);
                }}
                aria-label="Close edit dialog"
                className="text-zinc-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <p role="alert" className="text-xs font-medium text-red-300 bg-red-950/50 border border-red-400/50 rounded-lg px-3 py-2">
                {editError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-sky-200 mb-1">Branch</label>
                {branchOptions.length > 0 ? (
                  <select
                    value={editDraft.branch}
                    onChange={(e) => setEditDraft({ ...editDraft, branch: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                  >
                    <option value="">Select branch</option>
                    {!branchOptions.some((b) => b.toLowerCase() === editDraft.branch.trim().toLowerCase()) &&
                      editDraft.branch.trim() && (
                        <option value={editDraft.branch}>{editDraft.branch}</option>
                      )}
                    {branchOptions.map((branch) => (
                      <option key={branch} value={branch}>
                        {branch}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={editDraft.branch}
                    onChange={(e) => setEditDraft({ ...editDraft, branch: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-sky-200 mb-1">Date</label>
                <input
                  type="date"
                  value={editDraft.date}
                  onChange={(e) => setEditDraft({ ...editDraft, date: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-cyan-200 mb-1">Service Order</label>
                <input
                  type="text"
                  value={editDraft.serviceOrderNo}
                  onChange={(e) => setEditDraft({ ...editDraft, serviceOrderNo: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-cyan-200 mb-1">Part Sale</label>
                <input
                  type="text"
                  value={editDraft.partSale}
                  onChange={(e) => setEditDraft({ ...editDraft, partSale: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-cyan-200 mb-1">Screen Protector</label>
                <input
                  type="text"
                  value={editDraft.screenProtector}
                  onChange={(e) => setEditDraft({ ...editDraft, screenProtector: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-purple-200 mb-1">Cash</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editDraft.cash}
                  onChange={(e) => setEditDraft({ ...editDraft, cash: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-purple-200 mb-1">Visa</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editDraft.visa}
                  onChange={(e) => setEditDraft({ ...editDraft, visa: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-purple-200 mb-1">Installment</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editDraft.installment}
                  onChange={(e) => setEditDraft({ ...editDraft, installment: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-yellow-200 mb-1">Deposit</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editDraft.deposit}
                  onChange={(e) => setEditDraft({ ...editDraft, deposit: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-orange-200 mb-1">Customer Service Rep</label>
                {repOptions.length > 0 ? (
                  <select
                    value={editDraft.by}
                    onChange={(e) => setEditDraft({ ...editDraft, by: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                  >
                    {!repOptions.some((r) => r.toLowerCase() === editDraft.by.trim().toLowerCase()) &&
                      editDraft.by.trim() && (
                        <option value={editDraft.by}>{editDraft.by}</option>
                      )}
                    {repOptions.map((rep) => (
                      <option key={rep} value={rep}>
                        {rep}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={editDraft.by}
                    onChange={(e) => setEditDraft({ ...editDraft, by: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-orange-200 mb-1">Service Level</label>
                <select
                  value={editDraft.lv3 ? 'lv3' : 'standard'}
                  onChange={(e) => setEditDraft({ ...editDraft, lv3: e.target.value === 'lv3' })}
                  className="w-full px-3 py-2 text-xs border border-zinc-600 rounded-lg bg-[#14171c] text-white"
                >
                  <option value="standard">Standard</option>
                  <option value="lv3">Lv3</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-zinc-700 text-xs font-mono tabular-nums">
              <span className="text-zinc-300">
                Order Value:{' '}
                <strong className="text-white">
                  {formatMoney(
                    calculateOrderValue(
                      parseMoney(editDraft.cash),
                      parseMoney(editDraft.visa),
                      parseMoney(editDraft.installment)
                    ),
                    settings.currency
                  )}
                </strong>
              </span>
              <span className="text-cyan-300">
                Actual Cash:{' '}
                <strong>
                  {formatMoney(
                    calculateActualCash(parseMoney(editDraft.cash), parseMoney(editDraft.deposit)),
                    settings.currency
                  )}
                </strong>
              </span>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setEditDraft(null);
                }}
                className="px-4 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-600 rounded-lg hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300"
              >
                Review & Update Row
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation Modal for updating a row */}
      <ConfirmDialog
        open={Boolean(canShowActions && editingRecord && pendingUpdateConfirm)}
        variant="primary"
        title="Confirm Google Sheet Update"
        description={
          editingRecord
            ? `Overwrite row #${editingRecord.rowNumber} in your connected Google Sheet with the updated values below?`
            : ''
        }
        details={
          pendingUpdateConfirm && editingRecord
            ? [
                { label: 'Auto No.', value: `#${editingRecord.autoNo}` },
                { label: 'Branch', value: pendingUpdateConfirm.branch || '—' },
                {
                  label: 'Input',
                  value:
                    [
                      pendingUpdateConfirm.serviceOrderNo,
                      pendingUpdateConfirm.partSale,
                      pendingUpdateConfirm.screenProtector,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—',
                },
                {
                  label: 'New Order Value',
                  value: formatMoney(
                    calculateOrderValue(
                      pendingUpdateConfirm.cash,
                      pendingUpdateConfirm.visa,
                      pendingUpdateConfirm.installment
                    ),
                    settings.currency
                  ),
                },
                {
                  label: 'New Actual Cash',
                  value: formatMoney(
                    calculateActualCash(pendingUpdateConfirm.cash, pendingUpdateConfirm.deposit),
                    settings.currency
                  ),
                },
                { label: 'Rep', value: pendingUpdateConfirm.by },
              ]
            : undefined
        }
        confirmLabel="Update Row"
        isWorking={isUpdating}
        onConfirm={handleConfirmUpdate}
        onCancel={() => setPendingUpdateConfirm(null)}
      />

      {/* Explicit Confirmation Modal for deleting a row */}
      <ConfirmDialog
        open={Boolean(canShowActions && deletingRecord)}
        variant="danger"
        title="Delete Transaction Row?"
        description={
          deletingRecord
            ? `This will permanently delete row #${deletingRecord.rowNumber} from your Google Sheet. This action cannot be undone.`
            : ''
        }
        details={
          deletingRecord
            ? [
                { label: 'Auto No.', value: `#${deletingRecord.autoNo}` },
                { label: 'Entry', value: formatRowRef(deletingRecord) },
                { label: 'Date', value: deletingRecord.date || '—' },
                { label: 'Rep', value: deletingRecord.by },
                {
                  label: 'Order Value',
                  value: formatMoney(deletingRecord.orderValue, settings.currency),
                },
              ]
            : undefined
        }
        confirmLabel="Delete Row"
        isWorking={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingRecord(null)}
      />
    </div>
  );
}
