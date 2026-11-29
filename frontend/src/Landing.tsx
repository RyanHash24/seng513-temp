import '@fontsource-variable/inter';
import AuthBrand from './AuthBrand';
import { useAuthTheme } from './useAuthTheme';
import './Login.css';
import './Landing.css';

export default function Landing({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const theme = useAuthTheme();
  const month = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric' }).format(new Date());
  return <main className="landing-page" data-theme={theme}>
    <header className="landing-header">
      <AuthBrand />
      <div className="landing-login"><span>Already have an account?</span><button type="button" onClick={onLogin}>Log in</button></div>
    </header>
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="landing-intro">
        <span className="landing-tag">A LITTLE MORE CLARITY</span>
        <h1 id="landing-title">Your money,<br />making sense.</h1>
        <p className="landing-subtitle">See where it goes. Plan what comes next.</p>
        <p className="landing-description">Build better habits, one day at a time.</p>
        <button type="button" className="landing-create" onClick={onSignup}><span aria-hidden="true">→</span>Create an account</button>
        <p className="landing-encouragement"><span className="landing-sprout" aria-hidden="true"><i /><i /></span>Clarity starts with a small step.</p>
      </div>
      <section className="landing-preview" aria-labelledby="landing-preview-title">
        <header><h2 id="landing-preview-title">Your month at a glance</h2><span className="landing-tag">SAMPLE DATA</span></header>
        <div className="landing-budget">
          <div className="landing-budget-heading"><span>MONTHLY BUDGET REMAINING</span><span>{month}</span></div>
          <strong className="landing-remaining">$1,560</strong>
          <p>left in your monthly budget</p>
          <div className="landing-track" role="progressbar" aria-label="Sample budget spent" aria-valuemin={0} aria-valuemax={3600} aria-valuenow={2040}><span /></div>
          <div className="landing-budget-totals"><span>$2,040 spent</span><span>$3,600 planned</span></div>
        </div>
        <dl className="landing-finances">
          <div><dt>Monthly income</dt><dd>$4,200</dd></div>
          <div><dt>Spending plan</dt><dd>$3,600</dd></div>
          <div><dt>Reserved for saving</dt><dd>$600</dd></div>
        </dl>
        <p className="landing-example-note">Example data · CAD · Budget allowance, not your bank balance.</p>
      </section>
    </section>
    <footer className="landing-footer"><span>A clearer view of your everyday money.</span><span>FinClear · Made for clarity</span></footer>
  </main>;
}
