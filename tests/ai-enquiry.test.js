import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost } from '../functions/api/ai-enquiry.js';

const env = { ZOHO_CLIENT_ID: 'id', ZOHO_CLIENT_SECRET: 'secret', ZOHO_REFRESH_TOKEN: 'refresh',
  ZOHO_ACCOUNT_ID: '123', ZOHO_FROM_ADDRESS: 'sender@example.com', ZOHO_REGION: 'in', AI_ENQUIRY_TO_ADDRESS: 'inbox@example.com' };
const data = { email: 'user@example.com', service: 'custom-ai', message: 'A custom model for our team.', website: '' };
function request(ip, body = data, extra = {}) {
  return new Request('https://example.com/api/ai-enquiry', {
    method: 'POST', headers: { origin: 'https://example.com', 'content-type': 'application/json',
      'cf-connecting-ip': ip, ...extra }, body: JSON.stringify(body),
  });
}

test('GET only reports configuration, not credentials', async () => {
  assert.deepEqual(await onRequestGet({ env }).json(), { available: true });
  assert.deepEqual(await onRequestGet({ env: {} }).json(), { available: false });
  assert.deepEqual(await onRequestGet({ env: { ...env, AI_ENQUIRY_TO_ADDRESS: '' } }).json(), { available: false });
  assert.deepEqual(await onRequestGet({ env: { ...env, ZOHO_REGION: 'evil.test' } }).json(), { available: false });
});

test('POST provider and validation cases with no network', async () => {
  const original = globalThis.fetch;
  let calls = [];
  let reject = false;
  globalThis.fetch = async (url, options) => {
    calls.push([url, options]);
    if (url.includes('/oauth/')) return Response.json({ access_token: 'mock-token' });
    return Response.json({ status: { code: reject ? 500 : 200 } });
  };
  try {
    let result = await onRequestPost({ request: request('1'), env });
    assert.deepEqual(await result.json(), { success: true });
    assert.equal(calls.length, 2);
    assert.equal(calls[0][0], 'https://accounts.zoho.in/oauth/v2/token');
    assert.equal(calls[1][0], 'https://mail.zoho.in/api/accounts/123/messages');
    assert.deepEqual(JSON.parse(calls[1][1].body), { fromAddress: 'sender@example.com',
      toAddress: 'inbox@example.com', subject: 'New AI enquiry', mailFormat: 'plaintext',
      content: `Service: custom-ai\nEmail: user@example.com\n\n${data.message}` });
    reject = true;
    result = await onRequestPost({ request: request('2'), env });
    assert.equal(result.status, 502);
    assert.deepEqual(await result.json(), { success: false });
    calls = [];
    assert.equal((await onRequestPost({ request: request('3'), env: {} })).status, 503);
    assert.equal((await onRequestPost({ request: request('4', { ...data, service: 'wrong' }), env })).status, 400);
    assert.equal((await onRequestPost({ request: request('5', { ...data, website: 'spam' }), env })).status, 400);
    assert.equal((await onRequestPost({ request: request('6', { ...data, to: 'attacker@example.com' }), env })).status, 400);
    assert.equal((await onRequestPost({ request: request('7', data, { origin: 'https://evil.example' }), env })).status, 403);
    assert.equal((await onRequestPost({ request: request('8', { ...data, message: 'a'.repeat(9000) }), env })).status, 400);
    for (const [i, message] of ['short', 'a'.repeat(2001)].entries()) {
      assert.equal((await onRequestPost({ request: request(`length-${i}`, { ...data, message }), env })).status, 400);
    }
    for (let i = 0; i < 3; i++) assert.equal((await onRequestPost({ request: request('9', { ...data, website: 'bot' }), env })).status, 400);
    assert.equal((await onRequestPost({ request: request('9'), env })).status, 429);
    assert.equal(calls.length, 0);
  } finally { globalThis.fetch = original; }
});
