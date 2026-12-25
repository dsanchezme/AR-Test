// The tape measure in tracked AR: tap to set the start, move the phone, tap to set the end.
import { separation } from './math.js';
import { $, set, distance } from './dom.js';

const IDLE_HINT = 'Hold the phone at one end, then tap Set start.';

/**
 * Creates the tape measure and keeps its panel up to date.
 * Call `update` with the phone's WebXR position on every frame, or null while tracking is lost.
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
  };

  return {
    get start() {
      return start;
    },
    get end() {
      return end;
    },
    update(next) {
      position = next;
      if (end) show('Straight line from start to end.');
      else if (!position) show('Finding position. Move the phone slowly and point it at the floor.');
      else if (start) show('Move the phone to the other end, then tap Set end.');
      else show(IDLE_HINT);
    },
    tap() {
      if (end) start = end = null;
      else if (!position) return;
      else if (start) end = position;
      else start = position;
      this.update(position);
    },
    /** Points from before a tracking restart no longer line up, so an unfinished measurement is dropped. */
    restart() {
      if (!end) start = null;
      this.update(null);
    },
  };
}
