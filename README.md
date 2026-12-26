# AR Test

**Open it on your phone: https://dsanchezme.github.io/AR-Test/**

A small web page that shows where your phone is and which way it is facing.

- **Position:** latitude, longitude, accuracy, altitude, speed and direction of travel, from GPS
- **Orientation:** compass heading, tilt, and how the phone is held
- **Motion:** acceleration and rotation rate
- **Measuring:** aim the camera at both ends of an object and read its length, on Android phones with ARCore. It needs no calibration.
- **Walls and rooms:** measure on a wall, even a plain white one, or make the plan of a room with its area.
- **AR view:** compass directions drawn over the camera. On Android phones with ARCore, Chrome also draws your path on the floor and can measure distances.

## Use it

1. Open the link above and tap **Start sensors**.
2. Allow location and motion when the phone asks.
3. Tap **Open AR view** to see directions over the camera. Allow the camera when asked.

The page does not upload or store your readings. It keeps only the phone size you enter, your last room plan and your language, in this browser. Your position leaves the page only if you tap **Open in Google Maps**.

The app is in English and Spanish. It starts in your browser's language, and the switch at the top changes it. This guide uses the English names.

## What works where

| Feature                  | Android, Chrome       | iPhone, Safari | Computer           |
| ------------------------ | --------------------- | -------------- | ------------------ |
| Position                 | Yes                   | Yes            | Approximate        |
| Compass, tilt and motion | Yes                   | Yes            | Usually no sensors |
| Compass over the camera  | Yes                   | Yes            | No compass to show |
| Measuring and path in AR | On phones with ARCore | No             | No                 |

This table follows from the browser features the page uses. Only simulated devices have been tested so far.

## Measure with the camera

This needs Chrome on an Android phone with ARCore. It does not need the sensors or your location.

1. Tap **Measure with the camera** at the top of the page.
2. Move the phone slowly about 20 cm from side to side until the circle turns yellow. The phone judges distance by seeing the object from two places.
3. Put the dot on one end of the object and tap **+**. The ring gets thicker when the phone is steady.
4. Put the dot on the other end and tap **+**. The length stays on the screen.

Tap **+** again to measure something else. **Undo** takes back the last step, including **Clear all**.

For the best result, stay between about 40 cm and 2 m away and use good light. Plain, shiny or transparent surfaces are hard for the phone to recognise. If the edge of an object is far from anything behind it, aim just inside the edge.

Below a finished length, the small line shows what the phone recognised at each end, how far away it was, and what the length would be now. If a result looks wrong, a screenshot of it helps to find out why.

A finished length never changes when you move the phone. If the phone loses its bearings, the affected lengths get a **?**, and you should measure those again.

## Measure on a wall

Phones often fail to recognise plain walls, so this way uses the floor instead.

1. Tap **Measure on a wall**.
2. Aim at the line where the wall meets the floor and tap **+**. Do the same at another spot on that line, at least 30 cm away. Farther apart is better.
3. A grid shows where the app thinks the wall is. If it does not lie on the wall, tap **Undo** and mark the points again.
4. Aim at both ends of what you want to measure, such as the bottom and top of a window, and tap **+** at each.

It works for flat, vertical walls. Something that sticks out from the wall measures wrong.

## Make the plan of a room

1. Tap **Make the plan of a room**.
2. Choose a wall whose floor edge you can see. Aim at two spots on the line where it meets the floor and tap **+** at each. A visible stretch of 30 cm is enough.
3. Go on to the next wall, always in order around the room, until you have marked them all. You never need to mark a corner: the app extends each wall until it meets the next.
4. If furniture hides the floor edge of a wall, choose **Ceiling edge** and mark the line where that wall meets the ceiling. The first time, the app asks you to aim once at the top of a wall you already marked, to learn the ceiling's height.
5. If the ceiling edge is hidden too, choose **Picture or furniture**. Aim at two spots right where something touches the wall, such as the edge of a picture and the back edge of a cupboard. They can be at different heights. Unless the phone recognises a surface there, it asks you to aim at each spot twice, the second time from a step to the side. This is the least exact way, so keep the two spots as far apart as you can.
6. Tap **See the plan**. It shows the length of each wall, the area and the perimeter, and you can save it as a picture.

Keep each point within about 4 m, and stay in the same AR view until you finish. The plan covers straight walls that meet at an angle. The ceiling can only be used where it is flat and level. Doors, windows and furniture are not drawn. The measurements are approximate, so check them with a tape before buying or cutting anything.

## Measure by touching

This was the first way to measure. It also needs Chrome on an Android phone with ARCore, and it uses the size of your phone.

1. Tap **Open AR view** and move the phone slowly until **Set start** lights up.
2. Choose which side of the phone will touch the object. That side lights up in yellow.
3. Touch one end with that side and tap **Set start**.
4. Move to the other end, touch it with a side of the phone, and tap **Set end**. You can choose a different side here.

The result is the straight line between the two points, whatever path you took. It runs between the middle points of the sides you chose, so keep the phone at the same height and angle at both ends. Good light and a textured floor or wall help tracking.

### Set your phone's size

The phone tracks its camera, so the page needs to know how far each side is from it. Open **Set phone size for measuring** below the AR button, measure the back of the phone with a ruler as the picture shows, and save. You do this once per phone and browser. Until then the page assumes a typical phone, and you should use the same side at both ends.

If the phone has several lenses, tap **Find the main camera** there first. Point the phone at something with plenty of detail and cover one lens at a time with a fingertip. The phone vibrates when you cover the right one, then asks you to cover it again to confirm. Measure from the centre of that lens.

**Measure by touching with the phone**, below the size form, offers two short tests with a picture for each step. **Measure an object** needs nothing else. **Check the phone's sizes** needs the corner of a table and suggests a better C and D if they are off.

To check them by hand:

1. Turn off auto-rotate, so that **Left** always means the same side of the phone.
2. Stand in front of the corner of a table, with the corner pointing at you. Its tip is the mark. A mark on a wall does not work, because the phone has to touch it from both sides and the camera needs a clear view.
3. In AR, choose **Left**, touch the tip with the middle of the left side and tap **Set start**.
4. Turn the phone upside down with the camera still facing the same way. Touch the tip with the middle of that same side and tap **Set end**.

The result should be about 0 cm. Turning the phone doubles any mistake in the camera position, so 2 cm means that C or D is about 1 cm off. If you use the same side at both ends and hold the phone at the same angle, C and D cancel out.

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
| The circle stays dashed           | Move slowly around the object in good light, or aim at a part with more detail                 |
| A length has a **?**              | The phone lost its bearings after you measured. Undo or clear, and measure again               |

## Good to know

- Headings are relative to magnetic north, not true north.
- GPS is typically accurate to several metres. The AR distance is much finer, but only relative to where you opened the view.
- Without ARCore the camera's field of view is estimated, so markers near the edge of the picture can be slightly off.
- The floor path assumes the phone starts about 1.2 m above the floor.
