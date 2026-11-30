import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Panel, palette, ui } from './app-ui';
import { c } from './coaching-ui';
import { DisplayText } from './sports-type';
import { availableColumns, formatStat, groupLabels, statValue, type StatGroup } from '@/lib/coaching/stat-data';
import { assessDevelopment, strongestDevelopmentSignals, type organizationDevelopment } from '@/lib/organizations/development';

type PlayerReport = ReturnType<typeof organizationDevelopment>['rows'][number];

const groups = [
  { value: 'batting', label: 'Batting' },
  { value: 'pitching', label: 'Pitching' },
  { value: 'fielding', label: 'Fielding' },
] as const;

const keyStats: Record<StatGroup, { key: string; label: string }[]> = {
  batting: [
    { key: 'AVG', label: 'Batting average' },
    { key: 'OBP', label: 'On-base percentage' },
    { key: 'H', label: 'Hits' },
    { key: 'PA', label: 'Plate appearances' },
  ],
  pitching: [
    { key: 'IP', label: 'Innings pitched' },
    { key: 'ERA', label: 'Earned run average' },
    { key: 'SO', label: 'Strikeouts' },
    { key: 'BB', label: 'Walks allowed' },
  ],
  fielding: [
    { key: 'TC', label: 'Fielding chances' },
    { key: 'E', label: 'Errors' },
    { key: 'PO', label: 'Putouts' },
    { key: 'A', label: 'Assists' },
  ],
};

export function DirectorPlayerProfile({ report, season, initialGroup, onChoosePlayer }: {
  report: PlayerReport;
  season: string;
  initialGroup: StatGroup;
  onChoosePlayer: () => void;
}) {
  const [group, setGroup] = useState(initialGroup);
  const [expanded, setExpanded] = useState(false);
  const { player, stat } = report;
  const metrics = keyStats[group].map(metric => ({ ...metric, value: statValue(stat, group, metric.key) }));
  const columns = availableColumns({ player: stat ?? {} }, group);
  const assessments = assessDevelopment(stat, group);
  const signals = strongestDevelopmentSignals(assessments);
  const needsData = assessments.every(assessment => assessment.status === 'collect');

  return <>
    <View style={s.header}>
      <Text style={s.kicker}>{player.number ? `#${player.number} · ` : ''}{season} SEASON</Text>
      <DisplayText style={s.name}>{player.name}</DisplayText>
      {!!player.positions?.length && <Text style={s.positions}>{player.positions.join(' · ')}</Text>}
    </View>
    <Button secondary onPress={onChoosePlayer}>Choose another player</Button>
    <View style={s.tabs} accessibilityRole="tablist">
      {groups.map(item => <Pressable key={item.value} accessibilityRole="tab"
        accessibilityState={{ selected: group === item.value }}
        onPress={() => { setGroup(item.value); setExpanded(false); }}
        style={[s.tab, group === item.value && s.activeTab]}>
        <Text style={[ui.label, group === item.value && s.activeLabel]}>{item.label}</Text>
      </Pressable>)}
    </View>
    <Text style={ui.heading}>{groupLabels[group]} overview</Text>
    <View style={s.grid}>
      {metrics.map(metric => <View key={metric.key} style={s.metric}>
        <Text style={c.small}>{metric.label}</Text>
        <DisplayText style={s.value}>{formatStat(metric.value, metric.key)}</DisplayText>
      </View>)}
    </View>
    {signals.map(focus => <Panel key={focus.title} accent={focus.status === 'recommended' ? 'orange' : 'navy'}><View style={ui.inset}>
      <Text style={ui.label}>{focus.status === 'recommended' ? 'Recommended practice focus' : 'Worth watching'}</Text>
      <Text style={ui.heading}>{focus.title}</Text>
      <Text style={ui.body}>{focus.evidence}</Text>
      <Text style={ui.body}>{focus.drill}</Text>
      <Text style={c.small}>{focus.track}</Text>
    </View></Panel>)}
    {!columns.length && <Text style={c.small}>No stats recorded for this area this season.</Text>}
    {needsData && columns.length > 0 &&
      <Text style={c.small}>More data is needed for a practice recommendation.</Text>}
    {columns.length > 0 && <Button secondary onPress={() => setExpanded(value => !value)}>
      {expanded ? 'Hide full breakdown' : 'View full breakdown'}
    </Button>}
    {expanded && columns.length > 0 && <Panel><View style={ui.inset}>
      {columns.map(key => <View key={key} style={s.breakdownRow}>
        <Text style={[ui.body, ui.flex]}>{keyStats[group].find(metric => metric.key === key)?.label ?? key}</Text>
        <Text style={ui.rowTitle}>{formatStat(statValue(stat, group, key), key)}</Text>
      </View>)}
    </View></Panel>}
  </>;
}

const s = StyleSheet.create({
  header: { backgroundColor: palette.navy, borderRadius: 10, borderBottomWidth: 3, borderBottomColor: palette.accent, padding: 18, gap: 6 },
  kicker: { color: '#BCD0DC', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  name: { color: palette.white, fontSize: 36, lineHeight: 40 },
  positions: { color: '#BCD0DC', fontSize: 13 },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: 6, backgroundColor: palette.panel },
  activeTab: { backgroundColor: palette.navy, borderColor: palette.navy },
  activeLabel: { color: palette.white },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexBasis: '45%', flexGrow: 1, minWidth: 0, minHeight: 88, justifyContent: 'space-between', backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 8, padding: 12, gap: 4 },
  value: { color: palette.ink, fontSize: 30, fontVariant: ['tabular-nums'] },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line, paddingVertical: 8 },
});
