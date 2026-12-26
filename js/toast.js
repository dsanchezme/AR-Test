// A short message at the bottom of the page that goes away by itself, with an optional way to undo.
import { $ } from './dom.js';
import { say } from './i18n.js';

const SHOWN = 6000; // milliseconds

let timer = null;
let undo = null;

/** Shows the text with this key. With `onUndo`, it also offers to undo. */
export function showToast(key, values, onUndo = null) {
  undo = onUndo;
  $('toast').hidden = false;
  say('toast-text', key, values);
  $('toast-undo').hidden = !undo;
  clearTimeout(timer);
  timer = setTimeout(() => ($('toast').hidden = true), SHOWN);
}

/** Connects the undo button. */
export function setUpToast() {
  $('toast-undo').addEventListener('click', () => {
    $('toast').hidden = true;
    undo?.();
  });
}
