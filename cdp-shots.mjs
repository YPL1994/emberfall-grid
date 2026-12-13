// Screenshot driver: talks CDP over --remote-debugging-pipe (fd 3/4,
// NUL-delimited JSON) to headless Chromium; captures each ?shot= scene
// at exactly 1280x720 as JPEG. Local tooling, not shipped in game/.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.SHOT_BASE || 'http://radar.local';
const SHOTS = [
  ['1-cover.jpg', 'cover'],
  ['2-telegraph.jpg', 'telegraph'],
  ['3-boss.jpg', 'boss'],
  ['4-victory.jpg', 'victory'],
];
const quality = Number(process.env.SHOT_QUALITY || 84);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(join(here, 'chrome-profile'), { recursive: true });

const chrome = spawn('/opt/hatch/bin/hatch-chromium-sandbox', [
  '--headless=new',
  `--hatch-sandbox-proxy=socks5:${process.env.HOME}/temporary/proxy.sock`,
  `--user-data-dir=${join(here, 'chrome-profile')}`,
  '--remote-debugging-pipe',
  '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
  '--disable-gpu', '--no-first-run', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=1280,720',
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (d) => { chromeErr += d; });

const writePipe = chrome.stdio[3];
const readPipe = chrome.stdio[4];
let buffer = '';
let nextId = 1;
const pending = new Map();
readPipe.setEncoding('utf8');
readPipe.on('data', (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf('\0')) >= 0) {
    const raw = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    if (!raw) continue;
    const msg = JSON.parse(raw);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  }
});

function send(method, params = {}, sessionId) {
  const id = nextId++;
  const msg = { id, method, params };
  if (sessionId) msg.sessionId = sessionId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    writePipe.write(JSON.stringify(msg) + '\0');
  });
}

try {
  const { targetInfos } = await send('Target.getTargets');
  let page = targetInfos.find((t) => t.type === 'page');
  if (!page) {
    const created = await send('Target.createTarget', { url: 'about:blank' });
    page = { targetId: created.targetId };
  }
  const { sessionId } = await send('Target.attachToTarget', {
    targetId: page.targetId, flatten: true,
  });
  await send('Page.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  }, sessionId);

  mkdirSync(join(here, 'screenshots'), { recursive: true });
  for (const [name, shot] of SHOTS) {
    const url = `${BASE}/?shot=${shot}&seed=20261214`;
    await send('Page.navigate', { url }, sessionId);
    await sleep(1600);
    const title = await send('Runtime.evaluate', {
      expression: 'document.title + "|" + (document.getElementById("status")?.textContent || "?")',
      returnByValue: true,
    }, sessionId);
    console.log(name, title.result.value);
    const shotRes = await send('Page.captureScreenshot', {
      format: 'jpeg', quality, captureBeyondViewport: false,
      clip: { x: 0, y: 0, width: 1280, height: 720, scale: 1 },
    }, sessionId);
    const buf = Buffer.from(shotRes.data, 'base64');
    writeFileSync(join(here, 'screenshots', name), buf);
    console.log(name, buf.length, 'bytes');
  }
} catch (err) {
  console.error('CDP failed:', err.message);
  console.error(chromeErr.slice(-600));
  process.exitCode = 1;
} finally {
  chrome.kill('SIGKILL');
  process.exit(process.exitCode || 0);
}
