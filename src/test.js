const E = require('./engine.js');
let pass=0, fail=0;
const ok=(c,m)=>{ if(c){pass++;} else {fail++; console.log('FAIL:',m);} };
const R = v => { const map={12:[0,0],1:[1,0],2:[1,1],3:[2,1],4:[2,2],5:[3,2],6:[3,3]}; const [a,b]=map[v]; return {a,b,v}; };
const roll=(g,...vs)=>vs.forEach(v=>E.applyRoll(g,R(v)));
const G=(n=4)=>E.newGame([0,1,2,3].slice(0,n).map(s=>({seat:s,name:E.COLORS[s]})));

// 1. path & safe
ok(E.CELL[0].length===52,'path len');
ok(E.isSafeStep(0,4)&&E.isSafeStep(0,10)&&E.isSafeStep(0,46)&&!E.isSafeStep(0,51),'safe steps');
ok(E.CELL[1][0].join()==='4,6' && E.CELL[2][0].join()==='6,4' && E.CELL[3][0].join()==='8,6','start cells rotate');
// every player's loop visits each outer cell once
const all=new Set(E.CELL[0].slice(4).map(c=>c.join())); ok(E.CELL[1].slice(5,47).every(c=>all.has(c.join())),'shared loop');

// 2. opening: no dhayam -> wasted
let g=G(); roll(g,6,3); ok(g.phase==='done' && E.tallyTotal(g.tally)===0,'no dhayam wasted');
// opening with 6,6,1,3 -> all count
g=G(); roll(g,6,6,1,3); ok(g.players[0].opened && g.tally[6]===2 && g.tally[1]===1 && g.tally[3]===1,'opening round counts all');
// all6 option: 1 and 5 same round
g=G(); roll(g,1,5,2); ok(E.canAll6(g.players[0],g.tally),'all6 available');
E.doAll6(g); ok(g.players[0].coins.every(c=>c===0)&&g.tally[2]===1,'all6 applied');
E.doMove(g,0,2); ok(g.phase==='done','all used -> done');

// 3. dhayam priority to base coins
g=G(); g.players[0].opened=true; g.players[0].coins=[-1,10,-1,-1,-1,-1];
roll(g,1,3); ok(!E.legalMovesFor(g.players[0],1,[]).some(m=>m.from===10),'1 only for base coin');
ok(E.legalMovesFor(g.players[0],1,[]).some(m=>m.from===-1),'1 brings out');
// 5 can bring out or move
ok(E.legalMovesFor(g.players[0],5,[]).length===2,'5 two options');

// 4. must strike before passing point 3 (step 51)
g=G(); let p=g.players[0]; p.opened=true; p.coins=[48,58,58,58,58,58]; p.struck=false;
ok(E.legalMovesFor(p,3,[]).length===1 && E.legalMovesFor(p,4,[]).length===0,'cannot pass 3 without strike');
p.struck=true; ok(E.legalMovesFor(p,4,[]).length===1,'can pass after strike');
// exact finish: from 52 (point4) 6 finishes; from 53, 6 not allowed; from 57 only 1
p.coins=[52,58,58,58,58,58]; ok(E.legalMovesFor(p,6,[])[0].to===58,'p4 + 6 finishes');
p.coins=[53,58,58,58,58,58]; ok(E.legalMovesFor(p,6,[]).length===0,'p5 + 6 overshoot');
p.coins=[57,58,58,58,58,58]; ok(E.legalMovesFor(p,1,[]).length===1 && E.legalMovesFor(p,2,[]).length===0,'p9 needs 1');

// 5. user's example: 5 in base, one coin near 3, not struck, throws 6 and 4 -> cancelled
g=G(); p=g.players[0]; p.opened=true; p.coins=[47,-1,-1,-1,-1,-1];
roll(g,6,4); ok(g.phase==='done' && E.tallyTotal(g.tally)===0 && /cancelled/.test(g.msg),'all-or-nothing cancel');

// 6. strike gives extra roll; undo before roll removes it
g=G(); p=g.players[0]; p.opened=true; p.coins=[11,58,58,58,58,58];
g.players[1].coins=[5,-1,-1,-1,-1,-1];   // blue step5 = cell?
const target = E.CELL[1][5].join(); const gstep = E.CELL[0].findIndex(c=>c.join()===target);
p.coins=[gstep-3,58,58,58,58,58]; p.struck=false;
roll(g,3); ok(g.tally[3]===1,'tally 3');
let ev=E.doMove(g,gstep-3,3); ok(ev && ev.struck.length===1 && g.bonus===1 && g.players[1].coins[0]===-1,'strike works, bonus 1');
ok(E.canRoll(g),'can roll bonus');
E.undo(g); ok(g.bonus===0 && g.players[1].coins[0]===5 && g.strikes.length===0,'undo strike before roll');
E.redo(g); ok(g.bonus===1 && g.strikes.length===1,'redo strike');
// roll bonus: commit; undo blocked
roll(g,2); ok(g.history.length===0,'roll is commit point');
// strike on safe square not allowed
g=G(); p=g.players[0]; p.opened=true;
const safeCell=E.CELL[0][10].join(); const bstep=E.CELL[1].findIndex(c=>c.join()===safeCell);
g.players[1].coins=[bstep,-1,-1,-1,-1,-1]; p.coins=[8,58,58,58,58,58];
roll(g,2); ev=E.doMove(g,8,2); ok(ev.struck.length===0 && g.players[1].coins[0]===bstep,'no strike on safe square');

// 7. strike revert
g=G(); p=g.players[0]; p.opened=true; p.struck=true; p.coins=[48,56,58,58,58,58];
const bcell=E.CELL[0][50].join(); const bst=E.CELL[1].findIndex(c=>c.join()===bcell);
g.players[1].coins=[bst,58,58,58,58,58];
roll(g,2); ev=E.doMove(g,48,2); ok(ev.struck.length===1&&g.bonus===1,'strike before revert');
roll(g,12,12,3);
ok(/Strike reverted/.test(g.msg) && g.tally[2]===1 && g.forbidden.includes('48:2') && g.players[1].coins[0]===bst && g.players[0].coins[0]===48,'strike reverted with alternative');
ok(E.legalMovesFor(g.players[0],2,g.forbidden).every(m=>m.from!==48),'forbidden move blocked');
E.doMove(g,56,2); ok(g.players[0].coins.includes(58) && g.phase==='done','alternative used');
// revert with no alternative -> cancelled
g=G(); p=g.players[0]; p.opened=true; p.struck=true; p.coins=[48,57,58,58,58,58];
g.players[1].coins=[bst,58,58,58,58,58];
roll(g,2); E.doMove(g,48,2); roll(g,12,12,3);
ok(g.phase==='done' && /No legal move/.test(g.msg) && g.players[1].coins[0]===bst,'revert then no legal move');

// 8. win: last coin at 57, roll 1 and others -> wins, rest ignored
g=G(2); p=g.players[0]; p.opened=true; p.struck=true; p.coins=[57,58,58,58,58,58];
roll(g,6,1,5,3); E.doMove(g,57,1); ok(p.rank===1 && g.over,'win with dhayam ignores rest');

// 9. next skips finished players
g=G(3); g.players[1].rank=1; g.ranks=[1]; g.phase='done'; E.next(g); ok(g.turn===2,'skip finished');

// 10. random self-play stress: no exceptions, game ends
let tot=0; for (let game=0; game<100; game++){
  const g=G(4); let steps=0;
  while(!g.over && steps<400000){
    steps++;
    if (E.canRoll(g) && (g.phase==='roll' || Math.random()<0.5)) { E.applyRoll(g,E.rollValue()); continue; }
    if (g.phase==='rolling') { E.applyRoll(g,E.rollValue()); continue; }
    if (g.phase==='move'){
      const P=E.cur(g); const opts=[];
      if (E.canAll6(P,g.tally)) opts.push(()=>E.doAll6(g));
      for (const t of E.THROWS) if (g.tally[t]) for (const m of E.legalMovesFor(P,t,g.forbidden)) opts.push(()=>E.doMove(g,m.from,t));
      if (opts.length) { // prefer moves that keep all throws usable (like a sensible player)
        const order=opts.map((f,i)=>i).sort(()=>Math.random()-.5); let done=false;
        for(const i of order){ const snapG=E.clone(g); opts[i](); if(E.tallyTotal(g.tally)===0||E.feasible(g)||E.canRoll(g)){done=true;break;} Object.keys(g).forEach(k=>delete g[k]); Object.assign(g,snapG); }
        if(!done) opts[order[0]]();
      }
      else if (E.canRoll(g)) E.applyRoll(g,E.rollValue());
      else { if(!E.undo(g)) { console.log('STUCK', JSON.stringify({t:g.tally,c:P.coins,b:g.bonus,msg:g.msg})); break; } }
      continue;
    }
    if (E.canNext(g)) E.next(g);
  }
  if(!g.over){ fail++; console.log('game',game,'did not finish',steps, JSON.stringify(g.players.map(q=>[q.coins,q.opened,q.struck,q.rank])), g.phase, g.msg); break; }
  tot+=steps;
  if(game===0) console.log('   sample game finished in',steps,'actions; ranks',g.ranks);
}
console.log('avg actions/game', tot/100); console.log(`passed ${pass}, failed ${fail}`);
