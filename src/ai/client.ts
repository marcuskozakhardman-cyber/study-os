// Browser-side caller for the server-side AI proxy. This is part of the AI
// gateway: it knows where the function lives and how to call it, but it holds no
// key. When the function is unavailable (not deployed / local `vite dev`), it
// reports `unavailable: true` so the UI falls back to the clipboard bridge.

import type { PreparedImage } from './images';

const FUNCTION_URL = (import.meta.env.VITE_AI_FUNCTION_URL as string | undefined) ?? '/.netlify/functions/ai';

export interface GenerateOptions {
  json?: boolean;
  images?: PreparedImage[];
}

export type GenerateResult =
  | { ok: true; text: string }
  | { ok: false; error: string; unavailable?: boolean };

export async function generateWithServer(prompt: string, opts: GenerateOptions = {}): Promise<GenerateResult> {
  try {
    const res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        json: opts.json ?? false,
        images: opts.images ?? [],
      }),
    });

    if (res.status === 404) {
      return { ok: false, unavailable: true, error: 'AI function not deployed (no /.netlify/functions/ai)' };
    }

    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: data?.error ?? `Server error ${res.status}` };
    }
    const text = await res.text();
    return { ok: true, text };
  } catch (e) {
    return { ok: false, unavailable: true, error: e instanceof Error ? e.message : 'network error' };
  }
}
