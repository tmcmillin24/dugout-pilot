import { Platform } from 'react-native';
import { coachCodeFromFragment } from '@/lib/coach-invite-link';
import { router } from 'expo-router';
import { JoinTeam } from '@/components/team-controls';
import { Screen } from '@/components/app-ui';
import { useTeams } from '@/providers/team-provider';
export default function JoinTeamScreen() {
  const { refresh } = useTeams();
  const initialCode = Platform.OS === 'web' && typeof window !== 'undefined' ? coachCodeFromFragment(window.location.hash) : '';
  return <Screen title="Join a team" back><JoinTeam initialCode={initialCode} onJoined={async id => { await refresh(id); router.replace('/teams'); }} /></Screen>;
}
