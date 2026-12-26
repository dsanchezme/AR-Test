// The AR view. Uses WebXR where available, otherwise the camera plus the compass.
import { wrap, dot, cardinal, headingOf, xrToWorld, headingToward } from './math.js';
import { $, set, num, direction, coordinate } from './dom.js';
import { t, say } from './i18n.js';
import { state, viewAxes } from './sensors.js';
import { closeSheet, confirmLeaving } from './sheet.js';

const EYE_HEIGHT = 1.2; // metres from phone to floor, a guess used to draw the trail
const NEAR = -0.05; // closest depth that is drawn, in camera space
const LONG_SIDE_FOV = 67; // typical rear camera, used when WebXR is not available
const ctx = $('overlay').getContext('2d');
let ar = null; // the running AR view, or null
let trackingSupported = false;

const DIRECTIONS = Array.from({ length: 24 }, (_, i) => ({
  heading: i * 15,
  vector: headingToward(i * 15),
  name: i % 3 ? null : cardinal(i * 15), // text key, for the eight main directions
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
  for (const { heading, vector, name } of DIRECTIONS) {
    const p = project(vector);
    if (!p) continue;
    const major = heading % 45 === 0;
    ctx.fillStyle = heading === 0 ? '#ff6a5c' : '#fff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, major ? 7 : 3, 0, 7);
    ctx.fill();
    ctx.font = `600 ${major ? 20 : 14}px system-ui, sans-serif`;
    ctx.fillText(name ? t(name) : `${heading}°`, p.x, p.y - 16);
  }
  ctx.shadowBlur = 0;
}

function updateHud(heading, moved) {
  set('ar-heading', heading === null ? t('compassWaiting') : direction(heading));
  if (state.position) {
    const c = state.position.coords;
    set('ar-position', `${coordinate(c.latitude)}, ${coordinate(c.longitude)} (±${num(c.accuracy, 0, ' m')})`);
  }
  set('ar-moved', moved);
}

/* AR with the camera image and compass only: works on most phones, no position tracking. */

async function startCameraAR() {
  const session = { stop: null };
  ar = session;
  $('ar').hidden = false;
  $('ar').classList.add('exploring');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
  } catch {
    if (ar === session) closeAR('arCameraFailed');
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

async function startTrackedAR(createTool, { features = [], extras = [], failed, note = 'aim-note', finished } = {}) {
  $('ar').hidden = false; // the overlay root has to be visible when the session starts
  $('ar').classList.add('xr');
  let xr;
  try {
    xr = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['dom-overlay', ...features],
      optionalFeatures: ['anchors', ...extras],
      domOverlay: { root: $('ar') },
    });
    const gl = document.createElement('canvas').getContext('webgl', { xrCompatible: true, alpha: true });
    await xr.updateRenderState({ baseLayer: new XRWebGLLayer(xr, gl) });
    const space = await xr.requestReferenceSpace('local');
    runTrackedAR(xr, gl, space, createTool(xr, gl), finished);
  } catch (error) {
    console.warn('WebXR did not start', error);
    await xr?.end().catch(() => {});
    $('ar').classList.remove('xr');
    if (failed) closeAR(failed, note);
    else await startCameraAR();
  }
}

// What runs when there is nothing to measure: compass directions and the path walked.
const createExplorer = () => ({ compass: true, update() {}, restart() {} });

// Every tool has `update`, called on each frame, and `restart`, for when tracking starts over. A tool with
// `compass` shows directions and the path. The others draw themselves with `draw` and have a `panel` of buttons.
// They can also have `results` and `losesWork`, described in points.js.
function runTrackedAR(xr, gl, space, tool, finished) {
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
      if (!pose) {
        tool.update(null);
        return;
      }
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

    // Where things are on the screen, for drawing. Points are in WebXR coordinates.
    const screenView = {
      centre: eyeToScreen([0, 0, -1]), // what the camera points at, which can be slightly off the middle
      point: (p) => toScreen(...p, 1),
      // Cuts off any part of the line that is behind the camera.
      line(a, b) {
        const clip = (p, q) => {
          if (p[2] <= NEAR || q[2] > NEAR) return p;
          const part = (NEAR - p[2]) / (q[2] - p[2]);
          return [p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part, NEAR];
        };
        const [from, to] = [toEye(...a, 1), toEye(...b, 1)];
        const ends = { from: eyeToScreen(clip(from, to)), to: eyeToScreen(clip(to, from)) };
        return ends.from && ends.to ? ends : null;
      },
    };

    tool.update(pose.emulatedPosition ? null : m, frame, space, view);
    if (!tool.compass) {
      tool.draw(ctx, screenView);
      return;
    }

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
        ctx.fillText(t('openedHere'), pin.x, pin.y - 18);
      }

      const delta = camera.map((v, i) => v - origin[i]);
      const [e, n, u] = xrToWorld(delta, offset);
      const part = (v, plus, minus) => t(v < 0 ? minus : plus, { distance: num(Math.abs(v), 2, ' m') });
      const moved = north
        ? [part(e, 'movedEast', 'movedWest'), part(n, 'movedNorth', 'movedSouth'), part(u, 'movedUp', 'movedDown')]
        : [num(Math.hypot(...delta), 2, ' m')];
      set('ar-moved', t('sinceOpening', { distance: moved.join(', ') }));
    }
    updateHud(north ? wrap(xrHeading + offset) : null, $('ar-moved').textContent);
  };

  if (tool.panel) $(tool.panel).hidden = false;
  $('ar').classList.toggle('exploring', !!tool.compass);
  tool.update(null);
  space.addEventListener('reset', () => {
    origin = null;
    trail = [];
    tool.restart();
  });

  ar = { stop: () => xr.end().catch(() => {}), losesWork: tool.losesWork };
  // Also runs when the phone's back button ends the session.
  xr.addEventListener('end', () => {
    if (tool.panel) $(tool.panel).hidden = true;
    delete $('ar').dataset.side;
    delete $('ar').dataset.step;
    $('ar').classList.remove('flipped');
    $('tool-info').classList.remove('problem');
    if (ar) {
      ar.stop = null;
      closeAR();
    }
    finished?.(tool.results?.() ?? []);
  });
  set('ar-moved', '');
  xr.requestAnimationFrame(onFrame);
}

/** Closes whichever AR view is open and releases the camera. The text with the key `message` is shown in `note`. Await it to know that AR has ended. */
export function closeAR(message, note = 'ar-note') {
  const running = ar;
  ar = null;
  const stopped = running?.stop?.();
  closeSheet();
  $('ar').hidden = true;
  $('ar').classList.remove('xr');
  if (message) {
    $(note).hidden = false;
    say(note, message);
  }
  return stopped;
}

/** Closes the AR view from its button. It asks first if that would throw away unfinished work. */
export function leaveAR() {
  if (ar?.losesWork?.()) confirmLeaving(() => closeAR());
  else closeAR();
}

/** Works out which kind of AR this browser has and shows what it can do. */
export async function describeAR() {
  trackingSupported = (await navigator.xr?.isSessionSupported('immersive-ar').catch(() => false)) ?? false;
  $('aim-tools').hidden = !trackingSupported;
  $('aim-note').hidden = trackingSupported;
  say('aim-note', 'aimUnsupported');
  $('phone-setting').hidden = !trackingSupported;
  say('ar-note', trackingSupported ? 'arTracked' : 'arCamera');
}

let opening = false;

/**
 * Opens the best AR view this browser supports. Call it from a tap.
 * `createTool` makes what tracked AR runs, from the WebXR session and its WebGL context. `options.features` lists
 * the WebXR features it needs, and `options.extras` those it can do without. With `options.failed`, a text key, that text is shown in the element `options.note` if
 * tracked AR does not start. Without it, the camera view opens instead. `options.finished` receives the
 * tool's results when AR closes, also with the phone's back button. Resolves to whether AR is open.
 */
export async function openAR(createTool = createExplorer, options) {
  if (opening || ar) return false;
  opening = true;
  try {
    await (trackingSupported ? startTrackedAR(createTool, options) : startCameraAR());
    return ar !== null;
  } finally {
    opening = false;
  }
}
