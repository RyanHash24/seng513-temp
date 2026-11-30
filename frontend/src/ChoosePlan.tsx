import { useState, type FormEvent } from 'react';
import AuthBrand from './AuthBrand';
import { authRequest, readUser, type AuthUser } from './auth';
import { requestError } from './requestError';
import { useAuthTheme } from './useAuthTheme';
import { demoPricing } from './planPresentation';
import './Signup.css';
import './ChoosePlan.css';

export default function ChoosePlan({ user, onContinue, onLogout }: {
  user: AuthUser; onContinue: (user: AuthUser) => void; onLogout: () => Promise<void>;
}) {
  const theme = useAuthTheme();
  const [choice, setChoice] = useState<'free' | 'trial' | 'premium'>(user.planSelected ? user.role : 'free');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const next = user.planSelected && choice === user.role ? user
        : await readUser(await authRequest('onboarding-plan', { userId: user.id, role: choice }));
      onContinue(next);
    } catch (cause) { setError(requestError(cause, 'Unable to save your plan choice.')); }
    finally { setBusy(false); }
  }
  const trialDescription = user.trialEndsAt && user.trialAvailable
    ? `Use your remaining trial until ${new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium' }).format(new Date(user.trialEndsAt))}.`
    : user.trialAvailable === false ? 'Your trial has already ended.' : `Try Premium features for ${user.trialDays ?? 14} days. No payment details required.`;
  const features = ['Linked bank accounts', 'Budget categories', 'Overview & Activity', 'Monthly reports', 'PDF downloads', 'Business account budgets'];
  const tiers = [
    { id: 'free' as const, name: 'Free', tag: 'The essentials', price: '$0', term: 'CAD / month',
      description: 'Start with a simple spending plan.', note: 'No expiry. Stay on Free for as long as you like.',
      values: ['1 account', '3 categories', 'Included', 'Locked', 'Locked', 'Not included'], disabled: false, action: 'Choose Free' },
    { id: 'trial' as const, name: 'Free trial', tag: 'Try the full experience', price: '$0',
      term: user.trialEndsAt ? 'for your remaining trial' : `for ${user.trialDays ?? 14} days`,
      description: trialDescription, note: 'Returns to Free when your trial ends. No automatic charge.',
      values: ['Unlimited', 'Unlimited', 'Included', 'Included', 'Included', 'Included'], disabled: user.trialAvailable === false,
      action: user.trialAvailable === false ? 'Trial ended' : user.trialEndsAt ? 'Resume free trial' : 'Start free trial' },
    { id: 'premium' as const, name: 'Premium', tag: 'Full access', price: `$${(demoPricing.monthlyCents / 100).toFixed(2)}`, term: 'CAD / month',
      description: 'More accounts. More insight into your money.',
      note: user.sandboxPlanChanges ? 'Demo access. No payment is collected.' : 'Checkout is not available yet.',
      values: ['Unlimited', 'Unlimited', 'Included', 'Included', 'Included', 'Included'], disabled: !user.sandboxPlanChanges, action: user.sandboxPlanChanges ? 'Choose Premium' : 'Coming soon' },
  ];
  const selectedTier = tiers.find(tier => tier.id === choice)!;
  return <main className="login-page plan-choice-page" data-theme={theme}>
    <header className="plan-choice-header">
      <AuthBrand />
      <div className="plan-choice-progress">
        <span>Step 2 of 3</span>
        <div className="signup-progress" role="progressbar" aria-label="Account setup" aria-valuenow={2} aria-valuemin={0} aria-valuemax={3}><span /><span /><span /></div>
      </div>
      <button type="button" className="login-link plan-choice-logout" disabled={busy} onClick={() => { void onLogout().catch(cause => setError(requestError(cause, 'Unable to sign out.'))); }}>Log out</button>
    </header>
    <section className="plan-choice-intro" aria-labelledby="choose-plan-heading"><h1 id="choose-plan-heading">Choose your plan</h1><p>Compare your options. Start with what fits you today.</p></section>
    <form className="plan-choice-form" onSubmit={submit} aria-label="Choose your plan" aria-busy={busy}>
      <fieldset className="plan-choice-options" disabled={busy}><legend className="plan-choice-sr">Compare plans</legend>
        {tiers.map(tier => <section key={tier.id} className={`plan-tier${choice === tier.id ? ' is-selected' : ''}${tier.disabled ? ' is-unavailable' : ''}`} aria-labelledby={`tier-title-${tier.id}`}>
          <header><span className="plan-tier-tag">{tier.tag}</span><h2 id={`tier-title-${tier.id}`}>{tier.name}</h2>
            <p className="plan-tier-price"><strong>{tier.price}</strong><span>{tier.term}</span></p>
            <p className="plan-tier-description">{tier.description}</p>
          </header>
          <div className="plan-tier-selection"><button type="button" aria-pressed={choice === tier.id} aria-label={tier.disabled ? tier.action : `Choose ${tier.name}`} className="plan-tier-select" disabled={tier.disabled || busy} onClick={() => { setChoice(tier.id); setError(''); }}>{choice === tier.id ? <><span aria-hidden="true">✓ </span>Selected</> : tier.action}</button></div>
          <dl className="plan-tier-features">{features.map((feature, index) => <div key={feature}><dt>{feature}</dt><dd className={tier.values[index] === 'Included' ? 'is-included' : tier.values[index] === 'Locked' || tier.values[index] === 'Not included' ? 'is-excluded' : ''}>{tier.values[index] === 'Included' && <span aria-hidden="true">✓ </span>}{tier.values[index]}</dd></div>)}</dl>
          <div className="plan-tier-bottom"><p>{tier.note}</p></div>
        </section>)}
      </fieldset>
      {error && <p className="login-error" role="alert">{error}</p>}
      <footer className="plan-choice-footer"><div role="status"><strong>{selectedTier.name} selected</strong><p>You can manage your plan in Settings.</p></div><button className="plan-choice-continue" type="submit" disabled={busy || selectedTier.disabled}>{busy ? 'Saving your choice…' : 'Continue to bank connection'}<span aria-hidden="true"> →</span></button></footer>
    </form>
  </main>;
}
