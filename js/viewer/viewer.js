/**
 * Visualizador 3D (three.js) das criaturas, blocos e itens criados pelo ForjaPack.
 *
 * Usa as mesmas coordenadas do arquivo .bbmodel (Blockbench): o X do Bedrock é espelhado,
 * a frente da criatura fica virada para -Z e a textura usa o layout "box UV".
 */
import * as THREE from '../../vendor/three.bundle.min.js';
import { cubeFaceRects } from '../generators/models.js';

/** Desenha uma PixelImage num canvas (fonte da textura do three.js). */
function paintCanvas(canvas, img) {
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
}

/**
 * Geometria de um cubo com UV "box" (igual ao Minecraft/Blockbench).
 * Os vértices já saem relativos ao pivô do osso.
 */
function cubeGeometry(cube, texW, texH, pivot) {
  const [ox, oy, oz] = cube.origin;
  const [w, h, d] = cube.size;
  const inf = cube.inflate || 0;
  const x0 = -(ox + w) - inf - pivot.x; const x1 = -ox + inf - pivot.x;
  const y0 = oy - inf - pivot.y; const y1 = oy + h + inf - pivot.y;
  const z0 = oz - inf - pivot.z; const z1 = oz + d + inf - pivot.z;
  const r = cubeFaceRects(cube);
  const positions = [];
  const uvs = [];
  const normals = [];
  const indices = [];
  // Cantos vistos de fora: TL, TR, BR, BL — e o pixel da textura de cada canto.
  const uv = (px, py) => [px / texW, 1 - py / texH];
  const rect = ([rx, ry, rw, rh]) => ({ l: rx, r: rx + rw, t: ry, b: ry + rh });
  const face = (corners, cornerUv, normal) => {
    const base = positions.length / 3;
    corners.forEach((p, i) => {
      positions.push(...p);
      uvs.push(...cornerUv[i]);
      normals.push(...normal);
    });
    indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
  };
  const side = (corners, q, normal) => face(corners, [uv(q.l, q.t), uv(q.r, q.t), uv(q.r, q.b), uv(q.l, q.b)], normal);
  side([[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]], rect(r.north), [0, 0, -1]);
  side([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], rect(r.south), [0, 0, 1]);
  side([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], rect(r.east), [1, 0, 0]);
  side([[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], rect(r.west), [-1, 0, 0]);
  const up = rect(r.up);
  face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [uv(up.r, up.b), uv(up.l, up.b), uv(up.l, up.t), uv(up.r, up.t)], [0, 1, 0]);
  const dn = rect(r.down);
  face([[x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1]], [uv(dn.l, dn.t), uv(dn.r, dn.t), uv(dn.r, dn.b), uv(dn.l, dn.b)], [0, -1, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

/** Item "extrudado" como no jogo: frente e verso + laterais só nas bordas dos pixels. */
function itemGeometry(img) {
  const W = img.width;
  const H = img.height;
  const s = 16 / W; // o item ocupa 16 unidades
  const t = s; // espessura de 1 pixel
  const positions = [];
  const uvs = [];
  const normals = [];
  const indices = [];
  const quad = (pts, uvPts, n) => {
    const base = positions.length / 3;
    pts.forEach((p, i) => { positions.push(...p); uvs.push(...uvPts[i]); normals.push(...n); });
    indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
  };
  const X = (px) => px * s - 8;
  const Y = (py) => 8 - py * s;
  // Frente (+Z) e verso (-Z), com a imagem inteira.
  quad([[X(0), Y(0), t / 2], [X(W), Y(0), t / 2], [X(W), Y(H), t / 2], [X(0), Y(H), t / 2]], [[0, 1], [1, 1], [1, 0], [0, 0]], [0, 0, 1]);
  quad([[X(W), Y(0), -t / 2], [X(0), Y(0), -t / 2], [X(0), Y(H), -t / 2], [X(W), Y(H), -t / 2]], [[1, 1], [0, 1], [0, 0], [1, 0]], [0, 0, -1]);
  const opaque = (x, y) => x >= 0 && y >= 0 && x < W && y < H && img.get(x, y)[3] > 20;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (!opaque(x, y)) continue;
      const c = [(x + 0.5) / W, 1 - (y + 0.5) / H];
      const cu = [c, c, c, c];
      const zf = t / 2; const zb = -t / 2;
      if (!opaque(x, y - 1)) quad([[X(x), Y(y), zb], [X(x + 1), Y(y), zb], [X(x + 1), Y(y), zf], [X(x), Y(y), zf]], cu, [0, 1, 0]);
      if (!opaque(x, y + 1)) quad([[X(x), Y(y + 1), zf], [X(x + 1), Y(y + 1), zf], [X(x + 1), Y(y + 1), zb], [X(x), Y(y + 1), zb]], cu, [0, -1, 0]);
      if (!opaque(x - 1, y)) quad([[X(x), Y(y), zb], [X(x), Y(y), zf], [X(x), Y(y + 1), zf], [X(x), Y(y + 1), zb]], cu, [-1, 0, 0]);
      if (!opaque(x + 1, y)) quad([[X(x + 1), Y(y), zf], [X(x + 1), Y(y), zb], [X(x + 1), Y(y + 1), zb], [X(x + 1), Y(y + 1), zf]], cu, [1, 0, 0]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

export class ModelViewer {
  constructor(container) {
    this.container = container;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      throw new Error('Seu navegador não conseguiu iniciar o WebGL (3D). Tente outro navegador ou ative a aceleração de hardware.');
    }
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 2000);
    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.5;

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(30, 60, -50);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fe8cf, 0.6);
    rim.position.set(-40, 30, 50);
    this.scene.add(rim);

    this.grid = new THREE.GridHelper(64, 16, 0x10b981, 0x34404a);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.55;
    this.scene.add(this.grid);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.canvas = document.createElement('canvas');
    this.texture = null;
    this.bones = {};
    this.anim = null;
    this.kind = null;
    this.animate = true;
    this.time = 0;
    this.lastTick = performance.now();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  resize() {
    const w = this.container.clientWidth || 300;
    const h = this.container.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  clear() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.root.clear();
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);
    this.bones = {};
    this.anim = null;
    this.kind = null;
    if (this.texture) this.texture.dispose();
    this.texture = null;
  }

  makeTexture(img) {
    paintCanvas(this.canvas, img);
    const tex = new THREE.CanvasTexture(this.canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texture = tex;
    return tex;
  }

  material(tex, transparent = false) {
    return new THREE.MeshLambertMaterial({ map: tex, transparent, alphaTest: 0.1, side: THREE.DoubleSide });
  }

  /** Criatura (modelo montado por buildMobModel). */
  showMob(model, img) {
    this.clear();
    const tex = this.makeTexture(img);
    const mat = this.material(tex);
    const groups = {};
    const pivots = {};
    model.bones.forEach((b) => {
      const g = new THREE.Group();
      g.name = b.name;
      const p = new THREE.Vector3(-b.pivot[0], b.pivot[1], b.pivot[2]);
      pivots[b.name] = p;
      b.cubes.forEach((cube) => g.add(new THREE.Mesh(cubeGeometry(cube, model.textureWidth, model.textureHeight, p), mat)));
      groups[b.name] = g;
    });
    model.bones.forEach((b) => {
      const g = groups[b.name];
      const parent = b.parent && groups[b.parent] ? b.parent : null;
      const base = parent ? pivots[parent] : new THREE.Vector3();
      g.position.copy(pivots[b.name]).sub(base);
      (parent ? groups[parent] : this.root).add(g);
    });
    this.bones = groups;
    this.anim = model.anim;
    this.kind = 'mob';
    this.frame();
  }

  /** Bloco 16x16 em todas as faces. */
  showBlock(img, transparent = false) {
    this.clear();
    const tex = this.makeTexture(img);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(16, 16, 16), this.material(tex, transparent));
    mesh.position.y = 8;
    this.root.add(mesh);
    this.kind = 'block';
    this.frame();
  }

  /** Item extrudado (como na mão do jogador). */
  showItem(img) {
    this.clear();
    const tex = this.makeTexture(img);
    const mesh = new THREE.Mesh(itemGeometry(img), this.material(tex));
    mesh.position.y = 10;
    this.root.add(mesh);
    this.kind = 'item';
    this.frame();
  }

  /** Atualiza a textura sem remontar o modelo (usado pelo editor de pixels). */
  updateTexture(img) {
    if (!this.texture) return;
    if (this.canvas.width !== img.width || this.canvas.height !== img.height) return;
    paintCanvas(this.canvas, img);
    this.texture.needsUpdate = true;
  }

  /** Enquadra a câmera no objeto atual. */
  frame() {
    const box = new THREE.Box3().setFromObject(this.root);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z) * 0.5 + 2;
    const dist = radius / Math.sin((this.camera.fov * Math.PI) / 360) * 1.05;
    // Câmera na frente (lado -Z) e um pouco acima, de lado.
    this.camera.position.set(center.x + dist * 0.55, center.y + dist * 0.35, center.z - dist * 0.76);
    this.camera.near = Math.max(0.1, dist / 100);
    this.camera.far = dist * 20;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.controls.minDistance = radius * 0.6;
    this.controls.maxDistance = dist * 4;
    this.controls.update();
    const g = Math.max(32, Math.ceil((Math.max(size.x, size.z) * 1.6) / 16) * 16);
    this.grid.scale.setScalar(g / 64);
  }

  setAutoRotate(on) { this.controls.autoRotate = on; }

  setAnimate(on) {
    this.animate = on;
    if (!on) this.resetPose();
  }

  resetPose() {
    Object.values(this.bones).forEach((g) => g.rotation.set(0, 0, 0));
    if (this.anim?.bounce && this.bones[this.anim.bounce]) {
      this.bones[this.anim.bounce].scale.set(1, 1, 1);
      this.bones[this.anim.bounce].position.y = 0;
    }
  }

  /** Animações simples parecidas com as do jogo (andar, olhar, bater asas, quicar). */
  pose(t) {
    const a = this.anim;
    if (!a) return;
    const B = this.bones;
    const swing = Math.sin(t * 6) * 0.6;
    (a.legsA || []).forEach((n) => { if (B[n]) B[n].rotation.x = swing; });
    (a.legsB || []).forEach((n) => { if (B[n]) B[n].rotation.x = -swing; });
    if (a.head && B[a.head]) {
      B[a.head].rotation.y = Math.sin(t * 0.9) * 0.35;
      B[a.head].rotation.x = Math.sin(t * 0.6) * 0.1;
    }
    if (a.tail && B[a.tail]) B[a.tail].rotation.y = Math.sin(t * 3) * 0.35;
    const flap = Math.sin(t * 9) * 0.55;
    if (a.flatWings) {
      const [l, r] = a.flatWings;
      if (B[l]) B[l].rotation.z = flap;
      if (B[r]) B[r].rotation.z = -flap;
    }
    if (a.sideWings) {
      const [l, r] = a.sideWings;
      if (B[l]) B[l].rotation.z = -Math.abs(flap) * 0.8;
      if (B[r]) B[r].rotation.z = Math.abs(flap) * 0.8;
    }
    if (a.backWings) {
      const [l, r] = a.backWings;
      if (B[l]) B[l].rotation.y = -0.3 - Math.abs(flap) * 0.5;
      if (B[r]) B[r].rotation.y = 0.3 + Math.abs(flap) * 0.5;
    }
    if (a.bounce && B[a.bounce]) {
      const k = Math.abs(Math.sin(t * 3.5));
      B[a.bounce].position.y = k * 5;
      B[a.bounce].scale.set(1 + (1 - k) * 0.08, 1 - (1 - k) * 0.12, 1 + (1 - k) * 0.08);
    }
  }

  tick() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (this.animate && this.kind === 'mob') {
      this.time += dt;
      this.pose(this.time);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** Captura a imagem atual (PNG). */
  screenshot() {
    this.renderer.render(this.scene, this.camera);
    return new Promise((resolve) => this.renderer.domElement.toBlob(resolve, 'image/png'));
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.clear();
    this.controls.dispose();
    this.grid.geometry.dispose();
    this.grid.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
