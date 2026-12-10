import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Loading, Panel, Section, StatusMessage, ui } from './app-ui';
import { TeamDivisionFields, type TeamDivisionDraft } from './team-division-fields';
import { getRulesContext } from '@/lib/coaching/rules-context';
import { readTeamBoard, saveTeamDivision } from '@/lib/coaching/team-division';
import { teamError, type Team } from '@/lib/teams';

function sameDivision(a: TeamDivisionDraft, b: TeamDivisionDraft) {
  return a.sport === b.sport && a.age === b.age;
}

export function TeamDivisionEditor({ team, onSaved, refreshVersion }: { team: Team; onSaved: () => Promise<void>; refreshVersion: number }) {
  const [form, setForm] = useState<{ draft: TeamDivisionDraft; saved: TeamDivisionDraft } | null>(null);
  const draft = form?.draft;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadVersion, setLoadVersion] = useState(0);
  const lock = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    let current = true;
    const request = ++generation.current;
    void readTeamBoard(team.id).then(result => {
      if (!current || request !== generation.current || lock.current) return;
      const board = result?.board;
      const context = board && (board.rulesContext || board.rulesProfile === 'usssa-11u-2026')
        ? getRulesContext(board) : null;
      const value = { sport: context?.sport ?? '', age: context?.age ?? '' } as const;
      setForm(previous => ({
        saved: value,
        draft: previous && !sameDivision(previous.draft, previous.saved) ? previous.draft : value,
      }));
      setError('');
    }).catch(reason => { if (current && request === generation.current && !lock.current) setError(teamError(reason)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [team.id, loadVersion, refreshVersion]);

  async function save() {
    if (lock.current || !draft?.sport || !draft.age) return;
    lock.current = true;
    ++generation.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await saveTeamDivision(team.id, team.name, { sport: draft.sport, age: draft.age });
      setForm({ draft, saved: draft });
      setNotice('Sport and age group saved.');
      await onSaved();
    } catch (reason) {
      setError(teamError(reason));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const changed = form && !sameDivision(form.saved, form.draft);
  return <Section title="Sport and age group">
    <Panel><View style={ui.inset}>
      {loading ? <Loading /> : draft ? <>
        <TeamDivisionFields value={draft} onChange={value => { setForm(previous => previous && { ...previous, draft: value }); setNotice(''); }} disabled={busy} />
        <Button secondary disabled={busy || !changed || !draft.sport || !draft.age}
          onPress={() => { void save(); }}>Save sport and age group</Button>
      </> : <Button secondary onPress={() => { setLoading(true); setLoadVersion(version => version + 1); }}>Retry loading team details</Button>}
      <StatusMessage text={error} error />
      <StatusMessage text={notice} />
    </View></Panel>
  </Section>;
}
