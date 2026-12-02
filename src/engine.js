/* ===== Dhayam rules engine (pure, no DOM) ===== */
const Engine = (() => {
  const COLORS = ['amber', 'blue', 'red', 'green'];     // default coin colour per seat k: 0 bottom, 1 left, 2 top, 3 right (turn order)
  const ALL_COLORS = ['amber', 'blue', 'red', 'green', 'diamond', 'pearl', 'black', 'violet', 'pink', 'lavender'];
  const THROWS = [1, 2, 3, 4, 5, 6, 12];
  const BASE = -1, LAST_LOOP = 51, POINT9 = 57, DONE = 58, HOME_COL_END = 4;
  const EXTRA_ROLL = new Set([1, 5, 6, 12]);

  // Orange/gold (bottom) path, steps 0..51 as [col,row]
  const P0 = [[6,8],[6,9],[6,10],[6,11],[6,12],[5,12],[5,11],[5,10],[5,9],[5,8],[4,8],
    [4,7],[3,7],[2,7],[1,7],[0,7],[0,6],[0,5],[1,5],[2,5],[3,5],[4,5],[4,4],
    [5,4],[5,3],[5,2],[5,1],[5,0],[6,0],[7,0],[7,1],[7,2],[7,3],[7,4],[8,4],
    [8,5],[9,5],[10,5],[11,5],[12,5],[12,6],[12,7],[11,7],[10,7],[9,7],[8,7],[8,8],
    [7,8],[7,9],[7,10],[7,11],[7,12]];
  const SAFE = new Set(['4,4','8,4','4,8','8,8','6,0','0,6','12,6','6,12']);
  function rotCell(c, r, k) { for (let i = 0; i < k; i++) { const t = c; c = 12 - r; r = t; } return [c, r]; }
  const CELL = COLORS.map((_, k) => P0.map(([c, r]) => rotCell(c, r, k)));
  const cellKey = (k, step) => CELL[k][step].join(',');
  const isSafeStep = (k, step) => SAFE.has(cellKey(k, step));
  const onLoop = s => s >= 0 && s <= LAST_LOOP;

  const clone = o => JSON.parse(JSON.stringify(o));
  const emptyTally = () => ({1:0,2:0,3:0,4:0,5:0,6:0,12:0});
  const tallyTotal = t => THROWS.reduce((a, v) => a + t[v], 0);
  const comboKey = c => c.slice().sort((a, b) => a - b).join('+');

  function newGame(seats) {
    const players = seats.map(s => ({ seat: s.seat, color: s.color || COLORS[s.seat], name: s.name, auto: !!s.auto,
      coins: [BASE,BASE,BASE,BASE,BASE,BASE], pair: [-1,-1,-1,-1,-1,-1], opened: false, struck: false, rank: null }));
    players.sort((a, b) => a.seat - b.seat);
    return { players, turn: 0, phase: 'roll', tally: emptyTally(), round: [], bonus: 0,
      forbidden: [], strikes: [], history: [], redo: [], ranks: [], over: false,
      msg: `${players[0].name}: roll the dhayakattai`, lastRoll: null };
  }
  const cur = g => g.players[g.turn];
  const snap = g => clone({ players: g.players, tally: g.tally, bonus: g.bonus, phase: g.phase, ranks: g.ranks, over: g.over, msg: g.msg, strikes: g.strikes });
  function restore(g, s) { Object.assign(g, clone(s)); }

  // ---------- units ----------
  const isSingle = (p, i) => !p.pair || p.pair[i] < 0;
  function singlesAt(p, step) { const r = []; p.coins.forEach((c, i) => { if (c === step && isSingle(p, i)) r.push(i); }); return r; }
  function jodusAt(p, step) { const r = []; p.coins.forEach((c, i) => { if (c === step && !isSingle(p, i) && p.pair[i] > i) r.push([i, p.pair[i]]); }); return r; }
  function jodusOf(p) { const r = []; p.coins.forEach((c, i) => { if (!isSingle(p, i) && p.pair[i] > i) r.push({ step: c, a: i, b: p.pair[i] }); }); return r; }

  // ---------- single-coin moves ----------
  function legalMovesFor(p, t, forbidden) {
    const res = [], seen = new Set();
    const inBase = p.coins.some(c => c === BASE);
    p.coins.forEach((s, i) => {
      if (!isSingle(p, i) || seen.has(s)) return; seen.add(s);
      let to = null;
      if (s === BASE) { if (t === 1 || t === 5) to = 0; }
      else if (s < DONE) {
        if (t === 1 && inBase) return;                   // dhayam goes to the base coins first
        const n = s + t;
        if (n <= DONE && (p.struck || n <= LAST_LOOP)) to = n;
      }
      if (to === null) return;
      if (forbidden && forbidden.includes(`${s}:${t}`)) return;
      res.push({ kind: 'move', from: s, to, t });
    });
    return res;
  }
  function canAll6(p, tally) { return p.coins.every(c => c === BASE) && tally[1] > 0 && tally[5] > 0; }

  // ---------- jodu ----------
  // starting points for a jodu move: existing jodus, or 2+ single coins on the same home-column square
  function joduSources(p) {
    const src = new Map();   // step -> 'jodu' | 'form'
    jodusOf(p).forEach(j => { if (j.step < DONE) src.set(j.step, 'jodu'); });
    for (let s = 0; s <= HOME_COL_END; s++) if (!src.has(s) && singlesAt(p, s).length >= 2) src.set(s, 'form');
    return src;
  }
  // every sub-multiset of the tally with an even total (no 1s while coins wait in the centre)
  function evenCombos(tally, noOnes) {
    const vals = THROWS.filter(v => tally[v] > 0 && !(noOnes && v === 1)), out = [];
    (function rec(i, acc, sum) {
      if (i === vals.length) { if (acc.length && sum % 2 === 0) out.push(acc.slice()); return; }
      const v = vals[i];
      for (let n = 0; n <= tally[v]; n++) { for (let k = 0; k < n; k++) acc.push(v); rec(i + 1, acc, sum + v * n); for (let k = 0; k < n; k++) acc.pop(); }
    })(0, [], 0);
    return out;
  }
  function joduTarget(p, from, combo) {
    const h = combo.reduce((a, b) => a + b, 0) / 2; const to = from + h;
    if (to > DONE) return null; if (!p.struck && to > LAST_LOOP) return null; return to;
  }
  function legalJoduMoves(p, tally, forbidden, onlyFrom) {
    const res = []; const src = joduSources(p); if (!src.size) return res;
    const inBase = p.coins.some(c => c === BASE);
    const combos = evenCombos(tally, inBase);
    src.forEach((kind, from) => {
      if (onlyFrom !== undefined && onlyFrom !== from) return;
      combos.forEach(combo => {
        const to = joduTarget(p, from, combo); if (to === null) return;
        if (forbidden && forbidden.includes(`J${from}:${comboKey(combo)}`)) return;
        res.push({ kind: 'jodu', from, to, combo, form: kind === 'form' });
      });
    });
    return res;
  }

  // ---------- strike resolution ----------
  function strikeVictims(g, p, to, moverIsJodu) {
    if (to === POINT9) {                                     // Dokku: one shared spot for everyone, no shelter
      const occ = [];
      g.players.forEach((q, pi) => { if (q.seat === p.seat) return;
        q.coins.forEach((c, ci) => { if (c === POINT9 && (moverIsJodu || isSingle(q, ci))) occ.push({ pi, ci, jodu: !isSingle(q, ci) }); }); });
      return occ;
    }
    if (!onLoop(to) || isSafeStep(p.seat, to)) return [];
    const key = cellKey(p.seat, to);
    const occ = [];   // {pi, ci, jodu}
    g.players.forEach((q, pi) => { if (q.seat === p.seat) return;
      q.coins.forEach((c, ci) => { if (onLoop(c) && cellKey(q.seat, c) === key) occ.push({ pi, ci, jodu: !isSingle(q, ci) }); }); });
    if (!occ.length) return [];
    const oppJodu = occ.some(o => o.jodu);
    if (moverIsJodu) return oppJodu ? occ : occ.filter(o => !o.jodu);
    if (oppJodu) return [];                                   // a single coin cannot strike under a jodu's shelter
    return occ;                                                // own jodu here or no jodu: strike all singles
  }
  function applyStrike(g, victims) {
    const seats = new Set(), out = [];
    victims.forEach(o => { const q = g.players[o.pi]; seats.add(q.seat); out.push({ seat: q.seat, from: q.coins[o.ci] });
      const partner = q.pair[o.ci]; q.coins[o.ci] = BASE; q.pair[o.ci] = -1; if (partner >= 0 && q.pair[partner] === o.ci) q.pair[partner] = -1; });
    return { struck: out, players: seats.size };
  }

  // ---------- feasibility: can ALL throws in the tally be used in some order? ----------
  function feasible(g) {
    const p = cur(g);
    const oppSingles = new Set(), oppJodus = new Set();
    g.players.forEach(q => { if (q.seat !== p.seat) q.coins.forEach((c, i) => {
      if (onLoop(c) && !isSafeStep(q.seat, c)) (isSingle(q, i) ? oppSingles : oppJodus).add(cellKey(q.seat, c)); }); });
    const strikes = (cell, isJodu) => isJodu ? (oppSingles.has(cell) || oppJodus.has(cell)) : (!oppJodus.has(cell) && oppSingles.has(cell));
    const memo = new Map(); let nodes = 0; const LIMIT = 250000;
    function rec(st) {
      if (st.coins.every(c => c === DONE)) return true;
      if (tallyTotal(st.tally) === 0) return true;
      if (++nodes > LIMIT) return true;
      const sing = [], jod = [];
      st.coins.forEach((c, i) => { if (st.pair[i] < 0) sing.push(c); else if (st.pair[i] > i) jod.push(c); });
      const key = sing.sort((a,b)=>a-b).join(',') + '/' + jod.sort((a,b)=>a-b).join(',') + '|' + (st.struck?1:0) + '|' + THROWS.map(v => st.tally[v]).join(',');
      if (memo.has(key)) return memo.get(key);
      let ok = false;
      const pp = { coins: st.coins, pair: st.pair, struck: st.struck, seat: p.seat };
      if (canAll6(pp, st.tally)) { const t2 = { ...st.tally }; t2[1]--; t2[5]--; ok = rec({ coins: [0,0,0,0,0,0], pair: st.pair.slice(), struck: st.struck, tally: t2 }); }
      for (const t of THROWS) {
        if (ok) break; if (!st.tally[t]) continue;
        for (const m of legalMovesFor(pp, t, g.forbidden)) {
          const c2 = st.coins.slice(); const ci = c2.findIndex((c, i) => c === m.from && st.pair[i] < 0); c2[ci] = m.to;
          const s2 = st.struck || (onLoop(m.to) && !isSafeStep(p.seat, m.to) && strikes(cellKey(p.seat, m.to), false));
          const t2 = { ...st.tally }; t2[t]--;
          if (rec({ coins: c2, pair: st.pair, struck: s2, tally: t2 })) { ok = true; break; }
        }
      }
      if (!ok) for (const m of legalJoduMoves(pp, st.tally, g.forbidden)) {
        const c2 = st.coins.slice(), pr = st.pair.slice();
        let a, b;
        if (m.form) { const s = []; c2.forEach((c, i) => { if (c === m.from && pr[i] < 0 && s.length < 2) s.push(i); }); [a, b] = s; pr[a] = b; pr[b] = a; }
        else { a = c2.findIndex((c, i) => c === m.from && pr[i] > i); b = pr[a]; }
        c2[a] = c2[b] = m.to;
        const s2 = st.struck || (onLoop(m.to) && !isSafeStep(p.seat, m.to) && strikes(cellKey(p.seat, m.to), true));
        const t2 = { ...st.tally }; m.combo.forEach(v => t2[v]--);
        if (rec({ coins: c2, pair: pr, struck: s2, tally: t2 })) { ok = true; break; }
      }
      memo.set(key, ok); return ok;
    }
    return rec({ coins: p.coins.slice(), pair: p.pair.slice(), struck: p.struck, tally: { ...g.tally } });
  }

  function anyMoveNow(g) {
    const p = cur(g);
    if (canAll6(p, g.tally)) return true;
    if (THROWS.some(t => g.tally[t] > 0 && legalMovesFor(p, t, g.forbidden).length > 0)) return true;
    return legalJoduMoves(p, g.tally, g.forbidden).length > 0;
  }

  // ---------- rolling ----------
  function rollValue(rand = Math.random) { const a = Math.floor(rand() * 4), b = Math.floor(rand() * 4); return { a, b, v: (a + b) === 0 ? 12 : a + b }; }
  function canRoll(g) { return !g.over && (g.phase === 'roll' || (g.phase === 'move' && g.bonus > 0 && g.round.length === 0)); }
  function applyRoll(g, r) {
    if (!canRoll(g) && g.phase !== 'rolling') throw new Error('cannot roll now');
    const p = cur(g); const ev = [];
    if (g.phase !== 'rolling') {
      if (g.phase === 'move') { g.bonus--; g.isBonusRound = true; } else g.isBonusRound = false;
      g.history = []; g.redo = [];                    // a roll is a commit point
      g.phase = 'rolling'; g.round = [];
    }
    g.round.push(r.v); g.lastRoll = r;
    if (EXTRA_ROLL.has(r.v)) { g.msg = `${r.v} — roll again`; return ev; }
    const round = g.round; g.round = [];
    if (!p.opened) {
      if (round.includes(1)) { p.opened = true; ev.push('opened'); }
      else { g.msg = `No dhayam this round (${round.join(', ')}) — throws wasted`; ev.push('wasted'); return finishRoundCheck(g, ev); }
    }
    round.forEach(v => g.tally[v]++);
    return finishRoundCheck(g, ev);
  }
  function finishRoundCheck(g, ev) {
    g.phase = 'move';
    if (tallyTotal(g.tally) === 0 && g.bonus === 0) { g.phase = 'done'; if (!ev.includes('wasted')) g.msg = 'Turn over — tap Next'; return ev; }
    if (tallyTotal(g.tally) === 0) { g.msg = `Roll your extra chance (${g.bonus} left)`; return ev; }
    if (feasible(g)) { g.msg = `${cur(g).name}: pick a number, then a coin`; return ev; }
    if (g.isBonusRound && g.strikes.length) {
      while (g.strikes.length) {
        const s = g.strikes.pop(); restore(g, s.snap); g.forbidden.push(s.key);
        if (tallyTotal(g.tally) === 0 || feasible(g)) break;
      }
      g.history = []; g.redo = []; ev.push('strikeReverted');
      if (tallyTotal(g.tally) > 0 && feasible(g)) { g.phase = 'move'; g.msg = 'Vettudhal undone: after the extra throw, not all your throws could be used. Choose another move.'; return ev; }
    }
    g.tally = emptyTally(); g.bonus = 0; g.phase = 'done';
    g.msg = 'No legal move — these throws cannot all be used, so they are cancelled. Tap Next.';
    ev.push('cancelled'); return ev;
  }

  // ---------- moving ----------
  function landing(g, p, before, to, isJodu, key, ev) {
    const victims = strikeVictims(g, p, to, isJodu);
    if (victims.length) {
      const r = applyStrike(g, victims); ev.struck = r.struck; ev.strikePlayers = r.players;
      p.struck = true; g.bonus += r.players;            // one extra roll per opponent struck on this square
      g.strikes.push({ snap: before, key });
    }
  }
  function doMove(g, from, t) {
    const p = cur(g); if (g.phase !== 'move' || !g.tally[t]) return null;
    const m = legalMovesFor(p, t, g.forbidden).find(x => x.from === from); if (!m) return null;
    const before = snap(g); g.history.push(before); g.redo = [];
    const ci = p.coins.findIndex((c, i) => c === from && isSingle(p, i));
    p.coins[ci] = m.to; g.tally[t]--;
    const ev = { type: 'move', seat: p.seat, from, to: m.to, t, struck: [], jodu: false };
    landing(g, p, before, m.to, false, `${from}:${t}`, ev);
    if (m.to === DONE) ev.finished = true;
    afterAction(g, ev); return ev;
  }
  function doJodu(g, from, combo) {
    const p = cur(g); if (g.phase !== 'move') return null;
    const key = comboKey(combo);
    const m = legalJoduMoves(p, g.tally, g.forbidden, from).find(x => comboKey(x.combo) === key); if (!m) return null;
    const before = snap(g); g.history.push(before); g.redo = [];
    let a, b;
    if (m.form) { const s = singlesAt(p, from); [a, b] = s; p.pair[a] = b; p.pair[b] = a; }
    else { [a, b] = jodusAt(p, from)[0]; }
    p.coins[a] = p.coins[b] = m.to; combo.forEach(v => g.tally[v]--);
    const ev = { type: 'move', seat: p.seat, from, to: m.to, combo, struck: [], jodu: true, formed: m.form };
    landing(g, p, before, m.to, true, `J${from}:${key}`, ev);
    if (m.to === DONE) ev.finished = true;
    afterAction(g, ev); return ev;
  }
  function doAll6(g) {
    const p = cur(g); if (g.phase !== 'move' || !canAll6(p, g.tally)) return null;
    g.history.push(snap(g)); g.redo = [];
    p.coins = [0,0,0,0,0,0]; p.pair = [-1,-1,-1,-1,-1,-1]; g.tally[1]--; g.tally[5]--;
    const ev = { type: 'all6', seat: p.seat }; afterAction(g, ev); return ev;
  }
  function afterAction(g, ev) {
    const p = cur(g);
    if (p.coins.every(c => c === DONE)) {
      p.rank = g.ranks.length + 1; g.ranks.push(p.seat); g.tally = emptyTally(); g.bonus = 0; g.phase = 'done'; ev.won = true;
      const left = g.players.filter(q => q.rank === null);
      if (left.length <= 1) { left.forEach(q => { q.rank = g.ranks.length + 1; g.ranks.push(q.seat); }); g.over = true; g.msg = `${p.name} finishes! Game over.`; }
      else g.msg = `${p.name} finishes in position ${p.rank}! Tap Next.`;
      return;
    }
    const left = tallyTotal(g.tally);
    if (left === 0 && g.bonus === 0) { g.phase = 'done'; g.msg = 'All throws used — tap Next'; }
    else if (left === 0) g.msg = `வெட்டு! Throw your extra turn (${g.bonus})`;
    else if (!anyMoveNow(g)) g.msg = g.bonus > 0 ? `Roll your extra chance first (${g.bonus})` : 'This order leaves a throw unusable — tap Undo and try another order';
    else g.msg = g.bonus > 0 ? `வெட்டு! ${g.bonus} extra throw${g.bonus > 1 ? 's' : ''} waiting — use your throws or roll` : 'Pick a number, then a coin';
  }
  function undo(g) { if (!g.history.length) return false; g.redo.push(snap(g)); restore(g, g.history.pop()); return true; }
  function redo(g) { if (!g.redo.length) return false; g.history.push(snap(g)); restore(g, g.redo.pop()); return true; }
  function canNext(g) { return !g.over && g.phase === 'done' && g.round.length === 0; }
  function next(g) {
    if (!canNext(g)) return false;
    const n = g.players.length; let i = g.turn;
    do { i = (i + 1) % n; } while (g.players[i].rank !== null);
    g.turn = i; g.phase = 'roll'; g.tally = emptyTally(); g.bonus = 0; g.round = [];
    g.forbidden = []; g.strikes = []; g.history = []; g.redo = [];
    g.msg = `${cur(g).name}: roll the dhayakattai`; return true;
  }
  function migrate(g) { g.players.forEach(p => { if (!p.pair) p.pair = [-1,-1,-1,-1,-1,-1]; }); return g; }

  return { COLORS, ALL_COLORS, THROWS, BASE, LAST_LOOP, POINT9, DONE, HOME_COL_END, CELL, SAFE, P0, rotCell, cellKey, isSafeStep,
    newGame, cur, legalMovesFor, legalJoduMoves, joduSources, evenCombos, comboKey, canAll6, feasible, anyMoveNow,
    rollValue, canRoll, applyRoll, doMove, doJodu, doAll6, undo, redo, canNext, next, tallyTotal, isSingle, singlesAt, jodusAt, jodusOf,
    strikeVictims, clone, migrate };
})();
if (typeof module !== 'undefined') module.exports = Engine;
