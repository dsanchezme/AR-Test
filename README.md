# AR Test

**Open it on your phone: https://dsanchezme.github.io/AR-Test/**

A small web page that shows where your phone is and which way it is facing.

- **Position:** latitude, longitude, accuracy, altitude, speed and direction of travel, from GPS
- **Orientation:** compass heading, tilt, and how the phone is held
- **Motion:** acceleration and rotation rate
- **AR view:** compass directions drawn over the camera. On Android phones with ARCore, Chrome also draws your path on the floor and can measure distances.

## Use it

1. Open the link above and tap **Start sensors**.
2. Allow location and motion when the phone asks.
3. Tap **Open AR view** to see directions over the camera. Allow the camera when asked.

The page does not upload or store your readings. Your position leaves the page only if you tap **Open in Google Maps**.

## What works where

| Feature                     | Android, Chrome       | iPhone, Safari | Computer           |
| --------------------------- | --------------------- | -------------- | ------------------ |
| Position                    | Yes                   | Yes            | Approximate        |
| Compass, tilt and motion    | Yes                   | Yes            | Usually no sensors |
| Compass over the camera     | Yes                   | Yes            | No compass to show |
| Path and distance measuring | On phones with ARCore | No             | No                 |

This table follows from the browser features the page uses. Only simulated devices have been tested so far.

## Measure a distance

This needs Chrome on an Android phone with ARCore.

1. Tap **Open AR view** and move the phone slowly until **Set start** lights up.
2. Hold the phone at one end and tap **Set start**.
3. Move it to the other end and tap **Set end**.

The result is the straight line between the two points, whatever path you took. It is measured between the positions of the phone itself, so hold it the same way at both ends. Good light and a textured floor or wall help tracking.

## Develop

```sh
npm ci
npm start   # http://localhost:8000
npm test
```

Phones only share location, sensors and camera with pages opened over HTTPS, so test on a phone with the hosted page. A computer usually has no compass.

- [How it works](docs/how-it-works.md): the files, the sensors and the maths
- [Contributing](CONTRIBUTING.md): setup, tests and publishing
- [Changelog](CHANGELOG.md): what changed and when

## If something does not work

| What you see                      | What to do                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| Location or motion is blocked     | Allow it for this site in the browser's site settings, then reload                             |
| Waiting for GPS for over a minute | Check that location is on, and move near a window or outside                                   |
| The heading is wrong or jumps     | Move away from metal and magnets, and move the phone in a figure of eight                      |
| "Finding position" stays in AR    | Move slowly in good light and point at a surface with some texture                             |
| No **Set start** button in AR     | The browser or phone does not support tracked AR. Try Chrome, with Google Play Services for AR |

## Good to know

- Headings are relative to magnetic north, not true north.
- GPS is typically accurate to several metres. The AR distance is much finer, but only relative to where you opened the view.
- Without ARCore the camera's field of view is estimated, so markers near the edge of the picture can be slightly off.
- The floor path assumes the phone starts about 1.2 m above the floor.
