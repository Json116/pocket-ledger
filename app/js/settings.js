// Settings screen: opened from the gear on Overview. Holds the Light/Dark theme
// switch. Navigation here is minimal; the app shell (build step 3) replaces it.
import { getTheme, setTheme } from './theme.js';

const overview = document.querySelector('#screen-overview');
const settings = document.querySelector('#screen-settings');
const themeButtons = settings.querySelectorAll('[data-theme-option]');

function show(screen) {
  overview.hidden = screen !== overview;
  settings.hidden = screen !== settings;
  window.scrollTo(0, 0);
}

function renderTheme() {
  const current = getTheme();
  for (const button of themeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.themeOption === current));
  }
}

document.querySelector('#open-settings').addEventListener('click', () => {
  renderTheme();
  show(settings);
});
document.querySelector('#close-settings').addEventListener('click', () => show(overview));

for (const button of themeButtons) {
  button.addEventListener('click', () => {
    setTheme(button.dataset.themeOption);
    renderTheme();
  });
}

renderTheme();
