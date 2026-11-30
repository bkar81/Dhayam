const E=require('./engine.js'); const fs=require('fs');
const names=['Arjun','Karthi','Preethi','Dhiyaa'];
function base(){ const g=E.newGame([0,1,2,3].map(k=>({seat:k,name:names[k]}))); g.players.forEach(p=>p.opened=true); return g; }
function out(file,title,expect,g){ g.phase='move'; g.msg=title; const d={app:'dhayam',type:'save',version:1,test:{title,expect},savedAt:new Date().toISOString(),game:g};
  fs.writeFileSync(require('path').join(__dirname,'..','tests')+'/'+file,JSON.stringify(d,null,1)); }
const T=(o)=>Object.assign({1:0,2:0,3:0,4:0,5:0,6:0,12:0},o);
// 1 gold single vs blue jodu + red single on Dokku
let g=base(); g.players[0].struck=true; g.players[0].coins=[53,-1,-1,-1,-1,-1];
g.players[1].coins=[57,57,-1,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1]; g.players[1].struck=true;
g.players[2].coins=[57,-1,-1,-1,-1,-1]; g.players[2].struck=true; g.tally=T({4:1});
out('01-dokku-single-vs-jodu-and-single.json','Test 1: tap 4, then the gold coin on the Malai','Gold reaches Dokku and cuts ONLY the red single (back to its Veedu). The blue jodu stays. Gold gets 1 extra round.',g);
// 2 gold jodu
g=base(); g.players[0].struck=true; g.players[0].coins=[55,55,-1,-1,-1,-1]; g.players[0].pair=[1,0,-1,-1,-1,-1];
g.players[1].coins=[57,57,-1,-1,-1,-1]; g.players[1].pair=[1,0,-1,-1,-1,-1]; g.players[1].struck=true;
g.players[2].coins=[57,-1,-1,-1,-1,-1]; g.players[2].struck=true; g.tally=T({4:1});
out('02-dokku-jodu-cuts-everyone.json','Test 2: tap the gold jodu on the Malai, then 4','The gold jodu moves 2 to Dokku and cuts the blue jodu AND the red single. Gold gets 2 extra rounds.',g);
// 3 single cannot cut jodu
g=base(); g.players[0].struck=true; g.players[0].coins=[53,-1,-1,-1,-1,-1];
g.players[2].coins=[57,57,-1,-1,-1,-1]; g.players[2].pair=[1,0,-1,-1,-1,-1]; g.players[2].struck=true; g.tally=T({4:1});
out('03-dokku-single-cannot-cut-jodu.json','Test 3: tap 4, then the gold coin on the Malai','Gold reaches Dokku but cannot cut the red jodu. Nothing is cut, no extra round.',g);
// 4 own jodu + single on same square
g=base(); g.players[0].coins=[12,12,12,-1,-1,-1]; g.players[0].pair=[1,0,-1,-1,-1,-1]; g.tally=T({2:1,3:1});
out('04-pick-jodu-or-single.json','Test 4: tap the square with your jodu and single coin','A "Which coin?" pop-up offers Jodu or Single coin. Single + 3 moves one coin 3; Jodu + 2 moves the jodu 1.',g);
// 5 two singles in home column -> join option
g=base(); g.players[0].coins=[2,2,-1,-1,-1,-1]; g.tally=T({6:1});
out('05-join-as-jodu.json','Test 5: tap the square with your two coins','The pop-up offers Single coin or Join two as a Jodu. Joining with 6 moves the new jodu 3.',g);
console.log(fs.readdirSync('/home/claude/dhayam/tests'));
