import type { Board, Stat } from '../coaching/board';
import { formatOuts, groupLabels, inningsOuts, seasonKey, statsSource, statValue, type StatGroup } from '../coaching/stat-data';

type Sample = { count: number; chances: number; reportedRate?: boolean };
type Skill = {
  group: StatGroup;
  title: string;
  target: number;
  peerGap: number;
  early: number;
  established: number;
  sample: (stat: Stat | undefined) => Sample | undefined;
  evidence: (sample: Sample) => string;
};

function counts(stat: Stat | undefined, group: StatGroup, countKey: string, chanceKey: string) {
  const count = statValue(stat, group, countKey);
  const chances = statValue(stat, group, chanceKey);
  if (count === undefined || chances === undefined || !Number.isSafeInteger(count) ||
      !Number.isSafeInteger(chances) || count < 0 || chances < count) return undefined;
  return { count, chances };
}

function onBaseCounts(stat: Stat | undefined) {
  const [ab, hits, walks, hitByPitch, sacrificeFlies] = ['AB', 'H', 'BB', 'HBP', 'SF'].map(key => statValue(stat, 'batting', key));
  if (ab === undefined || hits === undefined || walks === undefined || hitByPitch === undefined ||
      sacrificeFlies === undefined || [ab, hits, walks, hitByPitch, sacrificeFlies].some(value => !Number.isSafeInteger(value) || value < 0) ||
      hits > ab) return undefined;
  return { count: ab - hits + sacrificeFlies, chances: ab + walks + hitByPitch + sacrificeFlies };
}

function reportedBattingRate(stat: Stat | undefined, metric: 'AVG' | 'OBP', workloadKey: 'AB' | 'PA'): Sample | undefined {
  const rate = statValue(stat, 'batting', metric);
  const chances = statValue(stat, 'batting', workloadKey);
  if (rate === undefined || rate < 0 || rate > 1 || chances === undefined || !Number.isSafeInteger(chances) || chances <= 0) return undefined;
  return { count: (1 - rate) * chances, chances, reportedRate: true };
}

function perInning(stat: Stat | undefined, keys: string[]) {
  const outs = inningsOuts(statValue(stat, 'pitching', 'IP'));
  const totals = keys.map(key => statValue(stat, 'pitching', key));
  if (!outs || totals.some(value => value === undefined || value < 0 || !Number.isSafeInteger(value))) return undefined;
  return { count: totals.reduce<number>((sum, value) => sum + (value ?? 0), 0), chances: outs };
}

const skills: Skill[] = [
  {
    group: 'batting', title: 'Two-strike contact', target: 0.25, peerGap: 0.10, early: 3, established: 20,
    sample: stat => counts(stat, 'batting', 'SO', 'PA'),
    evidence: ({ count, chances }) => `${count} strikeouts / ${chances} plate appearances`,
  },
  {
    group: 'batting', title: 'Getting on base', target: 0.65, peerGap: 0.12, early: 6, established: 20,
    sample: stat => onBaseCounts(stat) ?? reportedBattingRate(stat, 'OBP', 'PA'),
    evidence: ({ count, chances, reportedRate }) => reportedRate
      ? `${(1 - count / chances).toFixed(3)} OBP · ${chances} plate appearances`
      : `${chances - count} times on base / ${chances} chances · ${(1 - count / chances).toFixed(3)} OBP`,
  },
  {
    group: 'batting', title: 'Getting hits', target: 0.75, peerGap: 0.12, early: 6, established: 20,
    sample: stat => {
      const sample = counts(stat, 'batting', 'H', 'AB');
      return sample ? { count: sample.chances - sample.count, chances: sample.chances } : reportedBattingRate(stat, 'AVG', 'AB');
    },
    evidence: ({ count, chances, reportedRate }) => reportedRate
      ? `${(1 - count / chances).toFixed(3)} AVG · ${chances} at-bats`
      : `${chances - count} hits / ${chances} at-bats · ${(1 - count / chances).toFixed(3)} AVG`,
  },
  {
    group: 'pitching', title: 'Pitching command', target: 0.15, peerGap: 0.08, early: 6, established: 20,
    sample: stat => counts(stat, 'pitching', 'BB', 'BF'),
    evidence: ({ count, chances }) => `${count} walks / ${chances} batters faced`,
  },
  {
    group: 'pitching', title: 'Limiting hits', target: 0.30, peerGap: 0.10, early: 6, established: 20,
    sample: stat => counts(stat, 'pitching', 'H', 'BF'),
    evidence: ({ count, chances }) => `${count} hits allowed / ${chances} batters faced`,
  },
  {
    group: 'pitching', title: 'Keeping runners off base', target: 1.75 / 3, peerGap: 0.5 / 3, early: 6, established: 15,
    sample: stat => perInning(stat, ['BB', 'H']),
    evidence: ({ count, chances }) => `${(3 * count / chances).toFixed(2)} WHIP · ${count} walks plus hits in ${formatOuts(chances)} IP`,
  },
  {
    group: 'pitching', title: 'Run prevention', target: 1 / 3, peerGap: 0.35 / 3, early: 6, established: 15,
    sample: stat => perInning(stat, ['ER']),
    evidence: ({ count, chances }) => `${count} earned runs in ${formatOuts(chances)} innings`,
  },
  {
    group: 'fielding', title: 'Fielding consistency', target: 0.12, peerGap: 0.08, early: 4, established: 12,
    sample: stat => counts(stat, 'fielding', 'E', 'TC'),
    evidence: ({ count, chances }) => `${count} errors / ${chances} fielding chances`,
  },
];

type Assessment = { group: StatGroup; title: string; status: 'recommended' | 'watch' | 'check-in' | 'collect' | 'clear'; score: number; evidence: string };

function assessSkill(skill: Skill, sample: Sample | undefined, peerRate?: number): Assessment {
  const base = { group: skill.group, title: skill.title, score: 0, evidence: '' };
  if (!sample || sample.chances < skill.early) return { ...base, status: 'collect' };

  const rate = sample.count / sample.chances;
  const established = sample.chances >= skill.established;
  const boundary = skill.target + (established ? 0 : skill.peerGap);
  const evidence = skill.evidence(sample);
  const weight = sample.chances / (sample.chances + skill.established);
  if (rate >= boundary) {
    return { ...base, evidence, status: established ? 'recommended' : 'watch',
      score: weight * (rate - skill.target) / skill.peerGap };
  }
  if (established && peerRate !== undefined && rate - peerRate >= skill.peerGap) {
    return { ...base, status: 'watch', evidence: `${evidence} · Below team peers in this area`,
      score: weight * (rate - peerRate) / skill.peerGap };
  }
  return { ...base, evidence, status: established ? 'clear' : 'collect' };
}

export function organizationDevelopment(board: Board, season = seasonKey(board), group: StatGroup | 'all' = 'all') {
  const source = statsSource(board, season);
  const rows = board.players.map(player => ({ player, stat: source.stats[player.id], assessments: [] as Assessment[] }));

  for (const skill of skills) {
    const samples = rows.map(row => skill.sample(row.stat));
    const totals = samples.reduce<Sample & { players: number }>((sum, sample) => sample && sample.chances >= skill.established
      ? { count: sum.count + sample.count, chances: sum.chances + sample.chances, players: sum.players + 1 }
      : sum, { count: 0, chances: 0, players: 0 });
    rows.forEach((row, index) => {
      const sample = samples[index];
      const peerRate = sample && sample.chances >= skill.established && totals.players >= 3
        ? (totals.count - sample.count) / (totals.chances - sample.chances) : undefined;
      row.assessments.push(assessSkill(skill, sample, peerRate));
    });
  }

  const areas = (Object.keys(groupLabels) as StatGroup[]).filter(area => group === 'all' || group === area).map(area => {
    const signals = rows.flatMap(row => {
      const focus = strongestDevelopmentSignals(row.assessments.filter(assessment => assessment.group === area))[0];
      return focus ? [{ player: row.player, focus }] : [];
    }).sort((a, b) => compareSignals(a.focus, b.focus) ||
      a.player.name.localeCompare(b.player.name) || a.player.id.localeCompare(b.player.id)).slice(0, 2);
    if (area === 'batting' && !signals.length) {
      const checkIn = battingCheckIn(rows);
      if (checkIn) {
        checkIn.row.assessments.push(checkIn.focus);
        signals.push({ player: checkIn.row.player, focus: checkIn.focus });
      }
    }
    const hasEnoughData = rows.some(row => row.assessments.some(assessment => assessment.group === area && assessment.status === 'clear'));
    return { area, signals, hasEnoughData };
  });
  return { source, rows, areas, season };
}

type DevelopmentRow = { player: Board['players'][number]; stat: Stat | undefined; assessments: Assessment[] };

/** Suggest one conversation when there is a measurable team-relative gap, but no stronger batting signal. */
function battingCheckIn(rows: DevelopmentRow[]) {
  let best: { row: DevelopmentRow; focus: Assessment } | undefined;
  for (const skill of skills.filter(skill => skill.group === 'batting')) {
    const qualified = rows.flatMap(row => {
      const sample = skill.sample(row.stat);
      return sample && sample.chances >= skill.established ? [{ row, sample, rate: sample.count / sample.chances }] : [];
    });
    if (qualified.length < 2) continue;
    qualified.sort((a, b) => b.rate - a.rate || b.sample.chances - a.sample.chances || a.row.player.id.localeCompare(b.row.player.id));
    const [candidate, ...peers] = qualified;
    const peerRate = peers.reduce((sum, peer) => sum + peer.rate, 0) / peers.length;
    const gap = candidate.rate - peerRate;
    if (gap < 0.025) continue;
    const score = gap / skill.peerGap;
    if (!best || score > best.focus.score) {
      best = { row: candidate.row, focus: {
        group: 'batting', title: skill.title, status: 'check-in', score,
        evidence: `${skill.evidence(candidate.sample)} · ${(gap * 100).toFixed(1)} percentage points behind comparable teammates`,
      } };
    }
  }
  return best;
}

export function developmentSignalLabel(status: Assessment['status']) {
  return status === 'recommended' ? 'Coaching follow-up' : status === 'check-in' ? 'Batting check-in' : 'Worth watching';
}

function compareSignals(a: Assessment, b: Assessment) {
  return Number(b.status === 'recommended') - Number(a.status === 'recommended') || b.score - a.score;
}

export function strongestDevelopmentSignals(assessments: Assessment[]) {
  return assessments.filter(a => a.status === 'recommended' || a.status === 'watch' || a.status === 'check-in').sort(compareSignals);
}
