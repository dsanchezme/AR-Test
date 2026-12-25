// The guided test in Spanish. It runs in tracked AR in place of the tape measure and shows one step at a time.
import { separation, cameraCorrection } from './math.js';
import { $, set, distance } from './dom.js';
import { phoneSize } from './phone.js';
import { sidePosition } from './measure.js';

const GOOD_ERROR = 0.02; // metres; turning the phone doubles a mistake, so this is about 1 cm
const UPRIGHT = 0.8; // how far the phone's top has to point up, or down when turned, from 0 to 1

/** Each step that waits for the phone to be in place. `turned` steps need it upside down. */
const STEPS = {
  mark: {
    title: 'Paso 1 de 4',
    text: 'Pon el teléfono vertical, con la pantalla hacia ti. Toca la punta del lápiz con el centro del borde izquierdo, el de la franja amarilla. Déjalo quieto y pulsa el botón.',
    button: 'Ya toca la punta',
  },
  turned: {
    title: 'Paso 2 de 4',
    text: 'Sin mover el lápiz, dale media vuelta al teléfono, como una manecilla de reloj, hasta que quede de cabeza. La pantalla sigue hacia ti. Toca la punta con el centro del mismo borde amarillo y pulsa el botón.',
    button: 'Ya toca la punta, de cabeza',
    turned: true,
  },
  start: {
    title: 'Paso 3 de 4',
    text: 'Pon el teléfono vertical otra vez. Apoya el borde amarillo en el extremo izquierdo del objeto, déjalo quieto y pulsa el botón.',
    button: 'Fijar inicio',
  },
  end: {
    title: 'Paso 4 de 4',
    text: 'Lleva el teléfono despacio al extremo derecho, a la misma altura y sin girarlo. Apoya el mismo borde amarillo y pulsa el botón.',
    button: 'Fijar final',
  },
};

const length = (metres) => distance(metres).replace('.', ',');

/** Creates the guided test. It is used by the AR view in the same way as `createMeasure`. */
export function createGuide() {
  let step = 'mark';
  let current = null; // where the left side is now, and which way the phone is turned
  let first = null; // the point set in the first step of each pair
  let last = null; // the point set in the second step of each pair
  let calibration = null; // what the first two steps showed

  const problem = () => {
    if (!current) return 'Buscando la posición. Mueve el teléfono despacio y apunta al piso o a los muebles.';
    if ((screen.orientation?.angle ?? 0) !== 0) return 'Desactiva la rotación automática y pon el teléfono vertical.';
    const wanted = STEPS[step].turned ? -current.up[1] : current.up[1];
    if (wanted > UPRIGHT) return null;
    return STEPS[step].turned ? 'Falta girar el teléfono hasta que quede de cabeza.' : 'Endereza el teléfono.';
  };

  const showResult = (title, value, text, button) => {
    set('measure-parts', title);
    set('measure-value', value);
    $('measure-value').hidden = false;
    set('measure-hint', text);
    set('measure', button);
    $('measure').disabled = false;
  };

  const refresh = () => {
    $('ar').classList.add('guided');
    // Turns the instructions the right way up while the phone is upside down.
    $('ar').classList.toggle('flipped', !!current && current.up[1] < -0.5);
    $('ar').dataset.side = STEPS[step] ? 'left' : '';
    $('measure-panel').lang = $('close-ar').lang = 'es';
    set('close-ar', 'Salir');
    $('sides').hidden = true;
    $('measure-parts').hidden = false;

    if (step === 'calibrated') {
      const { error, cameraRight, cameraTop } = calibration;
      const advice =
        error <= GOOD_ERROR
          ? 'Muy bien, las medidas C y D son correctas.'
          : `Repite la prueba para confirmarlo. Si sale parecido, guarda C = ${cameraRight} mm y D = ${cameraTop} mm.`;
      showResult('Error de calibración', length(error), `${advice} Ahora vamos a medir un objeto.`, 'Continuar');
    } else if (step === 'finished') {
      showResult(
        'Largo del objeto',
        length(separation(first, last).straight),
        `Compáralo con tu cinta métrica. Error de calibración: ${length(calibration.error)}. Anota los dos números.`,
        'Repetir la prueba',
      );
    } else {
      const obstacle = problem();
      const { title, text, button } = STEPS[step];
      set('measure-parts', title);
      $('measure-value').hidden = step !== 'end' || !current;
      if (step === 'end' && current) set('measure-value', length(separation(first, current.side).straight));
      set('measure-hint', obstacle ? `${text} ${obstacle}` : text);
      set('measure', button);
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
      step = 'mark';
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
