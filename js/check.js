// Checks the saved phone sizes in tracked AR: the same side touches one fixed point upright and upside down.
import { dot, separation, cameraCorrection } from './math.js';
import { $, set, distance } from './dom.js';
import { say } from './i18n.js';
import { phoneSize } from './phone.js';
import { sidePosition } from './measure.js';

const GOOD_ERROR = 0.02; // metres; turning the phone doubles a mistake, so this is about 1 cm
const TOP_UP = 0.3; // how far the phone's top has to point up, from 0 (level) to 1 (straight up)
const SAME = 0.9; // how closely two directions have to agree, from 0 (square) to 1 (identical)

// `name` picks the picture in style.css. `text` is a text key.
const STEPS = [
  { name: 'touch', text: 'checkTouch' },
  { name: 'turned', text: 'checkTurned' },
];

/** Creates the check for a running WebXR session. */
export function createCheck(xr) {
  let current = null; // where the left side of the phone is now and which way the phone faces, or null
  let points = []; // the same, for each step that is done

  const finished = () => points.length === STEPS.length;

  // The text key for what still has to happen before the point can be set, or null.
  const problem = () => {
    if (!current) return 'checkSearching';
    if ((screen.orientation?.angle ?? 0) !== 0) return 'checkRotation';
    const [first] = points;
    if (!first) return current.up[1] > TOP_UP ? null : 'checkNotUpright';
    const agrees = (axis) => dot(current[axis], first[axis]);
    if (agrees('up') > -SAME) return 'checkNotTurned';
    return agrees('back') > SAME ? null : 'checkSameFacing';
  };

  const showStep = () => {
    const obstacle = problem();
    say('tool-step', 'stepOf', { step: points.length + 1, steps: STEPS.length });
    say('tool-hint', STEPS[points.length].text);
    say('tool-status', obstacle ?? 'checkReady');
    $('tool-status').classList.toggle('ready', !obstacle);
    say('touch-set', 'aimAdd');
    // Not `disabled`: a tap that comes too early points to what is missing instead of doing nothing.
    $('touch-set').setAttribute('aria-disabled', String(!!obstacle));
  };

  const showResult = () => {
    const [first, last] = points;
    const { straight } = separation(first.side, last.side);
    const { cameraRight, cameraTop } = cameraCorrection(phoneSize(), first, last.side);
    set('tool-value', distance(straight));
    say('tool-step', 'checkError');
    say('tool-hint', straight <= GOOD_ERROR ? 'checkGood' : 'checkAdjust', { right: cameraRight, top: cameraTop });
    say('touch-set', 'checkRepeat');
    $('touch-set').setAttribute('aria-disabled', 'false');
  };

  const refresh = () => {
    // Turns the instructions the right way up while the phone is upside down.
    $('ar').classList.toggle('flipped', !!current && current.up[1] < -TOP_UP);
    $('ar').dataset.step = finished() ? 'result' : STEPS[points.length].name;
    $('ar').dataset.side = finished() ? '' : 'left';
    $('sides').hidden = $('tool-facts').hidden = true;
    $('touch-set').disabled = $('tool-step').hidden = false;
    $('tool-value').hidden = !finished();
    $('tool-status').hidden = finished();
    if (finished()) showResult();
    else showStep();
  };

  // Makes the line that says what is missing stand out.
  const pointToProblem = () => {
    navigator.vibrate?.([40, 60, 40]);
    $('tool-status').animate?.({ transform: ['none', 'scale(1.06)', 'none'] }, { duration: 300 });
  };

  const tap = () => {
    if (finished()) {
      points = [];
    } else if (problem()) {
      pointToProblem();
      return;
    } else {
      points.push(current);
      navigator.vibrate?.(60);
    }
    refresh();
  };

  const listening = new AbortController();
  $('touch-set').addEventListener('click', tap, { signal: listening.signal });
  xr.addEventListener('end', () => {
    listening.abort();
    $('tool-status').hidden = true;
  });

  return {
    panel: 'touch-panel',
    update(matrix) {
      const axis = (i) => [matrix[i], matrix[i + 1], matrix[i + 2]];
      current = matrix && { side: sidePosition(matrix, 'left'), right: axis(0), up: axis(4), back: axis(8) };
      refresh();
    },
    draw() {},
    /** Points from before a tracking restart no longer line up, so an unfinished check starts over. */
    restart() {
      if (!finished()) points = [];
      this.update(null);
    },
  };
}
