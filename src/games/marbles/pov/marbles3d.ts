import * as THREE from 'three';
import { LOOKS, type MarbleLook } from '../render/sprites';
import { swirlTexture, wearRoughnessTexture } from './textures';

/**
 * Bolinhas de gude 3D procedurais. Sem refração real (cara no celular): o vidro é uma casca
 * transparente com verniz (clearcoat) refletindo o céu; o "olho"/veio é geometria interna
 * (lâminas torcidas) ou textura em espiral. Os materiais e geometrias são compartilhados por
 * visual (`look`), então 20 bolinhas custam ~3 materiais por visual.
 */

export interface MarbleKit {
  make(look: string, radius: number): THREE.Group;
  dispose(): void;
}

const css = (c: string) => {
  // aceita '#rrggbb' e 'rgba(r,g,b,a)'
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return { color: new THREE.Color(c), alpha: 1 };
  const [r, g, b, a] = m[1].split(',').map((s) => parseFloat(s));
  return { color: new THREE.Color(r / 255, g / 255, b / 255), alpha: a ?? 1 };
};

interface LookAssets {
  shell: THREE.Material;
  inner: THREE.Material | null;
  innerGeo: THREE.BufferGeometry | null;
  innerScale: number;
}

/** Lâmina torcida (o "olho de gato"): um plano com vértices girados ao longo do eixo. */
function vaneGeometry(blades: number, twist: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let b = 0; b < blades; b++) {
    const g = new THREE.PlaneGeometry(1.5, 1.7, 1, 10);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // afina nas pontas (formato de folha) e torce em torno de Y
      const taper = Math.cos((y / 0.85) * (Math.PI / 2)) * 0.95 + 0.05;
      const a = (y / 1.7) * twist + (b / blades) * Math.PI;
      const xx = x * taper;
      pos.setXYZ(i, Math.cos(a) * xx, y, Math.sin(a) * xx);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  // junta sem utilitários extras (mesma estrutura de atributos)
  const merged = new THREE.BufferGeometry();
  const posArr: number[] = [];
  const nrmArr: number[] = [];
  const idx: number[] = [];
  let off = 0;
  for (const g of parts) {
    const p = g.attributes.position.array as Float32Array;
    const n = g.attributes.normal.array as Float32Array;
    posArr.push(...p);
    nrmArr.push(...n);
    const gi = g.index!.array;
    for (let i = 0; i < gi.length; i++) idx.push(gi[i] + off);
    off += p.length / 3;
    g.dispose();
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(nrmArr, 3));
  merged.setIndex(idx);
  return merged;
}

export function createMarbleKit(segments: number): MarbleKit {
  const sphere = new THREE.SphereGeometry(1, segments, Math.round(segments * 0.75));
  const core = new THREE.SphereGeometry(1, Math.max(12, segments - 8), Math.max(8, Math.round(segments * 0.5)));
  const wear = wearRoughnessTexture();
  const cache = new Map<string, LookAssets>();
  const disposables: { dispose(): void }[] = [sphere, core, wear];

  const build = (lookId: string): LookAssets => {
    const look: MarbleLook = LOOKS[lookId] ?? LOOKS.common;
    const edge = css(look.glass[1]);
    const center = css(look.glass[0]);
    const seed = [...lookId].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0;
    let out: LookAssets;
    switch (look.kind) {
      case 'steel': {
        const m = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: 1, roughness: 0.16, roughnessMap: wear });
        out = { shell: m, inner: null, innerGeo: null, innerScale: 0 };
        break;
      }
      case 'milky': {
        const tex = swirlTexture(look.vane, look.glass[0].startsWith('#') ? look.glass[0] : `#${center.color.getHexString()}`, seed);
        disposables.push(tex);
        const m = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.32, roughnessMap: wear, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.3 });
        out = { shell: m, inner: null, innerGeo: null, innerScale: 0 };
        break;
      }
      default: {
        // vidro: casca tingida semitransparente + núcleo colorido
        const shell = new THREE.MeshPhysicalMaterial({
          color: center.color.clone().lerp(edge.color, 0.35),
          transparent: true,
          opacity: 0.42,
          roughness: 0.04,
          roughnessMap: wear,
          metalness: 0,
          clearcoat: 1,
          clearcoatRoughness: 0.02,
          specularIntensity: 1,
          ior: 1.5,
          depthWrite: false,
        });
        const blades = look.kind === 'crystal' ? 4 : look.kind === 'cateye' ? 3 : 2;
        const geo = vaneGeometry(blades, look.kind === 'clear' ? Math.PI * 1.4 : Math.PI * 0.9);
        // cores das lâminas via atributos de cor por vértice (uma cor por lâmina)
        const colors: number[] = [];
        const perBlade = geo.attributes.position.count / blades;
        for (let b = 0; b < blades; b++) {
          const c = css(look.vane[b % look.vane.length]).color;
          for (let i = 0; i < perBlade; i++) colors.push(c.r, c.g, c.b);
        }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        disposables.push(geo);
        const inner = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide, emissive: edge.color, emissiveIntensity: 0.06 });
        out = { shell, inner, innerGeo: geo, innerScale: 0.72 };
        break;
      }
    }
    disposables.push(out.shell);
    if (out.inner) disposables.push(out.inner);
    return out;
  };

  // material do "corpo" visto através do vidro (dá cor e profundidade à bolinha)
  const tintCache = new Map<string, THREE.Material>();
  const tint = (lookId: string) => {
    let m = tintCache.get(lookId);
    if (!m) {
      const look = LOOKS[lookId] ?? LOOKS.common;
      const c = css(look.glass[1]).color;
      m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.BackSide });
      tintCache.set(lookId, m);
      disposables.push(m);
    }
    return m;
  };

  return {
    make(lookId, radius) {
      let a = cache.get(lookId);
      if (!a) {
        a = build(lookId);
        cache.set(lookId, a);
      }
      const g = new THREE.Group();
      g.name = `marble:${lookId}`;
      const spin = new THREE.Group(); // gira com o rolamento
      spin.name = 'spin';
      g.add(spin);
      if (a.inner && a.innerGeo) {
        const back = new THREE.Mesh(core, tint(lookId));
        back.scale.setScalar(radius * 0.97);
        back.renderOrder = 1;
        spin.add(back);
        const v = new THREE.Mesh(a.innerGeo, a.inner);
        v.scale.setScalar(radius * a.innerScale);
        v.renderOrder = 2;
        spin.add(v);
      }
      const s = new THREE.Mesh(sphere, a.shell);
      s.scale.setScalar(radius);
      s.renderOrder = 3;
      s.castShadow = true;
      spin.add(s);
      g.position.y = radius;
      // orientação inicial variada (cada bolinha parece única)
      spin.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      return g;
    },
    dispose() {
      for (const d of disposables) d.dispose();
      cache.clear();
      tintCache.clear();
    },
  };
}

/**
 * Rola visualmente uma bolinha a partir do deslocamento no plano (sem afetar a física):
 * eixo = cima × direção, ângulo = distância / raio.
 */
const tmpAxis = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
export function rollMarble(spin: THREE.Object3D, dx: number, dz: number, radius: number) {
  const d = Math.hypot(dx, dz);
  if (d < 1e-5) return;
  tmpAxis.set(dz / d, 0, -dx / d);
  tmpQ.setFromAxisAngle(tmpAxis, d / radius);
  spin.quaternion.premultiply(tmpQ);
}
