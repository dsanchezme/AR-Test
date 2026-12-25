// Finds out which lens the browser uses: the person covers one at a time until the picture goes blank.
import { $, set } from './dom.js';

const MIN_DETAIL = 3; // below this the scene is too plain or dark to notice a covered lens
const COVERED = 0.3; // share of the normal detail that counts as covered
const CLEAR = 0.6; // share of the normal detail that counts as uncovered
const HOLD = 600; // milliseconds a change has to last
const WIDTH = 64;
const HEIGHT = 48;

/** How much neighbouring pixels differ, from 0 to 255. A fingertip on the lens leaves almost nothing. */
export function pictureDetail({ data, width, height }) {
  const light = (i) => 0.3 * data[i] + 0.6 * data[i + 1] + 0.1 * data[i + 2];
  let total = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const i = (y * width + x) * 4;
      total += Math.abs(light(i) - light(i - 4));
    }
  }
  return total / ((width - 1) * height);
}

/**
 * Follows the steps of the search. Feed it the picture detail and the time in milliseconds;
 * it returns the current step: aim, cover, lift, again or done. The lens has to be covered
 * twice, so that a blurred or badly aimed picture is not mistaken for a covered lens.
 */
export function createLensSearch() {
  let step = 'aim';
  let normal = 0; // detail with nothing in front of the lens
  let since = null; // when the change we are waiting for began

  const lasted = (happening, now) => {
    if (!happening) since = null;
    else since ??= now;
    return since !== null && now - since >= HOLD;
  };
  const go = (next) => {
    step = next;
    since = null;
  };

  return (detail, now) => {
    if (step === 'aim') {
      if (lasted(detail >= MIN_DETAIL, now)) {
        normal = detail;
        go('cover');
      }
    } else if (step === 'cover' || step === 'again') {
      // Follow slow changes in the scene, but not a finger arriving.
      if (detail > normal * CLEAR) normal += (detail - normal) * 0.05;
      if (lasted(detail < normal * COVERED, now)) go(step === 'cover' ? 'lift' : 'done');
    } else if (step === 'lift') {
      if (lasted(detail > normal * CLEAR, now)) go('again');
    }
    return step;
  };
}

const INSTRUCTIONS = {
  aim: 'Point the back of the phone at something bright with plenty of detail, such as a bookshelf or a printed page.',
  cover:
    'Keep the phone still. Press a fingertip on one lens for two seconds, starting with the top one. If the phone does not vibrate, lift your finger and try the next lens.',
  lift: 'Found it. Remember that lens, then lift your finger.',
  again: 'Cover the same lens once more to confirm.',
  done: 'Confirmed. This is the main camera. Measure C and D from the centre of this lens.',
};

// Phones list their main rear camera as number 0. AR uses that one too.
async function openMainCamera() {
  const open = (video) => navigator.mediaDevices.getUserMedia({ video });
  const stream = await open({ facingMode: { ideal: 'environment' } });
  const cameras = await navigator.mediaDevices.enumerateDevices();
  const main = cameras.find(({ kind, label }) => kind === 'videoinput' && /\b0, facing back/.test(label));
  if (!main || main.label === stream.getVideoTracks()[0].label) return stream;
  stream.getTracks().forEach((track) => track.stop());
  return open({ deviceId: { exact: main.deviceId } });
}

/** Opens the guided search. Call it from a tap. */
export async function findLens() {
  const dialog = $('lens-finder');
  if (dialog.open) return;
  const video = $('lens-video');
  let stream = null;
  let timer = null;
  dialog.dataset.step = '';
  set('lens-step', 'Opening the camera.');
  set('lens-close', 'Cancel');
  dialog.showModal();
  // Covers the button and the phone's back gesture alike.
  dialog.addEventListener(
    'close',
    () => {
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    },
    { once: true },
  );

  try {
    stream = await openMainCamera();
  } catch {
    set('lens-step', 'The camera could not be opened. Allow camera access for this site and try again.');
    return;
  }
  if (!dialog.open) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  video.srcObject = stream;
  video.play().catch(() => {});

  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const search = createLensSearch();
  timer = setInterval(() => {
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    context.drawImage(video, 0, 0, WIDTH, HEIGHT);
    const step = search(pictureDetail(context.getImageData(0, 0, WIDTH, HEIGHT)), performance.now());
    if (step === dialog.dataset.step) return;
    dialog.dataset.step = step;
    set('lens-step', INSTRUCTIONS[step]);
    if (step === 'lift') navigator.vibrate?.(300);
    if (step === 'done') {
      navigator.vibrate?.([150, 100, 150]);
      set('lens-close', 'Enter the sizes');
      clearInterval(timer);
    }
  }, 100);
}
