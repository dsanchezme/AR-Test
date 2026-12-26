// Reads GPS, orientation and motion, and keeps the latest values in `state`.
import { wrap, deviceAxes, screenAxes } from './math.js';
import { has } from './dom.js';

/** The latest reading from each sensor. Other modules only read it. */
export const state = {
  axes: null, // smoothed device axes in world coordinates
  angles: null, // raw alpha, beta, gamma
  hasNorth: false, // false when the sensors only give relative rotation
  orientationTime: 0, // performance.now() of the last orientation reading
  position: null, // the last GeolocationPosition
  positionProblem: 'waiting', // why there is no current fix, or null when there is one
  motion: null, // the last DeviceMotionEvent
};

let onChange = () => {};
let iosOffset = null;

/** The smoothed axes as the viewer sees them, or null before the first reading. */
export const viewAxes = () =>
  state.axes && screenAxes(state.axes, screen.orientation?.angle ?? window.orientation ?? 0);

function onOrientation(event) {
  if (!has(event.alpha) || !has(event.beta) || !has(event.gamma)) return;
  const ios = has(event.webkitCompassHeading);
  const north = event.absolute || ios;
  // Android can send relative events too. Ignore them once there is a real compass.
  if (state.hasNorth && !north) return;

  let alpha = event.alpha;
  if (ios) {
    // iOS measures alpha from an arbitrary start, so line it up with its compass.
    // That compass follows the top edge and is unreliable when the phone is upright.
    const { y } = deviceAxes(event.alpha, event.beta, event.gamma);
    if (iosOffset === null || Math.hypot(y[0], y[1]) > 0.5) {
      const top = wrap((Math.atan2(y[0], y[1]) * 180) / Math.PI);
      iosOffset = wrap(top - event.webkitCompassHeading);
    }
    alpha = wrap(alpha + iosOffset);
  }

  const next = deviceAxes(alpha, event.beta, event.gamma);
  if (!state.axes || state.hasNorth !== north) {
    state.axes = next;
  } else {
    for (const axis of ['x', 'y', 'z']) {
      state.axes[axis] = state.axes[axis].map((v, i) => v + (next[axis][i] - v) * 0.25);
    }
  }
  state.hasNorth = north;
  state.angles = { alpha, beta: event.beta, gamma: event.gamma };
  state.orientationTime = performance.now();
  onChange();
}

function onMotion(event) {
  state.motion = event;
  onChange();
}

function onPosition(position) {
  state.position = position;
  state.positionProblem = null;
  onChange();
}

function onPositionError(error) {
  state.positionProblem = error.code === error.PERMISSION_DENIED ? 'blocked' : 'no-fix';
  onChange();
}

let watch = null;

/** Follows the GPS position. Needs `startSensors` first. */
export function watchPosition() {
  if (watch !== null) return;
  if (!window.isSecureContext) {
    state.positionProblem = 'insecure';
  } else if (navigator.geolocation) {
    watch = navigator.geolocation.watchPosition(onPosition, onPositionError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 30000,
    });
  } else {
    state.positionProblem = 'unsupported';
  }
}

/** Stops the GPS while nothing shows the position, because it uses a lot of battery. */
export function pausePosition() {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
}

// The answer is 'denied' where the browser wants a tap first, as on iOS.
const ask = (type) => (type?.requestPermission ? type.requestPermission().catch(() => 'denied') : 'granted');

/** Whether the sensors can start without a tap, because the person allowed them on an earlier visit. */
export async function canStartAlone() {
  const location = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
  return location?.state === 'granted' && (await ask(window.DeviceOrientationEvent)) === 'granted';
}

/**
 * Asks for permission and starts every sensor. Call it from a tap: iOS requires that.
 * `changed` runs after each new reading. Resolves to the 'granted' or 'denied'
 * answer for orientation and motion.
 */
export async function startSensors(changed) {
  onChange = changed;
  const [orientation, motion] = await Promise.all([ask(window.DeviceOrientationEvent), ask(window.DeviceMotionEvent)]);

  // Nothing arrives if access was refused, so listening is always safe.
  window.addEventListener('deviceorientationabsolute', onOrientation);
  window.addEventListener('deviceorientation', onOrientation);
  window.addEventListener('devicemotion', onMotion);

  watchPosition();
  return { orientation, motion };
}
