# AR Test

**Open it on your phone: https://dsanchezme.github.io/AR-Test/**

A small web page that shows where your phone is and which way it is facing.

- **Position:** latitude, longitude, accuracy, altitude, speed and direction of travel, from GPS
- **Orientation:** compass heading, tilt, and how the phone is held
- **Motion:** acceleration and rotation rate
- **AR view:** compass directions drawn over the camera. On Android phones with ARCore, Chrome also draws your path on the floor and can measure distances.

The page has no build step and no runtime dependencies. The readings stay on the phone.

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

- [How it works](docs/how-it-works.md)
- [Contributing](CONTRIBUTING.md)

## Good to know

- Headings are relative to magnetic north, not true north, and metal or magnets nearby affect them. Move the phone in a figure of eight if the heading looks wrong.
- GPS is typically accurate to several metres. The AR distance is much finer, but only relative to where you opened the view.
- Without ARCore the camera's field of view is estimated, so markers near the edge of the picture can be slightly off.
- The floor path assumes the phone starts about 1.2 m above the floor.
