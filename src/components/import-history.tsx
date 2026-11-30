import {useCallback,useState} from 'react';
import {Text,View} from 'react-native';
import {useFocusEffect} from 'expo-router';
import {Button,Panel,Section,StatusMessage,ui} from './app-ui';
import {Choice,Sheet,c} from './coaching-ui';
import {EmptyState} from './empty-state';
import {supabase} from '@/lib/supabase';
import {useTeams} from '@/providers/team-provider';
import {useCoaching} from '@/providers/coaching-provider';
import {hasPlan} from '@/lib/team-plans';
type Entry={id:string;created_at:string;label:string;summary:string;player_count:number;actor:string;recoverable:boolean;revision:number};
export function ImportHistory(){const {active}=useTeams();const {board,busy,writable,restoreImport}=useCoaching();const [entries,setEntries]=useState<Entry[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[entryId,setEntryId]=useState(''),[selected,setSelected]=useState<Entry|null>(null),[version,setVersion]=useState(0);const teamId=active?.id;
 const refresh=useCallback(()=>{let alive=true;void supabase.rpc('list_team_import_history',{p_team_id:teamId}).then(({data,error})=>{if(!alive)return;setLoading(false);if(error){setError('Import history could not load. Check your connection and make sure the latest database update is installed.');return;}setEntries(data??[]);setError('');});return()=>{alive=false;};}
 // Import writes and explicit retries must refresh this focused screen even with the same team ID.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 ,[teamId,board,version]);
 useFocusEffect(refresh);
 const entry=entries.find(item=>item.id===entryId)??entries[0];
 return <Section title="Import history">
  {loading?<Text style={c.small}>Loading import history…</Text>:error?<><StatusMessage text={error} error/><Button secondary onPress={()=>{setLoading(true);setVersion(v=>v+1);}}>Retry history</Button></>:entry?<Panel><View style={ui.inset}>
   <Choice label="Choose an import" value={entry.id} options={entries.map(item=>({
    value:item.id,label:`${new Date(item.created_at).toLocaleString()} · ${item.label}`,
   }))} onChange={setEntryId}/>
   <Text style={ui.body}>{entry.summary}</Text>
   <Text style={c.small}>{entry.actor} · {entry.player_count} tracked players after this change</Text>
   {entry.recoverable?<Button secondary disabled={!writable||busy||!hasPlan(active,'elite')} onPress={()=>setSelected(entry)}>Restore from before this change</Button>
    :<Text style={c.small}>This entry is outside the five most recent backups.</Text>}
  </View></Panel>:<EmptyState icon="upload" title="Your import history starts here" description="Your next CSV import will create a backup."/>}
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
