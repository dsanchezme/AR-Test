# Changelog

Dates are in Colombia time.

## 2026-12-26

- Walls: the app finds the edge at the dot in the camera picture, shows it as a blue line and marks the whole wall with one tap
- Redesigned the whole app around three screens: Measure, Compass and Settings
- Every camera tool has the same layout, and explains itself the first time and under Help
- Finished lengths and room plans are kept in a list of recent ones, where each can be deleted
- Leaving an unfinished room plan with the exit button asks first
- Joined the two ways of measuring by touching into one tool, and moved the phone size and its check to Settings
- The compass starts by itself once it has been allowed, and GPS stops while another screen is open
- Room plan: walls can be marked by the ceiling edge, or by a picture or furniture on them, when the floor edge is hidden

## 2026-12-25

- Added measuring on a wall, including plain ones, from two points on its base
- Added making the plan of a room, with wall lengths, area and perimeter, and saving it as a picture
- Camera measuring shows tenths of a centimetre and how each length was found, and asks for some movement first
- Added measuring with the camera: aim at each end of an object and tap, with no calibration
- Finished lengths stay fixed when the phone moves, and are marked if the phone loses its bearings
- Renamed the guided test to "Measure by touching with the phone"
- Fixed updates that could mix new and old files, which showed missing texts and a button that did nothing
- Redesigned the guided test as two short tests, with a picture, one instruction and a live status for each step
- Relaxed the angle at which the phone has to be held in the guided test
- Explained when the phone only shares an approximate location
- The guided test uses the corner of a table instead of a pencil, and can measure only an object

## 2026-12-24

- The whole app is now in English and Spanish, with a switch at the top
- Added a guided test in Spanish that checks the phone size and measures one object
- Corrected the size check, which now also tests the camera position
- Added a guided search for the main camera: cover one lens at a time until the phone vibrates
- The tape measure now starts from the side of the phone you choose, using the phone size you enter
- Added a tape measure to the AR view: tap at the start, move the phone, tap at the end
- Added usage, compatibility and troubleshooting guides, and described every shared function in the code
- Split the code into modules and added linting, unit tests, browser tests and automatic checks
- First version: position, compass, tilt, motion and the AR view
