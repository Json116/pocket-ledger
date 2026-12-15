// Budget charts, built from plain elements (styles in css/charts.css). Sizes are set
// through the style object (allowed by the CSP). Every value is also in text: bar
// labels, the readout line, and a table for screen readers.
import { h } from './dom.js';

/**
 * Horizontal bars, largest first. rows: [{ name, color, amount, detail, value, onClick }]
 * where value sets the bar length (the largest fills the width).
 */
export function horizontalBars(rows, { label }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  return h('div', { class: 'hbars', role: 'list', 'aria-label': label },
    rows.map((row) => {
      const fill = h('span', { class: ['hbar-fill', `cat-${row.color}`] });
      fill.style.width = `${max > 0 ? (row.value * 100) / max : 0}%`;
      return h('button', {
        class: 'hbar', type: 'button', role: 'listitem', onClick: row.onClick,
        'aria-label': `${row.name}: ${row.amount}, ${row.detail}`,
      },
      h('span', { class: 'hbar-text' },
        h('span', { class: 'hbar-name' }, row.name),
        h('span', { class: 'hbar-amount num' }, row.amount, h('span', { class: 'hbar-detail' }, ` · ${row.detail}`))),
      h('span', { class: 'hbar-track', 'aria-hidden': 'true' }, fill));
    }));
}

/**
 * Paired bars per period on one axis (e.g. income and spending per month).
 *   series   [{ key, name, className }] (className sets the bar colour)
 *   points   [{ label, longLabel, values: { [key]: number } }]
 *   ticks    axis values from 0 up (the last is the top); tickLabel(value) -> text
 *   selected index of the highlighted period; readout(point) -> text shown above
 */
export function pairedBars({ label, series, points, ticks, tickLabel, valueLabel, selected, readout }) {
  const top = ticks.at(-1) || 1;
  const readoutEl = h('p', { class: 'chart-readout num', 'aria-live': 'polite' }, readout(points[selected]));
  const grid = h('div', { class: 'chart-grid', 'aria-hidden': 'true' },
    ticks.map((tick) => {
      const line = h('span', { class: 'chart-gridline' }, h('span', { class: 'chart-tick num' }, tickLabel(tick)));
      line.style.bottom = `${(tick * 100) / top}%`;
      return line;
    }));
  const groups = h('div', { class: 'chart-groups' });
  points.forEach((point, index) => {
    const bars = series.map((s) => {
      const value = point.values[s.key];
      const bar = h('span', { class: ['chart-bar', s.className, value > 0 && 'has-value'] });
      bar.style.height = `${Math.min(100, (value * 100) / top)}%`;
      return bar;
    });
    groups.append(h('button', {
      class: 'chart-group', type: 'button',
      'aria-pressed': String(index === selected),
      'aria-label': `${point.longLabel}: ${series.map((s) => `${s.name} ${valueLabel(point.values[s.key])}`).join(', ')}`,
      onClick: (event) => {
        for (const b of groups.children) b.setAttribute('aria-pressed', String(b === event.currentTarget));
        readoutEl.textContent = readout(point);
      },
    }, h('span', { class: 'chart-group-bars' }, bars), h('span', { class: 'chart-label' }, point.label)));
  });

  return h('figure', { class: 'chart', 'aria-label': label },
    h('div', { class: 'chart-legend', 'aria-hidden': 'true' },
      series.map((s) => h('span', { class: 'chart-legend-item' }, h('span', { class: ['chart-swatch', s.className] }), s.name))),
    readoutEl,
    h('div', { class: 'chart-plot' }, grid, groups),
    // The same numbers as a table, for screen readers.
    h('table', { class: 'visually-hidden' },
      h('caption', {}, label),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Month'), series.map((s) => h('th', { scope: 'col' }, s.name)))),
      h('tbody', {}, points.map((p) => h('tr', {},
        h('th', { scope: 'row' }, p.longLabel),
        series.map((s) => h('td', {}, valueLabel(p.values[s.key]))))))));
}
