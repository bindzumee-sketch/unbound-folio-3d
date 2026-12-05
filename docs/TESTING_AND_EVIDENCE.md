# Testing, verification status, and evidence

## Verification status (honest)
**Verified by automated tests (`npm test`, runs in Node, 100+ checks):** syntax and import integrity for every module; map walkability and reachability for all seven realms and the Nexus; collision rules; save, load, migration, corruption recovery, export and import; rewards, levels, streaks, achievements, shop; grading for every question type; question-bank validity; difficulty ramp; progress and competency tracking; unlock rules; cloud merge; sync codes; contrast ratios (WCAG AA) for key color pairs; PWA manifest, icons, and service-worker injection; the server end to end with two simulated players.

**Not verified (could not be run in the build environment, which had no browser and no network to install Vite or Three.js):** how anything looks or feels in a browser; touch controls on real devices; audio output and text-to-speech voices; the Vite production build (`npm run build`); service-worker install and offline behavior in a real browser; IndexedDB in a real browser; fullscreen and PWA installation on iOS and Android; multiplayer through real browsers. Treat these as untested until you run the checklist below.

## Test checklist
Desktop (Windows or macOS, Chrome and one other browser):
- [ ] `npm install`, `npm run dev`, `npm test`, `npm run build`, `npm run preview` all succeed; no console errors.
- [ ] Splash: sound and silent start both work. Menu items all navigate.
- [ ] New Game: name validation, pronouns, avatar items, begin journey; intro plays.
- [ ] Nexus: portals locked and open states; Wardrobe, Practice Hall, Archive, Quill.
- [ ] Each realm 1 to 7: briefing, clues, lesson (and video if present), lesson check, challenge briefing and play, result card, reflection, shard, next realm unlock. Realm 7 ending (both Master and Apprentice paths) and certificate download.
- [ ] Practice Hall: Standard, Timed, Knowledge Challenge; all five question types.
- [ ] XP, coins, level-up, achievements, shop purchase, equip, wardrobe persistence.
- [ ] Refresh and close the tab mid-realm: progress is kept. Continue returns to the right place.
- [ ] Settings: volumes, mute, voice, text size, high contrast, reduced motion, export and import, delete.

Mobile and tablet (Android phone, iPhone, iPad, Android tablet; portrait and landscape):
- [ ] Floating stick, camera drag, Act and rotate buttons work; no page zoom, scroll, or pull-to-refresh.
- [ ] Controls do not cover dialogue; HUD readable; menus, quizzes, avatar editor, lessons usable with one hand.
- [ ] Safe areas (notch, home indicator) respected. Rotate suggestion appears on phone portrait.
- [ ] Voice and sound start only after the splash tap. Performance acceptable on a low-end phone.

Offline:
- [ ] Load the deployed game online once, then enable airplane mode: reload, play, save, quiz, reopen.
- [ ] Online-only screens (Duel) explain clearly. Reconnect: no duplicate data.

Online (requires the server):
- [ ] Settings shows connected. Cloud save on, sync, link a second device with a sync code.
- [ ] Private room with a friend; quick match; answer timing; results; rematch; leaderboard.

Accessibility: [ ] keyboard-only navigation; [ ] screen reader names for buttons and dialogs; [ ] 130% text; [ ] high contrast; [ ] color-blind check (feedback uses symbols).

## Evidence to capture (do not fabricate)
Screenshots: splash; menu; profile creation; avatar editor with a locked item; Nexus with locked and open portals; each realm's world; a realm briefing; lesson with video or placeholder; lesson check; each challenge; result card; progress screen; achievements; wardrobe; settings; offline page; duel lobby and in-match (if server); certificate.
Screen recordings (no face needed): hands on keyboard and mouse with the editor and browser on screen; phone controls tested with a second device filming the screen; completing a quiz; saving, refreshing, and continuing; airplane-mode launch; a duel between two devices; `npm test` output; `npm run build` output.
Keep dates and device models in a notes file. Record failures too, with the fix.
