# שכבות – לימוד שפות לדוברי עברית

Mobile web app (PWA) for Hebrew speakers. First course: Russian from zero (start of CEFR A1):
33 letters, 24 lessons, 203 words and phrases, 110 practice sentences, 18 dialogues, a sound lab.
Plain HTML, CSS and JavaScript modules: no build step and no dependencies.

## Run locally

    python tools/serve.py

App: http://localhost:8123 · Tests: http://localhost:8123/tests/

## Install on a phone as its own app

Put this folder on any static HTTPS host (GitHub Pages, Netlify, Cloudflare Pages). Open the address on the phone, then
Android Chrome: menu > Install app; iPhone Safari: Share > Add to Home Screen. After the first load it works offline.
When you change files, raise the `CACHE` number in `sw.js`.

The audio uses the phone's own Russian voice. If there is none, the app says how to install one.

## Layout

| Path | What it holds |
| --- | --- |
| `courses/ru/course.js` | All Russian content. No code |
| `courses/index.js` | List of courses |
| `js/srs.js` | FSRS-6 scheduler |
| `js/engine.js` | Builds lessons and reviews, picks distractors, judges answers |
| `js/store.js` | Progress: browser storage, backup code, private sync when hosted on claude.ai |
| `js/audio.js` | Speech output and recognition |
| `js/app.js`, `js/art.js`, `css/app.css` | Interface |
| `tests/` | Scheduler, storage and content checks |

## Add a language

1. Copy `courses/ru/course.js` to `courses/<id>/course.js` and replace the content (format is documented at its top).
   Set `id`, `speech` (for example `es-ES`), `dir`, `keyboard`, `letters` and `contrasts`.
2. Add it to `courses/index.js`.
3. Open the tests. They flag untaught words in sentences, ambiguous translations, missing letters and broken exercises.

Still Russian-specific and to be generalised with the second course: the course picker in the interface, the stress and
Cyrillic checks in `tests/tests.js`, the letter ranges in `js/engine.js` (`spell`) and `js/app.js` (hardware keyboard),
and the ё/е rule in `js/text.js`.

## Content status

Written by Claude and checked by automated tests, not yet by a Russian teacher. A native-speaker review is recommended
before giving the app to other learners.
