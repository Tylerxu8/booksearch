# Book Search

A small book search + reading shelf. Search [Open Library](https://openlibrary.org/)
for books, save the ones you want to read, mark them read.

Built one day at a time following the course at
[Tylerxu8/booksearch-track](https://github.com/Tylerxu8/booksearch-track) — that repo
has the day-by-day lessons, the journal, and a practice copy with a planted bug. This
repo is just the app.

## Run it locally

```
python3 -m http.server 8000
```

Open <http://localhost:8000>. (A local server is required — the app uses ES modules,
which browsers refuse to load from a `file://` path.)

## Test

```
node tests/test.js
```

## Stack

Plain HTML, CSS, and JavaScript. No framework, no build step, no dependencies beyond
Node's built-in test assertions.

## Fonts

The two fonts are stored in this repo, in [`fonts/`](fonts/), so the page never calls
an outside font service:

| Font | Used for | Files |
|------|----------|-------|
| [Anton](https://fonts.google.com/specimen/Anton) | Headlines, row titles, genre tiles, generated covers | `anton-latin.woff2`, `anton-latin-ext.woff2` |
| [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) | Everything else: book titles, buttons, labels | `instrument-sans-latin.woff2`, `instrument-sans-latin-ext.woff2` |

- `styles.css` declares them at the top with `@font-face`. Each font is split into a
  *latin* file (English and Western European letters) and a *latin-ext* file (other
  accented letters); the browser downloads the latin-ext file only when a page actually
  shows one of those letters.
- `index.html` preloads the two latin files so headlines don't flash in the fallback
  font (Impact / the system font) on first load.
- Both fonts are free under the SIL Open Font License; the licenses are in
  `fonts/OFL-Anton.txt` and `fonts/OFL-InstrumentSans.txt` and must stay alongside the
  font files.
- To update or swap a font, download its `.woff2` files from Google Fonts into
  `fonts/` and change the matching `@font-face` blocks in `styles.css`.
