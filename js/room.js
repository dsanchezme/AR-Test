// Marks every wall of a room in order, with two points on each: where it meets the floor or the ceiling, or on
// something that touches it, such as a picture.
// Where the camera picture shows that line, one tap marks the whole wall.
// Neighbouring walls are extended until they meet, so a corner can be hidden behind furniture.
import {
  corner,
  meetCeiling,
  meetFloorEdge,
  meetObject,
  meetWallTop,
  parallel,
  roomCorners,
  tooNear,
  triangulate,
  wallsCross,
} from './geometry.js';
import { separation } from './math.js';
import { createPointTool } from './points.js';
import { drawLine } from './draw.js';
import { $ } from './dom.js';
import { t } from './i18n.js';

const FEWEST_WALLS = 3;
const STEP = 0.4; // metres to the side between two sights of one spot
const SAME_SPOT = 0.04; // how far two sights may miss each other, as a part of the distance
const SIGHT = 2; // metres in front of the phone, where the point that holds a line of sight is put
const CORNER_HEIGHT = 2.4; // metres, only for drawing until the ceiling is known

// A point's role says what it is on: 'floor' or 'ceiling' for the edge of a wall, 'object' for something that
// touches the wall. Two kinds of extra points are not on a wall that is being marked:
// - 'sight' holds a line of sight. An object where the phone recognises no surface is aimed at from two places.
// - 'height' is where a wall that is already marked meets the ceiling. It gives the ceiling's height.
const withRole = (points, role) => points.filter((point) => point.role === role).map((point) => point.position);
const onWalls = (points) => points.filter((point) => point.role !== 'height' && point.role !== 'sight');
const openSight = (points) => (points.at(-1)?.role === 'sight' && edge() === 'object' ? points.at(-1) : null);
const sightOf = ({ position, forward }) => ({ camera: position.map((v, i) => v - forward[i] * SIGHT), forward });
const ceilingOf = (points) => withRole(points, 'height')[0]?.[1] ?? null;
const wallsOf = (points) => {
  const marked = onWalls(points);
  const walls = [];
  for (let i = 0; i + 1 < marked.length; i += 2) walls.push([marked[i].position, marked[i + 1].position]);
  return walls;
};
const halfMarked = (points) => onWalls(points).length % 2 === 1;
const complete = (points) => !halfMarked(points) && wallsOf(points).length >= FEWEST_WALLS;
const edge = () => document.querySelector('input[name=edge]:checked').value;

/** `finished` receives the corners of the room, as described in geometry.js. */
export const createRoom = (finished) => (xr, gl) => {
  document.querySelector('input[name=edge][value=floor]').checked = true;
  let sightProblem = 'roomStep'; // why the second sight of an object cannot be used yet

  const placeObject = ({ camera, forward, surface, surfaceLevel, detail }, points) => {
    const first = openSight(points);
    if (first) {
      const { point, step, gap } = triangulate(sightOf(first), { camera, forward });
      sightProblem = step < STEP ? 'roomStep' : 'roomSightMiss';
      if (step < STEP || !point || gap > separation(camera, point).straight * SAME_SPOT) return null;
      return { point, role: 'object', kind: 'aimSurface', slack: 3 };
    }
    const point = meetObject(camera, surface, surfaceLevel, detail, withRole(points, 'floor'));
    if (point) return { point, role: 'object', kind: 'aimSurface' };
    return { point: camera.map((v, i) => v + forward[i] * SIGHT), role: 'sight', forward, hidden: true };
  };

  const placeSpot = (look, points) => {
    const { camera, floor, edge: found } = look;
    const forward = found?.forward ?? look.forward;
    let point;
    let role = edge();
    if (role === 'floor') {
      point = meetFloorEdge(camera, look.forward, floor, withRole(points, 'floor'), found);
    } else if (role === 'object') {
      return placeObject(look, points);
    } else if (ceilingOf(points) !== null) {
      point = meetCeiling(camera, forward, ceilingOf(points));
    } else {
      const walls = wallsOf(points);
      role = 'height';
      point = walls.length ? meetWallTop(camera, forward, walls) : null;
    }
    return point && { point, role, kind: 'aimSurface' };
  };

  return createPointTool(xr, gl, {
    edges: () => true,
    place(look, points) {
      const spot = placeSpot(look, points);
      if (!look.edge || !spot || spot.role === 'sight') return spot;
      return { ...spot, along: look.edge.along, whole: spot.role !== 'height' && !halfMarked(points) };
    },
    missing(points) {
      if (edge() === 'floor') return 'wallNoFloor';
      if (edge() === 'object') return sightProblem;
      return wallsOf(points).length ? 'roomLookUp' : 'roomNeedsWall';
    },
    hint(points, target) {
      if (target.whole) return edge() === 'object' ? 'roomObjectEdge' : 'roomWallEdge';
      if (edge() === 'floor') return halfMarked(points) ? 'roomSecond' : 'roomFirst';
      if (openSight(points)) return 'roomSightAgain';
      if (edge() === 'object') return halfMarked(points) ? 'roomObjectSecond' : 'roomObjectFirst';
      if (ceilingOf(points) === null) return 'roomHeight';
      return halfMarked(points) ? 'roomCeilingSecond' : 'roomCeilingFirst';
    },
    values: (points) => ({ number: wallsOf(points).length + 1, count: wallsOf(points).length }),
    step: (points) => (complete(points) ? 'roomReady' : 'roomProgress'),
    losesWork: (points) => points.length > 0,
    reject(added, points, { role }) {
      if (role === 'height' || role === 'sight') return null;
      const wall = halfMarked(points) ? [onWalls(points).at(-1).position, ...added] : added;
      if (wall.length < 2) return null;
      if (tooNear(...wall)) return 'wallTooNear';
      const previous = wallsOf(points).at(-1);
      return previous && parallel(previous, wall) ? 'roomParallel' : null;
    },
    show(points) {
      $('room-edge').hidden = false;
      $('aim-finish').hidden = !complete(points);
    },
    finish(points) {
      // The points are read together at the end, after all of ARCore's corrections.
      const walls = wallsOf(points);
      if (parallel(walls.at(-1), walls[0])) return 'roomOpen';
      const corners = roomCorners(walls);
      if (wallsCross(corners)) return 'roomCrossed';
      finished(corners);
      return null;
    },
    draw(ctx, view, points, target) {
      const walls = wallsOf(points);
      const floor = Math.min(...onWalls(points).map((point) => point.position[1])); // or the lowest point known
      const top = ceilingOf(points) ?? floor + CORNER_HEIGHT;
      walls.forEach(([a, b], i) => {
        drawLine(ctx, view, a, b, t('roomWall', { number: i + 1 }));
        if (i === 0) return;
        const [x, z] = corner(walls[i - 1], walls[i]);
        drawLine(ctx, view, [x, floor, z], [x, top, z]);
      });
      const sight = openSight(points);
      if (sight) {
        const { camera, forward } = sightOf(sight);
        const [near, far] = [0.5, 8].map((distance) => camera.map((v, i) => v + forward[i] * distance));
        drawLine(ctx, view, near, far);
      }
      if (halfMarked(points) && ['floor', 'ceiling', 'object'].includes(target?.role)) {
        drawLine(ctx, view, onWalls(points).at(-1).position, target.point);
      }
    },
  });
};
