import { useEffect, useId, useRef, useState } from 'react';
import type { ActivityFilters as Filters } from './activityData';
import { calendarMonth, currentMonth } from './activityData';
import searchIcon from './assets/navigation/search.svg';
import filterIcon from './assets/navigation/budget.svg';
import chevronIcon from './assets/budget/chevron-down.svg';

type Option = { id: string; name: string; description?: string };
export type ActivityFilterMode = '' | 'spending' | 'income' | 'uncategorized';

export default function ActivityFilters({
  accounts,
  categories,
  filters,
  onChange,
  count,
  loading,
  error,
  onClear,
}: {
  accounts: Option[];
  categories: string[];
  filters: Filters;
  onChange: (next: Filters) => void;
  count: number;
  loading: boolean;
  error: boolean;
  onClear: () => void;
}) {
  const [open, setOpen] = useState<'accounts' | 'categories' | 'extra' | null>(null);
  const [extra, setExtra] = useState({ start: filters.start, end: filters.end, mode: filters.mode });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(null);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  function toggle(key: 'accounts' | 'categories' | 'extra', element: HTMLButtonElement) {
    if (key === 'extra' && open !== 'extra') setExtra({ start: filters.start, end: filters.end, mode: filters.mode });
    trigger.current = element;
    setOpen((current) => (current === key ? null : key));
  }
  function select(key: 'accounts' | 'categories', value: string) {
    const values = filters[key];
    onChange({
      ...filters,
      [key]: values.includes(value) ? values.filter((item) => item !== value) : [...values, value],
    });
  }
  const defaultPeriod = calendarMonth(currentMonth());
  const customPeriod = filters.start !== defaultPeriod.start || filters.end !== defaultPeriod.end;
  const extraCount = Number(customPeriod) + Number(filters.mode !== '');
  const monthPeriod = calendarMonth(extra.start.slice(0, 7) || currentMonth());
  const selectedMonth = extra.start === monthPeriod.start && extra.end === monthPeriod.end ? extra.start.slice(0, 7) : '';
  const restricted = customPeriod ||
    filters.accounts.length > 0 ||
    filters.categories.length > 0 ||
    filters.search !== '' ||
    filters.mode !== '';
  const modes: { value: ActivityFilterMode; label: string; short: string }[] = [
    { value: '', label: 'All transactions', short: 'All' },
    { value: 'spending', label: 'Spending only', short: 'Out' },
    { value: 'income', label: 'Income only', short: 'In' },
    { value: 'uncategorized', label: 'Uncategorised', short: 'Unsorted' },
  ];
  return (
    <div ref={root} className="fcat-filter-area">
      <div className="fcat-toolbar">
        <label className="fcat-search">
          <img src={searchIcon} alt="" />
          <span className="fcat-sr-only">Search transactions</span>
          <input
            type="search"
            placeholder="Search transactions"
            value={filters.search}
            onChange={(event) => onChange({ ...filters, search: event.currentTarget.value })}
          />
        </label>
        <div className="fcat-filter">
          <button
            type="button"
            aria-expanded={open === 'accounts'}
            aria-controls={id + '-accounts'}
            onClick={(event) => toggle('accounts', event.currentTarget)}
          >
            <img src={chevronIcon} alt="" />
            {filters.accounts.length
              ? `${filters.accounts.length} account${filters.accounts.length === 1 ? '' : 's'}`
              : 'All accounts'}
          </button>
          {open === 'accounts' && (
            <div
              id={id + '-accounts'}
              className="fcat-popover"
              role="group"
              aria-label="Filter accounts"
            >
              <div className="fcat-popover-title">
                <strong>Accounts</strong>
                <button onClick={() => onChange({ ...filters, accounts: [] })}>Clear</button>
              </div>
              <label className="fcat-option">
                <input
                  type="checkbox"
                  checked={!filters.accounts.length}
                  onChange={() => onChange({ ...filters, accounts: [] })}
                />
                <span>All accounts</span>
              </label>
              <div className="fcat-options">
                {accounts.map((account) => (
                  <label className="fcat-option" key={account.id}>
                    <input
                      type="checkbox"
                      checked={filters.accounts.includes(account.id)}
                      onChange={() => select('accounts', account.id)}
                    />
                    <span>
                      {account.name}
                      <small>{account.description}</small>
                    </span>
                  </label>
                ))}
              </div>
              {!accounts.length && <p>No connected accounts.</p>}
              <button
                className="fcat-done"
                onClick={() => {
                  setOpen(null);
                  trigger.current?.focus();
                }}
              >
                Done
              </button>
            </div>
          )}
        </div>
        <div className="fcat-filter">
          <button
            type="button"
            aria-expanded={open === 'categories'}
            aria-controls={id + '-categories'}
            onClick={(event) => toggle('categories', event.currentTarget)}
          >
            <img src={chevronIcon} alt="" />
            {filters.categories.length
              ? `${filters.categories.length} categor${filters.categories.length === 1 ? 'y' : 'ies'}`
              : 'All categories'}
          </button>
          {open === 'categories' && (
            <div
              id={id + '-categories'}
              className="fcat-popover"
              role="group"
              aria-label="Filter categories"
            >
              <div className="fcat-popover-title">
                <strong>Categories</strong>
                <button onClick={() => onChange({ ...filters, categories: [] })}>Clear</button>
              </div>
              <label className="fcat-option">
                <input
                  type="checkbox"
                  checked={!filters.categories.length}
                  onChange={() => onChange({ ...filters, categories: [] })}
                />
                <span>All categories</span>
              </label>
              <div className="fcat-options">
                {categories.map((category) => (
                  <label className="fcat-option" key={category}>
                    <input
                      type="checkbox"
                      checked={filters.categories.includes(category)}
                      onChange={() => select('categories', category)}
                    />
                    <span>{category}</span>
                  </label>
                ))}
              </div>
              {!categories.length && <p>No categories in this period.</p>}
              <button
                className="fcat-done"
                onClick={() => {
                  setOpen(null);
                  trigger.current?.focus();
                }}
              >
                Done
              </button>
            </div>
          )}
        </div>
        <div className="fcat-filter fcat-extra">
          <button
            type="button"
            aria-expanded={open === 'extra'}
            aria-controls={id + '-extra'}
            onClick={(event) => toggle('extra', event.currentTarget)}
          >
            <img src={filterIcon} alt="" />
            Filters{extraCount > 0 ? ` (${extraCount})` : ''}
          </button>
          {open === 'extra' && (
            <form
              id={id + '-extra'}
              className="fcat-popover fcat-date-filters"
              aria-label="Additional activity filters"
              onSubmit={event => {
                event.preventDefault();
                if (!extra.start || !extra.end || extra.start > extra.end) return;
                onChange({ ...filters, ...extra });
                setOpen(null);
                trigger.current?.focus();
              }}
            >
              <div className="fcat-popover-title">
                <strong>Filter activity</strong>
                <button type="button" onClick={() => setExtra({ ...defaultPeriod, mode: '' })}>Reset</button>
              </div>
              <label className="fcat-date-field">
                Month
                <input type="month" min="0001-01" max="9999-12" value={selectedMonth}
                  onInput={event => {
                    if (event.currentTarget.validity.valid && /^\d{4}-\d{2}$/.test(event.currentTarget.value))
                      setExtra({ ...extra, ...calendarMonth(event.currentTarget.value) });
                  }} />
              </label>
              <div className="fcat-date-range">
                <label className="fcat-date-field">Start date
                  <input type="date" required min="0001-01-01" max="9999-12-31" value={extra.start}
                    onInput={event => setExtra({ ...extra, start: event.currentTarget.value })} />
                </label>
                <label className="fcat-date-field">End date
                  <input type="date" required min={extra.start || '0001-01-01'} max="9999-12-31" value={extra.end}
                    onInput={event => setExtra({ ...extra, end: event.currentTarget.value })} />
                </label>
              </div>
              {extra.start && extra.end && extra.start > extra.end && <p role="alert">End date must be on or after start date.</p>}
              <fieldset className="fcat-type-options"><legend>Show activity</legend>
              {modes.map((mode) => (
                <label className="fcat-option" key={mode.value}>
                  <input
                    type="radio"
                    name={id + '-mode'}
                    checked={extra.mode === mode.value}
                    onChange={() => setExtra({ ...extra, mode: mode.value })}
                  />
                  <span>{mode.label}</span>
                </label>
              ))}
              </fieldset>
              <button
                type="submit"
                className="fcat-done"
                disabled={!extra.start || !extra.end || extra.start > extra.end}
              >
                Apply filters
              </button>
            </form>
          )}
        </div>
        {restricted && (
          <button className="fcat-clear" type="button" onClick={onClear}>
            Clear filters
          </button>
        )}
        <span className="fcat-count" role="status">
          {error
            ? 'Activity unavailable'
            : loading
              ? 'Loading…'
              : `${count} ${count === 1 ? 'transaction' : 'transactions'}`}
        </span>
      </div>
      <div className="fcat-mobile-modes" aria-label="Activity type">
        {modes.map((mode) => (
          <button
            key={mode.value}
            aria-pressed={filters.mode === mode.value}
            onClick={() => onChange({ ...filters, mode: mode.value })}
          >
            {mode.short}
          </button>
        ))}
      </div>
    </div>
  );
}
