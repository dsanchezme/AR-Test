# Contributing

You need Node 22 or later.

```sh
npm ci
npx playwright install chromium
npm start
```

## Making a change

1. Create a branch from `main`.
2. Make the change. Put direction maths in `js/math.js` with a unit test, and cover visible behaviour in `test/browser`. Put every text in both files in `js/text`.
3. Run `npm run format`, which also updates the file fingerprints in `index.html`, `npm run lint`, `npm test` and `npm run test:browser`.
4. Update the README or `docs/` if behaviour changed, and add a line to `CHANGELOG.md`.
5. Open a pull request. GitHub Actions runs the same checks, set up in `.github/workflows/ci.yml`.

## Tests

- `test/unit` checks the direction and distance maths in Node.
- `test/browser` opens the page in Chromium as a phone and checks what a person would see.

The browser tests use simulated sensors. Changes to the sensors or AR also need a try on a real phone.

## Publishing

GitHub Pages serves the root of `main`, so merging updates the live page within a few minutes. There is no separate release step. The empty `.nojekyll` file tells Pages to serve the files as they are.
