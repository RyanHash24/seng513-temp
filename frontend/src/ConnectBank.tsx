import { useState } from 'react';
import AuthBrand from './AuthBrand';
import AuthPolicy from './AuthPolicy';
import PlaidConnectButton from './PlaidConnectButton';
import './Signup.css';
import { useAuthTheme } from './useAuthTheme';

const benefits = [
  ['Choose the accounts you share', 'Select your bank and the accounts you want to link.'],
  ['Bring your activity into your budget', 'See balances and transactions together in FinClear.'],
  ['Keep control of your connection', 'Manage linked accounts and access in Settings.'],
];

export default function ConnectBank({ onContinue, onBack = onContinue }: { onContinue: () => void; onBack?: () => void }) {
  const theme = useAuthTheme();
  const [notice, setNotice] = useState('');
  const [policy, setPolicy] = useState<'privacy' | 'terms' | null>(null);
  if (policy) return <AuthPolicy policy={policy} theme={theme} onBack={() => setPolicy(null)} />;
  return <main className="login-page onboarding-page" data-theme={theme}>
    <header className="onboarding-header">
      <AuthBrand /><span className="onboarding-caption">Create your account</span>
      <h1 className="onboarding-mobile-title">Connect your bank</h1>
    </header>
    <div className="onboarding-layout">
      <section className="signup-introduction" aria-labelledby="connect-heading">
        <div className="signup-progress-heading"><button className="login-link" onClick={onBack}>← Back to plans</button><span>Step 3 of 3</span></div>
        <div className="signup-progress" role="progressbar" aria-label="Account setup" aria-valuenow={3} aria-valuemin={0} aria-valuemax={3}><span /><span /><span /></div>
        <h1 id="connect-heading">Connect your bank</h1>
        <p>Bring your balances and transactions together so your budget starts with a clearer picture.</p>
        <div className="onboarding-benefits">{benefits.map(([heading, text], index) => <div key={heading}><span>{index + 1}</span><div><strong>{heading}</strong><p>{text}</p></div></div>)}</div>
      </section>
      <section className="onboarding-choices" aria-label="Connection options">
        <div className="onboarding-card recommended">
          <div className="onboarding-recommendation">Plaid<span>Recommended</span></div>
          <h2>Connect with Plaid</h2><p>Automatically bring bank balances and transactions into FinClear.</p>
          <div className="onboarding-guidance">You choose which accounts to share.<p>Review access before completing the connection.</p></div>
          <PlaidConnectButton className="onboarding-primary" onConnected={onContinue} />
        </div>
        <div className="onboarding-card"><h3>Prefer to add an account yourself?</h3><p>Track cash or an account you want to update manually.</p><button className="onboarding-secondary" onClick={() => setNotice('Manual account setup is not available yet. You can skip this step for now.')}>Add an account manually</button></div>
        <button className="login-link onboarding-skip" onClick={onContinue}>Skip for now</button><p>You can connect an account later in Settings.</p>
        {notice && <p className="login-notice" role="status">{notice}</p>}
      </section>
    </div>
    <footer><p>By continuing you agree to the Terms and Privacy Policy.</p><div className="signup-legal"><button className="login-link" onClick={() => setPolicy('privacy')}>Privacy Policy</button><button className="login-link" onClick={() => setPolicy('terms')}>Terms of Service</button></div></footer>
  </main>;
}
