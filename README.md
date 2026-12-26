# AR Test

**Open it on your phone: https://dsanchezme.github.io/AR-Test/**

A small web app that measures with the phone's camera, for free and without calibration. It has three screens:

- **Measure:** the length of an object, heights and widths on a wall, or the plan of a room with its area. Your recent measurements and plans are listed below.
- **Compass:** which way the phone is facing, its GPS position, tilt and motion, also drawn over the camera.
- **Settings:** the language, and the phone's size for measuring by touching.

## Use it

1. Open the link above. Choose what you want to measure and allow the camera when asked.
2. The first time, each tool explains itself in a few steps. Tap **Help** at the top to read them again.
3. Tap **Exit** when you are done. Finished lengths and plans are kept under **Recent**.

A room plan is only kept once you tap **See the plan**. If you tap **Exit** before that, the app asks first. The phone's own back button closes the camera without asking.

The page does not upload your readings. When you mark a wall, the camera picture is examined on the phone to find edges, and is not kept. It keeps your recent measurements and plans, the phone size you enter and your language in this browser only. Your position leaves the page only if you tap **Open in Google Maps**.

The app is in English and Spanish. It starts in your browser's language, and you can change it under **Settings**. This guide uses the English names.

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

1. Tap **An object**.
2. Move the phone slowly about 20 cm from side to side until the circle turns yellow. The phone judges distance by seeing the object from two places.
3. Put the dot on one end of the object and tap **+**. The ring gets thicker when the phone is steady.
4. Put the dot on the other end and tap **+**. The length stays on the screen.

Tap **+** again to measure something else. **Undo** takes back the last step, including **Clear all**.

For the best result, stay between about 40 cm and 2 m away and use good light. Plain, shiny or transparent surfaces are hard for the phone to recognise. If the edge of an object is far from anything behind it, aim just inside the edge.

Below a finished length, the small line shows what the phone recognised at each end, how far away it was, and what the length would be now. If a result looks wrong, a screenshot of it helps to find out why.

A finished length never changes when you move the phone. If the phone loses its bearings, the affected lengths get a **?**, and you should measure those again.

## Measure on a wall

Phones often fail to recognise plain walls, so this way uses the floor instead.

1. Tap **On a wall**.
2. Aim at the line where the wall meets the floor and tap **+**. Do the same at another spot on that line, at least 30 cm away. Farther apart is better. If a **blue line** follows that edge, one tap is enough.
3. A grid shows where the app thinks the wall is. If it does not lie on the wall, tap **Undo** and mark the points again.
4. Aim at both ends of what you want to measure, such as the bottom and top of a window, and tap **+** at each.

It works for flat, vertical walls. Something that sticks out from the wall measures wrong.

## Make the plan of a room

1. Tap **A room**.
2. Choose a wall whose floor edge you can see. Aim at two spots on the line where it meets the floor and tap **+** at each. A visible stretch of 30 cm is enough.
3. Go on to the next wall, always in order around the room, until you have marked them all. You never need to mark a corner: the app extends each wall until it meets the next.
4. If furniture hides the floor edge of a wall, choose **Ceiling edge** and mark the line where that wall meets the ceiling. The first time, the app asks you to aim once at the top of a wall you already marked, to learn the ceiling's height.
5. If the ceiling edge is hidden too, choose **Picture or furniture**. Aim at two spots right where something touches the wall, such as the edge of a picture and the back edge of a cupboard. They can be at different heights. Unless the phone recognises a surface there, it asks you to aim at each spot twice, the second time from a step to the side. This is the least exact way, so keep the two spots as far apart as you can.
6. Where the camera sees a straight edge inside the circle, the app draws a **blue line** on it. If the line follows the edge of the wall, one tap on **+** marks the whole wall. If it follows something else, such as the top of a skirting board or a tile joint, move the dot off it. **Undo** takes back a wrong wall in one step.
7. Tap **See the plan**. It shows the length of each wall, the area and the perimeter, and you can save it as a picture.

Keep each point within about 4 m, and stay in the same AR view until you finish. The plan covers straight walls that meet at an angle. The ceiling can only be used where it is flat and level. Doors, windows and furniture are not drawn. The measurements are approximate, so check them with a tape before buying or cutting anything.

## Measure by touching

Use this when the camera does not recognise a surface. It also needs Chrome on an Android phone with ARCore, and it uses the size of your phone.

1. Tap **Touch with the phone** and move the phone slowly until **Set start** lights up.
2. Choose which side of the phone will touch the object. That side lights up in yellow.
3. Touch one end with that side and tap **Set start**.
4. Move to the other end, touch it with a side of the phone, and tap **Set end**. You can choose a different side here.

The result is the straight line between the two points, whatever path you took. It runs between the middle points of the sides you chose, so keep the phone at the same height and angle at both ends. Good light and a textured floor or wall help tracking.

### Set your phone's size

The phone tracks its camera, so the app needs to know how far each side is from it. Open **Settings**, then **Phone size**. Measure the back of the phone with a ruler as the picture shows, and save. You do this once per phone and browser. Until then the app assumes a typical phone, and you should use the same side at both ends.

If the phone has several lenses, tap **Find the main camera** there first. Point the phone at something with plenty of detail and cover one lens at a time with a fingertip. The phone vibrates when you cover the right one, then asks you to cover it again to confirm. Measure from the centre of that lens.

**Start the check**, on the same screen, tests the size. You touch the corner of a table twice with the same side, the second time with the phone upside down. The result should be about 0 cm. Turning the phone doubles any mistake in the camera position, so 2 cm means that C or D is about 1 cm off. The app then suggests better values.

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
| "Finding position" stays          | Move slowly in good light and point at a surface with some texture                             |
| There are no measuring tools      | The browser or phone does not support tracked AR. Try Chrome, with Google Play Services for AR |
| The circle stays dashed           | Move slowly around the object in good light, or aim at a part with more detail                 |
| A length has a **?**              | The phone lost its bearings after you measured. Undo or clear, and measure again               |

## Good to know

- Headings are relative to magnetic north, not true north.
- GPS is typically accurate to several metres. The AR distance is much finer, but only relative to where you opened the view.
- Without ARCore the camera's field of view is estimated, so markers near the edge of the picture can be slightly off.
- The floor path assumes the phone starts about 1.2 m above the floor.
