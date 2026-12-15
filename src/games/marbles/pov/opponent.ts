import * as THREE from 'three';
import { createHandRig, type HandRig, POSES, HandAnimator } from './hands';

/**
 * Juninho — representação PROVISÓRIA e honesta: um manequim de massa agachado, sem rosto,
 * com proporções de criança real (cabeça ≈ 1/6 da altura, nada de cabeção de desenho).
 * Usa a mesma mão/animações do jogador. Será trocado por um personagem modelado/rigado
 * (ver docs/ASSET_REQUESTS.md, ficha "Juninho").
 */
export interface Opponent {
  root: THREE.Group;
  hand: HandRig;
  anim: HandAnimator;
  dispose(): void;
}

export function createOpponent(): Opponent {
  const root = new THREE.Group();
  root.name = 'juninho';
  const clay = new THREE.MeshStandardMaterial({ color: 0xa08a76, roughness: 0.88 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x8a3b32, roughness: 0.95 });
  const shorts = new THREE.MeshStandardMaterial({ color: 0x2f3e52, roughness: 0.95 });
  const geos: THREE.BufferGeometry[] = [];

  const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    const len = a.distanceTo(b);
    const geo = new THREE.CapsuleGeometry(r, Math.max(0.1, len - r), 4, 10);
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.castShadow = true;
    root.add(m);
    return m;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // agachado atrás da bolinha (frente local = -Z), pés no chão
  const hip = V(-3, 22, 36);
  const chest = V(-2, 46, 24);
  limb(hip, chest, 9, shirt).scale.set(1.15, 1, 0.8);
  const head = new THREE.Mesh(new THREE.SphereGeometry(7.6, 18, 14), clay);
  geos.push(head.geometry);
  head.position.set(-2, 62, 17);
  head.scale.set(0.92, 1.05, 1);
  head.castShadow = true;
  root.add(head);
  limb(V(-2, 50, 22), V(-2, 56, 19), 3.2, clay); // pescoço
  for (const s of [-1, 1]) {
    const knee = V(-3 + s * 8, 34, 16);
    const foot = V(-3 + s * 8, 3, 28);
    limb(V(-3 + s * 6, 20, 36), knee, 4.6, shorts);
    limb(knee, foot, 3.6, clay);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 12), shorts);
    geos.push(shoe.geometry);
    shoe.position.set(foot.x, 1.5, foot.z - 3);
    shoe.castShadow = true;
    root.add(shoe);
  }
  // braço esquerdo apoiado no joelho
  limb(V(-12, 46, 24), V(-13, 34, 14), 2.8, shirt);
  limb(V(-13, 34, 14), V(-6, 31, 10), 2.3, clay);
  // braço direito descendo até a mão que segura a bolinha
  limb(V(8, 46, 24), V(6, 22, 22), 2.9, shirt);
  limb(V(6, 22, 22), V(1, 3, 16), 2.3, clay);

  const hand = createHandRig({ skin: '#a08a76', sleeve: '#8a3b32', wrist: null, handedness: 'right' }, { forearmLength: 12 });
  hand.root.rotation.x = -0.15;
  root.add(hand.root);
  const anim = new HandAnimator();
  anim.go(POSES.rest, 0.01);

  return {
    root,
    hand,
    anim,
    dispose() {
      geos.forEach((g) => g.dispose());
      [clay, shirt, shorts].forEach((m) => m.dispose());
      hand.dispose();
    },
  };
}
