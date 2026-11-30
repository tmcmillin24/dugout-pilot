import type { Board, Stat } from '../coaching/board';
import { seasonKey, statsSource, statValue, type StatGroup } from '../coaching/stat-data';

const skills = [
  {
    group: 'batting', title: 'Two-strike contact', count: 'SO', chances: 'PA',
    resultLabel: 'strikeouts', chanceLabel: 'plate appearances', threshold: 0.25, prior: [2, 8],
    drill: 'Use two-strike front toss. Work on covering the zone and putting hittable pitches in play.',
    track: 'Track strikeouts over the next 10 plate appearances.',
  },
  {
    group: 'pitching', title: 'Pitching command', count: 'BB', chances: 'BF',
    resultLabel: 'walks', chanceLabel: 'batters faced', threshold: 0.15, prior: [1, 9],
    drill: 'Use short target bullpens with a catcher and record pitch locations.',
    track: 'Track walks and batters faced in the next outing.',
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

function assessSkill(stat: Stat | undefined, skill: typeof skills[number]) {
  const count = statValue(stat, skill.group, skill.count);
  const chances = statValue(stat, skill.group, skill.chances);
  const base = { ...skill, score: 0 };

  if (count === undefined || chances === undefined || !Number.isSafeInteger(count) ||
      !Number.isSafeInteger(chances) || count < 0 || chances < count) {
    return { ...base, status: 'collect' as const, evidence: `Needs recorded ${skill.resultLabel} and ${skill.chanceLabel}.` };
  }

  const evidence = `${count} ${skill.resultLabel} / ${chances} ${skill.chanceLabel}`;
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

  // Keep one entry per player and put established recommendations first.
  const shortlist = rows.flatMap(row => {
    const signals = row.assessments
      .filter(a => a.status === 'recommended' || a.status === 'watch')
      .sort((a, b) => Number(b.status === 'recommended') - Number(a.status === 'recommended') || b.score - a.score);
    return signals.length ? [{ player: row.player, focus: signals[0] }] : [];
  }).sort((a, b) => Number(b.focus.status === 'recommended') - Number(a.focus.status === 'recommended') ||
    b.focus.score - a.focus.score || a.player.name.localeCompare(b.player.name)).slice(0, 3);

  const opportunities = shortlist.filter(row => row.focus.status === 'recommended');
  const earlySignals = shortlist.filter(row => row.focus.status === 'watch');
  const collectingPlayers = rows.filter(row => row.assessments.some(a => a.status === 'collect')).length;
  return { source, rows, opportunities, earlySignals, collectingPlayers, season };
}
