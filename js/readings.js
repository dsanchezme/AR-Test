// Shows the latest sensor values on the main page.
import { cardinal, headingOf, elevationOf } from './math.js';
import { $, set, has, num, degrees } from './dom.js';
import { state, viewAxes } from './sensors.js';

const POSITION_PROBLEMS = {
  waiting: 'Waiting for GPS. This can take up to a minute indoors.',
  blocked: 'Location is blocked. Allow it for this site in your browser settings, then reload.',
  'no-fix': 'No GPS fix yet. Check that location is on, and try near a window or outside.',
  insecure: 'Location and sensors only work when this page is opened over HTTPS.',
  unsupported: 'This browser does not provide location.',
};

function posture(view) {
  if (state.axes.z[2] > 0.8) return 'Flat, screen up';
  if (state.axes.z[2] < -0.8) return 'Flat, screen down';
  if (view.up[2] > 0.8) return 'Upright';
  if (view.up[2] < -0.8) return 'Upside down';
  if (Math.abs(view.right[2]) > 0.8) return 'On its side';
  return 'Tilted';
}

let renderQueued = false;
/** Redraws on the next frame, however many readings arrive before it. */
export function requestRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function render() {
  const view = viewAxes();
  if (view) {
    const heading = headingOf(view);
    set('heading', degrees(heading));
    set('cardinal', state.hasNorth ? cardinal(heading) : 'Relative, not north');
    $('card').setAttribute('transform', `rotate(${-heading})`);
    $('orientation-note').hidden = state.hasNorth;
    if (!state.hasNorth) set('orientation-note', 'This browser gives rotation without a compass, so 0° is not north.');
    set('posture', posture(view));
    set('elevation', num(elevationOf(view), 0, '°'));
    set('alpha', num(state.angles.alpha, 1, '°'));
    set('beta', num(state.angles.beta, 1, '°'));
    set('gamma', num(state.angles.gamma, 1, '°'));
  }
  set(
    'screen',
    (screen.orientation?.type ?? 'Not available').replace('-primary', '').replace('-secondary', ', reversed'),
  );

  const problem = POSITION_PROBLEMS[state.positionProblem];
  $('position-note').hidden = !problem;
  if (problem) set('position-note', problem);

  if (state.position) {
    const c = state.position.coords;
    set('lat', num(c.latitude, 6, '°'));
    set('lon', num(c.longitude, 6, '°'));
    set('acc', `±${num(c.accuracy, 0, ' m')}`);
    set(
      'alt',
      num(c.altitude, 0, ' m') +
        (has(c.altitude) && has(c.altitudeAccuracy) ? ` ±${num(c.altitudeAccuracy, 0, ' m')}` : ''),
    );
    set('speed', has(c.speed) ? num(c.speed * 3.6, 1, ' km/h') : 'Not available');
    set('course', has(c.heading) ? `${degrees(c.heading)} ${cardinal(c.heading)}` : 'Not moving');
    const age = Math.max(0, Math.round((Date.now() - state.position.timestamp) / 1000));
    set('fix', age < 2 ? 'Just now' : `${age} s ago`);
    $('map').hidden = false;
    $('map').href = `https://www.google.com/maps/search/?api=1&query=${c.latitude},${c.longitude}`;
  }

  if (state.motion) {
    const { acceleration: a, accelerationIncludingGravity: g, rotationRate: r } = state.motion;
    const row = (id, values, digits) =>
      values.forEach((v, i) => {
        $(id).cells[i + 1].textContent = has(v) ? num(v, digits) : '–';
      });
    row('accel', [a?.x, a?.y, a?.z], 1);
    row('gravity', [g?.x, g?.y, g?.z], 1);
    row('spin', [r?.alpha, r?.beta, r?.gamma], 0); // the spec defines these about X, Y and Z
  }
}

/** Draws the ticks and letters of the compass card once. `render` then only rotates it. */
export function drawDial() {
  let marks = '';
  for (let d = 0; d < 360; d += 10) {
    const major = d % 30 === 0;
    marks += `<line class="${major ? 'major' : ''}" y1="-86" y2="${major ? -77 : -81}" transform="rotate(${d})"/>`;
  }
  for (const [d, label] of [
    [0, 'N'],
    [90, 'E'],
    [180, 'S'],
    [270, 'W'],
  ]) {
    marks += `<text class="${d ? '' : 'north'}" y="-62" transform="rotate(${d})">${label}</text>`;
  }
  $('card').innerHTML = marks;
}
