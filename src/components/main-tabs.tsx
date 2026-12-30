import { Tabs } from 'expo-router';
import { palette } from './app-ui';

export default function MainTabs() {
  return <Tabs tabBar={() => null} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: palette.canvas } }}>
    <Tabs.Screen name="index" options={{ title: 'Home' }}/>
    <Tabs.Screen name="lineups" options={{ title: 'Lineups' }}/>
    <Tabs.Screen name="practice" options={{ title: 'Practice' }}/>
    <Tabs.Screen name="integrations" options={{ title: 'Imports' }}/>
    <Tabs.Screen name="teams" options={{ title: 'Teams' }}/>
  </Tabs>;
}
