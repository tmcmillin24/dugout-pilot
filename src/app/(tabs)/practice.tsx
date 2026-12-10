import { advanceExpiredPracticeTimer } from '@/lib/coaching/practice-timer';
import { endPracticeActivity, readPracticeActivity, syncPracticeActivity } from '@/lib/practice-live-activity';
import { supportsPracticeAlerts, updatePracticeAlert } from '@/lib/practice-timer-alert';
import { EmptyState } from '@/components/empty-state';
import { PlanGate } from '@/components/plan-access';
import { StatsPracticeFocus } from '@/components/stats-practice-focus';
import { ResponsiveColumns } from '@/components/responsive-columns';
import { drillGuideChoices, practiceBlockTitle, practiceDrillSteps } from '@/lib/coaching/drill-guide';
import { DrillDetails, DrillGuideSheet, type GuideSelection } from '@/components/drill-guide';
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
import { Icon, Panel, StatusMessage, palette, ui } from '@/components/app-ui';
import { Choice, CoachingScreen, Field, FieldRow, Sheet, c } from '@/components/coaching-ui';
import { DisplayText } from '@/components/sports-type';
import { useAuth } from '@/providers/auth-provider';
import { useTeams } from '@/providers/team-provider';
import { useCoaching } from '@/providers/coaching-provider';
import { build, focusLabel, formatClock, practiceName } from '@/lib/coaching/practice-engine';
import { defaultPracticeSettings, type PracticePlan, type PracticeSettings } from '@/lib/coaching/practice';

type DrillTarget = { kind: 'phase'; index: number } | { kind: 'station'; index: number; fromPhase?: number };
type Draft = { date: string; settings: PracticeSettings; useRoster: boolean; attendeeIds?:string[]; preview?: PracticePlan; selected?: string; mode: 'builder' | 'sessions'; phase: number; deadline: number | null; seconds: number; live?: boolean; liveUpdatedAt?: number };
const initial: Draft = { date: '', settings: defaultPracticeSettings, useRoster: false, mode: 'builder', phase: 0, deadline: null, seconds: 0 };
export default function PracticeScreen() {
  const { active } = useTeams(); const { session } = useAuth(); const { board } = useCoaching();
  return <CoachingScreen title="Practice">{active && board && <PlanGate plan="pro" title="Practice planner"><PracticeWorkspace key={`${session?.user.id}:${active.id}`} storageKey={`dugout:practice:${session?.user.id}:${active.id}`} /></PlanGate>}</CoachingScreen>;
}
function PracticeWorkspace({ storageKey }: { storageKey: string }) {
  const { board, writable, busy, commit } = useCoaching(); const { active } = useTeams();
  const [draft, setDraft] = useState<Draft>(initial); const [ready, setReady] = useState(false); const [message, setMessage] = useState(''); const [drillTarget, setDrillTarget] = useState<DrillTarget | null>(null);
  const [editingBlock, setEditingBlock] = useState(false); const [deleteOpen, setDeleteOpen] = useState(false);
  const [guide,setGuide]=useState<GuideSelection|null>(null);
  const [editingSetup, setEditingSetup] = useState(false);
  const [setupOptions, setSetupOptions] = useState(false);
  const [planOptions, setPlanOptions] = useState(false);
  const [drillList, setDrillList] = useState<'schedule' | 'stations'>('schedule');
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
        drills: plan.phases.map(phase => ({ title: practiceBlockTitle(phase.title), seconds: phase.duration * 60 })),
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
      const phaseTitle = practiceBlockTitle(plan?.phases[next.phase]?.title);
      void updatePracticeAlert(alertId, next.deadline, phaseTitle, practiceBlockTitle(plan?.phases[next.phase + 1]?.title)).then(scheduled => {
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
        change({ phase: state.phase, seconds: state.seconds, deadline: state.deadline ?? null,
          live: state.seconds > 0, liveUpdatedAt: state.updatedAt }, false, true);
        if (state.seconds === 0) setTimerStatus('Practice complete.');
        else if (state.phase > previous.phase && !state.deadline) setTimerStatus('Next drill ready. Tap Start when you’re ready.');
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
  const finishExpiredBlock = useCallback((timestamp: number) => {
    if (!plan) return false;
    const next = advanceExpiredPracticeTimer(latest.current, plan.phases, timestamp);
    if (!next) return false;
    change(next, true);
    setTimerEdit(null);
    setTimerStatus(next.seconds > 0 ? 'Next drill ready. Tap Start when you’re ready.' : 'Practice complete.');
    return true;
  }, [change, plan]);
  useEffect(() => {
    if (!ready || readInProgress.current || AppState.currentState !== 'active' || latest.current.deadline !== draft.deadline) return;
    finishExpiredBlock(now);
  }, [draft.deadline, finishExpiredBlock, now, ready]);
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
    change({ preview: next, selected: undefined, phase: 0, seconds: next.phases[0].duration * 60, deadline: null }); setMessage('');
  }
  function regenerate(seed: number) {
    const previous = plan;
    if (!previous || savingPlan) return;
    try {
      const next = rebuildPracticePlan(previous, seed, recent);
      setDrillTarget(null);
      setEditingBlock(false);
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
  function select(id: string) {
    setRegenerationStatus('');
    setDrillList('schedule');
    const saved = board?.practicePlans?.find(item => item.id === id);
    change({ selected: id || undefined, live: false, settings: saved?.settings ?? draft.settings, date: saved?.date ?? draft.date,
      phase: 0, seconds: (saved?.phases[0]?.duration ?? 0) * 60, deadline: null });
  }
  function openDrill(target: DrillTarget) {
    setEditingBlock(false);
    setDrillTarget(target);
  }
  function selectPhase(index: number) {
    const phase = plan?.phases[index];
    if (!phase) return;
    change({ phase: index, deadline: null, seconds: phase.duration * 60 });
  }
  function toggleTimer(timestamp: number) {
    const current = latest.current;
    const phase = plan?.phases[current.phase];
    if (!phase) return;
    setNow(timestamp);
    if (finishExpiredBlock(timestamp)) return;
    if (current.deadline) {
      change({ seconds: Math.ceil((current.deadline - timestamp) / 1000), deadline: null });
      return;
    }
    const remaining = current.seconds || phase.duration * 60;
    change({ live: true, seconds: remaining, deadline: timestamp + remaining * 1000 });
  }
  function sharePlan() {
    if (!plan) return;
    const timeline = plan.phases.map(phase => `${formatClock(plan.settings.start, phase.start)} · ${phase.duration} min · ${practiceBlockTitle(phase.title)}\n${phase.detail}`).join('\n\n');
    const stations = plan.stations.map((station,index) => `Coach ${index + 1}: ${station.name} (${station.where})\n${station.how}`).join('\n\n');
    const groups = plan.sizes.map((size,index) => `Group ${String.fromCharCode(65 + index)} (${size}): ${plan.groups?.[index]?.map(formatPlayerName).join(', ') || 'Assign at practice'}`).join('\n');
    const rotations = plan.stations.map((_,round) => `Round ${round + 1}: ${plan.stations.map((__,group) => `${String.fromCharCode(65 + group)} → ${plan.stations[(group + round) % plan.stations.length].name}`).join('; ')}`).join('\n');
    const text = `${active?.name} · ${plan.name}\n${plan.date ? displayDate(plan.date) : 'Date TBD'}\n\n${timeline}\n\nSTATIONS\n${stations}\n\nGROUPS\n${groups}\n\nROTATIONS\n${rotations}`;
    void Share.share({ message: text }).catch(() => setMessage('Could not open sharing.'));
  }

  const showSetup = draft.mode === 'builder' && (!plan || editingSetup);
  const showPlan = plan && !showSetup && (draft.mode === 'builder' || !!draft.selected);
  const hasStations = !!plan?.stations.length;
  const activePhase = plan?.phases[selectedPhase];
  const running = !!draft.deadline && seconds > 0;
  const phaseIndex = drillTarget?.kind === 'phase' ? drillTarget.index : -1;
  const phase = plan?.phases[phaseIndex];
  const stationIndex = drillTarget?.kind === 'station' ? drillTarget.index : -1;
  const fromPhase = drillTarget?.kind === 'station' ? drillTarget.fromPhase : undefined;
  const rotation = phase?.rotation ?? (fromPhase !== undefined ? plan?.phases[fromPhase]?.rotation : undefined);
  const stations = (fromPhase === undefined ? phase?.stations : plan?.phases[fromPhase]?.stations) ?? plan?.stations ?? [];
  const station = stations[stationIndex];
  const canSwapStation = !!plan && stationIndex >= 0 && !draft.selected && !!station?.drillId && !station.locked &&
    station.drillId === plan.stations[stationIndex]?.drillId &&
    !plan.phases.some(block => block.locked && (block.kind === 'rotation' || (block.kind === 'sequential' && block.sequence === 0)));
  const canLock = !savingPlan && (!draft.selected || (writable && !busy));
  const groupLabel = (index: number) => `Group ${String.fromCharCode(65 + index)}`;
  const stationGroup = (index: number) => (index - (rotation ?? 0) + stations.length) % stations.length;
  function phaseSummary(item: NonNullable<typeof activePhase>) {
    if (item.rotation !== undefined) return (item.stations ?? plan?.stations ?? []).map(drill => drill.name).join(' · ');
    return practiceDrillSteps(item.drillId, item.title, item.kind, item.detail)[0];
  }
  return <View style={p.workspace}>
    <View style={p.navigation}>
      <View style={p.tabs}>
        {([{ value: 'builder', label: 'Plan' }, { value: 'sessions', label: 'Saved' }] as const).map(tab =>
          <Pressable key={tab.value} accessibilityRole="tab" accessibilityState={{ selected: draft.mode === tab.value }}
            onPress={() => { setEditingSetup(false); change({ mode: tab.value }); }}
            style={[p.tab, draft.mode === tab.value && p.tabActive]}>
            <Text style={[p.tabText, draft.mode === tab.value && p.tabTextActive]}>{tab.label}</Text>
          </Pressable>)}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Browse drill library"
        onPress={() => setGuide({ name: 'Drill library', choices: drillGuideChoices() })} style={p.libraryButton}>
        <Icon name="book" size={17} /><Text style={p.linkText}>Drills</Text>
      </Pressable>
    </View>
    <StatusMessage text={message} />
    <DrillGuideSheet selection={guide} onClose={() => setGuide(null)} onSelect={setGuide} />

    {showSetup && <Panel style={p.panel}>
      <View style={p.card}>
        <View style={c.row}>
          <Text accessibilityRole="header" style={[p.sectionTitle, c.grow]}>Practice setup</Text>
          {editingSetup && <TextAction label="Back to plan" onPress={() => setEditingSetup(false)} />}
        </View>
        <ResponsiveColumns minimum={280} gap={12}>
          <FieldRow><Choice fill label="Focus" value={s.focus} options={Object.entries(focusLabel).map(([value, label]) => ({ value, label }))} onChange={value => setting('focus', value as PracticeSettings['focus'])} />
            <Choice fill label="Duration" value={String(s.minutes)} options={numericOptions([45, 60, 75, 90, 105, 120], ' min')} onChange={value => setting('minutes', Number(value))} /></FieldRow>
          <FieldRow>
            <View style={p.setupField}><DateField compact label="Date" value={draft.date} onChange={date => change({ date })} /></View>
            <View style={p.setupField}><TimeField label="Start time" value={s.start} onChange={value => setting('start', value)} /></View>
          </FieldRow>
        </ResponsiveColumns>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: setupOptions }} style={p.optionRow} onPress={() => setSetupOptions(open => !open)}>
          <View style={c.grow}><Text style={ui.rowTitle}>Players, space & equipment</Text>
            <Text style={c.small}>{draft.useRoster ? attending.length : s.players} players · {s.coaches} {s.coaches === 1 ? 'coach' : 'coaches'} · {s.environment}</Text></View>
          <Icon name={setupOptions ? 'minus' : 'plus'} size={17} />
        </Pressable>
        {setupOptions && <View style={p.setupOptions}>
          <ResponsiveColumns minimum={270} gap={14}>
            <View style={c.stack}>
              <Choice label="Player attendance" value={draft.useRoster ? 'roster' : 'count'} options={[{ value: 'count', label: 'Enter player count' }, ...(board.players.length ? [{ value: 'roster', label: `Use team roster (${board.players.length})` }] : [])]} onChange={value => change({ useRoster: value === 'roster' })} />
              <FieldRow><Choice fill label="Players" value={String(draft.useRoster ? attending.length : s.players)} options={numericOptions([...new Set([...(draft.useRoster ? [attending.length] : []), ...Array.from({ length: 18 }, (_, i) => i + 1)])])} disabled={draft.useRoster} onChange={value => setting('players', Number(value))} />
                <Choice fill label="Coaches" value={String(s.coaches)} options={numericOptions([1, 2, 3, 4, 5, 6])} onChange={value => setting('coaches', Number(value))} /></FieldRow>
              {draft.useRoster && <AttendanceControls players={board.players} ids={attending.map(player => player.id)} onChange={attendeeIds => change({ attendeeIds })} />}
              <PriorityControls settings={s} onChange={settings => change({ settings })} />
            </View>
            <View style={c.stack}>
              <Choice label="Location" value={s.environment} options={[{ value: 'indoor', label: 'Indoor' }, { value: 'outdoor', label: 'Outdoor' }]} onChange={value => setting('environment', value as PracticeSettings['environment'])} />
              <EquipmentControls settings={s} onChange={settings => change({ settings })} />
            </View>
          </ResponsiveColumns>
          <StatsPracticeFocus board={board} onFocus={focus => setting('focus', focus)} />
        </View>}
        <Button onPress={() => generate(Date.now())}>{editingSetup ? 'Build with these settings' : 'Build practice'}</Button>
      </View>
    </Panel>}

    {draft.mode === 'sessions' && (board.practicePlans?.length ?
      <Choice label="Saved practice" value={draft.selected ?? ''} options={board.practicePlans.map(item => ({ value: item.id, label: `${item.name}${item.date ? ` · ${displayDate(item.date)}` : ''}` }))} onChange={select} /> :
      <EmptyState icon="clock" title="No saved practices" description="Build a practice and save it for your coaching staff." action="Build a practice" onPress={() => change({ mode: 'builder' })} />)}

    {showPlan && activePhase && <>
      <Panel style={p.panel}>
        <View style={p.card}>
          <View style={c.row}>
            <View style={c.grow}>
              <Text accessibilityRole="header" style={p.sectionTitle}>{plan.name}</Text>
              <Text style={c.small}>{[plan.date && displayDate(plan.date), `${plan.settings.minutes} min`, `${plan.settings.players} players`].filter(Boolean).join(' · ')}</Text>
            </View>
            <IconAction icon="more" label="Practice options" onPress={() => { setDeleteOpen(false); setPlanOptions(true); }} />
          </View>
          <View style={p.planActions}>
            <View style={p.planAction}>
              <Button secondary disabled={savingPlan} onPress={() => regenerate(Date.now())}>Generate new plan</Button>
            </View>
            {!draft.selected && <View style={p.planAction}>
              <Button disabled={!writable || savingPlan} onPress={() => { void savePlan(); }}>
                {savingPlan ? 'Saving…' : 'Save to team'}
              </Button>
            </View>}
          </View>
          <StatusMessage text={regenerationStatus} error={regenerationFailed} />
        </View>
      </Panel>

      <ResponsiveColumns minimum={315} gap={16}>
        <View style={p.timer}>
          <View style={c.row}>
            <Text style={[p.timerLabel, c.grow]}>Block {selectedPhase + 1} of {plan.phases.length}</Text>
            <TextAction label="Edit time" light onPress={openTimerEdit} />
          </View>
          <Text style={p.timerTitle}>{practiceBlockTitle(activePhase.title)}</Text>
          <DisplayText style={p.time}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</DisplayText>
          <View style={p.timerActions}>
            <IconAction icon="back" label="Previous drill" light disabled={selectedPhase === 0} onPress={() => selectPhase(selectedPhase - 1)} />
            <View style={c.grow}><Button onDark onPress={() => toggleTimer(Date.now())}>{running ? 'Pause' : seconds === 0 ? 'Restart' : 'Start'}</Button></View>
            <IconAction icon="arrow" label="Next drill" light disabled={selectedPhase === plan.phases.length - 1} onPress={() => selectPhase(selectedPhase + 1)} />
          </View>
          <TextAction light label={activePhase.rotation !== undefined ? 'See station assignments' : 'How to run this drill'} onPress={() => openDrill({ kind: 'phase', index: selectedPhase })} />
          {!!(timerStatus || alertStatus) && <Text accessibilityLiveRegion="polite" style={p.timerLabel}>{[timerStatus, alertStatus].filter(Boolean).join(' ')}</Text>}
        </View>

        <View style={p.drills}>
          <View style={c.row}><Text accessibilityRole="header" style={[p.sectionTitle, c.grow]}>Practice plan</Text>
            {hasStations && <TextAction label={drillList === 'stations' ? 'Schedule' : 'Stations'} onPress={() => setDrillList(current => current === 'stations' ? 'schedule' : 'stations')} />}
          </View>
          <Panel style={p.panel}>
            {hasStations && drillList === 'stations' ? plan.stations.map((item, index) =>
              <DrillRow key={`${plan.id}:station:${index}`} label={`Coach ${index + 1} · ${plan.sizes[index]} players`} title={item.name}
                summary={practiceDrillSteps(item.drillId, item.name, undefined, item.how)[0]} locked={!!item.locked} lockDisabled={!canLock}
                onOpen={() => openDrill({ kind: 'station', index })} onLock={() => toggleDrillLock('stations', index)} />) :
              plan.phases.map((item, index) =>
                <DrillRow key={`${plan.id}:phase:${index}`} label={`${formatClock(plan.settings.start, item.start)} · ${item.duration} min`} title={practiceBlockTitle(item.title)}
                  current={index === selectedPhase} summary={phaseSummary(item)} locked={!!item.locked} lockDisabled={!canLock}
                  onOpen={() => openDrill({ kind: 'phase', index })} onLock={() => toggleDrillLock('phases', index)} />)}
          </Panel>
        </View>
      </ResponsiveColumns>

      <Sheet title="Practice options" open={planOptions} onClose={() => setPlanOptions(false)} maxWidth={420}>
        {!draft.selected && <Button secondary onPress={() => { setPlanOptions(false); setEditingSetup(true); change({mode:'builder'}); }}>Adjust setup</Button>}
        {draft.selected && <Button secondary onPress={() => {
          setPlanOptions(false);
          const preview = { ...plan, id: randomUUID() };
          change({ preview, selected: undefined, mode: 'builder', date: plan.date, settings: plan.settings, phase: 0, seconds: preview.phases[0].duration * 60, deadline: null });
        }}>Edit a copy</Button>}
        <Button secondary onPress={sharePlan}>Share plan</Button>
        {draft.selected && <TextAction label={deleteOpen ? 'Keep practice' : 'Delete saved practice'} danger disabled={!writable} onPress={() => setDeleteOpen(open => !open)} />}
        {deleteOpen && <><Text style={ui.body}>Remove {plan.name} from saved practices?</Text><Button disabled={!writable} onPress={() => {
          void commit(b => ({ ...b, practicePlans: (b.practicePlans ?? []).filter(item => item.id !== plan.id), activePracticeId: b.activePracticeId === plan.id ? '' : b.activePracticeId })).then(ok => {
            if (ok) { change({ selected: undefined, preview: undefined, deadline: null, seconds: 0 }); setPlanOptions(false); setDeleteOpen(false); }
            else setMessage('Practice was not deleted. Check the team sync message.');
          });
        }}>Confirm delete</Button></>}
      </Sheet>

      <Sheet title={station?.name ?? practiceBlockTitle(phase?.title) ?? 'Drill'} open={!!drillTarget} onClose={() => setDrillTarget(null)}>
        {station && <>
          {fromPhase !== undefined && <TextAction label="Back to rotation" onPress={() => openDrill({ kind: 'phase', index: fromPhase })} />}
          <DrillDetails selection={{ id: station.drillId, name: station.name, where: station.where, notes: station.how, assignment: `Station ${stationIndex + 1} · ${groupLabel(stationGroup(stationIndex))}` }} />
          {!!plan.groups?.[stationGroup(stationIndex)]?.length && <Text style={c.small}>{plan.groups[stationGroup(stationIndex)].map(formatPlayerName).join(', ')}</Text>}
          {canSwapStation && <StationPicker plan={plan} index={stationIndex} onPick={id => safely(() => updatePlan(swapStation(plan, stationIndex, id)))} />}
        </>}
        {phase && phase.rotation !== undefined && !editingBlock && <>
          <Text style={ui.body}>Send each group to its assigned station. Tap a station for drill steps.</Text>
          <Panel>{stations.map((item, index) => <Pressable key={index} accessibilityRole="button" style={p.rotationRow}
            onPress={() => openDrill({ kind: 'station', index, fromPhase: phaseIndex })}>
            <View style={c.grow}><Text style={c.small}>{groupLabel(stationGroup(index))} · Station {index + 1}</Text><Text style={ui.rowTitle}>{item.name}</Text></View>
            <Icon name="arrow" size={16} />
          </Pressable>)}</Panel>
        </>}
        {phase && phase.rotation === undefined && !editingBlock && <DrillDetails selection={{ id: phase.drillId, kind: phase.kind, name: phase.title, where: phase.where, notes: phase.detail }} />}
        {phase && !draft.selected && !phase.locked && (editingBlock ? <>
          {phase.kind === 'sequential' && <Choice label="Drill" value={phase.drillId ?? ''} options={availableDrills({...plan.settings,coaches:1}).map(item => ({value:item.id,label:item.name}))} onChange={id=>safely(()=>updatePlan(swapPhaseDrill(plan,phaseIndex,id)))} />}
          <Field label="Block title" value={phase.title} onChange={title => change({ preview: { ...plan, phases: plan.phases.map((item,i) => i === phaseIndex ? { ...item, title } : item) } })} />
          <Choice label="Block duration" value={String(phase.duration)} options={numericOptions(Array.from({length:28},(_,i)=>i+3), ' min')} onChange={value => safely(() => updatePlan(changeDuration(plan,phaseIndex,Number(value))))} />
          <Field label="Instructions" value={phase.detail} onChange={detail => change({ preview: { ...plan, phases: plan.phases.map((item,i) => i === phaseIndex ? { ...item, detail } : item) } })} multiline />
          <Button onPress={() => setEditingBlock(false)}>Done</Button>
        </> : <View style={p.actions}>
          <TextAction label="Edit block" onPress={() => setEditingBlock(true)} />
          <TextAction label="Move up" disabled={phaseIndex === 0 || plan.phases[phaseIndex - 1]?.locked} onPress={() => { updatePlan(movePhase(plan,phaseIndex,-1)); setDrillTarget({kind:'phase',index:phaseIndex-1}); }} />
          <TextAction label="Move down" disabled={phaseIndex === plan.phases.length - 1 || plan.phases[phaseIndex + 1]?.locked} onPress={() => { updatePlan(movePhase(plan,phaseIndex,1)); setDrillTarget({kind:'phase',index:phaseIndex+1}); }} />
        </View>)}
      </Sheet>

      <Sheet title="Edit drill timer" maxWidth={400} open={!!timerEdit} onClose={() => setTimerEdit(null)}>
        {timerEdit && <>
          <Text style={ui.heading}>{practiceBlockTitle(activePhase.title)}</Text>
          <TimerDurationPicker minutes={timerEdit.minutes} seconds={timerEdit.seconds}
            onMinutesChange={minutes => setTimerEdit(current => current && { minutes, seconds: minutes === 180 ? 0 : current.seconds })}
            onSecondsChange={seconds => setTimerEdit(current => current && { ...current, seconds: current.minutes === 180 ? 0 : seconds })} />
          {!validTimerEdit && <Text style={c.small}>Choose at least one second.</Text>}
          <Button disabled={!validTimerEdit} onPress={applyTimerEdit}>Apply time</Button>
        </>}
      </Sheet>
    </>}
  </View>;
}

function DrillRow({ label, title, summary, current, locked, lockDisabled, onOpen, onLock }: {
  label: string; title: string; summary?: string; current?: boolean; locked: boolean; lockDisabled: boolean; onOpen: () => void; onLock: () => void;
}) {
  return <View style={[p.drillRow, current && p.currentDrill]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${label}`} accessibilityHint="Opens drill instructions"
      accessibilityState={{ selected: current }} onPress={onOpen} style={p.drillMain}>
      <View style={p.drillText}>
        <Text style={c.small}>{label}</Text><Text style={ui.rowTitle}>{title}</Text>
        {!!summary && <Text numberOfLines={2} style={c.small}>{summary}</Text>}
      </View>
      <Icon name="arrow" size={14} />
    </Pressable>
    <DrillLock title={title} locked={locked} disabled={lockDisabled} onPress={onLock} />
  </View>;
}

function TextAction({ label, onPress, disabled, light, danger }: { label: string; onPress: () => void; disabled?: boolean; light?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[p.textAction, disabled && ui.dim]}>
    <Text style={[p.linkText, light && p.lightLink, danger && c.danger]}>{label}</Text>
  </Pressable>;
}

function IconAction({ icon, label, onPress, disabled, light }: { icon: 'back' | 'arrow' | 'more'; label: string; onPress: () => void; disabled?: boolean; light?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[p.iconButton, light && p.timerIcon, disabled && ui.dim]}>
    <Icon name={icon} size={19} color={light ? palette.white : palette.ink} />
  </Pressable>;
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
const p = StyleSheet.create({
  workspace: { gap: 14, minWidth: 0 },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabs: { flex: 1, flexDirection: 'row', padding: 3, gap: 2, backgroundColor: palette.raised, borderRadius: 10 },
  tab: { flex: 1, minHeight: 43, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderRadius: 7 },
  tabActive: { backgroundColor: palette.navy },
  tabText: { color: palette.ink, fontSize: 14, fontWeight: '700' },
  tabTextActive: { color: palette.white },
  libraryButton: { flexDirection: 'row', gap: 7, minHeight: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 9 },
  panel: { borderRadius: 12, overflow: 'hidden' },
  card: { padding: 14, gap: 12 },
  sectionTitle: { color: palette.ink, fontSize: 19, lineHeight: 25, fontWeight: '800' },
  optionRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: palette.line, paddingVertical: 6 },
  setupField: { flex: 1, minWidth: 0 },
  setupOptions: { gap: 12 },
  planActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  planAction: { flexGrow: 1, flexBasis: 124, maxWidth: 210 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  textAction: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: palette.ink, fontSize: 13, fontWeight: '800' },
  lightLink: { color: '#E0EDFA' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: palette.line },
  timerIcon: { height: 46, borderColor: '#52728C' },
  timer: { backgroundColor: palette.navy, borderRadius: 12, padding: 15, gap: 4 },
  timerTitle: { color: palette.white, fontSize: 19, lineHeight: 25, fontWeight: '800' },
  timerLabel: { color: '#C7D9EA', fontSize: 12, lineHeight: 17 },
  time: { color: '#FF986B', fontSize: 55, fontVariant: ['tabular-nums'], lineHeight: 64, paddingBottom: 4, textAlign: 'center' },
  timerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  drills: { gap: 8 },
  drillRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  currentDrill: { backgroundColor: palette.badgeSurface },
  drillMain: { flex: 1, minWidth: 0, minHeight: 58, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  drillText: { flex: 1, minWidth: 0, gap: 4 },
  rotationRow: { flexDirection: 'row', alignItems: 'center', padding: 12, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  lockButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  lockSelected: { backgroundColor: palette.raised },
  action: { width: '100%', minHeight: 46, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.navy, borderWidth: 1, borderColor: palette.navy },
  onDark: { backgroundColor: palette.accent, borderColor: palette.accent },
  secondary: { backgroundColor: palette.panel, borderColor: palette.line },
  actionText: { fontSize: 14, fontWeight: '800', color: palette.white, textAlign: 'center' },
  secondaryText: { color: palette.ink },
});
