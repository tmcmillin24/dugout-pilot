import { Redirect, useLocalSearchParams } from 'expo-router';

export default function TeamInviteRedirect() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/team-coaches', params: { id } }} />;
}
