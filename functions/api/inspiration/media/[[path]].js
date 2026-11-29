import { readSession } from '../_auth.js';

export async function onRequestGet({ request, env, params }) {
  if (!await readSession(request, env)) return new Response('Unauthorized', { status: 401, headers: { 'cache-control': 'no-store' } });
  const path = Array.isArray(params.path) ? params.path.join('/') : String(params.path || '');
  if (!path || path.includes('..') || path.startsWith('/')) return new Response('Not found', { status: 404 });
  const object = await env.INSPIRATION_BUCKET?.get(`media/${path}`);
  if (!object) return new Response('Not found', { status: 404 });
  const headers = new Headers({ 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
  if (object.httpMetadata?.contentType) headers.set('content-type', object.httpMetadata.contentType);
  return new Response(object.body, { headers });
}
