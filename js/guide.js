// The guided test. It runs in tracked AR in place of the tape measure and shows one step at a time.
import { separation, cameraCorrection } from './math.js';
import { $, set, distance } from './dom.js';
import { t, say } from './i18n.js';
import { phoneSize } from './phone.js';
import { sidePosition } from './measure.js';

const GOOD_ERROR = 0.02; // metres; turning the phone doubles a mistake, so this is about 1 cm
const UPRIGHT = 0.8; // how far the phone's top has to point up, or down when turned, from 0 to 1

/** Each step that waits for the phone to be in place, with its text keys. `turned` needs it upside down. */
const STEPS = {
  mark: { number: 1, text: 'guideMark', button: 'guideMarkButton' },
  turned: { number: 2, text: 'guideTurned', button: 'guideTurnedButton', turned: true },
  start: { number: 3, text: 'guideStart', button: 'measureStart' },
  end: { number: 4, text: 'guideEnd', button: 'measureEnd' },
};

/**
 * Creates the guided test. It is used by the AR view in the same way as `createMeasure`.
 * With `objectOnly` it skips the size check and only measures an object.
 */
export function createGuide({ objectOnly = false } = {}) {
  const firstStep = objectOnly ? 'start' : 'mark';
  let step = firstStep;
  let current = null; // where the left side is now, and which way the phone is turned
  let first = null; // the point set in the first step of each pair
  let last = null; // the point set in the second step of each pair
  let calibration = null; // what the first two steps showed

  // The text key for what still has to happen before the button works, or null.
  const problem = () => {
    if (!current) return 'guideSearching';
    if ((screen.orientation?.angle ?? 0) !== 0) return 'guideRotation';
    const wanted = STEPS[step].turned ? -current.up[1] : current.up[1];
    if (wanted > UPRIGHT) return null;
    return STEPS[step].turned ? 'guideNotTurned' : 'guideNotUpright';
  };

  const showResult = (title, value, button, text, values) => {
    say('measure-parts', title);
    set('measure-value', value);
    $('measure-value').hidden = false;
    say('measure-hint', text, values);
    say('measure', button);
    $('measure').disabled = false;
  };

  const refresh = () => {
    $('ar').classList.add('guided');
    // Turns the instructions the right way up while the phone is upside down.
    $('ar').classList.toggle('flipped', !!current && current.up[1] < -0.5);
    $('ar').dataset.side = STEPS[step] ? 'left' : '';
    say('close-ar', 'guideClose');
    $('sides').hidden = true;
    $('measure-parts').hidden = false;

    if (step === 'calibrated') {
      const { error, cameraRight, cameraTop } = calibration;
      const advice = error <= GOOD_ERROR ? 'guideGood' : 'guideAdjust';
      showResult('guideError', distance(error), 'guideContinue', advice, { right: cameraRight, top: cameraTop });
    } else if (step === 'finished') {
      const compare = calibration ? 'guideCompare' : 'guideCompareOnly';
      const values = calibration && { error: distance(calibration.error) };
      showResult('guideLength', distance(separation(first, last).straight), 'guideRepeat', compare, values ?? {});
    } else {
      const obstacle = problem();
      const { number, text, button } = STEPS[step];
      say('measure-parts', 'guideStep', objectOnly ? { step: number - 2, steps: 2 } : { step: number, steps: 4 });
      $('measure-value').hidden = step !== 'end' || !current;
      if (step === 'end' && current) set('measure-value', distance(separation(first, current.side).straight));
      set('measure-hint', obstacle ? `${t(text)} ${t(obstacle)}` : t(text));
      say('measure', button);
      $('measure').disabled = !!obstacle;
    }
  };

  const advance = {
    mark() {
      first = current;
      step = 'turned';
    },
    turned() {
      calibration = {
        error: separation(first.side, current.side).straight,
        ...cameraCorrection(phoneSize(), first, current.side),
      };
      first = null;
      step = 'calibrated';
    },
    calibrated() {
      step = 'start';
    },
    start() {
      first = current.side;
      step = 'end';
    },
    end() {
      last = current.side;
      step = 'finished';
    },
    finished() {
      first = last = calibration = null;
      step = firstStep;
    },
  };

  return {
    /** Only the object is drawn as a line. The calibration mark is a single point. */
    get start() {
      return step === 'end' || step === 'finished' ? first : null;
    },
    get end() {
      return last ?? current?.side ?? null;
    },
    get finished() {
      return last !== null;
    },
    update(matrix) {
      current = matrix && {
        side: sidePosition(matrix, 'left'),
        right: [matrix[0], matrix[1], matrix[2]],
        up: [matrix[4], matrix[5], matrix[6]],
      };
      refresh();
    },
    tap() {
      if (STEPS[step] && problem()) return;
      advance[step]();
      refresh();
    },
    /** Points from before a tracking restart no longer line up, so the unfinished pair starts over. */
    restart() {
      if (step === 'turned') step = 'mark';
      if (step === 'end') step = 'start';
      this.update(null);
    },
  };
}
