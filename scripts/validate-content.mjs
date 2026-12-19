import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const content = join(root, 'src/data/content');
const { validateBank } = await import(pathToFileURL(join(root, 'src/edu/validate.js')).href);
const read = (path) => JSON.parse(readFileSync(join(content, path), 'utf8'));

const competencies = read('competencies.json').competencies;
const competencyIds = competencies.map((c) => c.id);
const problems = [];

readdirSync(join(content, 'questions'))
  .filter((file) => file.endsWith('.json'))
  .forEach((file) => {
    const bank = read(`questions/${file}`);
    validateBank(bank, competencyIds).forEach((error) => problems.push(`${file}: ${error}`));
    if (bank.status && /^(SAMPLE|DEVELOPER_AUTHORED)/.test(bank.status)) console.log(`NOTE ${file}: written by the developer, awaiting client review.`);
  });

const lessons = read('lessons.json').lessons;
lessons.forEach((lesson) => {
  if (!lesson.id || !lesson.title) problems.push(`lesson ${lesson.id}: missing id or title`);
  if (lesson.video && !lesson.video.src) problems.push(`lesson ${lesson.id}: video needs a src`);
  if (lesson.video && lesson.video.kind === 'file') {
    // A file video must exist in public/ (relative paths) so the built game can play it.
    const files = [lesson.video.src, lesson.video.poster, ...(lesson.video.captions || []).map((c) => c.src)].filter(Boolean);
    files.filter((f) => !/^https?:/.test(f)).forEach((f) => {
      if (!existsSync(new URL(`../public/${f}`, import.meta.url))) problems.push(`lesson ${lesson.id}: missing file public/${f}`);
    });
  }
  (lesson.competencyIds || []).forEach((id) => {
    if (!competencyIds.includes(id)) problems.push(`lesson ${lesson.id}: unknown competency ${id}`);
  });
});

if (problems.length) {
  console.log(problems.join('\n'));
  console.log(`\n${problems.length} content problem(s) found.`);
  process.exit(1);
}
console.log('Content files are valid.');
