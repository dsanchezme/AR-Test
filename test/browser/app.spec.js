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

// Stands in for ARCore: the camera looks along the WebXR -z axis and backs away 2 m.
const fakeWebXR = () => {
  window.XRWebGLLayer = class {
    framebuffer = null;
  };
  class Session extends EventTarget {
    z = 0;
    async updateRenderState(state) {
      this.renderState = state;
    }
    async requestReferenceSpace() {
      return {};
    }
    requestAnimationFrame(callback) {
      this.timer = setTimeout(() => {
        this.z = Math.min(2, this.z + 0.1);
        const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, this.z, 1];
        const inverse = { matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -this.z, 1] };
        const projectionMatrix = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0];
        const views = [{ projectionMatrix, transform: { matrix, inverse } }];
        callback(0, { getViewerPose: () => ({ emulatedPosition: false, views }) });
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

let pageErrors;
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

test('shows position, heading and motion', async ({ page }) => {
  await page.goto('/');
  await page.click('#start');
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
  await page.goto('/');
  await page.click('#start');
  await sendSensors(page, { alpha: 270, beta: 80, gamma: 0 });
  await page.click('#open-ar');
  await expect(page.locator('#ar-heading')).toHaveText('90° East');
  await expect(page.locator('#camera')).toBeVisible();
  await page.click('#close-ar');
  await expect(page.locator('#ar')).toBeHidden();
});

test('tracked AR measures movement in compass directions', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.goto('/');
  await page.click('#start');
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

test('falls back to the camera when WebXR does not start', async ({ page }) => {
  await page.addInitScript(fakeWebXR);
  await page.goto('/');
  await page.click('#start');
  await page.evaluate(() => (window.xrFails = true));
  await page.click('#open-ar');
  await expect(page.locator('#camera')).toBeVisible();
});

test.describe('without permissions', () => {
  test.use({ permissions: [] });
  test('explains what is blocked', async ({ page }) => {
    await page.goto('/');
    await page.click('#start');
    await expect(page.locator('#position-note')).toContainText('Location is blocked');
    await expect(page.locator('#cardinal')).toHaveText('No compass');
  });
});
