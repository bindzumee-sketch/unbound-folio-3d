# Educational system and content guide

## Activity system
`src/edu/ActivityRunner.js` runs any list of questions and provides: instructions with the learning objective, optional per-question timers, immediate feedback with a check, cross, or partial symbol (never color alone), explanations, a summary with score, stars, pass or retry, per-competency breakdown, and an answer review. Results feed `Economy` (XP, coins, achievements) and `edu/progress.js` (attempts, best, per-competency totals).

Question types: `mcq`, `tf`, `id` (accepted answers, normalized), `match` (partial credit), `short` (keyword groups, partial credit). Difficulty 1 to 3. Modes in the Practice Hall: Standard, Timed, Knowledge Challenge (difficulty rises as you go).

The realm challenges (writing rounds, Dialogue Duel, character sort, courtroom, timeline, Mousetrap, final boss) are interactive mini-games that each show a briefing (objective, steps, scoring), then a result card.

## Adding questions (no code changes)
Edit `src/data/content/questions/realmN.json`:
```json
{ "id": "r1-q7", "realmId": 1, "competencyId": "comp-setting", "type": "mcq", "difficulty": 2,
  "tags": ["lessonCheck"], "prompt": "...", "options": ["A","B","C"], "answer": 1, "explanation": "..." }
```
Other types: `tf` (`answer`: true or false), `id` (`accepted`: [..]), `match` (`pairs`: [{left,right}]), `short` (`keywords`: [[synonyms],[synonyms]], `sampleAnswer`). Questions tagged `lessonCheck` appear after that realm's lesson. Then run `npm run validate:content`.

## Lessons and videos
`src/data/content/lessons.json` has one entry per realm: title, description, objective, `video`, `resources`, `check`. Example video:
```json
"video": { "kind": "file", "src": "videos/realm1.mp4", "poster": "videos/realm1.jpg",
           "captions": [{"label":"English","lang":"en","src":"videos/realm1.vtt"}] }
```
`kind` can be `file` or `url` (HTML5 video with play, pause, volume, fullscreen, progress, and resume), or `embed` (an iframe; the learner confirms completion). Put local files in `public/videos/`. They are not cached automatically. Learners can tap "Save video for offline use" for same-origin files; the app checks free storage first. Only use videos the client owns or is licensed to use.

Lesson notes (slides) stay in `src/data/realms/realmN.json` under `lesson.slides`. Resources are links of any type: `{ "title": "Handout", "type": "pdf", "url": "..." }`.

## Subject, competencies, scoring
- `subject.json`: subject name, grade level (currently `null`).
- `competencies.json`: one placeholder competency per realm with `code: null`.
- `scoring.json`: XP and coin amounts, pass marks, star thresholds, duel settings, and `unlock.minAccuracy`.
- `items.json`, `achievements.json`: avatar items (free, level, realm, achievement, or coin unlocks) and achievements.

## Content still needed from the client
1. Official subject name, grade or year level, and competency codes and wording.
2. Final learning objectives per realm.
3. Lesson discussions, reading materials, PDFs or presentations.
4. Video files or approved links (with captions if possible).
5. Assessment questions, correct answers, explanations, difficulty ratings, and scoring criteria.
6. Decision on unlock rules (completion only, or a minimum accuracy).
7. Approved audio assets if the client wants recorded music or voices instead of the generated ones.
8. A server host and address if multiplayer and cloud saves are wanted.
