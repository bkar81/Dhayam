# தாயம் · Dhayam

The traditional Tamil Dhayam (Thayam) board game, as an installable web app (PWA) that works offline.

**Play:** https://bkar81.github.io/Dhayam/

- 2–4 players on one phone, tablet or PC (online play is planned)
- Brass dhayakattai that tumble in 3D, with synthesised brass sound
- Full rules: opening dhayam, thoyardhu (1/5 out, all 6 with 1+5), dhayam priority, must strike before passing point 3, exact finish (pazhukardhu), strikes with extra rolls, safe crossed squares, all-throws-must-be-used, strike revert, undo/redo

## Files
- `index.html` — the whole game in one file (images embedded)
- `manifest.json`, `sw.js`, icons — install + offline support
- `src/` — editable source: `engine.js` (rules), `index.src.html` (UI), `assets/`, `build.py` (rebuilds `index.html`), `test.js` (`node src/test.js`)
