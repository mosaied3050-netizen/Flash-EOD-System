import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type {
  BusinessSettings,
  InputTypeSelection,
  TransactionInput,
  TransactionRecord,
} from '../types';
import {
  calculateActualCash,
  calculateOrderValue,
  findDuplicateEntryValue,
  formatMoney,
  formatRepReceiptName,
  getLocalDateString,
  mapSingleInputToColumns,
  parseMoney,
  resolveEntryInputValue,
  validateTransactionInput,
} from '../utils/ledger';

interface EntryFormViewProps {
  settings: BusinessSettings;
  repsFromSheet: string[];
  hasRepsTab: boolean;
  isLoadingReps: boolean;
  branchesFromSheet: string[];
  hasBranchesTab: boolean;
  isLoadingBranches: boolean;
  existingRecords?: TransactionRecord[];
  nextAutoNo: number;
  spreadsheetUrl: string;
  onRefreshReps: () => void;
  onCreateRepsTab: () => void;
  onRefreshBranches: () => void;
  onCreateBranchesTab: () => void;
  onDefaultBranchChange?: (branch: string) => void;
  authenticatedRep?: string | null;
  onRepLogout?: () => void;
  onSubmit: (input: TransactionInput) => Promise<TransactionRecord | null>;
}

const INPUT_TYPE_OPTIONS: Array<{
  value: InputTypeSelection;
  label: string;
  fieldLabel: string;
  placeholder: string;
}> = [
  {
    value: 'service_order',
    label: 'Service Order No',
    fieldLabel: 'Service Order No',
    placeholder: 'e.g. SO-1042',
  },
  {
    value: 'part_sale',
    label: 'Part Sale',
    fieldLabel: 'Part Sale',
    placeholder: 'e.g. Battery / Charging Port',
  },
  {
    value: 'screen_protector',
    label: 'Screen Protector',
    fieldLabel: 'Screen Protector',
    placeholder: 'e.g. Clear / Privacy Glass',
  },
];

const createInitialForm = (date = getLocalDateString(), by = '', branch = '') => ({
  branch,
  inputType: 'service_order' as InputTypeSelection,
  inputValue: '',
  cash: '',
  visa: '',
  installment: '',
  deposit: '',
  by,
  lv3: false,
  date,
});

export function EntryFormView({
  settings,
  repsFromSheet,
  hasRepsTab,
  isLoadingReps,
  branchesFromSheet,
  hasBranchesTab,
  isLoadingBranches,
  existingRecords = [],
  nextAutoNo,
  spreadsheetUrl,
  onRefreshReps,
  onCreateRepsTab,
  onRefreshBranches,
  onCreateBranchesTab,
  onDefaultBranchChange,
  authenticatedRep = null,
  onRepLogout,
  onSubmit,
}: EntryFormViewProps) {
  const [form, setForm] = useState(() =>
    createInitialForm(getLocalDateString(), authenticatedRep || '', settings.defaultBranch || '')
  );
  const [touchedSubmit, setTouchedSubmit] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedOption =
    INPUT_TYPE_OPTIONS.find((opt) => opt.value === form.inputType) ?? INPUT_TYPE_OPTIONS[0];

  const isScreenProtectorLocked = form.inputType === 'screen_protector';
  const effectiveInputValue = resolveEntryInputValue(form.inputType, form.inputValue, nextAutoNo);
  const isRepLocked = Boolean(authenticatedRep && authenticatedRep.trim());
  const effectiveRep = isRepLocked ? authenticatedRep!.trim() : form.by;

  const mappedColumns = useMemo(
    () => mapSingleInputToColumns(form.inputType, effectiveInputValue),
    [form.inputType, effectiveInputValue]
  );

  const parsedInput: TransactionInput = useMemo(
    () => ({
      serviceOrderNo: mappedColumns.serviceOrderNo,
      partSale: mappedColumns.partSale,
      screenProtector: mappedColumns.screenProtector,
      cash: form.cash.trim() === '' ? 0 : parseMoney(form.cash),
      visa: form.visa.trim() === '' ? 0 : parseMoney(form.visa),
      installment: form.installment.trim() === '' ? 0 : parseMoney(form.installment),
      deposit: form.deposit.trim() === '' ? 0 : parseMoney(form.deposit),
      by: effectiveRep,
      lv3: form.lv3,
      date: form.date,
      branch: form.branch.trim(),
      autoNo: nextAutoNo,
    }),
    [mappedColumns, form.cash, form.visa, form.installment, form.deposit, effectiveRep, form.lv3, form.date, form.branch, nextAutoNo]
  );

  const orderValue = calculateOrderValue(parsedInput.cash, parsedInput.visa, parsedInput.installment);
  const actualCash = calculateActualCash(parsedInput.cash, parsedInput.deposit);
  const validation = useMemo(() => validateTransactionInput(parsedInput), [parsedInput]);
  const duplicateCheck = useMemo(
    () => findDuplicateEntryValue(parsedInput, existingRecords),
    [parsedInput, existingRecords]
  );

  const selectedRepExists =
    !effectiveRep || repsFromSheet.some((r) => r.toLowerCase() === effectiveRep.trim().toLowerCase());

  const selectedBranchExists =
    !form.branch ||
    branchesFromSheet.some((b) => b.toLowerCase() === form.branch.trim().toLowerCase());

  const handleBranchChange = (value: string) => {
    setForm((f) => ({ ...f, branch: value }));
    onDefaultBranchChange?.(value);
  };

  const handleReset = () => {
    setForm(createInitialForm(form.date, form.by, form.branch));
    setTouchedSubmit(false);
    setSubmitError(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouchedSubmit(true);
    setSubmitError(null);

    if (!validation.valid || duplicateCheck.hasDuplicate) {
      if (duplicateCheck.message) {
        setSubmitError(duplicateCheck.message);
      }
      return;
    }

    setIsSaving(true);
    try {
      const saved = await onSubmit(parsedInput);
      if (saved) {
        setForm(createInitialForm(form.date, form.by, form.branch));
        setTouchedSubmit(false);
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to save transaction to Google Sheets.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main data entry form */}
        <form
          onSubmit={handleFormSubmit}
          noValidate
          className="lg:col-span-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-zinc-700/80">
            <div>
              <h2 className="text-lg font-semibold text-white">Record New Transaction</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {isRepLocked ? (
                  <>
                    Signed in as <span className="font-semibold text-orange-300">{effectiveRep}</span>.
                    Saves directly to Google Sheets and opens a printable K-Electronics receipt.
                  </>
                ) : (
                  'Saves directly to your connected Google Sheet and opens a printable K-Electronics receipt.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-600 rounded-lg hover:bg-zinc-700 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear Fields
              </button>
              {isRepLocked && onRepLogout && (
                <button
                  type="button"
                  onClick={onRepLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-orange-200 bg-orange-950/50 border border-orange-400/50 rounded-lg hover:bg-orange-900/50 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Switch Rep
                </button>
              )}
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg border border-red-400/60 bg-red-950/50 text-red-200 text-sm"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Branch and Date — Light Blue */}
          <section
            aria-labelledby="section-branch-date"
            className="rounded-xl border border-sky-300/60 bg-sky-950/30 p-5"
          >
            <h3 id="section-branch-date" className="text-sm font-semibold text-sky-300 mb-4">
              Branch and Date
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="field-branch"
                    className="block text-xs font-medium text-sky-200"
                  >
                    Branch
                  </label>
                  <button
                    type="button"
                    onClick={onRefreshBranches}
                    disabled={isLoadingBranches}
                    title="Reload branches from Branches tab"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingBranches ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                <select
                  id="field-branch"
                  value={selectedBranchExists ? form.branch : ''}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  disabled={isLoadingBranches && branchesFromSheet.length === 0}
                  className="w-full px-3.5 py-2.5 text-sm border border-sky-400/40 rounded-lg bg-[#14171c] text-white focus:outline-none focus:ring-2 focus:ring-sky-300 focus:border-sky-300 disabled:opacity-60"
                >
                  <option value="" className="bg-[#14171c] text-zinc-400">
                    {isLoadingBranches
                      ? 'Loading branches from sheet...'
                      : branchesFromSheet.length === 0
                        ? 'No branches found in "Branches" tab'
                        : 'Select branch'}
                  </option>
                  {branchesFromSheet.map((branch) => (
                    <option key={branch} value={branch} className="bg-[#14171c] text-white">
                      {branch}
                    </option>
                  ))}
                </select>

                {!hasBranchesTab && !isLoadingBranches ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-sky-200">
                    <span>
                      No <span className="font-mono font-medium">Branches</span> tab found in this sheet.
                    </span>
                    <button
                      type="button"
                      onClick={onCreateBranchesTab}
                      className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      Create Branches tab
                    </button>
                  </div>
                ) : branchesFromSheet.length === 0 && !isLoadingBranches ? (
                  <p className="mt-1.5 text-[11px] text-sky-200/80">
                    Add branch names in Column A of the <span className="font-mono">Branches</span> tab in{' '}
                    <a
                      href={spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-cyan-300 hover:underline font-medium"
                    >
                      Google Sheets
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    , then click Refresh.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-sky-200/75">
                    Loaded automatically from the <span className="font-mono">Branches</span> tab.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="field-date"
                  className="block text-xs font-medium text-sky-200 mb-1.5"
                >
                  Date
                </label>
                <input
                  id="field-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-sky-400/40 rounded-lg bg-[#14171c] text-white focus:outline-none focus:ring-2 focus:ring-sky-300 focus:border-sky-300"
                />
                {touchedSubmit && validation.errors.date && (
                  <p className="mt-1 text-xs text-red-400">{validation.errors.date}</p>
                )}
              </div>
            </div>
          </section>

          {/* Input Type — Cyan */}
          <section
            aria-labelledby="section-input-type"
            className="rounded-xl border border-cyan-400/60 bg-cyan-950/30 p-5"
          >
            <h3 id="section-input-type" className="text-sm font-semibold text-cyan-300 mb-4">
              Input Type
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-5">
                <label
                  htmlFor="field-input-type"
                  className="block text-xs font-medium text-cyan-200 mb-1.5"
                >
                  Select Input Type
                </label>
                <select
                  id="field-input-type"
                  value={form.inputType}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      inputType: e.target.value as InputTypeSelection,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-cyan-400/40 rounded-lg bg-[#14171c] text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400"
                >
                  {INPUT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#14171c] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-7">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="field-input-value"
                    className="block text-xs font-medium text-cyan-200"
                  >
                    {selectedOption.fieldLabel}
                  </label>
                  {isScreenProtectorLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-300 tabular-nums">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      Auto-filled from No. #{nextAutoNo}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="field-input-value"
                    type="text"
                    value={effectiveInputValue}
                    readOnly={isScreenProtectorLocked}
                    aria-readonly={isScreenProtectorLocked}
                    onChange={(e) => {
                      if (isScreenProtectorLocked) return;
                      setForm((f) => ({ ...f, inputValue: e.target.value }));
                    }}
                    placeholder={selectedOption.placeholder}
                    className={`w-full px-3.5 py-2.5 text-sm border rounded-lg placeholder-zinc-500 focus:outline-none ${
                      isScreenProtectorLocked
                        ? 'pr-10 border-cyan-400/50 bg-cyan-950/50 text-cyan-200 font-mono tabular-nums cursor-not-allowed select-all'
                        : `border-cyan-400/40 bg-[#14171c] text-white focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 ${
                            selectedOption.value === 'service_order' ? 'font-mono' : ''
                          }`
                    }`}
                  />
                  {isScreenProtectorLocked && (
                    <Lock
                      className="w-4 h-4 text-cyan-300 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            </div>

            {touchedSubmit && validation.errors.input && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-400">
                Enter a value for {selectedOption.fieldLabel}.
              </p>
            )}
            {duplicateCheck.hasDuplicate && duplicateCheck.message && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-lg border border-red-400/60 bg-red-950/60 px-3 py-2 text-xs font-medium text-red-200"
              >
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-red-400" />
                <span>{duplicateCheck.message}</span>
              </div>
            )}
          </section>

          {/* Payment Paid After Service — Neon Purple */}
          <section
            aria-labelledby="section-payments"
            className="rounded-xl border border-purple-400/65 bg-purple-950/30 p-5"
          >
            <h3 id="section-payments" className="text-sm font-semibold text-purple-300 mb-1">
              Payment Paid After Service
            </h3>
            <p className="text-xs text-purple-200/75 mb-4">
              These three amounts sum together to form the receipt Order Value.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="field-cash" className="block text-xs font-medium text-purple-200 mb-1.5">
                  Cash
                </label>
                <input
                  id="field-cash"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.cash}
                  onChange={(e) => setForm((f) => ({ ...f, cash: e.target.value }))}
                  placeholder="0.00"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-purple-400/40 rounded-lg bg-[#14171c] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-purple-400"
                />
                {touchedSubmit && validation.errors.cash && (
                  <p className="mt-1 text-xs text-red-400">{validation.errors.cash}</p>
                )}
              </div>

              <div>
                <label htmlFor="field-visa" className="block text-xs font-medium text-purple-200 mb-1.5">
                  Visa
                </label>
                <input
                  id="field-visa"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.visa}
                  onChange={(e) => setForm((f) => ({ ...f, visa: e.target.value }))}
                  placeholder="0.00"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-purple-400/40 rounded-lg bg-[#14171c] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-purple-400"
                />
                {touchedSubmit && validation.errors.visa && (
                  <p className="mt-1 text-xs text-red-400">{validation.errors.visa}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="field-installment"
                  className="block text-xs font-medium text-purple-200 mb-1.5"
                >
                  Installment
                </label>
                <input
                  id="field-installment"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.installment}
                  onChange={(e) => setForm((f) => ({ ...f, installment: e.target.value }))}
                  placeholder="0.00"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-purple-400/40 rounded-lg bg-[#14171c] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-purple-400"
                />
                {touchedSubmit && validation.errors.installment && (
                  <p className="mt-1 text-xs text-red-400">{validation.errors.installment}</p>
                )}
              </div>
            </div>
          </section>

          {/* Down Payment — Yellow */}
          <section
            aria-labelledby="section-down-payment"
            className="rounded-xl border border-yellow-400/65 bg-yellow-950/25 p-5"
          >
            <h3 id="section-down-payment" className="text-sm font-semibold text-yellow-300 mb-4">
              Down Payment
            </h3>

            <div className="max-w-sm">
              <label
                htmlFor="field-deposit"
                className="block text-xs font-medium text-yellow-200 mb-1.5"
              >
                Deposit — Cash Only
              </label>
              <input
                id="field-deposit"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.deposit}
                onChange={(e) => setForm((f) => ({ ...f, deposit: e.target.value }))}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-yellow-400/40 rounded-lg bg-[#14171c] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400"
              />
              <p className="text-[11px] text-yellow-200/75 mt-1.5">
                Paid before service starts. Deducted from Cash to compute Actual Cash.
              </p>
              {touchedSubmit && validation.errors.deposit && (
                <p className="mt-1 text-xs text-red-400">{validation.errors.deposit}</p>
              )}
            </div>
          </section>

          {/* Customer Service Rep & Service Level — Neon Orange */}
          <section
            aria-labelledby="section-rep-level"
            className="rounded-xl border border-orange-400/65 bg-orange-950/25 p-5"
          >
            <h3 id="section-rep-level" className="text-sm font-semibold text-orange-300 mb-4">
              Service Rep and Level
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="field-rep" className="block text-xs font-medium text-orange-200">
                    Customer Service Rep
                  </label>
                  {isRepLocked ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-300">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      Locked to sign-in
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onRefreshReps}
                      disabled={isLoadingReps}
                      title="Reload rep names from Reps tab"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-300 hover:text-orange-100 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoadingReps ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  )}
                </div>

                {isRepLocked ? (
                  <div className="relative">
                    <input
                      id="field-rep"
                      type="text"
                      value={effectiveRep}
                      readOnly
                      aria-readonly="true"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm border border-orange-400/50 rounded-lg bg-orange-950/40 text-orange-200 font-medium cursor-not-allowed"
                    />
                    <Lock
                      className="w-4 h-4 text-orange-300 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                ) : (
                  <select
                    id="field-rep"
                    value={selectedRepExists ? effectiveRep : ''}
                    onChange={(e) => setForm((f) => ({ ...f, by: e.target.value }))}
                    disabled={isLoadingReps && repsFromSheet.length === 0}
                    className="w-full px-3.5 py-2.5 text-sm border border-orange-400/40 rounded-lg bg-[#14171c] text-white focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400 disabled:opacity-60"
                  >
                    <option value="" className="bg-[#14171c] text-zinc-400">
                      {isLoadingReps
                        ? 'Loading reps from sheet...'
                        : repsFromSheet.length === 0
                          ? 'No reps found in "Reps" tab'
                          : 'Select customer service rep'}
                    </option>
                    {repsFromSheet.map((rep) => (
                      <option key={rep} value={rep} className="bg-[#14171c] text-white">
                        {rep}
                      </option>
                    ))}
                  </select>
                )}

                {!isRepLocked && !hasRepsTab && !isLoadingReps ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-orange-200">
                    <span>
                      No <span className="font-mono font-medium">Reps</span> tab found in this sheet.
                    </span>
                    <button
                      type="button"
                      onClick={onCreateRepsTab}
                      className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      Create Reps tab
                    </button>
                  </div>
                ) : !isRepLocked && repsFromSheet.length === 0 && !isLoadingReps ? (
                  <p className="mt-1.5 text-[11px] text-orange-200/80">
                    Add usernames in Column A and passwords in Column C of the <span className="font-mono">Reps</span> tab in{' '}
                    <a
                      href={spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-cyan-300 hover:underline font-medium"
                    >
                      Google Sheets
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    , then click Refresh.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-orange-200/75">
                    {isRepLocked
                      ? 'Automatically set from your signed-in rep account.'
                      : 'Loaded automatically from the Reps tab.'}
                  </p>
                )}

                {touchedSubmit && validation.errors.by && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-red-400">
                    {validation.errors.by}
                  </p>
                )}
              </div>

              <div>
                <span className="block text-xs font-medium text-orange-200 mb-1.5">
                  Service Level
                </span>
                <div
                  className="grid grid-cols-2 gap-1 p-1 bg-[#14171c] border border-orange-400/40 rounded-lg"
                  role="radiogroup"
                  aria-label="Service Level"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!form.lv3}
                    onClick={() => setForm((f) => ({ ...f, lv3: false }))}
                    className={`py-2 px-3 text-sm font-medium rounded-md transition-colors ${
                      !form.lv3
                        ? 'bg-orange-400 text-zinc-950 font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={form.lv3}
                    onClick={() => setForm((f) => ({ ...f, lv3: true }))}
                    className={`py-2 px-3 text-sm font-medium rounded-md transition-colors ${
                      form.lv3
                        ? 'bg-orange-400 text-zinc-950 font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Lv3
                  </button>
                </div>
              </div>
            </div>
          </section>

          {validation.warnings.length > 0 && (
            <div className="space-y-2">
              {validation.warnings.map((w) => (
                <div
                  key={w}
                  className="flex items-start gap-2.5 p-3 rounded-lg border border-yellow-400/50 bg-yellow-950/30 text-yellow-200 text-xs"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-yellow-300 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
            <button
              type="submit"
              disabled={isSaving || duplicateCheck.hasDuplicate}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300 transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving to Google Sheets...
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  Save & Show Receipt
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right sticky live receipt preview — White background / Black text */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-semibold text-zinc-300">Receipt Preview</p>
            <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
              Live thermal layout
            </span>
          </div>

          <div
            data-testid="live-receipt-preview"
            className="bg-white text-black font-mono border border-neutral-300 rounded-lg shadow-xl p-5 text-[12px] space-y-4"
          >
            {/* 1. Company name beside Auto No receipt number */}
            <div className="pb-3.5 border-b border-dashed border-neutral-500">
              <div className="flex items-baseline justify-between gap-3">
                <p
                  className="text-base font-bold tracking-tight text-black"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {settings.businessName || 'K-Electronics'}
                </p>
                <p
                  data-testid="live-receipt-no"
                  className="text-xs font-bold text-black tabular-nums whitespace-nowrap"
                >
                  No. #{nextAutoNo}
                </p>
              </div>
              {/* 2. Branch - Date */}
              <p className="text-[11px] text-black mt-1.5 tabular-nums">
                {form.branch.trim() || '—'} - {form.date}
              </p>
            </div>

            {/* 3. Input type & reference */}
            <div className="pb-3.5 border-b border-dashed border-neutral-500 space-y-1">
              <p className="font-semibold text-black">
                {selectedOption.fieldLabel} · {form.lv3 ? 'Lv3' : 'Standard'}
              </p>
              {effectiveInputValue.trim() && (
                <p className="text-[11px] text-black break-all tabular-nums">
                  {effectiveInputValue.trim()}
                </p>
              )}
            </div>

            {/* Payment breakdown & Order Value */}
            <div className="space-y-2 tabular-nums">
              <div className="flex items-center justify-between gap-3">
                <span>Cash</span>
                <span className="font-medium">
                  {formatMoney(parsedInput.cash, settings.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Visa</span>
                <span className="font-medium">
                  {formatMoney(parsedInput.visa, settings.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Installment</span>
                <span className="font-medium">
                  {formatMoney(parsedInput.installment, settings.currency)}
                </span>
              </div>

              <div className="pt-3 mt-2 border-t border-black flex items-baseline justify-between gap-3">
                <span className="text-xs font-bold">Order Value</span>
                <span
                  data-testid="live-order-value"
                  className="text-lg font-bold text-black tabular-nums"
                >
                  {formatMoney(orderValue, settings.currency)}
                </span>
              </div>
            </div>

            {/* Deposit & Actual Cash reconciliation */}
            <div className="pt-3.5 border-t border-dashed border-neutral-500 space-y-2 tabular-nums">
              <div className="flex items-center justify-between gap-3">
                <span>Cash Paid</span>
                <span>{formatMoney(parsedInput.cash, settings.currency)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Less Deposit</span>
                <span>− {formatMoney(parsedInput.deposit, settings.currency)}</span>
              </div>

              <div className="pt-2.5 mt-2 border-t border-black flex items-baseline justify-between gap-3">
                <span className="text-xs font-bold">Actual Cash Collected</span>
                <span
                  data-testid="live-actual-cash"
                  className={`text-base font-bold tabular-nums ${
                    actualCash < 0 ? 'text-red-700' : 'text-black'
                  }`}
                >
                  {formatMoney(actualCash, settings.currency)}
                </span>
              </div>

              <p className="pt-2 text-[11px] text-black">
                Assigned to: <span className="font-semibold">{formatRepReceiptName(effectiveRep) || '—'}</span>
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
