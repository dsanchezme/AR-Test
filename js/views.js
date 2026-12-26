// The app's screens. Each has its own address, such as #/compass, so the phone's back button works.
import { $ } from './dom.js';

// The entry of the main menu that each screen belongs to.
const MENU = { measure: 'measure', compass: 'compass', settings: 'settings', phone: 'settings' };
const FIRST = 'measure';

const current = () => {
  const name = location.hash.replace(/^#\//, '');
  return Object.hasOwn(MENU, name) ? name : FIRST;
};

/** Shows the screen in the address, and follows it from then on. `changed` receives the name of each one shown. */
export function setUpViews(changed) {
  const show = () => {
    const name = current();
    for (const view of Object.keys(MENU)) $(`view-${view}`).hidden = view !== name;
    for (const link of document.querySelectorAll('#nav a')) {
      if (link.dataset.view === MENU[name]) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    changed(name);
  };
  window.addEventListener('hashchange', () => {
    show();
    scrollTo(0, 0);
    // Screen readers then announce the new screen.
    $(`view-${current()}`).querySelector('h1').focus({ preventScroll: true });
  });
  show();
}
