// Marks every wall of a room in order, with two points on the line where each wall meets the floor.
// Neighbouring walls are extended until they meet, so a corner can be hidden behind furniture.
import { corner, meetFloor, parallel, roomCorners, tooNear, wallsCross } from './geometry.js';
import { createPointTool } from './points.js';
import { drawLine } from './draw.js';
import { $ } from './dom.js';
import { t, say } from './i18n.js';

const FEWEST_WALLS = 3;
const CORNER_HEIGHT = 2.4; // metres, only for drawing

const wallsOf = (points) => {
  const walls = [];
  for (let i = 0; i + 1 < points.length; i += 2) walls.push([points[i].position, points[i + 1].position]);
  return walls;
};

/** `finished` receives the corners of the room, as described in geometry.js. */
export const createRoom = (finished) => (xr) =>
  createPointTool(xr, {
    place({ camera, forward, floor }, points) {
      const known = points.map((point) => point.position);
      const point = meetFloor(camera, forward, floor, known);
      return point && { point, kind: 'aimSurface' };
    },
    missing: () => 'wallNoFloor',
    hint: (points) => (points.length % 2 ? 'roomSecond' : 'roomFirst'),
    values: (points) => ({ number: Math.floor(points.length / 2) + 1 }),
    reject(point, points) {
      if (points.length % 2 === 0) return null;
      const start = points.at(-1).position;
      if (tooNear(start, point)) return 'wallTooNear';
      const previous = wallsOf(points).at(-1);
      return previous && parallel(previous, [start, point]) ? 'roomParallel' : null;
    },
    show(points) {
      const ready = points.length % 2 === 0 && points.length / 2 >= FEWEST_WALLS;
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
      walls.forEach(([a, b], i) => {
        drawLine(ctx, view, a, b, t('roomWall', { number: i + 1 }));
        if (i === 0) return;
        const [x, z] = corner(walls[i - 1], walls[i]);
        drawLine(ctx, view, [x, a[1], z], [x, a[1] + CORNER_HEIGHT, z]);
      });
      if (points.length % 2 && target) drawLine(ctx, view, points.at(-1).position, target.point);
    },
  });
