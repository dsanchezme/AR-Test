import test from 'node:test';
import assert from 'node:assert/strict';
import {
  corner,
  levelEdge,
  meetCeiling,
  meetFloor,
  meetFloorEdge,
  meetObject,
  meetWall,
  meetWallTop,
  parallel,
  roomCorners,
  signedArea,
  straighten,
  triangulate,
  wallLengths,
  wallsCross,
} from '../../js/geometry.js';

const close = (actual, expected) =>
  actual.flat().forEach((v, i) => assert.ok(Math.abs(v - expected.flat()[i]) < 1e-9, `${actual} is not ${expected}`));
const wall = (x1, z1, x2, z2) => [
  [x1, 0, z1],
  [x2, 0, z2],
];

test('a line of sight meets a wall, but not one behind the camera or almost out of reach', () => {
  const base = wall(-1, -2, 1, -2);
  close(meetWall([0, 1, 0], [0, 0, -1], base), [0, 1, -2]);
  close(meetWall([0, 1, 0], [0, Math.SQRT1_2, -Math.SQRT1_2], base), [0, 3, -2]);
  assert.equal(meetWall([0, 1, 0], [0, 0, 1], base), null);
  assert.equal(meetWall([0, 1, 0], [1, 0, 0], base), null);
});

test('the floor keeps its height when something else is recognised there', () => {
  const down = [0, -Math.SQRT1_2, -Math.SQRT1_2];
  const known = [[3, 0, 3]];
  assert.equal(meetFloor([0, 1, 0], down, null, []), null);
  assert.deepEqual(meetFloor([0, 1, 0], down, [0, 0.4, -0.6], []), [0, 0.4, -0.6]);
  assert.deepEqual(meetFloor([0, 1, 0], down, [0, 0.02, -0.98], known), [0, 0.02, -0.98]);
  close(meetFloor([0, 1, 0], down, [0, 0.7, -0.3], known), [0, 0, -1]);
  assert.equal(meetFloor([0, 1, 0], [0, 0.1, -1], null, known), null);
});

test('a marked wall gives the height of the ceiling, and that gives spots on the ceiling', () => {
  const walls = [wall(-1, -2, 1, -2), wall(3, -1, 3, 1)];
  const up = [0, Math.SQRT1_2, -Math.SQRT1_2];
  close(meetWallTop([0, 1, 0], up, walls), [0, 3, -2]);
  assert.equal(meetWallTop([0, 1, 0], [0, 0, -1], walls), null); // not above the phone
  assert.equal(meetWallTop([0, 1, 0], [0, Math.SQRT1_2, Math.SQRT1_2], walls), null); // no wall there
  close(meetCeiling([0, 1, 0], up, 2.5), [0, 2.5, -1.5]);
  assert.equal(meetCeiling([0, 1, 0], [0, -1, 0], 2.5), null);
});

test('an object on a wall counts, but the floor seen behind the wall does not', () => {
  const camera = [0, 1.4, 0];
  const floor = [[0, 0, -1]];
  const top = [0, 0.8, -2]; // of a cupboard
  assert.deepEqual(meetObject(camera, top, true, null, floor), top);
  assert.equal(meetObject(camera, [0, 0.02, -6], true, null, floor), null);
  assert.equal(meetObject(camera, top, true, null, []), null); // it could be the floor
  const picture = [0, 1.5, -2];
  assert.deepEqual(meetObject(camera, picture, false, null, []), picture);
  assert.deepEqual(meetObject(camera, [0, 0.02, -6], true, [0, 1.2, -2], floor), [0, 1.2, -2]);
  assert.equal(meetObject(camera, null, false, null, floor), null);
});

test('a spot is found from two places', () => {
  const toward = (camera, spot) => {
    const way = spot.map((v, i) => v - camera[i]);
    return { camera, forward: way.map((v) => v / Math.hypot(...way)) };
  };
  const spot = [0.3, 1.6, -2.5];
  const first = toward([0, 1.4, 0], spot);
  const found = triangulate(first, toward([0.6, 1.4, 0.1], spot));
  close(found.point, spot);
  assert.ok(found.gap < 1e-9 && found.step > 0.5 && found.step < 0.65);
  assert.ok(triangulate(first, toward([0.6, 1.4, 0], [0.3, 2, -2.5])).gap > 0.1); // another spot
  assert.equal(triangulate(first, toward([0.6, 1.4, 0], [2, 1.4, -1])).point, null); // the lines part
  assert.equal(triangulate(first, { ...first, camera: [1, 1.4, 0] }).point, null); // parallel
});

test('walls meet in a corner that neither was marked at, in any marking direction', () => {
  close(corner(wall(0, 0, 1, 0), wall(3, 1, 3, 2)), [3, 0]);
  close(corner(wall(1, 0, 0, 0), wall(3, 2, 3, 1)), [3, 0]);
  assert.equal(parallel(wall(0, 0, 1, 0), wall(5, 3, 2, 3.1)), true);
  assert.equal(parallel(wall(0, 0, 1, 0), wall(0, 0, 1, 1)), false);
});

test('an L-shaped room has the right walls and area', () => {
  const walls = [
    wall(1, 0, 3, 0),
    wall(4, 0.5, 4, 1.5),
    wall(3.5, 2, 2.5, 2),
    wall(2, 2.5, 2, 4),
    wall(1.5, 5, 0.5, 5),
    wall(0, 4, 0, 1),
  ];
  const corners = roomCorners(walls);
  close(wallLengths(corners), [4, 2, 2, 3, 2, 5]);
  assert.equal(Math.abs(signedArea(corners)), 14);
  assert.equal(wallsCross(corners), false);
  close(wallLengths(straighten(corners)), wallLengths(corners));
  assert.ok(Math.abs(signedArea(straighten(corners)) - signedArea(corners)) < 1e-9);
});

test('straighten levels the longest wall and wallsCross finds a wrong order', () => {
  // The longest wall runs from the last corner to the first.
  const [a, , b] = straighten([
    [0, 0],
    [3, 3],
    [2, 4],
  ]);
  assert.ok(Math.abs(a[1] - b[1]) < 1e-9);
  const crossed = [
    [0, 0],
    [2, 2],
    [2, 0],
    [0, 2],
  ];
  assert.equal(wallsCross(crossed), true);
});

test('works out the direction of a level edge and the spot on it from one picture', () => {
  const camera = [0, 1.4, 0];
  const toward = (point) => {
    const [x, y, z] = point.map((v, i) => v - camera[i]);
    return [x, y, z].map((v) => v / Math.hypot(x, y, z));
  };
  // The base of a wall that runs from (-1, -2) to (1, -3), and a sight that passes 3 cm in front of it.
  const ends = [toward([-1, 0, -2]), toward([1, 0, -3])];
  const edge = levelEdge(ends, toward([0, 0, -2.47]));
  const long = Math.hypot(2, 1);
  close([Math.abs(edge.along[0]), edge.along[1], Math.abs(edge.along[2])], [2 / long, 0, 1 / long]);
  assert.ok(edge.along[0] * edge.along[2] < 0);

  const surface = [0, 0, -2.47];
  const spot = meetFloorEdge(camera, toward(surface), surface, [], edge);
  assert.ok(Math.abs(spot[2] - (-2.5 - spot[0] / 2)) < 1e-9 && Math.abs(spot[1]) < 1e-9, `${spot} is not on the edge`);
  close(meetFloorEdge(camera, toward(surface), surface, [], null), surface);

  assert.equal(levelEdge(ends, toward([0, 0, -2])), null); // the dot is not on it
  const eyeLevel = [toward([-1, 1.45, -2]), toward([1, 1.45, -3])];
  assert.equal(levelEdge(eyeLevel, toward([0, 1.45, -2.5])), null);
});
