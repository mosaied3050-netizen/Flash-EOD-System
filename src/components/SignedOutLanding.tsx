import { AlertCircle, FileSpreadsheet, Printer, BarChart3 } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

const COLUMN_SCHEMA = [
  { col: 'A', label: 'Service Order No', group: 'Input Type', color: 'text-cyan-300' },
  { col: 'B', label: 'Part Sale', group: 'Input Type', color: 'text-cyan-300' },
  { col: 'C', label: 'Screen Protector', group: 'Input Type', color: 'text-cyan-300' },
  { col: 'D', label: 'Cash', group: 'Paid After Service', color: 'text-purple-300' },
  { col: 'E', label: 'Visa', group: 'Paid After Service', color: 'text-purple-300' },
  { col: 'F', label: 'Installment', group: 'Paid After Service', color: 'text-purple-300' },
  { col: 'G', label: 'Deposit', group: 'Down Payment', color: 'text-yellow-300' },
  { col: 'H', label: 'By', group: 'Service Rep', color: 'text-orange-300' },
  { col: 'I', label: 'Lv3', group: 'Service Level', color: 'text-orange-300' },
  { col: 'O–P', label: 'Auto No & Branch', group: 'Receipt Header', color: 'text-sky-300' },
];

export function SignedOutLanding({ onSignIn, isSigningIn, notice }: SignedOutLandingProps) {
  return (
    <div className="min-h-screen bg-[#121417] text-slate-100 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full border-b border-zinc-800 bg-[#181b20]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            K-Electronics EOD
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#schema" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Sheet Columns
            </a>
            <a href="#formulas" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Calculations
            </a>
          </nav>
          <div className="shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="px-4 py-2 text-xs font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              {isSigningIn ? 'Connecting...' : 'Connect Sheets'}
            </button>
          </div>
        </div>
      </header>

      {/* Main split hero */}
      <main id="top" className="flex-1 w-full max-w-7xl mx-auto px-6 py-10 lg:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          {/* Left column: primary connect call to action */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-cyan-300 tracking-wide mb-4">
              End of Day System · Google Sheets
            </p>
            <h1
              className="text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.12] mb-5"
              style={{ textWrap: 'balance' }}
            >
              Daily revenue ledger, synced to Google Sheets.
            </h1>
            <p className="text-base text-zinc-300 leading-relaxed max-w-xl mb-8">
              Record service orders, part sales, and screen protectors straight into your online
              Google Sheet. Print white-and-black K-Electronics receipts on submission and track
              actual cash collected by each customer service rep.
            </p>

            {notice && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 p-4 rounded-lg border border-yellow-400/50 bg-yellow-950/30 text-yellow-200 text-sm max-w-xl"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-yellow-300" />
                <div className="space-y-2 min-w-0">
                  <p className="leading-relaxed break-words">{notice}</p>
                  {typeof window !== 'undefined' && window.self !== window.top && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-xs font-semibold text-cyan-300 hover:underline"
                    >
                      Open app in a new tab
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 mb-5">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              />
            </div>

            <p className="text-xs text-zinc-400 max-w-md leading-relaxed">
              Connecting accesses Google Sheets strictly with your permission so you can create a
              new workbook or link your existing End of Day sheet.
            </p>

            {/* Concise 3-capability strip */}
            <div
              id="workflow"
              className="mt-10 pt-7 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-6"
            >
              <div>
                <FileSpreadsheet className="w-4 h-4 text-sky-300 mb-2" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-white mb-1">Live Google Sheet</h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Reach your full ledger online anywhere with live row formulas and Reps tab.
                </p>
              </div>
              <div>
                <Printer className="w-4 h-4 text-purple-300 mb-2" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-white mb-1">Instant Receipts</h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Crisp white-and-black Thermal 80mm or A5 receipt with auto numbering.
                </p>
              </div>
              <div>
                <BarChart3 className="w-4 h-4 text-orange-300 mb-2" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-white mb-1">Rep Cash Reports</h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Daily trends, payment splits, and Cash minus Deposit totals per rep.
                </p>
              </div>
            </div>
          </div>

          {/* Right column: honest structural blueprint of columns and formulas (no fake data) */}
          <div className="lg:col-span-6 flex">
            <div
              id="schema"
              className="w-full bg-[#1c1f24] border border-zinc-700 rounded-xl p-6 lg:p-8 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-700 mb-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Connected Sheet Blueprint
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Maps directly to your End of Day workbook
                    </p>
                  </div>
                  <span className="text-xs font-mono text-sky-300 whitespace-nowrap">
                    A1:P1
                  </span>
                </div>

                <div className="divide-y divide-zinc-800">
                  {COLUMN_SCHEMA.map((item) => (
                    <div
                      key={item.col}
                      className="py-2 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`min-w-8 text-center font-mono text-xs font-semibold ${item.color} bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 shrink-0`}>
                          {item.col}
                        </span>
                        <span className="font-medium text-zinc-100 truncate">{item.label}</span>
                      </div>
                      <span className="text-xs text-zinc-400 whitespace-nowrap shrink-0">
                        {item.group}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div id="formulas" className="mt-5 pt-4 border-t border-zinc-700 space-y-3">
                <div className="flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-purple-300 mb-0.5">
                      Receipt Total
                    </p>
                    <p className="font-mono text-xs sm:text-sm font-medium text-white tabular-nums">
                      Cash + Visa + Installment = Order Value
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-purple-300 bg-purple-950/60 border border-purple-400/40 rounded px-2 py-0.5 shrink-0">
                    J
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-red-300 mb-0.5">
                      Rep Collection
                    </p>
                    <p className="font-mono text-xs sm:text-sm font-medium text-cyan-300 tabular-nums">
                      Cash − Deposit = Actual Cash
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-red-300 bg-red-950/60 border border-red-400/40 rounded px-2 py-0.5 shrink-0">
                    K
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-zinc-800 bg-[#181b20]">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-400">
          <span>K-Electronics EOD</span>
          <span>End of Day Ledger · Powered by Google Sheets</span>
        </div>
      </footer>
    </div>
  );
}
