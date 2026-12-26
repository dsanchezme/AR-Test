// World axes are east, north, up. Device axes are right, top, out of the screen.
const RAD = Math.PI / 180;

/** Brings any angle into the range 0 to 360. */
export const wrap = (deg) => ((deg % 360) + 360) % 360;
/** Dot product of two 3D vectors. */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Cross product of two 3D vectors. */
export const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];

const NAMES = ['north', 'northEast', 'east', 'southEast', 'south', 'southWest', 'west', 'northWest'];
/** The text key of the nearest of eight compass names, for a heading in degrees. */
export const cardinal = (deg) => NAMES[Math.round(wrap(deg) / 45) % 8];

/**
 * Turns the three deviceorientation angles, in degrees, into the phone's axes in world axes.
 * The browser applies them in the order Z, X', Y''.
 */
export function deviceAxes(alpha, beta, gamma) {
  const cA = Math.cos(alpha * RAD),
    sA = Math.sin(alpha * RAD);
  const cB = Math.cos(beta * RAD),
    sB = Math.sin(beta * RAD);
  const cG = Math.cos(gamma * RAD),
    sG = Math.sin(gamma * RAD);
  return {
    x: [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG],
    y: [-sA * cB, cA * cB, sB],
    z: [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG],
  };
}

/** The same axes as the viewer sees them. `angle` is the screen rotation in degrees. */
export function screenAxes({ x, y, z }, angle) {
  const c = Math.cos(angle * RAD),
    s = Math.sin(angle * RAD);
  return {
    right: x.map((v, i) => v * c - y[i] * s),
    up: x.map((v, i) => v * s + y[i] * c),
    forward: z.map((v) => -v), // where the rear camera points
  };
}

/**
 * Compass heading in degrees: the top edge when the phone lies flat, the rear camera when
 * it is held upright. Adding the two gives a smooth change between those cases.
 */
export function headingOf({ up, forward }) {
  return wrap(Math.atan2(up[0] + forward[0], up[1] + forward[1]) / RAD);
}

/** Degrees the rear camera points above the horizon. Negative is below. */
export const elevationOf = ({ forward }) => Math.asin(Math.max(-1, Math.min(1, forward[2]))) / RAD;

/**
 * Converts a WebXR vector to world axes. WebXR axes are x right, y up, -z forward, turned by
 * an unknown amount: `offset` is the compass heading of the WebXR -z axis, in degrees.
 */
export function xrToWorld([x, y, z], offset) {
  const c = Math.cos(offset * RAD),
    s = Math.sin(offset * RAD);
  return [x * c - z * s, -x * s - z * c, y];
}

/** How far apart two WebXR points are, in metres: straight, along the floor, and in height. */
export function separation(a, b) {
  const [x, y, z] = b.map((v, i) => v - a[i]);
  return { straight: Math.hypot(x, y, z), level: Math.hypot(x, z), height: y };
}

/** The horizontal unit vector, in world axes, that points toward a heading in degrees. */
export function headingToward(degrees) {
  return [Math.sin(degrees * RAD), Math.cos(degrees * RAD), 0];
}

/**
 * Where the middle of one side of the phone is, seen from its camera: [right, up] in metres
 * along the screen as it is held. `phone` is in millimetres (see phone.js), `side` is left,
 * right, top or bottom of the screen as held, and `angle` is the screen rotation in degrees.
 */
export function sideOffset(phone, side, angle) {
  const c = Math.round(Math.cos(angle * RAD)),
    s = Math.round(Math.sin(angle * RAD));
  // Two opposite corners of the phone, turned the way the screen is held.
  const corners = [
    [-phone.cameraRight, phone.cameraTop],
    [phone.width - phone.cameraRight, phone.cameraTop - phone.height],
  ].map(([x, y]) => [(x * c - y * s) / 1000, (x * s + y * c) / 1000]);
  const [left, right] = [corners[0][0], corners[1][0]].sort((a, b) => a - b);
  const [bottom, top] = [corners[0][1], corners[1][1]].sort((a, b) => a - b);
  if (side === 'left' || side === 'right') return [side === 'left' ? left : right, (top + bottom) / 2];
  return [(left + right) / 2, side === 'top' ? top : bottom];
}

/**
 * Works out the camera position, in whole millimetres, from touching one mark twice with the
 * left side: upright, then turned upside down. Both touches should give the same point, and
 * half the gap between them is the mistake in the entered position.
 * `upright` holds the first point as `side`, and the phone's `right` and `up` axes at the time.
 */
export function cameraCorrection(phone, upright, turnedSide) {
  const mistake = upright.side.map((v, i) => ((v - turnedSide[i]) / 2) * 1000);
  return {
    cameraRight: Math.round(phone.cameraRight + dot(mistake, upright.right)),
    cameraTop: Math.round(phone.cameraTop - dot(mistake, upright.up)),
  };
}

const median = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const MIN_SAMPLES = 8;

/**
 * Combines recent readings of one spot into a single point, or returns null while they are too few or too
 * spread out. The hand's shake moves a far spot more than a near one, so `range` sets how much is allowed.
 */
export function steadyPoint(points, range) {
  if (points.length < MIN_SAMPLES) return null;
  const centre = [0, 1, 2].map((i) => median(points.map((point) => point[i])));
  const allowed = Math.max(0.005, range * 0.015);
  return points.every((point) => separation(point, centre).straight <= allowed) ? centre : null;
}

/**
 * Picks where the camera's line of sight ends: on a flat surface or on a single recognised detail.
 * Surfaces are steadier, but the phone treats the farthest one as endless, so it also "sees" the floor
 * behind a wall. A detail that is clearly nearer than the surface therefore wins.
 */
export function chooseHit(camera, plane, detail) {
  if (!plane || !detail) return plane ?? detail;
  return separation(camera, detail).straight < separation(camera, plane).straight * 0.93 ? detail : plane;
}

/** Whether the ends of a finished measurement have moved apart or together enough to distrust it. */
export const hasDrifted = (length, current) => Math.abs(current - length) > Math.max(0.015, length * 0.05);
