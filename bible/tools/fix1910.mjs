// Realigns the few 1910 chapters whose verse numbering differs from the app's (KJV numbering), then checks every
// verse's content against the app's IRV text and lists verses that look shifted.
// Usage: node fix1910.mjs <app malayalamScriptures.ts>
import fs from 'fs';
const appTs = process.argv[2];
const load = b => JSON.parse(fs.readFileSync(`out1910/${b}.json`, 'utf8'));
const save = (b, j) => fs.writeFileSync(`out1910/${b}.json`, JSON.stringify(j));
const log = [];

function split(b, c, v, at, nextC, nextV) {          // move the text after `at` in c:v to nextC:nextV
  const j = load(b); const t = j.chapters[c][v]; const i = t.indexOf(at);
  if (i < 0) throw new Error(`split point not found in ${b} ${c}:${v}`);
  const head = t.slice(0, i + at.length).trim(), tail = t.slice(i + at.length).trim();
  if (nextC === c) { j.chapters[c][v] = head; j.chapters[c][nextV] = tail; }
  else { j.chapters[c][v] = tail; j.chapters[nextC][nextV] = head; }   // head belongs to the previous chapter
  save(b, j); log.push(`${b} ${c}:${v} split`);
}
function shift(b, c, missing) {                     // the file skipped verse `missing`; move later verses up one
  const j = load(b); const ch = j.chapters[c];
  const nums = Object.keys(ch).map(Number).filter(n => n >= missing).sort((a, x) => x - a);
  for (const n of nums) ch[n + 1] = ch[n];
  delete ch[missing];
  save(b, j); log.push(`${b} ${c}: verses from ${missing} renumbered, ${missing} left out (as in the 1910)`);
}
function join(b, c, v, extra) {                     // fold verse `extra` into v
  const j = load(b); const ch = j.chapters[c];
  ch[v] = `${ch[v]} ${ch[extra]}`.trim(); delete ch[extra];
  save(b, j); log.push(`${b} ${c}:${extra} joined to ${v}`);
}

// Exodus 7:25 is printed at the start of 8:1 (Hebrew-style)
split('exo', 8, 1, 'ഏഴു ദിവസം കഴിഞ്ഞപ്പോൾ', 7, 25);
split('1sa', 30, 30, 'ഹെബ്രോനിലുള്ളവർക്കും', 30, 31);
split('2sa', 17, 28, 'അമരക്ക,', 17, 29);
shift('act', 15, 34);
shift('act', 28, 29);
shift('rom', 16, 24);
join('1ti', 6, 21, 22);
join('3jn', 1, 14, 15);

// content check: share of each 1910 verse's words (roots, first 4 letters) found in the IRV verse
const app = {};
for (const m of fs.readFileSync(appTs, 'utf8').matchAll(/bookId: '(\w+)', chapter: (\d+), verse: (\d+),\s*textMl: '((?:[^'\\]|\\.)*)'/g))
  app[`${m[1]} ${m[2]}:${m[3]}`] = m[4];
const alias = { sng: 'son', jas: 'jam', '1jn': '1jo', '2jn': '2jo', '3jn': '3jo' };
const stems = s => s.replace(/[^ഀ-ൿ\s]/g, ' ').split(/\s+/).filter(w => w.length > 1).map(w => w.slice(0, 4));
const low = [];
let checked = 0;
for (const f of fs.readdirSync('out1910')) {
  const j = JSON.parse(fs.readFileSync(`out1910/${f}`, 'utf8')); const b = j.bookId;
  for (const [c, vs] of Object.entries(j.chapters)) for (const [v, t] of Object.entries(vs)) {
    const irv = app[`${alias[b] || b} ${c}:${v}`]; if (!irv || !t) continue;
    const a = stems(t), s = new Set(stems(irv)); if (a.length < 4) continue;
    checked++;
    const score = a.filter(w => s.has(w)).length / a.length;
    if (score < 0.25) low.push(`${b} ${c}:${v} (${score.toFixed(2)})`);
  }
}
console.log(log.join('\n'));
console.log(`content check: ${checked} verses compared, ${low.length} look different:`);
console.log(low.slice(0, 60).join('\n'));
