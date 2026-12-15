// App shell: tab bar, screen navigation (hash routes, no page reloads) and the add button.
// Each screen module exports { render(view, ctx), onAdd?(ctx), addLabel? }.
import { h } from './ui/dom.js';
import { emptyState } from './ui/components.js';
import { parseRoute, tabFor } from './route.js';
import { isLocalDev } from './dev.js';
import overview from './screens/overview.js';
import budget from './screens/budget.js';
import investments from './screens/investments.js';
import accounts from './screens/accounts.js';
import account from './screens/account.js';
import { scheduleScreen as schedule } from './screens/mortgage.js';
import { holdingScreen as holding } from './screens/holding.js';
import settings from './screens/settings.js';
import recurring from './screens/recurring.js';
import categories from './screens/categories.js';
import gallery from './screens/gallery.js';

const screens = { overview, budget, investments, accounts, account, schedule, holding, settings, categories, recurring, gallery };

let currentName = null;
const ctx = { navigate, refresh: () => render() };

/** Draws the current screen again (e.g. after recurring items added transactions). */
export function refreshScreen() {
  return render();
}

/** Go to a screen by name ("account/<id>" for one with a parameter). */
export function navigate(name) {
  const hash = `#/${name}`;
  if (window.location.hash === hash) render();
  else window.location.hash = hash; // triggers render via hashchange
}

async function render() {
  const name = parseRoute(window.location.hash, { allowDev: isLocalDev() });
  const screen = screens[name];
  currentName = name;

  for (const tab of document.querySelectorAll('.tab')) {
    if (tab.dataset.tab === tabFor(name)) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }

  const add = document.querySelector('#add-button');
  add.hidden = !screen.onAdd;
  add.setAttribute('aria-label', screen.addLabel ?? 'Add');

  // Render into a fresh container, so a slow screen can never draw over a newer one.
  const main = document.querySelector('#screen');
  const view = h('div', { class: 'screen-view' });
  main.replaceChildren(view);
  main.classList.remove('screen-enter');
  void main.offsetWidth; // restart the enter animation
  main.classList.add('screen-enter');
  window.scrollTo(0, 0);

  try {
    await screen.render(view, ctx);
  } catch (error) {
    console.error(error);
    view.replaceChildren(emptyState({ title: 'Something went wrong', text: error.message }));
  }
}

export function startShell() {
  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => navigate(tab.dataset.tab));
  }
  document.querySelector('#add-button').addEventListener('click', () => {
    screens[currentName].onAdd?.(ctx);
  });
  window.addEventListener('hashchange', render);
  render();
}
