import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
const cache=new Map();
function load(file){const url=file instanceof URL?file:new URL(file,import.meta.url);if(cache.has(url.href))return cache.get(url.href);const exports={};cache.set(url.href,exports);vm.runInNewContext(ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:name=>name==='expo-crypto'?{randomUUID}:name.startsWith('.')?load(new URL(name+'.ts',url)):createRequire(import.meta.url)(name)});return exports;}
const {organizationDevelopment}=load('../src/lib/organizations/development.ts');
const {parseDetailedImport}=load('../src/lib/coaching/csv-import.ts');
const players=['contact','command','fielding','missing','small','healthy'].map(id=>({id,name:id,number:'',positions:id==='command'?['P']:[]}));
const stats={contact:{batting:{PA:30,AB:25,H:4,TB:4,SO:15,BB:3}},command:{pitching:{BF:40,BB:12,IP:8}},fielding:{fielding:{TC:25,E:8}},missing:{},small:{batting:{PA:5,SO:5}},healthy:{batting:{PA:30,AB:25,H:12,TB:15,SO:1,BB:4},fielding:{TC:25,E:0}}};
const board={players,games:[],statsSeason:'2026',seasonImports:[{season:'2026',stats,importedAt:'2026-10-01',label:'Season CSV'}]};
const area=(report,group)=>report.areas.find(item=>item.area===group);
let report=organizationDevelopment(board);
assert.equal(area(report,'batting').signals[0].player.id,'contact');
assert.equal(area(report,'pitching').signals[0].player.id,'command');
assert.equal(area(report,'fielding').signals[0].player.id,'fielding');
assert.equal(organizationDevelopment(board,'2026','pitching').areas.length,1);
assert.ok(organizationDevelopment(board,'2025').areas.every(item=>!item.signals.length&&!item.hasEnoughData));
assert.equal(report.rows.find(r=>r.player.id==='missing').assessments[0].status,'collect');
assert.equal(report.rows.find(r=>r.player.id==='small').assessments[0].status,'watch');
assert.equal(report.rows.find(r=>r.player.id==='healthy').assessments[0].status,'clear');
const contactBoard=(batting)=>({...board,players:[players[0]],seasonImports:[{...board.seasonImports[0],stats:{contact:{batting}}}]});
assert.equal(area(organizationDevelopment(contactBoard({PA:8,SO:4})),'batting').signals[0].focus.status,'watch');
assert.equal(area(organizationDevelopment(contactBoard({PA:32,SO:16})),'batting').signals[0].focus.status,'recommended');
assert.equal(organizationDevelopment(contactBoard({PA:8})).rows[0].assessments[0].status,'collect');
assert.equal(organizationDevelopment(contactBoard({PA:8,SO:9})).rows[0].assessments[0].status,'collect');
assert.equal(organizationDevelopment(contactBoard({PA:0,SO:0})).rows[0].assessments[0].status,'collect');
const crowded=structuredClone(board);
for (const id of ['bat1','bat2','bat3']) {
 crowded.players.push({id,name:id});
 crowded.seasonImports[0].stats[id]={batting:{PA:40,SO:39,AB:40,H:1,BB:0,HBP:0,SF:0}};
}
crowded.seasonImports[0].stats.healthy.batting={PA:32,SO:2,AB:30,H:1,BB:2,HBP:0,SF:0};
crowded.seasonImports[0].stats.healthy.pitching={BF:35,H:25,BB:2};
const balanced=organizationDevelopment(crowded);
assert.equal(area(balanced,'batting').signals.length,2);
assert.equal(area(balanced,'pitching').signals.length,2);
assert.equal(area(balanced,'fielding').signals.length,1);
const addedSignals=balanced.rows.find(row=>row.player.id==='healthy').assessments;
assert.equal(addedSignals.find(item=>item.title==='Getting on base').status,'recommended');
assert.match(addedSignals.find(item=>item.title==='Getting on base').evidence,/3 times on base \/ 32 chances/);
assert.equal(addedSignals.find(item=>item.title==='Limiting hits').status,'recommended');
assert.equal(area(organizationDevelopment(contactBoard({PA:40,SO:1})),'batting').hasEnoughData,true);
const noBattersFaced={...board,seasonImports:[{...board.seasonImports[0],stats:{
 command:{pitching:{IP:12.2,H:18,BB:12,ER:15}},
}}]};
const pitchingReview=area(organizationDevelopment(noBattersFaced),'pitching').signals[0];
assert.equal(pitchingReview.player.id,'command');
assert.match(pitchingReview.focus.evidence,/12.2 innings|12.2 IP/);
assert.equal(pitchingReview.focus.status,'recommended');
const peerBoard={...board,seasonImports:[{...board.seasonImports[0],stats:{
 contact:{batting:{PA:40,SO:9}},small:{batting:{PA:40,SO:2}},healthy:{batting:{PA:40,SO:1}},
}}]};
const peerReview=area(organizationDevelopment(peerBoard),'batting').signals[0];
assert.equal(peerReview.player.id,'contact');
assert.equal(peerReview.focus.status,'watch');
assert.match(peerReview.focus.evidence,/team peers/);
const strongTeam={...board,seasonImports:[{...board.seasonImports[0],stats:{
 contact:{batting:{PA:130,AB:120,AVG:.520,OBP:.540,SO:12}},
 small:{batting:{PA:130,AB:120,AVG:.565,OBP:.590,SO:10}},
 healthy:{batting:{PA:130,AB:120,AVG:.580,OBP:.600,SO:9}},
}}]};
const strongReview=area(organizationDevelopment(strongTeam),'batting').signals;
assert.equal(strongReview.length,1);
assert.equal(strongReview[0].player.id,'contact');
assert.equal(strongReview[0].focus.status,'check-in');
assert.match(strongReview[0].focus.evidence,/OBP|AVG/);
assert.doesNotMatch(strongReview[0].focus.evidence,/times on base/,'rounded exports cannot invent hit or on-base counts');
assert.equal(area(organizationDevelopment(contactBoard({PA:200,SO:3})),'batting').signals.length,0,'one qualified hitter cannot be compared to team peers');
const added={id:'g',date:'2026-10-02',statsSeason:'2026',statsContribution:'add',importLabel:'Game',importedAt:'2026-10-02',stats:{contact:{batting:{PA:10,AB:8,H:2,TB:2,SO:5,BB:1}}}};
report=organizationDevelopment({...board,games:[added]});assert.equal(report.source.stats.contact.batting.PA,40);assert.equal(organizationDevelopment({...board,games:[{...added,statsContribution:'included'}]}).source.stats.contact.batting.PA,30);
// Team size never caps at twelve.
const large={...board,players:Array.from({length:50},(_,i)=>({...players[0],id:'p'+i})),seasonImports:[]};assert.equal(organizationDevelopment(large).rows.length,50);
for(const file of process.argv.slice(2)){
 const parsed=parseDetailedImport(readFileSync(file,'utf8'),[]);
 const stats=Object.fromEntries(parsed.rows.map(r=>[r.id,r.stats]));
 const imported={...board,players:parsed.rows.map(r=>({id:r.id,name:r.name,number:r.number,positions:r.positions}))};
 const actual=file.includes('_Game_')
  ? organizationDevelopment({...imported,seasonImports:[],games:[{...added,stats}]})
  : organizationDevelopment({...imported,seasonImports:[{...board.seasonImports[0],stats}]});
 assert.equal(actual.rows.length,12);
 assert.ok(actual.areas.some(item=>item.signals.length>0));
 assert.ok(actual.areas.every(item=>item.signals.length<=2));
 console.log(`CSV verified: ${file}: ${actual.areas.map(item=>item.area+' '+item.signals.length).join(', ')}.`);
}
console.log('PASS: evidence tiers, invalid and missing counts, area/season filters, roster size and season-plus-game totals.');
