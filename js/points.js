// What all camera measuring tools share: aiming, setting steady points, holding them in place, undo and clear.
import { separation, steadyPoint } from './math.js';
import { drawCircle, drawPoint } from './draw.js';
import { $ } from './dom.js';
import { say } from './i18n.js';

/** What the browser has to offer for these tools to work. */
export const AIM_FEATURES = ['hit-test'];

const WINDOW = 400; // milliseconds of readings that are combined into one point
const PATIENCE = 2000; // milliseconds to wait for a steady hand after the button is tapped
const MESSAGE_TIME = 4000; // milliseconds that a message about a problem stays
const FIRST_MOVE = 0.2; // metres the phone has to move before the first point, so it can judge depth from two sides
const TOO_CLOSE = 0.25; // metres; nearer than this the AR camera is out of focus
const TOO_FAR = 4; // metres; small aiming mistakes become large ones beyond this

/**
 * Creates a measuring tool for a running WebXR session. The AR view calls `update` on every frame, then `draw`.
 * Every point is attached to an anchor, which ARCore keeps on the same spot of the real world.
 *
 * `kind` says what makes this tool different from the others:
 * - `place(look, points)` gives the spot the camera is aimed at as `{ point, kind }`, or null. Anything else in it is kept on
 *   the new point. `slack` allows more spread than usual, and `hidden` leaves the point out of the picture. Optional. `look` has the
 *   `camera` position, its `forward` direction, and the nearest recognised `surface`, `floor` and `detail`.
 *   `surfaceLevel` says whether that surface is level.
 * - `hint(points)` is the text key of the instruction, and `missing(points)` the one for when there is no spot.
 * - `reject(point, points, target)` gives the text key of what is wrong with a new point, or null. Optional.
 * - `added(point, points)` completes a new point. Optional.
 * - `show(points, target)` updates the tool's own part of the panel. `values(points)` fills in the texts. Optional.
 * - `finish(points)` runs when `#aim-finish` is tapped, and gives the text key of a problem, or null. Optional.
 * - `step(points)` is the text key of the line above the instruction, which says how far along the person is. Optional.
 * - `results(points)` lists the finished lengths to keep, as { length, unsure }. Optional.
 * - `losesWork(points)` says whether leaving now would throw away work that is not finished. Optional.
 * - `draw(ctx, view, points, target)` draws the tool's lines. `view` comes from `runTrackedAR` in ar.js.
 */
export function createPointTool(xr, kind) {
  let planes = null; // hit test source for flat surfaces
  let features = null; // hit test source for single recognised details
  let samples = []; // recent places where the circle was: { time, point }
  let target = null; // what the circle is on: { point, range, steady, kind }, or null
  let tracking = false;
  let reach = null; // the lowest and highest camera position so far, on each axis
  let moved = false; // whether the phone has moved enough to judge depth
  let waitingSince = null; // when the button was tapped, while the point is not set yet
  let message = { key: null, time: -Infinity }; // the last problem
  let points = [];
  let history = []; // earlier versions of `points`, for undo

  const now = () => performance.now();
  const change = (next) => {
    history.push(points);
    points = next;
  };
  const warn = (key) => {
    message = { key, time: now() };
    navigator.vibrate?.([40, 60, 40]);
  };

  const connect = async () => {
    const space = await xr.requestReferenceSpace('viewer');
    // Chrome only finds flat surfaces unless an experimental flag is on, and it ignores `entityTypes` without saying so.
    // It reads the option only if it supports it, so this getter tells which case it is.
    let choosesTypes = false;
    const source = (type) => {
      const options = {
        space,
        get entityTypes() {
          choosesTypes = true;
          return [type];
        },
      };
      return xr.requestHitTestSource(options).catch(() => null);
    };
    planes = await source('plane');
    if (choosesTypes) features = await source('point');
  };

  const watchMovement = (camera) => {
    reach = camera.map((v, i) => (reach ? [Math.min(v, reach[i][0]), Math.max(v, reach[i][1])] : [v, v]));
    moved ||= Math.hypot(...reach.map(([low, high]) => high - low)) >= FIRST_MOVE;
  };

  const lookAt = (matrix, frame, space) => {
    const hits = (source) =>
      (source ? frame.getHitTestResults(source) : [])
        .map((result) => result.getPose(space)?.transform)
        .filter(Boolean)
        .map(({ position: { x, y, z }, matrix }) => ({ point: [x, y, z], level: Math.abs(matrix[5]) > 0.9 }));
    const surfaces = hits(planes);
    return {
      camera: [matrix[12], matrix[13], matrix[14]],
      forward: [-matrix[8], -matrix[9], -matrix[10]],
      surface: surfaces[0]?.point ?? null,
      surfaceLevel: surfaces[0]?.level ?? false,
      floor: surfaces.findLast(({ level }) => level)?.point ?? null, // the farthest level one is the lowest
      detail: hits(features)[0]?.point ?? null,
    };
  };

  const aim = (look) => {
    const spot = moved ? kind.place(look, points) : null;
    if (!spot) {
      samples = [];
      target = null;
      return;
    }
    const time = now();
    samples = [...samples.filter((sample) => time - sample.time < WINDOW), { time, point: spot.point }];
    const range = separation(look.camera, spot.point).straight;
    const { slack = 1 } = spot;
    const steady = steadyPoint(
      samples.map((sample) => sample.point),
      range * slack,
    );
    target = { ...spot, range, steady };
  };

  const addPoint = (position, frame, space) => {
    const problem = kind.reject?.(position, points, target);
    if (problem) {
      warn(problem);
      return;
    }
    const point = { ...target, position, anchor: null };
    kind.added?.(point, points);
    change([...points, point]);
    navigator.vibrate?.(60);
    // Without anchors the point stays where it is in the session's own coordinates.
    const pose = new XRRigidTransform({ x: position[0], y: position[1], z: position[2] });
    frame.createAnchor?.(pose, space).then(
      (anchor) => (point.anchor = anchor),
      () => {},
    );
  };

  const setWaitingPoint = (frame, space) => {
    if (waitingSince === null) return;
    if (target?.steady) {
      addPoint(target.steady, frame, space);
      waitingSince = null;
    } else if (now() - waitingSince > PATIENCE) {
      warn('aimFailed');
      waitingSince = null;
    }
  };

  const followAnchors = (frame, space) => {
    for (const point of points) {
      const pose = point.anchor && frame.getPose(point.anchor.anchorSpace, space);
      if (pose) point.position = [pose.transform.position.x, pose.transform.position.y, pose.transform.position.z];
    }
  };

  const hint = () => {
    if (!tracking || !moved) return 'aimSearching';
    if (waitingSince !== null) return 'aimHold';
    if (now() - message.time < MESSAGE_TIME) return message.key;
    if (!target) return kind.missing(points);
    if (target.range < TOO_CLOSE) return 'aimTooClose';
    if (target.range > TOO_FAR) return 'aimTooFar';
    return kind.hint(points);
  };

  const refresh = () => {
    $('tool-value').hidden = $('tool-facts').hidden = $('aim-finish').hidden = $('room-edge').hidden = true;
    kind.show(points, target);
    // Texts can hold the number of the next wall.
    say('tool-hint', hint(), kind.values?.(points));
    $('tool-info').classList.toggle('problem', hint() === message.key);
    const step = kind.step?.(points);
    $('tool-step').hidden = !step;
    if (step) say('tool-step', step, kind.values?.(points));
    $('aim-add').setAttribute('aria-disabled', String(!target));
    $('aim-undo').disabled = !history.length;
    $('aim-clear').disabled = !points.length;
  };

  const listening = new AbortController();
  const onClick = (id, action) => $(id).addEventListener('click', action, { signal: listening.signal });
  onClick('aim-add', () => {
    if (tracking && moved) {
      message.time = -Infinity;
      waitingSince ??= now();
    } else {
      // Points to the instruction on the screen instead of doing nothing.
      navigator.vibrate?.([40, 60, 40]);
      $('tool-hint').animate?.({ transform: ['none', 'scale(1.06)', 'none'] }, { duration: 300 });
    }
    refresh();
  });
  const onChange = (id, action) =>
    onClick(id, () => {
      action();
      message.time = -Infinity;
      waitingSince = null;
      refresh();
    });
  onChange('aim-undo', () => {
    if (history.length) points = history.pop();
  });
  onChange('aim-clear', () => {
    if (points.length) change([]);
  });
  onClick('aim-finish', () => {
    const problem = kind.finish?.(points);
    if (problem) warn(problem);
  });
  xr.addEventListener('end', () => listening.abort());
  connect().catch((error) => console.warn('Surface detection did not start', error));

  return {
    /** The id of this tool's panel in the AR view. */
    panel: 'aim-panel',
    results: () => kind.results?.(points) ?? [],
    losesWork: () => kind.losesWork?.(points) ?? false,
    update(matrix, frame, space) {
      tracking = !!matrix;
      if (tracking) {
        const look = lookAt(matrix, frame, space);
        watchMovement(look.camera);
        followAnchors(frame, space);
        aim(look);
      } else {
        samples = [];
        target = null;
      }
      setWaitingPoint(frame, space);
      refresh();
    },
    draw(ctx, view) {
      kind.draw(ctx, view, points, target);
      for (const { position, hidden } of points) if (!hidden) drawPoint(ctx, view.point(position));
      drawCircle(ctx, view.centre, target);
    },
    /** Points without an anchor no longer line up after a tracking restart. */
    restart() {
      if (points.some((point) => !point.anchor)) points = [];
      history = [];
      reach = null;
      moved = false;
      samples = [];
      target = null;
      waitingSince = null;
      refresh();
    },
  };
}
