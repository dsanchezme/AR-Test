// World axes are east, north, up. Device axes are right, top, out of the screen.
const RAD = Math.PI / 180;

export const wrap = (deg) => ((deg % 360) + 360) % 360;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const NAMES = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'];
export const cardinal = (deg) => NAMES[Math.round(wrap(deg) / 45) % 8];

// Device axes expressed in world axes, from deviceorientation angles (Z-X'-Y'').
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

// The same axes as the viewer sees them, allowing for a rotated screen.
export function screenAxes({ x, y, z }, angle) {
  const c = Math.cos(angle * RAD),
    s = Math.sin(angle * RAD);
  return {
    right: x.map((v, i) => v * c - y[i] * s),
    up: x.map((v, i) => v * s + y[i] * c),
    forward: z.map((v) => -v), // where the rear camera points
  };
}

// Top edge when the phone lies flat, rear camera when it is held upright.
// Adding the two gives a smooth change between those cases.
export function headingOf({ up, forward }) {
  return wrap(Math.atan2(up[0] + forward[0], up[1] + forward[1]) / RAD);
}

export const elevationOf = ({ forward }) => Math.asin(Math.max(-1, Math.min(1, forward[2]))) / RAD;

// WebXR axes are x right, y up, -z forward with an arbitrary yaw.
// `offset` is the compass heading of the WebXR -z axis.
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

export function headingToward(degrees) {
  return [Math.sin(degrees * RAD), Math.cos(degrees * RAD), 0];
}
