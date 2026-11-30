import { supabase } from '../supabase';
import { defaultBoard, type Board } from './board';
import { getRulesContext, hasReferencePack, type RulesContext } from './rules-context';

export type TeamDivision = Pick<RulesContext, 'sport' | 'age'>;

export const ageGroupOptions = [
  ...Array.from({ length: 15 }, (_, index) => ({ value: `${index + 4}U`, label: `${index + 4}U` })),
  { value: 'Adult', label: 'Adult' },
];

export async function readTeamBoard(teamId: string) {
  const { data, error } = await supabase.from('team_boards').select('board,revision').eq('team_id', teamId).maybeSingle();
  if (error) throw error;
  return data as { board: Board; revision: number } | null;
}

export async function saveTeamDivision(
  teamId: string,
  teamName: string,
  division: TeamDivision,
  initialize = false,
) {
  // Rebase against the latest board if a coach saves a concurrent update.
  for (let attempt = 0; ; attempt++) {
    const saved = await readTeamBoard(teamId);
    const board = saved?.board ?? defaultBoard(teamName);
    const context = getRulesContext(board);
    if (initialize && board.rulesContext?.sport && board.rulesContext.age) return;
    if (board.rulesContext?.sport === division.sport && board.rulesContext.age === division.age) return;

    const rulesContext = { ...context, ...division };
    const { error } = await supabase.rpc('save_team_board', {
      p_team_id: teamId,
      p_revision: saved?.revision ?? 0,
      p_board: {
        ...board,
        practicePlans: board.practicePlans ?? [],
        rulesContext,
        rulesProfile: hasReferencePack(rulesContext) ? 'usssa-11u-2026' : 'custom',
      },
    });
    if (!error) return;
    if (error.code !== '40001' || attempt >= 1) throw error;
  }
}
