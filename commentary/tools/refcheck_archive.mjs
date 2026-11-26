// Compares every Bible reference in our English with an archived StudyLight copy of the same chapters.
// Usage: node tools/refcheck_archive.mjs <bookId>=<folder with sl-<n>.html files> ...
// Lists references we have that StudyLight does not, with any StudyLight reference using the same numbers
// (which usually means the book name was misread, e.g. "Ho." taken for Romans instead of Hosea).
import fs from 'fs';

const clean = h => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const names = Object.keys(JSON.parse(fs.readFileSync('work/book-names-ml.json', 'utf8'))).sort((a, b) => b.length - a.length);
const nameRe = new RegExp('(' + names.map(n => n.replace(/ /g, '\\s')).join('|') + ')\\.?\\s(\\d+):(\\d+)', 'g');

for (const arg of process.argv.slice(2)) {
  const [id, dir] = arg.split('=');
  const en = JSON.parse(fs.readFileSync(`en/${id}.json`, 'utf8'));
  const odd = [];
  let compared = 0;
  for (const c of Object.keys(en.chapters)) {
    const file = `${dir}/sl-${c}.html`;
    if (!fs.existsSync(file)) continue;
    let sl = clean(fs.readFileSync(file, 'utf8'));
    if (c === '1') for (const extra of ['intro.html', 'arch.html']) if (fs.existsSync(`${dir}/${extra}`)) sl += ' ' + clean(fs.readFileSync(`${dir}/${extra}`, 'utf8'));
    const slRefs = new Set([...sl.matchAll(nameRe)].map(m => `${m[1].replace(/\s+/g, ' ')} ${m[2]}:${m[3]}`));
    const ours = en.chapters[c].sections.map(s => s.text || '').join(' ');
    for (const m of ours.matchAll(nameRe)) {
      compared++;
      const r = `${m[1].replace(/\s+/g, ' ')} ${m[2]}:${m[3]}`;
      if (!slRefs.has(r)) {
        const same = [...slRefs].filter(x => x.endsWith(` ${m[2]}:${m[3]}`));
        odd.push(`${c}: ours "${r}"${same.length ? ' — StudyLight has ' + same.join(', ') : ' — not in StudyLight'}`);
      }
    }
  }
  console.log(`${id}: ${compared} references compared; ${odd.length ? odd.length + ' differ\n   ' + odd.join('\n   ') : 'all match StudyLight'}`);
}
