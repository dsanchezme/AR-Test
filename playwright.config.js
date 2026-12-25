import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:8000',
    geolocation: { latitude: 4.5981, longitude: -74.0761, accuracy: 8 },
    permissions: ['geolocation', 'camera', 'accelerometer', 'gyroscope', 'magnetometer'],
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  webServer: { command: 'npm start', url: 'http://localhost:8000', reuseExistingServer: !process.env.CI },
});
