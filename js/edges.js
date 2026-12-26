// Finds the straight edge that the aiming dot is on, in a small grey picture. It makes no browser calls.

const MIN_CONTRAST = 18; // weakest change of brightness that counts, out of 1020 for black to white
const STRONG = 160; // stronger changes count no more than this, so that a few bright details cannot win
const ANGLES = 60; // steps of 3 degrees
const ON_DOT = 0.1; // how far from the dot the edge may pass, as a part of the picture's width
const CANDIDATES = 6;
const SAME_DIRECTION = Math.cos((12 * Math.PI) / 180);
const THICKNESS = 2; // pixels on each side of the line that belong to it
const LONG_ENOUGH = 0.6; // the part of the line across the picture that has to be visible

/**
 * `grey` holds `size` × `size` brightness values from 0 to 255, row by row. The dot is in the middle.
 * Returns the edge as `{ x, y, dx, dy }`: its spot nearest to the dot, in pixels from the middle, and its
 * direction. `accept` can turn an edge down, and the next best is tried. Returns null if there is none.
 */
export function findEdge(grey, size, accept = () => true) {
  const middle = (size - 1) / 2;
  const pixels = changes(grey, size, middle);
  for (const candidate of strongestLines(pixels, size)) {
    const line = refine(pixels, candidate, size);
    if (line && Math.hypot(line.x, line.y) <= size * ON_DOT && accept(line)) return line;
  }
  return null;
}

// Every pixel where the brightness changes: its place, how strongly, and in which direction.
function changes(grey, size, middle) {
  const found = [];
  for (let row = 1; row < size - 1; row++) {
    for (let column = 1; column < size - 1; column++) {
      const i = row * size + column;
      const [a, b, c] = [grey[i - size - 1], grey[i - size], grey[i - size + 1]];
      const [d, f] = [grey[i - 1], grey[i + 1]];
      const [g, h, k] = [grey[i + size - 1], grey[i + size], grey[i + size + 1]];
      const right = c + 2 * f + k - a - 2 * d - g;
      const down = g + 2 * h + k - a - 2 * b - c;
      const strength = Math.hypot(right, down);
      if (strength < MIN_CONTRAST) continue;
      found.push({
        x: column - middle,
        y: row - middle,
        weight: Math.min(strength, STRONG),
        nx: right / strength,
        ny: down / strength,
      });
    }
  }
  return found;
}

// A Hough transform: each pixel votes for the line it would be on, and lines with many votes are likely real.
function strongestLines(pixels, size) {
  const reach = Math.ceil(size * ON_DOT) + THICKNESS;
  const width = 2 * reach + 1;
  const votes = new Float32Array(ANGLES * width);
  for (const { x, y, weight, nx, ny } of pixels) {
    const nearest = Math.round((Math.atan2(ny, nx) / Math.PI) * ANGLES);
    for (let step = nearest - 1; step <= nearest + 1; step++) {
      const angle = (step / ANGLES) * Math.PI;
      const wrapped = ((step % ANGLES) + ANGLES) % ANGLES;
      const sign = Math.round((step - wrapped) / ANGLES) % 2 ? -1 : 1;
      const offset = Math.round((x * Math.cos(angle) + y * Math.sin(angle)) * sign);
      if (Math.abs(offset) <= reach) votes[wrapped * width + offset + reach] += weight;
    }
  }
  // Of two similar lines, such as the two edges of a skirting board, the one nearer to the dot should win.
  votes.forEach((_, i) => (votes[i] *= 1 - Math.abs((i % width) - reach) / (2 * reach)));
  const lines = [];
  while (lines.length < CANDIDATES) {
    let best = 0;
    for (let i = 1; i < votes.length; i++) if (votes[i] > votes[best]) best = i;
    if (!votes[best]) break;
    const [step, offset] = [Math.floor(best / width), (best % width) - reach];
    const angle = (step / ANGLES) * Math.PI;
    lines.push({ nx: Math.cos(angle), ny: Math.sin(angle), offset });
    // Clears the votes around it, which belong to the same line.
    for (let near = step - 2; near <= step + 2; near++) {
      const wrapped = (near + ANGLES) % ANGLES;
      const centre = near === wrapped ? offset : -offset;
      for (let o = Math.max(-reach, centre - 3); o <= Math.min(reach, centre + 3); o++) {
        votes[wrapped * width + o + reach] = 0;
      }
    }
  }
  return lines;
}

// Fits the line through the pixels that belong to it, and checks that they reach across the picture.
function refine(pixels, { nx, ny, offset }, size) {
  let mine = [];
  for (let round = 0; round < 3; round++) {
    mine = pixels.filter(
      (p) => Math.abs(p.x * nx + p.y * ny - offset) <= THICKNESS && Math.abs(p.nx * nx + p.ny * ny) >= SAME_DIRECTION,
    );
    if (mine.length < size / 3) return null;
    let [sum, mx, my] = [0, 0, 0];
    for (const p of mine) {
      sum += p.weight;
      mx += p.weight * p.x;
      my += p.weight * p.y;
    }
    mx /= sum;
    my /= sum;
    let [xx, xy, yy] = [0, 0, 0];
    for (const p of mine) {
      const [x, y] = [p.x - mx, p.y - my];
      xx += p.weight * x * x;
      xy += p.weight * x * y;
      yy += p.weight * y * y;
    }
    const along = Math.atan2(2 * xy, xx - yy) / 2;
    [nx, ny] = [-Math.sin(along), Math.cos(along)];
    offset = mx * nx + my * ny;
  }
  const line = { x: nx * offset, y: ny * offset, dx: ny, dy: -nx };
  const longest = (size - 2) / Math.max(Math.abs(line.dx), Math.abs(line.dy));
  const seen = new Set(mine.map((p) => Math.round(p.x * line.dx + p.y * line.dy)));
  return seen.size >= longest * LONG_ENOUGH ? line : null;
}
