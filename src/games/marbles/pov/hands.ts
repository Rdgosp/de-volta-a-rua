import * as THREE from 'three';

/**
 * Sistema universal de mãos (viewmodel). Uma mão procedural articulada — palma, 5 dedos com
 * falanges, antebraço e manga — que serve para o jogador (primeira pessoa) e para o adversário.
 * Os mesmos "poses" e animações valem para qualquer mão: troca-se só a aparência
 * (tom de pele, roupa, acessório) e o lado (esquerda/direita).
 *
 * Quando existirem modelos GLB com esqueleto (ver docs/ASSET_REQUESTS.md), eles devem expor
 * os mesmos nomes de articulação (`wrist`, `thumb_0..2`, `index_0..2`, …) para reaproveitar os poses.
 *
 * Unidades: as do jogo (≈1,2 cm). Eixo local: frente = -Z, cima = +Y, direita = +X.
 */

export type Handedness = 'right' | 'left';

export interface HandAppearance {
  skin: string;
  sleeve: string;
  /** Acessório no pulso (pulseira de elástico, relógio de plástico…), ou null. */
  wrist: string | null;
  handedness: Handedness;
}

import { SKIN_TONES } from './skinTones';
export { SKIN_TONES };

export const DEFAULT_APPEARANCE: HandAppearance = { skin: SKIN_TONES[2], sleeve: '#43566b', wrist: '#b23a2e', handedness: 'right' };

/** Pose = curvatura (0 reto … 1 fechado) de cada dedo + parâmetros do polegar e do punho. */
export interface HandPose {
  curl: [number, number, number, number]; // indicador, médio, anelar, mínimo
  thumbCurl: number;
  /** Polegar armado para trás (0) ou estendido para frente (1). */
  thumbFlick: number;
  wristPitch: number;
  /** Altura extra da mão (afastar da câmera quando não é a vez). */
  lift: number;
  /** Quanto a mão some para baixo/fora da tela (0 visível … 1 escondida). */
  away: number;
}

export const POSES: Record<'rest' | 'cocked' | 'release' | 'away' | 'open', HandPose> = {
  // indicador dobrado segurando a bolinha, polegar atrás dela
  rest: { curl: [0.62, 0.85, 0.92, 0.95], thumbCurl: 0.35, thumbFlick: 0.35, wristPitch: 0.1, lift: 0, away: 0 },
  // polegar preso atrás do indicador, tensionado
  cocked: { curl: [0.72, 0.9, 0.95, 0.98], thumbCurl: 0.75, thumbFlick: 0, wristPitch: 0.16, lift: 0, away: 0 },
  // estalo: polegar dispara para frente
  release: { curl: [0.55, 0.8, 0.88, 0.92], thumbCurl: 0.05, thumbFlick: 1, wristPitch: 0.04, lift: 0.3, away: 0 },
  open: { curl: [0.2, 0.25, 0.3, 0.35], thumbCurl: 0.1, thumbFlick: 0.6, wristPitch: -0.05, lift: 1.5, away: 0 },
  away: { curl: [0.3, 0.35, 0.4, 0.45], thumbCurl: 0.2, thumbFlick: 0.5, wristPitch: -0.2, lift: 0, away: 1 },
};

export function lerpPose(a: HandPose, b: HandPose, t: number): HandPose {
  const l = (x: number, y: number) => x + (y - x) * t;
  return {
    curl: [l(a.curl[0], b.curl[0]), l(a.curl[1], b.curl[1]), l(a.curl[2], b.curl[2]), l(a.curl[3], b.curl[3])],
    thumbCurl: l(a.thumbCurl, b.thumbCurl),
    thumbFlick: l(a.thumbFlick, b.thumbFlick),
    wristPitch: l(a.wristPitch, b.wristPitch),
    lift: l(a.lift, b.lift),
    away: l(a.away, b.away),
  };
}

interface Finger {
  joints: THREE.Object3D[];
}

export interface HandRig {
  root: THREE.Group;
  /** Onde a bolinha fica apoiada (filho da mão, para a bolinha "na mão" antes do lançamento). */
  setAppearance(a: HandAppearance): void;
  apply(p: HandPose): void;
  dispose(): void;
}

/**
 * Monta a mão. `scale` 1 = mão de criança de ~10 anos (palma ≈ 6,5 cm).
 */
export function createHandRig(appearance: HandAppearance, opts: { segments?: number; forearmLength?: number } = {}): HandRig {
  const seg = opts.segments ?? 10;
  const root = new THREE.Group();
  root.name = 'hand-rig';
  const skin = new THREE.MeshStandardMaterial({ color: appearance.skin, roughness: 0.62, metalness: 0 });
  const nail = new THREE.MeshStandardMaterial({ color: 0xf0d8c8, roughness: 0.35 });
  const sleeve = new THREE.MeshStandardMaterial({ color: appearance.sleeve, roughness: 0.95 });
  const band = new THREE.MeshStandardMaterial({ color: appearance.wrist ?? '#000', roughness: 0.5 });
  const geos: THREE.BufferGeometry[] = [];
  const g = <T extends THREE.BufferGeometry>(x: T) => (geos.push(x), x);

  // mão inteira dentro de um grupo espelhável
  const side = new THREE.Group();
  side.name = 'side';
  root.add(side);
  const wrist = new THREE.Group();
  wrist.name = 'wrist';
  side.add(wrist);

  // antebraço: vai da mão para trás e para baixo, saindo da tela
  const fl = opts.forearmLength ?? 22;
  const forearm = new THREE.Mesh(g(new THREE.CapsuleGeometry(2.0, fl, 4, seg)), skin);
  forearm.rotation.x = Math.PI / 2;
  forearm.position.set(0, 0, fl / 2 + 1.5);
  forearm.scale.set(1.15, 1, 0.85);
  wrist.add(forearm);
  const sl = new THREE.Mesh(g(new THREE.CylinderGeometry(3.3, 3.6, fl * 0.55, seg, 1, true)), sleeve);
  sl.rotation.x = Math.PI / 2;
  sl.position.set(0, 0.2, fl * 0.95);
  sl.material.side = THREE.DoubleSide;
  wrist.add(sl);
  const bandMesh = new THREE.Mesh(g(new THREE.TorusGeometry(2.25, 0.35, 6, seg + 4)), band);
  bandMesh.position.set(0, 0, 3.2);
  bandMesh.scale.set(1.12, 0.9, 1);
  bandMesh.visible = !!appearance.wrist;
  wrist.add(bandMesh);

  // palma
  const palm = new THREE.Mesh(g(new THREE.SphereGeometry(1, seg + 2, seg)), skin);
  palm.scale.set(3.0, 1.35, 3.2);
  palm.position.set(0, 0, -1.6);
  wrist.add(palm);

  const fingers: Finger[] = [];
  const phal = g(new THREE.CapsuleGeometry(0.62, 1, 3, 8));
  const tip = g(new THREE.SphereGeometry(0.45, 8, 6));
  const fingerSpecs = [
    { x: -1.9, len: [1.9, 1.3, 1.0] },
    { x: -0.65, len: [2.1, 1.4, 1.05] },
    { x: 0.65, len: [2.0, 1.3, 1.0] },
    { x: 1.8, len: [1.55, 1.0, 0.85] },
  ];
  for (const spec of fingerSpecs) {
    const joints: THREE.Object3D[] = [];
    let parent: THREE.Object3D = palm;
    // as falanges são filhas da palma escalada: compensa a escala
    const base = new THREE.Group();
    base.position.set(spec.x / 3.0, 0.05, -4.3 / 3.2);
    base.scale.set(1 / 3.0, 1 / 1.35, 1 / 3.2);
    palm.add(base);
    parent = base;
    spec.len.forEach((len, i) => {
      const j = new THREE.Group();
      j.name = `finger_${i}`;
      if (i > 0) j.position.z = -spec.len[i - 1];
      parent.add(j);
      const m = new THREE.Mesh(phal, skin);
      m.scale.set(i === 0 ? 1.05 : 0.95 - i * 0.05, len / 2.24, i === 0 ? 1.0 : 0.95);
      m.rotation.x = Math.PI / 2;
      m.position.z = -len / 2;
      j.add(m);
      if (i === 2) {
        const n = new THREE.Mesh(tip, nail);
        n.scale.set(0.95, 0.4, 1);
        n.position.set(0, 0.4, -len + 0.15);
        j.add(n);
      }
      joints.push(j);
      parent = j;
    });
    fingers.push({ joints });
  }
  // polegar: sai da lateral interna da palma, apontando para frente/dentro
  const thumbBase = new THREE.Group();
  thumbBase.name = 'thumb_0';
  thumbBase.position.set(-2.6, -0.4, -0.2);
  thumbBase.rotation.set(0, 0.55, 0.5);
  wrist.add(thumbBase);
  const thumbJoints: THREE.Object3D[] = [thumbBase];
  {
    const m0 = new THREE.Mesh(phal, skin);
    m0.scale.set(1.25, 2.0 / 2.24, 1.15);
    m0.rotation.x = Math.PI / 2;
    m0.position.z = -1.0;
    thumbBase.add(m0);
    const j1 = new THREE.Group();
    j1.name = 'thumb_1';
    j1.position.z = -2.0;
    thumbBase.add(j1);
    const m1 = new THREE.Mesh(phal, skin);
    m1.scale.set(1.15, 1.6 / 2.24, 1.05);
    m1.rotation.x = Math.PI / 2;
    m1.position.z = -0.8;
    j1.add(m1);
    const j2 = new THREE.Group();
    j2.name = 'thumb_2';
    j2.position.z = -1.6;
    j1.add(j2);
    const m2 = new THREE.Mesh(phal, skin);
    m2.scale.set(1.05, 1.2 / 2.24, 0.95);
    m2.rotation.x = Math.PI / 2;
    m2.position.z = -0.6;
    j2.add(m2);
    const n = new THREE.Mesh(tip, nail);
    n.scale.set(1.1, 0.45, 1.1);
    n.position.set(0, 0.45, -1.0);
    j2.add(n);
    thumbJoints.push(j1, j2);
  }

  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });

  const setHand = (h: Handedness) => {
    side.scale.x = h === 'left' ? -1 : 1;
  };
  setHand(appearance.handedness);

  return {
    root,
    setAppearance(a) {
      skin.color.set(a.skin);
      sleeve.color.set(a.sleeve);
      bandMesh.visible = !!a.wrist;
      if (a.wrist) band.color.set(a.wrist);
      setHand(a.handedness);
    },
    apply(p) {
      fingers.forEach((f, i) => {
        const c = p.curl[i];
        // base dobra menos que as pontas; dedo levemente aberto em leque
        f.joints[0].rotation.set(-c * 1.35, (i - 1.5) * -0.06 * (1 - c), 0);
        f.joints[1].rotation.x = -c * 1.6;
        f.joints[2].rotation.x = -c * 1.1;
      });
      // polegar: flick gira na base em torno de Y (para dentro/para frente) e estende as falanges
      thumbJoints[0].rotation.set(-0.15 - p.thumbCurl * 0.5, 0.25 + (1 - p.thumbFlick) * 0.75, 0.5 - p.thumbFlick * 0.25);
      thumbJoints[1].rotation.x = -p.thumbCurl * 0.9;
      thumbJoints[2].rotation.x = -p.thumbCurl * 0.8;
      wrist.rotation.x = p.wristPitch;
      wrist.position.y = p.lift;
      // "away": desce e recua (sai de quadro) sem mexer na bolinha
      side.position.set(0, -p.away * 14, p.away * 18);
    },
    dispose() {
      geos.forEach((x) => x.dispose());
      [skin, nail, sleeve, band].forEach((m) => m.dispose());
    },
  };
}

/** Converte o ângulo de lançamento do jogo em rotação Y do equipamento (frente local = -Z). */
export const yawForLaunchAngle = (angle: number) => -angle - Math.PI / 2;

/**
 * Animador de mão: sequência simples de poses com tempo. A animação acompanha o lançamento,
 * mas o lançamento físico já aconteceu (o estalo é só visual).
 */
export class HandAnimator {
  private from: HandPose = POSES.rest;
  private to: HandPose = POSES.rest;
  private t = 1;
  private dur = 0.2;
  private queue: { pose: HandPose; dur: number }[] = [];
  current: HandPose = POSES.rest;

  go(pose: HandPose, dur: number) {
    this.queue = [];
    this.start(pose, dur);
    return this;
  }
  private start(pose: HandPose, dur: number) {
    this.from = this.current;
    this.to = pose;
    this.t = 0;
    this.dur = Math.max(1e-3, dur);
  }
  then(pose: HandPose, dur: number) {
    this.queue.push({ pose, dur });
    return this;
  }
  /** Pose contínua controlada pelo dedo (força), sem fila. */
  hold(pose: HandPose) {
    this.queue = [];
    this.t = 1;
    this.to = pose;
    this.current = pose;
  }
  update(dt: number): HandPose {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur);
      const e = this.t < 0.5 ? 2 * this.t * this.t : 1 - Math.pow(-2 * this.t + 2, 2) / 2;
      this.current = lerpPose(this.from, this.to, e);
    } else if (this.queue.length) {
      const n = this.queue.shift()!;
      this.start(n.pose, n.dur);
    }
    return this.current;
  }
}
