// generar.mjs — regenera la imagen para compartir y los íconos PNG.
// Uso (con el proyecto servido, p. ej. php -S localhost:8000):
//   node _dev/og/generar.mjs http://localhost:8000
// Escribe assets/img/og-xv.jpg (1200×630), apple-touch-icon.png (180)
// y favicon-32.png. Necesita google-chrome y conexión (Google Fonts).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = (process.argv[2] ?? 'http://localhost:8000').replace(/\/$/, '');
const img = join(dirname(fileURLToPath(import.meta.url)), '../../assets/img');
const puerto = 9351;
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', `--remote-debugging-port=${puerto}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'og-'))}`, 'about:blank'], { stdio: 'ignore' });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

let ws;
for (let i = 0; i < 40 && !ws; i++) {
  try {
    const p = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((t) => t.type === 'page');
    if (p) ws = new WebSocket(p.webSocketDebuggerUrl);
  } catch { await dormir(250); }
}
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pendientes = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m.result); pendientes.delete(m.id); }
});
const cmd = (method, params = {}) => new Promise((r) => { pendientes.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });

async function capturar(url, ancho, alto, formato, salida, escala = 1) {
  await cmd('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
  await cmd('Page.navigate', { url });
  await dormir(2500);  // fuentes (display=block) e imágenes
  await cmd('Runtime.evaluate', { expression: 'document.fonts.ready', awaitPromise: true });
  const { data } = await cmd('Page.captureScreenshot', {
    format: formato, quality: formato === 'jpeg' ? 86 : undefined,
    clip: { x: 0, y: 0, width: ancho, height: alto, scale: escala },
  });
  writeFileSync(join(img, salida), Buffer.from(data, 'base64'));
  console.log('✔', salida);
}

await cmd('Page.enable');
await capturar(`${base}/_dev/og/og-imagen.html`, 1200, 630, 'jpeg', 'og-xv.jpg');
await capturar(`${base}/_dev/og/favicon.html`, 180, 180, 'png', 'apple-touch-icon.png');
await capturar(`${base}/_dev/og/favicon.html`, 180, 180, 'png', 'favicon-32.png', 32 / 180);
ws.close();
chrome.kill();
