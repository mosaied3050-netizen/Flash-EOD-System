import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
} from 'lucide-react';

interface RepLoginGateProps {
  hasRepsTab: boolean;
  isLoadingReps: boolean;
  spreadsheetUrl: string;
  onVerifyLogin: (username: string, password: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  onCreateRepsTab: () => void;
}

const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;

export function RepLoginGate({
  hasRepsTab,
  isLoadingReps,
  spreadsheetUrl,
  onVerifyLogin,
  onCreateRepsTab,
}: RepLoginGateProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  useEffect(() => {
    if (!cooldownUntil) {
      setRemainingSeconds(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left === 0) {
        setCooldownUntil(null);
        setFailedAttempts(0);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const isLockedOut = remainingSeconds > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut || isChecking) return;

    const userTrimmed = username.trim();
    const passTrimmed = password.trim();
    if (!userTrimmed || !passTrimmed) {
      setError('Enter both your username and password.');
      return;
    }

    setError(null);
    setIsChecking(true);
    try {
      const result = await onVerifyLogin(userTrimmed, passTrimmed);
      if (result.ok) {
        setUsername('');
        setPassword('');
        setFailedAttempts(0);
        setCooldownUntil(null);
      } else {
        const nextCount = failedAttempts + 1;
        setPassword('');
        if (nextCount >= MAX_FAILED_ATTEMPTS) {
          setCooldownUntil(Date.now() + COOLDOWN_SECONDS * 1000);
          setFailedAttempts(nextCount);
          setError(`Too many failed attempts. Try again in ${COOLDOWN_SECONDS} seconds.`);
        } else {
          setFailedAttempts(nextCount);
          setError(result.message);
        }
      }
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8 sm:py-14">
      <div className="bg-[#1c1f24] border border-cyan-400/50 rounded-xl p-6 sm:p-7 shadow-2xl space-y-6">
        <div className="flex items-start gap-3 pb-4 border-b border-zinc-800">
          <div className="p-2.5 rounded-lg bg-cyan-950/70 border border-cyan-400/40 text-cyan-300 shrink-0">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Rep Sign In</h2>
            <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
              Sign in with your <span className="font-mono text-zinc-200">Username</span> and{' '}
              <span className="font-mono text-zinc-200">Password</span> from the{' '}
              <span className="font-mono text-orange-300">Reps</span> sheet to open the entry form.
            </p>
          </div>
        </div>

        {!hasRepsTab && !isLoadingReps && (
          <div className="p-3.5 rounded-lg border border-orange-400/50 bg-orange-950/30 text-xs text-orange-200 space-y-2.5">
            <p>
              No <span className="font-mono font-semibold">Reps</span> tab was found in this workbook yet.
            </p>
            <button
              type="button"
              onClick={onCreateRepsTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Reps Tab
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-lg border border-red-400/60 bg-red-950/50 text-red-200 text-xs"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
            <span>
              {isLockedOut
                ? `Too many failed attempts. Try again in ${remainingSeconds}s.`
                : error}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="rep-login-username"
              className="block text-xs font-medium text-orange-200 mb-1.5"
            >
              Username
            </label>
            <input
              id="rep-login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isChecking || isLockedOut}
              placeholder="Enter your rep username"
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-600 rounded-lg bg-[#14171c] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="rep-login-password"
              className="block text-xs font-medium text-orange-200 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="rep-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isChecking || isLockedOut}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 pr-10 text-sm border border-zinc-600 rounded-lg bg-[#14171c] text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="p-1.5 text-zinc-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isChecking || isLockedOut}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300 transition-colors disabled:opacity-55"
          >
            {isChecking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying...
              </>
            ) : isLockedOut ? (
              `Locked (${remainingSeconds}s)`
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Unlock Entry Form
              </>
            )}
          </button>
        </form>

        <p className="pt-3 border-t border-zinc-800 text-[11px] text-zinc-400 leading-relaxed">
          Credentials are verified live against Column A (Username) and Column C (Password) of the{' '}
          <a
            href={spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 text-cyan-300 hover:underline font-medium"
          >
            Reps tab
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
          . Accounts with an empty password cannot sign in.
        </p>
      </div>
    </div>
  );
}
