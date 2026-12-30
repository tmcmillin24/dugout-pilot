import { AuthenticatorChallenge } from '@/components/account-mfa';
import { endPracticeActivity } from '@/lib/practice-live-activity';
import { listenForPracticeAnnouncements } from '@/lib/practice-timer-alert';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { SportsTypeProvider } from '@/components/sports-type';
import { Stack, ThemeProvider, DefaultTheme } from 'expo-router';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Platform, Pressable, Text, View } from 'react-native';
import { AppStatusBar } from '@/components/app-status-bar';
import { RulesAssistantProvider } from '@/providers/rules-assistant-provider';
import { RulesChat } from '@/components/rules-chat';
import { CoachingProvider } from '@/providers/coaching-provider';
import { TeamProvider } from '@/providers/team-provider';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { BrandLoading } from '@/components/brand-loading';
import AuthScreen from '@/components/auth-screen';
import { AuthProvider, useAuth } from '@/providers/auth-provider';

if (Platform.OS !== 'web') void SplashScreen.preventAutoHideAsync().catch(() => {});

function AuthGate() {
  const { session, loading, error, retry } = useAuth();
  useEffect(() => {
    if (Platform.OS !== 'web' && !loading) void SplashScreen.hideAsync().catch(() => {});
  }, [loading]);
  const accessToken = session?.access_token;
  const userId = session?.user.id;
  const [security, setSecurity] = useState<{ token: string; userId: string; factors: { id: string; friendly_name?: string }[]; error?: string }>();
  const [securityAttempt, retrySecurity] = useState(0);
  useEffect(() => {
    if (!accessToken || !userId) return;
    let active = true;
    async function check(token: string, account: string) {
      try {
        const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (error) throw error;
        let factors: { id: string; friendly_name?: string }[] = [];
        if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
          const result = await supabase.auth.mfa.listFactors();
          if (result.error) throw result.error;
          factors = result.data.totp;
          if (!factors.length) throw new Error('This account needs an authenticator factor. Retry or sign in again.');
        }
        if (active) setSecurity({ token, userId: account, factors });
      } catch (reason) {
        if (active) setSecurity({ token, userId: account, factors: [], error: reason instanceof Error ? reason.message : 'Could not verify account security.' });
      }
    }
    void check(accessToken, userId);
    return () => { active = false; };
  }, [accessToken, userId, securityAttempt]);
  useEffect(() => {
    if (userId) return listenForPracticeAnnouncements(userId);
    if (!loading) endPracticeActivity(null);
  }, [loading, userId]);
  if (!supabaseConfigured) return <View style={{ flex: 1, backgroundColor: '#F1F3F5', justifyContent: 'center', padding: 28 }}>
    <Text style={{ color: '#082E4B', fontSize: 22, marginBottom: 16 }}>Connect Dugout Pilot</Text>
    <Text style={{ color: '#dce5ef', lineHeight: 24 }}>Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in your local .env file, then restart Expo.</Text>
  </View>;
  if (loading) return <BrandLoading />;
  if (error) return (
    <View style={{ flex: 1, backgroundColor: '#F1F3F5', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <>
        <Text style={{ color: '#082E4B', marginBottom: 16 }}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={retry}><Text style={{ color: '#F45C1B', padding: 16 }}>Retry</Text></Pressable>
      </>
    </View>
  );
  if (!session) return <AuthScreen />;
  if (!security || security.userId !== userId || security.token !== accessToken) return <BrandLoading />;
  if (security.error) return <View style={{flex:1, justifyContent:'center', padding:24, gap:14}}>
    <Text>{security.error}</Text>
    <Pressable accessibilityRole="button" onPress={() => retrySecurity(value => value + 1)}><Text>Retry</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => { void supabase.auth.signOut({ scope: 'local' }); }}><Text>Back to sign in</Text></Pressable>
  </View>;
  if (security.factors.length) return <AuthenticatorChallenge key={userId} factors={security.factors} onVerified={() => retrySecurity(value => value + 1)} />;
  return <TeamProvider><CoachingProvider><RulesAssistantProvider><Stack screenOptions={{ headerShown: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: '#F1F3F5' } }}>
    <Stack.Screen name="(tabs)" />
    <Stack.Screen name="team-create" options={{ presentation: 'modal' }} />
    <Stack.Screen name="team-join" options={{ presentation: 'modal' }} />
    <Stack.Screen name="team-manage" />
    <Stack.Screen name="admin" />
    <Stack.Screen name="organizations" />
    <Stack.Screen name="director" />
    <Stack.Screen name="roster" />
    <Stack.Screen name="account" />
    <Stack.Screen name="team-stats" />
    <Stack.Screen name="rules" />
    <Stack.Screen name="team-settings" />
    <Stack.Screen name="team-coaches" />
    <Stack.Screen name="team-invite" />
  </Stack><RulesChat /></RulesAssistantProvider></CoachingProvider></TeamProvider>;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ DugoutDisplay: require('@expo-google-fonts/barlow-condensed/800ExtraBold/BarlowCondensed_800ExtraBold.ttf'), DugoutDisplayItalic: require('@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf') });
  if (!fontsLoaded && !fontError) return <BrandLoading />;
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><ThemeProvider value={DefaultTheme}><SportsTypeProvider ready={fontsLoaded}><AppStatusBar /><AuthProvider><AuthGate /></AuthProvider></SportsTypeProvider></ThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
