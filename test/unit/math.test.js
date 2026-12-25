import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deviceAxes,
  screenAxes,
  headingOf,
  elevationOf,
  xrToWorld,
  headingToward,
  cardinal,
  separation,
  sideOffset,
  cameraCorrection,
  wrap,
  steadyPoint,
  chooseHit,
  hasDrifted,
} from '../../js/math.js';

const heading = (a, b, g, angle = 0) => headingOf(screenAxes(deviceAxes(a, b, g), angle));
const near = (actual, expected) =>
  assert.ok(Math.abs(wrap(actual - expected + 180) - 180) < 0.01, `${actual} is not ${expected}`);

test('heading stays the same from flat to upright', () => {
  for (const beta of [0, 30, 60, 90, 110]) near(heading(270, beta, 0), 90);
});
test('heading follows the camera with the phone in landscape', () => {
  // Top edge pointing west, screen facing south: the camera looks north.
  const axes = { x: [0, 0, 1], y: [-1, 0, 0], z: [0, -1, 0] };
  near(headingOf(screenAxes(axes, 90)), 0);
});
test('landscape held upright from raw angles', () => {
  near(heading(90, 0, -90, 90), 0);
});
test('camera elevation', () => {
  assert.ok(Math.abs(elevationOf(screenAxes(deviceAxes(0, 90, 0), 0))) < 0.01);
  assert.ok(Math.abs(elevationOf(screenAxes(deviceAxes(0, 0, 0), 0)) + 90) < 0.01);
});
test('WebXR forward maps to its compass heading', () => {
  for (const d of [0, 45, 90, 200]) {
    xrToWorld([0, 0, -1], d).forEach((v, i) => assert.ok(Math.abs(v - headingToward(d)[i]) < 1e-9));
  }
});
test('cardinal names', () => {
  assert.equal(cardinal(359), 'north');
  assert.equal(cardinal(-90), 'west');
});

test('separation is the straight line, not the path', () => {
  assert.deepEqual(separation([1, 1, 1], [4, 1, 5]), { straight: 5, level: 5, height: 0 });
  assert.deepEqual(separation([0, 0, 0], [0, -2, 0]), { straight: 2, level: 0, height: -2 });
});

const phone = { width: 70, height: 150, cameraRight: 50, cameraTop: 20 };
const offset = (side, angle) => sideOffset(phone, side, angle).map((v) => Math.round(v * 1000));

test('sides are measured from the camera', () => {
  assert.deepEqual(offset('left', 0), [-50, -55]);
  assert.deepEqual(offset('right', 0), [20, -55]);
  assert.deepEqual(offset('top', 0), [-15, 20]);
  assert.deepEqual(offset('bottom', 0), [-15, -130]);
});
test('sides follow the screen when the phone is turned', () => {
  // At 90 degrees the phone's top points left and its right side points up.
  assert.deepEqual(offset('left', 90), [-20, -15]);
  assert.deepEqual(offset('right', 90), [130, -15]);
  assert.deepEqual(offset('top', 90), [55, 20]);
  assert.deepEqual(offset('bottom', 90), [55, -50]);
});

test('turning the phone upside down on one mark doubles a camera position mistake', () => {
  // The camera sits at minus the true offset from the mark, and half a turn flips that.
  const reading = (entered) => {
    const [trueX, trueY] = sideOffset(phone, 'left', 0);
    const [x, y] = sideOffset(entered, 'left', 0);
    return Math.round(separation([x - trueX, y - trueY, 0], [trueX - x, trueY - y, 0]).straight * 1000);
  };
  assert.equal(reading(phone), 0);
  assert.equal(reading({ ...phone, cameraRight: 60 }), 20);
  assert.equal(reading({ ...phone, cameraTop: 30 }), 20);
});

test('the camera position is recovered from one mark touched upright and upside down', () => {
  const [trueX, trueY] = sideOffset(phone, 'left', 0);
  const entered = { ...phone, cameraRight: 58, cameraTop: 15 };
  const [x, y] = sideOffset(entered, 'left', 0);
  const upright = { side: [x - trueX, y - trueY, 0], right: [1, 0, 0], up: [0, 1, 0] };
  const corrected = cameraCorrection(entered, upright, [trueX - x, trueY - y, 0]);
  assert.deepEqual(corrected, { cameraRight: 50, cameraTop: 20 });
});

test('steadyPoint combines steady readings and rejects a moving phone', () => {
  const steady = Array.from({ length: 9 }, (_, i) => [1 + (i % 3) * 0.001, 0, -1]);
  assert.deepEqual(steadyPoint(steady, 1), [1.001, 0, -1]);
  assert.equal(steadyPoint(steady.slice(0, 5), 1), null);
  assert.equal(steadyPoint([...steady, [1.05, 0, -1]], 1), null);
});

test('chooseHit prefers a surface unless a detail is clearly in front of it', () => {
  const camera = [0, 0, 0];
  assert.deepEqual(chooseHit(camera, [0, 0, -2], [0, 0, -1.95]), [0, 0, -2]);
  assert.deepEqual(chooseHit(camera, [0, 0, -5], [0, 0, -2]), [0, 0, -2]);
  assert.deepEqual(chooseHit(camera, null, [0, 0, -2]), [0, 0, -2]);
  assert.equal(chooseHit(camera, null, null), null);
});

test('hasDrifted allows small corrections', () => {
  assert.equal(hasDrifted(0.12, 0.13), false);
  assert.equal(hasDrifted(0.12, 0.15), true);
  assert.equal(hasDrifted(2, 2.08), false);
  assert.equal(hasDrifted(2, 1.85), true);
});
