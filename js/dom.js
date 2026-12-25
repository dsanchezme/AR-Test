// Small helpers for reading and writing the page, and for formatting numbers.

export const $ = (id) => document.getElementById(id);
export const set = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
export const has = (v) => typeof v === 'number' && Number.isFinite(v);
export const num = (v, digits, unit = '') =>
  has(v) ? v.toFixed(digits).replace(/^-(0(\.0*)?)$/, '$1') + unit : 'Not available';
export const degrees = (v) => `${Math.round(v) % 360}°`;
