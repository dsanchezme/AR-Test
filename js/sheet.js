// The sheet over the camera view, for help and for confirming an exit. Browser dialogs cannot be seen there.
import { $ } from './dom.js';
import { t, say } from './i18n.js';

const STORAGE_KEY = 'help-seen';

let answer = null; // what to do when the person chooses to leave, or null for help
let opener = null; // what had the focus before

function open(title, lines, stay) {
  opener = document.activeElement;
  say('sheet-title', title);
  say('sheet-stay', stay);
  $('sheet-steps').replaceChildren(
    ...lines.map((key) => Object.assign(document.createElement('li'), { textContent: t(key) })),
  );
  $('sheet-steps').classList.toggle('single', lines.length === 1);
  $('sheet-leave').hidden = !answer;
  $('sheet').hidden = false;
  $('sheet-stay').focus();
}

/** Closes the sheet, whatever it shows. */
export function closeSheet() {
  $('sheet').hidden = true;
  answer = null;
  opener?.focus?.();
  opener = null;
}

/** Shows how a tool works. `title` and `steps` are text keys. */
export function showHelp({ title, steps }) {
  answer = null;
  open(title, steps, 'helpClose');
}

/** Shows how a tool works, but only the first time that it is opened in this browser. */
export function showHelpOnce(name, tool) {
  try {
    const seen = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? [];
    if (seen.includes(name)) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...seen, name]));
  } catch {
    // Storage is blocked, so the help is shown every time.
  }
  showHelp(tool);
}

/** Asks before work is lost. `leave` runs if the person confirms. */
export function confirmLeaving(leave) {
  answer = leave;
  open('leaveTitle', ['leaveText'], 'leaveCancel');
}

/** Connects the sheet's buttons. */
export function setUpSheet() {
  $('sheet-stay').addEventListener('click', closeSheet);
  $('sheet-leave').addEventListener('click', () => {
    const leave = answer;
    closeSheet();
    leave?.();
  });
}
