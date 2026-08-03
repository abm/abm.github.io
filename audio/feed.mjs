// Builds the podcast feed from audio/episodes.json.
//
// The MP3s are not committed. Seven megabytes a day would be permanently in git
// history even after the files were deleted, so the audio is attached to a
// GitHub release instead and only this feed -- a few kilobytes -- lives in the
// repo where Pages can serve it.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const SITE = process.env.SITE_URL || 'https://abm.github.io';
const MEDIA = process.env.MEDIA_URL || 'https://github.com/abm/abm.github.io/releases/download/audio';
const KEEP = Number(process.env.KEEP_DAYS || 14);

const TITLE = 'The 15-Minute Bible';
const DESCRIPTION =
  'The day\'s six readings, read aloud. Six lists run in parallel at their own pace, ' +
  'so the Gospels come round every four months and the Prophets every nine, and Proverbs ' +
  'arrives a few verses at a time rather than a chapter of aphorisms at once. ' +
  'Text is the World English Bible, which is in the public domain.';

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

function rfc822(dateStr) {
  // Publish at 05:00 UTC so an episode is already "out" before any morning commute.
  return new Date(dateStr + 'T05:00:00Z').toUTCString();
}

function hhmmss(total) {
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

export function buildFeed(episodes) {
  const items = episodes
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, KEEP)
    .map((e) => {
      const summary = e.readings.map((r) => `${r.list}: ${r.ref}`).join('\n');
      return `    <item>
      <title>${esc(e.title)}</title>
      <description>${esc(summary)}</description>
      <itunes:summary>${esc(summary)}</itunes:summary>
      <pubDate>${rfc822(e.date)}</pubDate>
      <enclosure url="${esc(MEDIA + '/' + e.file)}" length="${e.bytes}" type="audio/mpeg"/>
      <guid isPermaLink="false">15mb-day-${e.day}-${e.date}</guid>
      <itunes:duration>${hhmmss(e.seconds)}</itunes:duration>
      <itunes:episode>${e.day}</itunes:episode>
      <itunes:explicit>false</itunes:explicit>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
     xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
     xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(TITLE)}</title>
    <link>${esc(SITE)}/bible.html</link>
    <atom:link href="${esc(SITE)}/audio/feed.xml" rel="self" type="application/rss+xml"/>
    <language>en-us</language>
    <description>${esc(DESCRIPTION)}</description>
    <itunes:summary>${esc(DESCRIPTION)}</itunes:summary>
    <itunes:author>${esc(TITLE)}</itunes:author>
    <itunes:owner><itunes:name>${esc(TITLE)}</itunes:name></itunes:owner>
    <itunes:image href="${esc(SITE)}/audio/cover.png"/>
    <itunes:category text="Religion &amp; Spirituality"><itunes:category text="Christianity"/></itunes:category>
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>episodic</itunes:type>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

// Run directly: rebuild feed.xml from the manifest.
if (process.argv[1] && process.argv[1].endsWith('feed.mjs')) {
  const manifestPath = path.join(HERE, 'episodes.json');
  const episodes = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : [];
  fs.writeFileSync(path.join(HERE, 'feed.xml'), buildFeed(episodes));
  console.log(`feed.xml written with ${Math.min(episodes.length, KEEP)} of ${episodes.length} episodes`);
}
