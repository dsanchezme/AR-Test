import test from 'node:test';
import assert from 'node:assert/strict';
import { createLensSearch, pictureDetail } from '../../js/lens.js';

// Feeds the same detail for a while, at ten readings a second, and returns the last step.
function player() {
  const search = createLensSearch();
  let now = 0;
  return (detail, duration) => {
    let step;
    for (const end = now + duration; now < end; now += 100) step = search(detail, now);
    return step;
  };
}

test('covering the lens twice confirms it', () => {
  const play = player();
  assert.equal(play(20, 1000), 'cover');
  assert.equal(play(1, 1000), 'lift');
  assert.equal(play(20, 1000), 'again');
  assert.equal(play(1, 1000), 'done');
});
test('covering another lens or a brief shadow changes nothing', () => {
  const play = player();
  play(20, 1000);
  assert.equal(play(15, 3000), 'cover');
  assert.equal(play(1, 300), 'cover');
  assert.equal(play(20, 1000), 'cover');
});
test('a plain or dark scene does not start the search', () => {
  assert.equal(player()(1, 5000), 'aim');
});
test('picture detail is zero for one flat colour and high for stripes', () => {
  const picture = (shade) => ({
    width: 8,
    height: 2,
    data: Array.from({ length: 64 }, (_, i) => shade(Math.floor(i / 4) % 8)),
  });
  assert.equal(pictureDetail(picture(() => 90)), 0);
  assert.ok(pictureDetail(picture((x) => (x % 2 ? 255 : 0))) > 200);
});
