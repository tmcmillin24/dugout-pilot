import { GameDetails } from '@/components/game-card';
import { nextGameNumber } from '@/lib/coaching/game-management';
import { ImportHistory } from '@/components/import-history';
import { PlanGate } from '@/components/plan-access';
import { hasPlan } from '@/lib/team-plans';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { Button, Icon, Panel, Section, StatusMessage, palette, ui } from '@/components/app-ui';
import { Choice, CoachingScreen, Field, Sheet, c } from '@/components/coaching-ui';
import { useCoaching } from '@/providers/coaching-provider';
import { useTeams } from '@/providers/team-provider';
import { openInAppBrowser } from '@/lib/in-app-browser';
import { applyStatsImport, importGameWithDetails, parseDetailedImport, NEW_PLAYER, REVIEW_PLAYER, type ParsedImport, type ImportRow } from '@/lib/coaching/csv-import';
import { newGame, POSITIONS, type Game } from '@/lib/coaching/board';
import { seasonKey, inferEraInnings, suggestedContribution, importedGameSeason, changeGameContribution, hasGameStats, moveGameStatsSeason, statsSource } from '@/lib/coaching/stat-data';
import { Toggle } from '@/components/practice-planner-controls';
export default function ImportsScreen(){const {active}=useTeams();return <CoachingScreen title="Imports"><PlanGate plan="elite" title="Season and game CSV imports"><ImportWorkspace key={active?.id}/></PlanGate></CoachingScreen>;}
function ImportWorkspace(){
 const {board,commit,writable,busy,error:boardError}=useCoaching();
 const {active}=useTeams();
 const [showExportHelp,setShowExportHelp]=useState(false);
 const [mode,setMode]=useState<'season'|'game'>('season');
 const [seasonOverride,setSeason]=useState<string|null>(null);
 const [selectedGameId,setGameId]=useState('');
 const [newGameDraft,setNewGameDraft]=useState<Game|null>(null);
 const [editingGame,setEditingGame]=useState(false);
 const [preview,setPreview]=useState<(ParsedImport&{name:string;fingerprint:string})|null>(null);
 const [confirmed,setConfirmed]=useState(false),[mergePositions,setMergePositions]=useState(false),[picking,setPicking]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[positionRow,setPositionRow]=useState('');
 const [contribution,setContribution]=useState<'add'|'included'>('add'),[eraInnings,setEraInnings]=useState(6);
 const lock=useRef(false);
 if(!board)return null;
 const gameId=board.games.some(game=>game.id===selectedGameId)?selectedGameId:board.activeGameId;
 const selectedGame=board.games.find(game=>game.id===gameId);
 const selectedStatsSeason=selectedGame?importedGameSeason(board,selectedGame):'';
 const season=seasonOverride??(mode==='game'?selectedStatsSeason||seasonKey(board):seasonKey(board));
 const hasSeasonSnapshot=board.seasonImports?.some(snapshot=>snapshot.season===season);
 const importedSeasons=[...new Set(board.games.filter(hasGameStats).map(game=>importedGameSeason(board,game)))].sort().reverse();
 const seasonRollup=mode==='game'?statsSource(board,season):null;
 const hasSelectedSnapshot=board.seasonImports?.some(snapshot=>snapshot.season===selectedStatsSeason);
 function startNewGame() {
  if (!board) return;
  setNewGameDraft(draft=>draft??{...newGame(selectedGame?.day??1,nextGameNumber(board.games)),opponent:''});
  setEditingGame(true);
  setContribution('add');
  setConfirmed(false);
 }
 function selectExistingGame(id:string) {
  if (!board) return;
  setGameId(id);
  const game=board.games.find(g=>g.id===id);
  const destinationSeason=game?importedGameSeason(board,game)||season:season;
  setSeason(destinationSeason);
  setNewGameDraft(null);
  setEditingGame(false);
  setContribution(suggestedContribution(board,id,destinationSeason));
  setConfirmed(false);
 }
 function closePreview() {
  setPreview(null);
  setNewGameDraft(null);
  setEditingGame(false);
 }
 function changeRow(id:string,change:Partial<ImportRow>){setPreview(p=>p?{...p,rows:p.rows.map(r=>r.id===id?{...r,...change}:r)}:p);setConfirmed(false);}
 async function chooseFile(){if(!hasPlan(active,'elite')||lock.current)return;lock.current=true;setPicking(true);setError('');setNotice('');try{
  const result=await DocumentPicker.getDocumentAsync({type:'*/*',copyToCacheDirectory:true,multiple:false,base64:false});
  if(result.canceled)return;
  const asset=result.assets[0];
  const filename=asset.name.trim();
  if(!/\.csv$/i.test(filename))throw new Error('Choose a file ending in .csv.');
  if((asset.size??0)>1000000)throw new Error('Choose a CSV under 1 MB.');
  const text=Platform.OS==='web'&&asset.file?await asset.file.text():await new File(asset.uri).text();
  const parsed=parseDetailedImport(text,board!.players);const fingerprint=await digestStringAsync(CryptoDigestAlgorithm.SHA256,text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trim());
  if(mode==='game'&&((parsed.gamesPlayed??0)>1||parsed.rows.some(r=>(r.stats.batting?.GP??0)>1||(r.stats.pitching?.GP??0)>1)))throw new Error('This CSV includes multiple games. Select Season, or export stats filtered to one game.');
  setEraInnings(inferEraInnings(Object.fromEntries(parsed.rows.map(r=>[r.id,r.stats])))??6);setContribution(suggestedContribution(board!,gameId,season));
  setPreview({...parsed,name:filename,fingerprint});setConfirmed(false);setMergePositions(false);
  if(mode==='game'){
   const matchingGame=board!.games.find(game=>game.importFingerprint===fingerprint);
   if(matchingGame)selectExistingGame(matchingGame.id);
   else if(!selectedGame||selectedGame.importLabel||Object.keys(selectedGame.stats).length)startNewGame();
  }
 }catch(e){setError(e instanceof Error?e.message:'Could not read this file.');}finally{setPicking(false);lock.current=false;}}
 async function apply(){if(!hasPlan(active,'elite')||!preview||!confirmed||lock.current)return;lock.current=true;setError('');try{
  const request={mode,season,gameId,label:preview.name,fingerprint:preview.fingerprint,importedAt:new Date().toISOString(),rows:preview.rows,columns:preview.columns,mergePositions,contribution:hasSeasonSnapshot?contribution:'add',eraInnings,gamesPlayed:preview.gamesPlayed};
  const old=board?.seasonImports?.find(s=>s.season===season);const metadataOnly=mode==='season'&&old?.fingerprint===preview.fingerprint&&old.gamesPlayed===undefined&&preview.gamesPlayed!==undefined;
  const ok=await commit(b=>mode==='game'&&newGameDraft
    ?importGameWithDetails(b,newGameDraft,request,randomUUID)
    :applyStatsImport(b,request,randomUUID));
  if(ok){if(mode==='game'&&newGameDraft)setGameId(newGameDraft.id);closePreview();setNotice(mode==='game'&&newGameDraft?`Game vs ${newGameDraft.opponent} added and stats saved.`:metadataOnly?'Games played updated; existing stats and game additions kept.':`${mode==='season'?'Season':'Game'} stats saved. Roster updated.`);}else setError('Import was not saved. Check the team message, then try again.');
 }finally{lock.current=false;}}
 const count=preview?.rows.filter(r=>r.playerId&&r.playerId!==REVIEW_PLAYER).length??0;
 const current=mode==='season'?board.seasonImports?.find(s=>s.season===season):board.games.find(g=>g.id===gameId);
 return <>
 <View style={{backgroundColor:palette.navy,borderRadius:10,padding:20,gap:8,borderBottomWidth:3,borderBottomColor:palette.accent}}><Text style={{color:palette.accent,fontSize:11,fontWeight:'800',letterSpacing:1}}>YOUR NUMBERS. YOUR ADVANTAGE.</Text><Text style={{color:'white',fontSize:23,fontWeight:'800'}}>Bring your stats to the dugout.</Text><Text style={{color:'#BCD0DC',fontSize:13,lineHeight:19}}>Choose a CSV, review your players, then save.</Text></View>
 <View style={{flexDirection:'row',gap:8}}>{(['season','game'] as const).map(value=><Pressable key={value} accessibilityRole="tab" accessibilityState={{selected:mode===value}} disabled={picking||busy} onPress={()=>{setMode(value);setSeason(null);}} style={{flex:1,minWidth:0,height:52,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:mode===value?palette.navy:palette.line,backgroundColor:mode===value?palette.navy:palette.panel}}><Text style={{fontSize:12,fontWeight:'800',color:mode===value?'white':palette.ink}}>{value==='season'?'SEASON CSV':'GAME CSV'}</Text></Pressable>)}</View>
 <Panel><View style={{padding:18,gap:16,borderTopWidth:3,borderTopColor:palette.accent}}><Field label="Season year" value={season} onChange={setSeason} numeric/>
 {mode==='game'&&<Choice label="Game" value={gameId} options={board.games.map(g=>({value:g.id,label:`${g.label} · ${g.opponent}${hasGameStats(g)?` · ${importedGameSeason(board,g)}`:''}`}))} onChange={selectExistingGame}/>}
 <Text style={[ui.body,{minHeight:66}]}>{mode==='season'?'Create or match your roster and replace this season’s stats snapshot. Individual game history stays intact.':'Import one game’s stats. New games add to season totals. Re-importing updates that game without adding it twice.'}</Text>
 {seasonRollup&&importedSeasons.length>0&&<Text style={c.small}>{seasonRollup.label}{importedSeasons.length>1?` · Game CSVs span ${importedSeasons.join(', ')}`:''}</Text>}
 <Button disabled={!writable||picking||!/^20\d{2}$/.test(season)} onPress={()=>{void chooseFile();}}>{picking?'READING CSV…':'CHOOSE CSV FILE'}</Button>
 <Button secondary onPress={()=>{void openInAppBrowser('https://web.gc.com/').catch(()=>setError('Could not open GameChanger.'));}}>OPEN GAMECHANGER</Button>
 </View></Panel><StatusMessage text={error} error/><StatusMessage text={notice}/>
 <ImportHistory/>
 {current&&<Section title="Current import"><Panel><View style={lowerStyles.savedHeader}><Icon name="upload" size={19} color={palette.ink}/><View style={ui.flex}><Text style={ui.rowTitle}>{mode==='season'?current.label:selectedGame?.importLabel||(selectedGame&&hasGameStats(selectedGame)?'Saved game stats':'No CSV imported into this game')}</Text><Text style={c.small}>{Object.keys(current.stats).length} player records · {mode==='game'?selectedStatsSeason:season}</Text></View></View>
 {mode==='game'&&selectedGame&&hasGameStats(selectedGame)&&<View style={lowerStyles.savedActions}>
 {season!==selectedStatsSeason&&<Button secondary disabled={!writable||!/^20\d{2}$/.test(season)}
   onPress={()=>{void commit(b=>moveGameStatsSeason(b,gameId,season)).then(ok=>{if(ok)setNotice(`Saved game stats moved to ${season}.`);});}}>Move saved stats to {season}</Button>}
 <Choice label="Counts toward season totals"
   value={suggestedContribution(board,gameId,selectedStatsSeason)}
   disabled={!writable||!hasSelectedSnapshot}
   options={[{value:'add',label:'Add this game to season totals'},{value:'included',label:'Already included in the Season CSV'}]}
   onChange={value=>{void commit(b=>changeGameContribution(b,gameId,value as 'add'|'included'));}} /></View>}</Panel></Section>}
 <Panel>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:showExportHelp}}
   onPress={()=>setShowExportHelp(value=>!value)} style={({pressed})=>[lowerStyles.helpRow,pressed&&ui.dim]}>
   <View style={lowerStyles.helpIcon}><Icon name="link" size={19} color={palette.ink}/></View>
   <View style={ui.flex}><Text style={ui.rowTitle}>Export help</Text><Text style={c.small}>Get a CSV from GameChanger</Text></View>
   <Text style={ui.rowTitle}>{showExportHelp?'−':'+'}</Text>
  </Pressable>
  {showExportHelp&&<View style={lowerStyles.helpBody}>
   <Text style={ui.body}>In GameChanger, open your team, go to Stats, and choose Export Stats. Save the CSV to Files, then choose it above.</Text>
   <Text style={c.small}>You must be listed as team staff. Filter the stats to one game for a Game CSV.</Text>
   <Text style={c.small}>Dugout Pilot is not affiliated with or endorsed by GameChanger.</Text>
   <Button secondary onPress={()=>{void openInAppBrowser('https://help.gc.com/hc/en-us/articles/360043583651-Exporting-Season-Stats').catch(()=>setError('Could not open the export guide. Please try again.'));}}>Open export guide ↗</Button>
  </View>}
 </Panel>
 <Text style={[c.small,lowerStyles.footer]}>Imports use CSV files you upload. GameChanger data does not sync automatically.</Text>
 <Sheet title={editingGame?'New game from CSV':`Review ${mode} import`} open={!!preview} onClose={()=>{if(!busy&&!lock.current)closePreview();}}>{preview&&(editingGame&&newGameDraft?<>
 <Text style={ui.body}>{selectedGame?.importLabel?'This game already has stats. Enter the details for the new game, or choose an existing game to update.':'Enter the opponent and schedule for this CSV.'}</Text>
 <GameDetails game={newGameDraft} creating onContinue={game=>{setNewGameDraft(game);setEditingGame(false);setConfirmed(false);}}
   close={()=>{if(selectedGame)selectExistingGame(selectedGame.id);else closePreview();}} cancelLabel={selectedGame?'CHOOSE EXISTING GAME':'CANCEL'}/>
 </>:<View pointerEvents={busy?'none':'auto'} style={c.group}>
 <Text style={ui.rowTitle}>Import into {active?.name ?? board.name}</Text><Text style={ui.body}>{preview.name}</Text><Text style={ui.body}>{season} · {preview.rows.length} players · {preview.columns.length} stat columns{preview.gamesPlayed!==undefined?` · ${preview.gamesPlayed} games`:''}</Text>
 <Text style={c.small}>{mode==='season'?'Replaces all currently tracked season totals. Existing game history stays, marked as already included.':newGameDraft?'Creates a new game with this CSV.':'Updates imported stats for the selected game. Pitching logs and lineups stay unchanged.'}</Text>
 {mode==='game'&&<>
  <Choice label="Import into" value={newGameDraft?'new':gameId}
    options={[{value:'new',label:newGameDraft?`${newGameDraft.label} · vs ${newGameDraft.opponent} · New game`:'Create a new game'},...board.games.map(game=>({value:game.id,label:`${game.label} · ${game.opponent}${game.importLabel?' · Has CSV':''}`}))]}
    onChange={id=>{if(id==='new')startNewGame();else selectExistingGame(id);}}/>
  {newGameDraft&&<Button secondary onPress={()=>setEditingGame(true)}>Edit new game details</Button>}
 </>}
 <Choice label="ERA calculation" value={String(eraInnings)} options={[6,7,9].map(n=>({value:String(n),label:`${n}-inning ERA`}))} onChange={v=>{setEraInnings(Number(v));setConfirmed(false);}}/>
 {mode==='game'&&hasSeasonSnapshot&&<><Choice label="Season totals" value={contribution} options={[{value:'add',label:'Add this game to season totals'},{value:'included',label:'Already included in the season CSV'}]} onChange={v=>{setContribution(v as 'add'|'included');setConfirmed(false);}}/><Text style={c.small}>If this game is already part of your season export, choose Already included to prevent double counting.</Text></>}
 <StatusMessage text={error&&(boardError||error)} error/>{preview.warnings.map(w=><Text key={w} style={c.small}>{w}</Text>)}
 {preview.rows.map(row=><View key={row.id} style={[c.item,{gap:10}]}><Text style={ui.rowTitle}>{row.number?`#${row.number} · `:''}{row.name}</Text><Text style={c.small}>{row.matchNote}</Text>
 <Choice label="Roster match" value={row.playerId} disabled={busy} options={[{value:REVIEW_PLAYER,label:'Choose a match'},{value:NEW_PLAYER,label:'Add as new player'},{value:'',label:'Skip this row'},...board.players.map(p=>({value:p.id,label:`${p.number?'#'+p.number+' · ':''}${p.name}`}))]} onChange={playerId=>changeRow(row.id,{playerId})}/>
 <Pressable accessibilityRole="button" onPress={()=>setPositionRow(positionRow===row.id?'':row.id)} style={{paddingVertical:8}}><Text style={ui.rowTitle}>Positions: {row.positions.join(', ')||'Not set'} · Edit</Text></Pressable>
 {positionRow===row.id&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{POSITIONS.map(pos=><Toggle key={pos} label={pos} selected={row.positions.includes(pos)} onPress={()=>changeRow(row.id,{positions:row.positions.includes(pos)?row.positions.filter(p=>p!==pos):[...row.positions,pos]})}/>)}</View>}
 </View>)}
 <Toggle label="Add reviewed positions to existing players (keep their current positions)" selected={mergePositions} onPress={()=>{setMergePositions(!mergePositions);setConfirmed(false);}}/>
 <Text style={c.small}>{count} included · {preview.rows.filter(r=>r.playerId===NEW_PLAYER).length} new · {preview.rows.filter(r=>!r.playerId).length} skipped. Confirmed matches can fill in an incomplete roster name or missing jersey number.</Text>
 <Toggle label="I reviewed the players, positions, season and import destination" selected={confirmed} onPress={()=>setConfirmed(!confirmed)}/>
 <Button disabled={!writable||!confirmed||!count||(mode==='game'&&!newGameDraft&&!selectedGame)||preview.rows.some(r=>r.playerId===REVIEW_PLAYER)} onPress={()=>{void apply();}}>{busy?'SAVING…':'CONFIRM IMPORT'}</Button>
 </View>)}</Sheet>
 </>;
}

const lowerStyles=StyleSheet.create({
 savedHeader:{flexDirection:'row',alignItems:'center',gap:12,padding:14,backgroundColor:'#E8EFF4'},
 savedActions:{padding:14,gap:10},
 helpRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingHorizontal:14,paddingVertical:10},
 helpIcon:{width:36,height:36,borderRadius:8,backgroundColor:palette.raised,alignItems:'center',justifyContent:'center'},
 helpBody:{padding:14,gap:10,borderTopWidth:1,borderColor:palette.line},
 footer:{textAlign:'center'},
});
