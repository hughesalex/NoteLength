# Note Length

A browser-based trainer for reading note durations: semibreve, minim, crotchet, quaver, semiquaver, dotted and beamed notes, rests, staccato, simple and compound time signatures, and swing. UK note names throughout.

**Live version: [hughesalex.github.io/NoteLength](https://hughesalex.github.io/NoteLength/)**

![Name & count mode: a bar of notes to name, with a 16-section grid for marking each note's length](docs/screenshot.png)

To use it offline, open `index.html` in a browser (double-clicking it works). No server or internet connection is needed.

## Modes

- **Name & count**: a random bar at your level. Name each note, then mark how long it lasts on a 16-section (semiquaver) grid. Check scores names and lengths separately and shows how the bar divides up. Tied notes are named one by one but marked as one sound.
- **Tap the rhythm**: after a one-bar count-in, tap (click, touch or Space) once as each note starts (only the first of tied notes). Shows how many milliseconds early or late each tap was, with a demo, adjustable speed and tap guides. A Swing switch plays and scores pairs of quavers long-short (from level 3, in x/4 time); every other page plays straight.
- **Same length?**: a quick quiz on writing one length different ways. Compare two spellings (for example a dotted crotchet and a crotchet tied to a quaver), or tick every spelling that matches a target. The notes used follow your level.
- **Build a bar**: build a bar from blocks whose width is the note's length. A Tie button joins the last two notes into one sound, with challenges that need a tie. Tied sounds get a tip saying whether they are written the usual way (fewest notes, beats shown, beat 3 visible in 4/4) and, if not, the usual spelling with a button to use it.
- **Note calculator**: add up any notes across several bars, with dashed bar lines for the chosen time signature. A note that hangs over a bar line is flagged, and one tap rewrites it as tied notes. Tap any note to see other ways to write the same length, and swap one in.

## Levels

Twelve levels, from semibreves/minims/crotchets up to semiquavers, 6/8, quaver pairs and everything mixed. Levels 5 and 6 teach ties: notes tied over the bar line (two-bar exercises), and the same length written different ways (a dotted crotchet or a crotchet tied to a quaver). Ties keep turning up in the later levels. Five perfect bars in a row moves you up a level. Progress is saved in your browser (localStorage); there's a reset link in the sidebar.

## Files

- `index.html`, `css/app.css`, `js/*.js`: the app
- `lib/common.js`: rhythm model, notation rendering, audio
- `lib/generator.js`: random bar generator and levels
- `lib/piano-samples.js`: piano sounds from the Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0, see `lib/PIANO-SAMPLES-CREDITS.txt`)
- `lib/vexflow-bravura.js`: [VexFlow](https://www.vexflow.com) 4.2.5 (MIT licence, see `lib/VEXFLOW-LICENSE.txt`)
- `concepts/`: the original three interface concepts, kept for reference
