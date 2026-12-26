// The app's language: which one is in use, and how texts get onto the page.
import en from './text/en.js';
import es from './text/es.js';

const STORAGE_KEY = 'language';
const TEXTS = { en, es };

let language = load();

function load() {
  let choice = null;
  try {
    choice = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage is blocked, so follow the browser.
  }
  if (Object.hasOwn(TEXTS, choice ?? '')) return choice;
  return navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

/** The text for a key in the current language, with each {word} replaced from `values`. */
export const t = (key, values = {}) =>
  (TEXTS[language][key] ?? key).replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);

/** Writes a number's decimals the way the current language does: 1.5 or 1,5. */
export const localNumber = (text) => (language === 'es' ? text.replace('.', ',') : text);

/** A date and time, short, the way the current language writes them. */
export const localTime = (time) =>
  new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(
    time,
  );

/**
 * Puts a text on an element and remembers its key, so that changing the language updates it.
 * In index.html, the attribute data-i18n does the same.
 */
export function say(id, key, values) {
  const element = document.getElementById(id);
  const text = t(key, values);
  if (element.dataset.i18n !== key) element.dataset.i18n = key;
  if (element.textContent !== text) element.textContent = text;
}

/** Fills in every element that has a data-i18n key, or data-i18n-label for its accessible name. */
export function translatePage() {
  document.documentElement.lang = language;
  document.title = t('title');
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const element of document.querySelectorAll('[data-i18n-label]')) {
    element.setAttribute('aria-label', t(element.dataset.i18nLabel));
  }
}

/** Connects the language switch. `changed` runs after the page has been translated again. */
export function setUpLanguageSwitch(changed) {
  for (const option of document.querySelectorAll('input[name=language]')) {
    option.checked = option.value === language;
    option.addEventListener('change', () => {
      language = option.value;
      try {
        localStorage.setItem(STORAGE_KEY, language);
      } catch {
        // The choice still holds until the page is closed.
      }
      translatePage();
      changed();
    });
  }
}
