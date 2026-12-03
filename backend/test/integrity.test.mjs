// Lancer : node test/integrity.test.mjs — self-check de la vérification Play Integrity de backend/api/chat.js (fetch Google simulé).
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';


const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.API_SECRET_TOKEN = 'secret';
process.env.OPENAI_API_KEY = 'sk-test';
process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  client_email: 'svc@test.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
});

let verdict; // payload renvoyé par le faux decodeIntegrityToken
let oauthCalls = 0;
globalThis.fetch = async (url, opts) => {
  if (url.startsWith('https://oauth2.googleapis.com')) {
    oauthCalls++;
    const [h, c, s] = new URLSearchParams(opts.body).get('assertion').split('.');
    assert.ok(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, s, 'base64url'), 'JWT mal signé');
    assert.equal(JSON.parse(Buffer.from(c, 'base64url')).scope, 'https://www.googleapis.com/auth/playintegrity');
    return { ok: true, json: async () => ({ access_token: 'ga', expires_in: 3600 }) };
  }
  if (url.includes(':decodeIntegrityToken')) {
    assert.equal(opts.headers.Authorization, 'Bearer ga');
    return { ok: true, json: async () => ({ tokenPayloadExternal: verdict }) };
  }
  if (url.startsWith('https://api.openai.com')) return { ok: true, json: async () => ({ choices: ['ok'] }) };
  throw new Error('URL inattendue ' + url);
};

const { default: handler } = await import(new URL('../api/chat.js', import.meta.url).href);

let ip = 0;
async function call(headers) {
  let status;
  const res = { setHeader() {}, status(s) { status = s; return this; }, json() { return this; }, end() { return this; } };
  await handler({
    method: 'POST',
    headers: { 'x-api-token': 'secret', 'x-forwarded-for': `10.0.0.${++ip}`, ...headers },
    body: { messages: [{ role: 'user', content: 'hi' }] },
  }, res);
  return status;
}
const good = (id) => ({
  requestDetails: { requestPackageName: 'app.coverscan', requestHash: id, timestampMillis: String(Date.now()) },
  appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED' },
  deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] },
});
const h = (id) => ({ 'x-integrity-token': 'tok', 'x-integrity-request': id });

process.env.INTEGRITY_MODE = 'off';
assert.equal(await call({}), 200, 'off : sans jeton accepté');

process.env.INTEGRITY_MODE = 'monitor';
assert.equal(await call({}), 200, 'monitor : sans jeton accepté');

process.env.INTEGRITY_MODE = 'enforce';
assert.equal(await call({}), 403, 'enforce : sans jeton refusé');
verdict = good('a1'); assert.equal(await call(h('a1')), 200, 'enforce : verdict valide accepté');
assert.equal(await call(h('a1')), 403, 'rejeu refusé');
verdict = good('autre'); assert.equal(await call(h('b1')), 403, 'requestHash différent refusé');
verdict = { ...good('c1'), appIntegrity: { appRecognitionVerdict: 'UNRECOGNIZED_VERSION' } };
assert.equal(await call(h('c1')), 403, 'app non reconnue (APK modifié) refusée');
verdict = { ...good('d1'), deviceIntegrity: { deviceRecognitionVerdict: [] } };
assert.equal(await call(h('d1')), 403, 'appareil non intègre refusé');
verdict = { ...good('e1'), requestDetails: { ...good('e1').requestDetails, timestampMillis: String(Date.now() - 10 * 60_000) } };
assert.equal(await call(h('e1')), 403, 'verdict périmé refusé');
verdict = { ...good('f1'), requestDetails: { ...good('f1').requestDetails, requestPackageName: 'evil.app' } };
assert.equal(await call(h('f1')), 403, 'autre package refusé');
assert.equal(await call({ 'x-api-token': 'faux', ...h('g1') }), 401, 'mauvais x-api-token toujours refusé');
assert.equal(oauthCalls, 1, 'jeton Google mis en cache');

console.log('integrity self-check OK');
process.exit(0); // le setInterval de nettoyage garde le process ouvert
