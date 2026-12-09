const REGIONS = new Set(['com', 'eu', 'in', 'com.au']);
const SERVICES = new Set(['custom-ai', 'custom-llm', 'fine-tuning']);
const MAX_BODY = 8192;
// Best effort only: isolates do not share state and may be recycled.
const attempts = new Map();
const WINDOW = 60_000;
const LIMIT = 3;

function response(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
const fail = (status) => response({ success: false }, status);

function config(env) {
  const region = env.ZOHO_REGION || 'com';
  const email = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
  const values = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN', 'ZOHO_ACCOUNT_ID', 'ZOHO_FROM_ADDRESS', 'AI_ENQUIRY_TO_ADDRESS'];
  if (!REGIONS.has(region) || values.some(key => typeof env[key] !== 'string' || !env[key].trim()) ||
      !/^\d+$/.test(env.ZOHO_ACCOUNT_ID) ||
      !email.test(env.ZOHO_FROM_ADDRESS) || !email.test(env.AI_ENQUIRY_TO_ADDRESS)) return null;
  return { region };
}

export function onRequestGet({ env }) {
  return response({ available: !!config(env) });
}

function allow(ip) {
  if (!ip) return false;
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.reset <= now) attempts.delete(key);
  const entry = attempts.get(ip);
  if (entry) {
    if (entry.count >= LIMIT) return false;
    entry.count++;
  } else {
    if (attempts.size >= 10000) return false;
    attempts.set(ip, { count: 1, reset: now + WINDOW });
  }
  return true;
}

async function readBody(request) {
  const length = request.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY)) throw new Error();
  if (!request.body) throw new Error();
  const reader = request.body.getReader();
  const parts = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_BODY) { await reader.cancel(); throw new Error(); }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export async function onRequestPost({ request, env }) {
  const cfg = config(env);
  if (!cfg) return fail(503);
  if (request.headers.get('origin') !== new URL(request.url).origin ||
      !/^application\/json(?:\s*;\s*charset\s*=\s*"?utf-8"?)?\s*$/i.test(request.headers.get('content-type') || '')) return fail(403);
  if (!allow(request.headers.get('cf-connecting-ip'))) return fail(429);
  let input;
  try { input = await readBody(request); } catch { return fail(400); }
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(k => !['email', 'service', 'message', 'website'].includes(k)) ||
      typeof input.email !== 'string' || input.email.length > 254 ||
      !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(input.email) ||
      !SERVICES.has(input.service) || typeof input.message !== 'string' ||
       input.message.trim().length < 10 || input.message.length > 2000 ||
      typeof input.website !== 'string' || input.website !== '') return fail(400);
  try {
    const tokenResponse = await fetch(`https://accounts.zoho.${cfg.region}/oauth/v2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env.ZOHO_CLIENT_ID, client_secret: env.ZOHO_CLIENT_SECRET, refresh_token: env.ZOHO_REFRESH_TOKEN }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!tokenResponse.ok) return fail(502);
    const token = await tokenResponse.json();
    if (typeof token.access_token !== 'string' || !token.access_token) return fail(502);
    const sent = await fetch(`https://mail.zoho.${cfg.region}/api/accounts/${env.ZOHO_ACCOUNT_ID}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Zoho-oauthtoken ${token.access_token}` },
      body: JSON.stringify({
        fromAddress: env.ZOHO_FROM_ADDRESS,
        toAddress: env.AI_ENQUIRY_TO_ADDRESS,
        subject: 'New AI enquiry',
        mailFormat: 'plaintext',
        content: `Service: ${input.service}\nEmail: ${input.email}\n\n${input.message}`,
      }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!sent.ok) return fail(502);
    const result = await sent.json();
    if (result?.status?.code !== 200) return fail(502);
    return response({ success: true });
  } catch {
    return fail(502);
  }
}
