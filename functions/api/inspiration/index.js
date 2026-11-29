import { readSession } from './_auth.js';

export async function onRequestGet({ request, env }) {
  if (!await readSession(request, env)) return new Response('Unauthorized', { status: 401, headers: { 'cache-control': 'no-store' } });
  const object = await env.INSPIRATION_BUCKET?.get('index.json');
  if (!object) return new Response('Protected index is not configured', { status: 503 });
  return new Response(object.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
}
