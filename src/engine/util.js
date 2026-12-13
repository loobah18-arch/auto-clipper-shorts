import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const BOX = new THREE.BoxGeometry(1, 1, 1);

export function box(w, h, d, color, x = 0, y = 0, z = 0, opts = {}) {
  const mat = opts.material || new THREE.MeshLambertMaterial({ color: new THREE.Color(color) });
  const m = new THREE.Mesh(BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive !== false;
  return m;
}

// Rounded toy-like box for people and props (soft edges catch the light like a real toy).
export function rbox(w, h, d, color, x = 0, y = 0, z = 0, opts = {}) {
  const mat = opts.material || new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.82, metalness: 0 });
  const radius = Math.max(0.004, Math.min(w, h, d) * 0.16);
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), mat);
  m.position.set(x, y, z);
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive !== false;
  m.userData.dims = [w, h, d];
  return m;
}

const OUTLINE_MATS = new Map();
function outlineMaterial(color = '#120f18') {
  if (!OUTLINE_MATS.has(color)) {
    OUTLINE_MATS.set(color, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  }
  return OUTLINE_MATS.get(color);
}

// Adds a uniform cartoon ink outline shell around a mesh using inverted back-faces.
export function addOutline(mesh, border = 0.042, color = '#120f18') {
  if (!mesh || !mesh.geometry) return mesh;
  const out = new THREE.Mesh(mesh.geometry, outlineMaterial(color));
  const dims = mesh.userData?.dims;
  if (dims && dims.length === 3) {
    out.scale.set((dims[0] + border) / dims[0], (dims[1] + border) / dims[1], (dims[2] + border) / dims[2]);
  } else {
    out.scale.setScalar(1 + border * 1.4);
  }
  out.castShadow = false;
  out.receiveShadow = false;
  mesh.add(out);
  return mesh;
}

const FABRIC_CACHE = new Map();
export function fabricTexture(hex = '#3a6ea5', kind = 'shirt') {
  const key = `${hex}:${kind}`;
  if (FABRIC_CACHE.has(key)) return FABRIC_CACHE.get(key);
  const tex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 0; x < w; x += 8) ctx.fillRect(x, 0, 2, h);
    if (kind === 'shirt' || kind === 'jacket') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(255,255,255,0.09)');
      grad.addColorStop(0.65, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
    if (kind === 'pants') {
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  FABRIC_CACHE.set(key, tex);
  return tex;
}

const WALL_CACHE = new Map();
export function masonryTexture(hex = '#ffe0a8') {
  if (WALL_CACHE.has(hex)) return WALL_CACHE.get(hex);
  const tex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(20, 18, 28, 0.10)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      const off = (row % 2) * 32;
      for (let x = off; x < w; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 32); ctx.stroke();
      }
    }
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  WALL_CACHE.set(hex, tex);
  return tex;
}

// Triangular prism used for pitched roofs. Width on x, height on y, depth on z.
export function prism(w, h, d, color) {
  const hw = w / 2, hd = d / 2;
  const g = new THREE.BufferGeometry();
  const v = [
    -hw, 0, hd, hw, 0, hd, 0, h, hd, // front
    -hw, 0, -hd, hw, 0, -hd, 0, h, -hd, // back
  ];
  const idx = [0, 1, 2, 3, 5, 4, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2, 0, 3, 4, 0, 4, 1];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(color) }));
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Flat sign / poster with text, centred.
export function signTexture(lines, { bg = '#f6efdc', fg = '#2b2118', font = '90px Anton', width = 512, height = 512, pad = 0 } = {}) {
  return canvasTexture(width, height, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = parseInt(font, 10) || 90;
    const lh = size * 1.02;
    const y0 = h / 2 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => ctx.fillText(l, w / 2 + pad, y0 + i * lh));
  });
}

// Soft round blob used as a fake contact shadow under a character.
export function discTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function skyTexture() {
  return canvasTexture(64, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3aa3e8');
    g.addColorStop(0.55, '#8fd0f5');
    g.addColorStop(1, '#e6f4fb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}
