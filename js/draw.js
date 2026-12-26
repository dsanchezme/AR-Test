// Drawing over the camera picture for the measuring tools.
const YELLOW = '#ffd23f';
const INK = '#14211f';
const BLUE = '#5cc8ff';
const EDGE_REACH = 1.5; // metres that a detected edge is drawn to each side of the dot
const LABEL_RISE = 32; // pixels above the line, so that the label of a short line does not hide its ends
const GRID = 0.5; // metres between the lines on a wall
const GRID_HEIGHT = 2.5; // metres
const GRID_MARGIN = 1; // metres that the grid goes on past the two points

/** A line between two points in the room, with an optional label above its middle. `view` comes from ar.js. */
export function drawLine(ctx, view, a, b, label) {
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

/** A detected edge through a spot, drawn long so that a wrong direction is easy to see. */
export function drawEdge(ctx, view, spot, along) {
  const [from, to] = [-EDGE_REACH, EDGE_REACH].map((distance) => spot.map((v, i) => v + along[i] * distance));
  const line = view.line(from, to);
  if (!line) return;
  ctx.lineCap = 'round';
  for (const [colour, width] of [
    [INK, 8],
    [BLUE, 5],
  ]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(line.from.x, line.from.y);
    ctx.lineTo(line.to.x, line.to.y);
    ctx.stroke();
  }
}

export function drawPoint(ctx, at) {
  if (!at) return;
  ctx.fillStyle = YELLOW;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(at.x, at.y, 7, 0, 7);
  ctx.fill();
  ctx.stroke();
}

/** The aiming circle: dashed while there is no surface, full on a surface, and thick once the phone is steady. */
export function drawCircle(ctx, { x, y }, target) {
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

/** A grid that shows where the app thinks a wall is, from the two points on its base. */
export function drawWall(ctx, view, [a, b]) {
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const at = (along, height) => {
    const part = along / length;
    return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part + height, a[2] + (b[2] - a[2]) * part];
  };
  const [from, to] = [-GRID_MARGIN, length + GRID_MARGIN];
  ctx.strokeStyle = 'rgb(255 210 63 / .5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const add = (p, q) => {
    const line = view.line(p, q);
    if (!line) return;
    ctx.moveTo(line.from.x, line.from.y);
    ctx.lineTo(line.to.x, line.to.y);
  };
  for (let along = from; along <= to; along += GRID) add(at(along, 0), at(along, GRID_HEIGHT));
  for (let height = 0; height <= GRID_HEIGHT; height += GRID) add(at(from, height), at(to, height));
  ctx.stroke();
}
