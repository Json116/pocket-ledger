// Temporary: theme switch for the design foundation preview. Deleted in build step 3,
// when the real light/dark setting goes into Settings.
import { getTheme, setTheme } from './theme.js';

const button = document.querySelector('#pv-theme-toggle');

function label() {
  button.textContent = getTheme() === 'dark' ? 'Switch to light' : 'Switch to dark';
}

button.addEventListener('click', () => {
  setTheme(getTheme() === 'dark' ? 'light' : 'dark');
  label();
});
label();
