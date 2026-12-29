import { useState } from 'react';
import { AlertCircle, Check, ExternalLink, Plus, RefreshCw, X } from 'lucide-react';
import type { BusinessSettings, ConnectedSheetConfig } from '../types';
import { validateRepUsernameFormat } from '../utils/ledger';

interface SettingsViewProps {
  sheetConfig: ConnectedSheetConfig;
  settings: BusinessSettings;
  repsFromSheet: string[];
  hasRepsTab: boolean;
  repsTabName: string | null;
  isLoadingReps: boolean;
  branchesFromSheet: string[];
  hasBranchesTab: boolean;
  branchesTabName: string | null;
  isLoadingBranches: boolean;
  onRefreshReps: () => void;
  onCreateRepsTab: () => void;
  onRequestAddRepToSheet: (username: string) => void;
  onRefreshBranches: () => void;
  onCreateBranchesTab: () => void;
  onSaveSettings: (next: BusinessSettings) => void;
  onSwitchSheet: () => void;
  onInitializeHeaders: () => Promise<void>;
}

export function SettingsView({
  sheetConfig,
  settings,
  repsFromSheet,
  hasRepsTab,
  repsTabName,
  isLoadingReps,
  branchesFromSheet,
  hasBranchesTab,
  branchesTabName,
  isLoadingBranches,
  onRefreshReps,
  onCreateRepsTab,
  onRequestAddRepToSheet,
  onRefreshBranches,
  onCreateBranchesTab,
  onSaveSettings,
  onSwitchSheet,
  onInitializeHeaders,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<BusinessSettings>(settings);
  const [newRep, setNewRep] = useState('');
  const [newRepError, setNewRepError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [isInitializingHeaders, setIsInitializingHeaders] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      businessName: draft.businessName.trim() || 'K-Electronics',
      currency: draft.currency.trim().toUpperCase() || 'EGP',
      defaultBranch: draft.defaultBranch?.trim() || '',
    });
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2500);
  };

  const handleAddRep = () => {
    const check = validateRepUsernameFormat(newRep);
    if (!check.valid) {
      setNewRepError(check.error || 'Invalid username format.');
      return;
    }

    const existsInSheet = repsFromSheet.some(
      (r) => r.toLowerCase() === check.normalized.toLowerCase()
    );
    if (existsInSheet) {
      setNewRepError(`"${check.normalized}" is already in the "${repsTabName || 'Reps'}" tab.`);
      return;
    }

    if (!hasRepsTab) {
      setNewRepError('Create the "Reps" tab first so the password formula can be copied.');
      return;
    }

    setNewRepError(null);
    onRequestAddRepToSheet(check.normalized);
    setNewRep('');
  };

  const handleRemoveRep = (name: string) => {
    setDraft((prev) => ({ ...prev, reps: prev.reps.filter((r) => r !== name) }));
  };

  const handleInitHeaders = async () => {
    setIsInitializingHeaders(true);
    try {
      await onInitializeHeaders();
    } finally {
      setIsInitializingHeaders(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Connected Google Sheet card */}
      <section className="bg-[#1c1f24] border border-zinc-800 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-semibold text-white">Connected Google Sheet</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              All submissions and dashboard analytics read and write directly to this workbook.
            </p>
          </div>
          <a
            href={sheetConfig.spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-950 bg-sky-300 rounded-lg hover:bg-sky-200 transition-colors whitespace-nowrap"
          >
            Open in Google Sheets
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <dl className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-zinc-500">Workbook Name</dt>
            <dd className="font-semibold text-white mt-0.5">{sheetConfig.spreadsheetTitle}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Active Tab</dt>
            <dd className="font-mono text-cyan-300 mt-0.5">{sheetConfig.sheetName}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-zinc-500">Spreadsheet ID</dt>
            <dd className="font-mono text-xs text-zinc-400 mt-0.5 break-all">
              {sheetConfig.spreadsheetId}
            </dd>
          </div>
          <div className="sm:col-span-2 pt-2 border-t border-zinc-800">
            <dt className="text-xs text-zinc-500">Customer Service Reps Tab (Login & Dropdown)</dt>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Column A = <span className="text-zinc-200">Username</span> · Column B = Notes (optional) · Column C = <span className="text-zinc-200">Password</span>
            </p>
            <dd className="mt-1 flex flex-wrap items-center justify-between gap-3">
              {hasRepsTab ? (
                <span className="text-xs text-zinc-200">
                  Tab <span className="font-mono font-semibold text-orange-300">{repsTabName || 'Reps'}</span> ·{' '}
                  <span className="tabular-nums">{repsFromSheet.length}</span>{' '}
                  {repsFromSheet.length === 1 ? 'rep loaded' : 'reps loaded'}
                </span>
              ) : (
                <span className="text-xs text-yellow-300">
                  No <span className="font-mono font-medium">Reps</span> tab found in this workbook yet.
                </span>
              )}
              <div className="flex items-center gap-2">
                {!hasRepsTab && (
                  <button
                    type="button"
                    onClick={onCreateRepsTab}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Reps Tab
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRefreshReps}
                  disabled={isLoadingReps}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReps ? 'animate-spin' : ''}`} />
                  Reload Reps
                </button>
              </div>
            </dd>
            {repsFromSheet.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {repsFromSheet.map((name) => (
                  <span
                    key={name}
                    className="px-2.5 py-1 text-xs font-medium text-orange-200 bg-orange-950/50 border border-orange-400/40 rounded-md"
                  >
                    {name}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="sm:col-span-2 pt-3 border-t border-zinc-800">
            <dt className="text-xs text-zinc-500">Branches Tab</dt>
            <dd className="mt-1 flex flex-wrap items-center justify-between gap-3">
              {hasBranchesTab ? (
                <span className="text-xs text-zinc-200">
                  Tab <span className="font-mono font-semibold text-sky-300">{branchesTabName || 'Branches'}</span> ·{' '}
                  <span className="tabular-nums">{branchesFromSheet.length}</span>{' '}
                  {branchesFromSheet.length === 1 ? 'branch loaded' : 'branches loaded'}
                </span>
              ) : (
                <span className="text-xs text-yellow-300">
                  No <span className="font-mono font-medium">Branches</span> tab found in this workbook yet.
                </span>
              )}
              <div className="flex items-center gap-2">
                {!hasBranchesTab && (
                  <button
                    type="button"
                    onClick={onCreateBranchesTab}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-sky-300 rounded-lg hover:bg-sky-200"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Branches Tab
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRefreshBranches}
                  disabled={isLoadingBranches}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBranches ? 'animate-spin' : ''}`} />
                  Reload Branches
                </button>
              </div>
            </dd>
            {branchesFromSheet.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {branchesFromSheet.map((name) => (
                  <span
                    key={name}
                    className="px-2.5 py-1 text-xs font-medium text-sky-200 bg-sky-950/50 border border-sky-400/40 rounded-md"
                  >
                    {name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </dl>

        <div className="pt-4 border-t border-zinc-800 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSwitchSheet}
            className="px-4 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 whitespace-nowrap"
          >
            Switch or Create Spreadsheet
          </button>
          <button
            type="button"
            onClick={handleInitHeaders}
            disabled={isInitializingHeaders}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-200 bg-[#14171c] border border-zinc-700 rounded-lg hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isInitializingHeaders ? 'animate-spin' : ''}`} />
            Write Header Row (A1:P1)
          </button>
        </div>
      </section>

      {/* Receipt & Workspace Preferences */}
      <form onSubmit={handleSave} className="bg-[#1c1f24] border border-zinc-800 rounded-xl p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-white">Receipt & Workspace Preferences</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Customize company name, default branch, receipt text, and currency symbol.
            </p>
          </div>
          {savedBanner && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="setting-biz-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Company Name
            </label>
            <input
              id="setting-biz-name"
              type="text"
              value={draft.businessName}
              onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-zinc-700 rounded-lg bg-[#14171c] text-white"
            />
          </div>

          <div>
            <label htmlFor="setting-branch" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Default Branch
            </label>
            {branchesFromSheet.length > 0 ? (
              <select
                id="setting-branch"
                value={draft.defaultBranch || ''}
                onChange={(e) => setDraft({ ...draft, defaultBranch: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-zinc-700 rounded-lg bg-[#14171c] text-white"
              >
                <option value="">None (choose per entry)</option>
                {!branchesFromSheet.some(
                  (b) => b.toLowerCase() === (draft.defaultBranch || '').trim().toLowerCase()
                ) &&
                  (draft.defaultBranch || '').trim() && (
                    <option value={draft.defaultBranch}>{draft.defaultBranch}</option>
                  )}
                {branchesFromSheet.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="setting-branch"
                type="text"
                value={draft.defaultBranch || ''}
                onChange={(e) => setDraft({ ...draft, defaultBranch: e.target.value })}
                placeholder="e.g. Smouha"
                className="w-full px-3.5 py-2 text-sm border border-zinc-700 rounded-lg bg-[#14171c] text-white placeholder-zinc-500"
              />
            )}
          </div>

          <div>
            <label htmlFor="setting-currency" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Currency Code
            </label>
            <input
              id="setting-currency"
              type="text"
              maxLength={6}
              value={draft.currency}
              onChange={(e) => setDraft({ ...draft, currency: e.target.value.toUpperCase() })}
              className="w-36 px-3.5 py-2 text-sm font-mono border border-zinc-700 rounded-lg bg-[#14171c] text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="setting-subtitle" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Receipt Subtitle
            </label>
            <input
              id="setting-subtitle"
              type="text"
              value={draft.businessSubtitle}
              onChange={(e) => setDraft({ ...draft, businessSubtitle: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-zinc-700 rounded-lg bg-[#14171c] text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="setting-footer" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Receipt Footer Note
            </label>
            <textarea
              id="setting-footer"
              rows={2}
              value={draft.receiptFooter}
              onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-zinc-700 rounded-lg bg-[#14171c] text-white"
            />
          </div>
        </div>

        {/* Rep roster note */}
        <div className="pt-4 border-t border-zinc-800">
          <label htmlFor="setting-add-rep" className="block text-xs font-medium text-zinc-300 mb-1.5">
            Extra Filter Reps (Optional Local List)
          </label>
          <p className="text-xs text-zinc-400 mb-3">
            Adding a username here appends it to Column A of the{' '}
            <span className="font-mono text-orange-300">Reps</span> tab and copies the password
            formula from the row above in Column C. Names{' '}
            <span className="text-zinc-200 font-medium">must contain an underscore (&quot;_&quot;) in the middle</span>{' '}
            (for example, <span className="font-mono text-zinc-200">hossam_hassan</span> or{' '}
            <span className="font-mono text-zinc-200">Laila_elwy</span>).
          </p>
          <div className="flex gap-2 max-w-sm">
            <input
              id="setting-add-rep"
              type="text"
              value={newRep}
              onChange={(e) => {
                setNewRep(e.target.value);
                if (newRepError) setNewRepError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddRep();
                }
              }}
              placeholder="e.g. hossam_hassan"
              className={`flex-1 px-3 py-2 text-sm font-mono border rounded-lg bg-[#14171c] text-white placeholder-zinc-500 ${
                newRepError ? 'border-red-400/70 focus:outline-none focus:ring-2 focus:ring-red-400' : 'border-zinc-700'
              }`}
            />
            <button
              type="button"
              onClick={handleAddRep}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
          {newRepError && (
            <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-red-400">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{newRepError}</span>
            </p>
          )}

          {draft.reps.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {draft.reps.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-zinc-200 bg-zinc-800 rounded-md"
                >
                  {name}
                  <button
                    type="button"
                    onClick={() => handleRemoveRep(name)}
                    aria-label={`Remove ${name}`}
                    className="text-zinc-400 hover:text-red-400"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-zinc-800 flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300 transition-colors"
          >
            Save Preferences
          </button>
        </div>
      </form>
    </div>
  );
}
