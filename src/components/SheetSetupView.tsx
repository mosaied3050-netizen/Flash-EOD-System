import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  FilePlus2,
  Link2,
  Loader2,
  LogOut,
  Table2,
} from 'lucide-react';
import type { ConnectedSheetConfig, SheetMetadata } from '../types';
import { createEodSpreadsheet, getSpreadsheetMetadata } from '../services/sheets';
import { extractSpreadsheetId } from '../utils/ledger';

interface SheetSetupViewProps {
  accessToken: string;
  userEmail: string;
  defaultCurrency: string;
  onConnected: (config: ConnectedSheetConfig, currency?: string) => void;
  onAuthError: () => void;
  onCancel?: () => void;
  onSignOut: () => void;
}

export function SheetSetupView({
  accessToken,
  userEmail,
  defaultCurrency,
  onConnected,
  onAuthError,
  onCancel,
  onSignOut,
}: SheetSetupViewProps) {
  const [newTitle, setNewTitle] = useState('K-Electronics End of Day Ledger');
  const [currency, setCurrency] = useState(defaultCurrency || 'EGP');
  const [isCreating, setIsCreating] = useState(false);

  const [existingUrl, setExistingUrl] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [metadata, setMetadata] = useState<SheetMetadata | null>(null);
  const [selectedSheetId, setSelectedSheetId] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);

  const handleApiError = (err: unknown, fallback: string) => {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      onAuthError();
      return;
    }
    const msg = err instanceof Error ? err.message : fallback;
    setError(msg);
  };

  const handleCreateSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsCreating(true);
    try {
      const created = await createEodSpreadsheet(newTitle, accessToken);
      onConnected(created, currency.trim() || 'EGP');
    } catch (err) {
      handleApiError(err, 'Could not create Google Sheet.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleLookupExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMetadata(null);
    setSelectedSheetId(null);

    const id = extractSpreadsheetId(existingUrl);
    if (!id) {
      setError('Paste a valid Google Sheets URL or spreadsheet ID.');
      return;
    }

    setIsLookingUp(true);
    try {
      const info = await getSpreadsheetMetadata(id, accessToken);
      setMetadata(info);
      if (info.sheets.length > 0) {
        setSelectedSheetId(info.sheets[0].sheetId);
      }
    } catch (err) {
      handleApiError(err, 'Could not access that spreadsheet. Make sure your account has edit access.');
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleConfirmExisting = () => {
    if (!metadata || selectedSheetId === null) return;
    const chosen = metadata.sheets.find((s) => s.sheetId === selectedSheetId) ?? metadata.sheets[0];
    if (!chosen) return;
    onConnected({
      spreadsheetId: metadata.spreadsheetId,
      spreadsheetTitle: metadata.title,
      spreadsheetUrl: metadata.spreadsheetUrl,
      sheetName: chosen.title,
      sheetId: chosen.sheetId,
    });
  };

  return (
    <div className="min-h-screen bg-[#121417] text-slate-100 flex flex-col">
      <header className="border-b border-zinc-800 bg-[#181b20]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            )}
            <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap" style={{ fontFamily: 'var(--font-display)' }}>
              K-Electronics EOD
            </span>
          </div>
          <div className="flex items-center gap-4 min-w-0">
            <span className="text-xs text-zinc-400 truncate hidden sm:inline">{userEmail}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 border border-zinc-700 rounded-lg hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-white">
            Connect your End of Day Google Sheet
          </h1>
          <p className="text-sm text-zinc-400 mt-2 max-w-2xl">
            Create a new formatted workbook with Transactions, Daily Summary, Reps, and Branches tabs,
            or link an existing spreadsheet.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 p-4 rounded-lg border border-red-400/60 bg-red-950/40 text-red-200 text-sm"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Option 1: Create new spreadsheet */}
          <form
            onSubmit={handleCreateSheet}
            className="bg-[#1c1f24] border border-cyan-400/50 rounded-xl p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <FilePlus2 className="w-5 h-5 text-cyan-300 shrink-0" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-white">Create New Spreadsheet</h2>
              </div>
              <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
                Sets up <span className="font-mono text-xs text-cyan-200">Transactions</span> (with
                Auto No and Branch columns),{' '}
                <span className="font-mono text-xs text-cyan-200">Daily Summary</span>,{' '}
                <span className="font-mono text-xs text-cyan-200">Reps</span>, and{' '}
                <span className="font-mono text-xs text-cyan-200">Branches</span> tabs.
              </p>

              <div className="space-y-4">
                <div>
                  <label htmlFor="new-sheet-title" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Spreadsheet Name
                  </label>
                  <input
                    id="new-sheet-title"
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    required
                    placeholder="K-Electronics End of Day Ledger"
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-600 rounded-lg bg-[#14171c] text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label htmlFor="new-sheet-currency" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Currency Code
                  </label>
                  <input
                    id="new-sheet-currency"
                    type="text"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    maxLength={6}
                    placeholder="EGP"
                    className="w-32 px-3.5 py-2.5 text-sm font-mono border border-zinc-600 rounded-lg bg-[#14171c] text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isCreating || isLookingUp}
              className="mt-8 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300 transition-colors disabled:opacity-60"
            >
              {isCreating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Workbook...
                </>
              ) : (
                <>
                  <FilePlus2 className="w-4 h-4" />
                  Create Google Sheet
                </>
              )}
            </button>
          </form>

          {/* Option 2: Connect existing spreadsheet */}
          <div className="bg-[#1c1f24] border border-sky-400/50 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <Link2 className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-white">Link Existing Spreadsheet</h2>
              </div>
              <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
                Paste the URL or ID of your current Google Sheet. You will select the exact tab
                name before loading your transactions.
              </p>

              <form onSubmit={handleLookupExisting} className="space-y-4">
                <div>
                  <label htmlFor="existing-sheet-url" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Google Sheets URL or ID
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="existing-sheet-url"
                      type="text"
                      value={existingUrl}
                      onChange={(e) => setExistingUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-zinc-600 rounded-lg bg-[#14171c] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-300 focus:border-sky-300"
                    />
                    <button
                      type="submit"
                      disabled={isLookingUp || isCreating || !existingUrl.trim()}
                      className="px-4 py-2.5 text-sm font-medium text-white bg-zinc-800 border border-zinc-600 rounded-lg hover:bg-zinc-700 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {isLookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Load Tabs'}
                    </button>
                  </div>
                </div>
              </form>

              {metadata && (
                <div className="mt-5 pt-5 border-t border-zinc-700 space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Table2 className="w-4 h-4 text-sky-300 shrink-0" />
                    <span className="font-semibold text-white truncate">{metadata.title}</span>
                  </div>
                  <p className="text-xs text-zinc-400">Select the tab containing your transaction rows:</p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {metadata.sheets.map((sheet) => {
                      const active = sheet.sheetId === selectedSheetId;
                      return (
                        <button
                          key={sheet.sheetId}
                          type="button"
                          onClick={() => setSelectedSheetId(sheet.sheetId)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm border text-left transition-colors ${
                            active
                              ? 'border-sky-300 bg-sky-950/50 text-sky-200 font-medium'
                              : 'border-zinc-700 bg-[#14171c] text-zinc-300 hover:bg-zinc-800'
                          }`}
                        >
                          <span className="truncate">{sheet.title}</span>
                          {active && <Check className="w-4 h-4 text-sky-300 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleConfirmExisting}
              disabled={!metadata || selectedSheetId === null}
              className="mt-8 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-zinc-950 bg-sky-300 rounded-lg hover:bg-sky-200 transition-colors disabled:opacity-40"
            >
              Connect Selected Tab
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
