import * as THREE from 'three';

// Option C uses a full-bleed clean cinema look (no dark REC chrome, brackets, or pop-up cutaway cards
// blocking characters), matching the stylized animated storytelling reference.
export class DocHud {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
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
    this.cleared = false;
  }

  setScultaImages() {}
  setRealPhotoImages() {}

  draw() {
    if (this.cleared) return;
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.texture.needsUpdate = true;
    this.cleared = true;
  }
}
