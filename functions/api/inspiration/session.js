import { issueSession, sessionCookie } from './_auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.INSPIRATION_KEYS || !env.INSPIRATION_SESSION_SECRET) return new Response('Protected layer is not configured', { status: 503 });
  let body;
  try { body = await request.json(); } catch { return new Response('Invalid request', { status: 400 }); }
  if (typeof body?.key !== 'string' || body.key.length < 16 || body.key.length > 256) return new Response('Invalid key', { status: 401 });
  const session = await issueSession(body.key, env);
  if (!session) return new Response('Invalid or expired key', { status: 401 });
  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': sessionCookie(session.value, session.maxAge), 'cache-control': 'no-store' } });
}
