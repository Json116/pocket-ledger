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

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/**
 * Line chart with an area fill (balance history), on an axis from `min` to `max`
 * (the bottom and top gridlines, labelled). points: [{ x: 0-1 (position in time),
 * value, label (date text), valueText }], oldest first, at least two. The SVG
 * stretches to the card's width; the line keeps its thickness. Tap or drag across
 * it to read a point; the latest point is shown first.
 *   compare  also draw each point's `compare` value as a dashed line (valueText
 *            should then name both values)
 *   variant  'hero': colours for the indigo hero card
 *   legend   [{ name, dashed }] line samples under the chart
 */
export function lineChart({ points, label, min = 0, max, topLabel, bottomLabel, compare = false, variant = null, legend = null }) {
  const range = max - min || 1;
  const yOf = (v) => 100 - ((Math.min(Math.max(v, min), max) - min) * 100) / range;
  const xy = points.map((p) => [p.x * 100, yOf(p.value)]);
  const pathOf = (pairs) => pairs.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const line = pathOf(xy);

  const plot = svg('svg', { class: 'line-svg', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  plot.append(svg('path', { class: 'line-area', d: `${line} L100,100 L0,100 Z` }));
  // A second series (e.g. money invested) as a dashed line: told apart by its dash and
  // the legend, never by colour alone.
  if (compare) plot.append(svg('path', { class: 'line-path line-path-compare', d: pathOf(points.map((p) => [p.x * 100, yOf(p.compare)])), 'vector-effect': 'non-scaling-stroke' }));
  plot.append(svg('path', { class: 'line-path', d: line, 'vector-effect': 'non-scaling-stroke' }));
  const marker = h('span', { class: 'line-marker', 'aria-hidden': 'true' });
  const readout = h('p', { class: 'chart-readout num', 'aria-live': 'polite' });
  const select = (i) => {
    marker.style.left = `${xy[i][0]}%`;
    marker.style.top = `${xy[i][1]}%`;
    readout.textContent = `${points[i].label} · ${points[i].valueText}`;
  };
  const area = h('div', { class: 'line-plot' },
    h('span', { class: 'line-gridline line-gridline-top' }, h('span', { class: 'line-tick num' }, topLabel)),
    h('span', { class: 'line-gridline line-gridline-bottom' }, h('span', { class: 'line-tick num' }, bottomLabel)),
    plot, marker);
  const pick = (event) => {
    const box = area.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(points[best].x - x)) best = i; });
    select(best);
  };
  area.addEventListener('pointerdown', (event) => {
    pick(event);
    area.setPointerCapture?.(event.pointerId);
  });
  area.addEventListener('pointermove', (event) => { if (event.buttons || event.pointerType === 'touch') pick(event); });
  select(points.length - 1);
  const key = legend ? h('div', { class: 'chart-legend line-legend', 'aria-hidden': 'true' },
    legend.map(({ name, dashed }) => h('span', { class: 'chart-legend-item' }, h('span', { class: ['line-key', dashed && 'line-key-dashed'] }), name))) : null;
  return h('figure', { class: ['chart', 'line-chart', variant && `line-chart-${variant}`], role: 'img', 'aria-label': label }, readout, area, key);
}
