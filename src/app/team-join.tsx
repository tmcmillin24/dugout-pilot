import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { JoinTeam } from '@/components/team-controls';
import { Button, Loading, Screen, StatusMessage } from '@/components/app-ui';
import { coachCodeFromFragment } from '@/lib/coach-invite-link';
import { acceptCoachInvite, teamError } from '@/lib/teams';
import { useTeams } from '@/providers/team-provider';

function RedeemInvite({ code }: { code: string }) {
  const { refresh } = useTeams();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const request = useRef<Promise<string> | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const claim = request.current ??= acceptCoachInvite(code);
        const id = await claim;
        if (!active) return;
        await refresh(id);
        if (active) router.replace('/teams');
      } catch (reason) {
        if (active) setError(teamError(reason));
      }
    })();
    return () => { active = false; };
  }, [attempt, code, refresh]);

  return error ? <>
    <StatusMessage text={error} error />
    <Button onPress={() => { request.current = null; setError(''); setAttempt(value => value + 1); }}>Try again</Button>
  </> : <>
    <StatusMessage text="Joining your team…" />
    <Loading />
  </>;
}

export default function JoinTeamScreen() {
  const { refresh } = useTeams();
  const code = Platform.OS === 'web' && typeof window !== 'undefined' ? coachCodeFromFragment(window.location.hash) : '';
  return <Screen title="Join a team" back>
    {code ? <RedeemInvite key={code} code={code} /> : <JoinTeam onJoined={async id => {
      await refresh(id);
      router.replace('/teams');
    }} />}
  </Screen>;
}
