import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../gameplay/launch';
import { FIELD } from '../rules/field';
import { M } from './povMath';
import type { QualityProfile } from './quality';
import {
  asphaltTexture,
  brickTexture,
  concreteTexture,
  dirtTextures,
  fieldDecal,
  grassTexture,
  plasterTexture,
  roofTileTexture,
} from './textures';

/**
 * Cenário: terreno baldio de terra ao lado de uma rua residencial brasileira (anos 80/90),
 * fim de tarde. Tudo procedural e modular; peças estáticas são fundidas por material
 * (poucas chamadas de desenho). Sem marcas, placas comerciais ou letreiros.
 *
 * Layout (unidades do jogo; 1 m ≈ 83 u):
 *   z < 0  → além do meio-fio: rua de asfalto, calçada do outro lado e fachadas.
 *   0..104 → campo de jogo (física).
 *   z > 104 → resto do terreno, atrás do jogador, com muro de fundo.
 */

export interface Environment {
  root: THREE.Group;
  sun: THREE.DirectionalLight;
  envMap: THREE.Texture | null;
  setTriangleSide(side: number): void;
  dispose(): void;
}

/** Acumula geometrias por material e funde no final. */
class Batch {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  add(key: string, g: THREE.BufferGeometry, color?: THREE.ColorRepresentation) {
    const c = new THREE.Color(color ?? 0xffffff);
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    const list = this.parts.get(key) ?? [];
    list.push(flat);
    this.parts.set(key, list);
  }
  build(materials: Record<string, THREE.Material>, into: THREE.Group, castShadow = false) {
    for (const [key, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, materials[key]);
      mesh.name = `env:${key}`;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      into.add(mesh);
    }
    this.parts.clear();
  }
}

/** Caixa com UV em escala de mundo (a textura não estica em paredes compridas). */
function box(w: number, h: number, d: number, texWorld: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // ordem das faces: +x, -x, +y, -y, +z, -z (4 vértices cada)
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / texWorld, (uv.getY(i) * dims[f][1]) / texWorld);
    }
  }
  return g;
}

const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => {
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
};

/** Paleta de fachadas: tintas desbotadas de bairro (sem amarelo/bege dominante). */
const FACADES = ['#8fa39a', '#c98f78', '#9fb3bf', '#d9d3c6', '#7f8f6a', '#b9786b', '#a7a8a0', '#c7b79a'];

export function createEnvironment(q: QualityProfile, renderer: THREE.WebGLRenderer, triSide: number): Environment {
  const root = new THREE.Group();
  root.name = 'environment';
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(d: T) => (disposables.push(d), d);
  const r = rng(1987);
  const ts = q.textureSize;

  // ---------- materiais ----------
  const dirt = dirtTextures(ts);
  track(dirt.map);
  track(dirt.bump);
  const dirtRepeat = 1400 / 90; // um ladrilho de textura ≈ 90 u (~1 m)
  dirt.map.repeat.set(dirtRepeat, dirtRepeat);
  dirt.bump.repeat.set(dirtRepeat, dirtRepeat);
  const plaster = track(plasterTexture(ts / 2));
  const brick = track(brickTexture(ts / 2));
  const roof = track(roofTileTexture(ts / 2));
  const concrete = track(concreteTexture(ts / 2));
  const asphalt = track(asphaltTexture(ts / 2));

  const mats: Record<string, THREE.Material> = {
    plaster: new THREE.MeshStandardMaterial({ map: plaster, vertexColors: true, roughness: 0.95 }),
    brick: new THREE.MeshStandardMaterial({ map: brick, vertexColors: true, roughness: 0.92 }),
    roof: new THREE.MeshStandardMaterial({ map: roof, vertexColors: true, roughness: 0.85 }),
    concrete: new THREE.MeshStandardMaterial({ map: concrete, vertexColors: true, roughness: 0.9 }),
    asphalt: new THREE.MeshStandardMaterial({ map: asphalt, vertexColors: true, roughness: 0.96 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.3 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.55 }),
    flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    foliage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }),
  };
  Object.values(mats).forEach(track);

  // ---------- chão ----------
  const groundGeo = track(new THREE.PlaneGeometry(1400, 1400, 1, 1));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = track(
    new THREE.MeshStandardMaterial({ map: dirt.map, bumpMap: dirt.bump, bumpScale: 0.6, roughness: 1, color: 0xffffff }),
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(FIELD.width / 2, 0, 700 - 0.14 * M); // começa no meio-fio
  ground.receiveShadow = true;
  ground.name = 'ground';
  root.add(ground);

  // decalque com o triângulo riscado e a linha (troca quando a regra muda o tamanho)
  const decalGeo = track(new THREE.PlaneGeometry(FIELD.width, FIELD.height));
  decalGeo.rotateX(-Math.PI / 2);
  let decalTex = fieldDecal(triSide);
  const decalMat = track(
    new THREE.MeshStandardMaterial({ map: decalTex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  const decal = new THREE.Mesh(decalGeo, decalMat);
  decal.position.set(FIELD.width / 2, 0.05, FIELD.height / 2);
  decal.receiveShadow = true;
  decal.renderOrder = -1;
  root.add(decal);

  const batch = new Batch();

  // ---------- meio-fio, rua, calçada oposta ----------
  const curbH = 0.16 * M;
  const curbW = 0.14 * M;
  // meio-fio caiado (cal branca gasta), em segmentos levemente desalinhados
  for (let x = -700; x < 760; x += 0.9 * M) {
    const tilt = (r() - 0.5) * 0.02;
    const g = box(0.9 * M - 0.6, curbH, curbW, M);
    g.rotateZ(tilt);
    batch.add('concrete', place(g, x + 0.45 * M, curbH / 2 - 2, -curbW / 2 - 0.2), r() < 0.7 ? '#e9e6de' : '#bdb8ad');
  }
  const streetW = 6.2 * M;
  const asph = box(1500, 4, streetW, 2 * M);
  batch.add('asphalt', place(asph, FIELD.width / 2, -2, -curbW - streetW / 2), '#ffffff');
  // sarjeta de cimento junto ao meio-fio
  batch.add('concrete', place(box(1500, 1, 0.3 * M, M), FIELD.width / 2, 0.3, -curbW - 0.15 * M), '#9f9b92');
  // calçada do outro lado (cimento queimado e ladrilho hidráulico)
  const farCurbZ = -curbW - streetW;
  for (let x = -700; x < 760; x += 0.9 * M) {
    batch.add('concrete', place(box(0.9 * M - 0.6, curbH, curbW, M), x + 0.45 * M, curbH / 2 - 2, farCurbZ - curbW / 2), '#d8d4ca');
  }
  const walkD = 1.9 * M;
  const walkZ = farCurbZ - curbW - walkD / 2;
  batch.add('concrete', place(box(1500, curbH, walkD, 0.6 * M), FIELD.width / 2, curbH / 2 - 2, walkZ), '#c9c2b4');
  const lotZ = farCurbZ - curbW - walkD; // alinhamento das casas

  // ---------- casas do outro lado da rua ----------
  const houseRow = (x0: number, w: number, seed: number) => {
    const hr = rng(seed);
    const color = FACADES[Math.floor(hr() * FACADES.length)];
    const twoFloors = hr() < 0.35;
    const setback = (1.6 + hr() * 1.6) * M; // recuo com garagem/quintal da frente
    const hh = (twoFloors ? 5.8 : 3.0) * M;
    const depth = 7 * M;
    const fz = lotZ - setback; // fachada
    // corpo da casa
    batch.add(twoFloors && hr() < 0.5 ? 'brick' : 'plaster', place(box(w - 0.4 * M, hh, depth, 1.2 * M), x0 + w / 2, hh / 2, fz - depth / 2), twoFloors ? '#d6d0c4' : color);
    if (twoFloors) {
      // laje com pingadeira e sacada
      batch.add('concrete', place(box(w - 0.2 * M, 0.18 * M, depth + 0.3 * M, M), x0 + w / 2, 2.9 * M, fz - depth / 2 + 0.15 * M), '#b8b2a6');
      batch.add('plaster', place(box(w * 0.5, 0.9 * M, 0.12 * M, M), x0 + w * 0.6, 3.4 * M, fz + 0.9 * M), color);
      batch.add('concrete', place(box(w * 0.5, 0.12 * M, 1 * M, M), x0 + w * 0.6, 2.95 * M, fz + 0.45 * M), '#b0aa9e');
    }
    // telhado de duas águas (telha cerâmica)
    const rw = w + 0.3 * M;
    const pitch = 0.42;
    const rd = depth + 0.8 * M;
    const half = rd / 2 / Math.cos(pitch);
    for (const s of [-1, 1]) {
      const g = box(rw, 0.08 * M, half, 1.2 * M);
      g.translate(0, 0, (s * half) / 2);
      g.rotateX(s * pitch);
      batch.add('roof', place(g, x0 + w / 2, hh + Math.tan(pitch) * (rd / 4) - 0.05 * M, fz - depth / 2), hr() < 0.3 ? '#8f7f72' : '#ffffff');
    }
    // empenas (triângulos sob o telhado)
    const gable = new THREE.BufferGeometry();
    const gh = Math.tan(pitch) * (rd / 2);
    const tri = new Float32Array([-depth / 2, 0, 0, depth / 2, 0, 0, 0, gh, 0]);
    gable.setAttribute('position', new THREE.BufferAttribute(tri, 3));
    gable.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 3, 0, 1.5, 1]), 2));
    gable.computeVertexNormals();
    for (const sx of [0.2, w - 0.2 * M]) {
      const g = gable.clone();
      g.rotateY(Math.PI / 2);
      batch.add('plaster', place(g, x0 + sx, hh, fz - depth / 2), color);
    }
    gable.dispose();
    // janelas (vidro escuro + moldura + grade)
    const winY = (twoFloors ? 4.4 : 1.6) * M;
    const nW = Math.max(1, Math.floor(w / (3 * M)));
    for (let i = 0; i < nW; i++) {
      const wx = x0 + ((i + 0.5) / nW) * w + (hr() - 0.5) * 0.4 * M;
      batch.add('glass', place(box(1.2 * M, 1.0 * M, 0.06 * M, M), wx, winY, fz + 0.02 * M), '#2d3236');
      batch.add('flat', place(box(1.34 * M, 0.08 * M, 0.16 * M, M), wx, winY - 0.54 * M, fz + 0.06 * M), '#d9d5cc'); // peitoril
      for (let b = 0; b < 6; b++) {
        batch.add('metal', place(box(0.025 * M, 1.0 * M, 0.025 * M, M), wx - 0.5 * M + b * 0.2 * M, winY, fz + 0.1 * M), '#3c3f3e');
      }
    }
    // muro da frente com portão de ferro (grade + chapa)
    const wallH = (1.4 + hr() * 0.6) * M;
    const gateW = 2.6 * M;
    const gateX = x0 + w * (0.25 + hr() * 0.4);
    const wallColor = hr() < 0.4 ? '#d9d3c6' : color;
    const segL = gateX - gateW / 2 - x0;
    const segR = x0 + w - (gateX + gateW / 2);
    if (segL > 1) batch.add('plaster', place(box(segL, wallH, 0.15 * M, M), x0 + segL / 2, wallH / 2, lotZ - 0.08 * M), wallColor);
    if (segR > 1) batch.add('plaster', place(box(segR, wallH, 0.15 * M, M), x0 + w - segR / 2, wallH / 2, lotZ - 0.08 * M), wallColor);
    const gateColor = ['#3d4a44', '#5a3a2e', '#2f3b4a', '#6b6b63'][Math.floor(hr() * 4)];
    batch.add('metal', place(box(gateW, wallH * 0.45, 0.04 * M, M), gateX, wallH * 0.225, lotZ - 0.08 * M), gateColor);
    for (let b = 0; b <= 20; b++) {
      batch.add('metal', place(box(0.03 * M, wallH * 0.6, 0.03 * M, M), gateX - gateW / 2 + (b / 20) * gateW, wallH * 0.7, lotZ - 0.08 * M), gateColor);
    }
    batch.add('metal', place(box(gateW, 0.05 * M, 0.05 * M, M), gateX, wallH, lotZ - 0.08 * M), gateColor);
    // chapim (topo do muro) e mancha de umidade no pé
    batch.add('concrete', place(box(w, 0.06 * M, 0.22 * M, M), x0 + w / 2, wallH + 0.03 * M, lotZ - 0.08 * M), '#bdb7ab');
  };
  let hx = -560;
  let seed = 3;
  while (hx < 640) {
    const w = (7 + r() * 4) * M * 0.75;
    houseRow(hx, w, seed++);
    hx += w;
  }

  // ---------- muros do terreno ----------
  const lotWallH = 1.9 * M;
  // esquerda: tijolo baiano sem reboco; direita: reboco gasto; fundo: muro baixo
  batch.add('brick', place(box(0.15 * M, lotWallH, 820, 1.1 * M), -230, lotWallH / 2, 380), '#ffffff');
  batch.add('plaster', place(box(0.15 * M, lotWallH * 0.8, 820, 1.2 * M), 300, (lotWallH * 0.8) / 2, 380), '#b9b6aa');
  batch.add('plaster', place(box(540, lotWallH, 0.15 * M, 1.2 * M), 35, lotWallH / 2, 780), '#a9a294');
  // colunas do muro
  for (let z = -10; z < 790; z += 2.6 * M) {
    batch.add('concrete', place(box(0.2 * M, lotWallH + 6, 0.2 * M, M), -230, (lotWallH + 6) / 2, z), '#bfb9ad');
  }

  // ---------- postes e fiação ----------
  const poles: THREE.Vector3[] = [];
  const pole = (x: number, z: number) => {
    const h = 8.5 * M;
    const g = new THREE.CylinderGeometry(0.11 * M, 0.17 * M, h, 8);
    batch.add('concrete', place(g, x, h / 2, z), '#a8a59d');
    // cruzeta
    batch.add('flat', place(box(1.8 * M, 0.1 * M, 0.1 * M, M), x, h - 0.4 * M, z), '#5b544a');
    poles.push(new THREE.Vector3(x, h - 0.35 * M, z));
  };
  pole(-170, -curbW - 0.4 * M);
  pole(-170 + 30 * M * 0.33, lotZ + 0.4 * M);
  pole(560, -curbW - 0.4 * M);

  // ---------- árvore (oiti/sibipiruna estilizada) e mato ----------
  const tree = (x: number, z: number, s: number) => {
    const th = 2.6 * M * s;
    batch.add('flat', place(new THREE.CylinderGeometry(0.12 * M * s, 0.2 * M * s, th, 7), x, th / 2, z), '#4c4036');
    const tr = rng(Math.round(x * 13 + z));
    for (let i = 0; i < 9; i++) {
      const g = new THREE.IcosahedronGeometry((1.1 + tr() * 0.8) * M * s, 1);
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) {
        pos.setXYZ(k, pos.getX(k) * (0.85 + tr() * 0.3), pos.getY(k) * (0.7 + tr() * 0.2), pos.getZ(k) * (0.85 + tr() * 0.3));
      }
      g.computeVertexNormals();
      const a = (i / 9) * Math.PI * 2;
      const rad = (i === 0 ? 0 : 1.4) * M * s;
      const green = ['#3d5a32', '#4a6838', '#56703c', '#34502c'][Math.floor(tr() * 4)];
      batch.add('foliage', place(g, x + Math.cos(a) * rad, th + (0.6 + tr() * 1.2) * M * s, z + Math.sin(a) * rad), green);
    }
  };
  tree(-120, lotZ - 1.8 * M, 1.15);
  tree(470, lotZ - 2.6 * M, 1);
  tree(-170, 520, 0.9);

  batch.build(mats, root, q.shadows);

  // fios (linhas finas com catenária) — um único LineSegments
  {
    const pts: number[] = [];
    const sag = (a: THREE.Vector3, b: THREE.Vector3, off: number, drop: number) => {
      const N = 16;
      for (let i = 0; i < N; i++) {
        for (const t of [i / N, (i + 1) / N]) {
          pts.push(a.x + (b.x - a.x) * t + off, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * drop, a.z + (b.z - a.z) * t);
        }
      }
    };
    const far = (x: number) => new THREE.Vector3(x, 8.1 * M, lotZ + 0.4 * M);
    for (const off of [-50, 0, 50]) {
      sag(poles[0], poles[2], off, 0.5 * M);
      sag(new THREE.Vector3(-700, 8.1 * M, poles[0].z), poles[0], off, 0.5 * M);
      sag(poles[2], new THREE.Vector3(900, 8.1 * M, poles[2].z), off, 0.5 * M);
      sag(far(-700), poles[1], off, 0.45 * M);
      sag(poles[1], far(900), off, 0.45 * M);
    }
    sag(poles[0], poles[1], 0, 0.7 * M); // fio atravessando a rua
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const m = track(new THREE.LineBasicMaterial({ color: 0x1d1d1d, transparent: true, opacity: 0.8 }));
    root.add(new THREE.LineSegments(g, m));
  }

  // ---------- pedrinhas (instanciadas) ----------
  {
    const geo = track(new THREE.IcosahedronGeometry(1, 0));
    const mat = track(new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }));
    const n = q.pebbles;
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const col = new THREE.Color();
    const tri = FIELD.triangleCenter;
    for (let i = 0; i < n; i++) {
      // grãos pequenos e achatados dentro do campo; pedras maiores fora dele
      const inField = i < n * 0.55;
      let x: number;
      let z: number;
      let s: number;
      if (inField) {
        x = 2 + r() * (FIELD.width - 4);
        z = 2 + r() * (FIELD.height - 4);
        // deixa limpo o miolo do triângulo e a linha (não confunde com bolinha)
        if (Math.hypot(x - tri.x, z - tri.y) < 15 || Math.abs(z - FIELD.lineY) < 3) {
          x += x < 30 ? -14 : 14;
        }
        s = 0.18 + r() * 0.3;
      } else {
        const a = r() * Math.PI * 2;
        const d = 60 + r() * 220;
        x = FIELD.width / 2 + Math.cos(a) * d;
        z = Math.max(4, FIELD.height / 2 + Math.sin(a) * d * 1.4);
        s = 0.6 + r() * 2.2;
      }
      qt.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
      m4.compose(new THREE.Vector3(x, s * 0.25, z), qt, new THREE.Vector3(s, s * 0.55, s * (0.7 + r() * 0.5)));
      inst.setMatrixAt(i, m4);
      const v = 0.45 + r() * 0.35;
      inst.setColorAt(i, col.setRGB(v * 1.05, v * 0.95, v * 0.85));
    }
    inst.receiveShadow = true;
    inst.name = 'pebbles';
    root.add(inst);
  }

  // ---------- pedras do jogo (as mesmas da física) ----------
  {
    const mat = track(new THREE.MeshStandardMaterial({ color: 0x8a8274, roughness: 0.95, flatShading: true }));
    for (const rk of FIELD.rocks) {
      const g = track(new THREE.DodecahedronGeometry(rk.r * 1.05, 1));
      const pos = g.attributes.position as THREE.BufferAttribute;
      const pr = rng(Math.round(rk.x * 100 + rk.y));
      for (let k = 0; k < pos.count; k++) {
        const f = 0.85 + pr() * 0.25;
        pos.setXYZ(k, pos.getX(k) * f, pos.getY(k) * f * 0.75, pos.getZ(k) * f);
      }
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(rk.x, rk.r * 0.45, rk.y);
      mesh.castShadow = q.shadows;
      mesh.receiveShadow = true;
      mesh.name = 'rock';
      root.add(mesh);
    }
  }

  // ---------- capim (cartões cruzados instanciados, com alphaTest) ----------
  {
    const tex = track(grassTexture());
    const a = new THREE.PlaneGeometry(1, 1);
    a.translate(0, 0.5, 0);
    const b = a.clone().rotateY(Math.PI / 2);
    const geo = track(mergeGeometries([a, b])!);
    a.dispose();
    b.dispose();
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }));
    const n = q.grass;
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let x: number;
      let z: number;
      const zone = r();
      if (zone < 0.35) {
        // junto ao meio-fio (onde o mato sempre nasce)
        x = -150 + r() * 380;
        z = 2 + r() * 8;
        if (x > -4 && x < FIELD.width + 4) z = 1 + r() * 2;
      } else if (zone < 0.65) {
        // ao pé dos muros
        x = r() < 0.5 ? -225 + r() * 30 : 270 + r() * 28;
        z = r() * 760;
      } else {
        x = -200 + r() * 480;
        z = 130 + r() * 620;
        if (x > -20 && x < 80 && z < 140) z += 40;
      }
      const s = 6 + r() * 14;
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI);
      m4.compose(new THREE.Vector3(x, 0, z), qt, new THREE.Vector3(s * (0.8 + r() * 0.6), s, s));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, col.setRGB(0.8 + r() * 0.3, 0.85 + r() * 0.2, 0.75));
    }
    inst.name = 'grass';
    root.add(inst);
  }

  // ---------- céu e luz de fim de tarde ----------
  const sky = createSky();
  track(sky.geometry);
  track(sky.material as THREE.Material);
  root.add(sky);

  const hemi = new THREE.HemisphereLight(0xcdd6e0, 0x6b5440, 1.05);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd2a0, 2.6);
  // sol baixo à esquerda e um pouco atrás do jogador: luz rasante, sombras longas
  sun.position.set(FIELD.width / 2 - 420, 260, FIELD.height / 2 + 240);
  sun.target.position.set(FIELD.width / 2, 0, FIELD.height / 2 - 10);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const c = sun.shadow.camera;
    c.left = -100;
    c.right = 100;
    c.top = 100;
    c.bottom = -100;
    c.near = 100;
    c.far = 900;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.4;
    sun.shadow.radius = 3;
  }
  root.add(sun);
  root.add(sun.target);

  // mapa de reflexo para o vidro e o aço (gerado uma vez a partir do céu + chão)
  let envMap: THREE.Texture | null = null;
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const s2 = createSky();
    envScene.add(s2);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6e5a46 }));
    floor.position.y = -20;
    envScene.add(floor);
    // "casas" escuras no horizonte para o reflexo não parecer céu aberto
    const blk = new THREE.Mesh(new THREE.CylinderGeometry(3000, 3000, 500, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x8d8579, side: THREE.BackSide }));
    blk.position.y = 200;
    envScene.add(blk);
    envMap = pm.fromScene(envScene, 0.02, 1, 6000).texture;
    pm.dispose();
    s2.geometry.dispose();
    (s2.material as THREE.Material).dispose();
    floor.geometry.dispose();
    (floor.material as THREE.Material).dispose();
    blk.geometry.dispose();
    (blk.material as THREE.Material).dispose();
  } catch {
    envMap = null;
  }

  return {
    root,
    sun,
    envMap,
    setTriangleSide(side: number) {
      const old = decalTex;
      decalTex = fieldDecal(side);
      decalMat.map = decalTex;
      decalMat.needsUpdate = true;
      old.dispose();
    },
    dispose() {
      root.traverse((o) => {
        if (o instanceof THREE.Mesh && o.name.startsWith('env:')) o.geometry.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      decalTex.dispose();
      envMap?.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** Domo do céu de fim de tarde (gradiente; sem nuvens volumétricas). */
function createSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(5000, 24, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#7f9cb8') },
      mid: { value: new THREE.Color('#d9c3a8') },
      horizon: { value: new THREE.Color('#f0b47e') },
      sunDir: { value: new THREE.Vector3(-0.8, 0.28, 0.45).normalize() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.12, h));
        c = mix(c, top, smoothstep(0.1, 0.6, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0, 0.75, 0.45) * (pow(s, 64.0) * 0.8 + pow(s, 6.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'sky';
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}
