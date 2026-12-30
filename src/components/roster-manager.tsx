import { EmptyState } from './empty-state';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Button, Panel, StatusMessage, palette, ui } from './app-ui';
import { Choice, Field, Sheet, c } from './coaching-ui';
import { useCoaching } from '@/providers/coaching-provider';
import { POSITIONS, type Board, type Player } from '@/lib/coaching/board';
import { removeRosterPlayer } from '@/lib/coaching/roster';

function splitRosterName(name: string): [string, string] {
  const reversed = name.trim().match(/^([^,]+),\s*([^,]+)$/);
  if (reversed && !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(reversed[2])) {
    return [reversed[2].trim(), reversed[1].trim()];
  }
  const [first = '', ...last] = name.trim().split(/\s+/);
  return [first, last.join(' ')];
}

export function Roster({ board }: { board: Board }) {
  const { commit, writable, busy } = useCoaching();
  const [player, setPlayer] = useState<Player | null>(null);
  const [existing, setExisting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [problem, setProblem] = useState('');
  const removing = useRef(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const fullName = `${firstName.trim()} ${lastName.trim()}`.replace(/\s+/g, ' ');
  const validName = /\p{L}/u.test(firstName) && /\p{L}/u.test(lastName) && fullName.length <= 100;
  function editPlayer(value: Player, isExisting = true) {
    const [first, last] = splitRosterName(value.name);
    setFirstName(first);
    setLastName(last);
    setProblem('');
    setConfirmDelete(false);
    setExisting(isExisting);
    setPlayer({ ...value });
  }
  async function deletePlayer() {
    if (!player || !writable || removing.current) return;
    removing.current = true;
    setProblem('');
    try {
      if (await commit(board => removeRosterPlayer(board, player.id))) setPlayer(null);
      else setProblem('Player could not be deleted. Check the team message and try again.');
    } finally {
      removing.current = false;
    }
  }

  return <><Button disabled={!writable} onPress={() => { editPlayer({ id: randomUUID(), name: '', number: '', bats: 'R', throws: 'R', notes: '', positions: [] }, false); }}>ADD PLAYER</Button>{!board.players.length&&<EmptyState icon="teams" title="Build your team roster" description="Add each player’s name, jersey number and playable positions. Elite teams can also create their roster from a season CSV in Imports."/>}{!!board.players.length&&<Panel>{board.players.map(p => <Pressable key={p.id} accessibilityRole="button" onPress={() => editPlayer(p)} style={[c.item, c.row]}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={c.number}>{p.number || '—'}</Text><View style={c.grow}><Text style={ui.rowTitle}>{p.name}</Text><Text style={c.small}>#{p.number || '—'} · {p.positions?.join(' / ') || 'Add positions'}</Text></View><Text style={c.small}>EDIT</Text></Pressable>)}</Panel>}<Sheet title={confirmDelete ? 'Delete player?' : existing ? 'Edit player' : 'Add player'} open={!!player} onClose={() => { if (!busy) setPlayer(null); }}>{player && (confirmDelete ? <>
    <Text style={ui.rowTitle}>{player.name}</Text>
    <Text style={ui.body}>This removes the player’s roster entry, lineup assignments, pitching logs, and imported stats from this team.</Text>
    <Pressable accessibilityRole="button" disabled={!writable} onPress={() => { void deletePlayer(); }}
      style={[ui.button, { backgroundColor: palette.error }, !writable && ui.dim]}>
      <Text style={[ui.buttonText, { color: palette.white }]}>{busy ? 'DELETING…' : 'DELETE PLAYER'}</Text>
    </Pressable>
    <Button secondary disabled={busy} onPress={() => setConfirmDelete(false)}>CANCEL</Button>
    <StatusMessage text={problem} error />
  </> : <><Field label="First name" value={firstName} onChange={setFirstName} /><Field label="Last name" value={lastName} onChange={setLastName} />{!validName&&<Text style={c.small}>Enter both names as they appear in GameChanger (100 characters total).</Text>}<Field label="Jersey number" value={player.number} onChange={number => setPlayer({ ...player, number })} /><Choice label="Bats" value={player.bats} options={['R', 'L', 'S'].map(value => ({ value, label: value }))} onChange={bats => setPlayer({ ...player, bats })} /><Choice label="Throws" value={player.throws} options={['R', 'L'].map(value => ({ value, label: value }))} onChange={throws => setPlayer({ ...player, throws })} /><Text style={ui.label}>Playable positions</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{POSITIONS.map(pos => <Pressable key={pos} accessibilityRole="button" accessibilityLabel={pos === 'P' ? 'Pitcher' : pos === 'C' ? 'Catcher' : pos} accessibilityState={{ selected: !!player.positions?.includes(pos) }} onPress={() => setPlayer({ ...player, positions: player.positions?.includes(pos) ? player.positions.filter(p => p !== pos) : [...(player.positions ?? []), pos] })} style={[c.chip, player.positions?.includes(pos) && c.selected]}><Text style={[c.chipText, player.positions?.includes(pos) && c.selectedText]}>{pos}</Text></Pressable>)}</View><Text style={c.small}>Select every position this player can play. These choices filter the diamond and saved lineups.</Text><Field label="Notes" value={player.notes} onChange={notes => setPlayer({ ...player, notes })} multiline /><Button disabled={!writable || !validName} onPress={() => { void commit(b => {
      if (existing && !b.players.some(p => p.id === player.id)) throw new Error('This player is no longer on the roster.');
      const updated = { ...player, name: fullName };
      return { ...b, players: existing ? b.players.map(p => p.id === updated.id ? updated : p) : [...b.players, updated] };
    }).then(ok => { if (ok) setPlayer(null); else setProblem('Player was not saved. Close and check the team message.'); }); }}>SAVE PLAYER</Button>
    {existing&&<Button secondary disabled={!writable} onPress={() => { setProblem(''); setConfirmDelete(true); }}>DELETE PLAYER</Button>}
    <StatusMessage text={problem} error /></>)}</Sheet></>;
}
