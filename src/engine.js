/* ===== Dhayam rules engine (pure, no DOM) ===== */
const Engine = (() => {
  const COLORS = ['gold', 'blue', 'red', 'green'];      // seat k: 0 bottom, 1 left, 2 top, 3 right (turn order)
  const THROWS = [1, 2, 3, 4, 5, 6, 12];
  const BASE = -1, LAST_LOOP = 51, POINT9 = 57, DONE = 58;
  const EXTRA_ROLL = new Set([1, 5, 6, 12]);

  // Orange/gold (bottom) path, steps 0..51 as [col,row]
  const P0 = [[6,8],[6,9],[6,10],[6,11],[6,12],[5,12],[5,11],[5,10],[5,9],[5,8],[4,8],
    [4,7],[3,7],[2,7],[1,7],[0,7],[0,6],[0,5],[1,5],[2,5],[3,5],[4,5],[4,4],
    [5,4],[5,3],[5,2],[5,1],[5,0],[6,0],[7,0],[7,1],[7,2],[7,3],[7,4],[8,4],
    [8,5],[9,5],[10,5],[11,5],[12,5],[12,6],[12,7],[11,7],[10,7],[9,7],[8,7],[8,8],
    [7,8],[7,9],[7,10],[7,11],[7,12]];
  const SAFE = new Set(['4,4','8,4','4,8','8,8','6,0','0,6','12,6','6,12']);
  function rotCell(c, r, k) { for (let i = 0; i < k; i++) { const t = c; c = 12 - r; r = t; } return [c, r]; }
  const CELL = COLORS.map((_, k) => P0.map(([c, r]) => rotCell(c, r, k)));   // CELL[k][step] -> [c,r]
  const cellKey = (k, step) => CELL[k][step].join(',');
  const isSafeStep = (k, step) => SAFE.has(cellKey(k, step));

  const clone = o => JSON.parse(JSON.stringify(o));
  const emptyTally = () => ({1:0,2:0,3:0,4:0,5:0,6:0,12:0});
  const tallyTotal = t => THROWS.reduce((a, v) => a + t[v], 0);

  function newGame(seats) {          // seats: [{seat:0..3, name}]
    const players = seats.map(s => ({ seat: s.seat, color: COLORS[s.seat], name: s.name,
      coins: [BASE,BASE,BASE,BASE,BASE,BASE], opened: false, struck: false, rank: null }));
    players.sort((a, b) => a.seat - b.seat);
    return { players, turn: 0, phase: 'roll', tally: emptyTally(), round: [], bonus: 0,
      forbidden: [], strikes: [], history: [], redo: [], ranks: [], over: false,
      msg: `${players[0].name}: roll the dhayakattai`, lastRoll: null, events: [] };
  }

  const cur = g => g.players[g.turn];
  const snap = g => clone({ players: g.players, tally: g.tally, bonus: g.bonus, phase: g.phase, ranks: g.ranks, over: g.over, msg: g.msg, strikes: g.strikes });
  function restore(g, s) { Object.assign(g, clone(s)); }

  // ---------- move generation ----------
  // returns list of {kind:'move'|'all6', from, to, t}
  function legalMovesFor(p, t, forbidden) {
    const res = [], seen = new Set();
    const inBase = p.coins.some(c => c === BASE);
    for (const s of p.coins) {
      if (seen.has(s)) continue; seen.add(s);
      let to = null;
      if (s === BASE) { if (t === 1 || t === 5) to = 0; }
      else if (s < DONE) {
        if (t === 1 && inBase) continue;                 // dhayam goes to the base coins first
        const n = s + t;
        if (n <= DONE && (p.struck || n <= LAST_LOOP)) to = n;
      }
      if (to === null) continue;
      if (forbidden && forbidden.includes(`${s}:${t}`)) continue;
      res.push({ kind: 'move', from: s, to, t });
    }
    return res;
  }
  function canAll6(p, tally) { return p.coins.every(c => c === BASE) && tally[1] > 0 && tally[5] > 0; }

  function opponentsAt(g, k, step) {            // returns [{pi, ci}]
    if (step < 0 || step > LAST_LOOP) return [];
    const key = cellKey(k, step), out = [];
    g.players.forEach((q, pi) => {
      if (q.seat === k) return;
      q.coins.forEach((c, ci) => { if (c >= 0 && c <= LAST_LOOP && cellKey(q.seat, c) === key) out.push({ pi, ci }); });
    });
    return out;
  }

  // ---------- feasibility: can ALL throws in the tally be used (in some order)? ----------
  function feasible(g) {
    const p = cur(g);
    const strikeCells = new Set();               // cells (absolute) holding opponent coins on non-safe squares
    g.players.forEach(q => { if (q.seat !== p.seat) q.coins.forEach(c => {
      if (c >= 0 && c <= LAST_LOOP && !isSafeStep(q.seat, c)) strikeCells.add(cellKey(q.seat, c)); }); });
    const memo = new Map(); let nodes = 0; const LIMIT = 300000;
    function rec(coins, struck, tally) {
      if (coins.every(c => c === DONE)) return true;
      if (tallyTotal(tally) === 0) return true;
      if (++nodes > LIMIT) return true;            // give the benefit of the doubt on huge searches
      const key = coins.slice().sort((a,b)=>a-b).join(',') + '|' + (struck?1:0) + '|' + THROWS.map(v => tally[v]).join(',');
      if (memo.has(key)) return memo.get(key);
      let ok = false;
      const pp = { coins, struck };
      if (canAll6(pp, tally)) {
        const t2 = { ...tally }; t2[1]--; t2[5]--;
        ok = rec([0,0,0,0,0,0], struck, t2);
      }
      for (const t of THROWS) {
        if (ok) break;
        if (!tally[t]) continue;
        for (const m of legalMovesFor(pp, t, g.forbidden)) {
          const c2 = coins.slice(); c2[c2.indexOf(m.from)] = m.to;
          const s2 = struck || (m.to <= LAST_LOOP && strikeCells.has(cellKey(p.seat, m.to)));
          const t2 = { ...tally }; t2[t]--;
          if (rec(c2, s2, t2)) { ok = true; break; }
        }
      }
      memo.set(key, ok); return ok;
    }
    return rec(p.coins.slice(), p.struck, { ...g.tally });
  }

  function anyMoveNow(g) {
    const p = cur(g);
    if (canAll6(p, g.tally)) return true;
    return THROWS.some(t => g.tally[t] > 0 && legalMovesFor(p, t, g.forbidden).length > 0);
  }

  // ---------- rolling ----------
  function rollValue(rand = Math.random) {
    const a = Math.floor(rand() * 4), b = Math.floor(rand() * 4);
    return { a, b, v: (a + b) === 0 ? 12 : a + b };
  }

  function canRoll(g) { return !g.over && (g.phase === 'roll' || (g.phase === 'move' && g.bonus > 0 && g.round.length === 0)); }

  // apply one throw; returns events
  function applyRoll(g, r) {
    if (!canRoll(g) && g.phase !== 'rolling') throw new Error('cannot roll now');
    const p = cur(g); const ev = [];
    if (g.phase !== 'rolling') {                     // starting a new round
      if (g.phase === 'move') { g.bonus--; g.isBonusRound = true; } else g.isBonusRound = false;
      g.history = []; g.redo = [];                   // a roll is a commit point: no undo past it
      g.phase = 'rolling'; g.round = [];
    }
    g.round.push(r.v); g.lastRoll = r;
    if (EXTRA_ROLL.has(r.v)) { g.msg = `${r.v} — roll again`; return ev; }
    // round ends
    const round = g.round; g.round = [];
    if (!p.opened) {
      if (round.includes(1)) { p.opened = true; ev.push('opened'); }
      else {
        g.msg = `No dhayam this round (${round.join(', ')}) — throws wasted`;
        ev.push('wasted');
        return finishRoundCheck(g, ev);
      }
    }
    round.forEach(v => g.tally[v]++);
    return finishRoundCheck(g, ev);
  }

  function finishRoundCheck(g, ev) {
    g.phase = 'move';
    if (tallyTotal(g.tally) === 0 && g.bonus === 0) { g.phase = 'done'; if (!ev.includes('wasted')) g.msg = 'Turn over — tap Next'; return ev; }
    if (tallyTotal(g.tally) === 0) { g.msg = `Roll your extra chance (${g.bonus} left)`; return ev; }
    if (feasible(g)) { g.msg = `${cur(g).name}: pick a number, then a coin`; return ev; }
    // not every throw can be used
    if (g.isBonusRound && g.strikes.length) {
      let reverted = 0;
      while (g.strikes.length) {
        const s = g.strikes.pop();
        restore(g, s.snap);
        g.forbidden.push(s.key); reverted++;
        if (tallyTotal(g.tally) === 0 || feasible(g)) break;
      }
      g.history = []; g.redo = [];
      ev.push('strikeReverted');
      if (tallyTotal(g.tally) > 0 && feasible(g)) {
        g.phase = 'move';
        g.msg = `Strike reverted: after the extra roll, not all your throws could be used. Choose another move.`;
        return ev;
      }
    }
    // no way to use all throws -> cancel everything left
    g.tally = emptyTally(); g.bonus = 0; g.phase = 'done';
    g.msg = 'No legal move — these throws cannot all be used, so they are cancelled. Tap Next.';
    ev.push('cancelled');
    return ev;
  }

  // ---------- moving ----------
  function doMove(g, from, t) {
    const p = cur(g); if (g.phase !== 'move' || !g.tally[t]) return null;
    const m = legalMovesFor(p, t, g.forbidden).find(x => x.from === from);
    if (!m) return null;
    const before = snap(g);
    g.history.push(before); g.redo = [];
    const ci = p.coins.indexOf(from);
    p.coins[ci] = m.to; g.tally[t]--;
    const ev = { type: 'move', seat: p.seat, from, to: m.to, t, struck: [] };
    if (m.to <= LAST_LOOP && !isSafeStep(p.seat, m.to)) {
      const opp = opponentsAt(g, p.seat, m.to);
      if (opp.length) {
        opp.forEach(o => { ev.struck.push({ seat: g.players[o.pi].seat, from: g.players[o.pi].coins[o.ci] }); g.players[o.pi].coins[o.ci] = BASE; });
        p.struck = true; g.bonus += opp.length;
        g.strikes.push({ snap: before, key: `${from}:${t}` });
      }
    }
    if (m.to === DONE) ev.finished = true;
    afterAction(g, ev);
    return ev;
  }

  function doAll6(g) {
    const p = cur(g); if (g.phase !== 'move' || !canAll6(p, g.tally)) return null;
    g.history.push(snap(g)); g.redo = [];
    p.coins = [0,0,0,0,0,0]; g.tally[1]--; g.tally[5]--;
    const ev = { type: 'all6', seat: p.seat };
    afterAction(g, ev); return ev;
  }

  function afterAction(g, ev) {
    const p = cur(g);
    if (p.coins.every(c => c === DONE)) {
      p.rank = g.ranks.length + 1; g.ranks.push(p.seat);
      g.tally = emptyTally(); g.bonus = 0; g.phase = 'done';
      ev.won = true;
      const left = g.players.filter(q => q.rank === null);
      if (left.length <= 1) { left.forEach(q => { q.rank = g.ranks.length + 1; g.ranks.push(q.seat); }); g.over = true; g.msg = `${p.name} finishes! Game over.`; }
      else g.msg = `${p.name} finishes in position ${p.rank}! Tap Next.`;
      return;
    }
    const left = tallyTotal(g.tally);
    if (left === 0 && g.bonus === 0) { g.phase = 'done'; g.msg = 'All throws used — tap Next'; }
    else if (left === 0) g.msg = `You struck! Roll your extra chance (${g.bonus})`;
    else if (!anyMoveNow(g)) g.msg = g.bonus > 0 ? `Roll your extra chance first (${g.bonus})` : 'This order leaves a throw unusable — tap Undo and try another order';
    else g.msg = g.bonus > 0 ? `Strike! ${g.bonus} extra roll${g.bonus>1?'s':''} waiting — use throws or roll` : 'Pick a number, then a coin';
  }

  function undo(g) { if (!g.history.length) return false; g.redo.push(snap(g)); const s = g.history.pop(); restore(g, s); return true; }
  function redo(g) { if (!g.redo.length) return false; g.history.push(snap(g)); restore(g, g.redo.pop()); return true; }
  function canNext(g) { return !g.over && g.phase === 'done' && g.round.length === 0; }
  function next(g) {
    if (!canNext(g)) return false;
    const n = g.players.length; let i = g.turn;
    do { i = (i + 1) % n; } while (g.players[i].rank !== null);
    g.turn = i; g.phase = 'roll'; g.tally = emptyTally(); g.bonus = 0; g.round = [];
    g.forbidden = []; g.strikes = []; g.history = []; g.redo = [];
    g.msg = `${cur(g).name}: roll the dhayakattai`;
    return true;
  }

  return { COLORS, THROWS, BASE, LAST_LOOP, POINT9, DONE, CELL, SAFE, P0, rotCell, cellKey, isSafeStep,
    newGame, cur, legalMovesFor, canAll6, feasible, anyMoveNow, rollValue, canRoll, applyRoll,
    doMove, doAll6, undo, redo, canNext, next, tallyTotal, opponentsAt, clone };
})();
if (typeof module !== 'undefined') module.exports = Engine;
