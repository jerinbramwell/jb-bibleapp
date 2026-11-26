// Checks the published English commentary against the source website, section by section.
// For every chapter: the sections' verse ranges must match the source's "Verses x-y" headings, and each
// section must begin with the same words as the source. Uses the files from the live GitHub release.
// Usage: node tools/verify_source.mjs v7 [bookId ...]     (run from the commentary folder)
// Source pages are cached in %TEMP%/srccheck so a re-run does not download them again.
import fs from 'fs';
import os from 'os';
import path from 'path';

const tag = process.argv[2] || 'v7';
const only = process.argv.slice(3);
const books = JSON.parse(fs.readFileSync('tools/books.json', 'utf8')).filter(([id]) => !only.length || only.includes(id));
const cache = path.join(os.tmpdir(), 'srccheck');
fs.mkdirSync(path.join(cache, 'html'), { recursive: true });
fs.mkdirSync(path.join(cache, 'live'), { recursive: true });
const slug = name => name.toLowerCase().replace(/\s+/g, '-');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, file, check) {
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (r.ok) {
        const body = await r.text();
        if (!check || check(body)) { fs.writeFileSync(file, body); return body; }
      }
      if (r.status === 404) return null;
    } catch {}
    await sleep(2500 * attempt);
  }
  return null;
}

// normalise text to plain lowercase words, without Bible references
const words = s => s
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&#39;|&rsquo;|&lsquo;|&#x27;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&amp;/g, '&')
  .replace(/\([^)]*\)/g, ' ')
  .replace(/\b(?:[1-3]\s)?[A-Z][a-z]+\.?\s\d+:\d+(?:[-,]\d+)*/g, ' ')
  .replace(/[’‘]/g, "'")
  .replace(/[^A-Za-z' ]/g, ' ')
  .toLowerCase().split(/\s+/).filter(Boolean);

// the source page's sections: [{ start, end, text }] (or one whole-chapter section)
function sourceSections(html, outline) {
  // page body only: no <head> (its meta tags repeat the text), scripts or styles
  const page = html.slice(Math.max(0, html.indexOf('</head>')))
    .replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  const outlineEnd = page.indexOf('</i>', page.indexOf('<i>', page.indexOf('</b>')));
  const body = page.slice(outlineEnd > 0 ? outlineEnd : 0);
  const re = /<a[^>]*>\s*Verses?\s+([0-9][0-9\s,\-–]*)<\/a>/g;
  const marks = [...body.matchAll(re)];
  // the commentary ends where the page's sharing/navigation links begin, after the last section
  const tailFrom = marks.length ? marks[marks.length - 1].index + 50 : 0;
  const end = (() => { const i = body.slice(tailFrom).search(/Tweet|Share This|Previous Chapter|class="pagination|<footer/i); return i >= 0 ? tailFrom + i : body.length; })();
  if (!marks.length) {
    // whole-chapter note: the text after the chapter's outline line
    const text = body.slice(0, end).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const firstOutlineWords = outline ? outline.split(/\s+/).slice(0, 4).join(' ') : '';
    const at = firstOutlineWords ? text.indexOf(firstOutlineWords) : -1;
    return [{ whole: true, text: at >= 0 ? text.slice(at + outline.length) : text }];
  }
  return marks.map((m, i) => {
    const nums = m[1].match(/\d+/g).map(Number);
    return { start: nums[0], end: nums[nums.length - 1], text: body.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : end) };
  });
}

// the verse ranges listed in the source page's chapter outline, e.g. (1-8) (9-13)
function outlineRanges(html) {
  const i = html.indexOf('<i>', html.indexOf('</b>'));
  const j = html.indexOf('</i>', i);
  if (i < 0 || j < 0) return [];
  return [...html.slice(i, j).matchAll(/\(([0-9][0-9\s,\-–]*)\)/g)].map(m => { const n = m[1].match(/\d+/g).map(Number); return `${n[0]}-${n[n.length - 1]}`; });
}

const report = { checkedSections: 0, chapters: 0, noSource: [], rangeMismatch: [], headingSlips: [], startMismatch: [], restoredStart: [], liveDiffers: [] };
for (const [id, name, n] of books) {
  const liveFile = path.join(cache, 'live', `${tag}-${id}.json`);
  const liveRaw = await get(`https://cdn.jsdelivr.net/gh/jerinbramwell/jb-bibleapp@${tag}/commentary/en/${id}.json`, liveFile, b => b.trim().startsWith('{'));
  if (!liveRaw) { report.noSource.push(`${id}: could not download the live file`); continue; }
  const live = JSON.parse(liveRaw);
  const local = JSON.parse(fs.readFileSync(`en/${id}.json`, 'utf8'));
  if (JSON.stringify(local.chapters) !== JSON.stringify(live.chapters) || local.intro !== live.intro) report.liveDiffers.push(id);

  for (let c = 1; c <= n; c++) {
    const file = path.join(cache, 'html', `${id}_${c}.html`);
    const cached = fs.existsSync(file);
    const html = await get(`https://www.biblestudytools.com/commentaries/matthew-henry-concise/${slug(name)}/${c}.html`, file, b => b.includes('Verse') || b.includes('matthew-henry-concise'));
    if (!cached) await sleep(700);
    const ours = live.chapters[String(c)];
    if (!ours) { report.noSource.push(`${id} ${c}: chapter missing from our file`); continue; }
    if (!html) { report.noSource.push(`${id} ${c}: source page unavailable`); continue; }
    report.chapters++;
    const src = sourceSections(html, ours.outline);
    const label = s => (s.wholeChapter ? 'whole chapter' : `${s.verseStart}-${s.verseEnd}`);
    const srcLabels = src.map(s => (s.whole ? 'whole chapter' : `${s.start}-${s.end}`));
    const ourLabels = ours.sections.map(label);
    if (srcLabels.join(' ') !== ourLabels.join(' ') && outlineRanges(html).join(' ') === ourLabels.join(' ')) {
      report.headingSlips.push(`${name} ${c}: ours [${ourLabels.join(', ')}] follows the source's outline; its headings say [${srcLabels.join(', ')}]`);
    } else if (srcLabels.join(' ') !== ourLabels.join(' ')) {
      report.rangeMismatch.push(`${name} ${c}: ours [${ourLabels.join(', ')}] — source [${srcLabels.join(', ')}]`);
    }
    for (const s of ours.sections) {
      if (s.seeAlso && !s.text) continue;
      report.checkedSections++;
      const match = src.find(x => (s.wholeChapter ? x.whole || src.length === 1 : x.start === s.verseStart && x.end === s.verseEnd));
      if (!match) continue; // already reported as a range mismatch
      const ourWords = words(s.text), srcWords = words(match.text);
      const ourStart = ourWords.slice(0, 5).join(' ');
      const srcStart = srcWords.slice(0, 14).join(' ');
      if (ourStart && !srcStart.includes(ourStart)) {
        const srcFirst = srcWords.slice(0, 5).join(' ');
        const entry = `${name} ${c}:${label(s)} — ours "${ourWords.slice(0, 8).join(' ')}…" | source "${srcWords.slice(0, 8).join(' ')}…"`;
        // ours starts with words the source page lost (restored earlier from another copy of Henry)
        if (srcFirst && ourWords.slice(0, 45).join(' ').includes(srcFirst)) report.restoredStart.push(entry);
        else report.startMismatch.push(entry);
      }
    }
  }
  process.stdout.write(`${id} `);
}

const out = [
  `Checked ${report.checkedSections} sections in ${report.chapters} chapters against biblestudytools.com (live files: release ${tag}).`,
  `Live GitHub files differing from the local copy: ${report.liveDiffers.length ? report.liveDiffers.join(', ') : 'none'}`,
  `\nVerse ranges that differ from the source (${report.rangeMismatch.length}):`, ...report.rangeMismatch.map(x => '  ' + x),
  `\nSource heading slips — our sections follow the source page's own outline (${report.headingSlips.length}):`, ...report.headingSlips.map(x => '  ' + x),
  `\nSections where ours begins with words the source page lost (restored from another copy) (${report.restoredStart.length}):`, ...report.restoredStart.map(x => '  ' + x),
  `\nSections whose opening words differ from the source (${report.startMismatch.length}):`, ...report.startMismatch.map(x => '  ' + x),
  `\nCould not check (${report.noSource.length}):`, ...report.noSource.map(x => '  ' + x)
].join('\n');
fs.writeFileSync(path.join(cache, `report-${tag}.txt`), out);
console.log('\n' + out);
