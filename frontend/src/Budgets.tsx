import { useState, type FormEvent } from "react";
import "./Budgets.css";

type Budget = {
  id: number;
  category: string;
  limit: number;
  spent: number;
};

type DraftBudget = Omit<Budget, "limit"> & { limit: string };

const initialBudgets: Budget[] = [
  { id: 1, category: "Groceries", limit: 500, spent: 320 },
  { id: 2, category: "Entertainment", limit: 200, spent: 150 },
  { id: 3, category: "Transportation", limit: 300, spent: 90 },
  { id: 4, category: "Shopping", limit: 250, spent: 230 },
];

const month = "November 2026";
const reportApiUrl = "http://localhost:7070/api/reports/monthly";
const currency = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
});
const money = (amount: number) => currency.format(amount);

const styles = `
  .budget-screen-heading,
  .budget-screen-toolbar,
  .budget-screen-category summary,
  .budget-screen-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .budget-screen-heading { margin-bottom: 24px; }
  .budget-screen-heading .budgets-subtitle { margin-bottom: 0; }
  .budget-screen-toolbar { flex-wrap: wrap; }
  .budget-screen-toolbar .budget-report-button { margin: 0; }

  .budget-screen-month {
    padding: 10px 14px;
    font-size: 13px;
    white-space: nowrap;
  }

  .budget-screen-columns {
    display: grid;
    grid-template-columns: minmax(0, 7fr) minmax(220px, 3fr);
    align-items: start;
    gap: 24px;
  }

  .budget-screen-side { display: grid; gap: 16px; }
  .budget-screen-side .budget-report { margin-top: 0; }
  .budget-screen-side .budget-report-button { width: 100%; }
  .budget-screen-highlight { background: #163d2a; }

  .budget-screen-note {
    color: var(--budget-muted);
    font-size: 14px;
    line-height: 1.5;
  }

  .budgets-page .budget-screen-note { margin-top: 8px; }
  .budget-screen-category { padding: 12px 0; }
  .budget-screen-category + .budget-screen-category {
    border-top: 1px solid var(--budget-border);
  }

  .budget-screen-category summary {
    min-height: 36px;
    cursor: pointer;
    list-style: none;
    font-size: 14px;
  }

  .budget-screen-category summary::-webkit-details-marker {
    display: none;
  }

  .budget-screen-category summary:focus-visible {
    outline: 2px solid var(--budget-green);
    outline-offset: 3px;
  }

  .budget-screen-category summary span:first-child { overflow-wrap: anywhere; }
  .budget-screen-category summary span:last-child { white-space: nowrap; }
  .budget-screen-category .budget-progress { margin-top: 4px; }

  .budget-screen-table-wrap { overflow-x: auto; }
  .budget-screen-table {
    width: 100%;
    min-width: 490px;
    border-collapse: collapse;
    font-size: 14px;
  }

  .budget-screen-table th,
  .budget-screen-table td {
    padding: 10px 8px;
    border-bottom: 1px solid var(--budget-border);
    text-align: left;
  }

  .budget-screen-table thead th {
    background: var(--budget-background);
    color: var(--budget-muted);
    font-size: 12px;
  }

  .budget-screen-table tbody th { overflow-wrap: anywhere; }
  .budget-screen-table td { white-space: nowrap; }
  .budget-screen-table input { width: 105px; }

  .budget-screen-table input {
    padding: 8px;
    border: 1px solid var(--budget-border);
    border-radius: 8px;
    background: var(--budget-background);
    color: var(--budget-text);
    font: inherit;
  }

  .budget-screen-table input:focus-visible {
    outline: 2px solid var(--budget-green);
    outline-offset: 2px;
  }

  .budget-screen-add { margin-top: 24px; }
  .budget-screen-footer { margin-top: 24px; flex-wrap: wrap; }
  .budget-screen-footer .budget-report-button { margin: 0; }

  .budget-screen-balance {
    display: block;
    margin-top: 8px;
    font-size: 32px;
    overflow-wrap: anywhere;
  }

  .budget-screen-figures { margin: 16px 0 0; }
  .budget-screen-figures div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    font-size: 14px;
  }

  .budget-screen-figures dt { color: var(--budget-muted); }
  .budget-screen-figures dd { margin: 0; white-space: nowrap; }

  @media (max-width: 900px) {
    .budget-screen-columns { grid-template-columns: minmax(0, 1fr); }
  }

  @media (max-width: 700px) {
    .budget-screen-heading { align-items: stretch; flex-direction: column; }
  }
`;

function Budgets() {
  const [budgets, setBudgets] = useState(initialBudgets);
  const [draft, setDraft] = useState<DraftBudget[] | null>(null);
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState("");
  const [planError, setPlanError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  const totalBudget = budgets.reduce((sum, budget) => sum + budget.limit, 0);
  const totalSpent = budgets.reduce((sum, budget) => sum + budget.spent, 0);
  const progress = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  function openEditor() {
    setDraft(budgets.map((budget) => ({ ...budget, limit: String(budget.limit) })));
    setCategory("");
    setLimit("");
    setPlanError("");
  }

  function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = category.trim();
    const amount = Number(limit);
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      setPlanError("Enter a category name and a positive limit.");
      return;
    }

    setDraft((previous) => {
      if (!previous) return previous;
      const id = previous.reduce((max, budget) => Math.max(max, budget.id), 0) + 1;
      return [...previous, { id, category: name, limit, spent: 0 }];
    });
    setCategory("");
    setLimit("");
    setPlanError("");
  }

  function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;

    const updated = draft.map((budget) => ({
      ...budget,
      limit: Number(budget.limit),
    }));

    if (updated.some((budget) => !Number.isFinite(budget.limit) || budget.limit <= 0)) {
      setPlanError("Enter a positive limit for every category.");
      return;
    }

    setBudgets(updated);
    setDraft(null);
  }

  async function downloadMonthlyReport() {
    if (downloading) return;

    setDownloading(true);
    setDownloadError("");
    let reportTab: Window | null = null;

    try {
      reportTab = window.open("", "_blank");
      if (reportTab) reportTab.opener = null;

      const response = await fetch(reportApiUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`Report request failed (${response.status}).`);
      }

      const data: unknown = await response.json();
      if (
        typeof data !== "object" ||
        data === null ||
        !("url" in data) ||
        typeof data.url !== "string"
      ) {
        throw new Error("Invalid report URL response.");
      }

      const reportUrl = new URL(data.url);
      if (reportUrl.protocol !== "https:") {
        throw new Error("Report URL must use HTTPS.");
      }

      if (reportTab && !reportTab.closed) {
        reportTab.location.replace(reportUrl.href);
      } else {
        window.location.assign(reportUrl.href);
      }
    } catch (error) {
      reportTab?.close();
      setDownloadError(
        error instanceof Error ? error.message : "Unable to download the monthly report.",
      );
    } finally {
      setDownloading(false);
    }
  }

  if (draft) {
    const allocated = draft.reduce((sum, budget) => {
      const amount = Number(budget.limit);
      return sum + (Number.isFinite(amount) && amount > 0 ? amount : 0);
    }, 0);
    const actual = draft.reduce((sum, budget) => sum + budget.spent, 0);
    const remaining = allocated - actual;
    const used = allocated > 0 ? (actual / allocated) * 100 : 0;

    return (
      <div className="budgets-page">
        <style>{styles}</style>
        <button type="button" onClick={() => setDraft(null)}>
          ← Back to Budget
        </button>

        <header className="budget-screen-heading">
          <div>
            <h1>Edit your monthly plan</h1>
            <p className="budgets-subtitle">
              Compare your allocated budget with actual spending.
            </p>
          </div>
          <span className="budget-panel budget-screen-month">{month}</span>
        </header>

        <div className="budget-screen-columns">
          <div>
            <form id="budget-edit-form" onSubmit={savePlan}>
              <div className="budget-panel budget-screen-table-wrap">
                <table className="budget-screen-table">
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col">Allocated</th>
                      <th scope="col">Actual spending</th>
                      <th scope="col">Remaining</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.map((budget) => (
                      <tr key={budget.id}>
                        <th scope="row">{budget.category}</th>
                        <td>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            required
                            aria-label={`${budget.category} allocation in CAD`}
                            value={budget.limit}
                            onChange={(event) => {
                              const value = event.target.value;
                              setDraft((previous) =>
                                previous?.map((item) =>
                                  item.id === budget.id ? { ...item, limit: value } : item,
                                ) ?? null,
                              );
                              setPlanError("");
                            }}
                          />
                        </td>
                        <td>{money(budget.spent)}</td>
                        <td>{money(Number(budget.limit) - budget.spent)}</td>
                        <td>
                          <button
                            type="button"
                            className="budget-delete"
                            aria-label={`Remove ${budget.category}`}
                            onClick={() => {
                              if (window.confirm(`Remove ${budget.category} from the plan?`)) {
                                setDraft((previous) =>
                                  previous?.filter((item) => item.id !== budget.id) ?? null,
                                );
                              }
                            }}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {draft.length === 0 && (
                  <p className="budget-screen-note">Add a category to start your plan.</p>
                )}
              </div>
            </form>

            <section className="budget-panel budget-screen-add">
              <h3>Add a category</h3>
              <form className="budget-form" onSubmit={addCategory}>
                <input
                  aria-label="Category name"
                  placeholder="Category name"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  required
                />
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  aria-label="Monthly limit in CAD"
                  placeholder="Monthly limit"
                  value={limit}
                  onChange={(event) => setLimit(event.target.value)}
                  required
                />
                <button type="submit">Add category</button>
              </form>
              {planError && <p role="alert">{planError}</p>}
            </section>
          </div>

          <section className="budget-panel budget-screen-highlight">
            <h3>{remaining < 0 ? "Over budget" : "Left to spend"}</h3>
            <strong className="budget-screen-balance">{money(Math.abs(remaining))}</strong>
            <p className="budget-screen-note">{Math.round(used)}% of your spending budget used</p>
            <div className="budget-progress" aria-hidden="true">
              <div className="budget-progress-fill" style={{ width: `${Math.min(used, 100)}%` }} />
            </div>
            <dl className="budget-screen-figures">
              <div><dt>Allocated budget</dt><dd>{money(allocated)}</dd></div>
              <div><dt>Actual spending</dt><dd>{money(actual)}</dd></div>
              <div><dt>Remaining</dt><dd>{money(remaining)}</dd></div>
            </dl>
          </section>
        </div>

        <footer className="budget-panel budget-screen-footer">
          <span>Editing {month}</span>
          <div className="budget-screen-toolbar">
            <button type="button" onClick={() => setDraft(null)}>Cancel</button>
            <button type="submit" form="budget-edit-form" className="budget-report-button">
              Save changes
            </button>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="budgets-page">
      <style>{styles}</style>

      <header className="budget-screen-heading">
        <div>
          <h1>Your monthly budget</h1>
          <p className="budgets-subtitle">See how this month is taking shape.</p>
        </div>
        <div className="budget-screen-toolbar">
          <span className="budget-panel budget-screen-month">{month}</span>
          <button type="button" className="budget-report-button" onClick={openEditor}>
            {budgets.length ? "Edit plan" : "Create monthly plan"}
          </button>
        </div>
      </header>

      <section className="budgets-summary" aria-label="Monthly budget summary">
        <div className="budget-panel">
          <p>Spending this month</p>
          <h2>{money(totalSpent)}</h2>
        </div>
        <div className="budget-panel">
          <p>Plan progress</p>
          <h2>{Math.round(progress)}%</h2>
          <p>of {money(totalBudget)} planned</p>
        </div>
        <div className="budget-panel">
          <p>Reserved for saving</p>
          <h2 className="budget-accent">Not set</h2>
        </div>
      </section>

      <div className="budget-screen-columns">
        <section className="budget-panel">
          <h3>Spending by category</h3>
          {budgets.length === 0 && (
            <p className="budget-screen-note">No categories yet. Create a plan to add one.</p>
          )}
          {budgets.map((budget) => {
            const used = (budget.spent / budget.limit) * 100;
            const difference = budget.limit - budget.spent;

            return (
              <article key={budget.id} className="budget-screen-category">
                <details>
                  <summary>
                    <span>{budget.category}</span>
                    <span>{money(budget.spent)} spent <span aria-hidden="true">⌄</span></span>
                  </summary>
                  <p className="budget-screen-note">
                    {money(budget.limit)} planned · {Math.round(used)}% used
                  </p>
                  <p className="budget-screen-note">
                    {money(Math.abs(difference))} {difference >= 0 ? "remaining" : "over budget"}
                  </p>
                </details>
                <div className="budget-progress" aria-hidden="true">
                  <div
                    className={used >= 80
                      ? "budget-progress-fill budget-progress-warning"
                      : "budget-progress-fill"}
                    style={{ width: `${Math.min(used, 100)}%` }}
                  />
                </div>
              </article>
            );
          })}
        </section>

        <div className="budget-screen-side">
          <section className="budget-panel budget-screen-highlight">
            <h3>Make your plan work for you</h3>
            <p className="budget-screen-note">
              Adjust category limits and compare them with your spending.
            </p>
            <button type="button" className="budget-report-button" onClick={openEditor}>
              {budgets.length ? "Edit plan" : "Create monthly plan"}
            </button>
          </section>

          <section className="budget-panel budget-report">
            <h3>Monthly Budget Report</h3>
            <p>Download your monthly financial summary as a PDF.</p>
            <button
              type="button"
              className="budget-report-button"
              onClick={downloadMonthlyReport}
              disabled={downloading}
            >
              {downloading ? "Preparing Report..." : "Download Monthly Report"}
            </button>
            {downloadError && (
              <p className="budget-report-error" role="alert">{downloadError}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default Budgets;