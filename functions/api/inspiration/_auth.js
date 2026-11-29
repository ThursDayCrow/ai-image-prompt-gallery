const COOKIE_NAME = 'inspiration_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;

function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function digestHex(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return base64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))));
}

function parseKeyRecords(env) {
  try {
    const records = JSON.parse(env.INSPIRATION_KEYS || '[]');
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

function activeVisitorKey(record, nowMs = Date.now()) {
  if (!record || (record.role && record.role !== 'visitor')) return false;
  if (record.revoked === true) return false;
  const expiresAt = Date.parse(record.expiresAt || '');
  return Number.isFinite(expiresAt) && expiresAt > nowMs;
}

function equal(a, b) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let index = 0; index < a.length; index += 1) mismatch |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return mismatch === 0;
}

function parseCookie(request) {
  const header = request.headers.get('Cookie') || '';
  const item = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
  return item ? item.slice(COOKIE_NAME.length + 1) : null;
}

async function issueSession(key, env) {
  const records = parseKeyRecords(env);
  const hash = await digestHex(key);
  const now = Math.floor(Date.now() / 1000);
  const record = records.find((item) => item.hash === hash && activeVisitorKey(item));
  if (!record) return null;
  const keyExp = Math.floor(Date.parse(record.expiresAt) / 1000);
  const payload = base64url(new TextEncoder().encode(JSON.stringify({ kid: record.id, role: 'visitor', scope: record.scope || 'reader', iat: now, exp: Math.min(now + SESSION_TTL_SECONDS, keyExp), keyExp })));
  const signature = await sign(payload, env.INSPIRATION_SESSION_SECRET);
  return { value: `${payload}.${signature}`, maxAge: Math.max(1, Math.min(SESSION_TTL_SECONDS, keyExp - now)) };
}

async function issueOwnerSession(email, env) {
  if (!env.INSPIRATION_SESSION_SECRET) return null;
  const now = Math.floor(Date.now() / 1000);
  const payload = base64url(new TextEncoder().encode(JSON.stringify({ role: 'owner', email, iat: now, exp: now + SESSION_TTL_SECONDS })));
  const signature = await sign(payload, env.INSPIRATION_SESSION_SECRET);
  return { value: `${payload}.${signature}`, maxAge: SESSION_TTL_SECONDS };
}

async function readSession(request, env) {
  const token = parseCookie(request);
  if (!token || !env.INSPIRATION_SESSION_SECRET) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !equal(signature, await sign(payload, env.INSPIRATION_SESSION_SECRET))) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64url(payload)));
    const now = Math.floor(Date.now() / 1000);
    if (data.exp <= now) return null;
    if (data.role === 'visitor') {
      const record = parseKeyRecords(env).find((item) => item.id === data.kid);
      if (!activeVisitorKey(record) || !data.keyExp || data.keyExp <= now) return null;
    }
    return data.role === 'owner' || data.role === 'visitor' ? data : null;
  } catch { return null; }
}

function sessionCookie(value, maxAge) {
  return `${COOKIE_NAME}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

function clearSessionCookie() {
  return `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

export { clearSessionCookie, issueOwnerSession, issueSession, readSession, sessionCookie };

