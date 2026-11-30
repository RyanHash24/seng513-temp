import { requestError } from './requestError';

export type AuthUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: 'free' | 'trial' | 'premium';
  trialEndsAt: string | null;
  premiumEndsAt: string | null;
  emailVerified: boolean;
  planSelected?: boolean;
  trialAvailable?: boolean;
  trialDays?: number;
  verificationDelivery?: 'inbox' | 'development' | 'unavailable';
  verificationSent?: boolean;
  sandboxPlanChanges?: boolean;
  permissions: { maxBudgetCategories: number | null; maxSavingsGoals: number | null; maxBankAccounts: number | null; monthlyReports: boolean; businessAccounts: boolean };
};

export type SignupCredentials = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
};

const authActions: Record<string, string> = {
  login: 'Unable to log in.', signup: 'Unable to confirm your account was created.',
  me: 'Unable to check your sign-in session.', logout: 'Unable to sign out.',
  'forgot-password': 'Unable to request a password-reset email.',
  'reset-password': 'Unable to confirm your password was reset.',
  'verify-email': 'Unable to verify your email.',
  'resend-verification': 'Unable to request a verification email.',
  'sandbox-plan': 'Unable to change your subscription plan.',
  'onboarding-plan': 'Unable to save your plan choice.',
};

export async function authRequest(path: string, body?: Record<string, unknown>, action = authActions[path] || 'Unable to complete your account request.') {
  try {
    return await fetch(`/api/auth/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    throw new Error(requestError(cause, path === 'google/start' ? body?.mode === 'signup' ? 'Unable to start Google signup.' : 'Unable to start Google sign-in.' : action), { cause });
  }
}

export async function readUser(response: Response): Promise<AuthUser> {
  const data = await response.json().catch(() => ({ error: 'Sign-in is temporarily unavailable. Please try again.' }));
  if (!response.ok) throw new Error(data.error || 'Unable to sign in. Please try again.');
  if (!data.user || typeof data.user.id !== 'string' || typeof data.user.firstName !== 'string' ||
      !['free', 'trial', 'premium'].includes(data.user.role)) throw new Error('Unexpected authentication response.');
  return data.user;
}

export async function checkedRequest(path: string, body?: Record<string, unknown>) {
  const response = await authRequest(path, body);
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Request failed. Please try again.');
  }
  return response;
}
export async function startGoogle(mode: 'login' | 'signup', acceptedTerms = false) {
  const response = await checkedRequest('google/start', { mode, acceptedTerms });
  const { url } = await response.json();
  window.location.assign(url);
}
