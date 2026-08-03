// Renders one day of the plan into a single MP3 with chapter markers, so a
// podcast app can play it in the background and the next-track button jumps
// between the six readings.
//
//   node audio/generate.mjs --date 2026-08-01 --out build --tts piper \
//        --voice voices/en_US-lessac-medium.onnx
//
// --tts espeak is a fallback that needs no model download. It sounds like a
// 1990s speech synthesizer and exists to exercise the pipeline, not to listen to.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadPlan, dateIn, readingsFor } from './plan.mjs';
import { announce, listName, superscriptionFor, versesFor, parseRef } from './text.mjs';

const RATE = 22050;              // piper's output rate; everything is matched to it
const GAP_AFTER_TITLE = 700;     // ms, between "Acts, chapter 7." and the text
const GAP_BETWEEN = 1600;        // ms, between readings
const GAP_RUMINATE = 3000;       // ms, before the Proverbs reading repeats

function arg(name, fallback = null) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
function flag(name) { return process.argv.includes('--' + name); }

const OUT = arg('out', 'build');
const TTS = arg('tts', 'piper');
const VOICE = arg('voice', 'voices/en_US-lessac-medium.onnx');
const TZ = arg('tz', 'America/New_York');
const DIVINE = arg('divine-name', 'yahweh');   // 'yahweh' (as WEB prints it) or 'lord'
const REPEAT_PROVERBS = !flag('no-repeat');

const ffmpeg = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args]);
const duration = (file) => Number(execFileSync('ffprobe',
  ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());

fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(OUT, 'tmp-'));

// ---------------------------------------------------------------- speech

let pieceNo = 0;

function speak(text) {
  const wav = path.join(tmp, `p${String(++pieceNo).padStart(4, '0')}.wav`);
  const raw = wav.replace('.wav', '.raw.wav');
  if (TTS === 'piper') {
    execFileSync('piper', ['-m', VOICE, '-f', raw], { input: text });
  } else {
    execFileSync('espeak-ng', ['-w', raw, '-s', '150', '-v', 'en-us', '--stdin'], { input: text });
  }
  // normalise so the concat demuxer never sees a format change
  ffmpeg(['-i', raw, '-ar', String(RATE), '-ac', '1', '-c:a', 'pcm_s16le', '-y', wav]);
  fs.unlinkSync(raw);
  return wav;
}

function silence(ms) {
  const wav = path.join(tmp, `s${String(++pieceNo).padStart(4, '0')}.wav`);
  ffmpeg(['-f', 'lavfi', '-i', `anullsrc=r=${RATE}:cl=mono`, '-t', String(ms / 1000),
          '-c:a', 'pcm_s16le', '-y', wav]);
  return wav;
}

// Long readings are cut on sentence boundaries. One enormous utterance is slow
// and memory-hungry in both backends, and the seams fall where a reader would
// pause anyway.
function chunk(text, max = 600) {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const out = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && (cur + s).length > max) { out.push(cur.trim()); cur = ''; }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// ---------------------------------------------------------------- script

const plan = loadPlan();
const dateArg = arg('date');
const date = dateArg
  ? new Date(Number(dateArg.slice(0, 4)), Number(dateArg.slice(5, 7)) - 1, Number(dateArg.slice(8, 10)))
  : dateIn(TZ);
const { day, readings } = readingsFor(plan, date);

const longDate = date.toLocaleDateString('en-US',
  { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

console.log(`Day ${day} -- ${longDate}`);
readings.forEach((r) => console.log(`  ${r.list.padEnd(22)} ${r.ref}`));

const files = [];
const chapters = [];
let elapsed = 0;

function add(wav) {
  files.push(wav);
  elapsed += duration(wav);
}

function openChapter(title) {
  chapters.push({ title, start: elapsed });
}

openChapter(`The 15-Minute Bible — Day ${day}`);
add(speak(`The fifteen minute Bible. Day ${day}. ${longDate}.`));
add(silence(GAP_BETWEEN));

readings.forEach((r, i) => {
  openChapter(`${r.list} — ${r.ref}`);

  add(speak(`${listName(r.list)}. ${announce(r.ref)}`));
  add(silence(GAP_AFTER_TITLE));

  const superscription = superscriptionFor(r.ref);
  if (superscription) {
    add(speak(superscription));
    add(silence(400));
  }

  const verses = versesFor(r.ref, { divineName: DIVINE });
  const body = verses.map((v) => v.text).join(' ');
  chunk(body).forEach((c) => add(speak(c)));

  // Proverbs units are only a few verses and go by fast. Hearing the unit a
  // second time after a pause is the whole point of segmenting the book.
  if (REPEAT_PROVERBS && parseRef(r.ref).book === 'Proverbs') {
    add(silence(GAP_RUMINATE));
    add(speak('Again.'));
    add(silence(600));
    chunk(body).forEach((c) => add(speak(c)));
  }

  if (i < readings.length - 1) add(silence(GAP_BETWEEN));
});

add(silence(800));
add(speak('That is the reading for today.'));

// ---------------------------------------------------------------- mux

const listFile = path.join(tmp, 'concat.txt');
fs.writeFileSync(listFile, files.map((f) => `file '${path.resolve(f)}'`).join('\n'));

const total = elapsed;
const metaFile = path.join(tmp, 'meta.txt');
let meta = ';FFMETADATA1\n';
meta += `title=Day ${day} — ${readings.map((r) => r.ref).join(', ')}\n`;
meta += `artist=The 15-Minute Bible\n`;
meta += `album=The 15-Minute Bible\n`;
meta += `date=${date.getFullYear()}\n`;
meta += `genre=Religion\n`;
chapters.forEach((c, i) => {
  const end = i + 1 < chapters.length ? chapters[i + 1].start : total;
  meta += `\n[CHAPTER]\nTIMEBASE=1/1000\n`;
  meta += `START=${Math.round(c.start * 1000)}\nEND=${Math.round(end * 1000)}\n`;
  meta += `title=${c.title}\n`;
});
fs.writeFileSync(metaFile, meta);

const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const mp3 = path.join(OUT, `day-${day}-${stamp}.mp3`);

ffmpeg(['-f', 'concat', '-safe', '0', '-i', listFile,
        '-i', metaFile, '-map_metadata', '1', '-map_chapters', '1',
        '-c:a', 'libmp3lame', '-b:a', '64k', '-ac', '1', '-ar', String(RATE),
        '-y', mp3]);

fs.rmSync(tmp, { recursive: true, force: true });

const episode = {
  day,
  date: stamp,
  title: `Day ${day} — ${readings.map((r) => r.ref).join(' · ')}`,
  readings: readings.map((r) => ({ list: r.list, ref: r.ref, title: r.title || null })),
  file: path.basename(mp3),
  bytes: fs.statSync(mp3).size,
  seconds: Math.round(duration(mp3)),
  translation: 'WEB',
  divineName: DIVINE
};
fs.writeFileSync(path.join(OUT, `day-${day}-${stamp}.json`), JSON.stringify(episode, null, 2));

const mins = Math.floor(episode.seconds / 60), secs = episode.seconds % 60;
console.log(`\n${mp3}`);
console.log(`  ${mins}m ${String(secs).padStart(2, '0')}s, ${(episode.bytes / 1048576).toFixed(1)} MB, ${chapters.length} chapters`);
