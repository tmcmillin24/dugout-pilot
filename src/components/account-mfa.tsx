import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { Button, Panel, Section, StatusMessage, palette, ui } from './app-ui';
import { BrandWordmark } from './brand-wordmark';

export type TotpFactor = { id: string; friendly_name?: string };
type Enrollment = { id: string; secret: string };

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not update your authenticator. Try again.';
}

function AuthenticatorCode({ code, onChange, busy }: { code: string; onChange: (code: string) => void; busy: boolean }) {
  return <TextInput accessibilityLabel="Authenticator code" placeholder="Six-digit code" placeholderTextColor={palette.muted}
    style={ui.input} value={code} onChangeText={text => onChange(text.replace(/\D/g, '').slice(0, 6))}
    keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" editable={!busy} />;
}

export function AuthenticatorChallenge({
  factors, onVerified, auth = supabase.auth, onCancel, verifyLabel = 'Verify and sign in',
}: {
  factors: TotpFactor[];
  onVerified: () => void;
  auth?: typeof supabase.auth;
  onCancel?: () => void;
  verifyLabel?: string;
}) {
  const [selected, setSelected] = useState(factors[0]?.id ?? '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(false);
  async function submit() {
    if (request.current || code.length !== 6 || !selected) return;
    request.current = true;
    setBusy(true);
    setError('');
    try {
      const { error } = await auth.mfa.challengeAndVerify({ factorId: selected, code });
      if (error) throw error;
      onVerified();
    } catch (reason) { setError(messageFor(reason)); }
    finally { request.current = false; setBusy(false); }
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas, justifyContent: 'center', padding: 24 }}>
    <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: 14 }}>
      <BrandWordmark />
      <Text style={ui.heading}>Two-step verification</Text>
      <Text style={ui.body}>Enter the current code from your authenticator app.</Text>
      {factors.length > 1 && factors.map((factor, index) => <Button secondary key={factor.id} disabled={busy || selected === factor.id}
        onPress={() => { setSelected(factor.id); setCode(''); }}>{factor.friendly_name ?? `Authenticator ${index + 1}`}</Button>)}
      <AuthenticatorCode code={code} onChange={setCode} busy={busy} />
      <StatusMessage text={error} error />
      <Button disabled={busy || code.length !== 6 || !selected} onPress={() => { void submit(); }}>{busy ? 'Checking…' : verifyLabel}</Button>
      <Button secondary disabled={busy} onPress={() => { if (onCancel) { onCancel(); return; } void auth.signOut({scope:'local'}).then(({error}) => { if (error) setError(error.message); }).catch(reason => setError(messageFor(reason))); }}>Back to sign in</Button>
    </View>
  </SafeAreaView>;
}

export function AccountMfa() {
  const [factors, setFactors] = useState<TotpFactor[] | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [removing, setRemoving] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const request = useRef(false);

  async function run(action: () => Promise<void>) {
    if (request.current) return;
    request.current = true;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (reason) { setError(messageFor(reason)); }
    finally { request.current = false; setBusy(false); }
  }
  async function refresh() {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) throw error;
    setFactors(data.totp);
  }
  useEffect(() => {
    let active = true;
    void supabase.auth.mfa.listFactors().then(({data,error}) => {
      if (!active) return;
      if (error) setError(error.message);
      else setFactors(data.totp);
    }).catch(reason => { if (active) setError(messageFor(reason)); });
    return () => { active = false; };
  }, []);

  function startSetup() {
    void run(async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      for (const factor of data.all) {
        if (factor.factor_type !== 'totp' || factor.status !== 'unverified') continue;
        const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
        if (error) throw error;
      }
      const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Dugout Pilot' });
      if (enrollError) throw enrollError;
      setCode('');
      setCopied(false);
      setEnrollment({ id: enrolled.id, secret: enrolled.totp.secret });
    });
  }
  function finishSetup() {
    if (!enrollment || code.length !== 6) return;
    void run(async () => {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrollment.id, code });
      if (error) throw error;
      setEnrollment(null);
      setCode('');
      await refresh();
    });
  }
  function removeFactor(id: string) {
    void run(async () => {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
      if (error) throw error;
      setRemoving('');
      await refresh();
    });
  }

  return <Section title="Account security"><Panel><View style={{ padding: 16, gap: 12 }}>
    <Text style={ui.heading}>Authenticator app</Text>
    {factors && !factors.length && !enrollment && <Text style={ui.body}>Use an authenticator code when you sign in.</Text>}
    {factors?.map((factor, i) => <View key={factor.id} style={{ gap: 8 }}>
      <Text style={ui.rowTitle}>{factor.friendly_name ?? `Authenticator ${i + 1}`} · Active</Text>
      {removing === factor.id ? <>
        <Button disabled={busy} onPress={() => removeFactor(factor.id)}>Confirm removal</Button>
        <Button secondary disabled={busy} onPress={() => setRemoving('')}>Keep authenticator</Button>
      </> : <Button secondary disabled={busy || !!enrollment} onPress={() => setRemoving(factor.id)}>Remove authenticator</Button>}
    </View>)}
    {!factors && (error ? <Button secondary disabled={busy} onPress={() => { void run(refresh); }}>Retry</Button> : <Text style={ui.body}>Checking authenticator setup…</Text>)}
    {factors && !factors.length && !enrollment && <Button disabled={busy} onPress={startSetup}>Set up authenticator</Button>}
    {enrollment && <>
      <Text style={ui.body}>In your authenticator app, add a time-based account named Dugout Pilot with this setup key.</Text>
      <Text selectable style={ui.rowTitle}>{enrollment.secret}</Text>
      <Button secondary disabled={busy} onPress={() => {
        void Clipboard.setStringAsync(enrollment.secret).then(setCopied).catch(() => setCopied(false));
      }}>{copied ? 'Copied' : 'Copy setup key'}</Button>
      <AuthenticatorCode code={code} onChange={setCode} busy={busy} />
      <Button disabled={busy || code.length !== 6} onPress={finishSetup}>Verify and enable</Button>
      <Button secondary disabled={busy} onPress={() => { void run(async () => {
        const { error } = await supabase.auth.mfa.unenroll({ factorId: enrollment.id });
        if (error) throw error;
        setEnrollment(null);
        setCode('');
      }); }}>Cancel setup</Button>
    </>}
    <StatusMessage text={error} error />
  </View></Panel></Section>;
}
