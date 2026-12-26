import test from 'node:test';
import assert from 'node:assert/strict';
import { findEdge } from '../../js/edges.js';

const SIZE = 96;

// Draws a picture from a function of the place, measured from the middle, with the same noise every time.
function picture(brightness, noise = 6) {
  const middle = (SIZE - 1) / 2;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Uint8Array.from({ length: SIZE * SIZE }, (_, i) => {
    const value = brightness((i % SIZE) - middle, Math.floor(i / SIZE) - middle);
    return Math.max(0, Math.min(255, value + (random() - 0.5) * 2 * noise));
  });
}
// A soft step from dark to light across a line, `offset` pixels from the middle.
const step = (degrees, offset, dark = 90, light = 150) => {
  const [nx, ny] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return (x, y) => dark + (light - dark) * Math.max(0, Math.min(1, x * nx + y * ny - offset + 0.5));
};

for (const degrees of [0, 1, 35, 90, 123, 178, 179]) {
  test(`finds an edge that faces ${degrees}°, to a tenth of a pixel or so`, () => {
    for (const offset of [-7, 0, 4.4]) {
      const line = findEdge(picture(step(degrees, offset)), SIZE);
      assert.ok(line, `no edge at ${offset}`);
      const [nx, ny] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
      assert.ok(Math.abs(line.x * nx + line.y * ny - offset) < 0.3);
      assert.ok(Math.abs(line.dx * nx + line.dy * ny) < 0.01, 'the direction is more than half a degree off');
    }
  });
}

test('finds a faint edge, such as a white wall and a white ceiling', () => {
  assert.ok(findEdge(picture(step(80, 2, 200, 212), 2), SIZE));
});

test('ignores plain areas, noise, far edges, short edges and curves', () => {
  assert.equal(
    findEdge(
      picture(() => 128, 0),
      SIZE,
    ),
    null,
  );
  assert.equal(
    findEdge(
      picture(() => 128, 25),
      SIZE,
    ),
    null,
  );
  assert.equal(findEdge(picture(step(90, 20)), SIZE), null);
  assert.equal(
    findEdge(
      picture((x, y) => (Math.abs(x) < 14 && y > 0 && y < 30 ? 150 : 90)),
      SIZE,
    ),
    null,
  );
  assert.equal(
    findEdge(
      picture((x, y) => (Math.hypot(x, y - 25) < 25 ? 150 : 90)),
      SIZE,
    ),
    null,
  );
});

test('prefers the nearer of two similar edges', () => {
  const strip = (x, y) => (y > 1 && y < 8 ? 170 : 90);
  assert.ok(Math.abs(findEdge(picture(strip), SIZE).y - 1) < 1);
});

test('tries the next edge when one is turned down', () => {
  const cornerOfRoom = (x, y) => 70 + (x > 0 ? 60 : 0) + (y > 0 ? 50 : 0);
  const level = (line) => Math.abs(line.dx) > 0.9;
  assert.ok(level(findEdge(picture(cornerOfRoom), SIZE, level)));
  assert.ok(!level(findEdge(picture(cornerOfRoom), SIZE)));
});
