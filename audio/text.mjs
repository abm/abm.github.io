// Turns a plan segment ("Proverbs 3:13-20") into the words to be spoken.
//
// Text is the World English Bible, which is public domain -- that is the whole
// reason it is used here. Generating and publishing synthesized audio of a
// copyrighted translation would not be allowed, so the audio and the page
// deliberately differ: the page links to CSB, the podcast reads WEB.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEXT = JSON.parse(fs.readFileSync(path.join(HERE, 'web-text.json'), 'utf8'));
const SUPERS = JSON.parse(fs.readFileSync(path.join(HERE, 'web-supers.json'), 'utf8'));

// The page says "Psalm 23"; the text file is keyed "Psalms".
const BOOK_ALIAS = { Psalm: 'Psalms' };

const ORDINALS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh',
                  'eighth', 'ninth', 'tenth'];

export function parseRef(ref) {
  const m = /^(.+)\s+(\d+)(?::(\d+)(?:-(\d+))?)?$/.exec(ref);
  if (!m) throw new Error('unparseable reference: ' + ref);
  const spoken = m[1];
  const book = BOOK_ALIAS[spoken] || spoken;
  const chapter = Number(m[2]);
  const from = m[3] ? Number(m[3]) : null;
  const to = m[4] ? Number(m[4]) : from;
  return { book, spoken, chapter, from, to, whole: from === null };
}

// The WEB omits a handful of verses that the versification still numbers
// (Acts 8:37 and friends, which rest on late manuscripts). They come through as
// empty strings and are simply skipped rather than announced as missing.
export function versesFor(ref, { divineName = 'yahweh' } = {}) {
  const { book, chapter, from, to, whole } = parseRef(ref);
  const chapters = TEXT[book];
  if (!chapters) throw new Error('unknown book: ' + book);
  const verses = chapters[chapter - 1];
  if (!verses) throw new Error('no chapter ' + chapter + ' in ' + book);

  const first = whole ? 1 : from;
  const last = whole ? verses.length : Math.min(to, verses.length);

  const out = [];
  for (let v = first; v <= last; v++) {
    const t = (verses[v - 1] || '').trim();
    if (t) out.push({ verse: v, text: applyDivineName(t, divineName) });
  }
  return out;
}

// The WEB prints the divine name as "Yahweh" where most English translations
// print "the LORD". Read aloud that is a conspicuous difference from the CSB,
// so it is a switch rather than a decision baked in here.
function applyDivineName(text, mode) {
  if (mode !== 'lord') return text;
  return text
    .replace(/\bYahweh's\b/g, "the LORD's")
    .replace(/\bLord Yahweh\b/g, 'Lord GOD')
    .replace(/\bYahweh of Armies\b/g, 'the LORD of Hosts')
    .replace(/\bYahweh\b/g, 'the LORD');
}

export function superscriptionFor(ref) {
  const { book, chapter, whole, from } = parseRef(ref);
  if (!SUPERS[book]) return null;
  // Only read the heading when the segment actually starts the psalm.
  if (!whole && from !== 1) return null;
  return SUPERS[book][String(chapter)] || null;
}

// "Proverbs 3:13-20" -> "Proverbs, chapter 3, verses 13 to 20."
export function announce(ref) {
  const { spoken, chapter, from, to, whole } = parseRef(ref);
  const isPsalm = spoken === 'Psalm';
  const head = isPsalm ? `Psalm ${chapter}` : `${spoken}, chapter ${chapter}`;
  if (whole) return head + '.';
  if (from === to) return `${head}, verse ${from}.`;
  return `${head}, verses ${from} to ${to}.`;
}

export function listName(name) {
  return name.replace(/&/g, 'and');
}

export function ordinal(n) {
  return ORDINALS[n] || n + 'th';
}

export function textOf(ref, opts) {
  return versesFor(ref, opts).map((v) => v.text).join(' ');
}

export function verseCountOf(ref, opts) {
  return versesFor(ref, opts).length;
}
