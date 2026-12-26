import { useTeams } from '@/providers/team-provider';
import { DisplayText } from '@/components/sports-type';
import { DirectorTeamStats } from '@/components/director-team-stats';
import * as Clipboard from 'expo-clipboard';
import { sportNames } from '@/lib/coaching/rules-context';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Icon, Loading, MenuRow, Panel, Screen, Section, StatusMessage, palette, ui } from '@/components/app-ui';
import { DirectorPlayerProfile } from '@/components/director-player-profile';
import { Choice, Sheet, c } from '@/components/coaching-ui';
import { ResponsiveColumns } from '@/components/responsive-columns';
import { listOrganizations, listOrganizationTeams, organizationTeamStats, rotateOrganizationCode, deleteOrganization, organizationDeleteError, disconnectTeamOrganization, type Organization, type OrganizationTeam } from '@/lib/organizations';
import { developmentSignalLabel, organizationDevelopment } from '@/lib/organizations/development';
import type { Board } from '@/lib/coaching/board';
import { formatStat, groupLabels, importedGameSeason, seasonKey, teamSummary, type StatGroup } from '@/lib/coaching/stat-data';
import { teamError } from '@/lib/teams';

export default function DirectorScreen(){
 const {width}=useWindowDimensions();
 const {teams: coachingTeams, select: selectCoachingTeam}=useTeams();
 const {id}=useLocalSearchParams<{id:string}>();
 const [org,setOrg]=useState<Organization|null>(null),[teams,setTeams]=useState<OrganizationTeam[]>([]),[selected,setSelected]=useState(''),[board,setBoard]=useState<Board|null>(null);
 const [page,setPage]=useState(0),[more,setMore]=useState(false),[query,setQuery]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[statsLoading,setStatsLoading]=useState(false),[error,setError]=useState(''),[statsError,setStatsError]=useState('');
 const [confirmDelete,setConfirmDelete]=useState(false),[deleteError,setDeleteError]=useState('');
 const [copyResult,setCopyResult]=useState<{ code:string; copied:boolean }|null>(null);
 const [statsVersion,setStatsVersion]=useState(0);
 const [season,setSeason]=useState(''),[category,setCategory]=useState<StatGroup|'all'>('all'),[playerId,setPlayerId]=useState('');
 const [teamTab,setTeamTab]=useState<'overview'|'roster'|'stats'>('overview');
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
   setDeleteError(organizationDeleteError(e));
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
 return <Screen title={org?.name??'Director dashboard'} subtitle="Director dashboard" back scrollRef={screenScroll} onRefresh={async()=>{await refresh();setStatsVersion(value=>value+1);}}>
  <StatusMessage text={error} error/>{loading?<Loading/>:!org?<Button secondary onPress={()=>{void refresh();}}>Retry dashboard</Button>:<>
  {!selected&&<View style={styles.hero}>
   <Text style={styles.heroLabel}>ORGANIZATION TEAM CODE</Text>
   <View style={styles.codeRow}>
    <Text selectable style={styles.code}>{org.join_code.match(/.{1,4}/g)?.join('-')??org.join_code}</Text>
    <Pressable accessibilityRole="button" disabled={busy} style={styles.copy} onPress={()=>{void copyCode(org.join_code);}}>
     <Text style={ui.rowTitle}>{copyResult?.code===org.join_code&&copyResult.copied?'Copied':'Copy code'}</Text>
    </Pressable>
   </View>
   <Text style={styles.heroMeta}>Coaches enter this code in Team Details to connect their team.</Text>
   {copyResult?.code===org.join_code&&!copyResult.copied&&<Text accessibilityLiveRegion="polite" style={styles.heroMeta}>Select the code above to copy it.</Text>}
   <Pressable accessibilityRole="button" disabled={busy} style={styles.rotate} onPress={()=>{void rotate();}}>
    <Text style={styles.heroMeta}>Generate replacement code</Text>
   </Pressable>
  </View>}
  {!selected&&<Section title={`Connected teams · ${teams.length}${more?'+':''}`}><TextInput accessibilityLabel="Search organization teams" style={ui.input} placeholder="Search team, age group or sport" placeholderTextColor={palette.muted} value={query} onChangeText={setQuery}/>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>{filtered.map(t=><Panel key={t.team_id} style={{width:width>=900?'48.5%':'100%'}} accent={selected===t.team_id?'orange':undefined}><MenuRow icon="teams" title={t.name} description={`${t.age||'Age not set'} · ${sportLabel(t.sport)} · ${t.player_count} players\n${t.last_import?'Last import '+new Date(t.last_import).toLocaleDateString():'No CSV imported'}`} last onPress={()=>{screenScroll.current?.scrollTo({y:0,animated:false});setSelected(t.team_id);setStatsLoading(true);setBoard(null);setSeason('');setPlayerId('');setCategory('all');setTeamTab('overview');setStatsError('');}}/></Panel>)}</View>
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
  {!!selected&&<View style={styles.workspace}>
   <Pressable accessibilityRole="button" onPress={()=>{setSelected('');setBoard(null);closePlayerSheet();}} style={styles.back}>
    <Icon name="back" size={15} color={palette.ink}/><Text style={ui.rowTitle}>All connected teams</Text>
   </Pressable>
   <StatusMessage text={statsError} error/>
   {statsLoading&&!board?<Loading/>:statsError?<Button secondary onPress={()=>{setSelected('');}}>Choose team again</Button>:!board?<Text style={ui.body}>This team has not saved its roster or imported stats yet.</Text>:report&&<>
    <View style={styles.hero}>
     <Text style={styles.heroLabel}>{[team?.age,team?.sport&&sportLabel(team.sport)].filter(Boolean).join(' · ') || 'TEAM OVERVIEW'}</Text>
     <DisplayText style={styles.teamName}>{team?.name ?? 'Team development'}</DisplayText>
     <Text style={styles.heroMeta}>{report.source.label} · {report.rows.length} roster players</Text>
     <Totals source={report.source}/>
    </View>
    <View accessibilityRole="tablist" style={styles.tabs}>
     {(['overview','roster','stats'] as const).map(tab=><Pressable key={tab} accessibilityRole="tab"
      accessibilityState={{selected:teamTab===tab}} style={[styles.tab,teamTab===tab&&styles.activeTab]} onPress={()=>setTeamTab(tab)}>
      <Text style={[ui.rowTitle,teamTab===tab&&styles.activeTabText]}>{tab==='overview'?'Development':tab==='roster'?'Roster':'Player stats'}</Text>
     </Pressable>)}
    </View>
    {teamTab!=='roster'&&<ResponsiveColumns minimum={230} gap={12}>
     <Choice label="Stats season" value={report.season} options={seasons.map(value=>({value,label:value}))}
      onChange={value=>{setSeason(value);closePlayerSheet();}}/>
     {teamTab==='overview'&&<Choice label="Development area" value={category}
      options={[{value:'all',label:'All areas'},{value:'batting',label:'Batting'},{value:'pitching',label:'Pitching'},{value:'fielding',label:'Fielding'}]}
      onChange={value=>setCategory(value as StatGroup|'all')}/>}
    </ResponsiveColumns>}
    {teamTab==='roster'?<Section title="Team roster">
      {coachingTeams.some(item=>item.id===selected)&&<Button secondary onPress={()=>{void selectCoachingTeam(selected).then(()=>router.push('/roster'));}}>Manage roster</Button>}
      {board.players.length?<Panel>{board.players.map((item,index)=><MenuRow key={item.id} icon="teams" title={item.name}
        description={[item.number&&`#${item.number}`,item.positions?.join(' · ')].filter(Boolean).join('  ')}
        last={index===board.players.length-1} onPress={()=>openPlayer(item.id,'batting')}/>)}</Panel>:<Text style={ui.body}>No players on this roster yet.</Text>}
    </Section>:teamTab==='stats'?<DirectorTeamStats key={`${selected}:${report.season}`} players={board.players} stats={report.source.stats} onPlayer={openPlayer}/>:<>
     <Section title="Development opportunities">
      <ResponsiveColumns minimum={240} gap={14} stretch>
       {report.areas.map(({area,signals,hasEnoughData})=><Panel key={area} style={styles.area}>
        <View style={styles.areaHeader}>
         <Text style={ui.heading}>{groupLabels[area]}</Text>
         <Text style={ui.label}>{signals.length || '—'}</Text>
        </View>
        {signals.length?signals.map(({player,focus})=><Pressable key={player.id} accessibilityRole="button"
         onPress={()=>openPlayer(player.id,area)} style={({pressed})=>[styles.signal,pressed&&ui.dim]}>
         <Text style={[styles.signalLabel,focus.status==='recommended'&&styles.recommended]}>{developmentSignalLabel(focus.status).toUpperCase()}</Text>
         <View style={styles.signalTitle}><Text style={[ui.rowTitle,ui.flex]}>{player.name}</Text><Icon name="arrow" size={14}/></View>
         <Text style={ui.heading}>{focus.title}</Text>
         <Text style={ui.label}>{focus.evidence}</Text>
        </Pressable>):<Text style={styles.areaEmpty}>{hasEnoughData?'No clear opportunity yet.':'Not enough data.'}</Text>}
       </Panel>)}
      </ResponsiveColumns>
     </Section>
    </>}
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
  </>}<Button secondary disabled={busy} onPress={()=>{void disconnect();}}>Remove team from organization</Button></View>}
  </>}
 </Screen>;
}
function sportLabel(sport: string) {
  return sportNames[sport as keyof typeof sportNames] ?? (sport || 'Sport not set');
}

function Totals({source}:{source:ReturnType<typeof organizationDevelopment>['source']}) {
 const totals=teamSummary(source.stats,source.eraInnings);
 const stats=[{label:'Batting avg.',value:formatStat(totals.avg,'AVG')},{label:'Hits',value:totals.hits??'—'},
  {label:'Runs',value:totals.runs??'—'},{label:'ERA',value:formatStat(totals.era,'ERA')}];
 return <View style={styles.totals}>{stats.map(stat=><View key={stat.label} style={styles.total}>
  <DisplayText style={styles.totalValue}>{stat.value}</DisplayText><Text style={styles.heroMeta}>{stat.label}</Text>
 </View>)}</View>;
}

const styles=StyleSheet.create({
 workspace:{gap:18},
 back:{flexDirection:'row',alignItems:'center',gap:8,minHeight:44,alignSelf:'flex-start'},
 hero:{backgroundColor:palette.navy,borderRadius:12,borderBottomWidth:4,borderBottomColor:palette.accent,padding:20,gap:10},
 heroLabel:{color:'#B6CFDE',fontSize:11,fontWeight:'800',letterSpacing:1.2,textTransform:'uppercase'},
 heroMeta:{color:'#D2E1EA',fontSize:12,lineHeight:18},
 teamName:{color:palette.white,fontSize:34,lineHeight:37},
 codeRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:12},
 code:{fontSize:18,letterSpacing:1,color:palette.white,fontWeight:'800'},
 copy:{paddingHorizontal:12,minHeight:44,justifyContent:'center',backgroundColor:palette.panel,borderRadius:6},
 rotate:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},
 totals:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:3},
 total:{flexGrow:1,flexBasis:63,padding:8,paddingHorizontal:10,borderRadius:7,backgroundColor:'#173F59'},
 totalValue:{fontSize:30,lineHeight:32,color:palette.white},
 tabs:{flexDirection:'row',gap:5,padding:4,borderRadius:8,backgroundColor:palette.raised},
 tab:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:6,paddingHorizontal:6},
 activeTab:{backgroundColor:palette.navy},
 activeTabText:{color:palette.white},
 area:{width:'100%',flexGrow:1},
 areaHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:14,backgroundColor:palette.raised},
 signal:{padding:14,gap:6,borderTopWidth:StyleSheet.hairlineWidth,borderColor:palette.line},
 signalLabel:{color:palette.muted,fontSize:10,fontWeight:'800',letterSpacing:.6},
 recommended:{color:'#A33E13'},
 signalTitle:{flexDirection:'row',alignItems:'center',gap:8},
 areaEmpty:{padding:14,color:palette.muted,fontSize:14},
});
