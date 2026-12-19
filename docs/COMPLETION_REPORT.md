# Completion report (Checkpoint 08, release candidate)

## Verdict
Code complete as far as can be verified without a networked machine and real devices. **Not yet signed off for release**: the production build and on-device play-testing have not been done.

## Test results
| Check | Result |
|---|---|
| `npm test` (game logic, data, camera, saves, ending, CSS guards) | all pass |
| `npm run validate:content` | passes (realms 5-7 flagged as sample content) |
| `npm run test:server` (3 suites) | all pass |
| Import/export wiring, 88 files | 0 problems |
| `node --check` every JS/MJS file | no errors |
| esbuild bundle of whole app (Three.js stand-in) | compiles |
| Headless Chrome tour of menu screens, 4 viewport sizes | 0 errors, no overflow |
| Measured control layout, 103 viewport sizes | 0 overlaps |
| `vite build` | NOT RUN (no network) |
| Real browser play-through of 3D realms | NOT RUN (no Three.js) |
| Real phone / tablet touch test | NOT RUN |

## Fixes made since the baseline (all with tests or measurements)
1. Certificate: long names no longer run off the image.
2. Saves: an unreadable stored save is kept in a backup key instead of being lost.
3. Touch: zoom buttons moved into the turn-button row; Act button no longer touches that row on short screens.
4. Touch: a new pinch no longer inherits the previous pinch's distance (zoom lurch).
5. HUD: objective panel and top-right buttons no longer overlap on wide phones.

## Later fixes (Checkpoints 04 to 08)
- New pinch no longer inherits the old pinch distance.
- Empty dialogue line lists no longer crash.
- **Quiz fairness**: the correct answer was first about 36% (single-player) and about 92% (Knowledge Duel) of the time; both now shuffle properly, with tests.
- Seven captioned lesson videos added and checked in Chrome; missing video files now fail content validation.

## Client requirements
See `docs/REQUIREMENTS_STATUS.md`. Items 1-7 and 9-16 built (9 now has slide videos). Items 8 and 17-20 could not be checked because their text was not supplied.

## Deployment
GitHub Pages: `.github/workflows/deploy.yml` runs `npm install`, `npm test`, `npm run build`, then publishes `dist` (relative base, works under a repo sub-path). Render: `render.yaml` (paid plan plus disk). Details in `docs/DEPLOYMENT.md`.
Before release: run `npm install && npm run build && npm run preview`, then follow `docs/TESTING_AND_EVIDENCE.md` on a phone, a tablet and a desktop.

## Known limitations
- Question banks, realm story text, side tasks and the slide videos were written by the developer and are awaiting client review. The videos are silent.
- 3D visuals, camera feel, audio and performance on low-end devices are unverified.
- Requirements 8 and 17-20 unchecked.
