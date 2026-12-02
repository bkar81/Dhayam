# தாயம் · Dhayam

The traditional Tamil Dhayam (Thayam) board game, as an installable web app (PWA) that works offline.

**Play:** https://bkar81.github.io/Dhayam/

- 2–4 players on one phone, tablet or PC; any colour can be played by the computer (🤖 Auto)
- 🎲 Random game: starts from a random mid-game position (nobody has done a Vettudhal yet)
- Brass dhayakattai that tumble in 3D, with synthesised brass sound
- Full rules: opening Dhayam, Thoyardhu (1/5 out, all 6 with 1+5), Dhayam goes to the centre coins first, Vettudhal before climbing the Malai, Dokku needs a Dhayam for Pazhuthal, Jodu, Vettudhal with extra throws, safe crossed squares, all throws must be used, strike revert, undo/redo

## Files
- `index.html` — the whole game in one file (images embedded)
- `manifest.json`, `sw.js`, icons — install + offline support
- `src/` — editable source: `engine.js` (rules), `ai.js` (computer player, random board), `index.src.html` (UI), `assets/`, `build.py` (rebuilds `index.html`), `test.js` (`node src/test.js`)

## Words of the game
Dhayam (a throw of 1) · Veedu (the centre square where coins start and where a cut coin returns) · Thoyardhu (bringing a coin out of the Veedu) · Vettudhal (cutting an opponent's coin) · Pazha kaai (a coin nearing victory) · Malai (the final climb beside your arm) · Dokku (last spot of the Malai) · Pazhuthal (a coin finished) · Jodu (two coins joined)

## Saved games and recordings
☰ menu → **💾 Save game to file** downloads `dhayam-YYYY-MM-DD-HHMM.json`; **📂 Load saved game** (menu or start screen) continues from it.
**⏺ Start recording** / **Stop recording & save** (or tick "Record this game from the start") downloads `dhayam-recording-….json`; **▶ Play a recording** replays it on its own (0.5 s between steps) for screen-recording.

### Editing a saved game for testing
In `game.players[]`, each player has:
- `seat`: 0 bottom, 1 left, 2 top, 3 right; `color` is the chosen pawn (amber, blue, red, green, diamond, pearl, black, violet, pink, lavender)
- `coins`: six numbers, one per coin — `-1` in the centre, `0` own coloured square, `4` purple X, `51` last square before the Malai, `52`–`57` the Malai (`57` = Dokku), `58` Pazhuthal (finished)
- `pair`: six numbers — `-1` single, otherwise the index of its jodu partner (both coins must be on the same step)
- `opened` (has had first dhayam), `struck` (has struck at least once), `rank` (finishing place or null)

Game level: `turn` (index into players), `phase` (`roll`, `rolling`, `move`, `done`), `tally` (unused throws: `{"1":0,"2":0,"3":0,"4":0,"5":0,"6":0,"12":0}`), `bonus` (extra rolls owed).
A recording holds a `start` game plus `events`: `roll {a,b,v}`, `move {from,t}`, `jodu {from,combo}`, `all6`, `undo`, `redo`, `next`.

## Test scenarios
The `tests/` folder holds saved games that set up tricky situations (Dokku cuts, jodu vs single, choosing between your own coins). Load one with **📂 Load saved game**; a pop-up says what to tap and what should happen. Regenerate them with `node src/mktests.js`.
