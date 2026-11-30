import { requestError } from './requestError';
import { useEffect, useRef, useState } from "react";
import "@fontsource-variable/inter";
import "./ButtonFeedback.css";
import "./PageTransitions.css";
import Accounts from "./Accounts";
import Budgets from "./Budgets";
import Reports from "./Reports";
import { useBudgetPlan } from "./useBudgetPlan";
import WorkspaceOverview from "./WorkspaceOverview";
import { useSavedAccounts } from "./useSavedAccounts";
import AuthGate from "./AuthGate";
import { authRequest, readUser, type AuthUser } from "./auth";
import Plans from "./Plans";
import { describePlan } from "./planPresentation";
import SavingsGoals from "./SavingsGoals";
import Settings from "./Settings";
import Transactions from "./Transactions";
import logo from "./assets/auth/finclear-logo.png";
import accountsIcon from "./assets/navigation/accounts.svg";
import activityIcon from "./assets/navigation/activity.svg";
import budgetIcon from "./assets/navigation/budget.svg";
import collapseIcon from "./assets/navigation/collapse.svg";
import helpIcon from "./assets/navigation/help.svg";
import notificationsIcon from "./assets/navigation/notifications.svg";
import overviewIcon from "./assets/navigation/overview.svg";
import reportsIcon from "./assets/navigation/reports.svg";
import searchIcon from "./assets/navigation/search.svg";
import settingsIcon from "./assets/navigation/settings.svg";

const labels = {
  dashboard: "Overview",
  budgets: "Budget",
  transactions: "Activity",
  accounts: "Accounts",
  reports: "Reports",
  settings: "Settings",
  savings: "Savings Goals",
  plans: "Plans & billing",
} as const;

type Page = keyof typeof labels;
type NavigationPage = Exclude<Page, "savings" | "plans">;
type Panel = "search" | "notifications" | "profile" | "help";
type Theme = "dark" | "light" | "system";

const icons: Record<NavigationPage, string> = {
  dashboard: overviewIcon,
  budgets: budgetIcon,
  transactions: activityIcon,
  accounts: accountsIcon,
  reports: reportsIcon,
  settings: settingsIcon,
};

function NavigationIcon({ page }: { page: NavigationPage }) {
  return <span aria-hidden="true" className="fc-nav-glyph" style={{ maskImage: `url("${icons[page]}")` }} />;
}

const desktopPages: NavigationPage[] = [
  "dashboard", "budgets", "transactions", "accounts", "reports",
];

const mobilePages: NavigationPage[] = [
  "dashboard", "budgets", "transactions", "accounts", "reports", "settings",
];

const defaultSettingsSection = "Profile & Account";
const systemThemeQuery = "(prefers-color-scheme: dark)";

function loadTheme(): Theme {
  try {
    const raw = localStorage.getItem("finclear-appearance");
    const saved: { theme?: unknown } | null = raw ? JSON.parse(raw) : null;

    if (saved?.theme === "light" || saved?.theme === "system") {
      return saved.theme;
    }
  } catch {
    // Fall back to dark mode if the preference cannot be read.
  }

  return "dark";
}

const styles = `
  .fc-shell {
    --fc-background: #0b1512;
    --fc-sidebar: #0f1c17;
    --fc-surface: #12221c;
    --fc-input: #0f201a;
    --fc-border: #263c31;
    --fc-text: #eafaf0;
    --fc-muted: #9bb0a3;
    --fc-accent: #61d98f;
    --fc-selected: #163d2a;
    --fc-subtle: #172a22;
    --fc-on-accent: #0b1512;
    --fc-warning-surface: #2a2418;
    --fc-warning: #ffbc68;
    --fc-error: #ffa5a5;
    --fc-color-scheme: dark;
    --fc-avatar-background: #173529;
    --fc-mobile-active-background: #60d68a;
    --fc-mobile-active-text: #0b1512;

    display: flex;
    align-items: flex-start;
    min-height: 100vh;
    width: 100%;
    background: var(--fc-background);
    color: var(--fc-text);
    color-scheme: var(--fc-color-scheme);
    font-family: "Inter Variable", Inter, sans-serif;
    text-align: left;
  }

  .fc-shell[data-theme="light"] {
    --fc-background: #f1f7f3;
    --fc-sidebar: #f7faf8;
    --fc-surface: #f7faf8;
    --fc-input: #f2f6f4;
    --fc-border: #dce6df;
    --fc-text: #0f2b45;
    --fc-muted: #526660;
    --fc-accent: #217a43;
    --fc-selected: #eaf6ee;
    --fc-subtle: #d8e7e1;
    --fc-on-accent: #ffffff;
    --fc-warning-surface: #fff4df;
    --fc-warning: #85500b;
    --fc-error: #a52828;
    --fc-color-scheme: light;
    --fc-avatar-background: #d8e7e1;
    --fc-mobile-active-background: #eaf6ee;
    --fc-mobile-active-text: #217a43;
  }

  .fc-shell [role="alert"],
  .fc-shell [role="alert"] :is(p, h1, h2, h3, h4, li) {
    color: var(--fc-error);
  }

  .fc-shell[data-theme="light"] :is(.fc-sidebar, .fc-topbar, .fc-nav-mobile) .fc-icon {
    filter: brightness(0.52);
  }

  .fc-sidebar {
    position: sticky;
    top: 0;
    box-sizing: border-box;
    display: flex;
    flex: 0 0 224px;
    flex-direction: column;
    gap: 28px;
    height: 100vh;
    height: 100dvh;
    padding: 32px 16px 20px;
    overflow-x: hidden;
    overflow-y: auto;
    border-right: 1px solid var(--fc-border);
    background: var(--fc-sidebar);
    transition: flex-basis 260ms ease, padding-inline 260ms ease;
  }

  .fc-brand-row, .fc-brand {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .fc-brand-row { flex: 0 0 40px; transition: gap 260ms ease; }

  .fc-brand {
    flex: 1;
    min-width: 0;
    font-size: 23px;
    line-height: 1.45;
    max-width: 160px;
    overflow: hidden;
    white-space: nowrap;
    transition: max-width 260ms ease, opacity 160ms ease;
  }

  .fc-brand img { width: 28px; height: 32px; object-fit: contain; }
  .fc-icon { display: block; flex-shrink: 0; }
  .fc-nav-glyph {
    display: block;
    flex-shrink: 0;
    width: 18px;
    height: 18px;
    background-color: currentColor;
    mask: center / contain no-repeat;
    forced-color-adjust: preserve-parent-color;
  }
  .fc-navigation { display: grid; gap: 6px; }
  .fc-nav-mobile { display: none; }

  .fc-shell .fc-control {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    padding: 8px 10px;
    border: 1px solid var(--fc-border);
    border-radius: 8px;
    background: var(--fc-surface);
    color: var(--fc-text);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
    text-decoration: none;
  }

  .fc-shell .fc-icon-button {
    flex-shrink: 0;
    width: 40px;
    min-height: 40px;
    padding: 0;
  }

  .fc-shell .fc-topbar-tools .fc-icon-button,
  .fc-shell .fc-profile-row .fc-icon-button {
    border-color: transparent;
    background: transparent;
  }

  .fc-shell .fc-nav-button {
    justify-content: flex-start;
    gap: 12px;
    min-height: 44px;
    width: 100%;
    padding: 0 12px;
    border-color: transparent;
    background: transparent;
    color: var(--fc-muted);
    text-align: left;
    transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease, gap 260ms ease, padding-inline 260ms ease;
  }

  .fc-sidebar .fc-long-label {
    min-width: 0;
    max-width: 192px;
    overflow: hidden;
    opacity: 1;
    transition: max-width 260ms ease, opacity 160ms ease;
  }

  .fc-sidebar .fc-nav-button .fc-long-label { white-space: nowrap; }

  .fc-collapse-icon { transition: transform 260ms ease; }

  .fc-shell .fc-nav-button[aria-current="page"] {
    background: var(--fc-selected);
    color: var(--fc-accent);
    font-weight: 600;
  }

  .fc-shell :is(.fc-settings-button, .fc-profile-button) {
    transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .fc-shell .fc-nav-button:not([aria-current="page"]):hover {
      background-color: var(--fc-subtle);
      color: var(--fc-text);
      border-color: transparent;
    }
    .fc-shell .fc-profile-row :is(.fc-settings-button, .fc-profile-button):hover {
      background-color: var(--fc-subtle);
      border-color: transparent;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .fc-shell :is(.fc-nav-button, .fc-sidebar, .fc-brand-row, .fc-brand, .fc-long-label, .fc-collapse-icon, .fc-settings-button, .fc-profile-button) { transition: none; }
  }

  .fc-shell .fc-control:focus-visible,
  .fc-shell input:focus-visible,
  .fc-shell a:focus-visible {
    outline: 2px solid var(--fc-accent);
    outline-offset: 2px;
  }

  .fc-sidebar-footer {
    display: grid;
    gap: 28px;
    margin-top: auto;
  }

  .fc-shell .fc-plan-link {
    display: grid;
    justify-content: start;
    gap: 10px;
    padding: 13px;
    border-color: transparent;
    text-align: left;
  }

  .fc-plan-link small { color: var(--fc-accent); }

  .fc-plan-badge {
    justify-self: start;
    padding: 4px 6px;
    border-radius: 4px;
    background: var(--fc-selected);
    color: var(--fc-accent);
    font-size: 10px;
    font-weight: 600;
    line-height: 16px;
  }

  .fc-plan-link .fc-plan-description { color: var(--fc-muted); font-size: 12px; font-weight: 400; line-height: 17px; }
  .fc-plan-link .fc-plan-action { font-size: 12px; font-weight: 600; line-height: 17px; }
  .fc-profile-details { display: grid; gap: 3px; font-size: 11px; line-height: 16px; }
  .fc-profile-details strong { font-size: 13px; font-weight: 600; line-height: 19px; }
  .fc-profile-details small { color: var(--fc-muted); font-size: inherit; }

  .fc-profile-row {
    display: flex;
    align-items: center;
    gap: 4px;
    padding-top: 28px;
    border-top: 1px solid var(--fc-border);
  }

  .fc-shell .fc-profile-button {
    flex: 1;
    justify-content: flex-start;
    gap: 8px;
    min-width: 0;
    padding-inline: 4px;
    border-color: transparent;
    background: transparent;
    text-align: left;
  }

  .fc-avatar {
    display: grid;
    flex: 0 0 32px;
    height: 32px;
    place-items: center;
    border-radius: 50%;
    background: var(--fc-avatar-background);
    color: var(--fc-accent);
    font-weight: 600;
  }

  .fc-collapsed .fc-sidebar { flex-basis: 72px; padding-inline: 8px; }
  .fc-collapsed .fc-brand-row { justify-content: center; gap: 0; }

  .fc-collapsed .fc-brand,
  .fc-collapsed .fc-sidebar .fc-long-label { max-width: 0; opacity: 0; pointer-events: none; }

  .fc-collapsed .fc-collapse-icon { transform: rotate(180deg); }
  .fc-short-label { display: none; }
  .fc-collapsed .fc-short-label { display: inline; }

  .fc-collapsed .fc-sidebar .fc-nav-button,
  .fc-collapsed .fc-profile-button {
    justify-content: center;
    gap: 0;
    padding-inline: 4px;
  }

  .fc-collapsed .fc-profile-row { flex-direction: column; }

  .fc-collapsed .fc-sidebar .fc-plan-link {
    justify-content: center;
    gap: 0;
    padding-inline: 4px;
  }

  .fc-collapsed .fc-plan-link .fc-long-label { max-height: 0; padding-block: 0; }

  .fc-main { flex: 1; min-width: 0; }

  .fc-topbar {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 72px;
    gap: 16px;
    padding: 0 40px;
    border-bottom: 1px solid var(--fc-border);
    color: var(--fc-muted);
    font-size: 12px;
  }

  .fc-breadcrumb {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
  }

  .fc-breadcrumb strong { color: var(--fc-text); font-weight: 500; }
  .fc-breadcrumb .fc-mobile-crumb { display: none; }
  .fc-topbar-tools { display: flex; align-items: center; gap: 2px; }
  .fc-topbar-tools > span { margin-right: 8px; white-space: nowrap; }
  .fc-main .fc-overview-topbar { display: none; }

  .fc-panel {
    display: grid;
    gap: 12px;
    margin: 16px 40px;
    padding: 20px;
    border: 1px solid var(--fc-border);
    border-radius: 12px;
    background: var(--fc-surface);
  }

  .fc-panel h2, .fc-panel p { margin: 0; }
  .fc-panel p { color: var(--fc-muted); }
  .fc-panel-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .fc-topbar .fc-mobile-help { display: none; }

  .fc-panel input {
    box-sizing: border-box;
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--fc-border);
    border-radius: 8px;
    background: var(--fc-background);
    color: var(--fc-text);
    font: inherit;
  }

  @media (max-width: 700px) {
    .fc-shell { display: block; }
    .fc-topbar .fc-mobile-help { display: inline-flex; }
    .fc-sidebar { display: none; }
    .fc-main { padding-bottom: calc(72px + env(safe-area-inset-bottom)); }
    .fc-topbar { min-height: 64px; padding: 8px 16px; }

    .fc-breadcrumb .fc-desktop-crumb,
    .fc-topbar-tools > span { display: none; }

    .fc-breadcrumb .fc-mobile-crumb { display: inline; font-size: 18px; }
    .fc-panel { margin: 16px; }

    .fc-nav-mobile {
      position: fixed;
      z-index: 20;
      right: 0;
      bottom: 0;
      left: 0;
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 0;
      padding: 12px 0 calc(12px + env(safe-area-inset-bottom));
      background: var(--fc-surface);
    }

    .fc-nav-mobile .fc-nav-button {
      flex-direction: column;
      justify-content: center;
      gap: 2px;
      min-height: 48px;
      padding: 4px 2px;
      border-radius: 12px;
      color: var(--fc-accent);
      font-size: 11px;
      text-align: center;
    }

    .fc-nav-mobile .fc-nav-button[aria-current="page"] {
      background: var(--fc-mobile-active-background);
      color: var(--fc-mobile-active-text);
    }

  }
`;

function Workspace({ user, logout, onAccountDeleted, onSessionEnded, onPasswordChanged }: {
  user: AuthUser; logout: () => Promise<void>; onAccountDeleted: (message: string) => void;
  onSessionEnded: (message: string) => void; onPasswordChanged: () => void;
}) {
  const [planSnapshot, setPlanSnapshot] = useState<{ source: AuthUser; account: AuthUser } | null>(null);
  const planAccount = planSnapshot?.source === user ? planSnapshot.account : user;
  const [planRefreshing, setPlanRefreshing] = useState(false);
  const [planError, setPlanError] = useState("");
  const planStatus = describePlan(planAccount);
  const viewer = { firstName: user.firstName, role: planAccount.role, trialEndsAt: planAccount.trialEndsAt?.slice(0, 10) ?? null };
  const [page, setPage] = useState<Page>("dashboard");
  const [plansOrigin, setPlansOrigin] = useState<Exclude<Page, "plans">>("settings");
  const [createBudgetOnOpen, setCreateBudgetOnOpen] = useState(false);
  const [budgetEditorMode, setBudgetEditorMode] = useState<"create" | "edit" | "schedule" | null>(null);
  const [connectAccountOnOpen, setConnectAccountOnOpen] = useState(false);
  const savedAccounts = useSavedAccounts();
  const savedBudget = useBudgetPlan(user.id, page === "dashboard" || page === "budgets");
  const [settingsSection, setSettingsSection] = useState(defaultSettingsSection);
  const [collapsed, setCollapsed] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const helpHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (panel === "help") helpHeading.current?.focus();
  }, [panel]);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia(systemThemeQuery).matches,
  );
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  async function signOut() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try { await logout(); }
    catch { setLogoutError("Unable to log out. Please try again."); }
    finally { setLoggingOut(false); }
  }

  useEffect(() => {
    const preference = window.matchMedia(systemThemeQuery);

    function updateSystemTheme(event: MediaQueryListEvent) {
      setSystemDark(event.matches);
    }

    preference.addEventListener("change", updateSystemTheme);
    return () => preference.removeEventListener("change", updateSystemTheme);
  }, []);

  function navigate(next: Page) {
    if (next === "plans" && page !== "plans") setPlansOrigin(page);
    setCreateBudgetOnOpen(false);
    setBudgetEditorMode(null);
    setConnectAccountOnOpen(false);
    savedAccounts.reload();
    if (next === "settings" && page !== "settings") {
      setSettingsSection(defaultSettingsSection);
    }

    setPage(next);
    setPanel(null);
    window.scrollTo({ top: 0 });
  }

  async function refreshPlan() {
    if (planRefreshing) return;
    setPlanRefreshing(true);
    setPlanError("");
    try {
      const current = await readUser(await authRequest("me", undefined, "Unable to refresh your plan status."));
      if (current.id !== user.id) throw new Error("Your signed-in account changed. Reload FinClear before continuing.");
      setPlanSnapshot({ source: user, account: current });
    } catch (cause) {
      setPlanError(requestError(cause, 'Unable to refresh your plan status.'));
    } finally { setPlanRefreshing(false); }
  }

  function openSubscription() {
    navigate("settings");
    setSettingsSection("Subscription");
  }

  function togglePanel(next: Panel) {
    setQuery("");
    setPanel((current) => (current === next ? null : next));
  }

  const searchQuery = query.trim().toLowerCase();
  const matchingPages = (Object.keys(labels) as Page[]).filter((item) =>
    labels[item].toLowerCase().includes(searchQuery),
  );

  const activeMobilePage =
    page === "savings" || page === "plans" ? "settings" : page;
  const workspace =
    page === "reports" ? `${viewer.firstName}’s workspace` : "Personal workspace";
  const collapseLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const appliedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  return (
    <div
      className={`fc-shell${collapsed ? " fc-collapsed" : ""}`}
      data-theme={appliedTheme}
    >
      <style>{styles}</style>

      <aside className="fc-sidebar">
        <div className="fc-brand-row">
          <div className="fc-brand">
            <img src={logo} alt="" />
            <span>FinClear</span>
          </div>

          <button
            type="button"
            className="fc-control fc-icon-button"
            aria-label={collapseLabel}
            title={collapseLabel}
            aria-expanded={!collapsed}
            aria-controls="fc-desktop-navigation"
            onClick={() => setCollapsed((value) => !value)}
          >
            <img className="fc-icon fc-collapse-icon" src={collapseIcon} alt="" />
          </button>
        </div>

        <nav id="fc-desktop-navigation" className="fc-navigation" aria-label="Main navigation">
          {desktopPages.map((item) => (
            <button
              key={item}
              type="button"
              className="fc-control fc-nav-button"
              aria-label={labels[item]}
              aria-current={page === item ? "page" : undefined}
              title={labels[item]}
              onClick={() => navigate(item)}
            >
              <NavigationIcon page={item} />
              <span className="fc-long-label">{labels[item]}</span>
            </button>
          ))}
        </nav>

        <div className="fc-sidebar-footer">
          <button
            type="button"
            className="fc-control fc-plan-link"
            aria-label="Subscription"
            aria-current={page === "plans" ? "page" : undefined}
            onClick={() => navigate("plans")}
          >
            <span className="fc-long-label fc-plan-badge">{planStatus.badge}</span>
            <span className="fc-long-label fc-plan-description">{planStatus.sidebar}</span>
            <small className="fc-long-label fc-plan-action">View plans →</small>
            <span className="fc-short-label" aria-hidden="true">Plan</span>
          </button>

          <button
            type="button"
            className="fc-control fc-nav-button"
            aria-label="Help and support"
            title="Help and support"
            aria-expanded={panel === "help"}
            onClick={() => togglePanel("help")}
          >
            <img className="fc-icon" src={helpIcon} alt="" />
            <span className="fc-long-label">Help &amp; support</span>
          </button>

          <div className="fc-profile-row">
            <button
              type="button"
              className="fc-control fc-profile-button"
              aria-label="Profile menu"
              aria-expanded={panel === "profile"}
              onClick={() => togglePanel("profile")}
            >
              <span className="fc-avatar" aria-hidden="true">{viewer.firstName.charAt(0).toUpperCase()}</span>
              <span className="fc-long-label fc-profile-details"><strong>{viewer.firstName}</strong><small>Personal account</small></span>
            </button>

            <button
              type="button"
              className="fc-control fc-icon-button fc-settings-button"
              aria-label="Settings"
              title="Settings"
              aria-current={page === "settings" ? "page" : undefined}
              onClick={() => navigate("settings")}
            >
              <img className="fc-icon" src={settingsIcon} alt="" />
            </button>
          </div>
        </div>
      </aside>

      <main className={page === "transactions" ? "fc-main fc-main-activity" : "fc-main"}>
        <header className="fc-topbar">
          <nav className="fc-breadcrumb" aria-label="Breadcrumb">
            <span className="fc-desktop-crumb">{workspace}</span>
            <span className="fc-desktop-crumb" aria-hidden="true">/</span>

            {page === "settings" && (
              <>
                <span className="fc-desktop-crumb">Settings</span>
                <span className="fc-desktop-crumb" aria-hidden="true">/</span>
              </>
            )}

            <strong className="fc-desktop-crumb" aria-current="page">
              {page === "settings" ? settingsSection : labels[page]}
            </strong>

            {page === "budgets" && budgetEditorMode && <>
              <span className="fc-desktop-crumb" aria-hidden="true">/</span>
              <span className="fc-desktop-crumb">{budgetEditorMode === "edit" ? "Edit plan" : budgetEditorMode === "schedule" ? "Schedule plan" : "Create plan"}</span>
            </>}

            <strong className="fc-mobile-crumb" aria-current="page">
              {labels[page]}
            </strong>
          </nav>

          <div className="fc-topbar-tools">
            <span>{page === "dashboard" ? "Account amounts shown in their currency" : page === "accounts" ? "Balances shown in account currency" : page === "reports" ? "Amounts shown in report currency" : "All amounts in CAD"}</span>

            <button type="button" className="fc-control fc-icon-button fc-mobile-help" aria-label="Help and support"
              aria-expanded={panel === "help"} onClick={() => togglePanel("help")}>
              <img className="fc-icon" src={helpIcon} alt="" />
            </button>
            <button
              type="button"
              className="fc-control fc-icon-button"
              aria-label="Search"
              title="Search"
              aria-expanded={panel === "search"}
              onClick={() => togglePanel("search")}
            >
              <img className="fc-icon" src={searchIcon} alt="" />
            </button>

            <button
              type="button"
              className="fc-control fc-icon-button"
              aria-label="Notifications"
              title="Notifications"
              aria-expanded={panel === "notifications"}
              onClick={() => togglePanel("notifications")}
            >
              <img className="fc-icon" src={notificationsIcon} alt="" />
            </button>
          </div>
        </header>

        {panel && (
          <section className="fc-panel" aria-label="Workspace tools">
            <div className="fc-panel-actions">
              <button type="button" className="fc-control" onClick={() => setPanel(null)}>
                Close
              </button>
            </div>

            {panel === "search" && (
              <>
                <h2>Search pages</h2>
                <input
                  type="search"
                  aria-label="Search pages"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <div className="fc-panel-actions">
                  {matchingPages.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="fc-control"
                      onClick={() => navigate(item)}
                    >
                      {labels[item]}
                    </button>
                  ))}
                  {matchingPages.length === 0 && <p>No matching pages.</p>}
                </div>
              </>
            )}

            {panel === "notifications" && (
              <>
                <h2>Notifications</h2>
                <p>No notifications in this preview.</p>
              </>
            )}

            {panel === "profile" && (
              <>
                <h2>{viewer.firstName}’s account</h2>
                <p>{user.email}</p>
                <div className="fc-panel-actions">
                  <button type="button" className="fc-control" onClick={() => navigate("settings")}>
                    Settings
                  </button>
                  <button type="button" className="fc-control" onClick={() => navigate("savings")}>
                    Savings Goals
                  </button>
                  <button type="button" className="fc-control" onClick={() => void signOut()} disabled={loggingOut}>
                    {loggingOut ? "Logging out…" : "Log out"}
                  </button>
                  {logoutError && <p role="alert">{logoutError}</p>}
                </div>
              </>
            )}

            {panel === "help" && (
              <>
                <h2 tabIndex={-1} ref={helpHeading}>Help &amp; support</h2>
                <p>To save a budget, assign your entire spending limit. If you increase one category, reduce another by the same amount.</p>
                <div className="fc-panel-actions">
                  <button type="button" className="fc-control" onClick={() => navigate("budgets")}>Open Budget</button>
                  <button type="button" className="fc-control" onClick={() => navigate("accounts")}>Manage bank accounts</button>
                  <button type="button" className="fc-control" onClick={() => navigate("transactions")}>Review transactions</button>
                </div>
                <p>For a forgotten password, use Forgot password on the login screen. To change a password you know, open Security in Settings.</p>
                <div className="fc-panel-actions">
                  <button type="button" className="fc-control" onClick={() => navigate("settings")}>Open Settings</button>
                  <button type="button" className="fc-control" onClick={() => navigate("plans")}>View plan access</button>
                </div>
              </>
            )}
          </section>
        )}

        <div className="fc-page-transition" key={page} data-page={page}>
        {page === "dashboard" && (
          <WorkspaceOverview
            user={planAccount}
            onViewActivity={() => navigate("transactions")}
            onViewPlans={() => navigate("plans")}
            savedBudget={savedBudget}
            accounts={savedAccounts}
            onCreateBudget={() => { navigate("budgets"); setCreateBudgetOnOpen(true); }}
            onReviewBudget={() => navigate("budgets")}
            onConnectAccount={() => { navigate("accounts"); setConnectAccountOnOpen(true); }}
            onViewAccounts={() => navigate("accounts")}
          />
        )}
        {page === "budgets" && <Budgets userId={user.id} canDownloadReports={planAccount.permissions.monthlyReports} onViewPlans={() => navigate("plans")} savedBudget={savedBudget} savedAccounts={savedAccounts} onEditorModeChange={setBudgetEditorMode} initialCreate={createBudgetOnOpen} onConnectAccount={() => navigate("accounts")} />}
        {page === "transactions" && <Transactions userId={user.id} hasLinkedAccounts={savedAccounts.accounts.length > 0} onViewAccounts={() => navigate("accounts")} />}
        {page === "accounts" && <Accounts connectOnOpen={connectAccountOnOpen} />}
        {page === "reports" && <Reports userId={user.id} canAccessReports={planAccount.permissions.monthlyReports} onViewPlans={() => navigate("plans")} onViewBudget={() => navigate("budgets")} onViewAccounts={() => navigate("accounts")} />}
        {page === "savings" && <SavingsGoals />}
        {page === "plans" && <Plans account={planAccount} onChangePlan={async role => {
          const updated = await readUser(await authRequest("sandbox-plan", { userId: user.id, role }));
          setPlanSnapshot({ source: user, account: updated });
        }} refreshing={planRefreshing} refreshError={planError} onRefresh={() => void refreshPlan()}
          backLabel={`Back to ${labels[plansOrigin]}`}
          onBack={() => plansOrigin === "settings" ? openSubscription() : navigate(plansOrigin)}
          onContinue={() => plansOrigin === "settings" ? openSubscription() : navigate(plansOrigin)} />}
        {page === "settings" && (
          <Settings
            user={planAccount}
            onAccountDeleted={onAccountDeleted}
            onSessionEnded={onSessionEnded}
            onPasswordChanged={onPasswordChanged}
            initialSection={settingsSection === "Subscription" ? "subscription" : "profile"}
            onViewPlans={() => navigate("plans")}
            onLogout={() => void signOut()}
            loggingOut={loggingOut}
            logoutError={logoutError}
            onSectionChange={setSettingsSection}
            onViewAccounts={() => navigate("accounts")}
            onThemeChange={setTheme}
          />
        )}
        </div>
      </main>

      <nav className="fc-navigation fc-nav-mobile" aria-label="Mobile navigation">
        {mobilePages.map((item) => (
          <button
            key={item}
            type="button"
            className="fc-control fc-nav-button"
            aria-current={activeMobilePage === item ? "page" : undefined}
            onClick={() => navigate(item)}
          >
            <NavigationIcon page={item} />
            {item === "dashboard" ? "Home" : labels[item]}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  return <AuthGate component={Workspace} />;
}
