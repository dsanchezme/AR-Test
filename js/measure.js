// The tape measure in tracked AR: tap to set the start, move the phone, tap to set the end.
import { separation, sideOffset } from './math.js';
import { $, set, distance } from './dom.js';
import { t, say } from './i18n.js';
import { phoneSize, phoneSizeKnown } from './phone.js';

const chosenSide = () => document.querySelector('input[name=side]:checked').value;

/** Where the middle of one side of the phone is, from the phone's WebXR transform matrix. */
export function sidePosition(matrix, side) {
  const [right, up] = sideOffset(phoneSize(), side, screen.orientation?.angle ?? 0);
  return [0, 1, 2].map((i) => matrix[12 + i] + right * matrix[i] + up * matrix[4 + i]);
}

/**
 * Creates the tape measure and keeps its panel up to date.
 * Call `update` with the phone's WebXR transform matrix on every frame, or null while tracking is lost.
 * It measures from the middle of the chosen side of the phone, not from the camera.
 * Call `tap` for the button, which sets the start, sets the end, then clears both.
 */
export function createMeasure() {
  let position = null;
  let start = null;
  let end = null;

  const show = (hint, values) => {
    const to = end ?? position;
    if (start && to) {
      const { straight, level, height } = separation(start, to);
      const rise = t(height < 0 ? 'movedDown' : 'movedUp', { distance: distance(Math.abs(height)) });
      set('measure-value', distance(straight));
      set('measure-parts', t('measureParts', { level: distance(level), height: rise }));
    }
    $('measure-value').hidden = $('measure-parts').hidden = !start;
    say('measure-hint', hint, values);
    say('measure', end ? 'measureAgain' : start ? 'measureEnd' : 'measureStart');
    // A point can only be set while the position is known.
    $('measure').disabled = !position && !end;
    $('measure').removeAttribute('aria-disabled');
    $('sides').hidden = !!end;
  };

  const refresh = () => {
    const side = chosenSide();
    const values = { side: t(`${side}Side`) };
    $('ar').dataset.side = end ? '' : side;
    say('close-ar', 'closeAR');
    if (end) show('measureDone');
    else if (!position) show('measureSearching');
    else if (start) show('measureTouchEnd', values);
    else show(phoneSizeKnown() ? 'measureTouchStart' : 'measureTouchStartNoSize', values);
  };

  return {
    get start() {
      return start;
    },
    /** The end point, or the side of the phone while still measuring. */
    get end() {
      return end ?? position;
    },
    get finished() {
      return end !== null;
    },
    update(matrix) {
      position = matrix && sidePosition(matrix, chosenSide());
      refresh();
    },
    tap() {
      if (end) start = end = null;
      else if (!position) return;
      else if (start) end = position;
      else start = position;
      refresh();
    },
    /** Points from before a tracking restart no longer line up, so an unfinished measurement is dropped. */
    restart() {
      if (!end) start = null;
      this.update(null);
    },
  };
}
