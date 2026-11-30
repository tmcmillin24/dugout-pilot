import type { Board, Stat } from '../coaching/board';
import { groupLabels, seasonKey, statsSource, statValue, type StatGroup } from '../coaching/stat-data';

const skills = [
  {
    group: 'batting', title: 'Two-strike contact', count: 'SO', chances: 'PA',
    resultLabel: 'strikeouts', chanceLabel: 'plate appearances', threshold: 0.25, prior: [2, 8],
    drill: 'Use two-strike front toss. Work on covering the zone and putting hittable pitches in play.',
    track: 'Track strikeouts over the next 10 plate appearances.',
  },
  {
    group: 'batting', title: 'Getting on base', count: 'on-base', chances: 'on-base chances',
    resultLabel: 'times on base', chanceLabel: 'on-base chances', threshold: 0.65, prior: [6, 4],
    drill: 'Run a front-toss round with takes on pitches outside the zone and swings on good strikes.',
    track: 'Track hits, walks, and hit-by-pitches over the next 10 plate appearances.',
  },
  {
    group: 'pitching', title: 'Pitching command', count: 'BB', chances: 'BF',
    resultLabel: 'walks', chanceLabel: 'batters faced', threshold: 0.15, prior: [1, 9],
    drill: 'Use short target bullpens with a catcher and record pitch locations.',
    track: 'Track walks and batters faced in the next outing.',
  },
  {
    group: 'pitching', title: 'Limiting hits', count: 'H', chances: 'BF',
    resultLabel: 'hits allowed', chanceLabel: 'batters faced', threshold: 0.30, prior: [2, 8],
    drill: 'Run a live bullpen with a catcher calling locations. Review where hitters make hard contact.',
    track: 'Track hits allowed and batters faced in the next outing.',
  },
  {
    group: 'fielding', title: 'Clean fielding reps', count: 'E', chances: 'TC',
    resultLabel: 'errors', chanceLabel: 'fielding chances', threshold: 0.12, prior: [1, 9],
    drill: 'Use controlled ground-ball and catch-and-throw reps. Record fielding and throwing errors separately.',
    track: 'Track errors over the next 10 fielding chances.',
  },
] as const;

const earlyConfidence = 0.65;
const recommendationConfidence = 0.95;
const minimumEarlyChances = 3;
const minimumRecommendationChances = 8;

// For integer beta shapes, P(rate > target) equals a binomial CDF.
// Sum in log space so long season samples do not underflow at the first term.
function probabilityAbove(target: number, alpha: number, beta: number) {
  const trials = alpha + beta - 1;
  const logOdds = Math.log(target) - Math.log1p(-target);
  let logTerm = trials * Math.log1p(-target);
  let logTotal = logTerm;
  for (let k = 1; k < alpha; k++) {
    logTerm += Math.log((trials - k + 1) / k) + logOdds;
    const high = Math.max(logTotal, logTerm);
    logTotal = high + Math.log1p(Math.exp(Math.min(logTotal, logTerm) - high));
  }
  return Math.min(1, Math.exp(logTotal));
}

function onBaseCounts(stat: Stat | undefined) {
  const [ab, hits, walks, hitByPitch, sacrificeFlies] = ['AB', 'H', 'BB', 'HBP', 'SF'].map(key => statValue(stat, 'batting', key));
  if (ab === undefined || hits === undefined || walks === undefined || hitByPitch === undefined ||
      sacrificeFlies === undefined || [ab, hits, walks, hitByPitch, sacrificeFlies].some(value => !Number.isSafeInteger(value) || value < 0) ||
      hits > ab) return undefined;
  return { count: ab - hits + sacrificeFlies, chances: ab + walks + hitByPitch + sacrificeFlies };
}

function assessSkill(stat: Stat | undefined, skill: typeof skills[number]) {
  const onBase = skill.count === 'on-base';
  const { count, chances } = onBase ? onBaseCounts(stat) ?? {} : {
    count: statValue(stat, skill.group, skill.count),
    chances: statValue(stat, skill.group, skill.chances),
  };
  const base = { ...skill, score: 0 };

  if (count === undefined || chances === undefined || !Number.isSafeInteger(count) ||
      !Number.isSafeInteger(chances) || count < 0 || chances < count) {
    return { ...base, status: 'collect' as const, evidence: `Needs recorded ${skill.resultLabel} and ${skill.chanceLabel}.` };
  }

  const evidence = onBase
    ? `${chances - count} times on base / ${chances} chances${chances ? ` · ${(1 - count / chances).toFixed(3)} OBP` : ''}`
    : `${count} ${skill.resultLabel} / ${chances} ${skill.chanceLabel}`;
  const [priorAdverse, priorOther] = skill.prior;
  const alpha = count + priorAdverse;
  const beta = chances - count + priorOther;
  const probability = probabilityAbove(skill.threshold, alpha, beta);
  const score = probability * Math.max(0, alpha / (alpha + beta) / skill.threshold - 1);

  if (chances >= minimumEarlyChances && probability >= earlyConfidence && score > 0) {
    const status = chances >= minimumRecommendationChances && probability >= recommendationConfidence
      ? 'recommended' : 'watch';
    return { ...base, status, evidence, score } as const;
  }
  const status = chances < minimumRecommendationChances ? 'collect' : 'clear';
  return { ...base, status, evidence } as const;
}

export function assessDevelopment(stat: Stat | undefined, group: StatGroup | 'all' = 'all') {
  return skills.filter(skill => group === 'all' || skill.group === group).map(skill => assessSkill(stat, skill));
}

export function organizationDevelopment(board: Board, season = seasonKey(board), group: StatGroup | 'all' = 'all') {
  const source = statsSource(board, season);
  const rows = board.players.map(player => {
    const stat = source.stats[player.id];
    const assessments = assessDevelopment(stat, group);
    return { player, stat, assessments };
  });

  const areas = (Object.keys(groupLabels) as StatGroup[]).filter(area => group === 'all' || group === area).map(area => {
    const signals = rows.flatMap(row => {
      const focus = strongestDevelopmentSignals(row.assessments.filter(assessment => assessment.group === area))[0];
      return focus ? [{ player: row.player, focus }] : [];
    }).sort((a, b) => compareSignals(a.focus, b.focus) ||
      a.player.name.localeCompare(b.player.name) || a.player.id.localeCompare(b.player.id)).slice(0, 2);
    const hasEnoughData = rows.some(row => row.assessments.some(assessment => assessment.group === area && assessment.status === 'clear'));
    return { area, signals, hasEnoughData };
  });
  return { source, rows, areas, season };
}

type Assessment = ReturnType<typeof assessSkill>;

function compareSignals(a: Assessment, b: Assessment) {
  return Number(b.status === 'recommended') - Number(a.status === 'recommended') || b.score - a.score;
}

export function strongestDevelopmentSignals(assessments: Assessment[]) {
  return assessments.filter(a => a.status === 'recommended' || a.status === 'watch').sort(compareSignals);
}
