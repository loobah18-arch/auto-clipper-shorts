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
  '.glb': 'model/gltf-binary',
};

export function startServer(root, payload, onRawFrame = null) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (req.method === 'POST' && url === '/frame') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', async () => {
        try {
          const buf = Buffer.concat(chunks);
          if (onRawFrame) await onRawFrame(buf);
          res.writeHead(200);
          res.end('ok');
        } catch (err) {
          res.writeHead(500);
          res.end(err?.message || 'frame error');
        }
      });
      return;
    }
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

function getGlFlags() {
  const backend = String(process.env.GL_BACKEND || 'swiftshader').toLowerCase();
  const base = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--mute-audio',
  ];
  if (backend === 'llvmpipe') {
    return [...base, '--use-gl=angle', '--use-angle=gl'];
  }
  return [...base, '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'];
}

export async function renderFrames({
  story,
  timeline,
  outFile,
  root,
  limit,
  from = 0,
  startFrame: startFrameArg,
  frameCount: frameCountArg,
  onProgress,
  stills,
}) {
  let ff = null;
  const expectedBytes = timeline.width * timeline.height * 4;
  const writeRawFrame = async (buf) => {
    if (!ff || buf.length !== expectedBytes) {
      throw new Error(`raw frame size mismatch: got ${buf.length}, expected ${expectedBytes}`);
    }
    if (!ff.stdin.write(buf)) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }
  };

  const { server, port } = await startServer(root, { story, timeline }, stills ? null : writeRawFrame);
  const browser = await puppeteer.launch({
    headless: true,
    args: getGlFlags(),
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
  });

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
    console.log(`  renderer up at ${timeline.width}x${timeline.height} (${process.env.GL_BACKEND || 'swiftshader'})`);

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

    // Stream raw uncompressed RGBA frames straight from WebGL readPixels -> ffmpeg (zero PNG encode/decode)
    ff = spawn('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'rawvideo',
      '-pixel_format', 'rgba',
      '-video_size', `${timeline.width}x${timeline.height}`,
      '-framerate', String(timeline.fps),
      '-i', 'pipe:0',
      '-vf', 'vflip',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', outFile,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const startFrame = Number.isFinite(startFrameArg) ? startFrameArg : Math.round(from * timeline.fps);
    const remaining = Math.max(0, timeline.frames - startFrame);
    const frames = Math.min(remaining, Number.isFinite(frameCountArg) ? frameCountArg : (limit || Infinity));
    let written = 0;
    for (let i = startFrame; i < startFrame + frames; i++) {
      const t = i / timeline.fps;
      await page.evaluate((tt) => window.studio.streamFrame(tt), t);
      written++;
      if (written % 30 === 0 || written === frames) onProgress?.(written, frames);
    }
    ff.stdin.end();
    await new Promise((resolve, reject) => {
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
    });
    return { frames: written, file: outFile, startFrame };
  } finally {
    if (ff && !ff.killed) ff.kill('SIGKILL');
    await browser.close().catch(() => {});
    server.close();
  }
}
