// The AR view. Uses WebXR where available, otherwise the camera plus the compass.
import { wrap, dot, cardinal, headingOf, xrToWorld, headingToward } from './math.js';
import { $, set, num, degrees } from './dom.js';
import { createMeasure } from './measure.js';
import { state, viewAxes } from './sensors.js';

const EYE_HEIGHT = 1.2; // metres from phone to floor, a guess used to draw the trail
const NEAR = -0.05; // closest depth that is drawn, in camera space
const LONG_SIDE_FOV = 67; // typical rear camera, used when WebXR is not available
const ctx = $('overlay').getContext('2d');
let ar = null; // the running AR view, or null
let trackingSupported = false;

const DIRECTIONS = Array.from({ length: 24 }, (_, i) => ({
  heading: i * 15,
  vector: headingToward(i * 15),
  label: i % 3 ? `${i * 15}°` : cardinal(i * 15),
}));

function beginOverlay() {
  const canvas = $('overlay');
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  const w = Math.round(width * ratio),
    h = Math.round(height * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { width, height };
}

// `project` turns a world direction into screen pixels, or null when it is behind the camera.
function drawHorizon(project) {
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgb(255 255 255 / .85)';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  for (let d = 0; d < 360; d += 5) {
    const a = project(headingToward(d)),
      b = project(headingToward(d + 5));
    if (a && b) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
  ctx.stroke();
  ctx.textAlign = 'center';
  for (const { heading, vector, label } of DIRECTIONS) {
    const p = project(vector);
    if (!p) continue;
    const major = heading % 45 === 0;
    ctx.fillStyle = heading === 0 ? '#ff6a5c' : '#fff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, major ? 7 : 3, 0, 7);
    ctx.fill();
    ctx.font = `600 ${major ? 20 : 14}px system-ui, sans-serif`;
    ctx.fillText(label, p.x, p.y - 16);
  }
  ctx.shadowBlur = 0;
}

// Draws the measured line between two points in camera space, cutting off any part behind the camera.
function drawTape(a, b, eyeToScreen, finished) {
  const clip = (p, q) => {
    if (p[2] <= NEAR || q[2] > NEAR) return p;
    const t = (NEAR - p[2]) / (q[2] - p[2]);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR];
  };
  const from = eyeToScreen(clip(a, b)),
    to = eyeToScreen(clip(b, a));
  ctx.strokeStyle = ctx.fillStyle = '#ffd23f';
  ctx.lineWidth = 4;
  if (from && to) {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  for (const point of finished ? [a, b] : [a]) {
    const p = eyeToScreen(point);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, 7);
    ctx.fill();
  }
}

function updateHud(heading, moved) {
  set('ar-heading', heading === null ? 'Waiting for compass' : `${degrees(heading)} ${cardinal(heading)}`);
  if (state.position) {
    const c = state.position.coords;
    set('ar-position', `${num(c.latitude, 6)}, ${num(c.longitude, 6)} (±${num(c.accuracy, 0, ' m')})`);
  }
  set('ar-moved', moved);
}

/* AR with the camera image and compass only: works on most phones, no position tracking. */

async function startCameraAR() {
  const session = { stop: null };
  ar = session;
  $('ar').hidden = false;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
  } catch {
    if (ar === session) closeAR('The camera could not be opened. Allow camera access for this site and try again.');
    return;
  }
  if (ar !== session) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  const video = $('camera');
  video.srcObject = stream;
  video.play().catch(() => {});
  let frame;
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const { width, height } = beginOverlay();
    const view = viewAxes();
    if (view && state.hasNorth) {
      const focal = Math.max(width, height) / 2 / Math.tan((LONG_SIDE_FOV * Math.PI) / 360);
      drawHorizon((v) => {
        const depth = dot(v, view.forward);
        if (depth < 0.05) return null;
        return {
          x: width / 2 + (focal * dot(v, view.right)) / depth,
          y: height / 2 - (focal * dot(v, view.up)) / depth,
        };
      });
    }
    updateHud(view && state.hasNorth ? headingOf(view) : null, '');
  };
  tick();
  session.stop = () => {
    cancelAnimationFrame(frame);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
}

/* AR with WebXR: also tracks how far the phone has moved, in metres. Chrome on Android. */

async function startTrackedAR(createTool) {
  $('ar').hidden = false; // the overlay root has to be visible when the session starts
  $('ar').classList.add('xr');
  let xr;
  try {
    xr = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['dom-overlay'],
      domOverlay: { root: $('ar') },
    });
    const gl = document.createElement('canvas').getContext('webgl', { xrCompatible: true, alpha: true });
    await xr.updateRenderState({ baseLayer: new XRWebGLLayer(xr, gl) });
    const space = await xr.requestReferenceSpace('local');
    runTrackedAR(xr, gl, space, createTool());
  } catch (error) {
    console.warn('WebXR did not start, using the camera view instead', error);
    await xr?.end().catch(() => {});
    $('ar').classList.remove('xr');
    await startCameraAR();
  }
}

// `measure` is the tape measure or the guided test.
function runTrackedAR(xr, gl, space, measure) {
  let origin = null; // where the phone was when AR opened
  let north = null; // running average of the compass heading of the WebXR -z axis
  let trail = [];

  // WebXR does not know where north is, so compare its heading with the compass.
  const alignNorth = (xrHeading) => {
    const view = viewAxes();
    const age = performance.now() - state.orientationTime;
    if (!view || !state.hasNorth || age > (north ? 500 : 5000)) return;
    const [e, n] = headingToward(headingOf(view) - xrHeading);
    north = north ? [north[0] * 0.98 + e * 0.02, north[1] * 0.98 + n * 0.02] : [e, n];
  };

  const onFrame = (_, frame) => {
    xr.requestAnimationFrame(onFrame);
    gl.bindFramebuffer(gl.FRAMEBUFFER, xr.renderState.baseLayer.framebuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const { width, height } = beginOverlay();
    const pose = frame.getViewerPose(space);
    if (!pose || pose.emulatedPosition) {
      set('ar-moved', '');
      measure.update(null);
      if (!pose) return;
    }

    const view = pose.views[0];
    const m = view.transform.matrix;
    const camera = [m[12], m[13], m[14]];
    const axes = { up: xrToWorld([m[4], m[5], m[6]], 0), forward: xrToWorld([-m[8], -m[9], -m[10]], 0) };
    const xrHeading = headingOf(axes);
    alignNorth(xrHeading);
    const offset = north ? (Math.atan2(north[0], north[1]) * 180) / Math.PI : 0;

    const toEye = (x, y, z, w) => {
      const v = view.transform.inverse.matrix;
      return [0, 1, 2].map((i) => v[i] * x + v[i + 4] * y + v[i + 8] * z + v[i + 12] * w);
    };
    const eyeToScreen = (eye) => {
      if (eye[2] > NEAR) return null;
      const p = view.projectionMatrix;
      const cx = p[0] * eye[0] + p[4] * eye[1] + p[8] * eye[2];
      const cy = p[1] * eye[0] + p[5] * eye[1] + p[9] * eye[2];
      return { x: ((1 - cx / eye[2]) * width) / 2, y: ((1 + cy / eye[2]) * height) / 2 };
    };

    const toScreen = (x, y, z, w) => eyeToScreen(toEye(x, y, z, w));

    if (north) {
      const c = Math.cos((offset * Math.PI) / 180),
        s = Math.sin((offset * Math.PI) / 180);
      drawHorizon(([e, n, u]) => toScreen(e * c - n * s, u, -(e * s + n * c), 0));
    }

    if (!pose.emulatedPosition) {
      origin ??= camera;
      const last = trail.at(-1);
      if (!last || Math.hypot(...camera.map((v, i) => v - last[i])) > 0.1) {
        trail.push(camera);
        if (trail.length > 1000) trail = trail.filter((_, i) => i % 2 === 0);
      }
      const floor = origin[1] - EYE_HEIGHT;
      ctx.strokeStyle = '#7fd6cb';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 1; i < trail.length; i++) {
        const a = toScreen(trail[i - 1][0], floor, trail[i - 1][2], 1),
          b = toScreen(trail[i][0], floor, trail[i][2], 1);
        if (a && b) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      const pin = toScreen(origin[0], floor, origin[2], 1);
      if (pin) {
        ctx.fillStyle = '#7fd6cb';
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, 10, 0, 7);
        ctx.fill();
        ctx.font = '600 16px system-ui, sans-serif';
        ctx.fillText('Opened here', pin.x, pin.y - 18);
      }

      const delta = camera.map((v, i) => v - origin[i]);
      const [e, n, u] = xrToWorld(delta, offset);
      const part = (v, plus, minus) => `${Math.abs(v).toFixed(2)} m ${v < 0 ? minus : plus}`;
      set(
        'ar-moved',
        north
          ? `Since opening: ${part(e, 'east', 'west')}, ${part(n, 'north', 'south')}, ${part(u, 'up', 'down')}`
          : `Since opening: ${Math.hypot(...delta).toFixed(2)} m`,
      );

      measure.update(m);
    }
    if (measure.start && measure.end) {
      drawTape(toEye(...measure.start, 1), toEye(...measure.end, 1), eyeToScreen, measure.finished);
    }
    updateHud(north ? wrap(xrHeading + offset) : null, $('ar-moved').textContent);
  };

  const onTap = () => measure.tap();
  $('measure').addEventListener('click', onTap);
  $('measure-panel').hidden = false;
  measure.update(null);
  space.addEventListener('reset', () => {
    origin = null;
    trail = [];
    measure.restart();
  });

  ar = { stop: () => xr.end().catch(() => {}) };
  // Also runs when the phone's back button ends the session.
  xr.addEventListener('end', () => {
    $('measure').removeEventListener('click', onTap);
    $('measure-panel').hidden = true;
    delete $('ar').dataset.side;
    $('ar').classList.remove('guided', 'flipped');
    if (ar) {
      ar.stop = null;
      closeAR();
    }
  });
  set('ar-moved', '');
  xr.requestAnimationFrame(onFrame);
}

/** Closes whichever AR view is open and releases the camera. `message` is shown under the AR button. */
export function closeAR(message) {
  const running = ar;
  ar = null;
  running?.stop?.();
  $('ar').hidden = true;
  $('ar').classList.remove('xr');
  if (message) set('ar-note', message);
}

/** Works out which kind of AR this browser has and explains it under the button. */
export async function describeAR() {
  trackingSupported = (await navigator.xr?.isSessionSupported('immersive-ar').catch(() => false)) ?? false;
  $('phone').hidden = $('guide').hidden = !trackingSupported;
  set(
    'ar-note',
    trackingSupported
      ? 'Shows compass directions over the camera and lets you measure a distance by moving the phone.'
      : 'Shows compass directions over the camera. This browser cannot measure movement in AR; Chrome on an ARCore phone can.',
  );
}

let opening = false;

/**
 * Opens the best AR view this browser supports. Call it from a tap.
 * `createTool` makes what tracked AR runs: the tape measure, or the guided test.
 */
export async function openAR(createTool = createMeasure) {
  if (opening || ar) return;
  opening = true;
  try {
    await (trackingSupported ? startTrackedAR(createTool) : startCameraAR());
  } finally {
    opening = false;
  }
}
