import { requestError } from './requestError';
import { useEffect, useReducer, useRef, useState, type ComponentType } from 'react';
import { authBackLabel, authNavigation, initialAuthNavigation, type PublicAuthPage } from './authNavigation';
import { authRequest, readUser, type AuthUser } from './auth';
import Login from './Login';
import Signup from './Signup';
import ConnectBank from './ConnectBank';
import ChoosePlan from './ChoosePlan';
import AccountRecovery from './AccountRecovery';
import Landing from './Landing';
import './AuthGate.css';

export default function AuthGate({ component: Component }: { component: ComponentType<{
  user: AuthUser; logout: () => Promise<void>; onAccountDeleted: (message: string) => void;
  onSessionEnded: (message: string) => void; onPasswordChanged: () => void;
}> }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState(() => {
    switch (window.location.hash) {
      case '#google-email-conflict':
        return 'An account already exists with this email. Please log in using your password.';
      case '#google-error':
        return 'Google authentication failed. Please try again.';
      case '#google-rate-limited':
        return 'Too many Google sign-in attempts. Please try again in 15 minutes.';
      default:
        return '';
    }
  })
  const [link] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const [flow, setFlow] = useState<'forgot'|'verify'|'reset'|null>(()=>link.has('verify')?'verify':link.has('reset')?'reset':null);
  const [navigation, navigate] = useReducer(authNavigation, window.location.hash, initialAuthNavigation);
  const { screen, history } = navigation;
  const [notice, setNotice] = useState('');
  const [animatePublicPage, setAnimatePublicPage] = useState(false);
  const authVersion = useRef(0);

  function navigatePublicPage(next: PublicAuthPage) {
    setAnimatePublicPage(true);
    navigate({ type: 'navigate', screen: next });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function goBackPublicPage() {
    setAnimatePublicPage(true);
    navigate({ type: 'back' });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null,'',window.location.pathname + window.location.search);
    let active = true;
    async function restore() {
      const version = authVersion.current;
      try {
        const response = await authRequest('me');
        if (response.status === 401) { if (active && version === authVersion.current) setUser(null); return; }
        const restored = await readUser(response);
        if (active && version === authVersion.current) setUser(restored);
      } catch (cause) {
        if (active && version === authVersion.current) setError(requestError(cause, 'Unable to check your sign-in session.'));
      } finally { if (active) setChecking(false); }
    }
    void restore();
    const interval = window.setInterval(() => void restore(), 60_000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);

  async function logout() {
    const response = await authRequest('logout', {});
    if (!response.ok) throw new Error('Unable to log out. Please try again.');
    // Keep this login form blank after an explicit logout, including on refresh.
    window.history.replaceState({ ...window.history.state, finClearSignedOut: true }, '');
    authVersion.current++;
    setUser(null);
    setError('');
    setNotice('');
    navigate({ type: 'reset', screen: 'login' });
  }
  async function refresh() {
    const response = await authRequest('me');
    authVersion.current++;
    if (response.status===401) { setUser(null); return; }
    setUser(await readUser(response));
  }
  function closeFlow() { setFlow(null); navigate({ type: 'replace', screen: 'login' }); void refresh().catch(e=>setError(e.message)); }
  const publicPageClass = `auth-screen${animatePublicPage ? ' auth-screen-animated' : ''}`;
  if (checking) return <main className="login-page" role="status">Checking your login…</main>;
  if (flow) return <AccountRecovery key={flow} mode={flow} token={link.get(flow)||undefined} onBack={closeFlow} onVerified={refresh} logout={logout} />;
  if (user && !user.emailVerified) return <AccountRecovery mode='pending' user={user} onBack={closeFlow} onVerified={refresh} logout={logout} />;
  if (user && (screen === 'plan' || user.planSelected === false)) return <div className="auth-screen auth-screen-animated" key="plan"><ChoosePlan user={user} onLogout={logout} onContinue={nextUser => {
    authVersion.current++;
    setUser(nextUser);
    navigate({ type: 'reset', screen: 'connect' });
  }} /></div>;
  if (user && screen === 'connect') return <div className="auth-screen auth-screen-animated" key="connect"><ConnectBank onBack={() => navigate({ type: 'reset', screen: 'plan' })} onContinue={() => navigate({ type: 'reset', screen: 'login' })} /></div>;
  if (!user && screen === 'home') return <div className={publicPageClass} key="home"><Landing onLogin={() => navigatePublicPage('login')} onSignup={() => navigatePublicPage('signup')} /></div>;
  if (!user && screen === 'signup') return <div className={publicPageClass} key="signup"><Signup
    onBack={goBackPublicPage} backLabel={`← ${authBackLabel(history)}`}
    onLogin={() => navigatePublicPage('login')} onSubmit={async credentials => {
    const nextUser = await readUser(await authRequest('signup', credentials));
    authVersion.current++;
    setUser(nextUser);
    setNotice('');
    navigate({ type: 'reset', screen: 'plan' });
  }} onHome={() => navigatePublicPage('home')} /></div>;
  if (!user) return <div className={publicPageClass} key="login"><Login onHome={() => navigatePublicPage('home')} onBack={goBackPublicPage} backLabel={authBackLabel(history)} afterLogout={window.history.state?.finClearSignedOut === true} initialNotice={notice} onForgotPassword={()=>setFlow('forgot')} onCreateAccount={() => navigatePublicPage('signup')} onSubmit={async credentials => {
    const nextUser = await readUser(await authRequest('login', credentials));
    authVersion.current++;
    setUser(nextUser);
    setNotice('');
  }} initialError={error} /></div>;
  function endSession(message: string) {
    authVersion.current++;
    setUser(null);
    setError('');
    setNotice(message);
    navigate({ type: 'reset', screen: 'login' });
  }
  return <Component key={user.id} user={user} logout={logout} onAccountDeleted={endSession} onSessionEnded={endSession}
    onPasswordChanged={() => { authVersion.current++; }} />;
}
