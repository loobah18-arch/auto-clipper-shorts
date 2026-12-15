import * as THREE from 'three';

const EMPHASIS_RE = /^(stolen|missing|vanished|secret|locked|vault|guard|tunnel|dna|clue|nobody|million|never|trapped|police|fbi|suspect|tape|escaped|heist|alcatraz|evidence|hidden|zero|midnight|ransom|bomb|note|ticket|parachute|hijacked|unsolved|cash|arrest|arrested|murder|killed|disappeared|burned|crashed)$/i;

// Big karaoke captions drawn on a 2D canvas used as a screen-space overlay.
export class Captions {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.key = '';
  }

  // words: [{text, active}], pop: entrance scale
  draw(words, pop = 1) {
    const key = words.map((w) => (w.active ? '*' : '') + w.text).join('|') + '@' + pop.toFixed(2);
    if (key !== this.key) {
      this.key = key;
      this._paint(words, pop);
    }
    return this.texture;
  }

  _paint(words, pop = 1) {
    const { ctx, w, h } = this;
    ctx.clearRect(0, 0, w, h);
    if (!words.length) {
      this.texture.needsUpdate = true;
      return;
    }
    const size = Math.round(h * 0.044);
    const gap = size * 0.28;
    const maxWidth = w * 0.84;
    ctx.font = `800 ${size}px system-ui, -apple-system, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = [[]];
    let lineW = 0;
    for (const word of words) {
      const wt = ctx.measureText(word.text).width;
      if (lineW + wt + gap > maxWidth && lines[lines.length - 1].length) {
        lines.push([]);
        lineW = 0;
      }
      lines[lines.length - 1].push({ ...word, w: wt });
      lineW += wt + gap;
    }
    if (lines.length > 2) {
      lines.splice(1, lines.length - 1, lines.slice(1).flat());
    }

    const lineH = size * 1.15;
    const y0 = h * 0.69 - ((lines.length - 1) * lineH) / 2;

    ctx.save();
    if (pop !== 1) {
      ctx.translate(w / 2, y0);
      ctx.scale(Math.min(1.06, pop), Math.min(1.06, pop));
      ctx.translate(-w / 2, -y0);
    }
    lines.forEach((line, li) => {
      const total = line.reduce((a, b) => a + b.w, 0) + gap * (line.length - 1);
      let x = w / 2 - total / 2;
      const y = y0 + li * lineH;
      for (const word of line) {
        const cleanWord = String(word.text || '').replace(/[^a-zA-Z0-9]/g, '');
        const isKey = EMPHASIS_RE.test(cleanWord);
        ctx.save();
        ctx.translate(x + word.w / 2, y);
        if (word.active) ctx.scale(1.05, 1.05);
        ctx.lineJoin = 'round';
        ctx.lineWidth = size * (word.active ? 0.16 : 0.14);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
        ctx.fillStyle = word.active ? (isKey ? '#fb923c' : '#fde047') : (isKey ? '#fef08a' : '#ffffff');
        ctx.shadowColor = word.active ? 'rgba(0, 0, 0, 0.90)' : 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = size * (word.active ? 0.42 : 0.34);
        ctx.shadowOffsetY = size * 0.06;
        ctx.strokeText(word.text, 0, 0);
        ctx.shadowColor = 'transparent';
        ctx.fillText(word.text, 0, 0);
        ctx.restore();
        x += word.w + gap;
      }
    });
    ctx.restore();
    this.texture.needsUpdate = true;
  }
}
