import { useEffect, useState, type FormEvent } from 'react';
import { hasPassword, setupPassword, verifyPassword } from '../auth/password';
import { Button } from './ui';
import { Field, TextInput } from './inputs';
import { IconLock } from './icons';

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [mode, setMode] = useState<'loading' | 'setup' | 'enter'>('loading');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    hasPassword().then((h) => setMode(h ? 'enter' : 'setup'));
  }, []);

  async function handleSetup(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 4) {
      setError('Use at least 4 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    await setupPassword(password);
    setBusy(false);
    onUnlock();
  }

  async function handleEnter(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const ok = await verifyPassword(password);
    setBusy(false);
    if (ok) {
      onUnlock();
    } else {
      setError('Wrong password.');
      setPassword('');
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50 px-4 dark:from-slate-900 dark:via-slate-950 dark:to-indigo-950">
      <div className="w-full max-w-sm">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <IconLock size={24} />
          </div>
          <h1 className="text-center text-xl font-semibold text-slate-900 dark:text-slate-100">Study OS</h1>
          <p className="mt-1 text-center text-sm text-slate-500 dark:text-slate-400">
            {mode === 'setup' ? 'Set a master password to unlock the app.' : 'Enter your master password to unlock.'}
          </p>

          {mode === 'loading' ? (
            <p className="mt-6 text-center text-sm text-slate-400 dark:text-slate-500">Loading…</p>
          ) : mode === 'setup' ? (
            <form onSubmit={handleSetup} className="mt-6 space-y-4">
              <Field label="Master password">
                <TextInput
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                  placeholder="Choose a password"
                />
              </Field>
              <Field label="Confirm password">
                <TextInput
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repeat it"
                />
              </Field>
              {error ? <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p> : null}
              <Button type="submit" disabled={busy} className="w-full">
                Create password &amp; unlock
              </Button>
            </form>
          ) : (
            <form onSubmit={handleEnter} className="mt-6 space-y-4">
              <Field label="Master password">
                <TextInput
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                  placeholder="Password"
                />
              </Field>
              {error ? <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p> : null}
              <Button type="submit" disabled={busy} className="w-full">
                Unlock
              </Button>
            </form>
          )}
        </div>
        <p className="mt-4 px-4 text-center text-xs leading-relaxed text-slate-400 dark:text-slate-500">
          Local only — your data and password stay in this browser. This gate is convenience, not real
          security: anyone with your device's browser can in principle read the data.
        </p>
      </div>
    </div>
  );
}
