import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import "./SpendingBreakdown.css";

const chartColors = [
  "light-dark(#147549, #61d98f)", // Mint
  "light-dark(#2165ae, #70aaff)", // Blue
  "light-dark(#a34c08, #ffab59)", // Orange
  "light-dark(#7549ac, #bd96f5)", // Violet
  "light-dark(#bd3542, #ff7d81)", // Coral
  "light-dark(#007a83, #4ed3d9)", // Cyan
  "light-dark(#886900, #f1d254)", // Gold
  "light-dark(#ac387e, #ee92ce)", // Pink
  "light-dark(#5b7722, #b1ce60)", // Olive
  "light-dark(#464fc4, #9d9bff)", // Indigo
];
type Group = { name: string; amount: number }; // Net spending in cents
const currency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
const percent = new Intl.NumberFormat('en-CA', { style: 'percent', maximumFractionDigits: 1 });
const money = (cents: number) => currency.format(cents / 100);

function point(turn: number, radius: number) {
  const angle = turn * 2 * Math.PI;
  return [50 + radius * Math.sin(angle), 50 - radius * Math.cos(angle)].join(' ');
}

function sector(start: number, end: number) {
  const largeArc = end - start > 0.5 ? 1 : 0;
  return `M ${point(start, 50)} A 50 50 0 ${largeArc} 1 ${point(end, 50)}
    L ${point(end, 38)} A 38 38 0 ${largeArc} 0 ${point(start, 38)} Z`;
}

export default function SpendingBreakdown({ groups }: { groups: Group[] }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const positive = groups.filter(group => group.amount > 0);
  const positiveTotal = positive.reduce((sum, group) => sum + group.amount, 0);
  const total = groups.reduce((sum, group) => sum + group.amount, 0);
  const names = positive.map(group => group.name).sort();
  let offset = 0;
  const slices = [];
  for (const group of positive) {
    const index = names.indexOf(group.name);
    const hue = ((index - chartColors.length) * 137.508 + 24) % 360;
    const color = chartColors[index] ?? `light-dark(oklch(49% 0.13 ${hue}), oklch(78% 0.13 ${hue}))`;
    const start = offset / positiveTotal;
    offset += group.amount;
    const share = percent.format(group.amount / positiveTotal);
    slices.push({ ...group, color, share, path: sector(start, offset / positiveTotal) });
  }
  const selected = slices.find(slice => slice.name === (hovered ?? focused));
  function followPointer(event: PointerEvent) {
    setCursor({ x: event.clientX, y: event.clientY });
  }
  useLayoutEffect(() => {
    if (!hovered || !cursor || !tooltip.current) return;
    const element = tooltip.current;
    const { width, height } = element.getBoundingClientRect();
    const left = Math.max(8, Math.min(cursor.x + 14, window.innerWidth - width - 8));
    const top = cursor.y + height + 22 > window.innerHeight ? cursor.y - height - 14 : cursor.y + 14;
    element.style.left = `${left}px`;
    element.style.top = `${Math.max(8, top)}px`;
  }, [cursor, hovered, selected]);
  return <div className="fc-breakdown">
    <div className="fc-breakdown-plot">
      <svg viewBox="0 0 100 100" role="group" aria-label="Spending proportions">
        <circle cx="50" cy="50" r="44" strokeWidth="12" fill="none" stroke="var(--fc-border)" />
        {slices.map(slice => {
          const events = { tabIndex: 0, role: 'img', 'aria-label': `${slice.name}, ${money(slice.amount)}, ${slice.share} of spending`,
            onPointerEnter: (event: PointerEvent) => { setHovered(slice.name); followPointer(event); },
            onPointerMove: followPointer, onPointerLeave: () => setHovered(null),
            onFocus: () => setFocused(slice.name), onBlur: () => setFocused(null),
            onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape') { setHovered(null); setFocused(null); } } };
          return slices.length === 1
            ? <circle key={slice.name} cx="50" cy="50" r="44" fill="none" stroke={slice.color} strokeWidth="12" {...events} />
            : <path key={slice.name} d={slice.path} fill={slice.color} {...events} />;
        })}
      </svg>
      <div className="fc-breakdown-center"><strong>{money(total)}</strong><span>spent this cycle</span></div>
      {selected && <div ref={tooltip} className={`fc-breakdown-tip${hovered && cursor ? ' fc-breakdown-tip-cursor' : ''}`} aria-hidden="true"><strong>{selected.name}</strong><span>{money(selected.amount)} · {selected.share} of spending</span></div>}
    </div>
    {groups.length ? <ul className="fc-breakdown-legend">{groups.map(group => {
      const slice = slices.find(item => item.name === group.name);
      return <li key={group.name} onPointerEnter={event => { setHovered(slice?.name ?? null); followPointer(event); }} onPointerMove={followPointer} onPointerLeave={() => setHovered(null)}>
        <i aria-hidden="true" style={{ background: slice?.color }} /><span>{group.name}</span><span>{money(group.amount)}</span>
      </li>;
    })}</ul> : <p>No spending this cycle.</p>}
    {groups.some(group => group.amount < 0) && <p>Shares use categories with positive net spending. The cycle total includes net refunds.</p>}
  </div>;
}
