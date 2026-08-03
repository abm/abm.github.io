// Adds a generated episode to the manifest, drops anything past the retention
// window, and rewrites feed.xml.
//
//   node audio/publish.mjs build/day-213-2026-08-01.json
//
// Prints the filenames that fell out of the window so the workflow can delete
// the matching release assets.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFeed } from './feed.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST = path.join(HERE, 'episodes.json');
const KEEP = Number(process.env.KEEP_DAYS || 14);

const episodePath = process.argv[2];
if (!episodePath) {
  console.error('usage: node audio/publish.mjs <episode.json>');
  process.exit(1);
}

const episode = JSON.parse(fs.readFileSync(episodePath, 'utf8'));
const existing = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : [];

// Regenerating a day replaces it rather than duplicating it.
const merged = existing.filter((e) => e.date !== episode.date).concat([episode]);
merged.sort((a, b) => (a.date < b.date ? 1 : -1));

const kept = merged.slice(0, KEEP);
const dropped = merged.slice(KEEP);

fs.writeFileSync(MANIFEST, JSON.stringify(kept, null, 2) + '\n');
fs.writeFileSync(path.join(HERE, 'feed.xml'), buildFeed(kept));

console.log(`manifest: ${kept.length} episodes (keeping ${KEEP})`);
if (dropped.length) {
  console.log('expired:');
  dropped.forEach((e) => console.log(e.file));
}
