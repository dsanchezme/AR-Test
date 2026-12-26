// Measures lengths by aiming the camera at one end and then at the other, on any surface or on one wall.
import { separation, chooseHit, hasDrifted } from './math.js';
import { meetFloorEdge, meetWall, tooNear } from './geometry.js';
import { createPointTool } from './points.js';
import { drawLine, drawWall } from './draw.js';
import { $, set, distance } from './dom.js';
import { t, say } from './i18n.js';

/*
 * Every two points make one measurement. Its length is stored and never recalculated, so moving the phone
 * cannot change it. `base` is how many points come before the first measurement.
 */
function lengths({ base, place, hint, missing, reject, step, draw, edges }) {
  const measurements = (points) => {
    const pairs = [];
    for (let i = base; i < points.length; i += 2) pairs.push([points[i], points[i + 1]]);
    return pairs;
  };
  const measuring = (points) => points.length > base && (points.length - base) % 2 === 1;
  const current = ([start, end]) => separation(start.position, end.position).straight;
  const drifted = (pair) => !!pair[1] && hasDrifted(pair[1].length, current(pair));

  // How the last length was found, so that a screenshot is enough to look into a wrong one.
  const showFacts = (pair) => {
    const [start, end] = pair;
    $('tool-facts').hidden = false;
    say('tool-facts', 'aimFacts', {
      start: t(start.kind),
      end: t(end.kind),
      range: distance((start.range + end.range) / 2),
      now: distance(current(pair), 1),
    });
  };

  return {
    place,
    missing,
    reject,
    edges,
    step,
    results: (points) =>
      measurements(points)
        .filter(([, end]) => end)
        .map((pair) => ({ length: pair[1].length, unsure: drifted(pair) })),
    added(point, points) {
      if (measuring(points)) point.length = separation(points.at(-1).position, point.position).straight;
    },
    hint(points, target) {
      if (points.length < base) return hint(points, target);
      if (measuring(points)) return 'aimEnd';
      if (measurements(points).some(drifted)) return 'aimDrifted';
      return points.length > base ? 'aimDone' : hint(points);
    },
    show(points, target) {
      if (points.length <= base) return;
      const last = points.at(-1);
      const length = measuring(points) ? target && separation(last.position, target.point).straight : last.length;
      $('tool-value').hidden = false;
      set('tool-value', length === null ? '–' : distance(length, 1));
      if (!measuring(points)) showFacts(points.slice(-2));
    },
    draw(ctx, view, points, target) {
      draw?.(ctx, view, points);
      for (const pair of measurements(points)) {
        const [start, end] = pair;
        if (end)
          drawLine(ctx, view, start.position, end.position, distance(end.length, 1) + (drifted(pair) ? ' ?' : ''));
        else if (target) drawLine(ctx, view, start.position, target.point);
      }
    },
  };
}

/** Measures between any two spots that the phone recognises. */
export const createAim = (xr, gl) =>
  createPointTool(
    xr,
    gl,
    lengths({
      base: 0,
      place({ camera, surface, detail }) {
        const point = chooseHit(camera, surface, detail);
        return point && { point, kind: point === surface ? 'aimSurface' : 'aimDetail' };
      },
      hint: () => 'aimStart',
      missing: () => 'aimNoSurface',
    }),
  );

const wallOf = (points) => points.slice(0, 2).map((point) => point.position);

/**
 * Measures on a wall, also a plain one that the phone does not recognise. The first two points are on the
 * line where the wall meets the floor, or come together from that edge in the camera picture. With gravity, they fix where the wall is.
 */
export const createWall = (xr, gl) =>
  createPointTool(
    xr,
    gl,
    lengths({
      base: 2,
      place({ camera, forward, floor, edge }, points) {
        if (points.length >= 2) {
          const point = meetWall(camera, forward, wallOf(points));
          return point && { point, kind: 'aimWall' };
        }
        const known = points.map((point) => point.position);
        const point = meetFloorEdge(camera, forward, floor, known, edge);
        return point && { point, kind: 'aimSurface', along: edge?.along, whole: !!edge && !points.length };
      },
      step: (points) => (points.length < 2 ? 'wallStepMark' : 'wallStepMeasure'),
      edges: (points) => points.length < 2,
      hint: (points, target) => (target?.whole ? 'wallEdge' : ['wallFirst', 'wallSecond', 'wallReady'][points.length]),
      missing: (points) => (points.length < 2 ? 'wallNoFloor' : 'wallAway'),
      reject: ([point], points) => (points.length === 1 && tooNear(points[0].position, point) ? 'wallTooNear' : null),
      draw(ctx, view, points) {
        if (points.length >= 2) drawWall(ctx, view, wallOf(points));
      },
    }),
  );
