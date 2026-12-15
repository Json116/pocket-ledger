// Tiny DOM helpers. Text is always added as text nodes (never innerHTML), so
// names and notes typed by the user can never be interpreted as code.

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Creates an element: h('div', { class: 'x', onClick: fn }, 'text', child).
 * Props: class (string or array), dataset (object), on<Event> (listener),
 * true -> empty attribute, null/false -> skipped, anything else -> attribute.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  appendChildren(el, children);
  return el;
}

export function appendChildren(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
}

/** An icon from the sprite: icon('plus'). Colour comes from the surrounding text. */
export function icon(name, className = 'icon') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `icons/icons.svg#${name}`);
  svg.append(use);
  return svg;
}

/** Replaces an element's children (arrays are flattened; null/false skipped, as in h()). */
export function setChildren(el, ...children) {
  el.replaceChildren();
  appendChildren(el, children);
}
