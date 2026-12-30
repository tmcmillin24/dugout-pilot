import assert from 'node:assert/strict';
import { readFileSync,existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
let serial=0;const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);vm.runInNewContext(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,Date,require:name=>name==='expo-crypto'?{randomUUID:()=>`test-${++serial}`} : name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):{}},{filename:file});return exports;}
const csv=load('src/lib/coaching/csv-import.ts'),data=load('src/lib/coaching/stat-data.ts'),elite=load('src/lib/coaching/elite-stats.ts'),model=load('src/lib/coaching/board.ts');
const header=[['','','','Batting','','','','','','','','','','','Pitching','','','','','','','Fielding','','','','','','',''],['Number','Last','First','GP','PA','AB','H','BB','HBP','SF','SO','OBP','SLG','R','IP','GP','H','BB','SO','ERA','WHIP','TC','A','PO','E','FPCT','P','SS','RF']];
const rows=[['25','Smith','Colton',3,10,8,4,2,0,0,1,.6,.75,3,2.1,1,3,1,4,3,1.714,8,3,4,1,.875,1.0,2.1,0],['5','Jones','Ryan',3,10,8,2,2,0,0,3,.4,.25,1,1.2,1,2,2,1,4,2.4,7,2,5,0,1,1.2,0,2.0]];
const fixture=[...header,...rows,['Totals','',''],['Glossary','','']].map(r=>r.join(',')).join('\n');
const parsed=csv.parseDetailedImport(fixture,[]);assert.equal(parsed.rows.length,2);assert.equal(parsed.rows[0].stats.batting.H,4);assert.equal(parsed.rows[0].stats.pitching.H,3);assert.equal(parsed.rows[0].stats.pitching.BB,1);assert.equal(parsed.rows[0].stats.batting.BB,2);assert(parsed.rows[0].positions.includes('SS'));assert.equal(parsed.rows[0].playerId,csv.NEW_PLAYER);
const seed={...model.defaultBoard('Test'),practicePlans:[]};
const request={mode:'season',season:'2026',label:'season.csv',fingerprint:'first',importedAt:'2026-10-30T12:00:00Z',rows:parsed.rows,columns:parsed.columns,mergePositions:false};
const imported=csv.applyStatsImport(seed,request,()=>`created-${++serial}`);assert.equal(imported.players.length,2);assert.equal(imported.players[0].number,'25');assert.equal(imported.seasonImports.length,1);assert.equal(Object.keys(imported.games[0].stats).length,0);assert.equal(seed.players.length,0);
assert.throws(()=>csv.applyStatsImport(imported,request,()=>`created-${++serial}`),/already imported/);
const matched=csv.parseDetailedImport(fixture,imported.players);assert.equal(matched.rows[0].playerId,imported.players[0].id);
const reimported=csv.applyStatsImport(imported,{...request,rows:matched.rows,fingerprint:'second'},()=>`created-${++serial}`);assert.equal(reimported.players.length,2);assert.equal(reimported.seasonImports.length,1);
const changed=[...imported.players.map(p=>({...p,positions:['C']}))];const preserved=csv.applyStatsImport({...imported,players:changed},{...request,rows:matched.rows,fingerprint:'third'},()=>`created-${++serial}`);assert.equal(preserved.players[0].positions.join(','),'C');
assert.equal(csv.matchPlayer('C Smith','25',imported.players).playerId,imported.players[0].id);assert.equal(csv.matchPlayer('C Smith','',imported.players).playerId,csv.REVIEW_PLAYER);assert.equal(csv.matchPlayer('Stranger Person','25',imported.players).playerId,csv.NEW_PLAYER);
assert.throws(()=>csv.applyStatsImport(seed,{...request,mode:'game',gameId:seed.games[0].id},()=>`created-${++serial}`),/multiple games/);
const gameRows=matched.rows.map(r=>({...r,stats:{...r.stats,batting:{...r.stats.batting,GP:1},pitching:{...r.stats.pitching,GP:1}}}));
const gameImported=csv.applyStatsImport(imported,{...request,rows:gameRows,mode:'game',gameId:imported.games[0].id,fingerprint:'game',contribution:'included'},()=>`created-${++serial}`);assert.equal(data.statsSource(gameImported).stats[imported.players[0].id].batting.H,4,'season snapshot must not double-count a game');
const ag=data.aggregateStats([{batting:{AB:2,H:1},pitching:{IP:1.2}},{batting:{AB:8,H:1},pitching:{IP:2.2}}]);assert.equal(ag.batting.AVG,.2);assert.equal(ag.pitching.IP,4.1);assert.equal(ag.pitching.ERA,undefined);assert.equal(data.inningsOuts(1.3),null);
const ids=imported.players.map(p=>p.id);const suggested=elite.suggestBattingOrder(imported,ids);assert.equal(new Set(suggested.map(p=>p.id)).size,ids.length);assert.equal(elite.suggestBattingOrder(imported,ids,{[ids[1]]:0})[0].id,ids[1]);assert.throws(()=>elite.suggestBattingOrder(imported,ids,{[ids[0]]:0,[ids[1]]:0}),/conflict/);
const game={...imported.games[0],date:'2026-11-03'};const prior={...game,id:'prior',date:'2026-11-02',pitchers:{[ids[0]]:{innings:'3.1',pitches:50}}};const rules={...imported,rulesContext:{sport:'baseball',age:'11U',season:'2026',organization:'usssa'},games:[prior,game]};assert.match(elite.pitchingRestriction(rules,game,ids[0]),/^Rest required/);assert.match(elite.pitchingRestriction({...rules,rulesContext:{...rules.rulesContext,sport:'fastpitch'}},game,ids[0]),/Coach must verify/);
assert.equal(elite.hasEliteAccess(null),false);assert.equal(elite.hasEliteAccess({access_status:'expired',test_access:false}),false);
const real=process.env.DUGOUT_TEST_CSV;
if(real&&existsSync(real)){const result=csv.parseDetailedImport(readFileSync(real,'utf8'),[]);assert.equal(result.rows.length,12);assert.equal(result.columns.length,178);assert.equal(result.rows[0].stats.batting.H,2);assert.equal(result.rows[0].stats.pitching.H,0);assert(result.rows[0].positions.includes('2B'));assert(result.rows[0].positions.includes('RF'));console.log(`PASS actual supplied CSV: ${result.rows.length} players, ${result.columns.length} statistics; sections and positions verified.`);}
console.log('PASS fresh roster, names/jerseys, matching ambiguity, replacements, duplicate protection, no double counting, innings math, locked lineup slots, rest flags and access.');
for(const count of [1,10,12,16,18,24]){
 const records=Array.from({length:count},(_,i)=>{const row=[...rows[0]];row[0]=String(i+1);row[1]=`Member${i+1}`;row[2]=`Player${i+1}`;return row;});
 const text=[...header,...records].map(r=>r.join(',')).join('\n');const parsedTeam=csv.parseDetailedImport(text,[]);
 const team=csv.applyStatsImport(seed,{...request,rows:parsedTeam.rows,columns:parsedTeam.columns,fingerprint:`roster-${count}`},()=>`size-${++serial}`);
 assert.equal(team.players.length,count);const all=team.players.map(p=>p.id);const order=elite.suggestBattingOrder(team,all,{[all[count-1]]:count-1});
 assert.equal(order.length,count);assert.equal(new Set(order.map(r=>r.id)).size,count);assert.equal(order[count-1].id,all[count-1]);
 const attending=all.slice(0,Math.min(10,count));const partial=elite.suggestBattingOrder(team,attending);assert.equal(partial.length,attending.length);assert(partial.every(r=>attending.includes(r.id)));
}
console.log('PASS variable rosters: 1, 10, 12, 16, 18 and 24 players, unique orders, last-slot locks and attendance subsets.');
const serialized=JSON.parse(JSON.stringify(imported));assert.equal(serialized.seasonImports[0].stats[serialized.players[0].id].pitching.H,3);assert.equal(serialized.seasonImports[0].stats[serialized.players[0].id].batting.H,4);
assert.equal(csv.parseDetailedImport('Player,Number,AB,H,OBP\n"Smith, Colton",25,2,1,.5',imported.players).rows[0].playerId,imported.players[0].id);
assert.throws(()=>csv.parseDetailedImport('Player,AB,H,OBP\nTest Player,2,1,2.5',[]),/Out-of-range/);
const secondGame={...gameImported.games[0],id:'another',importFingerprint:undefined,importLabel:'',stats:{}};
assert.throws(()=>csv.applyStatsImport({...gameImported,games:[...gameImported.games,secondGame]},{...request,mode:'game',rows:gameRows,gameId:'another',fingerprint:'game'},()=>`duplicate-${++serial}`),/another game/);
assert.throws(()=>csv.applyStatsImport(imported,{...request,fingerprint:'duplicate-row',rows:[matched.rows[0],matched.rows[0]]},()=>`duplicate-${++serial}`),/Two rows/);
assert.equal(elite.rankPitchers({...imported,players:imported.players.map(p=>({...p,positions:['C']}))},game,ids).length,0);
console.log('PASS JSON persistence, reversed names, invalid rates, cross-game duplicates, duplicate matches and pitcher-position filtering.');

// A baseline plus a new game; updating that game recalculates rather than accumulating twice.
const added=csv.applyStatsImport(imported,{...request,mode:'game',rows:gameRows,gameId:imported.games[0].id,fingerprint:'added-game',contribution:'add',eraInnings:6},()=>`roll-${++serial}`);
assert.equal(data.statsSource(added).stats[ids[0]].batting.H,8);
// Creating a game from the import review saves the schedule and stats together.
const draftGame={...model.newGame(1,2),opponent:'Falcons',date:'2026-11-03',time:'17:30'};
const newGameImport={...request,rows:gameRows,fingerprint:'new-game',contribution:'add'};
const withNewGame=csv.importGameWithDetails(added,draftGame,newGameImport,()=>`draft-${++serial}`);
assert.equal(withNewGame.activeGameId,draftGame.id);
assert.equal(withNewGame.games.length,added.games.length+1);
assert.equal(withNewGame.games.at(-1).opponent,'Falcons');
assert.equal(withNewGame.games.at(-1).time,'17:30');
assert.equal(withNewGame.games.at(-1).stats[ids[0]].batting.H,4);
assert.equal(added.games[0].importFingerprint,'added-game');
assert.throws(()=>csv.importGameWithDetails(added,draftGame,{...newGameImport,fingerprint:'added-game'},()=>`draft-${++serial}`),/another game/);
assert.equal(added.games.length,imported.games.length);
const correctedRows=gameRows.map((r,i)=>i? r:{...r,stats:{...r.stats,batting:{...r.stats.batting,H:1}}});
const corrected=csv.applyStatsImport(added,{...request,mode:'game',rows:correctedRows,gameId:imported.games[0].id,fingerprint:'corrected-game',contribution:'add',eraInnings:6},()=>`roll-${++serial}`);
assert.equal(data.statsSource(corrected).stats[ids[0]].batting.H,5);
const reset=csv.applyStatsImport(corrected,{...request,rows:matched.rows,fingerprint:'updated-season',eraInnings:6},()=>`roll-${++serial}`);
assert.equal(data.statsSource(reset).stats[ids[0]].batting.H,4);
assert.equal(reset.games[0].importFingerprint,'corrected-game');assert.equal(reset.games[0].statsContribution,'included');
const pitchStats={p1:{pitching:{IP:1.2,ER:1,ERA:3.6}},p2:{pitching:{IP:2.1,ER:3,ERA:7.714}}};
assert.equal(data.inferEraInnings(pitchStats),6);assert.equal(data.teamSummary(pitchStats,6).era,6);
assert.equal(data.aggregateStats(Object.values(pitchStats),6).pitching.IP,4);
assert.equal(data.teamSummary({p:{pitching:{IP:0,ER:0}}},6).era,undefined);
assert.equal(data.teamSummary({p:{pitching:{IP:1}}},6).era,undefined);
assert.equal(data.formatStat(0,'ERA'),'0.00');assert.equal(data.formatStat(1.2,'WHIP'),'1.20');
if(real&&existsSync(real)){const realRows=csv.parseDetailedImport(readFileSync(real,'utf8'),[]).rows;const stats=Object.fromEntries(realRows.map(r=>[r.id,r.stats]));assert.equal(data.inferEraInnings(stats),6);assert.equal(data.teamSummary(stats,6).era.toFixed(2),'16.41');}
console.log('PASS season + new game, corrected-game replacement, fresh season reset, history retained, weighted team ERA, zero/missing innings, real CSV ERA 16.41.');
const changeCoverage=csv.applyStatsImport(gameImported,{...request,rows:gameRows,mode:'game',gameId:gameImported.games[0].id,fingerprint:'game',contribution:'add'},()=>`coverage-${++serial}`);
assert.equal(data.statsSource(changeCoverage).stats[ids[0]].batting.H,8);
const revertCoverage=csv.applyStatsImport(changeCoverage,{...request,rows:gameRows,mode:'game',gameId:gameImported.games[0].id,fingerprint:'game',contribution:'included'},()=>`coverage-${++serial}`);
assert.equal(data.statsSource(revertCoverage).stats[ids[0]].batting.H,4);
assert.equal(data.suggestedContribution({...imported,games:[{...imported.games[0],date:'2026-10-29'}]},imported.games[0].id,'2026'),'add');
assert.equal(data.suggestedContribution({...imported,games:[{...imported.games[0],date:'2026-11-03'}]},imported.games[0].id,'2026'),'add');
const futureGame={...reset.games[0],id:'future',date:'2026-11-03',stats:{},importLabel:'',importFingerprint:undefined,statsContribution:undefined};
const afterReset=csv.applyStatsImport({...reset,games:[...reset.games,futureGame]},{...request,rows:gameRows,mode:'game',gameId:'future',fingerprint:'future-file',contribution:'add'},()=>`new-${++serial}`);
assert.equal(data.statsSource(afterReset).stats[ids[0]].batting.H,8);
console.log('PASS historical coverage review, unchanged-file metadata changes and new games after a season reset.');
const counted={...imported,seasonImports:imported.seasonImports.map(s=>({...s,gamesPlayed:3}))};
assert.equal(data.statsSource(counted).gamesPlayed,3);assert.equal(data.statsSource(counted).gamesPlayedExact,true);
const countAdded=csv.applyStatsImport(counted,{...request,mode:'game',rows:gameRows,gameId:counted.games[0].id,fingerprint:'count-game',contribution:'add'},()=>`count-${++serial}`);
assert.equal(data.statsSource(countAdded).gamesPlayed,4);
const countCorrected=csv.applyStatsImport(countAdded,{...request,mode:'game',rows:correctedRows,gameId:counted.games[0].id,fingerprint:'count-corrected',contribution:'add'},()=>`count-${++serial}`);
assert.equal(data.statsSource(countCorrected).gamesPlayed,4);
const countReset=csv.applyStatsImport(countCorrected,{...request,rows:matched.rows,gamesPlayed:4,fingerprint:'count-season'},()=>`count-${++serial}`);
assert.equal(data.statsSource(countReset).gamesPlayed,4);assert.equal(data.statsSource(countReset).additions.length,0);
const oldCount={...countAdded,seasonImports:countAdded.seasonImports.map(s=>({...s,gamesPlayed:undefined}))};
const countHydrated=csv.applyStatsImport(oldCount,{...request,rows:matched.rows,gamesPlayed:3},()=>`count-${++serial}`);
assert.equal(data.statsSource(countHydrated).gamesPlayed,4);assert.equal(data.statsSource(countHydrated).additions.length,1);
if(real&&existsSync(real))assert.equal(csv.parseDetailedImport(readFileSync(real,'utf8'),[]).gamesPlayed,3);
console.log('PASS exact CSV team GP, +1 per added game, no increment for corrections, season reset and legacy metadata hydration without absorbing additions.');
assert.equal(elite.hasEliteAccess({access_status:'active',subscription_tier:'standard',test_access:false}),false);
assert.equal(elite.hasEliteAccess({access_status:'active',test_access:false}),false);
assert.equal(elite.hasEliteAccess({access_status:'active',subscription_tier:'elite',test_access:false}),true);
assert.equal(elite.hasEliteAccess({access_status:'expired',subscription_tier:'elite',test_access:false}),false);
assert.equal(elite.hasEliteAccess({access_status:'suspended',subscription_tier:'elite',test_access:false}),false);
assert.equal(elite.hasEliteAccess({access_status:'trial',subscription_tier:'standard',test_access:false,trial_ends_at:'2099-01-01'}),false);
assert.equal(elite.hasEliteAccess({access_status:'trial',subscription_tier:'elite',test_access:false,trial_ends_at:'2000-01-01'}),false);
assert.equal(elite.hasEliteAccess({access_status:'active',subscription_tier:'standard',test_access:true}),true);
console.log('PASS Standard/unknown active accounts blocked; Elite active and admin test entitlements allowed; Pro trials exclude Elite; expired/suspended blocked.');

const snapshot=load('src/lib/coaching/snapshot-metrics.ts');
const snapshotRows={a:{batting:{AB:10,H:3,TB:5,BB:3,HBP:1,SF:0,R:2,RBI:2,HR:0,SB:1},pitching:{IP:1.2,ER:2,H:2,BB:1,SO:3},fielding:{E:1}},b:{batting:{AB:10,H:5,TB:9,BB:1,HBP:0,SF:0,R:4,RBI:3,HR:1,SB:2},pitching:{IP:2.1,ER:1,H:3,BB:2,SO:4},fielding:{E:0}}};
const snapshotChoices=snapshot.snapshotMetrics(snapshotRows,6),snapshotValues=Object.fromEntries(snapshotChoices.map(m=>[m.key,m.value]));
assert.equal(snapshotChoices.length,15);assert.equal(new Set(snapshotChoices.map(m=>m.key)).size,15);assert.equal(snapshot.SNAPSHOT_DEFAULTS.length,6);
assert.equal(snapshotValues.AVG,.4);assert.equal(snapshotValues.OBP,.52);assert.equal(snapshotValues.SLG,.7);assert.equal(snapshotValues.OPS,1.22);assert.equal(snapshotValues.ERA,4.5);assert.equal(snapshotValues.WHIP,2);assert.equal(snapshotValues.IP,4);assert.equal(snapshotValues.SO,7);assert.equal(snapshotValues.BB,4);assert.equal(snapshotValues.RBI,5);assert.equal(snapshotValues.E,1);
const planned={...seed,games:[{...seed.games[0],pitchingPlan:['starter','relief','closer']}]};assert.equal(model.normalizeBoard(JSON.parse(JSON.stringify(planned))).games[0].pitchingPlan.join(','),'starter,relief,closer');
console.log('PASS 15 unique snapshot options, six defaults, weighted team rates, batting/pitching namespaces, baseball innings and saved pitching-plan persistence.');
const planIds=['one','two','three','four'];
const staffBoard={...seed,statsSeason:'2026',rulesContext:{sport:'baseball',age:'11U',season:'2026'},players:planIds.map(id=>({id,name:id,positions:['P']})),games:[{...seed.games[0],date:'2026-11-03'}],seasonImports:[{...imported.seasonImports[0],season:'2026',stats:Object.fromEntries(planIds.map((id,i)=>[id,{pitching:{IP:3,SO:9-i*2,BB:1,WHIP:1}}]))}]};
assert.equal(elite.suggestPitchingPlan(staffBoard,staffBoard.games[0],planIds).join(','),'one,three,four,two');
assert.equal(elite.suggestPitchingPlan(staffBoard,staffBoard.games[0],['two','four']).join(','),'two,four');
assert.equal(elite.suggestPitchingPlan(staffBoard,staffBoard.games[0],['one']).join(','),'one');
assert.equal(elite.suggestPitchingPlan(staffBoard,staffBoard.games[0],[]).length,0);
staffBoard.games.push({...seed.games[0],id:'previous',date:'2026-11-02',pitchers:{one:{innings:'4',pitches:50}}});
assert.equal(elite.suggestPitchingPlan(staffBoard,staffBoard.games[0],planIds).includes('one'),false);
console.log('PASS generated staff reserves strongest remaining closer, honors availability, handles one/two pitchers and excludes recorded rest violations.');

const {removeRosterPlayer}=load('src/lib/coaching/roster.ts');
const legacy={...imported.players[0],name:'Colton'};
const legacyBoard={...imported,players:[legacy,imported.players[1]]};
const reviewed=csv.parseDetailedImport(fixture,legacyBoard.players);
assert.equal(reviewed.rows[0].playerId,csv.REVIEW_PLAYER);
assert.match(reviewed.rows[0].matchNote,/Colton/);
assert.equal(csv.matchPlayer('Colton Smith','25',[{...legacy,name:'Smith'}]).playerId,csv.REVIEW_PLAYER);
assert.equal(csv.matchPlayer('Colton Smith','25',[{...legacy,name:'James Smith'}]).playerId,csv.NEW_PLAYER);
assert.equal(csv.matchPlayer('Colton Smith','25',[legacy,imported.players[0]]).playerId,imported.players[0].id);
const confirmed=reviewed.rows.map((row,index)=>index===0?{...row,playerId:legacy.id}:row);
const updated=csv.applyStatsImport(legacyBoard,{...request,rows:confirmed,fingerprint:'legacy-reviewed'},()=>`legacy-${++serial}`);
assert.equal(updated.players.length,2);
assert.equal(updated.players[0].name,'Colton Smith');
assert.equal(updated.players[0].id,legacy.id);

const [removed,kept]=added.players.map(p=>p.id);
const rosterGame={...added.games[0],lineup:[removed,kept],lastBatterId:removed,pitchingPlan:[removed,kept],
 positions:{P:removed,C:kept},defenseInnings:{1:{P:removed,C:kept}},pitchers:{[removed]:{innings:'1',pitches:12},[kept]:{innings:'1',pitches:15}}};
const rosterBoard={...added,games:[rosterGame],defensiveLineups:[{id:'defense-1',positions:rosterGame.positions}],
 practicePlans:[{id:'practice',attendeeIds:[removed,kept]}]};
const cleaned=removeRosterPlayer(rosterBoard,removed);
assert.equal(cleaned.players.length,1);
assert.equal(cleaned.games[0].lineup.join(),kept);
assert.equal(cleaned.games[0].lastBatterId,undefined);
assert.equal(cleaned.games[0].pitchingPlan.join(),kept);
assert.equal(cleaned.games[0].defenseInnings[1].P,undefined);
assert.equal(cleaned.games[0].defenseInnings[1].C,kept);
assert.equal(cleaned.defensiveLineups[0].positions.P,undefined);
assert.equal(cleaned.games[0].pitchers[removed],undefined);
assert.equal(cleaned.games[0].pitchers[kept].pitches,15);
assert.equal(cleaned.games[0].stats[removed],undefined);
assert.equal(cleaned.seasonImports[0].stats[removed],undefined);
assert.ok(cleaned.seasonImports[0].stats[kept]);
assert.equal(cleaned.practicePlans[0].attendeeIds.join(),kept);
assert.ok(rosterBoard.games[0].stats[removed]);
assert.equal(removeRosterPlayer(cleaned,removed),cleaned);
console.log('PASS: confirmed partial-name matching preserves roster identity, and player deletion removes only that player’s active records.');

const fiveGames=Array.from({length:5},(_,index)=>({
 ...model.newGame(1,index+1),date:`2026-10-${20+index}`,
 statsSeason:'2026',statsContribution:'add',importLabel:`game-${index}.csv`,importedAt:'2026-11-30',
 stats:{[ids[0]]:{batting:{GP:1,PA:4,AB:3,H:1,R:1,BB:1,HBP:0,SF:0,SO:2},pitching:{IP:1.1,ER:1,BB:1,BF:6},fielding:{TC:3,E:1}}},
}));
const fiveBoard={...imported,games:fiveGames,seasonImports:[]};
const fiveSource=data.statsSource(fiveBoard);
assert.equal(fiveSource.gamesPlayed,5);
assert.equal(fiveSource.stats[ids[0]].batting.PA,20);
assert.equal(data.teamSummary(fiveSource.stats).hits,5);
const {organizationDevelopment}=load('src/lib/organizations/development.ts');
assert.equal(organizationDevelopment(fiveBoard).source.stats[ids[0]].pitching.BF,30);
const baselineAndGames={...fiveBoard,seasonImports:imported.seasonImports};
assert.equal(data.statsSource(baselineAndGames).additions.length,5);
const markedIncluded=data.changeGameContribution(baselineAndGames,fiveGames[0].id,'included');
assert.equal(data.statsSource(markedIncluded).additions.length,4);
assert.equal(data.statsSource(markedIncluded).includedGames,1);
assert.equal(data.statsSource(data.changeGameContribution(markedIncluded,fiveGames[0].id,'add')).additions.length,5);
const oldImport={...fiveGames[0],date:undefined,statsSeason:undefined,statsContribution:undefined};
assert.equal(data.statsSource({...fiveBoard,games:[oldImport]}).gamesPlayed,1);
assert.equal(data.statsSource({...fiveBoard,games:[oldImport]},'2025').gamesPlayed,0);
console.log('PASS: five game imports roll up to team and Director totals, season baseline coverage is editable, and older undated imports stay visible.');

const withoutLabels={...fiveBoard,games:fiveGames.map(game=>({...game,importLabel:''}))};
assert.equal(data.statsSource(withoutLabels).gamesPlayed,5);
assert.equal(data.teamSummary(data.statsSource(withoutLabels).stats).hits,5);
const splitSeason={...fiveBoard,games:fiveGames.map((game,index)=>index<4?{...game,statsSeason:'2025'}:game)};
assert.equal(data.statsSource(splitSeason).gamesPlayed,1);
const moved=splitSeason.games.slice(0,4).reduce((board,game)=>data.moveGameStatsSeason(board,game.id,'2026'),splitSeason);
assert.equal(data.statsSource(moved).gamesPlayed,5);
assert.equal(data.statsSource(moved,'2025').gamesPlayed,0);
assert.equal(moved.games[0].date,splitSeason.games[0].date);
assert.equal(moved.games[0].stats,splitSeason.games[0].stats);
console.log('PASS: saved box scores without a filename are included, and moving an import to its correct stats season reunites the five-game rollup.');
