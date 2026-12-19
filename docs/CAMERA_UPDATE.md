# Camera update

## What changed
- **Q and E** turn the camera in opposite directions (Q left, E right). Holding both cancels out. Turning is smoothed, and walking always follows the direction you can see on screen.
- **Zoom**: mouse wheel, the - and = keys (also numpad), pinch with two fingers on a touch screen, or the + and - buttons on the right edge of the touch controls. Range is 4.5 to 12 units, eased smoothly.
- **Obstruction handling**: when a building, wall, stall or tree is between the camera and Kit, the camera first rises to look down over it, and only then shortens. It never gets closer than 4.2 units, so there is no extreme close-up. A short hold stops it flickering when you pass along an edge.
- **Touch**: drag on the right side to turn, pinch to zoom, the arrow buttons for fine turning, the + and - buttons for zoom. Camera buttons hide while a dialogue is open.
- **Dialogue bug fixed**: `.hidden { display: none }` was overridden by `.dialogue { display: flex }`, so an empty dialogue panel stayed on screen. It now uses `!important`, and a test guards against the regression.

## Files
New: `src/world/CameraView.js`. Rewritten: `src/engine/CameraRig.js`. Edited: `src/engine/InputManager.js`, `src/screens/WorldRuntime.js`, `src/styles/main.css`, `tests/run.mjs`.

## Verified and not verified
Verified by `npm test`: Q and E direction logic, smooth rotation without overshoot, zoom limits, obstruction behaviour, minimum distance at every structure and angle in all seven realms (thousands of samples), no per-frame jumps while walking around buildings, and that the input, runtime and CSS are wired up.
Not verified (no browser available here): how it feels on screen, pinch and button behaviour on real phones and tablets, and the production build. Please test with the checklist in `docs/TESTING_AND_EVIDENCE.md`.
