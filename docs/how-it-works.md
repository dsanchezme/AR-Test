# How it works

The page is plain HTML, CSS and JavaScript modules. The browser loads the files as they are in this repository.

| File             | What it does                                                        |
| ---------------- | ------------------------------------------------------------------- |
| `js/main.js`     | Connects the screens, and lists every tool with its help and needs  |
| `js/views.js`    | The screens, each with its own address                              |
| `js/recent.js`   | Recent measurements and plans, saved in `localStorage`              |
| `js/sheet.js`    | Help and questions over the camera view                             |
| `js/toast.js`    | Short messages at the bottom of the page                            |
| `js/sensors.js`  | Asks for permission, reads the sensors, keeps the latest values     |
| `js/readings.js` | Shows those values on the compass screen                            |
| `js/ar.js`       | The AR view                                                         |
| `js/points.js`   | What every camera measuring tool shares: steady points, undo, hints |
| `js/aim.js`      | Measuring lengths by aiming, on any surface or on one wall          |
| `js/room.js`     | Marking the walls of a room                                         |
| `js/plan.js`     | The plan of a room: drawing it and saving it as a picture           |
| `js/geometry.js` | Maths for walls, floors and rooms, with no browser calls            |
| `js/edges.js`    | Finding a straight edge in a small grey picture, no browser calls   |
| `js/camera.js`   | Reading the AR camera picture for `edges.js`                        |
| `js/draw.js`     | Lines, points, wall grid and aiming circle over the camera          |
| `js/measure.js`  | Measuring by touching with a side of the phone                      |
| `js/phone.js`    | The phone size form, saved in `localStorage`                        |
| `js/lens.js`     | The guided search for the main camera                               |
| `js/check.js`    | The check of the phone's size                                       |
| `js/i18n.js`     | The language in use, and putting texts on the page                  |
| `js/text/`       | Every text in the app, one file per language                        |
| `js/math.js`     | Direction maths, with no browser calls, so it can be tested in Node |
| `js/dom.js`      | Small page and number formatting helpers                            |

Readings flow one way. `sensors.js` updates `state` and calls back, `readings.js` draws the page from `state` on the next frame, and `ar.js` reads the same `state` while the AR view is open.

## Screens and layout

`index.html` holds every screen as a `section` named `view-…`, and `js/views.js` shows the one in the address, such as `#/compass`. The browser's back button therefore works, and a screen can be opened directly. **Phone size** belongs to **Settings**, so it has a back link instead of its own entry in the menu.

The camera view has the same places for every tool: exit, name and help at the top, the instruction below them, and the result and buttons at the bottom. The middle stays free for aiming. While AR runs, the browser shows only what is inside `#ar`, so help and questions are drawn there by `js/sheet.js` and not as browser dialogs.

Colours have fixed meanings, listed at the top of `css/style.css`. Yellow is the measuring tape: lengths, points and the buttons that set them. Green is for other things to tap, and red is for north and problems.

To add a tool, add a card to the first screen and an entry to `TOOLS` in `js/main.js`, with its help. When the camera closes, by the button or by the phone's back button, the lengths a tool returns from `results` go to the recent list. If `losesWork` says there is something unfinished, the exit button asks first. The phone's back button cannot be held back that way.

## Where each reading comes from

| Reading                                     | Browser feature                                           |
| ------------------------------------------- | --------------------------------------------------------- |
| Position, accuracy, altitude, speed, travel | Geolocation `watchPosition` with high accuracy            |
| Compass heading and tilt on Android         | `deviceorientationabsolute`                               |
| Compass heading and tilt on iPhone          | `deviceorientation`, lined up with `webkitCompassHeading` |
| Acceleration and rotation rate              | `devicemotion`                                            |
| Movement in metres                          | WebXR `immersive-ar`                                      |
| Where the camera is aiming                  | WebXR hit test, with anchors to hold each point           |

## Languages

No text is written directly in `index.html` or in the code. An element names its text with `data-i18n="key"`, and code uses `say(id, key)` or `t(key)`. `say` leaves the key on the element, so switching the language translates everything already on the page.

To change a text, edit its key in both `js/text/en.js` and `js/text/es.js`. To add a language, add a file with the same keys, list it in `js/i18n.js`, and add an option to the settings screen in `index.html`. A unit test checks that the languages have the same keys and that none is missing or unused.

Spanish uses a decimal comma, except in latitude and longitude, which keep the point that maps expect.

## Heading

All directions use one set of world axes: east, north, up. The three orientation angles become the phone's axes in that world, corrected for screen rotation.

Which way is a phone "facing"? Lying flat, it is where the top edge points. Held upright, it is where the rear camera points. Adding those two directions gives a heading that changes smoothly from one case to the other.

Raw compass readings shake, so each new reading moves the shown axes a quarter of the way toward it.

## Measuring with the camera

ARCore builds a map of the surfaces around the phone, in metres. On every frame, `js/points.js` asks where the camera's line of sight meets one. The phone's own size does not matter, so there is nothing to calibrate.

| Problem                                              | What the app does                                                                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Hands shake                                          | A point is the median of the last 0.4 seconds. It is only set while those readings agree to within 1.5% of the distance, and at least 5 mm |
| ARCore corrects its map, so points slide off objects | Each point is tied to an anchor, which ARCore moves along with its map                                                                     |
| Those corrections would change finished lengths      | The length is stored when the second point is set and never recalculated                                                                   |
| A stored length could hide a real tracking error     | If the anchors no longer match the stored length, by more than 5% and at least 1.5 cm, the length gets a **?**                             |
| Chrome extends the farthest surface without limit    | Chrome can also find single details, but only with an experimental flag. Then a detail over 7% nearer than the surface wins                |

The first point also has to wait until the phone has moved 20 cm, because the camera needs two viewpoints to judge depth.

First result on a Galaxy A22: a 17 cm book measured 16 cm and an 11 cm edge measured 11 cm. In the screenshot, though, the second line is about 6% longer than the edge, so both lengths came out roughly 6 to 8% short. The cause is not known yet. The small line under a result (`tool-facts`) shows whether ARCore corrected its map after the length was stored, which is one possible cause.

These limits are estimates, not yet tuned on a real phone. The distance readings come from surface detection only, because Google's device list does not show the depth feature for the Galaxy A22 the app is tested on.

An object lying on a table often counts as part of the table. Its top is then nearer than the app thinks, so it measures slightly too long: about 4% for a 2 cm thick book seen from 50 cm.

A tool is an object that `runTrackedAR` in `js/ar.js` calls on every frame. It has `update`, `draw`, `restart` and the name of its `panel` of buttons. `createPointTool` in `js/points.js` makes the camera tools, each from a short description of what is different about it.

## Walls and rooms

A wall is stored as two points on the line where it meets the floor. Gravity gives the vertical, so those two points fix the whole wall, and the app can work out where the camera's line of sight meets it without recognising the wall itself.

The first point needs a recognised floor. After that, the app knows the floor's height. Where the phone recognises something else, such as a table or an endless wall, it uses that height instead.

When something hides the floor edge, the ceiling edge does the same job, because a vertical wall is in the same place at both. The app learns the ceiling's height once: the camera is aimed at the top of a wall that is already marked, and that wall's position gives the height. After that, a spot on the ceiling edge is where the line of sight reaches that height. Nothing has to be recognised there, so plain ceilings work. A wrong ceiling height moves every wall marked by the ceiling, and sloping ceilings do not work.

When both edges are hidden, two spots on things that touch the wall will do, at any height. Here there is no known height to calculate with, so the phone uses a surface if it recognises one there. A level surface at the floor's height is ignored, because ARCore extends the floor past the walls. Without a surface, `triangulate` in `js/geometry.js` finds the spot from two lines of sight, at least 40 cm apart. These spots are less exact. From 2.5 m away with a step of 50 cm, an aiming error of 0.3° puts a spot about 7 cm off. If a spot is 3 cm off and they are only 30 cm apart, the wall turns by almost 6°.

### Finding edges in the camera picture

Marking a wall by hand needs two well-aimed points. Where the camera sees the edge of the wall, one is enough:

1. `js/camera.js` copies the middle of the picture, 45% of the screen's width, into 96 × 96 grey pixels, at most ten times a second. This uses WebXR's `camera-access`, which Chrome on Android has. It is an optional feature: without it, or if the person does not allow the camera, two taps still work.
2. `js/edges.js` finds the pixels where the brightness changes. Each one votes for the line it would lie on (a Hough transform), and the winner is fitted exactly through its pixels. It has to pass within 10% of the picture's width from the dot and to be visible along 60% of the picture. Edges that could be upright, such as the corner of a room, are left out.
3. `levelEdge` in `js/geometry.js` turns it into a direction in the room. A picture has no depth, but the edges between walls, floors and ceilings are level, and only one level direction fits the line in the picture. The spot at the dot comes from the known height of the floor or ceiling, as before.
4. One tap stores two points on that line, 1 m apart. If a wall already has one point, the edge only corrects where the second one goes.

This cannot tell which edge it is. The top of a skirting board, a tile joint or a shadow also gives a straight line, so the edge is drawn 1.5 m to each side and the person decides. For a picture or furniture, the edge has to be level, and the app cannot check that. Close to eye level, less than about 15° above or below it, an edge does not show its direction and is ignored. One tap sees a shorter piece of wall than two spots far apart, so for a long wall two points can still be more exact. Tests use drawn pictures and parts of real screenshots, not a phone.

For a room, each wall's line is extended until it meets the next one. That gives the corners, also behind furniture. All points are read together when the plan is made, so every correction that ARCore made on the way is included. The app refuses points under 30 cm apart, neighbouring walls that differ by less than 15°, and walls that cross each other.

Errors to expect: if the AR scale is 5% off, every length is 5% off and the area about 10%. Corners are not forced to 90°, so a crooked plan is a sign that a wall was marked badly. None of this has been measured on a real phone yet.

## Measuring by touching

| Step                                | Button        | Shown                     |
| ----------------------------------- | ------------- | ------------------------- |
| Nothing set                         | Set start     | A hint                    |
| Start set                           | Set end       | Distance so far, updating |
| End set                             | Measure again | The final distance        |
| Tracking lost before the end is set | Disabled      | How to recover            |

WebXR reports where the phone's camera is. `sideOffset` in `js/math.js` works out where the middle of the chosen side is from there, using the sizes in `js/phone.js` and the way the phone is turned. The tape measure stores that point at each tap and takes the straight line between them. The thickness of the phone is ignored. It needs neither the compass nor GPS. A point can only be set while tracking works. If the browser restarts tracking, an unfinished measurement is dropped, because its start point no longer lines up.

## Finding the main camera

The page opens the main rear camera, the one phones list as number 0, and compares neighbouring pixels in a small copy of the picture. A fingertip on the lens leaves almost no detail, whatever the lighting. Once the detail stays below 30% of normal for 0.6 seconds, that lens counts as covered. It has to happen twice, with a clear picture in between. The pictures are never stored or sent.

Browsers do not say which lens AR uses. ARCore normally uses the main rear camera, and the check of the phone's size shows whether the result fits.

## Checking the phone's size

`js/check.js` has two steps: touching the corner of a table upright, and then upside down. Below each instruction, a status line says whether the phone is in position or what is missing. Tapping the button too early points to that line. While the phone is upside down, the text turns around with it.

The check also finds the camera position. If it was entered wrongly, turning the phone moves the calculated point by twice the mistake. `cameraCorrection` in `js/math.js` takes half of that gap to suggest better values for C and D.

## Updates and browser caches

GitHub Pages lets browsers keep every file for ten minutes. If the page asked for `js/main.js` by that name alone, a phone could combine a new page with old scripts after an update, and show missing texts or buttons that do nothing.

`scripts/stamp.js` prevents that. It writes a fingerprint of each script and the stylesheet into `index.html`, using an import map for the scripts. A changed file gets a new address, so each version of the page loads exactly the files it was made with. `npm run format` updates the fingerprints, and `npm run lint` fails if they are old.

## The two AR views

**Tracked AR** runs when the browser supports WebXR AR. WebXR reports the phone's position in metres but does not know where north is. The page compares its heading with the compass and averages the difference, which lets it report movement as east, north and up.

**Camera AR** is the fallback. It draws over the normal camera picture, using the compass for direction and an estimated field of view. It cannot measure movement.

From the compass screen, camera AR also opens if tracked AR fails to start. The measuring tools need tracked AR, so they show what to do instead. GPS stops while another screen is open, to save battery. Both views draw labels on a 2D canvas, so no 3D library is needed.

## Assumed values

These constants at the top of `js/ar.js` are estimates. Change them there if a phone needs it.

| Constant        | Value | Used for                                                        |
| --------------- | ----- | --------------------------------------------------------------- |
| `EYE_HEIGHT`    | 1.2 m | How far below the phone the floor path is drawn                 |
| `LONG_SIDE_FOV` | 67°   | The camera's field of view in camera AR, which cannot report it |

Neither affects the tape measure.
