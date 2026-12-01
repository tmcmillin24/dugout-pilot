import {useCallback,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useFocusEffect} from 'expo-router';
import {Button,Icon,Panel,Section,StatusMessage,palette,ui} from './app-ui';
import {Sheet,c} from './coaching-ui';
import {supabase} from '@/lib/supabase';
import {useTeams} from '@/providers/team-provider';
import {useCoaching} from '@/providers/coaching-provider';
import {hasPlan} from '@/lib/team-plans';
type Entry={id:string;created_at:string;label:string;summary:string;player_count:number;actor:string;recoverable:boolean;revision:number};
export function ImportHistory(){const {active}=useTeams();const {board,busy,writable,restoreImport}=useCoaching();const [entries,setEntries]=useState<Entry[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[entryId,setEntryId]=useState(''),[selected,setSelected]=useState<Entry|null>(null),[version,setVersion]=useState(0),[browsing,setBrowsing]=useState(false);const teamId=active?.id;
 const refresh=useCallback(()=>{let alive=true;void supabase.rpc('list_team_import_history',{p_team_id:teamId}).then(({data,error})=>{if(!alive)return;setLoading(false);if(error){setError('Import history could not load. Check your connection and make sure the latest database update is installed.');return;}setEntries(data??[]);setError('');});return()=>{alive=false;};}
 // Import writes and explicit retries must refresh this focused screen even with the same team ID.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 ,[teamId,board,version]);
 useFocusEffect(refresh);
 const entry=entries.find(item=>item.id===entryId)??entries[0];
 return <Section title="Import history">
  <Panel accent="navy">
   {loading?<View style={ui.inset}><Text style={ui.body}>Loading import history…</Text></View>
   :error?<View style={ui.inset}><StatusMessage text={error} error/><Button secondary onPress={()=>{setLoading(true);setVersion(v=>v+1);}}>Retry history</Button></View>
   :entry?<View>
    <Pressable accessibilityRole="button" accessibilityLabel="Browse import history" onPress={()=>setBrowsing(true)} style={({pressed})=>[styles.historyRow,pressed&&ui.dim]}>
     <View style={styles.historyIcon}><Icon name="clock" color={palette.ink} size={22}/></View>
     <View style={ui.flex}>
      <Text style={ui.label}>{entry.id===entries[0]?.id?'Latest change':'Selected change'}</Text>
      <Text style={styles.filename} numberOfLines={2}>{entry.label}</Text>
      <Text style={c.small}>{dateLabel(entry.created_at)} · {entry.actor}</Text>
     </View>
     <View style={styles.browse}><Text style={styles.browseLabel}>History</Text><Icon name="arrow" size={14}/></View>
    </Pressable>
    <View style={styles.historyFooter}>
     <View style={styles.historyDetail}>
      <Text style={ui.rowTitle}>{entry.summary}</Text>
      <Text style={c.small}>{entry.player_count} players recorded · {entry.recoverable?'Backup available':'History only'}</Text>
     </View>
     {entry.recoverable&&<Pressable accessibilityRole="button" accessibilityLabel="Restore from before this change" disabled={!writable||busy||!hasPlan(active,'elite')}
      onPress={()=>setSelected(entry)} style={({pressed})=>[styles.restore,(pressed||!writable||busy)&&ui.dim]}>
      <Text style={ui.rowTitle}>Restore previous</Text>
     </Pressable>}
    </View>
   </View>:<View style={styles.historyRow}>
    <View style={styles.historyIcon}><Icon name="clock" color={palette.ink} size={22}/></View>
    <View style={ui.flex}><Text style={ui.rowTitle}>No imports yet</Text><Text style={ui.body}>Your first CSV import will appear here.</Text></View>
   </View>}
  </Panel>
  <Sheet title="Import history" open={browsing} onClose={()=>setBrowsing(false)}>
   <Panel>{entries.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityState={{selected:item.id===entry?.id}}
    onPress={()=>{setEntryId(item.id);setBrowsing(false);}} style={({pressed})=>[styles.historyRow,styles.listRow,item.id===entry?.id&&styles.selected,pressed&&ui.dim]}>
    <View style={ui.flex}><Text style={ui.rowTitle} numberOfLines={2}>{item.label}</Text>
     <Text style={c.small}>{dateLabel(item.created_at)} · {item.actor} · {item.recoverable?'Backup':'History only'}</Text></View>
    <Icon name={item.id===entry?.id?'check':'arrow'} size={17}/>
   </Pressable>)}</Panel>
  </Sheet>
  <Sheet title="Restore previous import?" open={!!selected} onClose={()=>{if(!busy)setSelected(null);}}>
   {selected&&<>
    <Text style={ui.rowTitle}>{active?.name} · Before {selected.label}</Text>
    <Text style={c.small}>{new Date(selected.created_at).toLocaleString()}</Text>
    <Text style={ui.body}>This rolls back later stats imports. Newer backups also undo roster changes made by those imports. Players added by an import may be removed along with their lineup assignments.</Text>
    <Text style={c.small}>Older backups may only contain stats. Deleted games are never recreated.</Text>
    <Button disabled={busy||!writable||!hasPlan(active,'elite')} onPress={()=>{void restoreImport(selected.id).then(ok=>{if(ok){setSelected(null);setEntryId('');}});}}>{busy?'Restoring…':'Restore backup'}</Button>
    <Button secondary disabled={busy} onPress={()=>setSelected(null)}>Cancel</Button>
   </>}
  </Sheet>
 </Section>;
}

function dateLabel(value: string) {
 return new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const styles = StyleSheet.create({
 historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 68 },
 historyIcon: { width: 40, height: 40, borderRadius: 8, backgroundColor: palette.raised, alignItems: 'center', justifyContent: 'center' },
 filename: { color: palette.ink, fontWeight: '800', fontSize: 17, marginVertical: 3 },
 browse: { flexDirection: 'row', alignItems: 'center', gap: 4 },
 browseLabel: { color: palette.ink, fontWeight: '700', fontSize: 12 },
 historyFooter: { padding: 14, gap: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', borderTopWidth: 1, borderColor: palette.line, backgroundColor: '#F7F9FA' },
 historyDetail: { flexGrow: 1, flexBasis: 170, gap: 4 },
 restore: { borderWidth: 1, borderColor: palette.line, borderRadius: 6, backgroundColor: palette.panel, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
 listRow: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
 selected: { backgroundColor: palette.raised },
});
