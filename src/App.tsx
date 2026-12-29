import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  ExternalLink,
  FilePlus2,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  TableProperties,
  X,
} from 'lucide-react';
import type {
  AppView,
  BusinessSettings,
  ConnectedSheetConfig,
  TransactionInput,
  TransactionRecord,
} from './types';
import { clearCachedToken, getAuthErrorMessage, googleSignIn, initAuth, logout } from './services/auth';
import {
  addRepToSheetAndCopyPasswordFormula,
  appendTransaction,
  createBranchesTab,
  createRepsTab,
  deleteTransactionRow,
  fetchBranchesFromSheet,
  fetchRepCredentialsFromSheet,
  fetchRepsFromSheet,
  fetchTransactions,
  initializeHeadersOnSheet,
  updateTransactionRow,
} from './services/sheets';
import { findDuplicateEntryValue, getNextAutoNo, isRepInAllowedCells, isSheetAdminRep, mergeRepOptions, verifyRepCredentials } from './utils/ledger';
import {
  loadBusinessSettings,
  loadSheetConfig,
  saveBusinessSettings,
  saveSheetConfig,
} from './utils/storage';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SheetSetupView } from './components/SheetSetupView';
import { RepLoginGate } from './components/RepLoginGate';
import { EntryFormView } from './components/EntryFormView';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { SettingsView } from './components/SettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { ConfirmDialog } from './components/ConfirmDialog';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof FilePlus2 }> = [
  { id: 'entry', label: 'New Entry', icon: FilePlus2 },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'transactions', label: 'Transactions', icon: TableProperties },
  { id: 'settings', label: 'Sheet Settings', icon: Settings },
];

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [sheetConfig, setSheetConfig] = useState<ConnectedSheetConfig | null>(() => loadSheetConfig());
  const [isSwitchingSheet, setIsSwitchingSheet] = useState(false);
  const [settings, setSettings] = useState<BusinessSettings>(() => loadBusinessSettings());

  const [activeView, setActiveView] = useState<AppView>('entry');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [records, setRecords] = useState<TransactionRecord[]>([]);
  const [isLoadingRows, setIsLoadingRows] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [repsFromSheet, setRepsFromSheet] = useState<string[]>([]);
  const [repsCellA2, setRepsCellA2] = useState('');
  const [repsCellsA2ToA6, setRepsCellsA2ToA6] = useState<string[]>([]);
  const [hasRepsTab, setHasRepsTab] = useState(false);
  const [repsTabName, setRepsTabName] = useState<string | null>(null);
  const [isLoadingReps, setIsLoadingReps] = useState(false);

  const [branchesFromSheet, setBranchesFromSheet] = useState<string[]>([]);
  const [hasBranchesTab, setHasBranchesTab] = useState(false);
  const [branchesTabName, setBranchesTabName] = useState<string | null>(null);
  const [isLoadingBranches, setIsLoadingBranches] = useState(false);

  const [receiptRecord, setReceiptRecord] = useState<TransactionRecord | null>(null);
  const [receiptJustSubmitted, setReceiptJustSubmitted] = useState(false);

  const [confirmHeaderWrite, setConfirmHeaderWrite] = useState(false);
  const [isWritingHeaders, setIsWritingHeaders] = useState(false);

  const [confirmCreateRepsTab, setConfirmCreateRepsTab] = useState(false);
  const [isCreatingRepsTab, setIsCreatingRepsTab] = useState(false);

  const [confirmCreateBranchesTab, setConfirmCreateBranchesTab] = useState(false);
  const [isCreatingBranchesTab, setIsCreatingBranchesTab] = useState(false);

  const [pendingAddRep, setPendingAddRep] = useState<string | null>(null);
  const [isAddingRep, setIsAddingRep] = useState(false);

  const [activeRepUser, setActiveRepUser] = useState<string | null>(null);

  const canViewSettings = useMemo(
    () => isSheetAdminRep(activeRepUser, repsCellA2),
    [activeRepUser, repsCellA2]
  );

  const canViewTransactionActions = useMemo(
    () => isRepInAllowedCells(activeRepUser, repsCellsA2ToA6),
    [activeRepUser, repsCellsA2ToA6]
  );

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => item.id !== 'settings' || canViewSettings),
    [canViewSettings]
  );

  const repOptions = useMemo(
    () => mergeRepOptions(records, [...repsFromSheet, ...settings.reps]),
    [records, repsFromSheet, settings.reps]
  );

  const branchOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const b of branchesFromSheet) {
      const trimmed = b.trim();
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.set(trimmed.toLowerCase(), trimmed);
      }
    }
    for (const r of records) {
      const trimmed = (r.branch || '').trim();
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(seen.values());
  }, [branchesFromSheet, records]);

  const nextAutoNo = useMemo(() => getNextAutoNo(records), [records]);

  const handleAuthExpired = useCallback(() => {
    clearCachedToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice('Your Google Sheets session expired. Please sign in again to continue.');
  }, []);

  const refreshReps = useCallback(
    async (targetConfig: ConnectedSheetConfig, accessToken: string) => {
      setIsLoadingReps(true);
      try {
        const result = await fetchRepsFromSheet(targetConfig.spreadsheetId, accessToken);
        setHasRepsTab(result.foundTab);
        setRepsTabName(result.tabName);
        setRepsFromSheet(result.reps);
        setRepsCellA2(result.cellA2);
        setRepsCellsA2ToA6(result.cellsA2ToA6);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          handleAuthExpired();
          return;
        }
      } finally {
        setIsLoadingReps(false);
      }
    },
    [handleAuthExpired]
  );

  const refreshBranches = useCallback(
    async (targetConfig: ConnectedSheetConfig, accessToken: string) => {
      setIsLoadingBranches(true);
      try {
        const result = await fetchBranchesFromSheet(targetConfig.spreadsheetId, accessToken);
        setHasBranchesTab(result.foundTab);
        setBranchesTabName(result.tabName);
        setBranchesFromSheet(result.branches);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          handleAuthExpired();
          return;
        }
      } finally {
        setIsLoadingBranches(false);
      }
    },
    [handleAuthExpired]
  );

  const refreshRows = useCallback(
    async (targetConfig: ConnectedSheetConfig, accessToken: string) => {
      setIsLoadingRows(true);
      setSyncError(null);
      try {
        const [fetched] = await Promise.all([
          fetchTransactions(targetConfig, accessToken),
          refreshReps(targetConfig, accessToken),
          refreshBranches(targetConfig, accessToken),
        ]);
        setRecords(fetched);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          handleAuthExpired();
          return;
        }
        setSyncError(
          err instanceof Error ? err.message : 'Unable to load rows from Google Sheets.'
        );
      } finally {
        setIsLoadingRows(false);
      }
    },
    [handleAuthExpired, refreshReps, refreshBranches]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!needsAuth && token && sheetConfig && !isSwitchingSheet) {
      void refreshRows(sheetConfig, token);
    }
  }, [needsAuth, token, sheetConfig, isSwitchingSheet, refreshRows]);

  const showNotice = useCallback((message: string) => {
    setStatusNotice(message);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === message ? null : curr));
    }, 3500);
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      console.error('Google sign-in error:', err);
      setAuthNotice(getAuthErrorMessage(err));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setRecords([]);
    setActiveRepUser(null);
    setRepsCellA2('');
    setRepsCellsA2ToA6([]);
    setActiveView('entry');
    setSyncError(null);
    setIsSwitchingSheet(false);
  };

  const handleSheetConnected = (config: ConnectedSheetConfig, newCurrency?: string) => {
    saveSheetConfig(config);
    setSheetConfig(config);
    setActiveRepUser(null);
    setRepsCellA2('');
    setRepsCellsA2ToA6([]);
    setIsSwitchingSheet(false);
    setActiveView('entry');
    if (newCurrency) {
      const updated = { ...settings, currency: newCurrency };
      setSettings(updated);
      saveBusinessSettings(updated);
    }
    showNotice(`Connected to "${config.spreadsheetTitle}" (${config.sheetName}).`);
  };

  useEffect(() => {
    if (activeView === 'settings' && !canViewSettings) {
      setActiveView('entry');
    }
  }, [activeView, canViewSettings]);

  const handleVerifyRepLogin = useCallback(
    async (
      username: string,
      password: string
    ): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (!sheetConfig || !token) {
        return { ok: false, message: 'Connect to Google Sheets first.' };
      }
      try {
        const result = await fetchRepCredentialsFromSheet(sheetConfig.spreadsheetId, token);
        setHasRepsTab(result.foundTab);
        setRepsTabName(result.tabName);
        setRepsCellA2(result.cellA2);
        setRepsCellsA2ToA6(result.cellsA2ToA6);
        if (!result.foundTab) {
          return { ok: false, message: 'No "Reps" tab found in this spreadsheet.' };
        }
        const check = verifyRepCredentials(result.credentials, username, password);
        if (!check.ok) {
          return { ok: false, message: 'Invalid username or password.' };
        }
        setActiveRepUser(check.username);
        showNotice(`Signed in as ${check.username}.`);
        return { ok: true };
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          handleAuthExpired();
          return { ok: false, message: 'Session expired. Please sign in with Google again.' };
        }
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Unable to verify credentials.',
        };
      }
    },
    [sheetConfig, token, handleAuthExpired, showNotice]
  );

  const handleSaveSettings = (next: BusinessSettings) => {
    setSettings(next);
    saveBusinessSettings(next);
    showNotice('Preferences saved.');
  };

  const handleDefaultBranchChange = useCallback((branch: string) => {
    setSettings((prev) => {
      if (prev.defaultBranch === branch) return prev;
      const next = { ...prev, defaultBranch: branch };
      saveBusinessSettings(next);
      return next;
    });
  }, []);

  const handleCreateTransaction = async (input: TransactionInput): Promise<TransactionRecord | null> => {
    if (!sheetConfig || !token) return null;
    try {
      const latestRecords = await fetchTransactions(sheetConfig, token);
      setRecords(latestRecords);
      const duplicate = findDuplicateEntryValue(input, latestRecords);
      if (duplicate.hasDuplicate) {
        throw new Error(duplicate.message || 'Duplicate value in Column A, B, or C.');
      }

      const created = await appendTransaction(sheetConfig, input, token);
      setRecords((prev) => [...prev, created]);
      setReceiptRecord(created);
      setReceiptJustSubmitted(true);
      showNotice(`Saved No. #${created.autoNo} (row #${created.rowNumber}) to Google Sheets.`);
      return created;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired();
        return null;
      }
      throw err;
    }
  };

  const handleUpdateRow = async (record: TransactionRecord, input: TransactionInput) => {
    if (!sheetConfig || !token || !canViewTransactionActions) return;
    try {
      const latestRecords = await fetchTransactions(sheetConfig, token);
      setRecords(latestRecords);
      const duplicate = findDuplicateEntryValue(input, latestRecords, record.rowNumber);
      if (duplicate.hasDuplicate) {
        throw new Error(duplicate.message || 'Duplicate value in Column A, B, or C.');
      }

      const updated = await updateTransactionRow(
        sheetConfig,
        record.rowNumber,
        input,
        record.timestamp,
        token
      );
      setRecords((prev) => prev.map((r) => (r.rowNumber === record.rowNumber ? updated : r)));
      showNotice(`Updated row #${record.rowNumber} in Google Sheets.`);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired();
        return;
      }
      if (err instanceof Error && err.message.startsWith('Duplicate ')) {
        throw err;
      }
      setSyncError(err instanceof Error ? err.message : 'Failed to update row in Google Sheets.');
    }
  };

  const handleDeleteRow = async (record: TransactionRecord) => {
    if (!sheetConfig || !token || !canViewTransactionActions) return;
    try {
      await deleteTransactionRow(sheetConfig, record.rowNumber, token);
      await refreshRows(sheetConfig, token);
      showNotice(`Deleted row #${record.rowNumber} from Google Sheets.`);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired();
        return;
      }
      setSyncError(err instanceof Error ? err.message : 'Failed to delete row from Google Sheets.');
    }
  };

  const handleConfirmInitializeHeaders = async () => {
    if (!sheetConfig || !token) return;
    setIsWritingHeaders(true);
    try {
      await initializeHeadersOnSheet(sheetConfig, token);
      setConfirmHeaderWrite(false);
      await refreshRows(sheetConfig, token);
      showNotice(`Wrote header row A1:P1 to "${sheetConfig.sheetName}".`);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired();
        return;
      }
      setSyncError(err instanceof Error ? err.message : 'Could not write header row.');
    } finally {
      setIsWritingHeaders(false);
    }
  };

  const handleConfirmCreateRepsTab = async () => {
    if (!sheetConfig || !token) return;
    setIsCreatingRepsTab(true);
    try {
      const tabTitle = await createRepsTab(sheetConfig.spreadsheetId, token);
      setConfirmCreateRepsTab(false);
      setHasRepsTab(true);
      setRepsTabName(tabTitle);
      await refreshReps(sheetConfig, token);
      showNotice(`Created "${tabTitle}" tab in Google Sheets. Add rep names in Column A.`);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired();
        return;
      }
      setSyncError(err instanceof Error ? err.message : 'Could not create Reps tab.');
    } finally {
      setIsCreatingRepsTab(false);
    }
  };

  const handleConfirmCreateBranchesTab = async () => {
    if (!sheetConfig || !token) return;
    setIsCreatingBranchesTab(true);
    try {
      const tabTitle = await createBranchesTab(sheetConfig.spreadsheetId, token);
      setConfirmCreateBranchesTab(false);
      setHasBranchesTab(true);
      setBranchesTabName(tabTitle);
      await refreshBranches(sheetConfig, token);
      showNotice(`Created "${tabTitle}" tab pre-filled with 7 branches.`);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired();
        return;
      }
      setSyncError(err instanceof Error ? err.message : 'Could not create Branches tab.');
    } finally {
      setIsCreatingBranchesTab(false);
    }
  };

  const handleConfirmAddRepToSheet = async () => {
    if (!sheetConfig || !token || !pendingAddRep) return;
    setIsAddingRep(true);
    try {
      const result = await addRepToSheetAndCopyPasswordFormula(
        sheetConfig.spreadsheetId,
        pendingAddRep,
        token
      );
      const addedName = pendingAddRep;
      setPendingAddRep(null);
      await refreshReps(sheetConfig, token);
      showNotice(
        result.copiedFormula
          ? `Added "${addedName}" to ${result.tabName} row #${result.rowNumber} and copied the Column C formula.`
          : `Added "${addedName}" to ${result.tabName} row #${result.rowNumber}. No formula was found in Column C above it.`
      );
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired();
        return;
      }
      setPendingAddRep(null);
      setSyncError(err instanceof Error ? err.message : 'Could not add rep to Reps tab.');
    } finally {
      setIsAddingRep(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#121417] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-zinc-300">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          <span>Checking Google Sheets connection...</span>
        </div>
      </div>
    );
  }

  if (needsAuth || !token) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  if (!sheetConfig || isSwitchingSheet) {
    return (
      <SheetSetupView
        accessToken={token}
        userEmail={user?.email || ''}
        defaultCurrency={settings.currency}
        onConnected={handleSheetConnected}
        onAuthError={handleAuthExpired}
        onCancel={sheetConfig ? () => setIsSwitchingSheet(false) : undefined}
        onSignOut={handleSignOut}
      />
    );
  }

  const activeNav =
    visibleNavItems.find((item) => item.id === activeView) ?? visibleNavItems[0];
  const userInitial = (user?.displayName || user?.email || 'U').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#121417] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 bg-[#181b20] border-r border-zinc-800 flex-col justify-between fixed inset-y-0 left-0 z-20">
        <div>
          <div className="h-16 px-5 border-b border-zinc-800 flex items-center">
            <span
              className="text-lg font-bold tracking-tight text-white whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              K-Electronics EOD
            </span>
          </div>

          <nav className="p-3 space-y-1" aria-label="Workspace navigation">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeView;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-cyan-400/15 text-cyan-300'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-zinc-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mx-3 mt-4 p-3.5 rounded-lg bg-[#121417] border border-zinc-800 text-xs">
            <p className="text-zinc-500 font-medium">Active Workbook</p>
            <p className="font-semibold text-white truncate mt-1" title={sheetConfig.spreadsheetTitle}>
              {sheetConfig.spreadsheetTitle}
            </p>
            <p className="font-mono text-[11px] text-zinc-400 truncate mt-0.5">
              Tab: {sheetConfig.sheetName}
            </p>
            <a
              href={sheetConfig.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex items-center gap-1 text-cyan-300 font-medium hover:underline"
            >
              Open online
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* User footer */}
        <div className="p-4 border-t border-zinc-800">
          <div className="flex items-center gap-2.5 mb-3 min-w-0">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full border border-zinc-700 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-cyan-400 text-zinc-950 flex items-center justify-center text-xs font-bold shrink-0">
                {userInitial}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {user?.displayName || 'Google Account'}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 border border-zinc-700 rounded-lg hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[80vw] bg-[#181b20] h-full border-r border-zinc-800 flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between pb-4 mb-3 border-b border-zinc-800">
                <span className="text-base font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                  K-Electronics EOD
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1 text-zinc-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === activeView;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveView(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        active ? 'bg-cyan-400/15 text-cyan-300' : 'text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 border border-zinc-700 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-10 h-16 bg-[#181b20] border-b border-zinc-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-zinc-300 hover:text-white rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-500 hidden sm:inline truncate max-w-[200px]">
                {sheetConfig.spreadsheetTitle}
              </span>
              <span className="text-zinc-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-white whitespace-nowrap">{activeNav.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshRows(sheetConfig, token)}
              disabled={isLoadingRows}
              aria-label="Sync with Google Sheets"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRows ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync Sheet</span>
            </button>
            <a
              href={sheetConfig.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-950 bg-sky-300 rounded-lg hover:bg-sky-200 transition-colors whitespace-nowrap"
            >
              Open Sheet
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </header>

        {/* Inline notices */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
          {syncError && (
            <div
              role="alert"
              className="mb-5 max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-red-400/50 bg-red-950/40 text-red-200 text-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
                <span>{syncError}</span>
              </div>
              <button
                type="button"
                onClick={() => void refreshRows(sheetConfig, token)}
                className="px-3 py-1 text-xs font-semibold bg-zinc-900 border border-red-400/50 rounded-md text-red-200 hover:bg-red-900/50 whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {statusNotice && (
            <div
              role="status"
              className="mb-5 max-w-7xl mx-auto px-4 py-2.5 rounded-lg border border-cyan-400/40 bg-cyan-950/40 text-cyan-200 text-xs font-medium flex items-center justify-between gap-3"
            >
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                aria-label="Dismiss notification"
                className="text-cyan-300 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeView === 'entry' &&
            (activeRepUser ? (
              <EntryFormView
                settings={settings}
                repsFromSheet={repsFromSheet}
                hasRepsTab={hasRepsTab}
                isLoadingReps={isLoadingReps}
                branchesFromSheet={branchesFromSheet}
                hasBranchesTab={hasBranchesTab}
                isLoadingBranches={isLoadingBranches}
                existingRecords={records}
                nextAutoNo={nextAutoNo}
                spreadsheetUrl={sheetConfig.spreadsheetUrl}
                onRefreshReps={() => void refreshReps(sheetConfig, token)}
                onCreateRepsTab={() => setConfirmCreateRepsTab(true)}
                onRefreshBranches={() => void refreshBranches(sheetConfig, token)}
                onCreateBranchesTab={() => setConfirmCreateBranchesTab(true)}
                onDefaultBranchChange={handleDefaultBranchChange}
                authenticatedRep={activeRepUser}
                onRepLogout={() => setActiveRepUser(null)}
                onSubmit={handleCreateTransaction}
              />
            ) : (
              <RepLoginGate
                hasRepsTab={hasRepsTab}
                isLoadingReps={isLoadingReps}
                spreadsheetUrl={sheetConfig.spreadsheetUrl}
                onVerifyLogin={handleVerifyRepLogin}
                onCreateRepsTab={() => setConfirmCreateRepsTab(true)}
              />
            ))}

          {activeView === 'dashboard' && (
            <DashboardView
              records={records}
              isLoading={isLoadingRows}
              settings={settings}
              repOptions={repOptions}
              onGoToEntry={() => setActiveView('entry')}
              onRefresh={() => void refreshRows(sheetConfig, token)}
              hasReceiptOpen={Boolean(receiptRecord)}
            />
          )}

          {activeView === 'transactions' && (
            <TransactionsView
              records={records}
              isLoading={isLoadingRows}
              settings={settings}
              repOptions={repOptions}
              branchOptions={branchOptions}
              canShowActions={canViewTransactionActions}
              onRefresh={() => void refreshRows(sheetConfig, token)}
              onGoToEntry={() => setActiveView('entry')}
              onPrintReceipt={(record) => {
                setReceiptRecord(record);
                setReceiptJustSubmitted(false);
              }}
              onUpdateRow={handleUpdateRow}
              onDeleteRow={handleDeleteRow}
            />
          )}

          {activeView === 'settings' && canViewSettings && (
            <SettingsView
              sheetConfig={sheetConfig}
              settings={settings}
              repsFromSheet={repsFromSheet}
              hasRepsTab={hasRepsTab}
              repsTabName={repsTabName}
              isLoadingReps={isLoadingReps}
              branchesFromSheet={branchesFromSheet}
              hasBranchesTab={hasBranchesTab}
              branchesTabName={branchesTabName}
              isLoadingBranches={isLoadingBranches}
              onRefreshReps={() => void refreshReps(sheetConfig, token)}
              onCreateRepsTab={() => setConfirmCreateRepsTab(true)}
              onRequestAddRepToSheet={(username) => setPendingAddRep(username)}
              onRefreshBranches={() => void refreshBranches(sheetConfig, token)}
              onCreateBranchesTab={() => setConfirmCreateBranchesTab(true)}
              onSaveSettings={handleSaveSettings}
              onSwitchSheet={() => setIsSwitchingSheet(true)}
              onInitializeHeaders={async () => {
                setConfirmHeaderWrite(true);
              }}
            />
          )}
        </main>
      </div>

      {/* Printable Receipt Modal (White bg / Black text) */}
      <ReceiptModal
        record={receiptRecord}
        settings={settings}
        justSubmitted={receiptJustSubmitted}
        onClose={() => {
          setReceiptRecord(null);
          setReceiptJustSubmitted(false);
        }}
        onNewEntry={() => {
          setReceiptRecord(null);
          setReceiptJustSubmitted(false);
          setActiveView('entry');
        }}
      />

      {/* Explicit Confirmation Dialog before overwriting row 1 headers */}
      <ConfirmDialog
        open={confirmHeaderWrite}
        variant="primary"
        title="Overwrite Header Row (A1:P1)?"
        description={`This will write the standard End of Day column headers (including Auto No and Branch) into cells A1 through P1 of "${sheetConfig.sheetName}". Any existing values in row 1 will be replaced.`}
        confirmLabel="Write Headers"
        isWorking={isWritingHeaders}
        onConfirm={handleConfirmInitializeHeaders}
        onCancel={() => setConfirmHeaderWrite(false)}
      />

      {/* Explicit Confirmation Dialog before creating a Reps tab in the spreadsheet */}
      <ConfirmDialog
        open={confirmCreateRepsTab}
        variant="primary"
        title='Create "Reps" Tab in Google Sheets?'
        description={`This will add a new "Reps" tab to "${sheetConfig.spreadsheetTitle}" with Username (Column A), Notes (Column B), and Password (Column C) headers. Reps sign in with Column A and Column C to unlock the Entry Form.`}
        confirmLabel="Create Reps Tab"
        isWorking={isCreatingRepsTab}
        onConfirm={handleConfirmCreateRepsTab}
        onCancel={() => setConfirmCreateRepsTab(false)}
      />

      {/* Explicit Confirmation Dialog before creating a Branches tab in the spreadsheet */}
      <ConfirmDialog
        open={confirmCreateBranchesTab}
        variant="primary"
        title='Create "Branches" Tab in Google Sheets?'
        description={`This will add a new "Branches" tab to "${sheetConfig.spreadsheetTitle}" pre-filled with Smouha, Elseyouf, Kafr Eldawar, Matrouh, Agami, Van, and Other Collections. Any edits in Column A appear automatically in the Branch dropdown.`}
        confirmLabel="Create Branches Tab"
        isWorking={isCreatingBranchesTab}
        onConfirm={handleConfirmCreateBranchesTab}
        onCancel={() => setConfirmCreateBranchesTab(false)}
      />

      {/* Explicit Confirmation Dialog before appending a rep and copying Column C formula */}
      <ConfirmDialog
        open={Boolean(pendingAddRep)}
        variant="primary"
        title='Add Rep to "Reps" Tab?'
        description={`This will add "${pendingAddRep ?? ''}" to the next empty row in Column A of the "${repsTabName || 'Reps'}" tab and copy the password formula from the row above in Column C (if it starts with "=").`}
        details={
          pendingAddRep
            ? [
                { label: 'Username (Column A)', value: pendingAddRep },
                { label: 'Password (Column C)', value: 'Copies formula from row above' },
              ]
            : undefined
        }
        confirmLabel="Add Rep"
        isWorking={isAddingRep}
        onConfirm={handleConfirmAddRepToSheet}
        onCancel={() => setPendingAddRep(null)}
      />
    </div>
  );
}
