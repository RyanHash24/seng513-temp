import { useState, type FormEvent } from "react";
import { accounts } from "./accountData";
import "./Budgets.css";

type Category = {
  id: number;
  name: string;
  allocation: number;
  subcategory?: string;
};

const categoryOptions = [
  { name: "Groceries", subcategories: ["Supermarkets", "Specialty stores"] },
  { name: "Entertainment", subcategories: ["Movies", "Events", "Games"] },
  { name: "Transportation", subcategories: ["Fuel", "Public transit", "Parking"] },
  { name: "Shopping", subcategories: ["Clothing", "Electronics", "Home goods"] },
  { name: "Home & bills", subcategories: ["Rent", "Utilities", "Internet"] },
  { name: "Food & drink", subcategories: ["Restaurants", "Takeout", "Coffee"] },
  { name: "Subscriptions", subcategories: ["Streaming", "Software"] },
  { name: "Other", subcategories: [] },
];
type Plan = { start: string; budget: number; categories: Category[]; accountIds?: string[] };
type DraftCategory = Omit<Category, "allocation"> & { allocation: string };
type Editor = {
  mode: "create" | "edit" | "replace";
  start: string;
  budget: string;
  categories: DraftCategory[];
  accountIds: string[];
};

const DEMO_DATE = "2026-11-25";
const STORAGE_KEY = "finclear-monthly-budget-plan-v2";
const REPORT_URL = "http://localhost:7070/api/reports/monthly";
const DAY_MS = 86_400_000;

const budgetAccounts = accounts.filter(({ status }) => status !== "Sample data");
const connectedIds = budgetAccounts
  .filter(({ status }) => status === "Connected")
  .map(({ id }) => id);

const sampleSpending = [
  { accountId: "chequing", name: "Groceries", amount: 32000, date: "2026-11-21", color: "#319360" },
  { accountId: "rewards", name: "Entertainment", amount: 15000, date: "2026-11-22", color: "#4779c6" },
  { accountId: "operating", name: "Transportation", amount: 9000, date: "2026-11-23", color: "#b77724" },
  { accountId: "rewards", name: "Shopping", amount: 23000, date: "2026-11-24", color: "#8059ba" },
];

const samplePlan: Plan = {
  start: "2026-11-20",
  budget: 125000,
  categories: [
    { id: 1, name: "Groceries", allocation: 50000 },
    { id: 2, name: "Entertainment", allocation: 20000 },
    { id: 3, name: "Transportation", allocation: 30000 },
    { id: 4, name: "Shopping", allocation: 25000 },
  ],
};

const currency = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
});
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function money(cents: number) {
  return currency.format(cents / 100);
}

function toCents(value: string) {
  return Math.round(Number(value) * 100);
}

function parseDate(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

function loadPlan(): Plan | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? samplePlan : (JSON.parse(stored) as Plan | null);
  } catch {
    return samplePlan;
  }
}

function getCycle(start: string) {
  const anchor = parseDate(start);
  const today = parseDate(DEMO_DATE);
  const scheduled = today < anchor;

  function anniversary(offset: number) {
    const year = anchor.getUTCFullYear();
    const month = anchor.getUTCMonth() + offset;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(anchor.getUTCDate(), lastDay)));
  }

  let offset = 0;
  if (!scheduled) {
    offset =
      (today.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
      today.getUTCMonth() - anchor.getUTCMonth();

    if (today < anniversary(offset)) offset -= 1;
  }

  const firstDay = anniversary(offset);
  const nextStart = anniversary(offset + 1);
  const lastDay = new Date(nextStart.getTime() - DAY_MS);

  return {
    firstDay,
    nextStart,
    scheduled,
    daysLeft: Math.ceil((nextStart.getTime() - today.getTime()) / DAY_MS),
    label: `${dateFormat.format(firstDay)} – ${dateFormat.format(lastDay)}`,
  };
}

function getSpending(cycle: ReturnType<typeof getCycle> | null, accountIds: string[]) {
  if (!cycle || cycle.scheduled) return [];

  const included = new Set(accountIds.filter((id) => connectedIds.includes(id)));

  return sampleSpending.filter(({ date, accountId }) => {
    if (!included.has(accountId)) return false;
    const posted = parseDate(date);
    return date <= DEMO_DATE && posted >= cycle.firstDay && posted < cycle.nextStart;
  });
}

function categoryKey(name: string) {
  return name.trim().toLowerCase();
}

function PercentBar({ spent, limit }: { spent: number; limit: number }) {
  const percent = limit > 0 ? (spent / limit) * 100 : spent > 0 ? Infinity : 0;
  let className = "budget-progress-fill";

  if (percent > 100) {
    className += " budget-plan-over";
  } else if (percent >= 80) {
    className += " budget-progress-warning";
  }

  return (
    <div className="budget-progress" aria-hidden="true">
      <div className={className} style={{ width: `${Math.min(percent, 100)}%` }} />
    </div>
  );
}

function SpendingChart({ entries }: { entries: typeof sampleSpending }) {
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  let cumulative = 0;

  const stops = entries.map(({ amount, color }) => {
    const start = (cumulative / total) * 100;
    cumulative += amount;
    return `${color} ${start}% ${(cumulative / total) * 100}%`;
  });

  return (
    <section className="budget-panel">
      <h3>Spending breakdown</h3>
      {total > 0 ? (
        <>
          <div
            className="budget-plan-donut"
            style={{ background: `conic-gradient(${stops.join(", ")})` }}
            aria-hidden="true"
          >
            <strong>{money(total)}</strong>
          </div>
          <ul className="budget-plan-legend">
            {entries.map(({ name, amount, color }) => (
              <li key={name}>
                <span className="budget-plan-swatch" style={{ background: color }} aria-hidden="true" />
                <span>{name}</span>
                <span>{money(amount)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="budget-plan-note">No spending this cycle.</p>
      )}
    </section>
  );
}

const styles = `
  .budgets-page .budget-plan-heading,
  .budgets-page .budget-plan-actions,
  .budgets-page .budget-plan-row,
  .budgets-page .budget-plan-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .budget-plan-heading, .budget-plan-summary, .budget-plan-fields {
    margin-bottom: 24px;
  }

  .budget-plan-heading, .budget-plan-actions, .budget-plan-footer {
    flex-wrap: wrap;
  }

  .budgets-page .budget-plan-note {
    margin-top: 8px;
    color: var(--budget-muted);
    font-size: 14px;
    line-height: 1.5;
  }

  .budgets-page .budget-plan-amount {
    display: block;
    margin-top: 8px;
    font-size: clamp(24px, 4vw, 32px);
    overflow-wrap: anywhere;
  }

  .budget-plan-columns {
    display: grid;
    grid-template-columns: minmax(0, 7fr) minmax(220px, 3fr);
    align-items: start;
    gap: 24px;
  }

  .budget-plan-stack { display: grid; gap: 16px; min-width: 0; }
  .budget-plan-stack .budget-report { margin-top: 0; }

  .budget-plan-fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
    gap: 16px;
  }

  .budget-plan-fields label { display: grid; gap: 8px; }

  .budget-plan-fields input,
  .budget-plan-table input {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid var(--budget-border);
    border-radius: 8px;
    background: var(--budget-background);
    color: var(--budget-text);
    font: inherit;
  }

  .budget-plan-accounts { min-inline-size: 0; margin: 0 0 24px; }
  .budget-plan-accounts legend { padding: 0 6px; font-weight: 600; }
  .budget-plan-accounts label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
  }
  .budget-plan-accounts input { accent-color: var(--budget-green); }
  .budget-plan-accounts input:disabled + span { color: var(--budget-muted); }

  .budget-plan-picker { display: grid; gap: 12px; }
  .budget-plan-picker label { display: grid; gap: 6px; font-size: 14px; }
  .budget-plan-picker select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid var(--budget-border);
    border-radius: 8px;
    background: var(--budget-background);
    color: var(--budget-text);
    font: inherit;
  }

  .budget-plan-table-wrap { overflow-x: auto; }

  .budget-plan-table {
    width: 100%;
    min-width: 460px;
    border-collapse: collapse;
    text-align: left;
    font-size: 14px;
  }

  .budget-plan-table :is(th, td) {
    padding: 10px 8px;
    border-bottom: 1px solid var(--budget-border);
  }

  .budget-plan-table input { min-width: 100px; }

  .budget-plan-category { padding: 12px 0; }
  .budget-plan-category + .budget-plan-category { border-top: 1px solid var(--budget-border); }
  .budget-plan-category summary { cursor: pointer; list-style: none; }
  .budget-plan-category summary::-webkit-details-marker { display: none; }

  .budget-plan-over { background: var(--budget-red); }

  .budget-plan-donut {
    display: grid;
    place-items: center;
    width: 152px;
    max-width: 100%;
    aspect-ratio: 1;
    border-radius: 50%;
    margin: 20px auto;
  }

  .budget-plan-donut strong {
    display: grid;
    place-items: center;
    width: 76%;
    aspect-ratio: 1;
    border-radius: inherit;
    background: var(--budget-surface);
  }

  .budget-plan-legend {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 14px;
  }

  .budget-plan-legend li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
  }

  .budget-plan-swatch { width: 10px; height: 10px; border-radius: 2px; }

  .budget-plan-footer {
    position: sticky;
    bottom: 12px;
    z-index: 1;
    margin-top: 24px;
  }

  .budget-plan-footer .budget-report-button { margin: 0; }
  .budgets-page .budget-plan-footer button:disabled { cursor: not-allowed; }
  .budgets-page .budget-plan-error { margin-top: 8px; color: var(--budget-red); }

  @media (max-width: 900px) {
    .budget-plan-columns { grid-template-columns: minmax(0, 1fr); }
  }
`;

function Budgets() {
  const [plan, setPlan] = useState(loadPlan);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const subcategoryOptions =
    categoryOptions.find(({ name }) => name === categoryName)?.subcategories ?? [];
  const [categoryAllocation, setCategoryAllocation] = useState("");
  const [planError, setPlanError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  const cycle = plan ? getCycle(plan.start) : null;
  const selectedIds = plan?.accountIds ?? connectedIds;
  const hasUnavailableAccount = selectedIds.some((id) => !connectedIds.includes(id));
  const entries = getSpending(cycle, selectedIds);
  const spent = entries.reduce((sum, entry) => sum + entry.amount, 0);

  function openEditor(mode: Editor["mode"]) {
    const existing = mode === "edit" ? plan : null;

    setEditor({
      mode,
      start: existing?.start ?? DEMO_DATE,
      accountIds: existing?.accountIds ?? connectedIds,
      budget: existing ? String(existing.budget / 100) : "",
      categories: existing?.categories.map((category) => ({
        ...category,
        allocation: String(category.allocation / 100),
      })) ?? [],
    });

    setCategoryName("");
    setSubcategory("");
    setCategoryAllocation("");
    setPlanError("");
  }

  function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;

    const name = categoryName.trim();
    const allocation = toCents(categoryAllocation);

    if (!name || !Number.isSafeInteger(allocation) || allocation < 0) {
      setPlanError("Enter a category name and a valid allocation.");
      return;
    }

    if (editor.categories.some((item) => categoryKey(item.name) === categoryKey(name))) {
      setPlanError("This category is already in the plan.");
      return;
    }

    const id = editor.categories.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    setEditor({
      ...editor,
      categories: [...editor.categories, { id, name, allocation: categoryAllocation, subcategory: subcategory || undefined }],
    });
    setCategoryName("");
    setSubcategory("");
    setCategoryAllocation("");
    setPlanError("");
  }

  function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;

    const budget = toCents(editor.budget);
    const categories = editor.categories.map((category) => ({
      ...category,
      allocation: toCents(category.allocation),
    }));
    const allocated = categories.reduce((sum, item) => sum + item.allocation, 0);

    if (
      !editor.start ||
      !Number.isSafeInteger(budget) ||
      budget <= 0 ||
      categories.some(({ allocation }) => !Number.isSafeInteger(allocation) || allocation < 0) ||
      allocated > budget
    ) {
      setPlanError("Enter a valid start date and a spending budget that covers your allocations.");
      return;
    }

    const accountIds = editor.accountIds.filter((id) => connectedIds.includes(id));
    if (accountIds.length === 0) {
      setPlanError("Select at least one connected account.");
      return;
    }

    const nextPlan: Plan = { start: editor.start, budget, categories, accountIds };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPlan));
      setPlan(nextPlan);
      setEditor(null);
      setPlanError("");
    } catch {
      setPlanError("Could not save this plan in your browser.");
    }
  }

  async function downloadMonthlyReport() {
    if (downloading) return;
    setDownloading(true);
    setDownloadError("");
    let reportTab: Window | null = null;

    try {
      reportTab = window.open("", "_blank");
      if (reportTab) reportTab.opener = null;

      const response = await fetch(REPORT_URL, {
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

  if (editor) {
    const parsedBudget = toCents(editor.budget);
    const budget = Number.isSafeInteger(parsedBudget) ? parsedBudget : 0;
    const allocated = editor.categories.reduce((sum, item) => {
      const amount = toCents(item.allocation);
      return sum + (Number.isSafeInteger(amount) && amount >= 0 ? amount : 0);
    }, 0);
    const left = budget - allocated;
    const hasConnectedSelection = editor.accountIds.some((id) => connectedIds.includes(id));
    const draftEntries = editor.start ? getSpending(getCycle(editor.start), editor.accountIds) : [];
    const title =
      editor.mode === "edit" ? "Edit your monthly plan" :
      editor.mode === "replace" ? "Create a replacement plan" :
      "Create your monthly plan";

    return (
      <div className="budgets-page">
        <style>{styles}</style>
        <button type="button" onClick={() => setEditor(null)}>← Back to Budget</button>

        <header className="budget-plan-heading">
          <div>
            <h1>{title}</h1>
            <p className="budget-plan-note">Set a spending budget and assign it to categories.</p>
          </div>
          {editor.mode === "edit" && (
            <button type="button" onClick={() => openEditor("replace")}>
              Create a new plan
            </button>
          )}
        </header>

        <div className="budget-plan-columns">
          <div className="budget-plan-stack">
            <form id="budget-plan-form" onSubmit={savePlan}>
              <section className="budget-panel budget-plan-fields">
                <label>
                  Spending budget (CAD)
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={editor.budget}
                    onChange={(event) => {
                      setEditor({ ...editor, budget: event.target.value });
                      setPlanError("");
                    }}
                  />
                </label>
                <label>
                  Start date
                  <input
                    type="date"
                    min="1900-01-01"
                    max="9999-12-31"
                    required
                    value={editor.start}
                    onChange={(event) => {
                      setEditor({ ...editor, start: event.target.value });
                      setPlanError("");
                    }}
                  />
                </label>
              </section>

              <fieldset className="budget-panel budget-plan-accounts">
                <legend>Included accounts</legend>
                {budgetAccounts.map(({ id, name, lastFour, status }) => {
                  const connected = status === "Connected";

                  return (
                    <label key={id}>
                      <input
                        type="checkbox"
                        checked={connected && editor.accountIds.includes(id)}
                        disabled={!connected}
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setEditor((current) => {
                            if (!current) return current;
                            const accountIds = current.accountIds.filter((item) => item !== id);
                            return {
                              ...current,
                              accountIds: checked ? [...accountIds, id] : accountIds,
                            };
                          });
                          setPlanError("");
                        }}
                      />
                      <span>
                        {name}{lastFour && ` · •${lastFour}`}
                        {!connected && " · Reconnection needed"}
                      </span>
                    </label>
                  );
                })}
                {!hasConnectedSelection && (
                  <p className="budget-plan-note">
                    {connectedIds.length
                      ? "Select at least one connected account to save."
                      : "Connect an account from Accounts before saving this plan."}
                  </p>
                )}
              </fieldset>

              <section className="budget-panel budget-plan-table-wrap">
                <h3>Categories</h3>
                {editor.categories.length === 0 ? (
                  <p className="budget-plan-note">Add a category to start assigning your budget.</p>
                ) : (
                  <table className="budget-plan-table">
                    <thead>
                      <tr>
                        <th scope="col">Category</th>
                        <th scope="col">Allocated</th>
                        <th scope="col">Actual spending</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {editor.categories.map((item) => {
                        const actual = draftEntries.find(
                          (entry) => categoryKey(entry.name) === categoryKey(item.name),
                        )?.amount ?? 0;

                        return (
                          <tr key={item.id}>
                            <th scope="row">
                              {item.name}
                              {item.subcategory && <p className="budget-plan-note">{item.subcategory}</p>}
                            </th>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                required
                                aria-label={`${item.name} allocation in CAD`}
                                value={item.allocation}
                                onChange={(event) => {
                                  const allocation = event.target.value;
                                  setEditor({
                                    ...editor,
                                    categories: editor.categories.map((category) =>
                                      category.id === item.id ? { ...category, allocation } : category,
                                    ),
                                  });
                                  setPlanError("");
                                }}
                              />
                            </td>
                            <td>{money(actual)}</td>
                            <td>
                              <button
                                type="button"
                                className="budget-delete"
                                aria-label={`Remove ${item.name}`}
                                onClick={() => {
                                  setEditor({
                                    ...editor,
                                    categories: editor.categories.filter(({ id }) => id !== item.id),
                                  });
                                  setPlanError("");
                                }}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            </form>

            <section className="budget-panel">
              <h3>Add a category</h3>
              <form className="budget-form" onSubmit={addCategory}>
                <div className="budget-plan-picker">
                  <label>
                    Choose category
                    <input
                      list="budget-category-options"
                      placeholder="Select or enter a category"
                      required
                      value={categoryName}
                      onChange={(event) => {
                        setCategoryName(event.target.value);
                        setSubcategory("");
                        setPlanError("");
                      }}
                    />
                    <datalist id="budget-category-options">
                      {categoryOptions.map(({ name }) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </label>
                  <label>
                    Choose subcategory (optional)
                    <select
                      value={subcategory}
                      disabled={subcategoryOptions.length === 0}
                      onChange={(event) => setSubcategory(event.target.value)}
                    >
                      <option value="">No subcategory</option>
                      {subcategoryOptions.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  aria-label="Allocation in CAD"
                  placeholder="Allocation"
                  required
                  value={categoryAllocation}
                  onChange={(event) => setCategoryAllocation(event.target.value)}
                />
                <button type="submit">Add category</button>
              </form>
              {planError && <p className="budget-plan-error" role="alert">{planError}</p>}
            </section>
          </div>

          <section className="budget-panel budget-screen-highlight">
            <h3>Left to assign</h3>
            <strong className="budget-plan-amount">{money(left)}</strong>
            <p className="budget-plan-note">{money(budget)} spending budget</p>
            <p className="budget-plan-note">{money(allocated)} allocated</p>
          </section>
        </div>

        <footer className="budget-panel budget-plan-footer">
          <p>
            {left < 0
              ? `Reduce allocations by ${money(-left)} to save.`
              : `${money(left)} left to assign`}
          </p>
          <div className="budget-plan-actions">
            <button type="button" onClick={() => setEditor(null)}>Cancel</button>
            <button
              type="submit"
              form="budget-plan-form"
              className="budget-report-button"
              disabled={budget <= 0 || left < 0 || !editor.start || !hasConnectedSelection}
            >
              {editor.mode === "edit" ? "Save changes" : "Save plan"}
            </button>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="budgets-page">
      <style>{styles}</style>
      <header className="budget-plan-heading">
        <div>
          <h1>Your monthly budget</h1>
          <p className="budget-plan-note">Today · {dateFormat.format(parseDate(DEMO_DATE))}</p>
        </div>
        {plan && (
          <button type="button" className="budget-report-button" onClick={() => openEditor("edit")}>
            Edit plan
          </button>
        )}
      </header>

      {plan && cycle ? (
        <>
          <section className="budget-panel budget-plan-summary">
            <h3>{cycle.scheduled ? "Plan scheduled" : "Spending this cycle"}</h3>
            <p className="budget-plan-note">{cycle.label}</p>
            {hasUnavailableAccount && (
              <p className="budget-plan-error" role="status">
                An included account is unavailable. Its spending is excluded.
                Open Edit plan to review your selection.
              </p>
            )}
            <strong className="budget-plan-amount">{money(spent)} spent</strong>
            <p className="budget-plan-note">of {money(plan.budget)} spending budget</p>
            <PercentBar spent={spent} limit={plan.budget} />
            <p className="budget-plan-note">
              {money(Math.abs(plan.budget - spent))} {spent > plan.budget ? "over budget" : "remaining"}
              {cycle.scheduled ? "" : ` · ${cycle.daysLeft} days until the next cycle`}
            </p>
          </section>

          <div className="budget-plan-columns">
            <section className="budget-panel">
              <h3>Spending by category</h3>
              {plan.categories.length === 0 && (
                <p className="budget-plan-note">No categories assigned. Open Edit plan to add one.</p>
              )}
              {plan.categories.map(({ id, name, allocation, subcategory }) => {
                const actual = entries.find(
                  (entry) => categoryKey(entry.name) === categoryKey(name),
                )?.amount ?? 0;
                const difference = allocation - actual;

                return (
                  <article className="budget-plan-category" key={id}>
                    <details>
                      <summary className="budget-plan-row">
                        <span>{name}</span>
                        <span>{money(actual)} spent <span aria-hidden="true">⌄</span></span>
                      </summary>
                      {subcategory && <p className="budget-plan-note">{subcategory}</p>}
                      <p className="budget-plan-note">{money(allocation)} allocated</p>
                      <p className="budget-plan-note">
                        {money(Math.abs(difference))} {difference < 0 ? "over budget" : "remaining"}
                      </p>
                    </details>
                    <PercentBar spent={actual} limit={allocation} />
                  </article>
                );
              })}
            </section>

            <div className="budget-plan-stack">
              <SpendingChart entries={entries} />
              <section className="budget-panel budget-report">
                <h3>Monthly Budget Report</h3>
                <p>Download your monthly financial summary as a PDF.</p>
                <button
                  type="button"
                  className="budget-report-button"
                  disabled={downloading}
                  onClick={downloadMonthlyReport}
                >
                  {downloading ? "Preparing Report..." : "Download Monthly Report"}
                </button>
                {downloadError && (
                  <p className="budget-report-error" role="alert">{downloadError}</p>
                )}
              </section>
            </div>
          </div>
        </>
      ) : (
        <section className="budget-panel">
          <h3>No monthly plan yet</h3>
          <p className="budget-plan-note">Create a monthly plan to set your spending budget.</p>
          <button type="button" className="budget-report-button" onClick={() => openEditor("create")}>
            Create monthly plan
          </button>
        </section>
      )}
    </div>
  );
}

export default Budgets;