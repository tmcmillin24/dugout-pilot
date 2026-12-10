import { advanceExpiredPracticeTimer } from '@/lib/coaching/practice-timer';
import { endPracticeActivity, readPracticeActivity, syncPracticeActivity } from '@/lib/practice-live-activity';
import { supportsPracticeAlerts, updatePracticeAlert } from '@/lib/practice-timer-alert';
import { EmptyState } from '@/components/empty-state';
import { PlanGate } from '@/components/plan-access';
import { StatsPracticeFocus } from '@/components/stats-practice-focus';
import { ResponsiveColumns } from '@/components/responsive-columns';
import { drillGuideChoices } from '@/lib/coaching/drill-guide';
import { DrillGuideSheet, type GuideSelection } from '@/components/drill-guide';
import { TimerDurationPicker } from '@/components/timer-duration-picker';
import { TimeField } from '@/components/time-field';
import { additionalPriorities, simplifyPracticeSetup } from '@/lib/coaching/practice-options';
import { PriorityControls, AttendanceControls, EquipmentControls, StationPicker } from '@/components/practice-planner-controls';
import { availableDrills, changeDuration, movePhase, practiceDrillNames, rebuildPracticePlan, swapStation, swapPhaseDrill } from '@/lib/coaching/practice-planner';
import { getRulesContext } from '@/lib/coaching/rules-context';
import { displayDate } from '@/lib/coaching/calendar';
import { DateField } from '@/components/date-field';
import { formatPlayerName } from '@/lib/coaching/player-display';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Icon, Panel, Section, StatusMessage, palette, ui } from '@/components/app-ui';
import { Choice, CoachingScreen, Field, FieldRow, Sheet, c } from '@/components/coaching-ui';
import { DisplayText } from '@/components/sports-type';
import { useAuth } from '@/providers/auth-provider';
import { useTeams } from '@/providers/team-provider';
import { useCoaching } from '@/providers/coaching-provider';
import { build, focusLabel, formatClock, practiceName } from '@/lib/coaching/practice-engine';
import { defaultPracticeSettings, type PracticePlan, type PracticeSettings } from '@/lib/coaching/practice';

type Draft = { date: string; settings: PracticeSettings; useRoster: boolean; attendeeIds?:string[]; preview?: PracticePlan; selected?: string; mode: 'builder' | 'sessions'; phase: number; deadline: number | null; seconds: number; live?: boolean; liveUpdatedAt?: number };
const initial: Draft = { date: '', settings: defaultPracticeSettings, useRoster: false, mode: 'builder', phase: 0, deadline: null, seconds: 0 };
export default function PracticeScreen() {
  const { active } = useTeams(); const { session } = useAuth(); const { board } = useCoaching();
  return <CoachingScreen title="Practice">{active && board && <PlanGate plan="pro" title="Practice planner"><PracticeWorkspace key={`${session?.user.id}:${active.id}`} storageKey={`dugout:practice:${session?.user.id}:${active.id}`} /></PlanGate>}</CoachingScreen>;
}
function PracticeWorkspace({ storageKey }: { storageKey: string }) {
  const { board, writable, busy, commit } = useCoaching(); const { active } = useTeams();
  const [draft, setDraft] = useState<Draft>(initial); const [ready, setReady] = useState(false); const [message, setMessage] = useState(''); const [edit, setEdit] = useState<number | null>(null); const [deleteOpen, setDeleteOpen] = useState(false);
  const [guide,setGuide]=useState<GuideSelection|null>(null);
  const [editingSetup,setEditingSetup]=useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [regenerationStatus, setRegenerationStatus] = useState('');
  const [regenerationFailed, setRegenerationFailed] = useState(false);
  const [timerEdit, setTimerEdit] = useState<{ minutes: number; seconds: number } | null>(null);
  const [timerStatus, setTimerStatus] = useState('');
  const [alertStatus, setAlertStatus] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef(initial); const writes = useRef(Promise.resolve());
  useEffect(() => { let alive = true; AsyncStorage.getItem(storageKey).then(text => { if (!alive) return; if (text) { const saved = JSON.parse(text) as Draft; if (saved.settings && saved.mode) { saved.settings=simplifyPracticeSetup({...defaultPracticeSettings,...saved.settings});latest.current = saved; setDraft(saved); setNow(Date.now()); } } setReady(true); }).catch(() => { if (alive) { setReady(true); setMessage('Could not restore this device’s practice draft.'); } }); return () => { alive = false; }; }, [storageKey]);
  const plan = draft.selected ? board?.practicePlans?.find(p => p.id === draft.selected) : draft.preview;
  const readInProgress = useRef(false);
  const change = useCallback((patch: Partial<Draft>, expired = false, fromLiveActivity = false) => {
    const previous = latest.current;
    const next = { ...previous, ...patch };
    const previousId = previous.selected || previous.preview?.id;
    const nextId = next.selected || next.preview?.id;
    if (previousId !== nextId) next.live = false;
    if (expired && !next.seconds) next.live = false;
    if (previous.live && !next.live && previousId) endPracticeActivity(`${storageKey}:${previousId}`);
    if (!fromLiveActivity && next.live && plan && plan.id === nextId &&
        (previous.live !== next.live || previous.deadline !== next.deadline ||
          previous.phase !== next.phase || previous.seconds !== next.seconds)) {
      next.liveUpdatedAt = Math.max(Date.now(), (previous.liveUpdatedAt ?? 0) + 1);
      syncPracticeActivity({
        sessionID: `${storageKey}:${nextId}`, notificationID: `${storageKey}:timer`,
        phase: next.phase, deadline: next.deadline, seconds: next.seconds, updatedAt: next.liveUpdatedAt,
        drills: plan.phases.map(phase => ({ title: phase.title, seconds: phase.duration * 60 })),
      });
    }
    latest.current = next;
    setDraft(next);
    writes.current = writes.current.then(() => AsyncStorage.setItem(storageKey, JSON.stringify(next))).catch(() => setMessage('Draft could not be saved on this device. Save the practice to your team before leaving.'));
    if (previous.phase !== next.phase || previous.deadline !== next.deadline || previous.preview !== next.preview || previous.selected !== next.selected) {
      setTimerStatus('');
      setAlertStatus('');
    }
    // The device notification is already due. Advancing the UI must leave it scheduled.
    if (!expired && !fromLiveActivity && previous.deadline !== next.deadline && supportsPracticeAlerts()) {
      const alertId = `${storageKey}:timer`;
      const phaseTitle = plan?.phases[next.phase]?.title;
      void updatePracticeAlert(alertId, next.deadline, phaseTitle, plan?.phases[next.phase + 1]?.title).then(scheduled => {
        if (next.deadline && !scheduled && next.deadline > Date.now() && latest.current.deadline === next.deadline) {
          setAlertStatus('Timer running. Enable notifications in device settings for the finish alert.');
        }
      }).catch(() => {
        if (latest.current.deadline === next.deadline) setAlertStatus('Could not update the finish alert.');
      });
    }
  }, [plan, storageKey]);
  const planId = plan?.id;
  useEffect(() => {
    if (!ready || !planId || (!draft.deadline && !draft.live)) return;
    let current = true;
    const tick = () => { if (AppState.currentState === 'active' && !readInProgress.current) setNow(Date.now()); };
    async function resume() {
      const previous = latest.current;
      readInProgress.current = true;
      const state = previous.live ? await readPracticeActivity(`${storageKey}:${planId}`) : null;
      if (!current) return;
      if (state && latest.current === previous && state.updatedAt > (previous.liveUpdatedAt ?? 0)) {
        change({ phase: state.phase, seconds: state.seconds, deadline: state.deadline ?? null, liveUpdatedAt: state.updatedAt }, false, true);
      }
      readInProgress.current = false;
      tick();
    }
    // Only an authoritative timer snapshot can move the app after a lock-screen action.
    void resume();
    const timer = draft.deadline ? setInterval(tick, 500) : undefined;
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void resume(); });
    return () => { current = false; readInProgress.current = false; clearInterval(timer); subscription.remove(); };
  }, [change, draft.deadline, draft.live, planId, ready, storageKey]);
  useEffect(() => {
    if (!ready || !plan || readInProgress.current || AppState.currentState !== 'active' || latest.current.deadline !== draft.deadline) return;
    const next = advanceExpiredPracticeTimer(latest.current, plan.phases, now);
    if (!next) return;
    // Persist the deadline transition once even when the app resumes after it expired.
    change(next, true);
    setTimerEdit(null);
    setTimerStatus(next.seconds > 0 ? 'Next block ready. Tap Start when you’re ready.' : 'Practice complete.');
  }, [change, draft.deadline, now, plan, ready]);
  if (!ready || !board) return <Text style={ui.body}>Restoring practice…</Text>;
  const s = draft.settings;
  function setting<K extends keyof PracticeSettings>(key: K, value: PracticeSettings[K]) { const next={...s,[key]:value};change({settings:{...next,priorities:additionalPriorities(next)}}); }
  const numericOptions = (values: number[], suffix = '') => values.map(n => ({ value: String(n), label: `${n}${suffix}` }));
  const selectedPhase = Math.min(draft.phase, (plan?.phases.length ?? 1) - 1);
  const seconds = draft.deadline ? Math.max(0, Math.ceil((draft.deadline - now) / 1000)) : draft.seconds;
  const editedSeconds = timerEdit ? timerEdit.minutes * 60 + timerEdit.seconds : 0;
  const validTimerEdit = editedSeconds > 0 && editedSeconds <= 180 * 60;
  function openTimerEdit() {
    const timestamp = Date.now();
    const timer = latest.current;
    const remaining = timer.deadline ? Math.max(0, Math.ceil((timer.deadline - timestamp) / 1000)) : timer.seconds;
    const initialSeconds = Math.min(180 * 60, remaining || (plan?.phases[selectedPhase]?.duration ?? 0) * 60);
    setTimerEdit({ minutes: Math.floor(initialSeconds / 60), seconds: initialSeconds % 60 });
  }
  function applyTimerEdit() {
    if (!validTimerEdit) return;
    const timestamp = Date.now();
    const deadline = latest.current.deadline;
    if (deadline && deadline <= timestamp) {
      setNow(timestamp);
      setTimerEdit(null);
      return;
    }
    setNow(timestamp);
    change({ seconds: editedSeconds, deadline: deadline ? timestamp + editedSeconds * 1000 : null });
    setTimerStatus(deadline ? 'Time updated.' : 'Time updated. Tap Start when you’re ready.');
    setTimerEdit(null);
  }
  const attending=board.players.filter(player=>(draft.attendeeIds??board.players.map(p=>p.id)).includes(player.id));
  const recent=(board.practicePlans??[]).slice(0,3).flatMap(p=>[...p.stations.map(s=>s.drillId??''),...p.phases.map(p=>p.drillId??'')]);
  function updatePlan(next:PracticePlan){change({preview:next,selected:undefined,live:false,deadline:null,phase:0,seconds:next.phases[0].duration*60});}
  function safely(action:()=>void){try{action();setMessage('Changes saved on this device.');}catch(error){setMessage(error instanceof Error?error.message:'Could not update practice.');}}
  function generate(seed:number) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start)) { setMessage('Use a start time such as 17:00.'); return; }
    const settings = simplifyPracticeSetup({ ...s, machine: s.cages > 0 && s.machine, players: draft.useRoster ? attending.length : s.players,age:getRulesContext(board!).age,sport:getRulesContext(board!).sport });
    if (settings.players < 1 || settings.players > 18) { setMessage('Choose 1–18 players for this practice.'); return; }
    const built = build(settings,{seed,recent}); let cursor = 0;
    const groups = draft.useRoster ? built.sizes.map(size => { const names = attending.slice(cursor, cursor + size).map(p => p.name); cursor += size; return names; }) : undefined;
    setEditingSetup(false);
    setRegenerationStatus('');
    setRegenerationFailed(false);
    const next = { ...built, id: randomUUID(), name: practiceName('', s.focus), date: draft.date, groups,attendeeIds:draft.useRoster?attending.map(p=>p.id):undefined };
    change({ preview: next, selected: undefined, phase: 0, seconds: next.phases[0].duration * 60, deadline: null }); setMessage('Preview saved on this device. Save to team to share with coaches.');
  }
  function regenerate(seed: number) {
    const previous = plan;
    if (!previous || savingPlan) return;
    try {
      const next = rebuildPracticePlan(previous, seed, recent);
      setEdit(null);
      setTimerEdit(null);
      change({ preview: {...next, id: randomUUID()}, selected: undefined,
        mode: 'builder', settings: next.settings, date: next.date, live: false, deadline: null, phase: 0,
        seconds: next.phases[0].duration * 60 });
      setRegenerationFailed(false);
      setMessage('');
      const priorDrills = new Set(practiceDrillNames(previous));
      const added = practiceDrillNames(next).filter(name => !priorDrills.has(name));
      setRegenerationStatus(`New drills: ${added.join(' · ')}`);
    } catch (error) {
      setRegenerationFailed(true);
      setRegenerationStatus(error instanceof Error ? error.message : 'Could not generate another practice.');
    }
  }
  function toggleDrillLock(kind: 'stations' | 'phases', index: number) {
    if (!plan || savingPlan) return;
    const locked = !plan[kind][index]?.locked;
    const updated = (current: PracticePlan): PracticePlan => kind === 'stations'
      ? {...current, stations: current.stations.map((station, i) => i === index ? {...station, locked} : station)}
      : {...current, phases: current.phases.map((phase, i) => i === index ? {...phase, locked} : phase)};
    if (!draft.selected) {
      change({ preview: updated(plan) });
    } else if (writable && !busy) {
      void commit(current => ({
        ...current,
        practicePlans: current.practicePlans?.map(saved => saved.id === plan.id ? updated(saved) : saved),
      })).then(ok => {
        if (!ok) setMessage('Could not save the drill lock. Check the team sync status and try again.');
      });
    }
  }
  async function savePlan() {
    if (!plan || savingPlan) return;
    setSavingPlan(true);
    try {
      const ok = await commit(b => ({ ...b, practicePlans: [plan, ...(b.practicePlans ?? []).filter(p => p.id !== plan.id)], activePracticeId: plan.id }));
      if (ok) {
        change({ selected: plan.id, mode: 'sessions' });
        setMessage('Practice saved for your team.');
      } else setMessage('Practice was not saved to the team. Your device draft is still here; check the message above.');
    } finally {
      setSavingPlan(false);
    }
  }
  function select(id: string) { setRegenerationStatus(''); const p = board!.practicePlans?.find(p => p.id === id); change({ selected: id, live: false, settings:p?.settings??draft.settings,date:p?.date??draft.date,phase: 0, seconds: (p?.phases[0]?.duration ?? 0) * 60, deadline: null }); }
  return <>
    <View style={p.tabs}>{([{value:'builder',label:'BUILD PRACTICE'},{value:'sessions',label:`SAVED · ${board.practicePlans?.length??0}`}] as const).map(tab=><Pressable key={tab.value} accessibilityRole="tab" accessibilityState={{selected:draft.mode===tab.value}} onPress={()=>change({mode:tab.value})} style={[p.tab,draft.mode===tab.value&&p.tabActive]}><Text style={[p.tabText,draft.mode===tab.value&&p.tabTextActive]}>{tab.label}</Text></Pressable>)}</View>
    <Button secondary onPress={()=>setGuide({name:'Drill guides',choices:drillGuideChoices()})}>BROWSE DRILL GUIDES · 120</Button><StatusMessage text={message} /><DrillGuideSheet selection={guide} onClose={()=>setGuide(null)} onSelect={setGuide}/>
    {draft.mode === 'builder' ? (!plan||editingSetup ? <><StatsPracticeFocus board={board} onFocus={focus=>setting('focus',focus)}/><View style={p.setupCard}><Section title="Session details"><ResponsiveColumns minimum={210} gap={12}><View style={c.group}><DateField compact label="Date" value={draft.date} onChange={date => change({ date })} /></View><View style={c.group}><Choice label="Duration" value={String(s.minutes)} options={numericOptions([45,60,75,90,105,120], ' minutes')} onChange={v => setting('minutes', Number(v))} /></View><View style={c.group}><TimeField label="Start time" value={s.start} onChange={v => setting('start', v)} /></View></ResponsiveColumns><ResponsiveColumns minimum={210} gap={12}><View style={c.group}><Choice label="Focus" value={s.focus} options={Object.entries(focusLabel).map(([value, label]) => ({ value, label }))} onChange={v => setting('focus', v as PracticeSettings['focus'])} /></View><View style={c.group}><PriorityControls settings={s} onChange={settings=>change({settings})}/></View><View style={c.group}><Choice label="Location" value={s.environment} options={[{ value: 'indoor', label: 'Indoor' }, { value: 'outdoor', label: 'Outdoor' }]} onChange={v => setting('environment', v as PracticeSettings['environment'])} /></View></ResponsiveColumns></Section></View><ResponsiveColumns><View style={p.setupCard}><Section title="Attendance"><Choice label="Player attendance" value={draft.useRoster ? 'roster' : 'count'} options={[{ value: 'count', label: 'Enter player count' }, ...(board.players.length > 0 ? [{ value: 'roster', label: `Use team roster (${board.players.length})` }] : [])]} onChange={v => change({ useRoster: v === 'roster' })} /><FieldRow><Choice fill label="Players attending" value={String(draft.useRoster?attending.length:s.players)} options={numericOptions([...new Set([...(draft.useRoster?[attending.length]:[]),...Array.from({ length: 18 }, (_, i) => i + 1)])])} disabled={draft.useRoster} onChange={v => setting('players', Number(v))} /><Choice fill label="Coaches" value={String(s.coaches)} options={numericOptions([1,2,3,4,5,6])} onChange={v => setting('coaches', Number(v))} /></FieldRow>{draft.useRoster&&<AttendanceControls players={board.players} ids={attending.map(p=>p.id)} onChange={attendeeIds=>change({attendeeIds})}/>}<Text style={c.small}>Age / sport: {getRulesContext(board).age||'Not set'} · {getRulesContext(board).sport}.</Text>
    </Section></View><View style={p.setupCard}><Section title="Space & equipment"><EquipmentControls settings={s} onChange={settings=>change({settings})}/></Section></View></ResponsiveColumns><Button onPress={()=>generate(Date.now())}>BUILD PRACTICE</Button><Text style={p.draftNote}>Draft saved on this device as you go.</Text></> : <Panel><View style={ui.inset}><DisplayText style={c.headline}>{focusLabel[plan.settings.focus].toUpperCase()}</DisplayText><Text style={c.small}>{plan.date?displayDate(plan.date):'Date TBD'} · {plan.settings.minutes} min · {plan.settings.players} players · {plan.settings.coaches} coaches</Text><Button secondary onPress={()=>setEditingSetup(true)}>ADJUST SETUP</Button></View></Panel>) : <Section title="Team sessions">{board.practicePlans?.length ? <Choice label="Saved practice" value={draft.selected ?? ''} options={[{ value: '', label: 'Choose a saved practice' }, ...board.practicePlans.map(p => ({ value: p.id, label: `${p.name} · ${p.date ? displayDate(p.date) : 'Date TBD'}` }))]} onChange={select} /> : <EmptyState icon="clock" title="Your first practice starts here" description="Build a session, review the stations, then save it for your coaching staff." action="BUILD A PRACTICE" onPress={()=>change({mode:'builder'})}/>}</Section>}
    {plan && <>
      <Section title={plan.name}><Text style={c.small}>{plan.date ? displayDate(plan.date) : 'Date TBD'} · {plan.settings.minutes} min · {plan.settings.players} players · {plan.settings.environment}</Text>
        <Text style={ui.body}>Drills: {practiceDrillNames(plan).join(' · ')}</Text>
        {!editingSetup && <Button disabled={savingPlan} onPress={()=>regenerate(Date.now())}>GENERATE NEW PRACTICE PLAN</Button>}
        <StatusMessage text={regenerationStatus} error={regenerationFailed} />
        {!draft.selected && <Button disabled={!writable || savingPlan} onPress={() => { void savePlan(); }}>SAVE TO TEAM</Button>}
        <View style={c.row}><View style={c.grow}><Button secondary onPress={() => { const text = `${active?.name} · ${plan.name}\n${plan.date ? displayDate(plan.date) : 'Date TBD'}\n\n` + plan.phases.map(p => `${formatClock(plan.settings.start,p.start)} · ${p.duration} min · ${p.title}\n${p.detail}`).join('\n\n') + '\n\nSTATIONS\n' + plan.stations.map((v,i) => `Coach ${i+1}: ${v.name} (${v.where})\n${v.how}`).join('\n\n') + '\n\nGROUPS\n' + plan.sizes.map((size,i) => `Group ${String.fromCharCode(65+i)} (${size}): ${plan.groups?.[i]?.map(formatPlayerName).join(', ') || 'Assign at practice'}`).join('\n') + '\n\nROTATIONS\n' + plan.stations.map((_,round) => `Round ${round+1}: ` + plan.stations.map((_,group) => `${String.fromCharCode(65+group)} → ${plan.stations[(group+round)%plan.stations.length].name}`).join('; ')).join('\n'); void Share.share({ message: text }).catch(() => setMessage('Could not open sharing.')); }}>SHARE PLAN</Button></View>{draft.selected && <View style={c.grow}><Button secondary disabled={!writable} onPress={() => setDeleteOpen(true)}>DELETE</Button></View>}</View>
      </Section>
      <Panel><View style={[ui.inset, { backgroundColor: '#082E4B' }]}><Text style={{ color: '#C2D2DF' }}>BLOCK {selectedPhase + 1} OF {plan.phases.length}</Text><DisplayText style={{ color: 'white', fontSize: 28 }}>{plan.phases[selectedPhase].title}</DisplayText><DisplayText style={{ color: '#FF986B', fontSize: 48 }}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</DisplayText><View style={p.timerActions}><View style={c.grow}><Button secondary disabled={selectedPhase === 0} onPress={() => change({ phase: selectedPhase - 1, deadline: null, seconds: plan.phases[selectedPhase - 1].duration * 60 })}>BACK</Button></View><View style={c.grow}><Button onDark onPress={() => { const timestamp = Date.now(); setNow(timestamp); change(draft.deadline && seconds > 0 ? { seconds: Math.max(0, Math.ceil((draft.deadline - timestamp) / 1000)), deadline: null } : { live: true, seconds: draft.seconds || plan.phases[selectedPhase].duration * 60, deadline: timestamp + (draft.seconds || plan.phases[selectedPhase].duration * 60) * 1000 }); }}>{draft.deadline && seconds > 0 ? 'PAUSE' : seconds === 0 ? 'RESTART' : 'START'}</Button></View><View style={c.grow}><Button secondary disabled={selectedPhase === plan.phases.length - 1} onPress={() => change({ phase: selectedPhase + 1, deadline: null, seconds: plan.phases[selectedPhase + 1].duration * 60 })}>NEXT</Button></View></View><Button secondary onPress={openTimerEdit}>EDIT TIMER</Button><Text accessibilityLiveRegion="polite" style={{ color: '#C2D2DF' }}>{timerStatus&&`${timerStatus} `}{alertStatus || (supportsPracticeAlerts() ? 'Finish alerts follow your device’s sound and vibration settings.' : 'Timer stays in sync when you return to this tab.')}</Text></View></Panel>
      <ResponsiveColumns><Section title="Session timeline"><Panel>{plan.phases.map((phase,i) => <View key={i} style={c.item}><Text style={c.small}>{formatClock(plan.settings.start,phase.start)}–{formatClock(plan.settings.start,phase.end)} · {phase.duration} MIN</Text><View style={p.drillHeading}><DisplayText style={[c.headline,c.grow]}>{phase.title}</DisplayText><DrillLock title={phase.title} locked={!!phase.locked} disabled={savingPlan || (!!draft.selected && (!writable || busy))} onPress={()=>toggleDrillLock('phases',i)} /></View><Text style={ui.body}>{phase.detail}</Text>{phase.where && <Text style={c.small}>{phase.where}</Text>}<Button secondary onPress={()=>{if(phase.rotation!==undefined)setGuide({name:'Station drill guides',choices:(phase.stations??plan.stations).map(station=>({id:station.drillId,name:station.name,where:station.where,notes:station.how}))});else setGuide({id:phase.drillId,kind:phase.kind,name:phase.title,where:phase.where,notes:phase.detail});}}>{phase.rotation!==undefined?'VIEW STATION GUIDES':'VIEW COACH GUIDE'}</Button>
{!draft.selected&&<Pressable disabled={phase.locked} accessibilityRole="button" accessibilityLabel={`Edit ${phase.title}`}  onPress={()=>setEdit(i)} style={p.editLink}><Text style={p.editText}>EDIT BLOCK</Text></Pressable>}{!draft.selected&&!phase.locked&&<View style={c.row}><View style={c.grow}><Button secondary disabled={i===0||plan.phases[i-1]?.locked} onPress={()=>updatePlan(movePhase(plan,i,-1))}>MOVE UP</Button></View><View style={c.grow}><Button secondary disabled={i===plan.phases.length-1||plan.phases[i+1]?.locked} onPress={()=>updatePlan(movePhase(plan,i,1))}>MOVE DOWN</Button></View></View>}{phase.rotation !== undefined && <Text style={c.small}>{plan.stations.map((_,g) => `Group ${String.fromCharCode(65+g)} → ${plan.stations[(g+phase.rotation!)%plan.stations.length].name}`).join('\n')}</Text>}</View>)}</Panel></Section>
      <Section title="Stations & groups"><Panel>{plan.stations.map((station,i) => <View key={i} style={c.item}><View style={p.drillHeading}><DisplayText style={[c.headline,c.grow]}>COACH {i+1} · {station.name}</DisplayText><DrillLock title={station.name} locked={!!station.locked} disabled={savingPlan || (!!draft.selected && (!writable || busy))} onPress={()=>toggleDrillLock('stations',i)} /></View><Text style={c.small}>{station.where}</Text><Text style={ui.body}>{station.how}</Text><Button secondary onPress={()=>setGuide({id:station.drillId,name:station.name,where:station.where,notes:station.how})}>HOW TO RUN THIS DRILL</Button><Text style={ui.rowTitle}>Group {String.fromCharCode(65+i)} · {plan.sizes[i]} players</Text><Text style={c.small}>{plan.groups?.[i]?.map(formatPlayerName).join(', ') || 'Assign players at practice'}</Text>{!draft.selected&&station.drillId&&<>{!station.locked&&!plan.phases.some(p=>p.locked&&(p.kind==='rotation'||(p.kind==='sequential'&&p.sequence===0)))&&<StationPicker plan={plan} index={i} onPick={id=>safely(()=>updatePlan(swapStation(plan,i,id)))}/>}</>}</View>)}</Panel></Section>
      </ResponsiveColumns>{draft.selected && <Button secondary onPress={() => change({ preview: { ...plan, id: randomUUID() }, selected: undefined, mode: 'builder', date: plan.date, settings: plan.settings, deadline: null })}>EDIT A COPY</Button>}
      <Sheet title="Edit drill timer" maxWidth={400} open={!!timerEdit} onClose={() => setTimerEdit(null)}>
        {timerEdit && <>
          <Text style={ui.heading}>{plan.phases[selectedPhase].title}</Text>
          <TimerDurationPicker minutes={timerEdit.minutes} seconds={timerEdit.seconds}
            onMinutesChange={minutes => setTimerEdit(current => current && { minutes, seconds: minutes === 180 ? 0 : current.seconds })}
            onSecondsChange={seconds => setTimerEdit(current => current && { ...current, seconds: current.minutes === 180 ? 0 : seconds })} />
          {!validTimerEdit && <Text style={c.small}>Choose at least one second.</Text>}
          <Button disabled={!validTimerEdit} onPress={applyTimerEdit}>APPLY TIME</Button>
        </>}
      </Sheet>
      <Sheet title="Edit block" open={edit !== null} onClose={() => setEdit(null)}>{edit !== null && <>{plan.phases[edit].kind==='sequential'&&<Choice label="Drill" value={plan.phases[edit].drillId??''} options={availableDrills({...plan.settings,coaches:1}).map(drill=>({value:drill.id,label:drill.name}))} onChange={id=>safely(()=>updatePlan(swapPhaseDrill(plan,edit,id)))}/>}<Field label="Block title" value={plan.phases[edit].title} onChange={title => change({ preview: { ...plan, phases: plan.phases.map((p,i) => i === edit ? { ...p, title } : p) } })} /><Choice label="Block duration" value={String(plan.phases[edit].duration)} options={Array.from({length:28},(_,i)=>({value:String(i+3),label:`${i+3} minutes`}))} onChange={value=>safely(()=>updatePlan(changeDuration(plan,edit,Number(value))))}/><Field label="Instructions" value={plan.phases[edit].detail} onChange={detail => change({ preview: { ...plan, phases: plan.phases.map((p,i) => i === edit ? { ...p, detail } : p) } })} multiline /><Button onPress={() => setEdit(null)}>DONE</Button></>}</Sheet>
      <Sheet title="Delete practice?" open={deleteOpen} onClose={() => setDeleteOpen(false)}><Text style={ui.body}>Remove {plan.name} from your team’s saved sessions?</Text><Button disabled={!writable} onPress={() => { void commit(b => ({ ...b, practicePlans: (b.practicePlans ?? []).filter(p => p.id !== plan.id), activePracticeId: '' })).then(ok => { if (ok) { change({ selected: undefined, preview: undefined, deadline: null, seconds: 0 }); setDeleteOpen(false); } else setMessage('Practice was not deleted. Check the message above.'); }); }}>DELETE PRACTICE</Button><Button secondary onPress={()=>setDeleteOpen(false)}>CANCEL</Button></Sheet>
    </>}
  </>;
}

function DrillLock({ title, locked, disabled, onPress }: { title: string; locked: boolean; disabled: boolean; onPress: () => void }) {
  return <Pressable
    accessibilityRole="togglebutton"
    accessibilityLabel={`${locked ? 'Unlock' : 'Lock'} ${title}`}
    accessibilityState={{ checked: locked, disabled }}
    disabled={disabled}
    onPress={onPress}
    style={[p.lockButton, locked && p.lockSelected, disabled && ui.dim]}>
    <Icon name={locked ? 'lock' : 'unlock'} color={locked ? palette.ink : palette.muted} size={18} />
  </Pressable>;
}

function Button({children,onPress,secondary=false,disabled=false,onDark=false}:{children:ReactNode;onPress:()=>void;secondary?:boolean;disabled?:boolean;onDark?:boolean}) {
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[p.action,secondary&&p.secondary,onDark&&p.onDark,disabled&&ui.dim]}><Text style={[p.actionText,secondary&&p.secondaryText]}>{children}</Text></Pressable>;
}
const p=StyleSheet.create({
  drillHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lockButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: palette.line },
  lockSelected: { borderColor: palette.accent, backgroundColor: palette.panel },

 setupCard:{backgroundColor:'#E6EEF3',padding:16,borderRadius:12,borderWidth:1,borderColor:'#CDDCE6',borderTopWidth:3,borderTopColor:palette.accent,gap:16,boxShadow:'0px 3px 10px rgba(0,35,55,0.05)'},
 tabs:{width:'100%',flexDirection:'row',gap:8},tab:{flex:1,minWidth:0,minHeight:52,borderWidth:1,borderColor:palette.line,borderRadius:8,backgroundColor:palette.panel,alignItems:'center',justifyContent:'center',padding:10},tabActive:{backgroundColor:palette.navy,borderColor:palette.navy},tabText:{fontSize:11,fontWeight:'800',color:palette.ink,textAlign:'center',letterSpacing:0.5},tabTextActive:{color:palette.white},
 action:{width:'100%',minHeight:52,paddingVertical:12,paddingHorizontal:10,borderRadius:8,alignItems:'center',justifyContent:'center',backgroundColor:palette.navy,borderWidth:1,borderColor:palette.navy},onDark:{backgroundColor:palette.accent,borderColor:palette.accent},secondary:{backgroundColor:palette.panel,borderColor:palette.line},actionText:{fontSize:15,fontWeight:'800',letterSpacing:0.4,color:palette.white,textAlign:'center'},secondaryText:{color:palette.ink},timerActions:{flexDirection:'row',gap:8,alignItems:'stretch'},draftNote:{color:palette.muted,fontSize:11,lineHeight:16,textAlign:'center',marginTop:-8},editLink:{alignSelf:'flex-start',minHeight:44,justifyContent:'center',paddingRight:14},editText:{color:palette.accent,fontSize:11,fontWeight:'800',letterSpacing:0.4}
});

