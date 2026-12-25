// The tape measure in tracked AR: tap to set the start, move the phone, tap to set the end.
import { separation, sideOffset } from './math.js';
import { $, set, distance } from './dom.js';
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

  const show = (hint) => {
    const to = end ?? position;
    if (start && to) {
      const { straight, level, height } = separation(start, to);
      const rise = Math.abs(height);
      set('measure-value', distance(straight));
      set('measure-parts', `${distance(level)} along the floor, ${distance(rise)} ${height < 0 ? 'down' : 'up'}`);
    }
    $('measure-value').hidden = $('measure-parts').hidden = !start;
    set('measure-hint', hint);
    set('measure', end ? 'Measure again' : start ? 'Set end' : 'Set start');
    // A point can only be set while the position is known.
    $('measure').disabled = !position && !end;
    $('sides').hidden = !!end;
  };

  const refresh = () => {
    const side = chosenSide();
    $('ar').dataset.side = end ? '' : side;
    $('measure-panel').lang = $('close-ar').lang = 'en';
    set('close-ar', 'Close AR');
    if (end) show('Straight line from start to end.');
    else if (!position) show('Finding position. Move the phone slowly and point it at the floor.');
    else if (start) show(`Touch the other end with the ${side} side, then tap Set end.`);
    else if (phoneSizeKnown()) show(`Touch one end with the phone's ${side} side, then tap Set start.`);
    else show(`Touch one end with the phone's ${side} side. Phone size is not set, so use the same side at both ends.`);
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
