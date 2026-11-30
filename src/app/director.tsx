import { DirectorTeamStats } from '@/components/director-team-stats';
import * as Clipboard from 'expo-clipboard';
import { sportNames } from '@/lib/coaching/rules-context';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Loading, MenuRow, Panel, Screen, Section, StatusMessage, palette, ui } from '@/components/app-ui';
import { DirectorPlayerProfile } from '@/components/director-player-profile';
import { Choice, Sheet, c } from '@/components/coaching-ui';
import { ResponsiveColumns } from '@/components/responsive-columns';
import { listOrganizations, listOrganizationTeams, organizationTeamStats, rotateOrganizationCode, deleteOrganization, disconnectTeamOrganization, type Organization, type OrganizationTeam } from '@/lib/organizations';
import { organizationDevelopment } from '@/lib/organizations/development';
import type { Board } from '@/lib/coaching/board';
import { formatStat, importedGameSeason, seasonKey, teamSummary, type StatGroup } from '@/lib/coaching/stat-data';
import { teamError } from '@/lib/teams';
import { formatPlayerName } from '@/lib/coaching/player-display';

export default function DirectorScreen(){
 const {width}=useWindowDimensions();
 const {id}=useLocalSearchParams<{id:string}>();
 const [org,setOrg]=useState<Organization|null>(null),[teams,setTeams]=useState<OrganizationTeam[]>([]),[selected,setSelected]=useState(''),[board,setBoard]=useState<Board|null>(null);
 const [page,setPage]=useState(0),[more,setMore]=useState(false),[query,setQuery]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[statsLoading,setStatsLoading]=useState(false),[error,setError]=useState(''),[statsError,setStatsError]=useState('');
 const [confirmDelete,setConfirmDelete]=useState(false),[deleteError,setDeleteError]=useState('');
 const [copyResult,setCopyResult]=useState<{ code:string; copied:boolean }|null>(null);
 const [statsVersion,setStatsVersion]=useState(0);
 const [season,setSeason]=useState(''),[category,setCategory]=useState<StatGroup|'all'>('all'),[playerId,setPlayerId]=useState('');
 const [profileArea,setProfileArea]=useState<StatGroup>('batting');
 const [playerSheetOpen,setPlayerSheetOpen]=useState(false);
 const playerScroll=useRef<ComponentRef<typeof ScrollView>>(null);
 function openPlayer(playerId:string,area:StatGroup){
  playerScroll.current?.scrollTo({y:0,animated:false});
  setProfileArea(area);
  setPlayerId(playerId);
  setPlayerSheetOpen(true);
 }
 function closePlayerSheet(){setPlayerSheetOpen(false);setPlayerId('');}
 const epoch=useRef(0),lock=useRef(false),screenScroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const refresh=useCallback(async(cancelled:()=>boolean=()=>false)=>{const token=++epoch.current;try{const [owned,rows]=await Promise.all([listOrganizations(),listOrganizationTeams(id,0)]);if(token!==epoch.current||cancelled())return;setOrg(owned.find(o=>o.id===id)??null);setTeams(rows);setPage(0);setMore(rows.length===50);setError('');}catch(e){if(token===epoch.current&&!cancelled()){setOrg(null);setTeams([]);setBoard(null);setError(teamError(e));}}finally{if(token===epoch.current&&!cancelled())setLoading(false);}},[id]);
 // Initial data is applied only after the network request resolves.
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{let cancelled=false;void refresh(()=>cancelled);return()=>{cancelled=true;};},[refresh]);
 const loadStats=useCallback(async()=>{if(!selected)return;try{const value=await organizationTeamStats(id,selected);return {value};}catch(e){return {error:teamError(e)};}},[id,selected]);
 useEffect(()=>{let live=true;let request=0;async function load(){const token=++request;const result=await loadStats();if(!live||token!==request)return;if(result){setBoard(result.value??null);setStatsError(result.error??'');}setStatsLoading(false);}void load();const timer=setInterval(()=>{if(AppState.currentState==='active')void load();},30000);const sub=AppState.addEventListener('change',s=>{if(s==='active')void load();});return()=>{live=false;clearInterval(timer);sub.remove();};},[loadStats,statsVersion]);
 async function nextPage(){if(lock.current)return;lock.current=true;setBusy(true);try{const rows=await listOrganizationTeams(id,page+1);setTeams(previous=>[...previous,...rows.filter(t=>!previous.some(p=>p.team_id===t.team_id))]);setPage(page+1);setMore(rows.length===50);}catch(e){setError(teamError(e));}finally{lock.current=false;setBusy(false);}}
 async function copyCode(code:string) {
  try {
   const copied=await Clipboard.setStringAsync(code);
   setCopyResult({code,copied});
  } catch {
   setCopyResult({code,copied:false});
  }
 }
 async function rotate(){if(lock.current)return;lock.current=true;setBusy(true);try{const code=await rotateOrganizationCode(id);setOrg(previous=>previous?{...previous,join_code:code}:previous);setError('');}catch(e){setError(teamError(e));}finally{lock.current=false;setBusy(false);}}
 async function removeOrganization(){
  if(!org||lock.current)return;
  lock.current=true;
  setBusy(true);
  setDeleteError('');
  try {
   await deleteOrganization(org.id);
   setConfirmDelete(false);
   router.dismissTo('/organizations');
  } catch(e) {
   setDeleteError(teamError(e));
  } finally {
   lock.current=false;
   setBusy(false);
  }
 }
 async function disconnect(){if(!selected||lock.current)return;lock.current=true;setBusy(true);try{await disconnectTeamOrganization(selected);setSelected('');setBoard(null);await refresh();}catch(e){setError(teamError(e));}finally{lock.current=false;setBusy(false);}}
 const team=teams.find(t=>t.team_id===selected);
 const report=useMemo(()=>board?organizationDevelopment(board,season||seasonKey(board),category):null,[board,season,category]);
 const seasons=board?[...new Set([seasonKey(board),...(board.seasonImports??[]).map(s=>s.season),...board.games.map(g=>importedGameSeason(board,g))].filter(Boolean))].sort().reverse():[];
 const player=report?.rows.find(r=>r.player.id===playerId);
 const filtered=teams.filter(t=>`${t.name} ${t.age} ${t.sport} ${sportLabel(t.sport)}`.toLowerCase().includes(query.toLowerCase()));
 return <Screen title={org?.name??'Director dashboard'} subtitle="Organization development center" back scrollRef={screenScroll} onRefresh={async()=>{await refresh();setStatsVersion(value=>value+1);}}>
  <StatusMessage text={error} error/>{loading?<Loading/>:!org?<Button secondary onPress={()=>{void refresh();}}>Retry dashboard</Button>:<>
  {!selected&&<Panel accent="orange"><View style={[ui.inset,{backgroundColor:palette.navy}]}><Text style={[ui.label,{color:'#B6CFDE'}]}>ORGANIZATION TEAM CODE</Text><Text selectable style={{fontSize:18,fontWeight:'800',letterSpacing:1,color:palette.white}}>{org.join_code.match(/.{1,4}/g)?.join('-')??org.join_code}</Text><Button secondary disabled={busy} onPress={()=>{void copyCode(org.join_code);}}>Copy code</Button>
   {copyResult?.code===org.join_code&&<Text accessibilityLiveRegion="polite" style={{color:'#B6CFDE'}}>{copyResult.copied?'Code copied.':'Could not copy. You can select and copy the code above.'}</Text>}
   <Text style={{color:'#B6CFDE',lineHeight:20}}>Coaches enter this code when creating a team or in Team details → Organization.</Text><Button secondary disabled={busy} onPress={()=>{void rotate();}}>Generate replacement code</Button><Text style={{color:'#B6CFDE',fontSize:12}}>Replacing the code keeps connected teams in place.</Text></View></Panel>}
  {!selected&&<Section title={`Connected teams · ${teams.length}${more?'+':''}`}><TextInput accessibilityLabel="Search organization teams" style={ui.input} placeholder="Search team, age group or sport" placeholderTextColor={palette.muted} value={query} onChangeText={setQuery}/>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>{filtered.map(t=><Panel key={t.team_id} style={{width:width>=900?'48.5%':'100%'}} accent={selected===t.team_id?'orange':undefined}><MenuRow icon="teams" title={t.name} description={`${t.age||'Age not set'} · ${sportLabel(t.sport)} · ${t.player_count} players\n${t.last_import?'Last import '+new Date(t.last_import).toLocaleDateString():'No CSV imported'}`} last onPress={()=>{screenScroll.current?.scrollTo({y:0,animated:false});setSelected(t.team_id);setStatsLoading(true);setBoard(null);setSeason('');setPlayerId('');setStatsError('');}}/></Panel>)}</View>
   {!teams.length&&<Text style={ui.body}>No connected teams yet. Share your organization code with the team owners. Existing CSV data appears as soon as a team connects.</Text>}{!filtered.length&&!!teams.length&&<Text style={ui.body}>No matching teams.</Text>}{more&&<Button secondary disabled={busy} onPress={()=>{void nextPage();}}>Load more teams</Button>}
  </Section>}
  {!selected&&<>
   <Button secondary disabled={busy} onPress={()=>{setDeleteError('');setConfirmDelete(true);}}>Delete organization</Button>
   <Sheet title="Delete organization?" open={confirmDelete} onClose={()=>{if(!busy)setConfirmDelete(false);}}>
    <Text style={ui.heading}>{org.name}</Text>
    <Text style={ui.body}>This permanently deletes the organization and disables its team code. Connected teams will be unlinked and keep their rosters, stats, and plans.</Text>
    <StatusMessage text={deleteError} error/>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{void removeOrganization();}} style={[ui.button,{backgroundColor:palette.error},busy&&ui.dim]}>
     <Text style={[ui.buttonText,{color:palette.white}]}>{busy?'Deleting…':'Delete organization'}</Text>
    </Pressable>
    <Button secondary disabled={busy} onPress={()=>setConfirmDelete(false)}>Cancel</Button>
   </Sheet>
  </>}
  {!!selected&&<Section title={team?.name??'Team development'}><Button secondary onPress={()=>{setSelected('');setBoard(null);setPlayerId('');}}>← All connected teams</Button><StatusMessage text={statsError} error/>{statsLoading&&!board?<Loading/>:statsError?<Button secondary onPress={()=>{setSelected('');}}>Choose team again</Button>:!board?<Text style={ui.body}>This team has not saved its roster or imported stats yet.</Text>:report&&<>
   <ResponsiveColumns minimum={230}><Choice label="Season" value={season||seasonKey(board)} options={seasons.map(s=>({value:s,label:s}))} onChange={value=>{setSeason(value);setPlayerId('');}}/><Choice label="Development area" value={category} options={[{value:'all',label:'All areas'},{value:'batting',label:'Batting'},{value:'pitching',label:'Pitching'},{value:'fielding',label:'Fielding'}]} onChange={value=>setCategory(value as StatGroup|'all')}/></ResponsiveColumns>
   <Text style={ui.body}>{report.source.label} · {report.rows.length} roster players</Text>
   <Totals source={report.source}/>
   <DirectorTeamStats key={`${selected}:${report.season}`} players={board.players} stats={report.source.stats} onPlayer={openPlayer}/>
   <Section title="Development opportunities">
    <Text style={ui.body}>Up to three players per team based on recorded season stats.</Text>
    {[
     { title: 'Recommended practice focus', rows: report.opportunities, accent: 'orange' },
     { title: 'Worth watching', rows: report.earlySignals, accent: 'navy' },
    ].map(section=>section.rows.length>0&&<View key={section.title} style={{gap:8}}>
     <Text style={ui.label}>{section.title}</Text>
     {section.rows.map(({player,focus})=><Panel key={player.id} accent={section.accent==='orange'?'orange':'navy'}>
      <MenuRow icon="teams" title={formatPlayerName(player.name)} description={`${focus.title} · ${focus.evidence}`} last onPress={()=>openPlayer(player.id,focus.group)}/>
     </Panel>)}
    </View>)}
    {!report.opportunities.length&&!report.earlySignals.length&&<Panel><View style={ui.inset}>
     <Text style={ui.heading}>No practice signals in this view yet</Text>
     <Text style={ui.body}>Open a player’s detail to see their recorded counts.</Text>
    </View></Panel>}
    {report.collectingPlayers>0&&<Text style={ui.body}>Collect more data · {report.collectingPlayers} {report.collectingPlayers===1?'player needs':'players need'} more data in at least one area.</Text>}
   </Section>
   <Pressable accessibilityRole="button" accessibilityLabel="Choose a player to view stats"
    disabled={!board.players.length} onPress={()=>openPlayer('',category==='all'?'batting':category)}
    style={[c.choice,!board.players.length&&ui.dim]}>
    <Text style={ui.label}>Player detail</Text>
    <Text style={c.choiceValue}>Choose a player ▾</Text>
   </Pressable>
   <Sheet title={player?'Player profile':'Choose a player'} open={playerSheetOpen} fixedHeight scrollRef={playerScroll} onClose={closePlayerSheet}>
    {player?<DirectorPlayerProfile key={player.player.id} report={player} season={report.season} initialGroup={profileArea}
      onChoosePlayer={()=>openPlayer('',category==='all'?'batting':category)}/>
     :<Panel>{board.players.map((item,index)=><MenuRow key={item.id} icon="teams" title={item.name}
      description={item.number?`#${item.number}`:undefined} last={index===board.players.length-1}
      onPress={()=>openPlayer(item.id,category==='all'?'batting':category)}/>)}</Panel>}
   </Sheet>
  </>}<Button secondary disabled={busy} onPress={()=>{void disconnect();}}>Remove team from organization</Button></Section>}
  </>}
 </Screen>;
}
function sportLabel(sport: string) {
  return sportNames[sport as keyof typeof sportNames] ?? (sport || 'Sport not set');
}

function Totals({source}:{source:ReturnType<typeof organizationDevelopment>['source']}){const t=teamSummary(source.stats,source.eraInnings);return <Panel><View style={[ui.inset,{flexDirection:'row',flexWrap:'wrap'}]}>{[{label:'AVG',value:formatStat(t.avg,'AVG')},{label:'HITS',value:t.hits??'—'},{label:'RUNS',value:t.runs??'—'},{label:'ERA',value:formatStat(t.era,'ERA')}].map(m=><View key={m.label} style={{flex:1,minWidth:80,gap:6}}><Text style={ui.label}>{m.label}</Text><Text style={ui.heading}>{m.value}</Text></View>)}</View></Panel>;}
