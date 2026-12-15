// Pull down at the top of a screen to refresh (as in iOS apps). The indicator is an
// element the screen places at its top; its text and classes change as you pull.
// Listeners are attached once to the document and act only while that element is
// on screen, so screens that redraw never pile up listeners.
import { h } from './dom.js';

const THRESHOLD = 72; // px of pull needed (about one list row)
let active = null;    // { indicator, onRefresh }
let startY = null;
let ready = false;

function reset() {
  startY = null;
  ready = false;
  if (active) active.indicator.classList.remove('is-pulling', 'is-ready');
}

function attach() {
  document.addEventListener('touchstart', (event) => {
    if (!active?.indicator.isConnected || window.scrollY > 0 || document.querySelector('.sheet-layer') || event.touches.length !== 1) return;
    startY = event.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (startY == null || !active?.indicator.isConnected) return;
    const pulled = event.touches[0].clientY - startY;
    if (pulled <= 0 || window.scrollY > 0) return reset();
    active.indicator.classList.add('is-pulling');
    ready = pulled >= THRESHOLD;
    active.indicator.classList.toggle('is-ready', ready);
    active.indicator.textContent = ready ? 'Release to update prices' : 'Pull to update prices';
  }, { passive: true });
  const end = () => {
    const run = ready && active?.indicator.isConnected ? active.onRefresh : null;
    reset();
    run?.();
  };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', reset, { passive: true });
}

/** Returns the indicator element to place at the top of the screen. */
export function pullToRefresh(onRefresh) {
  if (!active) attach();
  const indicator = h('p', { class: 'pull-indicator', 'aria-hidden': 'true' });
  active = { indicator, onRefresh };
  return indicator;
}
