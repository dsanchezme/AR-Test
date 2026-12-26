import { test, expect } from '@playwright/test';

// Stands in for a phone's sensors by repeating the same reading.
const sendSensors = (page, angles) =>
  page.evaluate(({ alpha, beta, gamma }) => {
    setInterval(() => {
      const orientation = { alpha, beta, gamma, absolute: true };
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', orientation));
      const accelerationIncludingGravity = { x: 0, y: 9.8, z: 0 };
      const rotationRate = { alpha: 1, beta: 2, gamma: 3 };
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity, rotationRate }));
    }, 16);
  }, angles);

// Opens the compass screen. The sensors start without a tap, because the tests already have the permission.
const openCompass = async (page) => {
  await page.goto('/#/compass');
  await expect(page.locator('#live')).toBeVisible();
};

// Stands in for ARCore: the camera looks along the WebXR -z axis and backs away 2 m.
// The camera measuring tool reads `xrSurface` and `xrDetail`, the places where the line of sight meets a flat
// surface or a single detail. `xrLook` instead turns the camera from one point toward another. `xrDrift` moves the anchor with that number, as if tracking had corrected itself.
const fakeWebXR = () => {
  window.XRRigidTransform = class {
    constructor(position) {
      this.position = position;
    }
  };
  const level = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const at = ([x, y, z]) => ({ transform: { position: { x, y, z }, matrix: level } });
  let anchors = 0;
  const frame = {
    getHitTestResults: (type) => {
      const place = type === 'plane' ? window.xrSurface : window.xrDetail;
      return place ? [{ getPose: () => at(place) }] : [];
    },
    createAnchor: async ({ position: { x, y, z } }) => ({ anchorSpace: { number: anchors++, place: [x, y, z] } }),
    getPose: ({ number, place }) => at(place.map((v, i) => v + (window.xrDrift?.[number]?.[i] ?? 0))),
  };
  window.XRWebGLLayer = class {
    framebuffer = null;
  };
  class Session extends EventTarget {
    z = 0;
    async updateRenderState(state) {
      this.renderState = state;
    }
    async requestHitTestSource(options) {
      return window.xrOnlySurfaces ? 'plane' : options.entityTypes[0]; // as Chrome does without its flag
    }
    async requestReferenceSpace(type) {
      if (type === 'viewer') return {};
      return (window.xrSpace = new EventTarget());
    }
    requestAnimationFrame(callback) {
      this.timer = setTimeout(() => {
        const at = window.xrPosition;
        this.z = at ? at[2] : Math.min(2, this.z + 0.1);
        const [x, y] = at ?? [0, 0];
        const turn = window.xrFlipped ? -1 : 1;
        const matrix = [turn, 0, 0, 0, 0, turn, 0, 0, 0, 0, 1, 0, x, y, this.z, 1];
        const inverse = { matrix: [turn, 0, 0, 0, 0, turn, 0, 0, 0, 0, 1, 0, -x * turn, -y * turn, -this.z, 1] };
        const projectionMatrix = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0];
        if (window.xrLook) {
          const { from, to } = window.xrLook;
          const unit = (v) => v.map((c) => c / Math.hypot(...v));
          const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
          const back = unit(from.map((v, i) => v - to[i]));
          const right = unit(cross([0, 1, 0], back));
          const axes = [right, cross(back, right), back];
          matrix.splice(0, 16, ...axes.flatMap((axis) => [...axis, 0]), ...from, 1);
          const moved = axes.map((axis) => -axis.reduce((sum, v, i) => sum + v * from[i], 0));
          inverse.matrix = [0, 1, 2].flatMap((i) => [...axes.map((axis) => axis[i]), 0]).concat(moved, 1);
        }
        const camera = window.xrPicture && { width: 120, height: 240 };
        const views = [{ projectionMatrix, transform: { matrix, inverse }, camera }];
        window.xrView = views[0];
        window.xrFrames = (window.xrFrames ?? 0) + 1;
        callback(0, { ...frame, getViewerPose: () => ({ emulatedPosition: !!window.xrLost, views }) });
      }, 16);
    }
    async end() {
      clearTimeout(this.timer);
      this.dispatchEvent(new Event('end'));
    }
  }
  const requestSession = async () => {
    if (window.xrFails) throw new Error('AR is unavailable');
    return new Session();
  };
  Object.defineProperty(navigator, 'xr', { value: { isSessionSupported: async () => true, requestSession } });
};

// Stands in for the camera picture: an empty room of 4 by 3 m and 2.5 m high, with a frame on the left wall.
const fakeCameraPicture = () => {
  window.xrPicture = true;
  const shade = ([x, y, z], axis) => {
    if (axis === 1) return y > 1 ? 225 : 95; // ceiling and floor
    if (axis === 2) return 180;
    if (x < 0 && y > 1.7 && y < 2.1 && z > -0.6 && z < 1) return 60;
    return 160;
  };
  window.XRWebGLBinding = class {
    constructor(xr, gl) {
      this.gl = gl;
      this.texture = gl.createTexture();
    }
    getCameraImage({ width, height }) {
      const m = window.xrView.transform.matrix;
      const p = window.xrView.projectionMatrix;
      const low = [-2, 0, -1.5];
      const high = [2, 2.5, 1.5];
      const pixels = new Uint8Array(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        const eye = [((2 * (i % width) + 1) / width - 1) / p[0], ((2 * Math.floor(i / width) + 1) / height - 1) / p[5]];
        const ray = [0, 1, 2].map((k) => m[k] * eye[0] + m[4 + k] * eye[1] - m[8 + k]);
        const reach = ray.map((v, k) => ((v > 0 ? high[k] : low[k]) - m[12 + k]) / v);
        const nearest = Math.min(...reach);
        const spot = ray.map((v, k) => m[12 + k] + v * nearest);
        const noise = ((i * 7919) % 13) - 6;
        pixels.fill(shade(spot, reach.indexOf(nearest)) + noise, i * 4, i * 4 + 4);
      }
      const { gl } = this;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return this.texture;
    }
  };
};

let pageErrors;
test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  // The help opens by itself the first time that a tool is used. Only its own test needs that.
  await page.addInitScript(() => {
    if (window.name !== 'first visit') localStorage['help-seen'] = '["aim","wall","room","touch","compass"]';
  });
});
test.afterEach(() => expect(pageErrors).toEqual([]));

test('shows position, heading and motion', async ({ page }) => {
  await openCompass(page);
  await sendSensors(page, { alpha: 270, beta: 80, gamma: 0 });
  await expect(page.locator('#heading')).toHaveText('90°');
  await expect(page.locator('#cardinal')).toHaveText('East');
  await expect(page.locator('#posture')).toHaveText('Upright');
  await expect(page.locator('#lat')).toHaveText('4.598100°');
  await expect(page.locator('#lon')).toHaveText('-74.076100°');
  await expect(page.locator('#spin td')).toHaveText(['1', '2', '3']);
  await expect(page.locator('#position-note')).toBeHidden();
});

test('camera AR opens with the compass and closes', async ({ page }) => {
  await openCompass(page);
  await sendSensors(page, { alpha: 270, beta: 80, gamma: 0 });
  await page.click('#open-ar');
  await expect(page.locator('#ar-heading')).toHaveText('90° East');
  await expect(page.locator('#camera')).toBeVisible();
  await expect(page.locator('#tool-info')).toBeHidden();
  expect(await page.locator('#ar').boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  await page.click('#close-ar');
  await expect(page.locator('#ar')).toBeHidden();
});

test('tracked AR measures movement in compass directions', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await openCompass(page);
  await sendSensors(page, { alpha: 270, beta: 90, gamma: 0 });
  await expect(page.locator('#heading')).toHaveText('90°');
  await page.click('#open-ar');
  // Facing east and backing away means moving west. The start is the first tracked frame.
  await expect(page.locator('#ar-moved')).toContainText('1.90 m west');
  await page.click('#close-ar');
  await expect(page.locator('#ar')).toBeHidden();
  await page.click('#open-ar');
  await expect(page.locator('#ar')).toBeVisible();
});

test.describe('measuring with the camera', () => {
  const open = async (page, button = '#open-aim') => {
    await page.addInitScript(fakeWebXR);
    await page.goto('/');
    await page.evaluate(() => (window.xrPosition = [0, 1, 0]));
    await page.click(button);
    // The phone has to move before the first point. Until then the button points to the instruction.
    await expect(hint(page)).toContainText('from side to side');
    await page.click('#aim-add', { force: true });
    await expect(hint(page)).toContainText('from side to side');
    // Movement only counts from the first frame, which can come late on a slow computer.
    await expect.poll(() => page.evaluate(() => window.xrFrames ?? 0)).toBeGreaterThan(1);
    await page.evaluate(() => (window.xrPosition = [0.25, 1, 0]));
    await expect(hint(page)).not.toContainText('from side to side');
    await page.evaluate(() => (window.xrPosition = [0, 1, 0]));
  };
  const look = (page, surface) => page.evaluate((p) => (window.xrSurface = p), surface);
  const hint = (page) => page.locator('#tool-hint');
  const value = (page) => page.locator('#tool-value');
  const add = async (page, surface) => {
    await look(page, surface);
    await expect(value(page)).not.toHaveText('–');
    await page.click('#aim-add');
  };

  test('measures between two points without starting the sensors', async ({ page }) => {
    await open(page);
    await expect(page.locator('#hud')).toBeHidden();
    await expect(hint(page)).toContainText('not recognised yet');
    await look(page, [0, 0, -1]);
    await expect(hint(page)).toContainText('on one end');
    await page.click('#aim-add');
    await expect(hint(page)).toContainText('on the other end');
    await look(page, [0.3, 0, -1.4]);
    await expect(value(page)).toHaveText('50.0 cm'); // live
    await page.click('#aim-add');
    await expect(hint(page)).toContainText('Done');
    await look(page, [2, 0, -2]);
    await page.evaluate(() => (window.xrPosition = [1, 1, 0]));
    await page.waitForTimeout(100);
    await expect(value(page)).toHaveText('50.0 cm');
    await page.click('#close-ar');
    await expect(page.locator('#ar')).toBeHidden();
    await page.click('#nav [data-view=compass]');
    await page.click('#open-ar');
    await expect(page.locator('#hud')).toBeVisible();
    await expect(page.locator('#aim-panel')).toBeHidden();
  });

  test('keeps a finished length and marks it when the phone loses its bearings', async ({ page }) => {
    await open(page);
    await look(page, [0, 0, -1]);
    await page.click('#aim-add');
    await expect(hint(page)).toContainText('on the other end');
    await add(page, [0.12, 0, -1]);
    await expect(hint(page)).toContainText('Done');
    await page.evaluate(() => (window.xrDrift = { 1: [0.01, 0, 0] }));
    await page.waitForTimeout(100);
    await expect(hint(page)).toContainText('Done');
    await page.evaluate(() => (window.xrDrift = { 1: [0.03, 0, 0] }));
    await expect(hint(page)).toContainText('lost its bearings');
    await expect(value(page)).toHaveText('12.0 cm');
    await expect(page.locator('#tool-facts')).toHaveText('From surface to surface, 1.42 m away. Now: 15.0 cm');
  });

  test('undoes points one by one, and undoes clearing', async ({ page }) => {
    await open(page);
    await expect(page.locator('#aim-undo')).toBeDisabled();
    await look(page, [0, 0, -1]);
    await page.click('#aim-add');
    await expect(hint(page)).toContainText('on the other end');
    await add(page, [1.5, 0, -1]);
    await expect(hint(page)).toContainText('Done');
    await page.click('#aim-clear');
    await expect(value(page)).toBeHidden();
    await page.click('#aim-undo');
    await expect(value(page)).toHaveText('1.50 m');
    await page.click('#aim-undo');
    await expect(hint(page)).toContainText('on the other end');
    await page.click('#aim-undo');
    await expect(hint(page)).toContainText('on one end');
    await expect(page.locator('#aim-undo')).toBeDisabled();
  });

  test('waits for a steady hand and explains when a point was not set', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      let side = 1;
      window.shake = setInterval(() => (window.xrSurface = [(side = -side) * 0.1, 0, -1]), 5);
    });
    await expect(hint(page)).toContainText('on one end');
    await page.click('#aim-add');
    await expect(hint(page)).toHaveText('Keep the phone still.');
    await expect(hint(page)).toContainText('was not set');
    await page.evaluate(() => clearInterval(window.shake));
    await page.click('#aim-add');
    await expect(hint(page)).toContainText('on the other end');
  });

  test('says what to do about tracking and distance', async ({ page }) => {
    await open(page);
    await look(page, [0, 0.9, -0.1]);
    await expect(hint(page)).toContainText('very close');
    await look(page, [0, 0, -6]);
    await expect(hint(page)).toContainText('far away');
    // A detail in front of the surface is what the camera really sees.
    await page.evaluate(() => (window.xrDetail = [0, 0.5, -1.5]));
    await expect(hint(page)).toContainText('on one end');
    await page.evaluate(() => (window.xrLost = true));
    await expect(hint(page)).toContainText('side to side');
  });

  // Looks from the middle of the room at a point, which the phone recognises as floor if it is on the floor.
  const lookAt = (page, to, recognised = to[1] === 0, from = [0, 1.4, 0]) =>
    page.evaluate(
      ([target, floor, from]) => {
        window.xrLook = { from, to: target };
        window.xrSurface = floor ? target : null;
      },
      [to, recognised, from],
    );
  const mark = async (page, to, next, recognised) => {
    await lookAt(page, to, recognised);
    await page.waitForTimeout(450); // only readings of the new spot are left
    await page.click('#aim-add');
    await expect(hint(page)).toContainText(next);
  };

  test('measures on a plain wall from two points on its base', async ({ page }) => {
    await open(page, '#open-wall');
    await expect(hint(page)).toContainText('floor is not recognised');
    await mark(page, [-1, 0, -2], 'another spot');
    await mark(page, [-0.9, 0, -2], 'too close together');
    // The floor is not recognised here, so its height comes from the first point.
    await mark(page, [1, 0, -2], 'Wall set', false);
    await expect(value(page)).toBeHidden();
    await mark(page, [0.5, 0, -2], 'on the other end', false);
    await mark(page, [0.5, 2.3, -2], 'Done');
    await expect(value(page)).toHaveText('2.30 m');
    await expect(page.locator('#tool-facts')).toContainText('From wall to wall');
    await lookAt(page, [0, 1, 3]);
    await expect(hint(page)).toContainText('wall you marked');
  });

  test('makes the plan of a room and keeps it', async ({ page }) => {
    await open(page, '#open-room');
    // A room of 4 by 3 m. No point is on a corner.
    await mark(page, [-1, 0, -1.5], 'Wall 1: aim at another');
    await mark(page, [1.2, 0, -1.5], 'Wall 2: aim at the line');
    await mark(page, [-1, 0, 1.5], 'Wall 2: aim at another');
    await mark(page, [1, 0, 1.5], 'parallel to the last one');
    await page.click('#aim-undo');
    await mark(page, [2, 0, -1], 'Wall 2: aim at another');
    await mark(page, [2, 0, 1], 'Wall 3: aim at the line');
    await expect(page.locator('#aim-finish')).toBeHidden();
    await mark(page, [1, 0, 1.5], 'Wall 3: aim at another');
    await mark(page, [-1, 0, 1.5], 'Wall 4: aim at the line');
    await page.click('#aim-finish');
    await expect(hint(page)).toContainText('A wall is missing');
    // Leaving now would lose the walls.
    await page.click('#close-ar');
    await expect(page.locator('#sheet')).toContainText('walls you have marked will be lost');
    await page.click('#sheet-stay');
    await expect(page.locator('#tool-step')).toContainText('3 walls done');
    await mark(page, [-2, 0, 1], 'Wall 4: aim at another');
    await expect(page.locator('#aim-finish')).toBeHidden();
    await mark(page, [-2, 0, -0.5], 'Wall 5: aim at the line');
    await page.click('#aim-finish');

    await expect(page.locator('#ar')).toBeHidden();
    await expect(page.locator('#plan')).toBeVisible();
    await expect(page.locator('#plan-area')).toHaveText('12.0 m²');
    await expect(page.locator('#plan-perimeter')).toHaveText('14.00 m');
    await expect(page.locator('#plan-picture text')).toHaveText(['4.00 m', '3.00 m', '4.00 m', '3.00 m']);
    const download = page.waitForEvent('download');
    await page.click('#plan-save');
    expect((await download).suggestedFilename()).toBe('plan.png');
    await page.click('#plan-close');
    await page.reload();
    await page.click('#recent-list .open');
    await expect(page.locator('#plan-area')).toHaveText('12.0 m²');
  });

  test('marks a whole wall with one tap where the camera shows its edge', async ({ page }) => {
    await page.addInitScript(fakeCameraPicture);
    await open(page, '#open-room');
    const choose = (name) => page.locator('#room-edge').getByText(name).click();
    // Away from an edge everything works as before.
    await lookAt(page, [0, 0, -0.9]);
    await expect(hint(page)).toContainText('Wall 1: aim at the line');
    // The aim is a little off the edge each time.
    await lookAt(page, [0.3, 0, -1.47]);
    await expect(hint(page)).toContainText('Wall 1: edge found');
    await mark(page, [0.3, 0, -1.47], 'Wall 2');
    await choose('Ceiling');
    await mark(page, [0, 2.5, -1.5], 'Wall 2');
    await mark(page, [1.98, 2.5, 0.2], 'Wall 3');
    // One undo takes back the whole wall.
    await page.click('#aim-undo');
    await expect(hint(page)).toContainText('Wall 2: edge found');
    await mark(page, [1.98, 2.5, 0.2], 'Wall 3');
    await choose('Floor');
    await mark(page, [-0.3, 0, 1.52], 'Wall 4');
    // The top edge of the frame on the last wall, seen from two places.
    await choose('Picture');
    await mark(page, [-2, 2.1, 0.2], 'take a step to the side');
    await lookAt(page, [-2, 2.1, 0.2], false, [0.2, 1.4, 0.7]);
    await expect(hint(page)).toContainText('Wall 4: edge found');
    await page.waitForTimeout(450);
    await page.click('#aim-add');
    await expect(hint(page)).toContainText('Wall 5');
    await page.click('#aim-finish');
    const area = Number.parseFloat(await page.locator('#plan-area').textContent());
    expect(Math.abs(area - 12)).toBeLessThan(0.3);
  });

  test('marks a wall to measure on with one tap', async ({ page }) => {
    await page.addInitScript(fakeCameraPicture);
    await open(page, '#open-wall');
    await lookAt(page, [0, 0, -1.48]);
    await expect(hint(page)).toContainText('Edge found');
    await mark(page, [0, 0, -1.48], 'Wall set');
    await mark(page, [0, 0.2, -1.5], 'on the other end');
    await mark(page, [0, 2.2, -1.5], 'Done');
    await expect(value(page)).toHaveText(/^(1\.9[6-9]|2\.0[0-4]) m$/);
  });

  test('marks walls by the ceiling or by objects when the floor edge is hidden', async ({ page }) => {
    await page.addInitScript(() => (window.xrOnlySurfaces = true));
    await open(page, '#open-room');
    const ceiling = page.locator('#room-edge').getByText('Ceiling');
    const floor = page.locator('#room-edge').getByText('Floor');
    await ceiling.click();
    await lookAt(page, [0, 2.5, -1.5]);
    await expect(hint(page)).toContainText('First mark one wall in another way');
    await floor.click();
    await mark(page, [-1, 0, -1.5], 'Wall 1: aim at another');
    await mark(page, [1.2, 0, -1.5], 'Wall 2: aim at the line');
    await ceiling.click();
    await lookAt(page, [0, 1, -1.5]);
    await expect(hint(page)).toContainText('Aim up');
    await mark(page, [0, 2.5, -1.5], 'Wall 2: aim at the line where it meets the ceiling');
    await mark(page, [2, 2.5, -1], 'another spot on the ceiling line');
    // One wall can use both edges.
    await floor.click();
    await mark(page, [2, 0, 1], 'Wall 3');
    await ceiling.click();
    await mark(page, [1, 2.5, 1.5], 'another spot');
    await mark(page, [-1, 2.5, 1.5], 'Wall 4');
    // Nothing of the last wall is free but a picture and the back edge of a cupboard.
    await page.locator('#room-edge').getByText('Picture').click();
    // The phone recognises no surface at the picture, so it is aimed at from two places.
    await mark(page, [-2, 1.6, 1], 'take a step to the side');
    await lookAt(page, [-2, 1.2, 0.2], false, [0.4, 1.4, 0.8]);
    await expect(hint(page)).toContainText('not look like the same spot');
    await lookAt(page, [-2, 1.6, 1], false, [0.4, 1.4, 0.8]);
    await expect(hint(page)).toContainText('same spot again');
    await page.waitForTimeout(450);
    await page.click('#aim-add');
    await expect(hint(page)).toContainText('another spot touching the same wall');
    // The top of the cupboard is a surface.
    await mark(page, [-2, 0.8, -0.5], 'Wall 5', true);
    await page.click('#aim-finish');
    await expect(page.locator('#plan-area')).toHaveText('12.0 m²');
    await expect(page.locator('#plan-picture text')).toHaveText(['4.00 m', '3.00 m', '4.00 m', '3.00 m']);
    await page.click('#plan-close');
    await page.click('#open-wall');
    await expect(page.locator('#room-edge')).toBeHidden();
  });

  test('explains a failed start and an unsupported browser', async ({ page, context }) => {
    await page.addInitScript(fakeWebXR);
    await page.addInitScript(() => (window.xrFails = true));
    await page.goto('/');
    await page.click('#open-aim');
    await expect(page.locator('#ar')).toBeHidden();
    await expect(page.locator('#aim-note')).toContainText('could not open');
    const other = await context.newPage();
    await other.goto('/');
    await expect(other.locator('#aim-note')).toContainText('cannot measure');
    await expect(other.locator('#open-aim')).toBeHidden();
  });
});

test('tape measure gives the straight line between two taps', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.goto('/');
  await page.evaluate(() => (window.xrPosition = [0, 0, 0]));
  await page.click('#open-touch');
  const move = (position) => page.evaluate((p) => (window.xrPosition = p), position);
  const button = page.locator('#touch-set');
  const value = page.locator('#tool-value');

  await expect(button).toHaveText('Set start');
  await button.click();
  await move([0.3, 0, 0.4]);
  await expect(value).toHaveText('50 cm');
  // A detour does not add to the result.
  await move([5, 0, 5]);
  await move([1.2, -0.9, 0]);
  await expect(value).toHaveText('1.50 m');
  await expect(page.locator('#tool-facts')).toHaveText('1.20 m along the floor, 90 cm down');
  await button.click();
  await expect(button).toHaveText('Measure again');
  await move([3, 0, 3]);
  await expect(value).toHaveText('1.50 m');
  await button.click();
  await expect(button).toHaveText('Set start');
  await expect(value).toBeHidden();
  await page.click('#close-ar');
  await expect(page.locator('#recent-list li')).toContainText('1.50 m');
});

test('tape measure waits for tracking and drops a measurement when tracking restarts', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.goto('/');
  await page.evaluate(() => (window.xrLost = true));
  await page.click('#open-touch');
  await expect(page.locator('#touch-set')).toBeDisabled();
  await page.evaluate(() => (window.xrLost = false));
  await page.click('#touch-set');
  await expect(page.locator('#touch-set')).toHaveText('Set end');
  await page.evaluate(() => window.xrSpace.dispatchEvent(new Event('reset')));
  await expect(page.locator('#touch-set')).toHaveText('Set start');
});

test('tape measure starts from the chosen side of the phone', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.goto('/#/settings');
  await expect(page.locator('#phone-summary')).toHaveText('Not set');
  await page.click('.link-row');
  await expect(page.locator('#phone-status')).toContainText('Not set');
  const size = { width: 70, height: 150, cameraRight: 90, cameraTop: 20 };
  for (const [field, value] of Object.entries(size)) await page.fill(`#${field}`, String(value));
  await page.click('#phone-form button');
  await expect(page.locator('#phone-status')).toContainText('Check the numbers');
  await page.fill('#cameraRight', '50');
  await page.click('#phone-form button');
  await expect(page.locator('#phone-status')).toContainText('Size saved');

  // The size is still there after a reload.
  await page.reload();
  await expect(page.locator('#cameraRight')).toHaveValue('50');
  await page.click('.back');
  await expect(page.locator('#phone-summary')).toHaveText('Saved');
  await page.click('#nav [data-view=measure]');

  await page.evaluate(() => (window.xrPosition = [0, 0, 0]));
  await page.click('#open-touch');
  const value = page.locator('#tool-value');
  await page.click('#touch-set');
  await expect(value).toHaveText('0 cm');
  // The right side is one phone width away from the left side.
  await page.getByText('Right', { exact: true }).click();
  await expect(value).toHaveText('7 cm');
  // Moving left by that width puts the right side on the same mark.
  await page.evaluate(() => (window.xrPosition = [-0.07, 0, 0]));
  await expect(value).toHaveText('0 cm');
  await page.click('#touch-set');
  await expect(page.locator('#sides')).toBeHidden();
});

test('switches between English and Spanish and remembers the choice', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await openCompass(page);
  await sendSensors(page, { alpha: 90, beta: 80, gamma: 0 });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#cardinal')).toHaveText('West');

  await page.click('#nav [data-view=settings]');
  await page.getByText('Español').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#phone-summary')).toHaveText('Sin guardar');
  await page.click('#nav [data-view=compass]');
  await expect(page.locator('#cardinal')).toHaveText('Oeste');
  await expect(page.locator('#card')).toContainText('O');
  await expect(page.locator('#lat')).toHaveText('4.598100°');
  await expect(page.locator('#gravity td').nth(1)).toHaveText('9,8');
  await page.click('#open-ar');
  await expect(page.locator('#ar-moved')).toContainText('1,90 m al este');
  await page.click('#close-ar');

  await page.reload();
  await expect(page.locator('h1:visible')).toHaveText('Brújula');
  await page.click('#nav [data-view=settings]');
  await page.getByText('English').click();
  await expect(page.locator('h1:visible')).toHaveText('Settings');
});

test('moves between screens with the menu, the back button and a direct address', async ({ page }) => {
  await page.goto('/');
  const title = page.locator('h1:visible');
  const active = page.locator('#nav [aria-current]');
  await expect(title).toHaveText('What do you want to measure?');
  await page.click('#nav [data-view=settings]');
  await expect(title).toHaveText('Settings');
  await expect(title).toBeFocused();
  await expect(active).toHaveText('Settings');
  await page.goBack();
  await expect(active).toHaveText('Measure');
  await page.goto('/#/phone');
  await expect(title).toHaveText('Phone size');
  await expect(active).toHaveText('Settings');
  await page.goto('/#/nothing');
  await expect(title).toHaveText('What do you want to measure?');
});

test('explains a tool the first time and again when asked', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.addInitScript(() => {
    if (window.name === 'first visit') return;
    window.name = 'first visit'; // survives a reload
    localStorage.removeItem('help-seen');
  });
  await page.goto('/');
  await page.click('#open-wall');
  const sheet = page.locator('#sheet');
  await expect(sheet).toContainText('On a wall');
  await expect(page.locator('#sheet-steps li')).toHaveCount(4);
  await expect(page.locator('#sheet-stay')).toBeFocused();
  await page.click('#sheet-stay');
  await page.click('#close-ar');
  await page.reload();
  await page.click('#open-wall');
  await expect(page.locator('#ar')).toBeVisible();
  await expect(sheet).toBeHidden();
  await page.click('#ar-help');
  await expect(sheet).toBeVisible();
});

test('lists recent measurements, deletes one and brings it back', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.addInitScript(() => {
    const lengths = [{ length: 0.164 }, { length: 1.5, unsure: true }];
    const time = Date.UTC(2026, 11, 26, 17);
    localStorage.recent ??= JSON.stringify([{ time, tool: 'aim', lengths }, { time, tool: 'unknown', lengths }, null]);
  });
  await page.goto('/');
  const rows = page.locator('#recent-list li');
  await expect(rows).toHaveCount(1); // what cannot be read is left out
  await expect(rows).toContainText('16.4 cm · 1.50 m ?');
  await expect(rows).toContainText('Dec 26');
  await page.getByRole('button', { name: 'Delete from recent' }).click();
  await expect(page.locator('#recent')).toBeHidden();
  await page.click('#toast-undo');
  await expect(rows).toHaveCount(1);
  await page.reload();
  await expect(rows).toHaveCount(1);
});

test('keeps the plan that an earlier version saved', async ({ page }) => {
  await page.addInitScript(() => (localStorage['room-plan'] ??= '[[0,0],[4,0],[4,3],[0,3]]'));
  await page.goto('/');
  await page.click('#recent-list .open');
  await expect(page.locator('#plan-area')).toHaveText('12.0 m²');
});

test.describe('checking the phone size, in Spanish', () => {
  test.use({ locale: 'es-CO' });
  // The camera is 50 mm from the left side and 20 mm from the top of a 70 by 150 mm phone.
  const size = { width: 70, height: 150, cameraRight: 50, cameraTop: 20 };
  const place = (page, position, flipped = false) =>
    page.evaluate(([p, f]) => Object.assign(window, { xrPosition: p, xrFlipped: f }), [position, flipped]);
  const open = async (page, saved) => {
    await page.addInitScript(fakeWebXR);
    await page.addInitScript((s) => localStorage.setItem('phone-size', JSON.stringify(s)), saved);
    await page.goto('/#/phone');
    await place(page, [0.05, 0.055, 0]);
    await page.click('#open-check');
  };
  const step = (page) => page.locator('#tool-step');
  const hint = (page) => page.locator('#tool-hint');
  const status = (page) => page.locator('#tool-status');
  const value = (page) => page.locator('#tool-value');

  test('confirms correct sizes', async ({ page }) => {
    await open(page, size);
    await expect(step(page)).toHaveText('Paso 1 de 2');
    await expect(page.locator('#check-picture')).toBeVisible();
    await expect(status(page)).toHaveText('Teléfono en posición');
    await page.click('#touch-set');
    await expect(status(page)).toHaveText('Sigue girando hasta que el teléfono quede de cabeza');
    // Tapping too early keeps the step and leaves the reason on the screen.
    await page.click('#touch-set', { force: true });
    await expect(step(page)).toHaveText('Paso 2 de 2');
    await place(page, [-0.05, -0.055, 0], true);
    await expect(page.locator('#ar')).toHaveClass(/flipped/);
    await expect(status(page)).toHaveText('Teléfono en posición');
    await page.click('#touch-set');
    await expect(value(page)).toHaveText('0 cm');
    await expect(hint(page)).toHaveText('Las medidas C y D son correctas.');
    await expect(page.locator('#check-picture')).toBeHidden();

    // Nothing of the check stays behind in the other tools.
    await page.click('#close-ar');
    await page.click('#nav [data-view=measure]');
    await place(page, [0, 0, 0]);
    await page.click('#open-touch');
    await expect(page.locator('#touch-set')).toHaveText('Fijar inicio');
    await expect(page.locator('#sides')).toBeVisible();
    await expect(status(page)).toBeHidden();
    await expect(page.locator('#tool-result')).toBeHidden();
  });

  test('suggests a better camera position', async ({ page }) => {
    await open(page, { ...size, cameraRight: 65 });
    await page.click('#touch-set');
    await place(page, [-0.05, -0.055, 0], true);
    await expect(status(page)).toHaveText('Teléfono en posición');
    await page.click('#touch-set');
    await expect(value(page)).toHaveText('3 cm');
    await expect(hint(page)).toContainText('C = 50 mm y D = 20 mm');
  });

  test('says what is missing when the phone is held wrongly or tracking is lost', async ({ page }) => {
    await open(page, size);
    await place(page, [0, 0, 0], true);
    await expect(status(page)).toHaveText('Levanta la parte de arriba del teléfono');
    await place(page, [0, 0, 0]);
    await page.click('#touch-set');
    await expect(step(page)).toHaveText('Paso 2 de 2');
    await page.evaluate(() => (window.xrLost = true));
    await expect(status(page)).toHaveText('Mueve el teléfono despacio para que encuentre su posición');
    await page.evaluate(() => window.xrSpace.dispatchEvent(new Event('reset')));
    await expect(step(page)).toHaveText('Paso 1 de 2');
  });

  test('needs saved sizes', async ({ page }) => {
    await page.addInitScript(fakeWebXR);
    await page.goto('/#/phone');
    await expect(page.locator('#open-check')).toBeDisabled();
    await expect(page.locator('#check-note')).toBeVisible();
  });
});

for (const locale of ['en-US', 'es-CO']) {
  test.describe(`page in ${locale}`, () => {
    test.use({ locale });
    test('loads every file by its fingerprint and shows no text keys', async ({ page }) => {
      const files = [];
      page.on('request', (request) => files.push(new URL(request.url())));
      await page.addInitScript(fakeWebXR);
      await openCompass(page);
      const own = files.filter(({ pathname }) => /\.(js|css)$/.test(pathname));
      expect(own.length).toBeGreaterThan(10);
      for (const { pathname, search } of own) expect(search, pathname).toMatch(/^\?v=\w{10}$/);
      const untranslated = await page
        .locator('[data-i18n]')
        .evaluateAll((all) => all.filter((e) => e.textContent === e.dataset.i18n).map((e) => e.dataset.i18n));
      expect(untranslated).toEqual([]);
    });
  });
}

test('explains an approximate location', async ({ page, context }) => {
  await context.setGeolocation({ latitude: 5.5, longitude: -73.4, accuracy: 2000 });
  await openCompass(page);
  await expect(page.locator('#position-note')).toContainText('Approximate location');
  await expect(page.locator('#lat')).toHaveText('5.500000°');
});

test('lens finder notices the covered lens and releases the camera', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.addInitScript(() => {
    // A striped scene that turns plain red while the lens is covered.
    const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 240 });
    const context = canvas.getContext('2d');
    setInterval(() => {
      context.fillStyle = window.lensCovered ? '#400' : '#fff';
      context.fillRect(0, 0, 320, 240);
      context.fillStyle = '#000';
      if (!window.lensCovered) for (let x = 0; x < 320; x += 40) context.fillRect(x, 0, 20, 240);
    }, 50);
    navigator.mediaDevices.getUserMedia = async () => (window.lensStream = canvas.captureStream());
  });
  await page.goto('/#/phone');
  await page.click('#find-lens');
  const step = page.locator('#lens-step');
  const cover = (covered) => page.evaluate((value) => (window.lensCovered = value), covered);
  await expect(step).toContainText('Press a fingertip on one lens');
  await cover(true);
  await expect(step).toContainText('Found it');
  await cover(false);
  await expect(step).toContainText('once more');
  await cover(true);
  await expect(step).toContainText('Confirmed');
  await page.getByRole('button', { name: 'Enter the sizes' }).click();
  await expect(page.locator('#lens-finder')).toBeHidden();
  // The dialog reports that it closed a moment after it disappears.
  await expect.poll(() => page.evaluate(() => window.lensStream.active)).toBe(false);
});

test('falls back to the camera when WebXR does not start', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await openCompass(page);
  await page.evaluate(() => (window.xrFails = true));
  await page.click('#open-ar');
  await expect(page.locator('#camera')).toBeVisible();
});

test.describe('without permissions', () => {
  test.use({ permissions: [] });
  test('explains what is blocked', async ({ page }) => {
    await page.goto('/#/compass');
    await page.click('#start');
    await expect(page.locator('#position-note')).toContainText('Location is blocked');
    await expect(page.locator('#cardinal')).toHaveText('No compass');
  });
});
