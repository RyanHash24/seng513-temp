import type { ReactNode } from 'react';
import budgetIcon from './assets/navigation/budget-empty.svg';
import BudgetLoadError from './BudgetLoadError';
import './Budgets.css';

export default function BudgetEmptyState({ onCreatePlan, loadError, onRetry, loading = false, completed = false, actions, children }: {
  children?: ReactNode; actions?: ReactNode; completed?: boolean; onCreatePlan: () => void; loadError?: string; onRetry?: () => void; loading?: boolean;
}) {
  return <div className="budgets-page budget-empty-page">
    <header className={`budget-empty-heading${actions ? ' budget-empty-heading-actions' : ''}`}>
      <div><h1>Your monthly budget</h1>
      <p>{completed ? 'Your previous period has ended. Start a new plan or schedule one for later.' : 'A fresh start for your month.'}</p></div>
      {actions}
    </header>
    <section className="budget-panel budget-empty-card" aria-labelledby="budget-empty-title">
      <span className="budget-empty-icon"><img src={budgetIcon} alt="" /></span>
      <div className="budget-empty-message">
        <h2 id="budget-empty-title">{completed ? 'No active budget' : 'No budget set yet'}</h2>
        <p>Choose your accounts, set a spending limit and allocate it to categories.</p>
      </div>
      <div className="budget-empty-action">
        <button type="button" className="budget-report-button budget-empty-create" onClick={onCreatePlan}>Create your monthly plan</button>
        <p>You can adjust your categories and amounts anytime.</p>
      </div>
    </section>
    {children}
    <footer className="budget-empty-footer">
      <span>Choose accounts</span><span aria-hidden="true">·</span>
      <span>Set a spending limit</span><span aria-hidden="true">·</span>
      <span>Allocate to categories</span>
    </footer>
    {loadError && onRetry && <BudgetLoadError error={loadError} onRetry={onRetry} loading={loading} />}
  </div>;
}
