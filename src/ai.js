/* ===== Dhayam computer player + random board (pure, uses Engine) ===== */
const AI = ((E) => {
  const onLoop = s => s >= 0 && s <= E.LAST_LOOP;
  const progress = s => (s === E.BASE ? -1 : s);

  // ---------- random board: real-looking position, nobody has done a Vettudhal yet ----------
  function randomGame(seats, rand = Math.random) {
    const g = E.newGame(seats);
    const taken = new Map();                         // cellKey -> seat (plain squares only)
    g.players.forEach(p => {
      p.struck = false;
      p.opened = rand() < 0.9;
      if (!p.opened) return;
      const out = 1 + Math.floor(rand() * 6);       // 1..6 coins on the board
      for (let i = 0; i < out; i++) {
        for (let tries = 0; tries < 60; tries++) {
          // spread along the route, a few far along as Pazha kaai
          const s = Math.min(E.LAST_LOOP, Math.floor(Math.pow(rand(), 0.85) * (E.LAST_LOOP + 1)));
          const key = E.cellKey(p.seat, s), safe = E.isSafeStep(p.seat, s);
          if (!safe && taken.has(key) && taken.get(key) !== p.seat) continue;   // never two players on a plain square
          if (!safe) taken.set(key, p.seat);
          p.coins[i] = s; break;
        }
      }
    });
    g.msg = `${g.players[0].name}: roll the dhayakattai`;
    return g;
  }

  // ---------- scoring helpers ----------
  // how many opponent coins could reach this square with one throw (1–6 or 12)
  function danger(g, seat, step) {
    if (!onLoop(step) || E.isSafeStep(seat, step)) return 0;
    const key = E.cellKey(seat, step); let n = 0;
    g.players.forEach(q => { if (q.seat === seat || q.rank !== null) return;
      q.coins.forEach(c => {
        if (!onLoop(c)) return;
        for (const d of [1, 2, 3, 4, 5, 6, 12]) { const t = c + d; if (t <= E.LAST_LOOP && E.cellKey(q.seat, t) === key) { n++; break; } }
      }); });
    return n;
  }
  function candidates(g) {
    const p = E.cur(g), out = [];
    if (E.canAll6(p, g.tally)) out.push({ k: 'all6' });
    E.THROWS.forEach(t => { if (g.tally[t]) E.legalMovesFor(p, t, g.forbidden).forEach(m => out.push({ k: 'move', from: m.from, t, to: m.to })); });
    E.legalJoduMoves(p, g.tally, g.forbidden).forEach(m => out.push({ k: 'jodu', from: m.from, combo: m.combo, to: m.to, form: m.form }));
    return out;
  }
  function apply(g, c) {
    if (c.k === 'all6') return E.doAll6(g);
    if (c.k === 'move') return E.doMove(g, c.from, c.t);
    return E.doJodu(g, c.from, c.combo);
  }
  function score(g, c, after, ev) {
    const p = E.cur(g); let s = Math.random() * 6;                    // a little human unpredictability
    if (!ev) return -1e9;
    if (ev.struck && ev.struck.length) s += 120 * (ev.strikePlayers || 1) + ev.struck.reduce((a, x) => a + Math.max(0, x.from) * 1.5, 0);
    if (ev.finished) s += 90;
    if (c.k === 'all6') return s + 70;
    if (c.from === E.BASE) s += 35;                                  // Thoyardhu
    if (c.k === 'jodu') s += c.form ? -4 : 6;
    const from = c.from, to = c.to;
    s += (progress(to) - progress(from)) * 0.8;
    const dFrom = from === E.BASE ? 0 : danger(g, p.seat, from), dTo = danger(after, p.seat, to);
    const worth = 10 + Math.max(0, to) * 1.2;                         // a Pazha kaai is worth more
    s += dFrom * worth * 0.9 - dTo * worth;
    if (to > E.LAST_LOOP && to < E.DONE) s += 20;                      // climbed the Malai: safe
    else if (onLoop(to) && E.isSafeStep(p.seat, to)) s += 12;
    return s;
  }

  // ---------- choose the next action for the current (computer) player ----------
  function decide(g) {
    if (g.over) return null;
    if (g.phase === 'roll' || g.phase === 'rolling') return { k: 'roll' };
    if (g.phase === 'done') return { k: 'next' };
    if (g.phase !== 'move') return null;
    if (E.tallyTotal(g.tally) === 0) return g.bonus > 0 ? { k: 'roll' } : { k: 'next' };
    let best = null, bestS = -Infinity, fallback = null;
    for (const c of candidates(g)) {
      const t = E.clone(g); const ev = apply(t, c); if (!ev) continue;
      const ok = E.tallyTotal(t.tally) === 0 || t.phase === 'done' || E.feasible(t);
      const sc = score(g, c, t, ev);
      if (!fallback) fallback = c;
      if (ok && sc > bestS) { bestS = sc; best = c; }
    }
    if (best) return best;
    if (g.bonus > 0) return { k: 'roll' };
    if (g.history.length) return { k: 'undo' };
    return fallback;
  }
  return { randomGame, decide, danger };
})(typeof Engine !== 'undefined' ? Engine : require('./engine.js'));
if (typeof module !== 'undefined') module.exports = AI;
