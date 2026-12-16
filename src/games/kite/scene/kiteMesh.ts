import * as THREE from 'three';
import type { KiteLook } from '../equipment/catalog';

/**
 * Pipa procedural (papel + varetas + rabiola) e linha com barriga. Tudo em metros.
 * A pipa é desenhada um pouco maior que a real (≈1,6 m) para ser legível no celular — escolha
 * visual registrada no GDD; a física não usa esse tamanho.
 */

const SHAPES: Record<KiteLook['shape'], [number, number][]> = {
  diamond: [
    [0, 0.55],
    [0.4, 0.12],
    [0, -0.5],
    [-0.4, 0.12],
  ],
  hex: [
    [0, 0.52],
    [0.36, 0.26],
    [0.36, -0.2],
    [0, -0.48],
    [-0.36, -0.2],
    [-0.36, 0.26],
  ],
  raia: [
    [0, 0.52],
    [0.32, 0.3],
    [0.3, -0.48],
    [-0.3, -0.48],
    [-0.32, 0.3],
  ],
  delta: [
    [0, 0.5],
    [0.58, -0.32],
    [0, -0.16],
    [-0.58, -0.32],
  ],
};

function paperTexture(look: KiteLook): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const [a, b, d] = look.colors;
  g.fillStyle = a;
  g.fillRect(0, 0, S, S);
  g.fillStyle = b;
  switch (look.pattern) {
    case 'split':
      g.fillRect(S / 2, 0, S / 2, S);
      g.fillStyle = d;
      g.fillRect(0, S * 0.62, S, S * 0.06);
      break;
    case 'stripes':
      for (let i = 0; i < 6; i += 2) g.fillRect(0, (S / 6) * i, S, S / 6);
      break;
    case 'circle':
      g.beginPath();
      g.arc(S / 2, S * 0.56, S * 0.2, 0, Math.PI * 2);
      g.fill();
      break;
    case 'cross':
      g.fillRect(S * 0.44, 0, S * 0.12, S);
      g.fillRect(0, S * 0.5, S, S * 0.12);
      break;
    case 'star': {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? S * 0.1 : S * 0.24;
        const t = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(S / 2 + Math.cos(t) * r, S * 0.5 + Math.sin(t) * r);
      }
      g.fill();
      break;
    }
  }
  // textura de papel de seda: fibras leves
  g.globalAlpha = 0.08;
  g.fillStyle = '#000';
  for (let i = 0; i < 160; i++) g.fillRect((i * 53) % S, (i * 97) % S, 1, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface KiteMesh {
  root: THREE.Group;
  /** Posiciona a pipa: `pos` no mundo, olhando para `toward` (a mão), girada por `heading`. */
  place(pos: THREE.Vector3, toward: THREE.Vector3, heading: number, wobble: number): void;
  /** Ponto de amarração da linha (mundo). */
  bridle: THREE.Vector3;
  updateTail(dt: number, windX: number, camera: THREE.Camera): void;
  setShaken(v: number): void;
  /** Objetos que moram no mundo (rabiola), fora do grupo da pipa. */
  extras: THREE.Object3D[];
  dispose(): void;
}

const SCALE = 1.6;

export function createKiteMesh(look: KiteLook, segmentsMax = 16): KiteMesh {
  const root = new THREE.Group();
  root.name = 'kite';
  const body = new THREE.Group();
  root.add(body);
  const pts = SHAPES[look.shape].map(([x, y]) => new THREE.Vector2(x * SCALE, y * SCALE));
  const shape = new THREE.Shape(pts);
  const geo = new THREE.ShapeGeometry(shape);
  // UV 0…1 a partir da posição
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (1.2 * SCALE) + 0.5, pos.getY(i) / (1.1 * SCALE) + 0.5);
  const tex = paperTexture(look);
  const paper = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.85, transparent: true, opacity: 0.96 });
  const sail = new THREE.Mesh(geo, paper);
  body.add(sail);
  // varetas (bambu)
  const stickMat = new THREE.MeshBasicMaterial({ color: '#8a6a3c' });
  const top = pts[0];
  const bottomY = Math.min(...pts.map((p) => p.y));
  const vlen = top.y - bottomY;
  const v = new THREE.Mesh(new THREE.BoxGeometry(0.03, vlen, 0.03), stickMat);
  v.position.set(0, (top.y + bottomY) / 2, 0.02);
  body.add(v);
  const maxX = Math.max(...pts.map((p) => p.x));
  const h = new THREE.Mesh(new THREE.BoxGeometry(maxX * 2, 0.03, 0.03), stickMat);
  h.position.set(0, pts.find((p) => p.x === maxX)!.y, 0.02);
  body.add(h);
  const tailStart = new THREE.Vector3(0, bottomY, 0);

  // rabiola: pontos que seguem a ponta de baixo (corda simples com comprimento fixo)
  const N = Math.max(4, Math.min(segmentsMax, look.tailSegments));
  const SEG = 0.32;
  const tail: THREE.Vector3[] = Array.from({ length: N }, () => new THREE.Vector3());
  const tailGeo = new THREE.BufferGeometry().setFromPoints(tail);
  const tailLine = new THREE.Line(tailGeo, new THREE.LineBasicMaterial({ color: '#d8d0c0' }));
  tailLine.frustumCulled = false;
  const bowGeo = new THREE.PlaneGeometry(0.34, 0.16);
  const bowMat = new THREE.MeshBasicMaterial({ color: look.tailColor, side: THREE.DoubleSide });
  const bows = new THREE.InstancedMesh(bowGeo, bowMat, N);
  bows.frustumCulled = false;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  let tailInit = false;
  let shaken = 0;
  const bridle = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const look3 = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const zq = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);

  return {
    root,
    bridle,
    place(p, toward, heading, wobble) {
      root.position.copy(p);
      // frente da pipa (+Z local) virada para a mão
      look3.lookAt(toward, p, up);
      root.quaternion.setFromRotationMatrix(look3);
      zq.setFromAxisAngle(zAxis, -heading + wobble + Math.sin(performance.now() / 90) * 0.12 * shaken);
      root.quaternion.multiply(zq);
      root.updateMatrixWorld();
      bridle.set(0, 0.05 * SCALE, 0.45).applyMatrix4(root.matrixWorld);
    },
    updateTail(dt, windX, camera) {
      const head = tmp.copy(tailStart).applyMatrix4(root.matrixWorld);
      if (!tailInit) {
        tail.forEach((t, i) => t.set(head.x, head.y - i * SEG, head.z));
        tailInit = true;
      }
      tail[0].copy(head);
      const k = Math.min(1, dt * 60);
      for (let i = 1; i < N; i++) {
        const a = tail[i - 1];
        const b = tail[i];
        // gravidade + vento empurra a rabiola para trás (−Z) e para o lado
        b.y -= 1.2 * dt * k;
        b.z -= 0.8 * dt;
        b.x += windX * 0.02 * dt + Math.sin(performance.now() / 260 + i * 0.7) * 0.004;
        const d = b.clone().sub(a);
        const L = d.length() || 1;
        b.copy(a).addScaledVector(d, SEG / L);
      }
      tailGeo.setFromPoints(tail);
      q.copy(camera.quaternion);
      for (let i = 0; i < N; i++) {
        m4.compose(tail[i], q, s);
        bows.setMatrixAt(i, m4);
      }
      bows.instanceMatrix.needsUpdate = true;
    },
    setShaken(v) {
      shaken = v;
    },
    dispose() {
      geo.dispose();
      tex.dispose();
      paper.dispose();
      stickMat.dispose();
      (v.geometry as THREE.BufferGeometry).dispose();
      (h.geometry as THREE.BufferGeometry).dispose();
      tailGeo.dispose();
      (tailLine.material as THREE.Material).dispose();
      bowGeo.dispose();
      bowMat.dispose();
      bows.dispose();
    },
    extras: [tailLine, bows],
  };
}

/**
 * Linha com barriga (curva quadrática) e cor pela tensão. Desenhada como uma fita virada para a
 * câmera, com largura que cresce com a distância: fica com ~2–3 px na tela de perto ou de longe
 * (a linha de 1 px do WebGL some no celular). `slack` > 0 = linha frouxa (arrebentou): barriga grande.
 */
export interface KiteLine {
  root: THREE.Mesh;
  update(from: THREE.Vector3, to: THREE.Vector3, tension: number, camera?: THREE.Camera, slack?: number): void;
  /** Destaque (0…1): a linha fica mais clara e larga quando está quase cruzando com a outra. */
  setHighlight(k: number): void;
  dispose(): void;
}

export function createKiteLine(color = '#f3efe6', segments = 24): KiteLine {
  const n = segments + 1;
  const pts = Array.from({ length: n }, () => new THREE.Vector3());
  const pos = new Float32Array(n * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const idx: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true });
  const base = new THREE.Color(color);
  const hot = new THREE.Color('#ff5a36');
  const glow = new THREE.Color('#ffe14d');
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const ctrl = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const view = new THREE.Vector3();
  const side = new THREE.Vector3();
  let highlight = 0;
  let lastTension = 0;
  const paint = () => {
    const hotK = Math.max(0, Math.min(1, (lastTension - 0.7) / 0.3));
    mat.color.copy(base).lerp(hot, hotK).lerp(glow, highlight * 0.8);
  };
  return {
    root: mesh,
    update(from, to, tension, camera, slack = 0) {
      const L = from.distanceTo(to);
      const sag = L * (0.14 * (1 - Math.min(1, tension)) + 0.5 * slack) + 0.15;
      ctrl.copy(from).add(to).multiplyScalar(0.5);
      ctrl.y -= sag;
      for (let i = 0; i < n; i++) {
        const t = i / segments;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const c = t * t;
        pts[i].set(a * from.x + b * ctrl.x + c * to.x, a * from.y + b * ctrl.y + c * to.y, a * from.z + b * ctrl.z + c * to.z);
        if (pts[i].y < 0.03) pts[i].y = 0.03; // linha frouxa deita no chão/telhado
      }
      if (camera) camera.getWorldPosition(camPos);
      else camPos.set(0, 4, 0);
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        tan.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
        view.copy(p).sub(camPos);
        const d = view.length();
        side.crossVectors(tan, view).normalize();
        // ~0,0022 rad ≈ 2 px num celular deitado; perto da mão não passa de 7 mm
        const w = Math.max(0.0035, Math.min(0.5, d * (0.0022 + 0.0016 * highlight)));
        pos[i * 6 + 0] = p.x + side.x * w;
        pos[i * 6 + 1] = p.y + side.y * w;
        pos[i * 6 + 2] = p.z + side.z * w;
        pos[i * 6 + 3] = p.x - side.x * w;
        pos[i * 6 + 4] = p.y - side.y * w;
        pos[i * 6 + 5] = p.z - side.z * w;
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      lastTension = tension;
      paint();
    },
    setHighlight(k) {
      highlight = Math.max(0, Math.min(1, k));
      paint();
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
