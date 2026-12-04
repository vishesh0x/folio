/**
 * Password hashing and token helpers. Web Crypto only, so it runs on Workers.
 *
 * Cloudflare Workers caps PBKDF2 at 100,000 iterations, so that is the value used. The stored format
 * records the iteration count, so it can be raised later and old hashes will be upgraded the next time
 * that person logs in.
 *
 * Post-quantum: none of this is public-key cryptography, so Shor's algorithm does not apply; Grover's
 * search only halves the strength of hashes and keys. Following CNSA 2.0, passwords use PBKDF2 with
 * HMAC-SHA-512, a 256-bit salt and a 512-bit key. Session and device tokens are 256 random bits, so
 * the SHA-256 lookup hash of them still leaves 128-bit security against a quantum search.
 */
export const PBKDF2_ITERATIONS = 100_000;
const enc = new TextEncoder();

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** SHA-256 of a string, as lowercase hexadecimal. */
export async function sha256Hex(input: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(input)));
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a), bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

const CURRENT = 'pbkdf2-sha512';
const PBKDF2: Record<string, { hash: 'SHA-512' | 'SHA-256'; bits: number }> = {
  'pbkdf2-sha512': { hash: 'SHA-512', bits: 512 },
  'pbkdf2-sha256': { hash: 'SHA-256', bits: 256 },  // Earlier versions; upgraded at the next sign-in
};

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number, scheme = CURRENT): Promise<ArrayBuffer> {
  const { hash, bits } = PBKDF2[scheme]!;
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash, salt, iterations }, key, bits);
}

/**
 * Hashes a password with PBKDF2-HMAC-SHA-512 and a random 256-bit salt. The result records its own
 * scheme and iteration count.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `${CURRENT}$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(hash)}`;
}

/**
 * Accepts the current PBKDF2-SHA-512 format, the earlier PBKDF2-SHA-256 one, and two older plain
 * SHA-256 formats, so hashes from an earlier version of the site can still log in and get upgraded:
 *   "sha256$<salt>$<hex>"  = sha256(salt + password)
 *   "<64 hex chars>"       = sha256(password)
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (Object.hasOwn(PBKDF2, parts[0]) && parts.length === 4) {
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > 100_000) return false;
    const got = b64(await pbkdf2(password, unb64(parts[2]), iterations, parts[0]));
    return safeEqual(got, parts[3]);
  }
  if (parts[0] === 'sha256' && parts.length === 3) {
    return safeEqual(await sha256Hex(parts[1] + password), parts[2]);
  }
  if (/^[0-9a-f]{64}$/.test(stored)) return safeEqual(await sha256Hex(password), stored);
  return false;
}

/**
 * True when a stored hash uses an older scheme or fewer iterations than the current setting, so it
 * can be upgraded after a successful sign-in.
 */
export function needsRehash(stored: string): boolean {
  const parts = stored.split('$');
  if (parts[0] !== CURRENT || parts.length !== 4) return true;
  return Number(parts[1]) < PBKDF2_ITERATIONS;
}

/** A verify that always costs about the same, used when the email does not exist. */
export async function dummyVerify(password: string) {
  await pbkdf2(password, new Uint8Array(32), PBKDF2_ITERATIONS);
}

/** A URL-safe random token from the given number of random bytes. */
export function randomToken(bytes = 32): string {
  return b64(crypto.getRandomValues(new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
