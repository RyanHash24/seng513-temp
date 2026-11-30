import { requestError } from './requestError';
import { useState } from 'react';

type Item = { id: number; name: string };

export default function BudgetCategoryOrder<T extends Item>({ categories, onApply }: {
  categories: T[];
  onApply: (ordered: T[]) => void | Promise<void>;
}) {
  const [order, setOrder] = useState<T[] | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!order) return categories.length < 2 ? null : <button type="button" className="budget-order-open"
    onClick={() => { setOrder([...categories]); setError(''); }}>Reorder categories</button>;

  function move(from: number, to: number) {
    setOrder(current => {
      if (!current || to < 0 || to >= current.length || from < 0 || from >= current.length) return current;
      const next = [...current];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }
  async function apply() {
    if (!order || busy) return;
    setBusy(true);
    try { await onApply(order); setOrder(null); }
    catch (cause) { setError(requestError(cause, 'Unable to save your category order.')); }
    finally { setBusy(false); }
  }
  return <section className="budget-order" aria-label="Reorder categories">
    <p>Drag categories or use the arrows to change their order.</p>
    <ol>{order.map((item, index) => <li key={item.id} draggable={!busy}
      onDragStart={() => setDragged(index)} onDragOver={event => event.preventDefault()}
      onDrop={event => { event.preventDefault(); if (dragged !== null) move(dragged, index); setDragged(null); }}
      onDragEnd={() => setDragged(null)}>
      <span>{item.name}</span>
      <button type="button" disabled={busy || index === 0} aria-label={`Move ${item.name} up`} onClick={() => move(index, index - 1)}>↑</button>
      <button type="button" disabled={busy || index === order.length - 1} aria-label={`Move ${item.name} down`} onClick={() => move(index, index + 1)}>↓</button>
    </li>)}</ol>
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy} onClick={() => setOrder(null)}>Cancel reorder</button>
    <button type="button" disabled={busy} onClick={apply}>Apply order</button>
  </section>;
}
