# HANDOVER — THE UNBOUND FOLIO

Last updated: Checkpoint 09 (2026-12-19). Bug-fix release on top of Checkpoint 08. Release candidate: everything checkable without Three.js, a network or a real device has been checked.

## 1. What this project actually is (verified from the uploaded source)
- **Stack:** Vite 6 + **Three.js 0.170** (3D voxel). *Not* Phaser. Plain JavaScript (ES modules), Node >= 20.
- **Size:** ~8,800 lines in `src/`, 165 files. Optional Node server in `server/` (saves, duels, teacher dashboard, static hosting for Render).
- **Deployment:** GitHub Pages via `.github/workflows/deploy.yml` (npm install, npm test, npm run build, upload `dist`). `vite.config.js` uses `base: './'` so it works under a repo sub-path. Also `render.yaml` for Render.
- **Entry:** `index.html` -> `src/main.js` -> `src/app/App.js`. Screens in `src/screens/`, 3D engine in `src/engine/`, world logic in `src/world/`, data in `src/data/` (7 realm JSONs, 8 maps incl. nexus, question banks per realm).
- **Camera files:** `src/engine/CameraRig.js`, `src/world/CameraView.js`, `src/engine/InputManager.js`, `src/screens/WorldRuntime.js`. Min camera distance 4.2, zoom range 4.5-12.

## 2. Which archive is which (re-verified at handover)
- `unbound-folio-3d.zip` (4 Dec) = the **oldest** snapshot, before the camera update. It differs from the baseline in exactly 6 files: CameraRig.js, InputManager.js, WorldRuntime.js, main.css, tests/run.mjs, plus the new CameraView.js and docs/CAMERA_UPDATE.md. Superseded; keep only as history.
- `UnboundFolio_Baseline_Original.zip` (folder `unbound-folio-3d-v2`) = the baseline with the camera update merged.
- `UnboundFolio_Checkpoint_01.zip` (folder `UnboundFolio`) = the baseline, byte-identical, plus this HANDOVER.md. **This is the working copy to continue from.**

## 2a. Earlier uploads (from the first session)
- `unbound-folio-3d-v2.zip` = full project. 
- `camera-update-changed-files.zip` = 7 files. **All 7 are byte-identical to the files already in the full project**, so the camera update is already merged. Nothing to apply.

## 3. Verified in this session
- `npm test` (tests/run.mjs): **all checks pass** (including 7 camera checks).
- `npm run validate:content`: passes. Notes: realm6.json and realm7.json are marked "sample content, replace with client materials".
- `npm run test:server`: all three server suites pass.
- `node --check` on every .js/.mjs file: no syntax errors.

## 4. NOT verified (environment limits)
- **Production build (`vite build`)**: no network here, so `vite` and `three` cannot be installed. Must be run where `npm install` works (CI will do this).
- **No browser run**: nothing has been visually checked (camera feel, dialogue visibility, mobile joystick/pinch, tablet layout).
- Requirements #8 and #17-20 from the original client list are unknown (see docs/REQUIREMENTS_STATUS.md).

## 5. Differences from the handover brief
The brief mentions Phaser 3 and a "Scriptorium Nexus" with 2D maps; the code is Three.js with a Nexus map (`nexus.json`, `NexusWorld.js`). The code is authoritative.

## 6. Known gaps / placeholders
- Video lesson files and some realm content are placeholders awaiting client material.
- Visual and mobile testing outstanding.

## 7. Next development tasks (in order)
1. Static review of save compatibility (`SaveSystem.js` migrations) and App/screen wiring for runtime errors that unit tests cannot see.
2. Review camera collision against every realm map data (already unit-tested) for edge cases such as towers/alcoves.
3. Review touch controls layout (`main.css`, `InputManager.js`) so joystick/buttons do not cover dialogue or action buttons.
4. Review realm quest/puzzle flow, scoring thresholds, endings and certificate code paths.
5. Add tests for any fix; update docs; produce next checkpoint.

## 7a. How to run
- `npm install`, then `npm run dev` (game), `npm test`, `npm run validate:content`, `npm run test:server`, `npm run build`.
- Re-run at handover: `npm test`, `validate:content` and the server suites all pass. Build and browser checks are still not done.

## 7b. Checkpoint 02 review results
Reviewed statically: import/export wiring of all 88 src files (0 problems, script logic now also in the test suite via the build safety net), App/screen routing, SaveSystem, realm result flow, ending ceremony and gating, certificate and portfolio export, touch layout.
Findings and fixes:
1. **Certificate name overflow**: names up to 120 characters ran off the PNG. Name now shrinks to fit (`fitFontSize`). Portfolio HTML escaping confirmed safe. Test added.
2. **Corrupt save backup**: if only the IndexedDB copy was unreadable, the backup key was written empty. It now keeps the unreadable copy. Test added.
3. **Touch zoom buttons overlapped the turn buttons on phones** shorter than about 400 px in landscape (for example 390 px tall). Zoom buttons now sit in the same row as the turn buttons, to their left.
Checked and fine: realm 7 requires realms 1-6, so the ending cannot be reached with partial accuracy data; save versions 1 and 2 both load; portal gating and revisit buttons.
Still open: nothing here has run in a browser. Next person should follow `docs/TESTING_AND_EVIDENCE.md` on a real phone, tablet and desktop, and run `npm install && npm run build`.

## 7c. Checkpoint 03: browser checks done without Three.js
A real headless Chrome was available. Three.js and Vite were not, so the app was bundled with esbuild and `three` replaced by a stand-in.
- **Bundle compiles**: every import and JSON file in `src/` bundles (554 KB with the stand-in).
- **Menu screens run in Chrome with zero errors** at 844x390, 1024x768, 390x844 and 768x1024: splash, menu, Practice Hall, Knowledge Duel, Progress, Settings, Credits. No horizontal overflow.
- **Touch and HUD layout measured with the real CSS** at 103 viewport sizes (568-1024 wide, 300-768 tall). Found and fixed: Act button touching the turn and zoom buttons on screens 480 px tall or less; HUD buttons overlapping the objective panel. Now 0 overlaps. Guard: `tests/run.mjs` (CSS rules) and `npm run test:layout` (needs a build and playwright-core, skips cleanly otherwise).
- **Not testable this way**: anything that draws with Three.js (realms, Nexus, avatar editor preview, intro scene) because the stand-in draws nothing. The Wardrobe screen threw inside the stand-in only, not in the game code.

## 7d. Checkpoint 04: input review
Reviewed `InputManager.js` (keyboard, mouse, touch stick, look, pinch, wheel). One real flaw: a pinch's distance was kept after the fingers lifted, so the next pinch could make the zoom lurch. Fixed in `pointerUp`; the new test fails on the old code and passes on the fix. (An earlier suspicion of a camera-spin after a pinch was checked and was not a bug.) Everything else in that file looked correct on reading, but touch has still never been tried on a real device.

## 7e. Checkpoint 05: runtime and dialogue review
Read `WorldRuntime.js` and `Dialogue.js` end to end. The runtime loop, hint arrow, interaction and disposal logic looked correct. Added a guard so an empty or missing line list in content data finishes at once instead of crashing the dialogue (no current data triggers it; protects future content edits). Test added.

## 7f. Checkpoint 06: server and teacher dashboard review (no code changes)
Checked: dashboard inserts student text only with `textContent` (no HTML injection); teacher password compared with `timingSafeEqual` and rate-limited; CSV export neutralises spreadsheet formulas (tested); player tokens are stored hashed. No problems found. Not tested: behaviour behind a real Render proxy and the persistent disk.

## 7g. Checkpoint 07
Added `docs/CLIENT_INPUTS_NEEDED.md`: exact list of what the client must supply (requirement text 8 and 17-20, videos, question banks, realm 5-7 text, side tasks) and which file each goes in. Documentation only.

## 7h. Checkpoint 08: made the missing content, found a quiz-fairness bug
No client materials exist, so the missing content was written by the developer (see `docs/CLIENT_INPUTS_NEEDED.md`).
- **Lesson videos (requirement 9)**: seven captioned 2:30 slide videos built from the lesson text and an authored recap, in `public/videos/` (mp4, poster, vtt), wired into `lessons.json`. `tools/make-lesson-videos.py` regenerates them. Verified in headless Chrome: loads, duration 150 s, 6 caption cues. `validate-content` now fails if a video, poster or caption file is missing.
- **Quiz fairness bug (real)**: 34 of 37 multiple-choice questions store the correct answer first. Single-player shuffled with a biased sort (correct answer first 36% of the time, last 31%), and the Knowledge Duel server sent options in stored order, so the first button was right about 92% of the time. Fixed: single-player uses the Fisher-Yates `shuffled`; the duel server shuffles each question's options and remaps the answer (`shuffleOptions` in `server/duel.js`). Tests added for both; the duel test now answers by option text.
- Content status flags renamed to `DEVELOPER_AUTHORED_PENDING_CLIENT_REVIEW`.
- Still not verifiable here: the real Vite build and play in a browser with Three.js.

## 7i. Checkpoint 09: CI fixes (Node 20)
GitHub Actions runs Node 20, which has no global `navigator` (Node 21+ does), so two tests failed there that passed on newer Node.
- **Touch input**: `src/engine/InputManager.js` read `navigator` unguarded. Now guarded (`hasNavigator()`), and a second finger starts a fresh pinch distance in `pointerDown` (lifting fingers already cleared it in `pointerUp`). `Certificate.js` and `offlineVideo.js` navigator reads guarded too.
- **Certificate**: `fitFontSize` is exported from `src/ending/Certificate.js` and passes here. The portfolio export now also escapes the numeric accuracy values (a hand-edited save could inject markup through them); new test added.
- Verified with `node --no-experimental-global-navigator tests/run.mjs` (emulates Node 20) as well as normal Node 22: all checks pass. `vite build` could not be run here (no network).

## 8. Change log
- Checkpoint 01: baseline copied, inspected, tested. No source changes. HANDOVER.md added.
- Handover: three archives compared, tests re-run (all pass), HANDOVER.md updated, package zipped. No source changes.
- Checkpoint 02: certificate name fit, corrupt-save backup, zoom button layout; 2 new tests; all suites pass.
- Checkpoint 03: esbuild bundle check, Chrome screen tour, measured layout at 103 viewports; HUD panel and rotate/zoom row fixes; scripts/layout-check.mjs; completion report added.
- Checkpoint 04: pinch-distance reset on finger lift (src/engine/InputManager.js), one new test.
- Checkpoint 05: Dialogue.show guard for empty line lists, one new test.
- Checkpoint 06: server and dashboard security review, documentation only.
- Checkpoint 07: docs/CLIENT_INPUTS_NEEDED.md added.
- Checkpoint 08: lesson videos, quiz shuffle fixes (single-player and duel server), content flags, CLIENT_INPUTS_NEEDED rewrite, validator checks video files.
- Checkpoint 09: navigator-safe input and fresh pinch on touch; portfolio numeric escaping; test added.
