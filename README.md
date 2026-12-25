# AR Test

A small web page that shows where your phone is and which way it is facing.

- **Position:** latitude, longitude, accuracy, altitude, speed and direction of travel, from GPS
- **Orientation:** compass heading, tilt, and how the phone is held
- **Motion:** acceleration and rotation rate
- **AR view:** compass directions drawn over the camera. On Android phones with ARCore, Chrome also measures how far you move, in metres, and draws your path on the floor.

There is no build step and there are no dependencies. The readings stay on the phone.

## Run it

Phones only share location, sensors and camera with pages opened over HTTPS, so open a hosted copy on the phone. On a computer, `npm start` serves it at http://localhost:8000 (a computer usually has no compass).

`npm test` checks the direction maths.

## Good to know

- Headings are relative to magnetic north, not true north, and metal or magnets nearby affect them. Move the phone in a figure of eight if the heading looks wrong.
- GPS is typically accurate to several metres. The AR distance is much finer, but only relative to where you opened the view.
- Without ARCore the camera's field of view is estimated, so markers near the edge of the picture can be slightly off.
- The floor path assumes the phone starts about 1.2 m above the floor.
