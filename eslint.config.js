import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['test-results/', 'playwright-report/'] },
  js.configs.recommended,
  { files: ['js/**'], languageOptions: { globals: { ...globals.browser, XRWebGLLayer: 'readonly' } } },
  {
    files: ['test/**', 'scripts/**', '*.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
