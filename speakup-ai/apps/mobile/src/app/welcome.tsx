import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { messageOf } from '@/lib/api';
import { normalizeServerUrl } from '@/lib/serverUrl';
import { useSession } from '@/lib/session';
import { Button, Card, Choices, Field, Notice, Screen, T } from '@/ui';

export default function Welcome() {
  const { state } = useSession();
  return (
    <Screen>
      <View style={{ gap: 12, paddingTop: 40 }}>
        <T v="hero">Stop translating.{'\n'}Start thinking.</T>
        <T tone="inkSoft">SpeakUp is a place to practise spoken English every day, aloud, with someone who answers.</T>
      </View>
      {state.phase === 'signIn' ? <SignInForm /> : <ConnectForm problem={state.phase === 'connect' ? state.problem : undefined} />}
    </Screen>
  );
}

function ConnectForm({ problem }: { problem?: string }) {
  const { connect, serverUrl } = useSession();
  const [address, setAddress] = useState(serverUrl);
  const [error, setError] = useState(problem);
  const [busy, setBusy] = useState(false);
  useEffect(() => setAddress((a) => a || serverUrl), [serverUrl]);
  const go = async () => {
    const url = normalizeServerUrl(address);
    if (!url) return setError('Type an address such as 192.168.1.20:4000.');
    setBusy(true);
    setError(undefined);
    try {
      await connect(url);
    } catch (err) {
      setError(messageOf(err));
    }
    setBusy(false);
  };
  return (
    <Card>
      <T v="heading">Connect to your server</T>
      <T v="small" tone="inkSoft">SpeakUp keeps your sessions and AI keys on a server you run. Start it, then enter its address. On a phone, use your computer’s address on the same Wi-Fi.</T>
      <Field label="Server address" value={address} onChangeText={setAddress} placeholder="192.168.1.20:4000" autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="go" onSubmitEditing={() => void go()} />
      {error ? <Notice kind="bad">{error}</Notice> : null}
      <Button label="Connect" onPress={() => void go()} busy={busy} />
    </Card>
  );
}

function SignInForm() {
  const { state, signIn, changeServer } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ accessCode: '', email: '', password: '', displayName: '' });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  if (state.phase !== 'signIn') return null;
  const personal = state.status.authMode === 'personal';
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const go = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await signIn(personal ? { accessCode: form.accessCode } : { email: form.email.trim(), password: form.password, ...(mode === 'register' ? { displayName: form.displayName.trim() } : {}) });
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return (
    <Card>
      {personal ? (
        <>
          <T v="heading">Enter your access code</T>
          <T v="small" tone="inkSoft">It is the PERSONAL_ACCESS_CODE in your server’s settings file.</T>
          <Field label="Access code" value={form.accessCode} onChangeText={set('accessCode')} secureTextEntry autoCapitalize="none" onSubmitEditing={() => void go()} />
        </>
      ) : (
        <>
          <Choices label="Account" value={mode} onChange={setMode} options={[{ value: 'login', label: 'Sign in' }, { value: 'register', label: 'Create account' }]} />
          {mode === 'register' ? <Field label="Your name" value={form.displayName} onChangeText={set('displayName')} autoComplete="name" /> : null}
          <Field label="Email" value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={form.password} onChangeText={set('password')} secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'} hint={mode === 'register' ? 'At least 10 characters.' : undefined} onSubmitEditing={() => void go()} />
        </>
      )}
      {error ? <Notice kind="bad">{error}</Notice> : null}
      <Button label={!personal && mode === 'register' ? 'Create account' : 'Sign in'} onPress={() => void go()} busy={busy} />
      <Button kind="quiet" label="Use a different server" onPress={changeServer} />
    </Card>
  );
}
