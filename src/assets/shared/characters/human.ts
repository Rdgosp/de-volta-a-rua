import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Modelo humano MODULAR e INSTANCIADO, compartilhado por todas as brincadeiras.
 * Um único conjunto de peças (pernas, tronco, braços, cabeça, cabelo) em poses fixas;
 * cada pessoa é só uma instância com cor de camisa, tom de pele e escala próprios.
 * 20 pessoas = 3 chamadas de desenho por pose (roupa, pele, cabelo).
 *
 * Escala 1 ≈ criança/adolescente de 1,45 m. Frente da pessoa = −Z.
 */
export type HumanPose = 'stand' | 'mula' | 'arms-up';

export const SKIN = ['#f1c9a5', '#d9a47c', '#b57a52', '#8d5a3b', '#5f3b28'];
export const SHIRTS = ['#d9534f', '#2f6fb0', '#f0ad4e', '#5a9e4b', '#ffffff', '#8e5ea2', '#e0c341', '#3a3a3a', '#e57f3b', '#46a6a1'];

interface Parts {
  cloth: THREE.BufferGeometry[];
  skin: THREE.BufferGeometry[];
  hair: THREE.BufferGeometry[];
}

const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 3, 8);
/** Segmento de cápsula entre dois pontos. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = cap(r, Math.max(0.01, d.length() - r * 2 * 0.2));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function buildPose(pose: HumanPose): Parts {
  const p: Parts = { cloth: [], skin: [], hair: [] };
  if (pose === 'mula') {
    // Curvado para frente, mãos nos joelhos, cabeça baixa (a "mula" da brincadeira).
    for (const s of [-1, 1]) {
      p.cloth.push(limb(V(0.1 * s, 0.62, 0.02), V(0.1 * s, 0.36, -0.06), 0.075)); // coxa (bermuda)
      p.skin.push(limb(V(0.1 * s, 0.36, -0.06), V(0.1 * s, 0.05, 0), 0.06)); // canela
      p.cloth.push(limb(V(0.1 * s, 0.03, -0.02), V(0.1 * s, 0.03, -0.14), 0.05)); // tênis
      p.skin.push(limb(V(0.17 * s, 0.74, -0.38), V(0.13 * s, 0.4, -0.12), 0.045)); // braço até o joelho
    }
    const torso = new THREE.BoxGeometry(0.34, 0.2, 0.46);
    torso.rotateX(0.18);
    torso.translate(0, 0.72, -0.18);
    p.cloth.push(torso);
    const hips = new THREE.BoxGeometry(0.32, 0.16, 0.2);
    hips.translate(0, 0.64, 0.02);
    p.cloth.push(hips);
    const head = new THREE.SphereGeometry(0.105, 10, 8);
    head.translate(0, 0.66, -0.5);
    p.skin.push(head);
    const hair = new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    hair.rotateX(-1.2);
    hair.translate(0, 0.68, -0.48);
    p.hair.push(hair);
    return p;
  }
  // Em pé (stand) ou com os braços para cima segurando a linha (arms-up).
  for (const s of [-1, 1]) {
    p.cloth.push(limb(V(0.09 * s, 0.68, 0), V(0.09 * s, 0.38, 0), 0.075));
    p.skin.push(limb(V(0.09 * s, 0.38, 0), V(0.09 * s, 0.06, 0), 0.058));
    p.cloth.push(limb(V(0.09 * s, 0.03, 0.02), V(0.09 * s, 0.03, -0.1), 0.05));
    if (pose === 'arms-up') {
      p.skin.push(limb(V(0.2 * s, 1.08, 0), V(0.16 * s, 1.32, -0.22), 0.045));
    } else p.skin.push(limb(V(0.21 * s, 1.08, 0), V(0.24 * s, 0.72, 0.02), 0.045));
    p.cloth.push(limb(V(0.2 * s, 1.1, 0), V(0.21 * s, 0.98, 0), 0.06)); // manga
  }
  const torso = new THREE.BoxGeometry(0.34, 0.46, 0.2);
  torso.translate(0, 0.92, 0);
  p.cloth.push(torso);
  const neck = new THREE.CylinderGeometry(0.045, 0.05, 0.08, 6);
  neck.translate(0, 1.18, 0);
  p.skin.push(neck);
  const head = new THREE.SphereGeometry(0.11, 10, 8);
  head.translate(0, 1.3, 0);
  p.skin.push(head);
  const hair = new THREE.SphereGeometry(0.117, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  hair.translate(0, 1.31, 0.01);
  p.hair.push(hair);
  return p;
}

const mergeAll = (gs: THREE.BufferGeometry[]) => {
  const flat = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of flat) {
    g.deleteAttribute('uv');
  }
  const m = mergeGeometries(flat, false)!;
  gs.forEach((g) => g.dispose());
  flat.forEach((g) => g.dispose());
  return m;
};

export interface HumanInstance {
  x: number;
  y?: number;
  z: number;
  ry?: number;
  scale?: number;
  /** Escala vertical extra (pessoas mais altas/baixas). */
  height?: number;
  shirt?: THREE.ColorRepresentation;
  skin?: THREE.ColorRepresentation;
  hair?: THREE.ColorRepresentation;
}

export interface HumanCrowd {
  root: THREE.Group;
  count: number;
  set(i: number, h: HumanInstance): void;
  setCount(n: number): void;
  dispose(): void;
}

/** Cria até `max` pessoas na mesma pose (instanciadas). */
export function createHumanCrowd(pose: HumanPose, max: number, castShadow = false): HumanCrowd {
  const parts = buildPose(pose);
  const geo = { cloth: mergeAll(parts.cloth), skin: mergeAll(parts.skin), hair: mergeAll(parts.hair) };
  const mats = {
    cloth: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
    hair: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
  };
  const root = new THREE.Group();
  root.name = `humans:${pose}`;
  const meshes = (Object.keys(geo) as (keyof typeof geo)[]).map((k) => {
    const m = new THREE.InstancedMesh(geo[k], mats[k], max);
    m.castShadow = castShadow;
    m.count = 0;
    m.frustumCulled = false;
    root.add(m);
    return [k, m] as const;
  });
  const byKey = Object.fromEntries(meshes) as unknown as Record<keyof typeof geo, THREE.InstancedMesh>;
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  const crowd: HumanCrowd = {
    root,
    count: 0,
    set(i, h) {
      const s = h.scale ?? 1;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.ry ?? 0);
      mtx.compose(new THREE.Vector3(h.x, h.y ?? 0, h.z), q, new THREE.Vector3(s, s * (h.height ?? 1), s));
      for (const m of Object.values(byKey)) m.setMatrixAt(i, mtx);
      byKey.cloth.setColorAt(i, c.set(h.shirt ?? SHIRTS[i % SHIRTS.length]));
      byKey.skin.setColorAt(i, c.set(h.skin ?? SKIN[(i * 3) % SKIN.length]));
      byKey.hair.setColorAt(i, c.set(h.hair ?? (i % 4 === 3 ? '#6b4a2b' : '#1f1a17')));
      for (const m of Object.values(byKey)) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
    setCount(n) {
      crowd.count = Math.min(n, max);
      for (const m of Object.values(byKey)) m.count = crowd.count;
    },
    dispose() {
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
      for (const m of Object.values(byKey)) m.dispose();
    },
  };
  return crowd;
}
