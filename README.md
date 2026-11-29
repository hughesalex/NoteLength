# Note Length

A browser-based trainer for reading note durations (semibreve, minim, crotchet, quaver, dotted and beamed notes, time signatures, swing).

## Status: interface concepts

Open `index.html` in a browser (double-click is fine, no server needed). It links to three prototype directions:

- `concept-a-flashcard.html`: Anki-style grand staff; click where the beats fall; drag notes to fill a bar.
- `concept-b-workbook.html`: name and count each note; proportional "rhythm blocks" builder.
- `concept-c-playalong.html`: tap the rhythm against a count-in and get scored; free-running "note calculator".

Shared code lives in `lib/common.js`. Notation is rendered with [VexFlow](https://www.vexflow.com) 4.2.5 (MIT licence, bundled in `lib/`).
