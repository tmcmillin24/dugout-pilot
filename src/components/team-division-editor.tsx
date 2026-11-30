import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Loading, Panel, Section, StatusMessage, ui } from './app-ui';
import { TeamDivisionFields, type TeamDivisionDraft } from './team-division-fields';
import { getRulesContext } from '@/lib/coaching/rules-context';
import { readTeamBoard, saveTeamDivision } from '@/lib/coaching/team-division';
import { teamError, type Team } from '@/lib/teams';

export function TeamDivisionEditor({ team, onSaved }: { team: Team; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<TeamDivisionDraft | null>(null);
  const [saved, setSaved] = useState<TeamDivisionDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadVersion, setLoadVersion] = useState(0);
  const lock = useRef(false);

  useFocusEffect(useCallback(() => {
    let current = true;
    void readTeamBoard(team.id).then(result => {
      if (!current) return;
      const board = result?.board;
      const context = board && (board.rulesContext || board.rulesProfile === 'usssa-11u-2026')
        ? getRulesContext(board) : null;
      const value = { sport: context?.sport ?? '', age: context?.age ?? '' } as const;
      setDraft(value);
      setSaved(value);
      setError('');
    }).catch(reason => { if (current) setError(teamError(reason)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [team.id, loadVersion]));

  async function save() {
    if (lock.current || !draft?.sport || !draft.age) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await saveTeamDivision(team.id, team.name, { sport: draft.sport, age: draft.age });
      setSaved(draft);
      setNotice('Sport and age group saved.');
      await onSaved();
    } catch (reason) {
      setError(teamError(reason));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const changed = saved?.sport !== draft?.sport || saved?.age !== draft?.age;
  return <Section title="Sport and age group">
    <Panel><View style={ui.inset}>
      {loading ? <Loading /> : draft ? <>
        <TeamDivisionFields value={draft} onChange={value => { setDraft(value); setNotice(''); }} disabled={busy} />
        <Button secondary disabled={busy || !changed || !draft.sport || !draft.age}
          onPress={() => { void save(); }}>{busy ? 'Saving…' : 'Save sport and age group'}</Button>
      </> : <Button secondary onPress={() => { setLoading(true); setLoadVersion(version => version + 1); }}>Retry loading team details</Button>}
      <StatusMessage text={error} error />
      <StatusMessage text={notice} />
    </View></Panel>
  </Section>;
}
