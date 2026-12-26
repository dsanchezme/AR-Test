// Measures by touching both ends of an object with a side of the phone, in tracked AR.
import { separation, sideOffset } from './math.js';
import { $, set, distance } from './dom.js';
import { t, say } from './i18n.js';
import { drawLine, drawPoint } from './draw.js';
import { phoneSize, phoneSizeKnown } from './phone.js';

const chosenSide = () => document.querySelector('input[name=side]:checked').value;

/** Where the middle of one side of the phone is, from the phone's WebXR transform matrix. */
export function sidePosition(matrix, side) {
  const [right, up] = sideOffset(phoneSize(), side, screen.orientation?.angle ?? 0);
  return [0, 1, 2].map((i) => matrix[12 + i] + right * matrix[i] + up * matrix[4 + i]);
}

/**
 * Creates the tape measure for a running WebXR session and keeps its panel up to date.
 * It measures from the middle of the chosen side of the phone, not from the camera.
 * Its button sets the start, sets the end, then begins another measurement.
 */
export function createMeasure(xr) {
  let position = null;
  let start = null;
  let end = null;
  const lengths = []; // the finished ones, to keep when AR closes

  const refresh = () => {
    const side = chosenSide();
    $('ar').dataset.side = end ? '' : side;
    $('sides').hidden = !!end;

    let hint = phoneSizeKnown() ? 'measureTouchStart' : 'measureTouchStartNoSize';
    if (end) hint = 'measureDone';
    else if (!position) hint = 'measureSearching';
    else if (start) hint = 'measureTouchEnd';
    say('tool-hint', hint, { side: t(`${side}Side`) });
    $('tool-step').hidden = !!end;
    say('tool-step', 'stepOf', { step: start ? 2 : 1, steps: 2 });

    const to = end ?? position;
    $('tool-value').hidden = $('tool-facts').hidden = !start;
    if (start && to) {
      const { straight, level, height } = separation(start, to);
      const rise = t(height < 0 ? 'movedDown' : 'movedUp', { distance: distance(Math.abs(height)) });
      set('tool-value', distance(straight));
      set('tool-facts', t('measureParts', { level: distance(level), height: rise }));
    }

    say('touch-set', end ? 'measureAgain' : start ? 'measureEnd' : 'measureStart');
    // A point can only be set while the position is known.
    $('touch-set').disabled = !position && !end;
    $('touch-set').removeAttribute('aria-disabled');
  };

  const tap = () => {
    if (end) {
      start = end = null;
    } else if (!position) {
      return;
    } else if (start) {
      end = position;
      lengths.push({ length: separation(start, end).straight, unsure: false });
    } else {
      start = position;
    }
    navigator.vibrate?.(60);
    refresh();
  };

  const listening = new AbortController();
  $('touch-set').addEventListener('click', tap, { signal: listening.signal });
  xr.addEventListener('end', () => listening.abort());

  return {
    panel: 'touch-panel',
    results: () => lengths,
    update(matrix) {
      position = matrix && sidePosition(matrix, chosenSide());
      refresh();
    },
    draw(ctx, view) {
      const to = end ?? position;
      if (!start || !to) return;
      drawLine(ctx, view, start, to);
      drawPoint(ctx, view.point(start));
      if (end) drawPoint(ctx, view.point(end));
    },
    /** Points from before a tracking restart no longer line up, so an unfinished measurement is dropped. */
    restart() {
      if (!end) start = null;
      this.update(null);
    },
  };
}
