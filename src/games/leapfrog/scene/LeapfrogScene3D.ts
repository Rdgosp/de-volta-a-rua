import * as THREE from 'three';
import { createSky, type Sky } from '../../../assets/shared/sky/sky';
import { createNeighborhood, type Neighborhood } from '../../../assets/shared/buildings/neighborhood';
import { createHumanCrowd, type HumanCrowd } from '../../../assets/shared/characters/human';
import { AdaptiveResolution, detectSoftwareGpu, resolveQuality, type QualityProfile } from '../../../assets/shared/render/quality';
import type { PlayerSettings } from '../../../core/contracts';
import { mulberry } from '../../kite/physics/rng';
import type { Course, JumpPhase } from '../physics/jump';

/**
 * Cena 3D da Pula-mula (metros). A rua corre para −Z: a coordenada física `s` (para a frente)
 * vira z = −s; `x` (lateral) é o próprio x. Um único WebGLRenderer; tudo sai em dispose().
 *
 * A cena só DESENHA o estado do pulo (posição, fase): nunca mexe na física.
 */

export interface LeapfrogFrame {
  dt: number;
  who: 'human' | 'bot';
  phase: JumpPhase;
  s: number;
  x: number;
  y: number;
  speed: number;
  cameraEffects: PlayerSettings['cameraEffects'];
  /** 0…1: a mula pisca quando foi encostada. */
  touchedMules: Set<number>;
}

const EYE = 1.28;
/** Altura do topo do asfalto (o bairro compartilhado usa um bloco de 4 cm). */
const ROAD = 0.04;
const SHIRTS = ['#d9534f', '#3e7cb1', '#e0c341', '#4f9d69', '#8e5ea2', '#e57f3b', '#2f8f8f', '#c2577a'];
const SKINS = ['#f1c7a1', '#d9a273', '#b07a4f', '#8a5a3a', '#5e3d27'];
const HAIRS = ['#2a1d15', '#3b2a1a', '#121212', '#6b4a2b', '#a0743c'];

/** Câmera de lado no pulo: na beira da rua (as casas começam em x = 5), para ver se passou por cima. */
const SIDE_CAM_X = 2.9;

export class LeapfrogScene3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly q: QualityProfile;
  private scene = new THREE.Scene();
  private sky: Sky;
  private hood: Neighborhood;
  private mules: HumanCrowd;
  private crowd: HumanCrowd;
  private runner: HumanCrowd;
  private flyer: HumanCrowd;
  private courseGroup = new THREE.Group();
  private courseGeos: THREE.BufferGeometry[] = [];
  private mats: Record<string, THREE.Material>;
  private adaptive = new AdaptiveResolution(0.6, 1);
  private baseDpr: number;
  private resizeObs: ResizeObserver;
  private course: Course | null = null;
  private bob = 0;
  private dip = 0;
  private lastPhase: JumpPhase = 'ready';
  private look = new THREE.Vector3();
  private lookCur = new THREE.Vector3();
  private lastWho: 'human' | 'bot' = 'human';
  private camPos = new THREE.Vector3();
  /** 0 = primeira pessoa · 1 = câmera de lado (gira ~90° depois da decolagem). */
  private side = 0;
  private sidePos = new THREE.Vector3();
  private sideLook = new THREE.Vector3();
  private seed: number;

  constructor(
    private host: HTMLElement,
    settings: PlayerSettings,
    seed: number,
  ) {
    this.seed = seed;
    const hints = {
      memoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      cores: navigator.hardwareConcurrency,
      dpr: window.devicePixelRatio || 1,
      minSide: Math.min(window.innerWidth, window.innerHeight),
    };
    let q = resolveQuality(settings.quality, hints);
    this.renderer = new THREE.WebGLRenderer({ antialias: q.antialias, powerPreference: 'high-performance', alpha: false, stencil: false });
    if (detectSoftwareGpu(this.renderer.getContext())) q = resolveQuality('low', { ...hints, softwareGpu: true });
    this.q = q;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.baseDpr = Math.min(window.devicePixelRatio || 1, q.maxDpr);
    this.renderer.setPixelRatio(this.baseDpr);
    this.renderer.domElement.className = 'game-canvas pov-canvas';
    this.renderer.domElement.dataset.testid = 'leapfrog-canvas';
    host.prepend(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(66, 1, 0.05, 600);
    this.scene.add(this.camera);
    this.scene.fog = new THREE.Fog('#d8e4ea', 40, 230);
    this.scene.add(new THREE.HemisphereLight('#e4f0fc', '#8a7a62', 1.3));
    const sun = new THREE.DirectionalLight('#fff1d6', 1.8);
    sun.position.set(30, 50, 20);
    this.scene.add(sun);

    this.sky = createSky({ seed, clouds: q.level === 'low' ? 5 : 10 });
    this.scene.add(this.sky.root);
    this.hood = createNeighborhood(q, buildStreet(seed, q));
    this.scene.add(this.hood.root);

    this.mats = {
      chalk: new THREE.MeshBasicMaterial({ color: '#f7f4ea' }),
      zone: new THREE.MeshBasicMaterial({ color: '#f2e27a', transparent: true, opacity: 0.32, depthWrite: false }),
      cone: new THREE.MeshStandardMaterial({ color: '#f07b22', roughness: 0.6 }),
      stripe: new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.6 }),
      wood: new THREE.MeshStandardMaterial({ color: '#8a5b34', roughness: 0.85 }),
      gap: new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 1 }),
      water: new THREE.MeshStandardMaterial({ color: '#4b6670', roughness: 0.3 }),
    };
    this.scene.add(this.courseGroup);

    // a fila (até 20 mulas, um modelo instanciado) e a turma assistindo nas calçadas
    this.mules = createHumanCrowd('mula', 20);
    this.scene.add(this.mules.root);
    const fans = q.level === 'low' ? 4 : 8;
    this.crowd = createHumanCrowd('stand', fans);
    const rnd = mulberry(seed ^ 0x51ed);
    for (let i = 0; i < fans; i++) {
      const side = i % 2 ? 1 : -1;
      this.crowd.set(i, {
        x: side * (3.4 + rnd() * 0.8),
        z: -(1 + i * 1.3 + rnd()),
        ry: side > 0 ? Math.PI / 2 : -Math.PI / 2,
        shirt: SHIRTS[(i * 3) % SHIRTS.length],
        skin: SKINS[i % SKINS.length],
        hair: HAIRS[i % HAIRS.length],
      });
    }
    this.scene.add(this.crowd.root);
    // o Perninha (só aparece quando é a vez dele): de pé correndo, braços para cima no ar
    this.runner = createHumanCrowd('stand', 1);
    this.flyer = createHumanCrowd('arms-up', 1);
    this.runner.setCount(0);
    this.flyer.setCount(0);
    this.scene.add(this.runner.root, this.flyer.root);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
  }

  private resize(): void {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 74 : 60;
    this.camera.updateProjectionMatrix();
  }

  /** Monta a fila, o giz e os obstáculos de uma tentativa. */
  setCourse(course: Course): void {
    this.course = course;
    this.courseGroup.clear();
    this.courseGeos.forEach((g) => g.dispose());
    this.courseGeos = [];
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      this.courseGeos.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y + ROAD, z);
      m.rotation.y = ry;
      this.courseGroup.add(m);
      return m;
    };
    const flat = (w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

    // marca de giz de onde pular
    add(flat(1.6, 0.07), this.mats.chalk, 0, 0.012, 0);
    // quadrado desenhado (o que vale para a nota) + preenchimento suave
    const dz = course.drawnZone;
    const len = dz.to - dz.from;
    const cz = -(dz.from + dz.to) / 2;
    const w = dz.halfW * 2;
    add(flat(w, len), this.mats.zone, dz.x, 0.011, cz);
    const t = 0.06;
    add(flat(w + t, t), this.mats.chalk, dz.x, 0.013, -dz.from);
    add(flat(w + t, t), this.mats.chalk, dz.x, 0.013, -dz.to);
    add(flat(t, len), this.mats.chalk, dz.x - dz.halfW, 0.013, cz);
    add(flat(t, len), this.mats.chalk, dz.x + dz.halfW, 0.013, cz);
    // setinhas de giz na corrida
    for (let s = -2; s >= -8; s -= 3) add(flat(0.5, 0.05), this.mats.chalk, 0, 0.012, -s);

    for (const o of course.obstacles) {
      const oz = -(o.from + o.to) / 2;
      const ol = o.to - o.from;
      if (o.kind === 'gap') {
        // valeta: faixa escura rebaixada atravessando a rua, com um fio de água
        add(flat(7.2, ol), this.mats.gap, 0, 0.008, oz);
        add(flat(7.2, ol * 0.4), this.mats.water, 0, 0.012, oz);
      } else if (o.kind === 'cone') {
        const h = o.h || 0.45;
        add(new THREE.ConeGeometry(0.16, h, 14), this.mats.cone, o.x, h / 2, oz);
        add(new THREE.CylinderGeometry(0.075, 0.1, 0.06, 14), this.mats.stripe, o.x, h * 0.55, oz);
        add(new THREE.BoxGeometry(0.36, 0.03, 0.36), this.mats.cone, o.x, 0.015, oz);
      } else {
        const h = o.h || 0.4;
        add(new THREE.BoxGeometry(o.halfW * 2, 0.06, ol), this.mats.wood, o.x, h - 0.03, oz);
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.06, h - 0.06, ol * 0.8), this.mats.wood, o.x + sx * (o.halfW - 0.08), (h - 0.06) / 2, oz);
      }
    }

    // mulas: viradas para −Z (de costas para quem pula), com cores variadas
    const rnd = mulberry(this.seed + course.mules.length * 31);
    this.mules.setCount(course.mules.length);
    course.mules.forEach((m, i) => {
      this.mules.set(i, {
        x: (rnd() - 0.5) * 0.06,
        z: -m.s,
        ry: (rnd() - 0.5) * 0.08,
        scale: m.scale,
        shirt: SHIRTS[(i + 2) % SHIRTS.length],
        skin: SKINS[Math.floor(rnd() * SKINS.length)],
        hair: HAIRS[Math.floor(rnd() * HAIRS.length)],
      });
    });
    this.lastPhase = 'ready';
    this.dip = 0;
    this.side = 0;
  }

  frame(f: LeapfrogFrame): void {
    const dt = f.dt;
    const c = this.course;
    const fx = f.cameraEffects === 'full';
    if (f.phase === 'landed' && this.lastPhase === 'air') this.dip = fx ? 1 : 0.35;
    this.lastPhase = f.phase;
    this.dip = Math.max(0, this.dip - dt * 3.2);

    // Depois da decolagem a câmera sai da primeira pessoa e gira ~90° para o lado: de lado dá para
    // ver se o corpo passou POR CIMA da mula ou da placa (a altura fica clara) ou se bateu.
    const showSide = f.phase === 'air' || f.phase === 'landed' || (f.phase === 'failed' && this.side > 0);
    const swing = f.cameraEffects === 'off' ? 99 : 2.4;
    this.side = showSide ? Math.min(1, this.side + dt * swing) : 0;
    const k = this.side * this.side * (3 - 2 * this.side);

    if (f.who === 'human' && k > 0) {
      const zoneMid = c ? (c.drawnZone.from + c.drawnZone.to) / 2 : f.s + 2;
      // acompanha o corpo, mas sem correr atrás dele o tempo todo (fica entre ele e o pouso)
      const midS = f.s * 0.65 + Math.min(zoneMid, f.s + 3) * 0.35;
      const povPos = this.camPos.clone();
      const povLook = this.look.clone();
      this.sidePos.set(SIDE_CAM_X + f.x * 0.3, 1.45 + f.y * 0.35, -midS + 0.4);
      this.sideLook.set(f.x * 0.5, 0.65 + f.y * 0.5, -midS);
      this.camera.position.copy(povPos.lerp(this.sidePos, k));
      this.camera.lookAt(povLook.lerp(this.sideLook, k));
      this.runner.setCount(0);
      this.flyer.setCount(1);
      this.flyer.set(0, { x: f.x, y: f.y, z: -f.s, ry: 0, shirt: '#3e7cb1', skin: '#d9a273', hair: '#2a1d15', scale: 0.92 });
      if (f.phase === 'air' || f.phase === 'landed') {
        // mantém a primeira pessoa atualizada como ponto de partida do giro
        this.camPos.set(f.x, EYE + f.y, -f.s + 0.05);
        this.look.set(f.x * 0.6, 0.1, -(c ? Math.max(f.s + 2, zoneMid) : f.s + 2));
      }
    } else if (f.who === 'human') {
      this.runner.setCount(0);
      this.flyer.setCount(0);
      // primeira pessoa: balanço da corrida só com efeitos completos
      if (f.phase === 'run' && fx) this.bob += dt * f.speed * 2.3;
      const bobY = f.phase === 'run' && fx ? Math.abs(Math.sin(this.bob)) * 0.05 : 0;
      const bobX = f.phase === 'run' && fx ? Math.sin(this.bob) * 0.025 : 0;
      this.camPos.set(f.x + bobX, EYE + f.y + bobY - this.dip * 0.22, -f.s + 0.05);
      // olha um pouco para baixo para ver a fila e o quadrado; no ar, mira o pouso
      const aheadS = f.phase === 'air' && c ? Math.max(f.s + 2, (c.drawnZone.from + c.drawnZone.to) / 2) : f.s + 7;
      const lookY = f.phase === 'air' ? 0.1 : 0.45;
      this.look.set(f.x * 0.6, lookY, -aheadS);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.look);
    } else {
      // vez do Perninha: câmera por cima do ombro dele (funciona em pé e deitado), segue a corrida
      // e, no ar, mira o quadrado — assim dá para ver a fila e o pouso no celular em pé.
      const zoneMid = c ? (c.drawnZone.from + c.drawnZone.to) / 2 : 3;
      const followS = Math.min(f.s, zoneMid - 1.5);
      this.camPos.set(1.1, 2.35 + f.y * 0.4, -followS + 3.6);
      this.look.set(0, 0.55, -Math.max(followS + 4, f.phase === 'run' ? 0 : zoneMid));
      if (k > 0) {
        this.camPos.lerp(new THREE.Vector3(SIDE_CAM_X + f.x * 0.3, 1.45 + f.y * 0.35, -Math.min(f.s + 1, zoneMid) + 0.4), k);
        this.look.lerp(new THREE.Vector3(f.x * 0.5, 0.65 + f.y * 0.5, -Math.min(f.s + 1, zoneMid)), k);
      }
      this.camera.position.lerp(this.camPos, f.phase === 'ready' || this.lastWho !== 'bot' ? 1 : Math.min(1, dt * 8));
      this.lookCur.lerp(this.look, f.phase === 'ready' || this.lastWho !== 'bot' ? 1 : Math.min(1, dt * 5));
      this.camera.lookAt(this.lookCur);
      const inAir = f.phase === 'air';
      this.runner.setCount(inAir ? 0 : 1);
      this.flyer.setCount(inAir ? 1 : 0);
      const body = { x: f.x, y: f.y, z: -f.s, ry: 0, shirt: '#2f8f8f', skin: '#8a5a3a', hair: '#121212', scale: 0.92 };
      (inAir ? this.flyer : this.runner).set(0, body);
    }

    this.lastWho = f.who;
    this.sky.update(dt, 0.4, this.camera.position);
    if (this.adaptive.sample(dt)) this.renderer.setPixelRatio(this.baseDpr * this.adaptive.scale);
    this.renderer.render(this.scene, this.camera);
  }

  get resolutionScale(): number {
    return this.adaptive.scale;
  }

  dispose(): void {
    this.resizeObs.disconnect();
    this.courseGroup.clear();
    this.courseGeos.forEach((g) => g.dispose());
    Object.values(this.mats).forEach((m) => m.dispose());
    this.sky.dispose();
    this.hood.dispose();
    this.mules.dispose();
    this.crowd.dispose();
    this.runner.dispose();
    this.flyer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** Rua de bairro reta para −Z, casas dos dois lados, postes e árvores. */
function buildStreet(seed: number, q: QualityProfile): Parameters<typeof createNeighborhood>[1] {
  const lots: Parameters<typeof createNeighborhood>[1]['lots'] = [];
  const rnd = mulberry(seed ^ 0x9e37);
  const n = q.backgroundDetail === 0 ? 7 : 10;
  for (let i = 0; i < n; i++) {
    const z = 12 - i * 9;
    // lado esquerdo (fachada para +X) e direito (fachada para −X)
    lots.push({ x: -9, z, w: 8, d: 9, floors: rnd() < 0.3 ? 2 : 1, roof: rnd() < 0.5 ? 'slab' : 'tile', ry: Math.PI / 2 });
    lots.push({ x: 9, z: z - 4, w: 8, d: 9, floors: rnd() < 0.3 ? 2 : 1, roof: rnd() < 0.5 ? 'slab' : 'tile', ry: -Math.PI / 2 });
  }
  // fundo da rua: casas atravessadas fechando a vista
  lots.push({ x: -5, z: 12 - n * 9 - 6, w: 9, d: 8, floors: 2, roof: 'tile' });
  lots.push({ x: 5, z: 12 - n * 9 - 6, w: 9, d: 8, floors: 1, roof: 'slab' });
  const len = n * 9 + 10;
  const cz = 12 - len / 2 + 4;
  return {
    seed,
    lots,
    roads: [{ x: 0, z: cz, w: 7, d: len }],
    walks: [
      { x: -4.4, z: cz, w: 1.8, d: len },
      { x: 4.4, z: cz, w: 1.8, d: len },
    ],
    trees: [
      { x: -4.6, z: -14, s: 0.9 },
      { x: 4.6, z: -26, s: 1.1 },
      { x: -4.6, z: -40, s: 1 },
    ],
    poles: [
      { x: 4.9, z: -6 },
      { x: -4.9, z: -22 },
      { x: 4.9, z: -38 },
    ],
  };
}
