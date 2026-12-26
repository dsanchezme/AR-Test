// Shows the latest sensor values on the compass screen.
import { cardinal, headingOf, elevationOf } from './math.js';
import { $, set, has, num, degrees, direction, coordinate } from './dom.js';
import { t, say } from './i18n.js';
import { state, viewAxes } from './sensors.js';

// The text key for each value of `state.positionProblem`.
const POSITION_PROBLEMS = {
  waiting: 'gpsWaiting',
  blocked: 'gpsBlocked',
  'no-fix': 'gpsNoFix',
  insecure: 'gpsInsecure',
  unsupported: 'gpsUnsupported',
};

// Metres. Phones round to about 2 km when the browser may only use an approximate location.
const ROUGH_FIX = 1000;

// The text key for how the phone is held.
function posture(view) {
  if (state.axes.z[2] > 0.8) return 'flatUp';
  if (state.axes.z[2] < -0.8) return 'flatDown';
  if (view.up[2] > 0.8) return 'upright';
  if (view.up[2] < -0.8) return 'upsideDown';
  if (Math.abs(view.right[2]) > 0.8) return 'onItsSide';
  return 'tilted';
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
  if ($('view-compass').hidden) return;
  const view = viewAxes();
  if (view) {
    const heading = headingOf(view);
    set('heading', degrees(heading));
    say('cardinal', state.hasNorth ? cardinal(heading) : 'compassRelative');
    $('card').setAttribute('transform', `rotate(${-heading})`);
    $('orientation-note').hidden = state.hasNorth;
    if (!state.hasNorth) say('orientation-note', 'compassRelativeNote');
    say('posture', posture(view));
    set('elevation', num(elevationOf(view), 0, '°'));
    set('alpha', num(state.angles.alpha, 1, '°'));
    set('beta', num(state.angles.beta, 1, '°'));
    set('gamma', num(state.angles.gamma, 1, '°'));
  }
  say('screen', screen.orientation?.type ?? 'notAvailable');

  const rough = state.position?.coords.accuracy >= ROUGH_FIX ? 'gpsApproximate' : undefined;
  const problem = POSITION_PROBLEMS[state.positionProblem] ?? rough;
  $('position-note').hidden = !problem;
  if (problem) say('position-note', problem);

  if (state.position) {
    const c = state.position.coords;
    set('lat', `${coordinate(c.latitude)}°`);
    set('lon', `${coordinate(c.longitude)}°`);
    set('acc', `±${num(c.accuracy, 0, ' m')}`);
    set(
      'alt',
      num(c.altitude, 0, ' m') +
        (has(c.altitude) && has(c.altitudeAccuracy) ? ` ±${num(c.altitudeAccuracy, 0, ' m')}` : ''),
    );
    set('speed', has(c.speed) ? num(c.speed * 3.6, 1, ' km/h') : t('notAvailable'));
    set('course', has(c.heading) ? direction(c.heading) : t('notMoving'));
    const age = Math.max(0, Math.round((Date.now() - state.position.timestamp) / 1000));
    set('fix', age < 2 ? t('justNow') : t('secondsAgo', { seconds: age }));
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

/** Draws the compass card once, before the page is translated. `render` then only rotates it. */
export function drawDial() {
  let marks = '';
  for (let d = 0; d < 360; d += 10) {
    const major = d % 30 === 0;
    marks += `<line class="${major ? 'major' : ''}" y1="-86" y2="${major ? -77 : -81}" transform="rotate(${d})"/>`;
  }
  for (const [d, letter] of [
    [0, 'northLetter'],
    [90, 'eastLetter'],
    [180, 'southLetter'],
    [270, 'westLetter'],
  ]) {
    marks += `<text class="${d ? '' : 'north'}" y="-62" transform="rotate(${d})" data-i18n="${letter}"></text>`;
  }
  $('card').innerHTML = marks;
}
