import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useApp } from '../context/AppContext';
import { Button, Card, Modal } from './ui';
import { Field, TextInput } from './inputs';
import { exportAll, getMeta, getStorageEstimate, importAll, setMeta, type StorageEstimate } from '../storage/store';
import { setupPassword, verifyPassword } from '../auth/password';
import { todayKey, formatDateTime } from '../lib/dates';
import { bytesLabel, plural } from '../lib/format';
import { useToast } from './Toast';
import { IconDownload, IconUpload } from './icons';
import type { ExportBundle } from '../types';

const LAST_EXPORT_KEY = 'lastExportAt';
const STALE_MS = 7 * 24 * 60 * 60 * 1000;

export function Settings() {
  const { data, reload } = useApp();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [lastExport, setLastExport] = useState<number | null>(null);
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null);
  const [pendingBundle, setPendingBundle] = useState<ExportBundle | null>(null);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  useEffect(() => {
    getMeta<number>(LAST_EXPORT_KEY).then((v) => setLastExport(v ?? null));
    getStorageEstimate().then(setEstimate);
  }, []);

  async function handleExport() {
    try {
      const bundle = await exportAll();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `study-os-export-${todayKey()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await setMeta(LAST_EXPORT_KEY, Date.now());
      setLastExport(Date.now());
      toast(`Exported ${plural(bundle.courses.length, 'course')} and ${plural(bundle.files.length, 'file')}.`, 'success');
    } catch (e) {
      toast(`Export failed: ${e instanceof Error ? e.message : 'unknown error'}`, 'error');
    }
  }

  async function handlePick(file: File) {
    try {
      const text = await file.text();
      const bundle = JSON.parse(text) as ExportBundle;
      if (bundle.app !== 'study-os') throw new Error('Not a study-os export');
      setPendingBundle(bundle);
    } catch (e) {
      toast(`That file isn't a valid export: ${e instanceof Error ? e.message : 'parse error'}`, 'error');
    }
  }

  async function handleImport() {
    if (!pendingBundle) return;
    try {
      await importAll(pendingBundle);
      await reload();
      await setMeta(LAST_EXPORT_KEY, Date.now());
      setLastExport(Date.now());
      setPendingBundle(null);
      toast('Import complete — data restored.', 'success');
    } catch (e) {
      toast(`Import failed: ${e instanceof Error ? e.message : 'unknown error'}`, 'error');
    }
  }

  async function handlePassword(e: FormEvent) {
    e.preventDefault();
    const ok = await verifyPassword(curPw);
    if (!ok) {
      toast('Current password is wrong.', 'error');
      return;
    }
    if (newPw.length < 4) {
      toast('New password needs at least 4 characters.', 'error');
      return;
    }
    if (newPw !== confirmPw) {
      toast('New passwords do not match.', 'error');
      return;
    }
    await setupPassword(newPw);
    setCurPw('');
    setNewPw('');
    setConfirmPw('');
    toast('Password updated.', 'success');
  }

  const stale = lastExport !== null && Date.now() - lastExport > STALE_MS;

  return (
    <div className="space-y-5">
      {/* Data safety */}
      <Card className="p-5">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Data safety</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Everything lives in this browser's IndexedDB. Export regularly and keep the file somewhere safe.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={handleExport}>
            <IconDownload size={16} />
            Export everything
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            <IconUpload size={16} />
            Import
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePick(f);
              e.target.value = '';
            }}
          />
        </div>

        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          Last export:{' '}
          {lastExport === null ? (
            <span className="font-medium text-slate-400 dark:text-slate-500">never</span>
          ) : (
            <span className={stale ? 'font-medium text-amber-600 dark:text-amber-400' : 'font-medium text-emerald-600 dark:text-emerald-400'}>
              {formatDateTime(lastExport)}
              {stale ? ' — stale, export again' : ''}
            </span>
          )}
        </p>

        {estimate ? (
          <div className="mt-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium text-slate-600 dark:text-slate-300">Storage used</span>
              <span className={estimate.pct > 80 ? 'font-medium text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}>
                {bytesLabel(estimate.usage)} / {bytesLabel(estimate.quota)} ({Math.round(estimate.pct)}%)
              </span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full ${estimate.pct > 80 ? 'bg-amber-500' : estimate.pct > 60 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                style={{ width: `${Math.min(100, estimate.pct)}%` }}
              />
            </div>
            {estimate.pct > 80 ? (
              <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
                Storage is getting full — export now and delete old session files if needed.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">Storage estimate unavailable in this browser.</p>
        )}
      </Card>

      {/* Password */}
      <Card className="p-5">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Master password</h2>
        <form onSubmit={handlePassword} className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Current">
            <TextInput type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} autoComplete="current-password" />
          </Field>
          <Field label="New">
            <TextInput type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new">
            <TextInput type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" />
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" variant="secondary">
              Change password
            </Button>
          </div>
        </form>
      </Card>

      {/* About */}
      <Card className="p-5">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">About</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Study OS v1.0 · static single-user app, no accounts. AI generation runs through a server-side
          Netlify Function (your API key stays server-side) with a clipboard bridge as offline fallback;
          every prompt embeds your course profile so output stays faithful to how YOUR course is taught.
        </p>
      </Card>

      {/* Import confirm */}
      {pendingBundle ? (
        <Modal
          title="Replace everything?"
          onClose={() => setPendingBundle(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setPendingBundle(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleImport}>
                Replace all data
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Importing will <strong>replace</strong> the current data ({plural(data.courses.length, 'course')},{' '}
            {plural(data.sessions.length, 'session')}, {plural(data.lessons.length, 'lesson')}) with the file's
            contents: {plural(pendingBundle.courses.length, 'course')},{' '}
            {plural(pendingBundle.sessions.length, 'session')}, {plural(pendingBundle.files.length, 'file')}.
            This cannot be undone.
          </p>
        </Modal>
      ) : null}
    </div>
  );
}
