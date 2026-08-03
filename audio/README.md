# Daily audio

Renders each day's six readings into one MP3 and publishes it as a podcast, so
the plan can be listened to on a commute instead of read.

Subscribe by adding this URL in any podcast app:

    https://abm.github.io/audio/feed.xml

## Why a podcast rather than a play button on the page

A browser's speech synthesis stops the moment the phone locks or the tab goes
to the background, and it never registers with the system's media controls — so
no lock screen, no CarPlay, no steering wheel buttons. A podcast app gets all of
that for free, plus overnight downloads, playback speed, and resume position.

## What an episode sounds like

    The fifteen minute Bible. Day 213. Saturday, August 1, 2026.

    Gospels and Acts. Acts, chapter 7.        <- chapter marker
    ...
    Proverbs. Proverbs, chapter 3, verses 13 to 20.
    ...
    Again.                                     <- the Proverbs unit repeats
    ...

Every reading starts a chapter marker, so the next-track button skips between
them. The Proverbs segment is read twice with a pause between: the units are
only a few verses, they go past quickly, and hearing one twice is the point of
having split the book up in the first place. Pass `--no-repeat` to turn that off.

## Translation

The audio is the **World English Bible**, which is in the public domain. The
page links to CSB, and the two deliberately differ — generating and publishing
synthesized audio of a copyrighted translation is not something you can do, so
the audio uses a translation that permits it.

One consequence worth knowing: the WEB prints the divine name as **"Yahweh"**
where most English translations print "the LORD" — 6,831 times, including
"Yahweh is my shepherd." Set `DIVINE_NAME: lord` in the workflow to substitute
"the LORD" instead. The WEB's public domain status makes either choice fine;
it is purely a question of what you want to hear.

## Where the audio lives

MP3s are **not** committed. At roughly 8 MB a day they would sit in git history
forever even after being deleted. Instead each episode is attached to a single
rolling GitHub release tagged `audio`, and only `feed.xml` and `episodes.json`
live in the repo where Pages can serve them. Episodes older than `KEEP_DAYS`
(default 14) drop out of the feed and their release assets are deleted.

## Running it by hand

    npm i -g nothing   # no dependencies; Node 20+, ffmpeg and piper on PATH

    pip install piper-tts
    mkdir -p voices && cd voices && python -m piper.download_voices en_US-lessac-medium && cd ..

    node audio/generate.mjs --date 2026-08-01 --out build \
      --voice voices/en_US-lessac-medium.onnx

    node audio/publish.mjs build/day-213-2026-08-01.json

`--tts espeak` swaps in espeak-ng, which needs no model download. It sounds like
a 1990s speech synthesizer and is there to exercise the pipeline, not to listen
to.

## Files

| | |
|---|---|
| `plan.mjs` | loads the reading plan by executing `bible.html`'s own script, so there is no second copy to keep in sync |
| `text.mjs` | resolves a segment reference to WEB verse text |
| `generate.mjs` | builds one day's MP3 with chapter markers |
| `publish.mjs` | updates the manifest, prunes the window, rewrites the feed |
| `feed.mjs` | RSS/iTunes feed template |
| `web-text.json` | the World English Bible, 31,103 verses |
| `web-supers.json` | psalm superscriptions, read when a segment starts a psalm |

## Changing the schedule or voice

Everything tunable is in `env:` at the top of
`.github/workflows/daily-audio.yml` — timezone, voice, divine name, retention.
The cron runs at 09:00 UTC (5am Eastern, 2am Pacific) so the date is already
correct across the US and the file is downloaded before a morning commute.

Other voices: <https://huggingface.co/rhasspy/piper-voices>
