// The list of recent measurements and room plans, kept in this browser.
import { signedArea } from './geometry.js';
import { $, distance, num } from './dom.js';
import { t, localTime } from './i18n.js';
import { drawPlan, openPlan, validPlan } from './plan.js';
import { showToast } from './toast.js';

const STORAGE_KEY = 'recent';
const OLD_PLAN_KEY = 'room-plan'; // where earlier versions kept a single plan
const MOST = 30;

// Newest first. An entry has the `time` it was made, or null if unknown, and either the `corners` of a room, or
// the `tool` (a key of NAMES) and its `lengths`: { length, unsure }, in metres.
const NAMES = { aim: 'aimOpen', wall: 'wallOpen', touch: 'touchOpen' };

const validLengths = ({ tool, lengths }) =>
  Object.hasOwn(NAMES, tool) &&
  Array.isArray(lengths) &&
  lengths.length > 0 &&
  lengths.every((item) => Number.isFinite(item?.length));
const valid = (entry) => !!entry && (validPlan(entry.corners) || validLengths(entry));

let entries = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved)) return saved.filter(valid);
    const corners = JSON.parse(localStorage.getItem(OLD_PLAN_KEY));
    return validPlan(corners) ? [{ time: null, corners }] : [];
  } catch {
    return []; // storage is blocked or holds something unreadable
  }
}

function change(next) {
  entries = next.slice(0, MOST);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    localStorage.removeItem(OLD_PLAN_KEY);
  } catch {
    // The list still holds until the page is closed.
  }
  renderRecent();
}

const create = (name, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(name), properties);
  element.append(...children);
  return element;
};

const lengthTexts = ({ lengths }) =>
  lengths.map(({ length, unsure }) => distance(length, 1) + (unsure ? ' ?' : '')).join(' · ');

function describe(entry) {
  const name = t(entry.corners ? 'planTitle' : NAMES[entry.tool]);
  const details = entry.time ? `${name}, ${localTime(entry.time)}` : name;
  const value = entry.corners ? num(Math.abs(signedArea(entry.corners)), 1, ' m²') : lengthTexts(entry);
  return create('span', {}, create('strong', { textContent: value }), create('span', { textContent: details }));
}

function row(entry) {
  let content = describe(entry);
  if (entry.corners) {
    const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    picture.setAttribute('aria-hidden', 'true');
    drawPlan(picture, entry.corners, { labels: false });
    content = create('button', { className: 'open' }, picture, content);
    content.addEventListener('click', () => openPlan(entry.corners));
  }
  const remove = create('button', { className: 'remove' });
  remove.setAttribute('aria-label', t('recentDelete'));
  remove.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#icon-delete" /></svg>';
  remove.addEventListener('click', () => {
    const before = entries;
    change(entries.filter((other) => other !== entry));
    showToast('recentDeleted', {}, () => change(before));
  });
  return create('li', {}, content, remove);
}

/** Draws the list again, for example after the language changed. */
export function renderRecent() {
  $('recent').hidden = !entries.length;
  $('recent-list').replaceChildren(...entries.map(row));
}

/** Keeps the lengths measured with one tool and says so. `lengths` can be empty. */
export function keepLengths(tool, lengths) {
  if (!lengths.length) return;
  const entry = { time: Date.now(), tool, lengths };
  change([entry, ...entries]);
  showToast('recentSaved', { lengths: lengthTexts(entry) });
}

/** Keeps the plan of a room. */
export const keepPlan = (corners) => change([{ time: Date.now(), corners }, ...entries]);
