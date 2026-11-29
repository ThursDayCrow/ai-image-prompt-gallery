import { clearSessionCookie } from './_auth.js';

export async function onRequestPost() {
  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': clearSessionCookie(), 'cache-control': 'no-store' } });
}
