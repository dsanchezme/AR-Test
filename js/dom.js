// Small helpers for reading and writing the page, and for formatting numbers.

/** Finds an element by its id. */
export const $ = (id) => document.getElementById(id);
/** Sets an element's text, but only when it changed, since this runs on every frame. */
export const set = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
/** Whether a sensor value is a usable number. Browsers send null for values they lack. */
export const has = (v) => typeof v === 'number' && Number.isFinite(v);
/** A number with fixed decimals and a unit, or 'Not available'. Never shows a negative zero. */
export const num = (v, digits, unit = '') =>
  has(v) ? v.toFixed(digits).replace(/^-(0(\.0*)?)$/, '$1') + unit : 'Not available';
/** A whole-degree heading from 0° to 359°. */
export const degrees = (v) => `${Math.round(v) % 360}°`;

/** A length in metres, shown in centimetres below one metre. */
export const distance = (m) => (Math.round(m * 100) < 100 ? `${Math.round(m * 100)} cm` : `${m.toFixed(2)} m`);
