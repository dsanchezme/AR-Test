// Shows a room's plan with its measurements and saves it as a picture.
import { signedArea, straighten, wallLengths } from './geometry.js';
import { $, set, distance, num } from './dom.js';
import { t } from './i18n.js';

const SIZE = 400; // width and height of the drawing
const MARGIN = 74; // room for the labels
const SMALL_MARGIN = 40; // without labels
const LABEL_GAP = 22; // from a wall to the middle of its label
const PICTURE_SCALE = 3;
const PAPER = '#ffffff'; // fixed colours, so that the saved picture is the same in dark mode
const INK = '#14211f';
const FLOOR = '#dcebe8';

/** Whether something read from storage is a usable plan: at least three corners, each [x, z] in metres. */
export const validPlan = (corners) =>
  Array.isArray(corners) &&
  corners.length >= 3 &&
  corners.every((point) => point?.length === 2 && point.every(Number.isFinite));

const node = (name, attributes, text = '') => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.textContent = text;
  return element;
};

/** Draws a plan into an SVG element. Without `labels` it is a small picture of the shape only. */
export function drawPlan(picture, corners, { labels = true } = {}) {
  const margin = labels ? MARGIN : SMALL_MARGIN;
  const turned = straighten(corners);
  const lengths = wallLengths(turned);
  const [xs, zs] = [turned.map(([x]) => x), turned.map(([, z]) => z)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const scale = (SIZE - 2 * margin) / Math.max(right - left, bottom - top);
  const height = (bottom - top) * scale + 2 * margin;
  const place = ([x, z]) => [(x - left) * scale + (SIZE - (right - left) * scale) / 2, (z - top) * scale + margin];
  const drawn = turned.map(place);
  const clockwise = Math.sign(signedArea(turned));

  picture.setAttribute('viewBox', `0 0 ${SIZE} ${height}`);
  picture.replaceChildren(
    node('rect', { width: SIZE, height, fill: PAPER }),
    node('polygon', {
      points: drawn.join(' '),
      fill: FLOOR,
      stroke: INK,
      'stroke-width': labels ? 5 : 14,
      'stroke-linejoin': 'round',
    }),
    ...(labels ? drawn : []).map(([x, y], i) => {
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

/** Opens the plan of a room from its corners. */
export function openPlan(corners) {
  drawPlan($('plan-picture'), corners);
  set('plan-area', num(Math.abs(signedArea(corners)), 1, ' m²'));
  set('plan-perimeter', distance(wallLengths(corners).reduce((sum, length) => sum + length, 0)));
  $('plan').showModal();
}

/** Connects the plan's buttons. */
export function setUpPlan() {
  $('plan-save').addEventListener('click', savePicture);
  $('plan-close').addEventListener('click', () => $('plan').close());
}
