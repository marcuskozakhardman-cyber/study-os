import { useState } from 'react';
import { Modal, Button, Badge } from './ui';
import { TextArea } from './inputs';
import { copyText } from '../lib/clipboard';
import { useToast } from './Toast';
import { useFileUrl } from '../hooks/useFileUrl';
import { bytesLabel } from '../lib/format';
import { generateWithServer } from '../ai/client';
import { prepareImages } from '../ai/images';
import { IconCheck, IconCopy, IconSpark } from './icons';
import type { NoteFile } from '../types';

function FileThumb({ file }: { file: NoteFile }) {
  const url = useFileUrl(file.id);
  if (file.kind === 'image' && url) {
    return <img src={url} alt={file.name} className="h-14 w-14 rounded-md border border-slate-200 object-cover dark:border-slate-700" />;
  }
  return (
    <span className="flex h-14 items-center rounded-md border border-slate-200 bg-slate-50 px-2 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      {file.kind === 'pdf' ? 'PDF' : 'FILE'}
    </span>
  );
}

export interface PasteBackResult {
  message: string;
  close?: boolean;
}

export interface PromptWorkbenchProps {
  title: string;
  description?: string;
  prompt: string;
  files?: NoteFile[];
  showOcrHint?: boolean;
  /** Show the server-side "Generate with DeepSeek" button (requires the Netlify function). */
  generate?: boolean;
  /** Ask the server for JSON output (lesson). */
  json?: boolean;
  pasteBack?: {
    label: string;
    placeholder?: string;
    onSubmit: (text: string) => Promise<PasteBackResult>;
  };
  onClose: () => void;
}

export function PromptWorkbench({
  title,
  description,
  prompt,
  files = [],
  showOcrHint = false,
  generate = false,
  json = false,
  pasteBack,
  onClose,
}: PromptWorkbenchProps) {
  const toast = useToast();
  const [editable, setEditable] = useState(prompt);
  const [copied, setCopied] = useState(false);
  const [copiedResult, setCopiedResult] = useState(false);
  const [result, setResult] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const hasResultArea = Boolean(pasteBack) || generate;

  async function handleCopy() {
    const ok = await copyText(editable);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      toast('Prompt copied to clipboard.', 'success');
    } else {
      toast('Could not copy — select the text and press ⌘C.', 'error');
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    setStatus(null);
    try {
      const prepared = await prepareImages(files);
      if (prepared.skippedPdfPages > 0) {
        toast(`${prepared.skippedPdfPages} PDF page(s) beyond the first 8 were skipped.`, 'info');
      }
      const res = await generateWithServer(editable, { json, images: prepared.images });
      if (res.ok) {
        setResult(res.text);
        if (pasteBack) {
          const saved = await pasteBack.onSubmit(res.text);
          setStatus(saved.message);
          toast(saved.message, 'success');
          if (saved.close) onClose();
        } else {
          setStatus('Generated — copy the result below.');
          toast('Generated.', 'success');
        }
      } else if (res.unavailable) {
        setStatus(null);
        toast('Server AI isn\'t available here. Use "Copy prompt" instead.', 'error');
      } else {
        setStatus(null);
        toast(`Generation failed: ${res.error}`, 'error');
      }
    } catch (e) {
      toast(`Generation failed: ${e instanceof Error ? e.message : 'unknown error'}`, 'error');
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyResult() {
    const ok = await copyText(result);
    if (ok) {
      setCopiedResult(true);
      setTimeout(() => setCopiedResult(false), 1600);
      toast('Result copied.', 'success');
    }
  }

  async function handleSaveResult() {
    if (!pasteBack) return;
    if (!result.trim()) {
      toast('Paste the reply first.', 'error');
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const r = await pasteBack.onSubmit(result);
      setStatus(r.message);
      toast(r.message, 'success');
      if (r.close) onClose();
    } catch (e) {
      setStatus(`Save failed: ${e instanceof Error ? e.message : 'unknown error'}`);
      toast('Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose} wide>
      {description ? <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{description}</p> : null}

      {/* Step 1 — prompt */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">1 · Prompt</p>
        <div className="flex gap-2">
          {generate ? (
            <Button onClick={handleGenerate} variant={generating ? 'subtle' : 'primary'} disabled={generating}>
              <IconSpark size={16} />
              {generating ? 'Generating…' : 'Generate with DeepSeek'}
            </Button>
          ) : null}
          <Button onClick={handleCopy} variant={copied ? 'subtle' : generate ? 'secondary' : 'primary'}>
            {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
            {copied ? 'Copied' : 'Copy prompt'}
          </Button>
        </div>
      </div>
      {generate ? (
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
          "Generate" calls a Netlify function — your API key stays server-side. "Copy prompt" is the offline fallback.
        </p>
      ) : null}
      <TextArea
        rows={11}
        value={editable}
        onChange={(e) => setEditable(e.target.value)}
        className="mt-2 font-mono text-xs leading-relaxed"
      />

      {files.length > 0 ? (
        <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 dark:border-sky-500/30 dark:bg-sky-500/10">
          <p className="text-sm font-medium text-sky-800 dark:text-sky-200">
            {files.length} file{files.length === 1 ? '' : 's'} attached:
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {files.map((f) => (
              <div key={f.id} className="text-center">
                <FileThumb file={f} />
                <p className="mt-1 max-w-[72px] truncate text-[10px] text-slate-500 dark:text-slate-400">{f.name}</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">{bytesLabel(f.size)}</p>
              </div>
            ))}
          </div>
          {generate ? (
            <p className="mt-2 text-xs text-sky-700 dark:text-sky-300">
              When you use Generate, photos and PDFs are both sent (PDF pages are rendered to images —
              first 8 pages). If your model can't read images, use Copy prompt and attach the files in
              the DeepSeek app instead.
            </p>
          ) : (
            <p className="mt-2 text-xs text-sky-700 dark:text-sky-300">
              Attach these in the DeepSeek app before sending, if your interface accepts images.
            </p>
          )}
        </div>
      ) : null}

      {showOcrHint ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          This session has photos/PDF only — no typed notes. Tip: run the iPad's OCR first (Live Text, or
          GoodNotes/Notability "convert handwriting to text"), then paste the text into the prompt above
          before sending. Never assume image reading works.
        </div>
      ) : null}

      {/* Step 2 — result */}
      {hasResultArea ? (
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">2 · Result</p>
            {result.trim() ? (
              <Button variant="subtle" size="sm" onClick={handleCopyResult}>
                {copiedResult ? <IconCheck size={14} /> : <IconCopy size={14} />}
                {copiedResult ? 'Copied' : 'Copy result'}
              </Button>
            ) : null}
          </div>
          <TextArea
            rows={7}
            value={result}
            onChange={(e) => setResult(e.target.value)}
            placeholder={pasteBack?.placeholder ?? 'Paste DeepSeek’s reply here, or use Generate…'}
            className="mt-2 font-mono text-xs leading-relaxed"
          />
          {status ? (
            <p className="mt-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              <Badge color="emerald">Done</Badge> <span className="ml-1">{status}</span>
            </p>
          ) : null}
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            {pasteBack ? (
              <Button onClick={handleSaveResult} disabled={saving}>
                {pasteBack.label}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mt-5 flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      )}
    </Modal>
  );
}
