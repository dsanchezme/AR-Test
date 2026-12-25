# Contributing

You need Node 22 or later.

```sh
npm ci
npx playwright install chromium
npm start
```

1. Create a branch from `main`.
2. Make the change. Put direction maths in `js/math.js` with a unit test, and cover visible behaviour in `test/browser`.
3. Run `npm run format`, `npm run lint`, `npm test` and `npm run test:browser`.
4. Open a pull request. The same checks run there.

The browser tests use simulated sensors. Changes to the sensors or AR also need a try on a real phone.

`main` is published to GitHub Pages, so merging updates the live page.
