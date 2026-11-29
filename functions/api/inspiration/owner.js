import { issueOwnerSession, sessionCookie } from './_auth.js';

function ownerEmails(env) {
  return String(env.INSPIRATION_OWNER_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export async function onRequestPost({ request, env }) {
  const email = String(request.headers.get('CF-Access-Authenticated-User-Email') || '').trim().toLowerCase();
  const accessAssertion = request.headers.get('CF-Access-Jwt-Assertion');
  if (!email || !accessAssertion) return new Response('Cloudflare Access identity required', { status: 401, headers: { 'cache-control': 'no-store' } });
  if (!ownerEmails(env).includes(email)) return new Response('Owner access denied', { status: 403, headers: { 'cache-control': 'no-store' } });
  const session = await issueOwnerSession(email, env);
  if (!session) return new Response('Protected layer is not configured', { status: 503 });
  return new Response(JSON.stringify({ ok: true, role: 'owner' }), { headers: { 'content-type': 'application/json', 'set-cookie': sessionCookie(session.value, session.maxAge), 'cache-control': 'no-store' } });
}

