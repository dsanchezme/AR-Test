// Measures by aiming the camera: put the circle on one end, set a point, then do the same at the other end.
// ARCore works out where the camera's line of sight meets a real surface, so nothing has to be calibrated.
import { separation, steadyPoint, chooseHit, hasDrifted } from './math.js';
import { $, set, distance } from './dom.js';
import { t, say } from './i18n.js';

/** What the browser has to offer for this tool to work. */
export const AIM_FEATURES = ['hit-test'];

const WINDOW = 400; // milliseconds of readings that are combined into one point
const PATIENCE = 2000; // milliseconds to wait for a steady hand after the button is tapped
const MESSAGE_TIME = 3000; // milliseconds that a message about a failed point stays
const FIRST_MOVE = 0.2; // metres the phone has to move before the first point, so it can judge depth from two sides
const TOO_CLOSE = 0.25; // metres; nearer than this the AR camera is out of focus
const TOO_FAR = 4; // metres; small aiming mistakes become large ones beyond this

const YELLOW = '#ffd23f';
const INK = '#14211f';
const LABEL_RISE = 32; // pixels above the line, so that the label of a short line does not hide its ends

/**
 * Creates the tool for a running WebXR session. The AR view calls `update` on every frame, then `draw`.
 *
 * Every point is attached to an anchor, which ARCore keeps on the same spot of the real world.
 * A finished length is stored and never recalculated, so moving the phone cannot change it.
 */
export function createAim(xr) {
  let planes = null; // hit test source for flat surfaces
  let features = null; // hit test source for single recognised details
  let samples = []; // recent places where the circle was: { time, point }
  let target = null; // what the circle is on: { point, range, steady, kind }, or null
  let tracking = false;
  let reach = null; // the lowest and highest camera position so far, on each axis
  let moved = false; // whether the phone has moved enough to judge depth
  let waitingSince = null; // when the button was tapped, while the point is not set yet
  let failedAt = -Infinity; // when a point last could not be set
  let points = []; // every two points make one measurement
  let history = []; // earlier versions of `points`, for undo

  const now = () => performance.now();
  const measurements = () => {
    const pairs = [];
    for (let i = 0; i < points.length; i += 2) pairs.push([points[i], points[i + 1]]);
    return pairs;
  };
  const change = (next) => {
    history.push(points);
    points = next;
  };

  const connect = async () => {
    const space = await xr.requestReferenceSpace('viewer');
    const source = (type) => xr.requestHitTestSource({ space, entityTypes: [type] }).catch(() => null);
    [planes, features] = await Promise.all([source('plane'), source('point')]);
  };

  const watchMovement = (camera) => {
    reach = camera.map((v, i) => (reach ? [Math.min(v, reach[i][0]), Math.max(v, reach[i][1])] : [v, v]));
    moved ||= Math.hypot(...reach.map(([low, high]) => high - low)) >= FIRST_MOVE;
  };

  const hit = (frame, space, source) => {
    const pose = source && frame.getHitTestResults(source)[0]?.getPose(space);
    if (!pose) return null;
    const { x, y, z } = pose.transform.position;
    return [x, y, z];
  };

  const aim = (camera, frame, space) => {
    const plane = hit(frame, space, planes);
    const point = chooseHit(camera, plane, hit(frame, space, features));
    if (!point || !moved) {
      samples = [];
      target = null;
      return;
    }
    const time = now();
    samples = [...samples.filter((sample) => time - sample.time < WINDOW), { time, point }];
    const range = separation(camera, point).straight;
    const steady = steadyPoint(
      samples.map((sample) => sample.point),
      range,
    );
    target = { point, range, steady, kind: point === plane ? 'aimSurface' : 'aimDetail' };
  };

  const addPoint = (position, frame, space) => {
    const { kind, range } = target;
    const point = { position, anchor: null, length: null, kind, range };
    if (points.length % 2) point.length = separation(points.at(-1).position, position).straight;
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
      failedAt = now();
      waitingSince = null;
    }
  };

  const followAnchors = (frame, space) => {
    for (const point of points) {
      const pose = point.anchor && frame.getPose(point.anchor.anchorSpace, space);
      if (pose) point.position = [pose.transform.position.x, pose.transform.position.y, pose.transform.position.z];
    }
  };

  const drifted = ([start, end]) => !!end && hasDrifted(end.length, separation(start.position, end.position).straight);

  const hint = () => {
    if (!tracking || !moved) return 'aimSearching';
    if (waitingSince !== null) return 'aimHold';
    if (now() - failedAt < MESSAGE_TIME) return 'aimFailed';
    if (!target) return 'aimNoSurface';
    if (target.range < TOO_CLOSE) return 'aimTooClose';
    if (target.range > TOO_FAR) return 'aimTooFar';
    if (points.length % 2) return 'aimEnd';
    if (measurements().some(drifted)) return 'aimDrifted';
    return points.length ? 'aimDone' : 'aimStart';
  };

  // How the last length was found, so that a screenshot is enough to look into a wrong one.
  const showFacts = (pair) => {
    $('aim-facts').hidden = !pair?.length;
    if (!pair?.length) return;
    const [start, end] = pair;
    say('aim-facts', 'aimFacts', {
      start: t(start.kind),
      end: t(end.kind),
      range: distance((start.range + end.range) / 2),
      now: distance(separation(start.position, end.position).straight, 1),
    });
  };

  const refresh = () => {
    say('close-ar', 'guideClose');
    say('aim-hint', hint());
    const last = points.at(-1);
    const measuring = points.length % 2 === 1;
    const length = measuring ? target && separation(last.position, target.point).straight : last?.length;
    $('aim-value').hidden = !last;
    set('aim-value', length ? distance(length, 1) : '–');
    showFacts(measuring ? null : points.slice(-2));
    $('aim-add').setAttribute('aria-disabled', String(!target));
    $('aim-undo').disabled = !history.length;
    $('aim-clear').disabled = !points.length;
  };

  const listening = new AbortController();
  const onClick = (id, action) => $(id).addEventListener('click', action, { signal: listening.signal });
  onClick('aim-add', () => {
    if (tracking && moved) {
      failedAt = -Infinity;
      waitingSince ??= now();
    } else {
      // Points to the instruction on the screen instead of doing nothing.
      navigator.vibrate?.([40, 60, 40]);
      $('aim-hint').animate?.({ transform: ['none', 'scale(1.06)', 'none'] }, { duration: 300 });
    }
    refresh();
  });
  onClick('aim-undo', () => {
    if (history.length) points = history.pop();
    waitingSince = null;
    refresh();
  });
  onClick('aim-clear', () => {
    if (points.length) change([]);
    waitingSince = null;
    refresh();
  });
  xr.addEventListener('end', () => listening.abort());
  connect().catch((error) => console.warn('Surface detection did not start', error));

  return {
    /** The id of this tool's panel in the AR view. */
    panel: 'aim-panel',
    /** Leaves out the compass directions and the path on the floor. */
    plain: true,
    update(matrix, frame, space) {
      tracking = !!matrix;
      if (tracking) {
        const camera = [matrix[12], matrix[13], matrix[14]];
        watchMovement(camera);
        followAnchors(frame, space);
        aim(camera, frame, space);
      } else {
        samples = [];
        target = null;
      }
      setWaitingPoint(frame, space);
      refresh();
    },
    /** `view` turns points into screen positions. See `runTrackedAR` in ar.js. */
    draw(ctx, view) {
      for (const pair of measurements()) {
        const [start, end] = pair;
        if (end)
          drawLine(ctx, view, start.position, end.position, distance(end.length, 1) + (drifted(pair) ? ' ?' : ''));
        else if (target) drawLine(ctx, view, start.position, target.point);
      }
      for (const { position } of points) drawPoint(ctx, view.point(position));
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

function drawLine(ctx, view, a, b, label) {
  const line = view.line(a, b);
  if (!line) return;
  const { from, to } = line;
  ctx.strokeStyle = YELLOW;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  if (!label) return;

  const x = (from.x + to.x) / 2,
    y = (from.y + to.y) / 2 - LABEL_RISE;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(label).width + 20;
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 15, width, 30, 6);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillText(label, x, y + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawPoint(ctx, at) {
  if (!at) return;
  ctx.fillStyle = YELLOW;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(at.x, at.y, 7, 0, 7);
  ctx.fill();
  ctx.stroke();
}

// Dashed while there is no surface, a full ring on a surface, and a thick ring once the phone is steady.
function drawCircle(ctx, { x, y }, target) {
  const ring = (colour, width) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, 7);
    ctx.stroke();
  };
  const width = target?.steady ? 6 : 3;
  ctx.setLineDash(target ? [] : [8, 8]);
  ring('rgb(0 0 0 / .6)', width + 3);
  ring(target ? YELLOW : '#fff', width);
  ctx.setLineDash([]);
  for (const [colour, radius] of [
    ['#000', 4],
    ['#fff', 2.5],
  ]) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 7);
    ctx.fill();
  }
}
