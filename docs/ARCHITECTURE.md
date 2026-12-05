# Architecture

Plain JavaScript (ES modules), Vite, Three.js. No other runtime dependencies. UI screens are DOM, the world is WebGL.

```
index.html, public/        manifest, service worker template, icons, offline page, config.json
src/main.js                boot, global click sound, gesture guards
src/app/App.js             screen router, settings application, transitions
src/screens/               Splash, Menu, Creator, Wardrobe, Practice, Progress, Duel, Settings, Credits,
                           Intro, Nexus, Game (realm), Ending, WorldRuntime (shared 3D loop)
src/engine/                Three.js: RenderHost, BoxBatch (voxel meshes), VoxelCharacter, RealmWorld,
                           NexusWorld, CameraRig, InputManager (keyboard, floating stick, camera drag)
src/quest/RealmQuest.js    realm flow, independent of rendering
src/minigames/             six realm challenges and the final boss
src/edu/                   grading, validation, question bank, ActivityRunner, LessonPlayer, progress, offline video
src/core/                  SaveSystem (IndexedDB + mirror), Economy, Rewards, Appearance, Profile, settings, progression
src/online/                config, identity, Api, Connectivity, CloudSync, merge, DuelClient
src/audio/                 AudioEngine (Web Audio, procedural), Voice (speech synthesis)
src/ui/                    HUD, dialogue, modals, avatar editor, progress view, toasts
src/data/                  realms, maps, items, achievements, content/ (subject, competencies, lessons, scoring, questions)
server/                    optional Node backend (no dependencies)
tools/, scripts/, tests/   build helper, content validator, automated tests
```

Design rules: pure logic (grading, rewards, merging, progression, collision, map grids) has no DOM or Three.js dependency so it is unit tested in Node. The save layer keeps a synchronous in-memory cache with write-behind persistence so game code stays simple. Rewards are idempotent: `claimed` keys give once-only rewards and `bests` give only the improvement over the previous best, so repeating an activity cannot farm XP.
