import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const supabaseConfigured = !!url && !!key;

// A placeholder allows the configuration screen to render without making auth requests.
const endpoint = url || 'https://unconfigured.supabase.co';
const publishableKey = key || 'unconfigured';

export const supabase = createClient(endpoint, publishableKey, {
  auth: {
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Keep recovery credentials out of the app's sign-in session and persistent storage.
export function createPasswordRecoveryClient() {
  return createClient(endpoint, publishableKey, {
    auth: {
      storageKey: 'dugout-password-recovery',
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
