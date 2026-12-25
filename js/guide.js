// The guided tests. Each runs in tracked AR in place of the tape measure and has two steps:
// 'object' measures something, and 'check' tests the saved phone sizes against one fixed point.
import { dot, separation, cameraCorrection } from './math.js';
import { $, set, distance } from './dom.js';
import { say } from './i18n.js';
import { phoneSize } from './phone.js';
import { sidePosition } from './measure.js';

const GOOD_ERROR = 0.02; // metres; turning the phone doubles a mistake, so this is about 1 cm
const TOP_UP = 0.3; // how far the phone's top has to point up, from 0 (level) to 1 (straight up)
const SAME = 0.9; // how closely two directions have to agree, from 0 (square) to 1 (identical)

// `name` picks the picture in style.css. `text` and `button` are text keys.
const TESTS = {
  object: [
    { name: 'start', text: 'guideStart', button: 'measureStart' },
    { name: 'end', text: 'guideEnd', button: 'measureEnd' },
  ],
  check: [
    { name: 'touch', text: 'guideTouch', button: 'guidePoint' },
    { name: 'turned', text: 'guideTurned', button: 'guidePoint' },
  ],
};

/** Creates a guided test, 'object' or 'check'. The AR view uses it in the same way as `createMeasure`. */
export function createGuide(test) {
  const steps = TESTS[test];
  let current = null; // where the left side of the phone is now and which way the phone faces, or null
  let points = []; // the same, for each step that is done

  const finished = () => points.length === steps.length;

  // The text key for what still has to happen before the point can be set, or null.
  const problem = () => {
    if (!current) return 'guideSearching';
    if (test === 'check' && (screen.orientation?.angle ?? 0) !== 0) return 'guideRotation';
    const [first] = points;
    if (!first) return current.up[1] > TOP_UP ? null : 'guideNotUpright';
    const agrees = (axis) => dot(current[axis], first[axis]);
    if (test === 'object') return agrees('up') > SAME && agrees('right') > SAME ? null : 'guideSameAngle';
    if (agrees('up') > -SAME) return 'guideNotTurned';
    return agrees('back') > SAME ? null : 'guideSameFacing';
  };

  const showStep = () => {
    const step = steps[points.length];
    const obstacle = problem();
    say('measure-parts', 'guideStep', { step: points.length + 1, steps: steps.length });
    say('measure-hint', step.text);
    say('measure-status', obstacle ?? 'guideReady');
    $('measure-status').classList.toggle('ready', !obstacle);
    say('measure', step.button);
    // Not `disabled`: a tap that comes too early points to what is missing instead of doing nothing.
    $('measure').setAttribute('aria-disabled', String(!!obstacle));

    const live = test === 'object' && points.length === 1 && current;
    $('measure-value').hidden = !live;
    if (live) set('measure-value', distance(separation(points[0].side, current.side).straight));
  };

  const showResult = () => {
    const [first, last] = points;
    const { straight } = separation(first.side, last.side);
    set('measure-value', distance(straight));
    $('measure-value').hidden = false;
    $('measure').setAttribute('aria-disabled', 'false');
    if (test === 'object') {
      say('measure-parts', 'guideLength');
      say('measure-hint', 'guideCompare');
      say('measure', 'measureAgain');
    } else {
      const { cameraRight, cameraTop } = cameraCorrection(phoneSize(), first, last.side);
      say('measure-parts', 'guideError');
      say('measure-hint', straight <= GOOD_ERROR ? 'guideGood' : 'guideAdjust', { right: cameraRight, top: cameraTop });
      say('measure', 'guideRepeat');
    }
  };

  const refresh = () => {
    $('ar').classList.add('guided');
    // Turns the instructions the right way up while the phone is upside down.
    $('ar').classList.toggle('flipped', !!current && current.up[1] < -TOP_UP);
    $('ar').dataset.step = finished() ? 'result' : steps[points.length].name;
    $('ar').dataset.side = finished() ? '' : 'left';
    $('sides').hidden = true;
    $('measure').disabled = false;
    $('measure-parts').hidden = false;
    say('close-ar', 'guideClose');
    if (finished()) showResult();
    else showStep();
  };

  // Makes the line that says what is missing stand out.
  const pointToProblem = () => {
    navigator.vibrate?.([40, 60, 40]);
    $('measure-status')
      .getAnimations?.()
      .forEach((animation) => animation.cancel());
    $('measure-status').animate?.({ transform: ['none', 'scale(1.06)', 'none'] }, { duration: 300 });
  };

  return {
    /** Only the object is drawn as a line. The check uses a single point. */
    get start() {
      return test === 'object' ? (points[0]?.side ?? null) : null;
    },
    get end() {
      return (points[1] ?? current)?.side ?? null;
    },
    get finished() {
      return finished();
    },
    update(matrix) {
      const axis = (i) => [matrix[i], matrix[i + 1], matrix[i + 2]];
      current = matrix && { side: sidePosition(matrix, 'left'), right: axis(0), up: axis(4), back: axis(8) };
      refresh();
    },
    tap() {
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
    },
    /** Points from before a tracking restart no longer line up, so an unfinished test starts over. */
    restart() {
      if (!finished()) points = [];
      this.update(null);
    },
  };
}
