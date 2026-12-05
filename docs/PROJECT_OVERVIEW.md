# The Unbound Folio: Chronicles of the Bard's Realm

**Classification:** Web-Based Educational Game with Game-Based Learning and Gamification Features. Technically it is a Progressive Web Application (PWA) with offline-capable single-player functionality. It is not a native Android or iOS app.

## What it is
A 3D voxel fantasy RPG set in 1623 London. The player is Kit Arden, an apprentice scribe, who restores seven corrupted Shakespearean realms by exploring, studying lessons, and completing challenges. The learning focus comes from the project story document: how composers use character, setting, plot, conflict, and dialogue to develop theme and enhance impact (Creative Composition 2).

## Feature summary
- Player profile: name, optional pronouns, inclusive avatar (every style available to everyone), editable later in the Wardrobe.
- Seven realms plus the Scriptorium Nexus hub, each with its own map, NPCs, clues, lesson, challenge, reflection log, and Theme Shard.
- Educational activity system: multiple choice, true/false, identification, matching, short answer, timed quizzes, a difficulty-ramped Knowledge Challenge, explanations, scores, stars, and per-competency tracking.
- Question bank and lessons in JSON so the client can add content without changing code.
- Video lessons with resume, captions, materials, and optional offline caching of local videos.
- XP, coins, levels, achievements, daily streak, unlockable avatar items, and a coin shop.
- Reliable saving: IndexedDB with a localStorage mirror, automatic saves, manual save, export and import.
- Offline play after the first visit (PWA, service worker).
- Optional online features that need a server: cloud saves, Knowledge Duel (private rooms, quick match), leaderboard.
- Procedurally generated music, ambience, and sound effects; text-to-speech character voices; separate music and effects volume plus mute.
- Accessibility: text size, high contrast, reduced motion, keyboard and touch input, screen-reader labels, non-color cues.
- Responsive layouts and touch controls for phones, tablets, and desktops.

## Seven realms
| Realm | Learning focus |
|---|---|
| 1 Stratford-upon-Avon | Setting and atmosphere |
| 2 Capulet's Orchard | Dialogue and subtext |
| 3 The Blasted Heath | Character and internal conflict |
| 4 Rialto and Courtroom of Venice | External conflict and persuasion |
| 5 Forest of Arden | Plot structure and subplots |
| 6 Elsinore Castle | Intertextuality and theme |
| 7 The Globe Theatre | Holistic synthesis |

Each realm follows one loop: explore, gather six clues, talk to NPCs, read the Muse's Scroll (lesson, optional video, lesson check), complete the realm challenge, write a Creative Reflection Log, collect the Theme Shard. The next realm unlocks on completion (an optional minimum accuracy can be set in `src/data/content/scoring.json`). The final ending uses the average analytical accuracy: 80% or more gives the Master Composer ending with a downloadable certificate.

## Important honesty notes
- The 42 sample questions, lesson notes, and competency descriptions are **placeholders** written from the story document. Replace them with the client's materials.
- Official competency codes and grade level are intentionally empty (`null`).
- Online features need the server in `server/`. GitHub Pages alone cannot provide them.
- See `docs/TESTING_AND_EVIDENCE.md` for exactly what has and has not been verified.
