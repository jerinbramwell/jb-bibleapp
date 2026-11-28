// Builds one JSON file per book from the Sathyavedapusthakam 1910 USFM (eBible mal2015) and checks the
// chapter/verse numbering against the app's (IRV) text.
// Usage: node build1910.mjs <usfm dir> <app malayalamScriptures.ts> <out dir>
import fs from 'fs';
const [dir, appTs, outDir] = process.argv.slice(2);
const ids = { GEN: 'gen', EXO: 'exo', LEV: 'lev', NUM: 'num', DEU: 'deu', JOS: 'jos', JDG: 'jdg', RUT: 'rut', '1SA': '1sa', '2SA': '2sa',
  '1KI': '1ki', '2KI': '2ki', '1CH': '1ch', '2CH': '2ch', EZR: 'ezr', NEH: 'neh', EST: 'est', JOB: 'job', PSA: 'psa', PRO: 'pro',
  ECC: 'ecc', SNG: 'sng', ISA: 'isa', JER: 'jer', LAM: 'lam', EZK: 'ezk', DAN: 'dan', HOS: 'hos', JOL: 'jol', AMO: 'amo', OBA: 'oba',
  JON: 'jon', MIC: 'mic', NAM: 'nah', HAB: 'hab', ZEP: 'zep', HAG: 'hag', ZEC: 'zec', MAL: 'mal', MAT: 'mat', MRK: 'mar', LUK: 'luk',
  JHN: 'joh', ACT: 'act', ROM: 'rom', '1CO': '1co', '2CO': '2co', GAL: 'gal', EPH: 'eph', PHP: 'php', COL: 'col', '1TH': '1th',
  '2TH': '2th', '1TI': '1ti', '2TI': '2ti', TIT: 'tit', PHM: 'phm', HEB: 'heb', JAS: 'jas', '1PE': '1pe', '2PE': '2pe', '1JN': '1jn',
  '2JN': '2jn', '3JN': '3jn', JUD: 'jud', REV: 'rev' };

const clean = s => s.replace(/\\fig .*?\\fig\*/g, '').replace(/\\f .*?\\f\*/g, '').replace(/\\x .*?\\x\*/g, '').replace(/\*/g, '')
  .replace(/\\\+?w ([^|\\]*)\|[^\\]*\\\+?w\*/g, '$1')
  .replace(/\\\+?[a-z]+\d* /g, '').replace(/\\\+?[a-z]+\d*\*/g, '').replace(/\\[a-z]+\d*/g, '')
  .replace(/\s+/g, ' ').trim();

// app verses: "book-chapter" -> [verse numbers]
const app = {};
for (const m of fs.readFileSync(appTs, 'utf8').matchAll(/bookId: '(\w+)', chapter: (\d+), verse: (\d+),/g))
  (app[`${m[1]}-${m[2]}`] ??= []).push(+m[3]);

fs.mkdirSync(outDir, { recursive: true });
const report = [];
let totalVerses = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.usfm'))) {
  const text = fs.readFileSync(`${dir}/${f}`, 'utf8');
  const usfmId = (text.match(/^\\id (\w+)/m) || [])[1];
  const id = ids[usfmId];
  if (!id) { report.push(`skip ${f} (${usfmId})`); continue; }
  const chapters = {};
  let ch = 0, cur = null;
  for (const line of text.split(/\r?\n/)) {
    const c = line.match(/^\\c (\d+)/);
    if (c) { ch = +c[1]; chapters[ch] = {}; cur = null; continue; }
    if (!ch) continue;
    // a line may hold several verses: split on \v markers
    const parts = line.split(/(?=\\v \d)/);
    for (const part of parts) {
      const v = part.match(/^\\v (\d+)(?:-(\d+))?\S*\s?(.*)/);
      if (v) {
        cur = +v[1];
        chapters[ch][cur] = clean(v[3]);
        if (v[2]) for (let k = cur + 1; k <= +v[2]; k++) chapters[ch][k] = '';   // bridged verses (kept empty, noted below)
      } else if (cur && /^\\(q\d?|p|m|pi\d?|li\d?|nb|pc|qc|qr|b)\b/.test(part)) {
        const t = clean(part);
        if (t) chapters[ch][cur] = (chapters[ch][cur] + ' ' + t).trim();
      }
    }
  }
  // compare numbering with the app
  for (const [c, verses] of Object.entries(chapters)) {
    const appVs = app[`${id}-${c}`];
    const ours = Object.keys(verses).map(Number);
    totalVerses += ours.length;
    if (!appVs) { report.push(`${id} ${c}: chapter not in app`); continue; }
    const missing = appVs.filter(v => !(v in verses)), extra = ours.filter(v => !appVs.includes(v));
    const empty = ours.filter(v => !verses[v]);
    if (missing.length || extra.length || empty.length)
      report.push(`${id} ${c}: app-only ${missing.join(',') || '-'} | 1910-only ${extra.join(',') || '-'} | empty ${empty.join(',') || '-'}`);
  }
  fs.writeFileSync(`${outDir}/${id}.json`, JSON.stringify({ bookId: id, version: 'Sathyavedapusthakam 1910', chapters }));
}
console.log('books:', fs.readdirSync(outDir).length, '| verses:', totalVerses, '| app chapters:', Object.keys(app).length);
console.log(report.length ? report.join('\n') : 'all chapters line up');
