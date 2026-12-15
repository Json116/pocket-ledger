// Shared components from the "Bold Cards" design (styles in css/components.css).
// Each function returns a DOM element.
import { h, icon } from './dom.js';

export const CATEGORY_COLORS = ['indigo', 'green', 'orange', 'blue', 'purple', 'amber', 'teal', 'pink'];

/** Screen header: title on the left (optionally after a back button), buttons on the right. */
export function screenHeader({ title, leading = null, actions = [] }) {
  return h('header', { class: 'screen-header' },
    h('div', { class: 'screen-header-start' }, leading, h('h1', { class: 'screen-title' }, title)),
    actions.length ? h('div', { class: 'header-actions' }, actions) : null);
}

/** 44px square white header button with an icon (gear, back). */
export function headerButton({ iconName, label, onClick }) {
  return h('button', { class: 'header-button', type: 'button', 'aria-label': label, onClick }, icon(iconName));
}

/** "‹ Dec 2026 ›" month switcher. */
export function monthSwitcher({ label, onPrevious, onNext }) {
  return h('div', { class: 'month-switcher', role: 'group', 'aria-label': 'Month' },
    h('button', { type: 'button', 'aria-label': 'Previous month', onClick: onPrevious }, icon('chevron-left')),
    h('span', { class: 'month-label num', 'aria-live': 'polite' }, label),
    h('button', { type: 'button', 'aria-label': 'Next month', onClick: onNext }, icon('chevron-right')));
}

/** Range pills on the hero card (1M, 3M, 1Y, All). */
export function rangeSelector({ options = ['1M', '3M', '1Y', 'All'], selected, onSelect }) {
  const group = h('div', { class: 'range-selector', role: 'group', 'aria-label': 'Chart range' });
  for (const option of options) {
    group.append(h('button', {
      class: 'range-option',
      type: 'button',
      'aria-pressed': String(option === selected),
      onClick: (event) => {
        for (const b of group.children) b.setAttribute('aria-pressed', String(b === event.currentTarget));
        onSelect?.(option);
      },
    }, h('span', {}, option)));
  }
  return group;
}

/** The bold indigo hero card: label, big value, change chip, optional chart and ranges. */
export function heroCard({ label, value, chip = null, chart = null, ranges = null }) {
  return h('section', { class: 'hero', 'aria-label': label },
    h('p', { class: 'hero-label' }, label),
    h('p', { class: 'hero-value num' }, value),
    chip ? h('span', { class: 'hero-chip num' }, chip) : null,
    chart ? h('div', { class: 'hero-chart' }, chart) : null,
    ranges ? rangeSelector(ranges) : null);
}

/** White summary card. */
export function card(...children) {
  return h('section', { class: 'card' }, children);
}

/** Section title with an optional accent link on the right ("See all", "Manage"). */
export function sectionHeader(title, link = null) {
  return h('div', { class: 'section-header' },
    h('h2', { class: 'section-title' }, title),
    link ? h('button', { class: 'section-link', type: 'button', onClick: link.onClick }, link.text) : null);
}

/** Rounded white group of rows with dividers. */
export function listGroup(...rows) {
  return h('div', { class: 'list-group' }, rows);
}

/** Coloured icon tile. color: one of CATEGORY_COLORS, or 'debt'. */
export function iconTile(iconName, color = 'indigo', { small = false } = {}) {
  return h('span', { class: ['icon-tile', small && 'icon-tile-small', color && `cat-${color}`] }, icon(iconName));
}

/**
 * List row (accounts, holdings, transactions): icon tile, name + secondary line,
 * amount + secondary line. Tappable when onClick is given.
 * amountSubTone: 'positive' | 'warning' | 'negative' | 'muted'.
 */
export function listRow({ iconName, color, title, subtitle, amount, amountSub, amountSubTone = 'muted', onClick }) {
  const content = [
    iconName ? iconTile(iconName, color) : null,
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title' }, title),
      subtitle ? h('div', { class: 'row-subtitle' }, subtitle) : null),
    amount != null || amountSub ? h('div', { class: 'row-end' },
      amount != null ? h('div', { class: 'row-amount num' }, amount) : null,
      amountSub ? h('div', { class: ['row-amount-sub', 'num', `tone-${amountSubTone}`] }, amountSub) : null) : null,
  ];
  return onClick
    ? h('button', { class: 'list-row list-row-button', type: 'button', onClick }, content)
    : h('div', { class: 'list-row' }, content);
}

/** A list row holding a label and any control or value on the right. */
export function settingRow(label, control) {
  return h('div', { class: 'list-row' }, h('div', { class: 'row-main row-title' }, label), control);
}

/** A whole row that is a button. tone: 'accent' | 'negative'. */
export function rowButton(text, { tone = 'accent', onClick } = {}) {
  return h('button', { class: ['row-button', tone === 'negative' && 'row-button-negative'], type: 'button', onClick }, text);
}

/** Pill chip. tone: 'neutral' | 'positive' | 'warning' | 'negative'. */
export function chip(text, tone = 'neutral') {
  return h('span', { class: ['chip', 'num', tone !== 'neutral' && `chip-${tone}`] }, text);
}

export function chipRow(...chips) {
  return h('div', { class: 'chip-row' }, chips);
}

/** Friendly, short empty state. */
export function emptyState({ title, text }) {
  return h('div', { class: 'empty-state' },
    h('p', { class: 'empty-title' }, title),
    text ? h('p', { class: 'empty-text' }, text) : null);
}

/** Segmented control: options [{ value, label }]. */
export function segmented({ label, options, selected, onChange }) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const option of options) {
    group.append(h('button', {
      type: 'button',
      dataset: { value: option.value },
      'aria-pressed': String(option.value === selected),
      onClick: (event) => {
        for (const b of group.children) b.setAttribute('aria-pressed', String(b === event.currentTarget));
        onChange?.(option.value);
      },
    }, option.label));
  }
  return group;
}

export function button(text, { secondary = false, onClick } = {}) {
  return h('button', { class: ['button', secondary && 'button-secondary'], type: 'button', onClick }, text);
}

export function footnote(text, props = {}) {
  return h('p', { class: 'footnote', ...props }, text);
}

// ---------- Form fields (white rows inside a list group, used in sheets) ----------

let fieldCount = 0;

/** A labelled field row. control is an input/select element. */
export function fieldRow(label, control) {
  if (!control.id) control.id = `field-${(fieldCount += 1)}`;
  return h('div', { class: 'field-row' }, h('label', { class: 'field-label', for: control.id }, label), control);
}

/** Amount input: opens the number keypad on iPhone. */
export function amountInput(props = {}) {
  return h('input', {
    class: 'field-control field-amount num', type: 'text', inputmode: 'decimal',
    autocomplete: 'off', placeholder: '0.00', ...props,
  });
}

export function textInput(props = {}) {
  return h('input', { class: 'field-control', type: 'text', autocomplete: 'off', ...props });
}

export function dateInput(props = {}) {
  return h('input', { class: 'field-control', type: 'date', ...props });
}

/** options: [{ value, label }] */
export function selectInput(options, { value, ...props } = {}) {
  const select = h('select', { class: 'field-control', ...props },
    options.map((o) => h('option', { value: o.value }, o.label)));
  if (value != null) select.value = value;
  return select;
}

/**
 * Stacked bar (budget summary): segments [{ color, value, label }], each sized by its
 * share of the total. Sizes are set through the style object (allowed by the CSP).
 */
export function stackedBar(segments, { label } = {}) {
  const bar = h('div', { class: 'stacked-bar', role: 'img', 'aria-label': label });
  for (const segment of segments) {
    if (!(segment.value > 0)) continue;
    const el = h('span', { class: ['stacked-segment', `cat-${segment.color}`], title: segment.label });
    el.style.flexGrow = String(segment.value);
    bar.append(el);
  }
  return bar;
}

/** Inline error message for a form (announced to screen readers). */
export function formError() {
  return h('p', { class: 'form-error', role: 'alert', hidden: true });
}

/**
 * Category tile in the Budget grid. status: { text, tone } (tone: positive | warning |
 * negative | muted). bar: percent 0-100, or null for no bar. over: bar turns negative.
 */
export function categoryTile({ iconName, color, name, status, amount, budget, bar = null, over = false, onClick }) {
  let barEl = null;
  if (bar != null) {
    const fill = h('span', { class: ['tile-bar-fill', over && 'tile-bar-over'] });
    fill.style.width = `${bar}%`;
    barEl = h('span', { class: 'tile-bar', 'aria-hidden': 'true' }, fill);
  }
  return h('button', { class: ['category-tile', color && `cat-${color}`], type: 'button', onClick },
    h('span', { class: 'tile-top' },
      iconTile(iconName, color, { small: true }),
      status ? h('span', { class: ['tile-status', 'num', `tone-${status.tone}`] }, status.text) : null),
    h('span', { class: 'tile-name' }, name),
    h('span', { class: 'tile-amount num' }, amount, budget ? h('span', { class: 'tile-budget' }, ` / ${budget}`) : null),
    barEl);
}

export function categoryGrid(...tiles) {
  return h('div', { class: 'category-grid' }, tiles);
}

/** A field with its label above the control (pickers). */
export function fieldBlock(label, control) {
  return h('div', { class: 'field-block' }, h('p', { class: 'field-label', 'aria-hidden': 'true' }, label), control);
}

/** One-of-many picker of buttons (aria-pressed); options: [{ value, label, content, className }]. */
function pickerGrid({ label, options, selected, onChange, className }) {
  const group = h('div', { class: ['picker-grid', className], role: 'group', 'aria-label': label });
  for (const option of options) {
    group.append(h('button', {
      class: ['picker-option', option.className],
      type: 'button',
      'aria-label': option.label,
      'aria-pressed': String(option.value === selected),
      dataset: { value: option.value },
      onClick: (event) => {
        for (const b of group.children) b.setAttribute('aria-pressed', String(b === event.currentTarget));
        onChange?.(option.value);
      },
    }, option.content));
  }
  return group;
}

const COLOR_NAMES = {
  indigo: 'Indigo', green: 'Green', orange: 'Orange', blue: 'Blue',
  purple: 'Purple', amber: 'Amber', teal: 'Teal', pink: 'Pink',
};

/** The eight category colours as round swatches. */
export function colorPicker({ selected, onChange }) {
  return pickerGrid({
    label: 'Colour',
    className: 'color-picker',
    selected,
    onChange,
    options: CATEGORY_COLORS.map((c) => ({
      value: c, label: COLOR_NAMES[c], content: h('span', { class: ['swatch', `cat-${c}`] }),
    })),
  });
}

/** Category icons, shown in the chosen colour. Call setColor(color) to recolour. */
export function iconPicker({ icons, labels = {}, selected, color, onChange }) {
  const grid = pickerGrid({
    label: 'Icon',
    className: ['icon-picker', `cat-${color}`].join(' '),
    selected,
    onChange,
    options: icons.map((name) => ({ value: name, label: labels[name] ?? name, content: iconTile(name, null, { small: true }) })),
  });
  grid.setColor = (next) => {
    grid.classList.remove(...CATEGORY_COLORS.map((c) => `cat-${c}`));
    grid.classList.add(`cat-${next}`);
  };
  return grid;
}
