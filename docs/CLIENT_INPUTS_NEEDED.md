# What is still open for the client

No client materials were supplied, so the developer wrote the content that was missing. It is complete and playable, but it has not been reviewed by the client. Review it, change what you want, and keep the checks passing (`npm test`, `npm run validate:content`, `npm run test:server`).

## Written by the developer, awaiting client review
| Content | Where | Flag |
|---|---|---|
| Seven question banks (12 or 13 questions each) | `src/data/content/questions/realm1.json` to `realm7.json` | `status: DEVELOPER_AUTHORED_PENDING_CLIENT_REVIEW` |
| 14 side tasks | `src/data/sidetasks.json` | same |
| Realm story text, NPC dialogue, clues, lesson slides | `src/data/realms/realm1.json` to `realm7.json` | |
| Seven lesson videos (silent slide videos with captions) | `public/videos/`, listed in `src/data/content/lessons.json` | `status: DEVELOPER_AUTHORED_SLIDE_VIDEOS...` |

When the client approves a file, change its `status` to `CLIENT_APPROVED`. To replace a video, put the new file in `public/videos/` and edit that lesson's `video` entry (`src`, `poster`, `captions`, `durationSec`). To regenerate the slide videos after editing lesson text: `python3 tools/make-lesson-videos.py` (needs Pillow and ffmpeg).

## Cannot be invented, so still needed from the client
1. **Requirements 8 and 17 to 20.** Their wording was never available. Paste each into the table below and check it against the game.
2. **Grade level and official competency codes.** `subject.json` has `gradeLevel: null` and each competency has `code: null`. These are the client's school standards, so they were left empty on purpose.
3. **A real narrated or filmed video**, if wanted instead of the slide videos.

| # | Requirement text (paste here) | Built? | Notes |
|---|---|---|---|
| 8 | | | |
| 17 | | | |
| 18 | | | |
| 19 | | | |
| 20 | | | |

## Then
Run the real build and device pass: `npm install && npm run build && npm run preview`, then `docs/TESTING_AND_EVIDENCE.md`.
