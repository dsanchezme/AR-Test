// Small helpers for reading and writing the page, and for formatting numbers.
import { cardinal } from './math.js';
import { t, localNumber } from './i18n.js';

/** Finds an element by its id. */
export const $ = (id) => document.getElementById(id);
/**
 * Sets an element's text, but only when it changed, since this runs on every frame.
 * Use it for values. Use `say` from i18n.js for texts, so that they follow the language.
 */
export const set = (id, text) => {
  const element = $(id);
  delete element.dataset.i18n;
  if (element.textContent !== text) element.textContent = text;
};
/** Whether a sensor value is a usable number. Browsers send null for values they lack. */
export const has = (v) => typeof v === 'number' && Number.isFinite(v);
/** A number with fixed decimals and a unit, or a text for a missing value. Never shows a negative zero. */
export const num = (v, digits, unit = '') =>
  has(v) ? localNumber(v.toFixed(digits).replace(/^-(0(\.0*)?)$/, '$1')) + unit : t('notAvailable');
/** A latitude or longitude. It keeps the decimal point in every language, as maps expect. */
export const coordinate = (v) => v.toFixed(6);
/** A whole-degree heading from 0° to 359°. */
export const degrees = (v) => `${Math.round(v) % 360}°`;
/** A heading with its compass name, such as 90° East. */
export const direction = (v) => `${degrees(v)} ${t(cardinal(v))}`;

/** A length in metres, shown in centimetres below one metre. `digits` is for the centimetres. */
export const distance = (m, digits = 0) => (m < 0.995 ? num(m * 100, digits, ' cm') : num(m, 2, ' m'));
