import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Panel, Section, palette, ui } from './app-ui';
import { Choice, Chips, c } from './coaching-ui';
import { availableColumns, formatStat, groupLabels, statValue, type StatGroup } from '@/lib/coaching/stat-data';
import type { Player, Stat } from '@/lib/coaching/board';

const groups: StatGroup[] = ['batting', 'pitching', 'fielding'];
const metricLabels: Record<StatGroup, Record<string, string>> = {
  batting: {
    OPS: 'On-base plus slugging', AVG: 'Batting average', OBP: 'On-base percentage', SLG: 'Slugging percentage',
    H: 'Hits', HR: 'Home runs', R: 'Runs', RBI: 'Runs batted in', BB: 'Walks', SO: 'Strikeouts',
    SB: 'Stolen bases', PA: 'Plate appearances', AB: 'At-bats', GP: 'Games played',
  },
  pitching: {
    ERA: 'Earned run average', WHIP: 'Walks and hits per inning', IP: 'Innings pitched', SO: 'Strikeouts',
    BB: 'Walks allowed', H: 'Hits allowed', ER: 'Earned runs', BF: 'Batters faced', '#P': 'Pitches thrown',
    BAA: 'Batting average against', GP: 'Games pitched',
  },
  fielding: {
    FPCT: 'Fielding percentage', TC: 'Total chances', PO: 'Putouts', A: 'Assists', E: 'Errors', DP: 'Double plays',
  },
};
const pitchingActivity = ['IP', 'BF', 'GP', '#P'];

const lowerFirst = new Set(['ERA', 'WHIP', 'BAA', 'E']);

export function DirectorTeamStats({ players, stats, onPlayer }: {
  players: Player[];
  stats: Record<string, Stat>;
  onPlayer: (id: string, group: StatGroup) => void;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<StatGroup>('batting');
  const [metric, setMetric] = useState('');
  const [reverse, setReverse] = useState(false);
  const labels = metricLabels[group];
  const rankedPlayers = useMemo(() => group === 'pitching'
    ? players.filter(player => pitchingActivity.some(key => (statValue(stats[player.id], 'pitching', key) ?? 0) > 0))
    : players, [group, players, stats]);
  const keys = useMemo(() => {
    const groupStats = group === 'pitching'
      ? Object.fromEntries(rankedPlayers.map(player => [player.id, stats[player.id]]))
      : stats;
    const available = new Set(availableColumns(groupStats, group));
    return [...Object.keys(labels).filter(key => available.delete(key)), ...Array.from(available).sort()];
  }, [stats, group, labels, rankedPlayers]);
  const selected = keys.includes(metric) ? metric : keys[0];
  const ascending = lowerFirst.has(selected) !== reverse;
  const rows = useMemo(() => open && selected ? rankedPlayers
    .map(player => ({ player, value: statValue(stats[player.id], group, selected) }))
    .sort((a, b) => {
      if (a.value === undefined && b.value !== undefined) return 1;
      if (b.value === undefined && a.value !== undefined) return -1;
      return (ascending ? 1 : -1) * ((a.value ?? 0) - (b.value ?? 0))
        || a.player.name.localeCompare(b.player.name) || a.player.id.localeCompare(b.player.id);
    }) : [], [open, selected, rankedPlayers, stats, group, ascending]);

  return <Section title="Team player stats">
    <Button secondary onPress={() => setOpen(value => !value)}>{open ? 'Hide team player stats' : 'View team player stats'}</Button>
    {open && <>
      <Chips values={groups.map(value => ({ value, label: groupLabels[value] }))} selected={group}
        onSelect={value => { setGroup(value); setMetric(''); setReverse(false); }} />
      {selected ? <>
        <Choice label="Rank by" value={selected} options={keys.map(key => ({
          value: key, label: labels[key] ? `${labels[key]} (${key})` : key,
        }))} onChange={value => { setMetric(value); setReverse(false); }} />
        <View style={c.row}>
          <Text style={[c.small, c.grow]}>{rows.filter(row => row.value !== undefined).length} of {rankedPlayers.length} {group === 'pitching' ? 'pitchers' : 'players'} have this stat</Text>
          <Button secondary onPress={() => setReverse(value => !value)}>{ascending ? 'Lowest first ↑' : 'Highest first ↓'}</Button>
        </View>
        <Panel>
          <View style={[s.row, s.header]}>
            <Text style={[s.headerText, s.rank]}>#</Text>
            <Text style={[s.headerText, ui.flex]}>Player</Text>
            <Text style={[s.headerText, s.value]}>{selected}</Text>
          </View>
          {rows.map(({ player, value }, index) => <Pressable key={player.id} accessibilityRole="button"
            accessibilityLabel={`${player.name}, ${labels[selected] ?? selected}: ${value === undefined ? 'not recorded' : formatStat(value, selected)}`}
            onPress={() => onPlayer(player.id, group)}
            style={({ pressed }) => [s.row, s.playerRow, index % 2 === 1 && s.stripe, pressed && ui.dim]}>
            <Text style={[c.small, s.rank]}>{value === undefined ? '—' : index + 1}</Text>
            <Text style={[ui.rowTitle, ui.flex]}>{player.number ? `#${player.number} · ` : ''}{player.name}</Text>
            <Text style={[ui.rowTitle, s.value]}>{formatStat(value, selected)}</Text>
          </Pressable>)}
        </Panel>
      </> : <Text style={ui.body}>No {group} stats are recorded for this season.</Text>}
    </>}
  </Section>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  header: { backgroundColor: palette.navy, minHeight: 42 },
  headerText: { color: palette.white, fontWeight: '700' },
  rank: { width: 30 },
  value: { minWidth: 62, textAlign: 'right', fontVariant: ['tabular-nums'] },
  playerRow: { minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.line },
  stripe: { backgroundColor: '#F3F6F8' },
});
