// Shows a room's plan with its measurements, keeps the last one in this browser and saves it as a picture.
import { signedArea, straighten, wallLengths } from './geometry.js';
import { $, set, distance, num } from './dom.js';
import { t } from './i18n.js';

const STORAGE_KEY = 'room-plan';
const SIZE = 400; // width and height of the drawing
const MARGIN = 74; // room for the labels
const LABEL_GAP = 22; // from a wall to the middle of its label
const PICTURE_SCALE = 3;
const PAPER = '#ffffff'; // fixed colours, so that the saved picture is the same in dark mode
const INK = '#14211f';
const FLOOR = '#dcebe8';

let corners = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const valid = saved?.length >= 3 && saved.every((point) => point.length === 2 && point.every(Number.isFinite));
    return valid ? saved : null;
  } catch {
    return null; // storage is blocked or holds something unreadable
  }
}

const node = (name, attributes, text = '') => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.textContent = text;
  return element;
};

function draw() {
  const turned = straighten(corners);
  const lengths = wallLengths(turned);
  const [xs, zs] = [turned.map(([x]) => x), turned.map(([, z]) => z)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const scale = (SIZE - 2 * MARGIN) / Math.max(right - left, bottom - top);
  const height = (bottom - top) * scale + 2 * MARGIN;
  const place = ([x, z]) => [(x - left) * scale + (SIZE - (right - left) * scale) / 2, (z - top) * scale + MARGIN];
  const drawn = turned.map(place);
  const clockwise = Math.sign(signedArea(turned));

  const picture = $('plan-picture');
  picture.setAttribute('viewBox', `0 0 ${SIZE} ${height}`);
  picture.replaceChildren(
    node('rect', { width: SIZE, height, fill: PAPER }),
    node('polygon', {
      points: drawn.join(' '),
      fill: FLOOR,
      stroke: INK,
      'stroke-width': 5,
      'stroke-linejoin': 'round',
    }),
    ...drawn.map(([x, y], i) => {
      const [nextX, nextY] = drawn[(i + 1) % drawn.length];
      const drawnLength = Math.hypot(nextX - x, nextY - y);
      const [outX, outY] = [((nextY - y) / drawnLength) * clockwise, ((x - nextX) / drawnLength) * clockwise];
      return node(
        'text',
        {
          // Labels are wider than they are high, so they need more space beside a wall than above it.
          x: (x + nextX) / 2 + outX * (LABEL_GAP + 14),
          y: (y + nextY) / 2 + outY * LABEL_GAP,
          fill: INK,
          'font-family': 'system-ui, sans-serif',
          'font-size': 15,
          'font-weight': 600,
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
        },
        distance(lengths[i]),
      );
    }),
  );
  const perimeter = lengths.reduce((sum, length) => sum + length, 0);
  set('plan-area', num(Math.abs(signedArea(corners)), 1, ' m²'));
  set('plan-perimeter', distance(perimeter));
}

async function savePicture() {
  const picture = $('plan-picture');
  const { width, height } = picture.viewBox.baseVal;
  const copy = picture.cloneNode(true);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', width * PICTURE_SCALE);
  copy.setAttribute('height', height * PICTURE_SCALE);
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d').drawImage(image, 0, 0);
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `${t('planFile')}.png`;
  link.click();
}

const open = () => {
  draw();
  $('plan').showModal();
};

/** Keeps the corners of a room and shows its plan. */
export function showPlan(room) {
  corners = room;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(corners));
  } catch {
    // The plan can still be seen and saved as a picture until the page is closed.
  }
  $('open-plan').hidden = false;
  open();
}

/** Connects the plan's buttons and offers the last plan, if there is one. */
export function setUpPlan() {
  $('open-plan').hidden = !corners;
  $('open-plan').addEventListener('click', open);
  $('plan-save').addEventListener('click', savePicture);
  $('plan-close').addEventListener('click', () => $('plan').close());
}
