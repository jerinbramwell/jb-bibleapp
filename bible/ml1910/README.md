# Sathyavedapusthakam 1910 — Malayalam Bible text

The Malayalam Bible published by the British and Foreign Bible Society in 1910 (public domain), one JSON file
per book, for the app's Malayalam version switch. The app loads a book from jsDelivr, pinned to the tag
`bible-1910-v2`, when the 1910 text is chosen (the default); its built-in Malayalam text is the IRV.

```json
{ "bookId": "gen", "version": "Sathyavedapusthakam 1910", "chapters": { "1": { "1": "ആദിയിൽ ദൈവം ആകാശവും ഭൂമിയും സൃഷ്ടിച്ചു.", "2": "…" } } }
```

Book ids match the app (`gen` … `sng` … `jas` … `1jn` … `rev`).

## Source

- Digital text in contemporary orthography by The Free Bible Foundation, from eBible.org (`mal2015`), listed
  there as public domain.
- Titus is taken from The Free Bible Foundation's own repository
  (github.com/tfbf/Bible-Malayalam-Sathyavedapusthakam-1910, with ൎ written as ർ and ൌ as ൗ, as in the other books), because the eBible copy of
  Titus is damaged: verse 1 begins with stray test text and chapters 2 and 3 repeat chapter 1.
- Footnotes, cross-references, picture captions and the edition's asterisk marks are left out.

## Verse numbering

Verse numbers follow the app's (KJV) numbering, so highlights, notes and bookmarks stay on the same verse.
Where the 1910 numbers differ (`tools/fix1910.mjs`):

- Exodus 7:25 is printed at the start of 8:1; it is split back to 7:25.
- 1 Samuel 30:30–31 and 2 Samuel 17:28–29 are printed as one verse each; they are split.
- Acts 15:34, Acts 28:29 and Romans 16:24 are not in the 1910; the following verses are numbered as in the KJV,
  and these verse numbers are left out (the app shows its built-in text there).
- 1 Timothy 6:22 and 3 John 15 are joined to the verse before (6:21, 14), as in the KJV.

Every verse was then compared with the app's IRV text; the 44 verses whose wording differs noticeably were
checked and are translation differences, not misplaced verses.
