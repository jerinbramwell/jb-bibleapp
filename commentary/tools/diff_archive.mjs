// Compares our English with StudyLight's archived copy word by word, and lists runs of 2+ words the archive
// has that ours lacks (possible damage). Covers the book introduction and every chapter.
// Usage: node tools/diff_archive.mjs <bookId>=<folder with intro.html and sl-<n>.html> ...
import fs from 'fs';

const clean = h => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#39;|&rsquo;|&#x27;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ');
const names = Object.keys(JSON.parse(fs.readFileSync('work/book-names-ml.json', 'utf8'))).sort((a, b) => b.length - a.length);
const refRe = new RegExp('\\b(?:' + names.map(n => n.replace(/ /g, '\\s')).join('|') + ')\\.?\\s\\d+(?::\\d+)?(?:[-,;]\\s?\\d+(?::\\d+)?)*', 'g');
const words = s => s.replace(/\([^)]*\)/g, ' ').replace(refRe, ' ').replace(/[’‘]/g, "'")
  .replace(/[^A-Za-z' ]/g, ' ').toLowerCase().split(/\s+/).filter(Boolean)
  .filter(w => !['return', 'to', 'top', 'of', 'page', "'"].includes(w) || true);
const chrome = /^(return to ' top of page '|' top of page ' to|return to ' top|page ' of)$/;

// runs of 2+ archive words missing from ours (longest-common-subsequence alignment)
function missingRuns(a, b) {
  const m = a.length, k = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(k + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let i = 0, j = 0, run = []; const out = [];
  const flush = () => { const t = run.join(' '); if (run.length >= 2 && !chrome.test(t) && !/top of page/.test(t)) out.push(t); run = []; };
  while (i < m && j < k) {
    if (a[i] === b[j]) { flush(); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) { run.push(a[i]); i++; } else { flush(); j++; }
  }
  flush();
  return { matched: dp[0][0], runs: out };
}

for (const arg of process.argv.slice(2)) {
  const [id, dir] = arg.split('=');
  const en = JSON.parse(fs.readFileSync(`en/${id}.json`, 'utf8'));
  const introPage = fs.existsSync(`${dir}/intro.html`) ? clean(fs.readFileSync(`${dir}/intro.html`, 'utf8')) : '';
  const report = [];
  // introduction
  if (en.intro) {
    const at = introPage.indexOf(en.intro.split(/\s+/).slice(0, 4).join(' '));
    if (at < 0) report.push('intro: not found in archive');
    else { const r = missingRuns(words(introPage.slice(at, at + en.intro.length + 300)), words(en.intro)); if (r.runs.length) report.push(`intro: missing ${r.runs.map(x => `"${x}"`).join(' | ')}`); }
  }
  // chapters, section by section (a section's text in the archive runs to the next section's start)
  for (const c of Object.keys(en.chapters)) {
    const file = `${dir}/sl-${c}.html`;
    if (!fs.existsSync(file)) { report.push(`${c}: no archive page`); continue; }
    const page = clean(fs.readFileSync(file, 'utf8')) + ' ' + introPage;
    const secs = en.chapters[c].sections.filter(s => s.text);
    secs.forEach((s, n) => {
      const key = s.text.split(/\s+/).slice(0, 5).join(' ');
      const at = page.indexOf(key);
      if (at < 0) { report.push(`${c}:${s.verseStart}-${s.verseEnd}: opening words not in archive ("${key}")`); return; }
      const nextKey = secs[n + 1] ? secs[n + 1].text.split(/\s+/).slice(0, 5).join(' ') : null;
      let end = nextKey ? page.indexOf(nextKey, at + 10) : -1;
      if (end < 0) end = at + s.text.length + 400;
      const r = missingRuns(words(page.slice(at, end)), words(s.text));
      const tail = !nextKey ? r.runs.slice(0, -1) : r.runs; // the last section's window runs into page chrome
      if (tail.length) report.push(`${c}:${s.verseStart}-${s.verseEnd}: missing ${tail.map(x => `"${x}"`).join(' | ')}`);
    });
  }
  console.log(`${id}: ${report.length ? report.length + ' finding(s)\n   ' + report.join('\n   ') : 'English matches the archive'}`);
}
