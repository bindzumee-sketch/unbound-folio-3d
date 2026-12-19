# Requirements status

The full text of the client's 20 requirements was not available when this was written, only the parts recalled in the build conversation. This table covers every item that was known. Items marked "untested visually" were built and unit-tested but never opened in a browser.

| # | Requirement | Status |
|---|-------------|--------|
| 1 | Intro with Skip, featuring Kit, the Unmaking and the Censor | Built: cinematic print-shop intro with Skip button (untested visually). The Unmaking now has its own narration beat. |
| 2 | First, middle and last name | Built: three fields plus "I have no middle name", validated; in game only the first name shows. |
| 3 | Boy / girl Kit | Built in the avatar editor (body form, with separate style sets). |
| 4 | Side tasks per realm | Built as a Side Tasks board (HUD button) with 2 challenges per realm, 14 in total, each unlocking wardrobe items. Content is sample material. |
| 5 | Forest visibility | Built: the follow camera pulls in before a tree, wall or building blocks the view (unit-tested; untested visually). |
| 6 | Q and E rotate the camera | Built; interact is Space, Enter or F. |
| 7 | Five senses in Realm 1 | Built: touch and taste clues and questions added. |
| 9 | Video lessons | Done. Seven captioned 2.5-minute slide videos in `public/videos/` (made by `tools/make-lesson-videos.py` from the lesson text), wired into `lessons.json` with posters and captions; the player has resume and offline support. They are silent slide videos: a recorded or narrated video can replace any of them by editing its `video` entry. |
| 10 | Teacher approval | Built: registration request, pending/approved/rejected/revoked states, approval screen, server-side gate. |
| 11 | Data Center | Built: teacher dashboard at /teacher with per-student and per-question statistics, filters, CSV export. The game uploads answers, activity results, side tasks and realm completions. |
| 12 | Save Progress | "Save Progress Now" in the pause menu; progress also saves at every step. |
| 13-15 | Ending flow | Built: Globe Theatre ceremony, fireworks for the Master Composer ending, certificate with the full name, revisit-weakest-realm buttons, mastery threshold set by the teacher (50 to 100, default 80). |
| 16 | Smart auto-hiding dialogue | Built and tested. |
| 8, 17-20 | Not recalled | Need the original text to check. |

Without a configured server (`config.json` empty) the game runs as a free, offline classroom copy: no approval screen and no uploads.
