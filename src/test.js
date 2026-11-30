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
ok(/Vettudhal undone/.test(g.msg) && g.tally[2]===1 && g.forbidden.includes('48:2') && g.players[1].coins[0]===bst && g.players[0].coins[0]===48,'strike reverted with alternative');
ok(E.legalMovesFor(g.players[0],2,g.forbidden).every(m=>m.from!==48),'forbidden move blocked');
E.doMove(g,56,2); ok(g.players[0].coins.includes(58) && g.phase==='done','alternative used');
// revert with no alternative -> cancelled
g=G(); p=g.players[0]; p.opened=true; p.struck=true; p.coins=[48,57,58,58,58,58];
g.players[1].coins=[bst,58,58,58,58,58];
roll(g,2); E.doMove(g,48,2); roll(g,12,12,3);
ok(g.phase==='done' && /No legal move/.test(g.msg) && g.players[1].coins[0]===bst,'revert then no legal move');


// ===== JODU =====
const cellStep=(seat,cell)=>E.CELL[seat].findIndex(c=>c.join()===cell);
ok(E.evenCombos({1:1,2:0,3:1,4:0,5:1,6:0,12:0}).map(E.comboKey).sort().join(' ')==='1+3 1+5 3+5','even combos of 1,3,5');
ok(E.evenCombos({1:1,2:1,3:1,4:0,5:0,6:0,12:0}).map(E.comboKey).includes('1+2+3'),'1+2+3 allowed');
// form jodu from two coins at step 0
g=G(); p=g.players[0]; p.opened=true; p.coins=[0,0,-1,58,58,58]; roll(g,6,4);  // tally 6,4 ; base has coin -> 1 excluded anyway
let jm=E.legalJoduMoves(p,g.tally,[]);
ok(jm.some(m=>m.from===0&&E.comboKey(m.combo)==='6'&&m.to===3&&m.form),'form jodu with 6 -> 3');
ok(jm.some(m=>E.comboKey(m.combo)==='4+6'&&m.to===5),'6+4 -> 5');
ev=E.doJodu(g,0,[6,4]); p=g.players[0];
ok(ev && p.coins[0]===5 && p.coins[1]===5 && p.pair[0]===1 && p.pair[1]===0,'jodu formed and moved');
ok(E.legalMovesFor(p,3,[]).every(m=>m.from!==5),'jodu coins cannot move alone');
// odd single throw cannot move jodu
g=G(); p=g.players[0]; p.opened=true; p.coins=[10,10,58,58,58,58]; p.pair=[1,0,-1,-1,-1,-1];
g.phase='move'; g.tally={1:0,2:0,3:1,4:0,5:0,6:0,12:0};
ok(E.legalJoduMoves(p,g.tally,[]).length===0 && !E.feasible(g),'odd throw unusable by jodu');
g.tally={1:0,2:0,3:1,4:0,5:1,6:0,12:0}; ok(E.legalJoduMoves(p,g.tally,[]).some(m=>m.to===14),'5+3 -> 4');
// jodu cannot form outside home column
g=G(); p=g.players[0]; p.coins=[10,10,58,58,58,58]; ok(E.joduSources(p).size===0,'no jodu forming outside home column');
// 1 excluded while base has coins
g=G(); p=g.players[0]; p.coins=[2,2,-1,58,58,58]; ok(!E.legalJoduMoves(p,{1:2,2:0,3:0,4:0,5:0,6:0,12:0},[]).length,'1s reserved for base');
// jodu finish from 57
g=G(); p=g.players[0]; p.struck=true; p.coins=[57,57,58,58,58,58]; p.pair=[1,0,-1,-1,-1,-1];
ok(E.legalJoduMoves(p,{1:2,2:0,3:0,4:0,5:0,6:0,12:0},[]).some(m=>m.to===58),'two 1s finish jodu');
ok(E.legalJoduMoves(p,{1:0,2:1,3:0,4:0,5:0,6:0,12:0},[]).some(m=>m.to===58),'a 2 finishes jodu');
ok(!E.legalJoduMoves(p,{1:0,2:0,3:0,4:1,5:0,6:0,12:0},[]).length,'4 overshoots');
// shelter: blue jodu on gold step 13 (non-safe). gold single lands -> no strike
const C13=E.CELL[0][13].join(), b13=cellStep(1,C13), r13=cellStep(2,C13), gr13=cellStep(3,C13);
ok(!E.isSafeStep(0,13),'13 not safe');
g=G(); p=g.players[0]; p.opened=true; p.coins=[11,58,58,58,58,58];
g.players[1].coins=[b13,b13,-1,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1];
roll(g,2); ev=E.doMove(g,11,2);
ok(ev.struck.length===0 && g.bonus===0 && g.players[1].coins[0]===b13 && g.players[0].coins[0]===13,'single rests under opponent jodu');
// another opponent single (red) lands there -> sheltered gold protected, red rests too
g.turn=2; g.phase='roll'; g.tally={1:0,2:0,3:0,4:0,5:0,6:0,12:0}; g.bonus=0; g.strikes=[]; g.history=[];
p=g.players[2]; p.opened=true; p.coins[0]=r13-3; g.players[2].coins=[r13-3,-1,-1,-1,-1,-1];
roll(g,3); ev=E.doMove(g,r13-3,3);
ok(ev && ev.struck.length===0 && g.players[0].coins[0]===13,'sheltered single protected');
// owner's (blue) single lands -> strikes sheltered gold + red => 2 players => 2 extra rolls
g=G(); p=g.players[1]; g.turn=1; p.opened=true;
g.players[1].coins=[b13,b13,b13-4,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1];
g.players[0].coins=[13,58,58,58,58,58]; g.players[2].coins=[r13,-1,-1,-1,-1,-1];
roll(g,4); ev=E.doMove(g,b13-4,4);
ok(ev.struck.length===2 && g.bonus===2 && g.players[0].coins[0]===-1 && g.players[2].coins[0]===-1 && g.players[1].pair[0]===1,'owner single strikes sheltered coins, jodu stays');
// opponent jodu (green) lands on blue jodu + gold + red singles -> all struck, 3 players -> 3 rolls
g=G(); g.turn=3; p=g.players[3]; p.opened=true; p.struck=true;
g.players[1].coins=[b13,b13,-1,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1];
g.players[0].coins=[13,58,58,58,58,58]; g.players[2].coins=[r13,-1,-1,-1,-1,-1];
g.players[3].coins=[gr13-2,gr13-2,58,58,58,58]; g.players[3].pair=[1,0,-1,-1,-1,-1];
g.phase='move'; g.tally={1:0,2:0,3:0,4:1,5:0,6:0,12:0};
ev=E.doJodu(g,gr13-2,[4]);
ok(ev && ev.struck.length===4 && g.bonus===3,'jodu strikes jodu + sheltered: 3 extra rolls');
ok(g.players[1].coins.slice(0,2).every(c=>c===-1) && g.players[1].pair.every(x=>x===-1),'struck jodu back to base, unpaired');
// single cannot strike a lone jodu
g=G(); p=g.players[0]; p.opened=true; p.coins=[10,58,58,58,58,58];
g.players[1].coins=[b13,b13,-1,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1];
roll(g,3); ev=E.doMove(g,10,3); ok(ev.struck.length===0,'single cannot strike jodu');
// four coins of one player -> 1 extra roll
g=G(); p=g.players[0]; p.opened=true; p.coins=[10,58,58,58,58,58];
g.players[1].coins=[b13,b13,b13,b13,-1,-1];
roll(g,3); ev=E.doMove(g,10,3); ok(ev.struck.length===4 && g.bonus===1,'4 coins of one player -> 1 roll');
// undo of jodu move restores pairing
g=G(); p=g.players[0]; p.opened=true; p.coins=[0,0,-1,58,58,58]; roll(g,6,4); E.doJodu(g,0,[6]); E.undo(g);
ok(g.players[0].pair.every(x=>x===-1) && g.players[0].coins[0]===0,'undo un-forms jodu');


// ===== DOKKU (shared spot) =====
g=G(); g.players.forEach(q=>q.opened=true); p=g.players[0]; p.struck=true; p.coins=[53,58,58,58,58,58];
g.players[1].coins=[57,57,-1,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1]; g.players[1].struck=true;
g.players[2].coins=[57,-1,-1,-1,-1,-1]; g.players[2].struck=true;
g.phase='move'; g.tally={1:0,2:0,3:0,4:1,5:0,6:0,12:0};
ev=E.doMove(g,53,4);
ok(ev && ev.struck.length===1 && g.players[2].coins[0]===-1 && g.players[1].coins[0]===57 && g.bonus===1,'single at Dokku cuts opponent singles only');
E.undo(g); ok(g.players[2].coins[0]===57 && g.bonus===0,'Dokku cut can be undone');
g=G(); g.players.forEach(q=>q.opened=true); p=g.players[0]; p.struck=true; p.coins=[55,55,58,58,58,58]; p.pair=[1,0,-1,-1,-1,-1];
g.players[1].coins=[57,57,-1,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1]; g.players[2].coins=[57,-1,-1,-1,-1,-1];
g.phase='move'; g.tally={1:0,2:0,3:0,4:1,5:0,6:0,12:0};
ev=E.doJodu(g,55,[4]);
ok(ev && ev.struck.length===3 && g.bonus===2 && g.players[1].pair.every(x=>x===-1),'jodu at Dokku cuts everyone, 2 players -> 2 rounds');
g=G(); g.players.forEach(q=>q.opened=true); p=g.players[0]; p.struck=true; p.coins=[53,58,58,58,58,58];
g.players[2].coins=[57,57,-1,-1,-1,-1]; g.players[2].pair=[1,0,-1,-1,-1,-1];
g.phase='move'; g.tally={1:0,2:0,3:0,4:1,5:0,6:0,12:0};
ev=E.doMove(g,53,4); ok(ev && ev.struck.length===0 && g.players[2].coins[0]===57,'single cannot cut a jodu on Dokku');

// 8. win: last coin at 57, roll 1 and others -> wins, rest ignored
g=G(2); p=g.players[0]; p.opened=true; p.struck=true; p.coins=[57,58,58,58,58,58];
roll(g,6,1,5,3); E.doMove(g,57,1); ok(p.rank===1 && g.over,'win with dhayam ignores rest');

// 9. next skips finished players
g=G(3); g.players[1].rank=1; g.ranks=[1]; g.phase='done'; E.next(g); ok(g.turn===2,'skip finished');

// 10. random self-play stress: no exceptions, game ends
let tot=0; for (let game=0; game<10; game++){
  const g=G(4); let steps=0;
  while(!g.over && steps<400000){
    steps++;
    if (E.canRoll(g) && (g.phase==='roll' || Math.random()<0.5)) { E.applyRoll(g,E.rollValue()); continue; }
    if (g.phase==='rolling') { E.applyRoll(g,E.rollValue()); continue; }
    if (g.phase==='move'){
      const P=E.cur(g); const opts=[];
      if (E.canAll6(P,g.tally)) opts.push(()=>E.doAll6(g));
      for (const t of E.THROWS) if (g.tally[t]) for (const m of E.legalMovesFor(P,t,g.forbidden)) opts.push(()=>E.doMove(g,m.from,t));
      for (const m of E.legalJoduMoves(P,g.tally,g.forbidden)) opts.push(()=>E.doJodu(g,m.from,m.combo));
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
console.log('avg actions/game', tot/10); console.log(`passed ${pass}, failed ${fail}`);
