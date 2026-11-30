import { requestError } from './requestError';
import { useState, type FormEvent } from 'react';
import '@fontsource-variable/inter';
import AuthBrand from './AuthBrand';
import google from './assets/auth/google.svg';
import './Login.css';
import { startGoogle } from './auth';
import { useAuthTheme } from './useAuthTheme';

export default function Login({ onSubmit, onCreateAccount, onForgotPassword, onHome, onBack, backLabel = 'Back to home', afterLogout = false, initialError = '', initialNotice = '' }: {
  onSubmit: (credentials: { email: string; password: string }) => Promise<void>;
  afterLogout?: boolean;
  initialError?: string;
  initialNotice?: string;
  onCreateAccount?: () => void;
  onForgotPassword: () => void;
  onHome?: () => void;
  onBack?: () => void;
  backLabel?: string;
}) {
  const theme = useAuthTheme();
  // Some password managers ignore autocomplete="off" on editable login fields.
  const [credentialsEditable, setCredentialsEditable] = useState(!afterLogout);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState(initialNotice);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    // Read the actual fields so browser autofill works without React change events.
    const values = new FormData(form);
    const email = String(values.get('email') || '');
    const password = String(values.get('password') || '');
    // A still-unfocused, read-only field doesn't participate in native required validation.
    if (!email || !password) {
      const missing = form.elements.namedItem(!email ? 'email' : 'password') as HTMLInputElement;
      missing.focus();
      requestAnimationFrame(() => missing.reportValidity());
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onSubmit({ email, password });
      (form.elements.namedItem('password') as HTMLInputElement).value = '';
    } catch (cause) {
      setError(requestError(cause, 'Unable to log in.'));
    } finally { setBusy(false); }
  }

  return (
    <main className="login-page login-signin" data-theme={theme}>
      <AuthBrand onHome={onHome} />
      <div className="login-back-row">
        <button type="button" className="login-link login-home-back" onClick={onBack ?? onHome} disabled={busy}>
          <span className="login-back-label"><span aria-hidden="true">←</span><span>{backLabel}</span></span>
        </button>
      </div>
      <div className="login-layout">
        <section className="login-welcome" aria-labelledby="login-heading">
          <span className="login-badge">WELCOME BACK</span>
          <div><h1 id="login-heading">Log in to your plan.</h1><p>Pick up where you left off.</p></div>
        </section>
        <form className="login-form" onSubmit={submit} aria-label="Log in" aria-busy={busy} autoComplete={credentialsEditable ? 'on' : 'off'}>
          <div className="login-credentials">
            <label htmlFor="login-email">Email
              <input id="login-email" name="email" type="email" autoComplete="username" placeholder="you@example.com" required maxLength={254}
                readOnly={!credentialsEditable} onFocus={() => setCredentialsEditable(true)}
                disabled={busy} />
            </label>
            <label htmlFor="login-password">Password
              <input id="login-password" name="password" type="password" autoComplete="current-password" placeholder="••••••••••••" required maxLength={1024}
                readOnly={!credentialsEditable} onFocus={() => setCredentialsEditable(true)}
                disabled={busy} />
            </label>
            <button className="login-link login-recovery" type="button" onClick={onForgotPassword}>Forgot password?</button>
          </div>
          <div className="login-actions">
            <button className="login-submit" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
            <div className="login-signup">New to FinClear? <button className="login-link" type="button" onClick={onCreateAccount || (() => setNotice('Account creation is not available yet. Please log in with an existing account.'))}>Create an account</button></div>
            <button className="login-google" type="button" disabled={busy} onClick={() => { setError(''); void startGoogle('login').catch(e => setError(e.message)); }}>
              <span className="login-google-icon"><img src={google} alt="" /></span>Continue with Google
            </button>
          </div>
          {error && <p className="login-error" role="alert">{error}</p>}
          {notice && <p className="login-notice" role="status">{notice}</p>}
        </form>
      </div>
    </main>
  );
}
