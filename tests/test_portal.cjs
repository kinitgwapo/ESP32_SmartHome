const assert = require('node:assert/strict');
const { createClient, validateNetwork } = require('../src/portal/setup.js');

async function main() {
  assert.throws(() => validateNetwork('x'.repeat(33), ''), /32/);
  assert.throws(() => validateNetwork('Home', 'short'), /8/);
  assert.throws(() => validateNetwork('家'.repeat(11), ''), /32/);
  assert.throws(() => validateNetwork('Home', '😀'.repeat(16)), /63/);
  assert.doesNotThrow(() => validateNetwork(' Open network ', ''));
  assert.doesNotThrow(() => validateNetwork('Home', 'a'.repeat(64)));
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/status')) return response({ state: 'disconnected' });
    if (url.endsWith('/scan')) return response({ networks: [
      { ssid: '<script>hello</script>', rssi: -70, auth: 'OPEN' },
      { ssid: 'Home', rssi: -40, auth: 'WPA2_PSK' }
    ] });
    return response({ success: true });
  };
  const client = createClient(fetch, 'admin', 'private-pass', async () => {});
  const networks = await client.scan();
  assert.equal(networks.length, 2);
  assert.deepEqual(calls.map(c => c.url.split('/').pop()), ['status', 'disconnect', 'scan']);
  calls.length = 0;
  await client.connect('Open network', '');
  const saved = calls.find(c => c.url.endsWith('/networks'));
  assert.deepEqual(JSON.parse(saved.options.body), { ssid: 'Open network', password: '', priority: 10 });
  assert(calls.findIndex(c => c.url.endsWith('/networks')) < calls.findIndex(c => c.url.endsWith('/connect')));
  assert(calls.every(c => c.options.headers.Authorization.startsWith('Basic ')));
  assert(calls.every(c => c.options.cache === 'no-store'));
  const rejected = createClient(async () => response({ error: 'Unauthorized' }, 401), 'admin', 'wrong');
  await assert.rejects(rejected.status(), /setup password/i);
  const plain401 = createClient(async () => ({
    status: 401, ok: false, json: async () => { throw new SyntaxError(); }
  }), 'admin', 'wrong');
  await assert.rejects(plain401.status(), /setup password/i);
  let polls = 0;
  const waiting = createClient(async () => response({
    state: 'connected', ssid: 'Home', ip: ++polls === 1 ? '0.0.0.0' : '192.168.1.20'
  }), 'admin', 'test', async () => {});
  assert.equal((await waiting.waitConnected('Home')).ip, '192.168.1.20');
  const broken = createClient(async () => response({ error: 'Scan failed' }, 500), 'admin', 'private');
  await assert.rejects(broken.scan(), /Scan failed/);
  const offline = createClient(async () => { throw new TypeError('Failed to fetch'); }, 'admin', 'private');
  await assert.rejects(offline.status(), /Home-|hotspot/i);
  let sequence = 0;
  const connecting = createClient(async () => response(++sequence < 3
    ? { state: 'connecting' } : { state: 'connected', ssid: 'Home', ip: '192.168.1.20' }), 'admin', 'private', async () => {});
  const result = await connecting.waitConnected('Home');
  assert.equal(result.ip, '192.168.1.20');
  const savedFailure = createClient(async url => url.endsWith('/networks')
    ? response({ error: 'Store full' }, 400) : response({ state: 'disconnected' }), 'admin', 'private', async () => {});
  await assert.rejects(savedFailure.connect('Home', 'password123'), /Store full/);
  console.log('Portal flow tests passed: auth, scan, open network, validation, connection polling and visible failures.');
}
function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}
main().catch(error => { console.error(error); process.exitCode = 1; });
