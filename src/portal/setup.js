(function () {
  'use strict';
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  function validateNetwork(ssid, password) {
    const bytes = new TextEncoder().encode(ssid).length;
    if (!bytes || bytes > 32) throw new Error('Network name must contain 1–32 bytes. Spaces count.');
    const passwordBytes = new TextEncoder().encode(password).length;
    if (password && !/^[a-f0-9]{64}$/i.test(password) && (passwordBytes < 8 || passwordBytes > 63))
      throw new Error('Wi-Fi password must contain 8–63 bytes, or 64 hexadecimal digits.');
  }
  function createClient(fetcher, username, password, delay = sleep) {
    const encoded = new TextEncoder().encode(`${username}:${password}`);
    const authorization = 'Basic ' + btoa(String.fromCharCode(...encoded));
    async function request(path, body, timeout = 5000) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const res = await fetcher('/api/wifi' + path, {
          method: body === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'omit',
          signal: controller.signal,
          headers: { Authorization: authorization, 'Content-Type': 'application/json' },
          ...(body === undefined ? {} : { body: JSON.stringify(body) })
        });
        if (res.status === 401) throw new Error('Incorrect setup password. Unlock the setup page again.');
        const data = await res.json().catch(() => { throw new Error('The ESP32 returned an incomplete reply. Try again.'); });
        if (!res.ok) throw new Error(data.error || `ESP32 request failed (${res.status}).`);
        return data;
      } catch (error) {
        if (error.name === 'AbortError') throw new Error('ESP32 reply timed out. Stay on its hotspot and try again.');
        if (error instanceof TypeError) throw new Error('Cannot reach the ESP32. Rejoin its Home- hotspot and reopen 192.168.4.1.');
        throw error;
      } finally { clearTimeout(timer); }
    }
    return {
      status: () => request('/status'),
      saved: async () => (await request('/networks')).networks,
      async scan() {
        const status = await request('/status');
        // A manual scan pauses reconnect; connect explicitly resumes it.
        if (status.state !== 'connected') await request('/disconnect', {});
        const result = await request('/scan', undefined, 15000);
        if (!Array.isArray(result.networks)) throw new Error('Invalid network list. Please scan again.');
        return result.networks;
      },
      async connect(ssid, password) {
        validateNetwork(ssid, password);
        await request('/disconnect', {});
        let ready = false;
        for (let n = 0; n < 10; n++) {
          if ((await request('/status')).state === 'disconnected') { ready = true; break; }
          await delay(300);
        }
        if (!ready) throw new Error('The previous connection is still closing. Try again in a few seconds.');
        // Save even when password is empty: open networks also need a stored entry.
        await request('/networks', { ssid, password, priority: 10 });
        await request('/connect', { ssid });
      },
      async waitConnected(ssid) {
        const deadline = Date.now() + 45000;
        for (let n = 0; n < 45 && Date.now() < deadline; n++) {
          const status = await request('/status');
          if (status.state === 'connected' && status.ssid === ssid && status.ip && status.ip !== '0.0.0.0') return status;
          await delay(1000);
        }
        throw new Error('Connection was not confirmed. Check the Wi-Fi password and 2.4 GHz signal, then retry.');
      }
    };
  }
  if (typeof module !== 'undefined') module.exports = { createClient, validateNetwork };
  if (typeof document === 'undefined') return;
  const $ = id => document.getElementById(id);
  let client, busy = false, refreshTimer;
  function passwordVisibility() {
    const open = $('open').checked;
    $('wifi-password').required = !open;
    for (const id of ['wifi-password', 'wifi-password-label', 'show-password-label']) $(id).hidden = open;
  }
  function message(text, error = false) {
    $('message').textContent = text;
    $('message').className = error ? 'notice error' : 'notice';
  }
  function lock(value) {
    busy = value;
    document.querySelectorAll('#setup button, #setup input').forEach(el => { el.disabled = value; });
    $('setup').setAttribute('aria-busy', String(value));
  }
  async function run(action) {
    if (busy) return;
    lock(true);
    clearTimeout(refreshTimer);
    try { await action(); } catch (error) { message(error.message, true); }
    finally { lock(false); refreshTimer = setTimeout(refresh, 5000); }
  }
  async function refresh() {
    if (busy || !client) return;
    try {
      const status = await client.status();
      $('state').textContent = status.state === 'connected' ? 'Connected' : status.state === 'connecting' ? 'Connecting…' : 'Waiting for Wi-Fi';
      $('detail').textContent = status.state === 'connected' ? `${status.ssid} · ${status.ip} · ${status.rssi} dBm` : 'Sensor monitoring continues while you set up Wi-Fi.';
    } catch (error) { message(error.message, true); }
    refreshTimer = setTimeout(refresh, 5000);
  }
  function renderNetworks(networks) {
    $('networks').replaceChildren();
    const unique = new Map();
    for (const net of networks) {
      if (net.ssid && (!unique.has(net.ssid) || unique.get(net.ssid).rssi < net.rssi)) unique.set(net.ssid, net);
    }
    const sorted = [...unique.values()].sort((a, b) => b.rssi - a.rssi);
    for (const net of sorted) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'network';
      const name = document.createElement('strong'); name.textContent = net.ssid;
      const info = document.createElement('span'); info.textContent = `${net.rssi} dBm · ${net.auth === 'OPEN' ? 'Open network' : 'Password required'}`;
      button.append(name, info);
      button.addEventListener('click', () => {
        $('ssid').value = net.ssid; $('wifi-password').value = '';
        $('open').checked = net.auth === 'OPEN';
        passwordVisibility();
        $('connect-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
        ($('open').checked ? $('connect') : $('wifi-password')).focus();
      });
      $('networks').append(button);
    }
    if (!sorted.length) $('networks').textContent = 'No networks found. Move closer to your router, scan again, or enter a hidden network below.';
  }
  $('login').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('unlock'); button.disabled = true;
    try {
      client = createClient(window.fetch.bind(window), 'admin', $('setup-password').value);
      await client.status();
      $('setup-password').value = ''; $('login').hidden = true; $('setup').hidden = false;
      message('Setup unlocked. Scan for a 2.4 GHz network or enter its name below.');
      await refresh();
    } catch (error) { client = undefined; message(error.message, true); }
    finally { button.disabled = false; }
  });
  $('scan').addEventListener('click', () => run(async () => {
    message('Scanning nearby 2.4 GHz networks…');
    renderNetworks(await client.scan());
    message('Scan finished. Choose a network below. Connection retries resume when you press Save & connect.');
  }));
  $('open').addEventListener('change', () => {
    passwordVisibility();
    $('wifi-password').value = '';
  });
  $('show-password').addEventListener('change', () => { $('wifi-password').type = $('show-password').checked ? 'text' : 'password'; });
  $('connect-form').addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const ssid = $('ssid').value;
      const password = $('open').checked ? '' : $('wifi-password').value;
      validateNetwork(ssid, password);
      message(`Saving ${ssid} and requesting a connection…`);
      await client.connect(ssid, password);
      $('wifi-password').value = '';
      message(`Connecting to ${ssid}… Keep this page open.`);
      const status = await client.waitConnected(ssid);
      $('state').textContent = 'Connected';
      $('detail').textContent = `${ssid} · ${status.ip}`;
      message(`Connected! ESP32 address: ${status.ip}. The setup hotspot closes after 30 seconds. Rejoin your usual Wi-Fi. Check serial for clock sync and Influx delivery.`);
      $('discovery').hidden = true;
      $('connect-form').hidden = true;
      // A planned hotspot shutdown is not a connection failure; stop polling.
      client = undefined;
    });
  });
}());
