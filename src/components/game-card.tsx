import { DateField } from './date-field';
import { displayDate, parseCalendarDate } from '@/lib/coaching/calendar';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Icon, MenuRow, Panel, StatusMessage, palette, ui } from './app-ui';
import { Field, Sheet, c } from './coaching-ui';
import { DisplayText } from './sports-type';
import { useCoaching } from '@/providers/coaching-provider';
import { TimeField } from './time-field';
import { timeLabel } from '@/lib/coaching/practice-time';
import { newGame, type Board, type Game } from '@/lib/coaching/board';
import { nextGameNumber, removeGame } from '@/lib/coaching/game-management';
export function GameCard({board,game,headerAction}:{board:Board;game:Game;headerAction?:ReactNode}) {
  const {commit,writable,busy}=useCoaching();const [picker,setPicker]=useState(false);const [menu,setMenu]=useState(false);const [mode,setMode]=useState<'actions'|'edit'|'add'|'delete'>('actions');const [draft,setDraft]=useState<Game|null>(null);
  function add(){setDraft({...newGame(game.day,nextGameNumber(board.games),game),opponent:''});setMode('add');}
  return <>
    <View style={s.card}><View style={s.top}><Text style={s.kicker}>GAME</Text>{headerAction}<Pressable accessibilityRole="button" accessibilityLabel="Game options: edit, add, or delete" onPress={()=>{setMode('actions');setMenu(true);}} style={s.more}><Icon name="more" color={palette.ink} size={24}/></Pressable></View><Pressable accessibilityRole="button" accessibilityLabel={`Choose game. ${game.label} versus ${game.opponent}`} disabled={!writable} onPress={()=>setPicker(true)} style={s.selection}><View style={ui.flex}><Text style={s.meta}>DAY {game.day} · {game.label}</Text><DisplayText style={s.opponent}>{game.opponent}</DisplayText><Text style={s.time}>{[game.date&&displayDate(game.date),(/^([01]\d|2[0-3]):[0-5]\d$/.test(game.time)?timeLabel(game.time):game.time)].filter(Boolean).join(' · ')||'Date / time not set'}</Text></View><Text style={s.chevron}>▾</Text></Pressable></View>
    <Sheet title="Choose game" open={picker} onClose={()=>setPicker(false)}>{board.games.map(item=><Pressable key={item.id} accessibilityRole="button" disabled={!writable} onPress={()=>{void commit(b=>({...b,activeGameId:item.id})).then(ok=>{if(ok)setPicker(false);});}} style={[c.option,item.id===game.id&&{backgroundColor:palette.badgeSurface}]}><Text style={ui.rowTitle}>{item.label} · {item.opponent}</Text><Text style={c.small}>Day {item.day} · {[item.date&&displayDate(item.date),item.time].filter(Boolean).join(' · ')||'Time not set'}</Text></Pressable>)}</Sheet>
    <Sheet title={mode==='delete'?'Delete game?':mode==='edit'?'Edit game':mode==='add'?'Add game':'Game options'} open={menu} onClose={()=>{if(!busy)setMenu(false);}}>
      {mode==='actions'?<Panel><MenuRow icon="settings" title="Edit game" onPress={()=>setMode('edit')}/><MenuRow icon="plus" title="Add next game" onPress={()=>{if(writable)add();}}/><MenuRow icon="trash" title="Delete game" onPress={()=>setMode('delete')} last/></Panel>:mode==='edit'?<GameDetails key={game.id} game={game} close={()=>setMenu(false)}/>:mode==='add'&&draft?<GameDetails key={draft.id} game={draft} creating close={()=>setMenu(false)}/>:<>
        <View style={s.warning}><Icon name="trash" color={palette.error} size={28}/><DisplayText style={s.warningTitle}>{game.label.toUpperCase()}</DisplayText><Text style={ui.rowTitle}>vs {game.opponent}</Text></View>
        <Text style={ui.body}>Delete this game and its batting order, field assignments, confirmed innings, pitching logs, imported stats, and notes?</Text><Text style={c.small}>Your roster, saved defensive lineups, practices, and other games stay available.</Text>
        <Pressable accessibilityRole="button" disabled={!writable} onPress={()=>{void commit(b=>removeGame(b,game.id)).then(ok=>{if(ok)setMenu(false);});}} style={[ui.button,{backgroundColor:palette.error},!writable&&ui.dim]}><Text style={[ui.buttonText,{color:palette.white}]}>DELETE GAME</Text></Pressable><Button secondary disabled={busy} onPress={()=>setMenu(false)}>CANCEL</Button>
      </>}
    </Sheet>
  </>;
}
export function GameDetails({game,close,creating=false,onContinue,cancelLabel='CANCEL'}:{
  game:Game;close:()=>void;creating?:boolean;onContinue?:(game:Game)=>void;cancelLabel?:string;
}) {
  const {commit,writable,busy}=useCoaching();const [saving,setSaving]=useState(false);const [label,setLabel]=useState(game.label);const [opponent,setOpponent]=useState(game.opponent);const [day,setDay]=useState(String(game.day));const [date,setDate]=useState(game.date??'');const [time,setTime]=useState(game.time);const [problem,setProblem]=useState('');
  const valid=/^\d{1,3}$/.test(day)&&Number(day)>=1&&!!label.trim()&&!!opponent.trim()&&(!creating||!!parseCalendarDate(date));
  async function save(){if(!writable||!valid||saving||busy)return;const details={label:label.trim(),opponent:opponent.trim(),day:Number(day),date,time};if(onContinue){onContinue({...game,...details});return;}setSaving(true);setProblem('');try{const ok=await commit(b=>{if(creating){if(b.games.some(g=>g.id===game.id))throw new Error('This game has already been added.');return {...b,games:[...b.games,{...game,...details}],activeGameId:game.id};}if(!b.games.some(g=>g.id===game.id))throw new Error('This game no longer exists.');return {...b,games:b.games.map(g=>g.id===game.id?{...g,...details}:g)};});if(ok)close();else setProblem('Game was not saved. Check the team message above.');}finally{setSaving(false);}}
  return <><Field label="Game label" value={label} onChange={setLabel}/><Field label="Opponent" value={opponent} onChange={setOpponent}/><Field label="Tournament day" value={day} onChange={setDay} numeric/><DateField label="Game date" value={date} onChange={setDate}/><TimeField label="Game time" value={time} onChange={setTime}/>{creating&&!parseCalendarDate(date)&&<Text style={c.small}>Choose a game date before adding it.</Text>}<Button disabled={!writable||!valid||saving||busy} onPress={()=>{void save();}}>{saving?'SAVING…':onContinue?'REVIEW CSV':creating?'ADD GAME':'SAVE DETAILS'}</Button><Button secondary disabled={saving||busy} onPress={close}>{cancelLabel}</Button><StatusMessage text={problem} error/></>;

}
const s=StyleSheet.create({card:{width:'100%',backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line,borderRadius:10,overflow:'hidden',borderLeftWidth:4,borderLeftColor:palette.accent,boxShadow:'0px 3px 10px rgba(0,35,55,0.08)'},top:{backgroundColor:'#E3EDF2',flexDirection:'row',alignItems:'center',paddingLeft:17,paddingRight:5,borderBottomWidth:1,borderColor:palette.line},kicker:{fontSize:10,fontWeight:'800',letterSpacing:1.6,color:palette.ink,flex:1},more:{width:44,height:44,alignItems:'center',justifyContent:'center'},selection:{padding:17,flexDirection:'row',alignItems:'center',gap:12},meta:{fontSize:11,fontWeight:'700',color:palette.muted},opponent:{fontSize:30,color:palette.ink,marginVertical:4},time:{fontSize:12,color:palette.muted,lineHeight:18},chevron:{fontSize:21,color:palette.ink},warning:{gap:8,padding:17,backgroundColor:'#FFF0ED',borderRadius:7},warningTitle:{fontSize:29,color:palette.ink}});

export function AddGameButton({board}:{board:Board}){const {writable,busy}=useCoaching();const [draft,setDraft]=useState<Game|null>(null);return <><Button disabled={!writable||busy} onPress={()=>setDraft({...newGame(1,nextGameNumber(board.games)),opponent:''})}>ADD GAME</Button><Sheet title="Add game" open={!!draft} onClose={()=>{if(!busy)setDraft(null);}}>{draft&&<GameDetails key={draft.id} game={draft} creating close={()=>setDraft(null)}/>}</Sheet></>;}
