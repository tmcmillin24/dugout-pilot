import type { Board } from './board';

export function removeRosterPlayer(board: Board, id: string): Board {
  if (!board.players.some(player => player.id === id)) return board;
  const withoutPlayer = (ids: string[]) => ids.filter(playerId => playerId !== id);
  const withoutAssignment = (positions: Record<string, string>) =>
    Object.fromEntries(Object.entries(positions).filter(([, playerId]) => playerId !== id));
  const withoutRecord = <T>(records: Record<string, T>) => {
    const next = { ...records };
    delete next[id];
    return next;
  };

  return {
    ...board,
    players: board.players.filter(player => player.id !== id),
    games: board.games.map(game => ({
      ...game,
      lineup: withoutPlayer(game.lineup),
      lastBatterId: game.lastBatterId === id ? undefined : game.lastBatterId,
      positions: withoutAssignment(game.positions),
      defenseInnings: game.defenseInnings && Object.fromEntries(
        Object.entries(game.defenseInnings).map(([inning, positions]) => [inning, withoutAssignment(positions)]),
      ),
      pitchingPlan: game.pitchingPlan && withoutPlayer(game.pitchingPlan),
      pitchers: withoutRecord(game.pitchers),
      stats: withoutRecord(game.stats),
    })),
    defensiveLineups: board.defensiveLineups.map(lineup => ({
      ...lineup,
      positions: withoutAssignment(lineup.positions),
    })),
    seasonImports: board.seasonImports?.map(season => ({ ...season, stats: withoutRecord(season.stats) })),
    practicePlans: board.practicePlans?.map(plan => ({
      ...plan,
      attendeeIds: plan.attendeeIds && withoutPlayer(plan.attendeeIds),
    })),
  };
}
