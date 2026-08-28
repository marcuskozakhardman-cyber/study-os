// Server-side DeepSeek proxy. This is the ONLY place the API key lives — it is
// read from Netlify environment variables and never shipped to the browser.
//
// The browser POSTs { prompt, json?, images? } and receives a STREAMED plain-text
// response (the model's answer is forwarded as it arrives, so a slow generation
// is not cut off by the serverless-function timeout). Errors return JSON.

const BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';
const API_KEY = process.env.DEEPSEEK_API_KEY;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface RequestBody {
  prompt?: string;
  json?: boolean;
  images?: { name: string; mime: string; dataUrl: string }[];
}

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
}

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return jsonError(405, 'Method not allowed');
  if (!API_KEY) return jsonError(500, 'DEEPSEEK_API_KEY is not configured on the server');

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return jsonError(400, 'Invalid JSON body');
  }

  const prompt = (body.prompt || '').trim();
  if (!prompt) return jsonError(400, 'Missing prompt');
  if (prompt.length > 200_000) return jsonError(400, 'Prompt too long');

  // Text only, or text + images for vision-capable models.
  let content: string | Array<Record<string, unknown>> = prompt;
  const images = (body.images || []).slice(0, 8);
  if (images.length > 0) {
    content = [
      { type: 'text', text: prompt },
      ...images.map((img) => ({ type: 'image_url', image_url: { url: img.dataUrl } })),
    ];
  }

  const basePayload: Record<string, unknown> = {
    model: MODEL,
    messages: [{ role: 'user', content }],
    temperature: 0.3,
    stream: true,
  };

  const call = (payload: Record<string, unknown>) =>
    fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify(payload),
    });

  // Some models reject response_format; retry once without it (the prompt still
  // demands JSON-only and the client parser is tolerant).
  let upstream = await call({ ...basePayload, ...(body.json ? { response_format: { type: 'json_object' } } : {}) });
  if (!upstream.ok && body.json) upstream = await call(basePayload);

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => '');
    return jsonError(502, `DeepSeek error ${upstream.status}: ${text.slice(0, 600)}`);
  }

  // Forward the model's content deltas as a plain-text stream.
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const raw of lines) {
            const line = raw.trim();
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (!data || data === '[DONE]') continue;
            try {
              const parsed = JSON.parse(data);
              const delta = parsed?.choices?.[0]?.delta?.content;
              if (typeof delta === 'string' && delta) {
                controller.enqueue(new TextEncoder().encode(delta));
              }
            } catch {
              // ignore keep-alive / malformed lines
            }
          }
        }
        controller.close();
      } catch (e) {
        controller.error(e instanceof Error ? e : new Error(String(e)));
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...CORS },
  });
};
