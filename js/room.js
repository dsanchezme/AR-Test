// Marks every wall of a room in order, with two points on each: where it meets the floor or the ceiling, or on
// something that touches it, such as a picture.
// Neighbouring walls are extended until they meet, so a corner can be hidden behind furniture.
import {
  corner,
  meetCeiling,
  meetFloor,
  meetObject,
  meetWallTop,
  parallel,
  roomCorners,
  tooNear,
  wallsCross,
} from './geometry.js';
import { createPointTool } from './points.js';
import { drawLine } from './draw.js';
import { $ } from './dom.js';
import { t, say } from './i18n.js';

const FEWEST_WALLS = 3;
const CORNER_HEIGHT = 2.4; // metres, only for drawing until the ceiling is known

// A point's role is 'floor' or 'ceiling' for the edge of a wall that it is on, or 'object' for something that
// touches the wall. One extra point, with the role 'height', is where a wall that is already marked meets the ceiling. It gives the ceiling's height.
const withRole = (points, role) => points.filter((point) => point.role === role).map((point) => point.position);
const onWalls = (points) => points.filter((point) => point.role !== 'height');
const ceilingOf = (points) => withRole(points, 'height')[0]?.[1] ?? null;
const wallsOf = (points) => {
  const marked = onWalls(points);
  const walls = [];
  for (let i = 0; i + 1 < marked.length; i += 2) walls.push([marked[i].position, marked[i + 1].position]);
  return walls;
};
const halfMarked = (points) => onWalls(points).length % 2 === 1;
const edge = () => document.querySelector('input[name=edge]:checked').value;

/** `finished` receives the corners of the room, as described in geometry.js. */
export const createRoom = (finished) => (xr) => {
  document.querySelector('input[name=edge][value=floor]').checked = true;

  return createPointTool(xr, {
    place({ camera, forward, floor, surface, surfaceLevel, detail }, points) {
      let point;
      let role = edge();
      if (role === 'floor') {
        point = meetFloor(camera, forward, floor, withRole(points, 'floor'));
      } else if (role === 'object') {
        point = meetObject(camera, surface, surfaceLevel, detail, withRole(points, 'floor'));
      } else if (ceilingOf(points) !== null) {
        point = meetCeiling(camera, forward, ceilingOf(points));
      } else {
        const walls = wallsOf(points);
        role = 'height';
        point = walls.length ? meetWallTop(camera, forward, walls) : null;
      }
      return point && { point, role, kind: 'aimSurface' };
    },
    missing(points) {
      if (edge() === 'floor') return 'wallNoFloor';
      if (edge() === 'object') return 'roomNoObject';
      return wallsOf(points).length ? 'roomLookUp' : 'roomNeedsWall';
    },
    hint(points) {
      if (edge() === 'floor') return halfMarked(points) ? 'roomSecond' : 'roomFirst';
      if (edge() === 'object') return halfMarked(points) ? 'roomObjectSecond' : 'roomObjectFirst';
      if (ceilingOf(points) === null) return 'roomHeight';
      return halfMarked(points) ? 'roomCeilingSecond' : 'roomCeilingFirst';
    },
    values: (points) => ({ number: wallsOf(points).length + 1 }),
    reject(point, points, { role }) {
      if (role === 'height' || !halfMarked(points)) return null;
      const start = onWalls(points).at(-1).position;
      if (tooNear(start, point)) return 'wallTooNear';
      const previous = wallsOf(points).at(-1);
      return previous && parallel(previous, [start, point]) ? 'roomParallel' : null;
    },
    show(points) {
      const ready = !halfMarked(points) && wallsOf(points).length >= FEWEST_WALLS;
      $('room-edge').hidden = false;
      $('aim-finish').hidden = $('aim-facts').hidden = !ready;
      if (ready) say('aim-facts', 'roomReady');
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
      const floor = Math.min(...points.map((point) => point.position[1])); // or the lowest point known
      const top = ceilingOf(points) ?? floor + CORNER_HEIGHT;
      walls.forEach(([a, b], i) => {
        drawLine(ctx, view, a, b, t('roomWall', { number: i + 1 }));
        if (i === 0) return;
        const [x, z] = corner(walls[i - 1], walls[i]);
        drawLine(ctx, view, [x, floor, z], [x, top, z]);
      });
      if (halfMarked(points) && target && target.role !== 'height') {
        drawLine(ctx, view, onWalls(points).at(-1).position, target.point);
      }
    },
  });
};
