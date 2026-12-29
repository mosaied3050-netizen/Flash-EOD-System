import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Keep access token strictly in memory — never persist to localStorage or sessionStorage
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  if (isSigningIn) {
    return null;
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Sheets access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export function getAuthErrorMessage(err: unknown): string {
  const code = typeof (err as { code?: unknown })?.code === 'string'
    ? (err as { code: string }).code
    : '';
  const rawMessage = err instanceof Error ? err.message : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in pop-up. Allow pop-ups for this site or open the app directly in its own browser tab, then try again.';
    case 'auth/popup-closed-by-user':
      return 'The Google sign-in window was closed before finishing. Click "Sign in with Google" to try again.';
    case 'auth/cancelled-popup-request':
      return 'A sign-in pop-up is already open or was replaced by another click. Please try clicking once and completing sign-in.';
    case 'auth/unauthorized-domain':
      return `Sign-in is not authorized for "${host || 'this domain'}" yet. Add this domain to Firebase Authentication → Settings → Authorized domains.`;
    case 'auth/network-request-failed':
      return 'Network error while reaching Google Sign-In. Check your internet connection or extensions blocking Google auth and try again.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled for this Firebase project yet. Enable the Google provider in Firebase Authentication.';
    case 'auth/user-disabled':
      return 'This Google account has been disabled for this app.';
    default:
      if (rawMessage) {
        return code ? `Sign-in failed (${code}): ${rawMessage}` : `Sign-in failed: ${rawMessage}`;
      }
      return 'Sign-in could not complete. Please allow pop-ups and try again.';
  }
}

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearCachedToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};
