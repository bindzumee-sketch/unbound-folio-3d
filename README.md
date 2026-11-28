# The Unbound Folio: Chronicles of the Bard's Realm (3D)

Browser-based educational RPG built with Three.js and Vite. This is the 3D rebuild; the 2D Phaser version lives in the separate `unbound-folio` folder.

## Run

Requires Node 20 or newer.

    npm install
    npm run dev
    npm test

## Controls

WASD or arrow keys to move. Q and R, or drag the mouse or screen, to rotate the camera. E, Space, or Enter to interact. J for the journal.
On touch screens use the on-screen stick and Act button.

## Structure

- `src/engine`: Three.js rendering (voxel box batching, characters, camera, input, Stratford world)
- `src/screens`: menu, settings, credits, character creator, intro, game
- `src/quest`: Realm 1 quest logic, independent of rendering
- `src/ui`: DOM interface (dialogue, HUD, modals, overlays)
- `src/core`: save system, settings, scoring, constants
- `src/world`: pure map grid and collision logic (unit tested)
- `src/data`: JSON content (realms, map, character options, credits)

## Status

Playable: main menu, 3D character creator, 3D print shop intro, and Realm 1 (Stratford-upon-Avon) with the full quest: sensory notes, Muse's Scroll lesson, writing rounds, reflection log, and Theme Shard.
All models are blocky placeholders built from code. The Scriptorium Nexus hub is not built yet.

## Adding the lesson video

Set `lesson.videoUrl` in `src/data/realms/realm1.json` to a video file URL. When empty, the slide lesson is shown instead.

## Hosting on GitHub Pages

1. Push the project to a GitHub repository (branch `main`).
2. In the repository, open Settings, then Pages, and set Source to GitHub Actions.
3. Each push builds and deploys the game.

## Known limits

The camera can pass through buildings. Models face one way and use simple swing animation.
