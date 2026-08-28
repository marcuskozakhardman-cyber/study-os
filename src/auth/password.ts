// Master-password gate. Deliberately client-side and cosmetic — this protects
// the local IndexedDB data from casual snooping, nothing more. The hash (and
// salt) live in the meta store.

import { getMeta, setMeta } from '../storage/store';

const HASH_KEY = 'auth.passwordHash';
const SALT_KEY = 'auth.passwordSalt';

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle?.digest) {
    const data = new TextEncoder().encode(text);
    return hex(await subtle.digest('SHA-256', data));
  }
  // Non-secure-context fallback (cosmetic anyway). FNV-1a 32-bit.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv-${h.toString(16)}`;
}

function randomSalt(): string {
  try {
    const arr = new Uint8Array(16);
    globalThis.crypto.getRandomValues(arr);
    return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return Array.from({ length: 16 }, () =>
      Math.floor(Math.random() * 256).toString(16).padStart(2, '0'),
    ).join('');
  }
}

export async function hasPassword(): Promise<boolean> {
  const h = await getMeta<string>(HASH_KEY);
  return Boolean(h);
}

export async function setupPassword(password: string): Promise<void> {
  const salt = randomSalt();
  const hash = await sha256Hex(`${salt}:${password}`);
  await setMeta(SALT_KEY, salt);
  await setMeta(HASH_KEY, hash);
}

export async function verifyPassword(password: string): Promise<boolean> {
  const [salt, hash] = await Promise.all([getMeta<string>(SALT_KEY), getMeta<string>(HASH_KEY)]);
  if (!hash) return true; // no password configured
  const candidate = await sha256Hex(`${salt ?? ''}:${password}`);
  return candidate === hash;
}
