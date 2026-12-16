import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityProfile } from '../render/quality';
import { asphaltTexture, concreteTexture, grassTexture, plasterTexture, roofTileTexture } from '../textures/textures';

/**
 * Bairro procedural em METROS (pipa e pula-mula). Casas térreas e sobrados, lajes com
 * caixa-d'água, telhados de barro, muros, postes, árvores e um campinho. Peças estáticas
 * são fundidas por material (poucas chamadas de desenho). Sem marcas nem letreiros.
 */

export interface Lot {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: 1 | 2;
  roof: 'tile' | 'slab';
  /** Rotação (rad) da fachada. */
  ry?: number;
}

export interface NeighborhoodOptions {
  seed: number;
  lots: Lot[];
  /** Ruas: retângulos de asfalto (x, z, w, d). */
  roads?: { x: number; z: number; w: number; d: number }[];
  /** Calçadas (concreto). */
  walks?: { x: number; z: number; w: number; d: number }[];
  /** Campinho de terra/grama com traves. */
  field?: { x: number; z: number; w: number; d: number };
  trees?: { x: number; z: number; s: number }[];
  poles?: { x: number; z: number }[];
  ground?: THREE.ColorRepresentation;
}

export interface Neighborhood {
  root: THREE.Group;
  dispose(): void;
}

const FACADES = ['#8fa39a', '#c98f78', '#9fb3bf', '#d9d3c6', '#7f8f6a', '#b9786b', '#a7a8a0', '#c7b79a', '#9a8fb0'];

class Batch {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  add(key: string, g: THREE.BufferGeometry, color: THREE.ColorRepresentation = 0xffffff) {
    const c = new THREE.Color(color);
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    const n = flat.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    if (!flat.attributes.uv) flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const list = this.parts.get(key) ?? [];
    list.push(flat);
    this.parts.set(key, list);
  }
  build(mats: Record<string, THREE.Material>, into: THREE.Group) {
    for (const [key, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mats[key]);
      m.name = `hood:${key}`;
      m.matrixAutoUpdate = false;
      m.receiveShadow = true;
      into.add(m);
    }
  }
}

function box(w: number, h: number, d: number, tex = 2): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, (uv.getX(i) * dims[f][0]) / tex, (uv.getY(i) * dims[f][1]) / tex);
  }
  return g;
}

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => {
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
};

/** Telhado de duas águas (prisma) com UV simples. */
function gable(w: number, d: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 - 0.3, 0);
  s.lineTo(0, h);
  s.lineTo(w / 2 + 0.3, 0);
  s.lineTo(-w / 2 - 0.3, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d + 0.6, bevelEnabled: false });
  g.translate(0, 0, -(d + 0.6) / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.5, uv.getY(i) / 1.5);
  return g;
}

export function createNeighborhood(q: QualityProfile, o: NeighborhoodOptions): Neighborhood {
  const root = new THREE.Group();
  root.name = 'neighborhood';
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(d: T) => (disposables.push(d), d);
  let seed = o.seed;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ts = Math.max(128, q.textureSize / 2);
  const wrap = (t: THREE.Texture) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return track(t);
  };
  const mats: Record<string, THREE.Material> = {
    plaster: new THREE.MeshStandardMaterial({ map: wrap(plasterTexture(ts)), vertexColors: true, roughness: 0.95 }),
    roof: new THREE.MeshStandardMaterial({ map: wrap(roofTileTexture(ts)), vertexColors: true, roughness: 0.85 }),
    concrete: new THREE.MeshStandardMaterial({ map: wrap(concreteTexture(ts)), vertexColors: true, roughness: 0.92 }),
    asphalt: new THREE.MeshStandardMaterial({ map: wrap(asphaltTexture(ts)), vertexColors: true, roughness: 0.97 }),
    grass: new THREE.MeshStandardMaterial({ map: wrap(grassTexture()), vertexColors: true, roughness: 1 }),
    flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2 }),
    foliage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
  };
  Object.values(mats).forEach(track);
  const b = new Batch();

  // chão
  const ground = new THREE.PlaneGeometry(900, 900);
  ground.rotateX(-Math.PI / 2);
  const uv = ground.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 150, uv.getY(i) * 150);
  b.add('grass', ground, o.ground ?? '#8a8f62');
  for (const r of o.roads ?? []) b.add('asphalt', at(box(r.w, 0.04, r.d, 4), r.x, 0.02, r.z), '#ffffff');
  for (const w of o.walks ?? []) b.add('concrete', at(box(w.w, 0.16, w.d, 2), w.x, 0.08, w.z), '#d8d4cb');
  if (o.field) {
    const f = o.field;
    b.add('flat', at(box(f.w, 0.03, f.d), f.x, 0.03, f.z), '#a9865c');
    b.add('grass', at(box(f.w * 0.7, 0.035, f.d * 0.6, 3), f.x, 0.035, f.z), '#7d9a55');
    for (const s of [-1, 1]) {
      const gz = f.z + (s * f.d) / 2 - s * 0.5;
      b.add('flat', at(new THREE.CylinderGeometry(0.06, 0.06, 2, 6), f.x - 2.5, 1, gz), '#f2f2ee');
      b.add('flat', at(new THREE.CylinderGeometry(0.06, 0.06, 2, 6), f.x + 2.5, 1, gz), '#f2f2ee');
      b.add('flat', at(box(5.1, 0.12, 0.12), f.x, 2, gz), '#f2f2ee');
    }
  }

  for (const l of o.lots) {
    const ry = l.ry ?? 0;
    const hgt = l.floors === 2 ? 5.8 : 3.0;
    const col = FACADES[Math.floor(rnd() * FACADES.length)];
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    // ponto local (lx, lz) → mundo
    const W = (lx: number, lz: number): [number, number] => [l.x + lx * cos + lz * sin, l.z - lx * sin + lz * cos];
    b.add('plaster', at(box(l.w, hgt, l.d), l.x, hgt / 2, l.z, ry), col);
    // janelas e porta na fachada (+z local)
    const nWin = Math.max(1, Math.floor(l.w / 3));
    for (let fl = 0; fl < l.floors; fl++) {
      for (let k = 0; k < nWin; k++) {
        const lx = -l.w / 2 + (l.w / nWin) * (k + 0.5);
        if (fl === 0 && k === 0) {
          const [x, z] = W(lx, l.d / 2 + 0.03);
          b.add('flat', at(box(0.95, 2.1, 0.06), x, 1.05, z, ry), '#6b4a33');
          continue;
        }
        const [x, z] = W(lx, l.d / 2 + 0.03);
        b.add('glass', at(box(1.1, 1.0, 0.06), x, 1.6 + fl * 2.8, z, ry), '#3d4e5a');
        b.add('flat', at(box(1.3, 0.1, 0.14), x, 1.05 + fl * 2.8, z, ry), '#e9e4da');
      }
    }
    if (l.roof === 'tile') {
      b.add('roof', at(gable(l.w, l.d, 1.4).rotateY(Math.PI / 2), l.x, hgt, l.z, ry), '#c8735a');
    } else {
      // laje: platibanda baixa + caixa-d'água azul
      b.add('concrete', at(box(l.w + 0.1, 0.35, l.d + 0.1), l.x, hgt + 0.17, l.z, ry), '#b9b3a8');
      const [tx, tz] = W(l.w * 0.25 * (rnd() > 0.5 ? 1 : -1), -l.d * 0.25);
      b.add('flat', at(new THREE.CylinderGeometry(0.65, 0.55, 1.0, 10), tx, hgt + 0.85, tz), '#3d77b0');
      b.add('flat', at(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 10), tx, hgt + 1.4, tz), '#2f5f8e');
      if (rnd() > 0.5) {
        // varal na laje
        const [vx, vz] = W(-l.w * 0.2, l.d * 0.2);
        b.add('flat', at(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 4), vx - 1.2, hgt + 0.8, vz), '#777');
        b.add('flat', at(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 4), vx + 1.2, hgt + 0.8, vz), '#777');
        b.add('flat', at(box(2.4, 0.02, 0.02), vx, hgt + 1.55, vz), '#999');
        b.add('flat', at(box(0.5, 0.6, 0.02), vx - 0.5, hgt + 1.2, vz), ['#d9534f', '#f0ad4e', '#5bc0de', '#ffffff'][Math.floor(rnd() * 4)]);
      }
    }
    // muro baixo na frente
    const [mx, mz] = W(0, l.d / 2 + 1.6);
    b.add('plaster', at(box(l.w, 1.1, 0.18), mx, 0.55, mz, ry), '#cfc6b8');
  }

  // árvores (tronco + copa icosaédrica)
  for (const t of o.trees ?? []) {
    const s = t.s;
    b.add('flat', at(new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 2.4 * s, 6), t.x, 1.2 * s, t.z), '#6a4b33');
    const c = new THREE.IcosahedronGeometry(1.7 * s, 0);
    c.scale(1, 0.85, 1);
    b.add('foliage', at(c, t.x, 3.1 * s, t.z), rnd() > 0.5 ? '#4f7a3a' : '#5d8a43');
    const c2 = new THREE.IcosahedronGeometry(1.2 * s, 0);
    b.add('foliage', at(c2, t.x + 0.6 * s, 3.8 * s, t.z - 0.3 * s), '#6a9a4d');
  }
  // postes de madeira (sem fiação densa — linha da pipa longe de fios é o certo)
  for (const p of o.poles ?? []) {
    b.add('flat', at(new THREE.CylinderGeometry(0.1, 0.13, 8, 6), p.x, 4, p.z), '#7a6a58');
    b.add('flat', at(box(1.4, 0.1, 0.1), p.x, 7.4, p.z), '#7a6a58');
  }
  b.build(mats, root);
  return {
    root,
    dispose() {
      root.traverse((ob) => {
        if ((ob as THREE.Mesh).isMesh) (ob as THREE.Mesh).geometry.dispose();
      });
      disposables.forEach((d) => d.dispose());
    },
  };
}
