import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.css': 'text/css',
};

export function startServer(root, payload) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/payload.js') {
      res.writeHead(200, { 'content-type': MIME['.js'] });
      res.end(`window.__PAYLOAD__ = ${JSON.stringify(payload)};`);
      return;
    }
    const file = path.join(root, url);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      console.log('  404', url);
      res.writeHead(404);
      res.end('nope');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const FLAGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--hide-scrollbars',
  '--mute-audio',
];

export async function renderFrames({ story, timeline, outFile, root, limit, from = 0, onProgress, stills }) {
  const { server, port } = await startServer(root, { story, timeline });
  const browser = await puppeteer.launch({
    headless: true,
    args: FLAGS,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
  });

  let ff = null;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: timeline.width, height: timeline.height, deviceScaleFactor: 1 });
    page.on('pageerror', (err) => console.error('  page error:', err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') console.log('  page:', msg.text());
    });
    await page.goto(`http://127.0.0.1:${port}/src/page.html`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction('window.studioReady === true', { timeout: 60000 });
    await page.evaluate((p) => window.studio.init(p), { story, timeline });
    console.log(`  renderer up at ${timeline.width}x${timeline.height}`);

    if (stills && stills.length) {
      const written = [];
      for (let i = 0; i < stills.length; i++) {
        const t = stills[i];
        const dataUrl = await page.evaluate((tt) => window.studio.frame(tt, 'png'), t);
        const file = path.join(root, 'out', `still-${String(i).padStart(2, '0')}-${t.toFixed(1)}s.png`);
        fs.writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
        written.push(file);
        console.log(`  still ${t}s -> ${path.basename(file)}`);
      }
      return { stills: written };
    }

    ff = spawn('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'image2pipe', '-framerate', String(timeline.fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', outFile,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const frames = Math.min(timeline.frames, limit || Infinity);
    const startFrame = Math.round(from * timeline.fps);
    let written = 0;
    for (let i = startFrame; i < startFrame + frames; i++) {
      const t = i / timeline.fps;
      const dataUrl = await page.evaluate((tt) => window.studio.frame(tt, 'jpeg'), t);
      const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const buf = Buffer.from(b64, 'base64');
      if (!buf.length) throw new Error(`empty frame ${i}`);
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      written++;
      if (written % 15 === 0 || written === frames) onProgress?.(written, frames);
    }
    ff.stdin.end();
    await new Promise((resolve, reject) => {
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
    });
    return { frames: written, file: outFile };
  } finally {
    if (ff && !ff.killed) ff.kill('SIGKILL');
    await browser.close().catch(() => {});
    server.close();
  }
}
