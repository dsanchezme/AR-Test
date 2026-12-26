// Maths for walls, floors and rooms, with no browser calls. Points are [x, y, z] in WebXR axes, with y up.
// A wall is a pair of points on it, usually on the line where it meets the floor or the ceiling. A corner is [x, z], seen from above.
import { chooseHit, cross, dot, separation } from './math.js';

const LEVEL_TOLERANCE = 0.1; // metres between two readings of the same floor
const ABOVE_PHONE = 0.3; // metres that a ceiling is at least above the phone
const NEAR_DOT = 0.06; // how far from the line of sight an edge may be, as a sine: about 3.5°
const EYE_LEVEL = 0.25; // an edge that is less than 15° above or below the eye does not show its direction
const PARALLEL = Math.sin((15 * Math.PI) / 180); // walls that differ by less than 15° have no useful corner

const subtract = (a, b) => a.map((v, i) => v - b[i]);
const flatCross = ([ax, az], [bx, bz]) => ax * bz - az * bx;
const alongWall = ([a, b]) => {
  const [x, , z] = subtract(b, a);
  const length = Math.hypot(x, z);
  return [x / length, z / length];
};

/** Where a line of sight meets an endless flat surface, or null if that is behind the camera or too far away. */
export function meetPlane(camera, forward, point, normal, farthest = 15) {
  const distance = dot(subtract(point, camera), normal) / dot(forward, normal);
  return distance > 0 && distance <= farthest ? camera.map((v, i) => v + forward[i] * distance) : null;
}

/** Where a line of sight meets a wall. Walls are taken to be exactly vertical. */
export function meetWall(camera, forward, wall) {
  const [x, z] = alongWall(wall);
  return meetPlane(camera, forward, wall[0], [z, 0, -x]);
}

/**
 * Where a line of sight meets the floor. `surface` is what the phone recognised there, if anything, and `known`
 * holds the floor points set so far. A surface at another height, such as a table, is ignored once the floor is known.
 */
export function meetFloor(camera, forward, surface, known) {
  if (!known.length) return surface;
  const height = known.reduce((sum, point) => sum + point[1], 0) / known.length;
  if (surface && Math.abs(surface[1] - height) < LEVEL_TOLERANCE) return surface;
  return meetPlane(camera, forward, [0, height, 0], [0, 1, 0]);
}

/**
 * Where a line of sight ends on something that touches a wall, such as a picture or the back edge of a cupboard.
 * `surface` and `detail` are what the phone recognised there. A level surface only counts if it is not the floor,
 * which the phone also "sees" behind walls.
 */
export function meetObject(camera, surface, level, detail, floorPoints) {
  const isFloor = !floorPoints.length || Math.abs(surface?.[1] - floorPoints[0][1]) < LEVEL_TOLERANCE;
  return chooseHit(camera, level && isFloor ? null : surface, detail);
}

/**
 * Finds a spot that was aimed at from two places. Each sight is `{ camera, forward }`. `step` is how far the second
 * place is to the side of the first line of sight, and `gap` how closely the two lines pass each other, in metres.
 * `point` is null if the lines do not meet in front of the phone.
 */
export function triangulate(first, second) {
  const between = subtract(second.camera, first.camera);
  const [a, b] = [first.forward, second.forward];
  const [across, alongA, alongB] = [dot(a, b), dot(between, a), dot(between, b)];
  const step = Math.sqrt(Math.max(0, dot(between, between) - alongA ** 2));
  const spread = 1 - across ** 2;
  if (spread < 1e-6) return { point: null, step, gap: Infinity };
  const [s, u] = [(alongA - across * alongB) / spread, (across * alongA - alongB) / spread];
  const [onFirst, onSecond] = [first.camera.map((v, i) => v + a[i] * s), second.camera.map((v, i) => v + b[i] * u)];
  const point = s > 0 && u > 0 ? onFirst.map((v, i) => (v + onSecond[i]) / 2) : null;
  return { point, step, gap: separation(onFirst, onSecond).straight };
}

/**
 * Where a line of sight meets the top of one of the marked walls, or null if that is not clearly above the phone.
 * Inside a room, the nearest wall is the one in view.
 */
export function meetWallTop(camera, forward, walls) {
  const spots = walls.map((wall) => meetWall(camera, forward, wall)).filter(Boolean);
  const [nearest] = spots.sort((a, b) => separation(camera, a).straight - separation(camera, b).straight);
  return nearest && nearest[1] - camera[1] > ABOVE_PHONE ? nearest : null;
}

/** Where a line of sight meets a level ceiling at a known height. */
export const meetCeiling = (camera, forward, height) => meetPlane(camera, forward, [0, height, 0], [0, 1, 0]);

/**
 * What an edge in the camera picture says about the room, if it is level. `ends` holds the directions from the camera
 * to two spots on it. `forward` is the direction to the spot nearest to the line of sight, and `along` the direction
 * of the edge itself. The picture shows only the flat surface that holds the camera and the edge, and only one level
 * direction lies on it. Returns null if the edge is not at the dot, or too close to eye level to tell.
 */
export function levelEdge(ends, sight) {
  const across = cross(...ends);
  const normal = across.map((v) => v / Math.sqrt(dot(across, across)));
  const off = dot(sight, normal);
  const slope = Math.hypot(normal[0], normal[2]);
  if (Math.abs(off) > NEAR_DOT || slope < EYE_LEVEL) return null;
  const nearest = sight.map((v, i) => v - normal[i] * off);
  const length = Math.sqrt(dot(nearest, nearest));
  return { forward: nearest.map((v) => v / length), along: [-normal[2] / slope, 0, normal[0] / slope] };
}

/** Like `meetFloor`, but exactly on the edge from `levelEdge`, if there is one. */
export function meetFloorEdge(camera, forward, surface, known, edge) {
  const spot = meetFloor(camera, forward, surface, known);
  return spot && edge ? meetPlane(camera, edge.forward, spot, [0, 1, 0]) : spot;
}

/** Whether two walls run in nearly the same direction, so that they do not meet in a clear corner. */
export const parallel = (a, b) => Math.abs(flatCross(alongWall(a), alongWall(b))) < PARALLEL;

/** The corner where two walls meet, also when neither point is near it. */
export function corner(a, b) {
  const [u, v] = [alongWall(a), alongWall(b)];
  const [x, , z] = subtract(b[0], a[0]);
  const along = flatCross([x, z], v) / flatCross(u, v);
  return [a[0][0] + u[0] * along, a[0][2] + u[1] * along];
}

/** The corners of a room from its walls in order. The first corner is where the last wall meets the first. */
export const roomCorners = (walls) => walls.map((wall, i) => corner(walls.at(i - 1), wall));

/** The length of each wall, starting at the first corner. */
export const wallLengths = (corners) =>
  corners.map(([x, z], i) => {
    const [nextX, nextZ] = corners[(i + 1) % corners.length];
    return Math.hypot(nextX - x, nextZ - z);
  });

/** Square metres. It is negative when the corners run anticlockwise on the plan. */
export const signedArea = (corners) =>
  corners.reduce((sum, point, i) => sum + flatCross(point, corners[(i + 1) % corners.length]), 0) / 2;

/** Whether any two walls cut through each other, which means that they were not marked in order. */
export function wallsCross(corners) {
  const side = (a, b, p) => Math.sign(flatCross([b[0] - a[0], b[1] - a[1]], [p[0] - a[0], p[1] - a[1]]));
  const count = corners.length;
  for (let i = 0; i < count; i++) {
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue; // neighbours share a corner
      const [a, b, c, d] = [corners[i], corners[i + 1], corners[j], corners[(j + 1) % count]];
      if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return true;
    }
  }
  return false;
}

/** The corners turned so that the longest wall is level, which makes a plan easier to read. */
export function straighten(corners) {
  const lengths = wallLengths(corners);
  const longest = lengths.indexOf(Math.max(...lengths));
  const [x, z] = corners[longest];
  const [nextX, nextZ] = corners[(longest + 1) % corners.length];
  const [cos, sin] = [(nextX - x) / lengths[longest], (nextZ - z) / lengths[longest]];
  return corners.map(([px, pz]) => [px * cos + pz * sin, pz * cos - px * sin]);
}

/** How far apart two points of a wall's base have to be to give its direction, in metres. */
export const MIN_BASE = 0.3;
export const tooNear = (a, b) => separation(a, b).level < MIN_BASE;
