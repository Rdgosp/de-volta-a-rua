import * as THREE from 'three';
import { createSky, type Sky } from '../../../assets/shared/sky/sky';
import { createNeighborhood, type Neighborhood } from '../../../assets/shared/buildings/neighborhood';
import { createHumanCrowd, type HumanCrowd } from '../../../assets/shared/characters/human';
import { AdaptiveResolution, detectSoftwareGpu, resolveQuality, type QualityProfile } from '../../../assets/shared/render/quality';
import { createHandRig, DEFAULT_APPEARANCE, HandAnimator, lerpPose, POSES, SKIN_TONES, type HandRig } from '../../marbles/pov/hands';
import type { PlayerSettings } from '../../../core/contracts';
import type { KiteLook } from '../equipment/catalog';
import type { Vec3 } from '../physics/kitePhysics';
import { createKiteLine, createKiteMesh, type KiteLine, type KiteMesh } from './kiteMesh';

/**
 * Cena 3D da Pipa (metros). O jogador está numa laje (y ≈ 3 m), olhando para −Z, onde o vento leva
 * as pipas. Um único WebGLRenderer; tudo é descartado em dispose().
 */

export interface KiteFrame {
  dt: number;
  windX: number;
  flyers: {
    pos: Vec3;
    anchor: Vec3;
    heading: number;
    wobble: number;
    tension: number;
    shaken: number;
    visible: boolean;
    /** Linha arrebentada: ponto onde partiu (a linha cai frouxa até ele) e giro da pipa solta. */
    cut?: { breakAt: Vec3; spin: number; t: number } | null;
  }[];
  /** Linhas perto de cruzar: ponto mais próximo e quão perto (0 = longe, 1 = cruzando). */
  cross?: { at: Vec3; closeness: number } | null;
  pulling: boolean;
  /** −1…1: quanto a linha está entrando (+) ou saindo (−), para girar a lata. */
  reel: number;
  cameraEffects: PlayerSettings['cameraEffects'];
}

const ROOF = 3.0;
const EYE = ROOF + 1.32;

export class KiteScene3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly q: QualityProfile;
  private scene = new THREE.Scene();
  private sky: Sky;
  private hood: Neighborhood;
  private crowd: HumanCrowd;
  private nandoBody: HumanCrowd | null = null;
  private kites: KiteMesh[] = [];
  private lines: KiteLine[] = [];
  /** Pedaço de linha que fica preso na pipa cortada. */
  private loose: KiteLine[] = [];
  private crossMark: THREE.Sprite;
  private crossPulse = 0;
  private hand: HandRig;
  private lineHand: HandRig;
  private handAnim = new HandAnimator();
  private lineAnim = new HandAnimator();
  private can: THREE.Group;
  private canSpin = 0;
  private adaptive = new AdaptiveResolution(0.6, 1);
  private baseDpr: number;
  private lookAt = new THREE.Vector3(0, 12, -30);
  private shake = 0;
  private resizeObs: ResizeObserver;
  private bursts: { s: THREE.Sprite; life: number }[] = [];
  private burstTex: THREE.Texture;
  private disposables: { dispose(): void }[] = [];
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();

  constructor(
    private host: HTMLElement,
    settings: PlayerSettings,
    looks: KiteLook[],
    seed: number,
  ) {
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
    this.renderer.domElement.dataset.testid = 'kite-canvas';
    host.prepend(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.05, 900);
    this.camera.position.set(0, EYE, 0.35);
    this.scene.add(this.camera);
    this.scene.fog = new THREE.Fog('#cfe0ea', 90, 420);

    // luz de fim de tarde
    this.scene.add(new THREE.HemisphereLight('#dfeefc', '#8a7a62', 1.25));
    const sun = new THREE.DirectionalLight('#fff1d6', 1.9);
    sun.position.set(-40, 60, 30);
    this.scene.add(sun);

    this.sky = createSky({ seed, clouds: q.level === 'low' ? 6 : 12 });
    this.scene.add(this.sky.root);

    this.hood = createNeighborhood(q, buildLayout(seed, q));
    this.scene.add(this.hood.root);

    // crianças olhando o céu na rua e nas lajes (um só modelo instanciado)
    const kids = q.level === 'low' ? 5 : 9;
    this.crowd = createHumanCrowd('stand', kids);
    const spots: [number, number, number, number][] = [
      [-6, 0, -12, 0.2],
      [-4.6, 0, -12.6, -0.3],
      [5, 0, -13, 0.4],
      [14, ROOF, -2, -0.6],
      [-14, ROOF, -20, 0.9],
      [2, 0, -14.4, 0],
      [-20, 0, -13, 0.5],
      [22, 0, -12.5, -0.2],
      [-2, 0, -40, 0],
    ];
    for (let i = 0; i < kids; i++) {
      const [x, y, z, ry] = spots[i];
      this.crowd.set(i, { x, y, z, ry: Math.PI + ry, shirt: undefined });
    }
    this.scene.add(this.crowd.root);

    // pipas, rabiolas e linhas
    looks.forEach((lk, i) => {
      const k = createKiteMesh(lk, q.level === 'low' ? 8 : 16);
      this.kites.push(k);
      this.scene.add(k.root, ...k.extras);
      const ln = createKiteLine(i === 0 ? '#f6f2e8' : '#e9f2f2');
      this.lines.push(ln);
      this.scene.add(ln.root);
      const lo = createKiteLine(i === 0 ? '#f6f2e8' : '#e9f2f2', 10);
      lo.root.visible = false;
      this.loose.push(lo);
      this.scene.add(lo.root);
    });
    if (looks.length > 1) {
      // Nando na laje vizinha, braços para cima
      this.nandoBody = createHumanCrowd('arms-up', 1);
      this.nandoBody.set(0, { x: 9, y: ROOF, z: 0.6, ry: 0, shirt: '#1f8a8a', scale: 1.05 });
      this.scene.add(this.nandoBody.root);
    }

    // mãos: uma segura a lata, a outra a linha
    const app = { ...DEFAULT_APPEARANCE, handedness: settings.handedness ?? 'right', skin: SKIN_TONES[settings.skinTone ?? 2] ?? DEFAULT_APPEARANCE.skin };
    const segs = q.level === 'low' ? 8 : 12;
    // mão dominante fica na linha (lado do botão PUXAR); a outra segura a lata
    const other = app.handedness === 'right' ? 'left' : 'right';
    this.hand = createHandRig({ ...app, handedness: other }, { segments: segs });
    this.lineHand = createHandRig({ ...app, wrist: null }, { segments: segs });
    const side = app.handedness === 'left' ? -1 : 1;
    this.side = side;
    for (const [rig, s] of [
      [this.hand, -side],
      [this.lineHand, side],
    ] as [HandRig, number][]) {
      rig.root.scale.setScalar(0.01);
      rig.root.position.set(0.15 * s, -0.17, -0.34);
      rig.root.rotation.set(0.35, 0, -0.35 * s);
      this.camera.add(rig.root);
    }
    this.handAnim.go(POSES.cocked, 0.01);
    this.lineAnim.go(POSES.rest, 0.01);
    // lata (carretel de lata de leite) presa à mão da lata
    this.can = new THREE.Group();
    const canMat = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 0.6, roughness: 0.35 });
    const lineMat = new THREE.MeshStandardMaterial({ color: '#f2eee4', roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 18, 1, true), canMat);
    const wound = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.07, 18), lineMat);
    const rimG = new THREE.TorusGeometry(0.046, 0.004, 6, 18);
    const rimA = new THREE.Mesh(rimG, canMat);
    rimA.rotation.x = Math.PI / 2;
    rimA.position.y = 0.055;
    const rimB = rimA.clone();
    rimB.position.y = -0.055;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0495, 0.0495, 0.012, 18), new THREE.MeshStandardMaterial({ color: '#d93a2b' }));
    this.can.add(body, wound, rimA, rimB, stripe);
    this.can.rotation.z = Math.PI / 2;
    this.can.position.set(0.13 * side, -0.12, -0.42);
    this.camera.add(this.can);
    this.disposables.push(canMat, lineMat, body.geometry, wound.geometry, rimG, stripe.geometry, stripe.material as THREE.Material);

    // brilho de encontro (sprite)
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,230,1)');
    grd.addColorStop(0.4, 'rgba(255,220,120,0.7)');
    grd.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    this.burstTex = new THREE.CanvasTexture(c);

    // marca do cruzamento das linhas (anel amarelo que pulsa)
    const rc = document.createElement('canvas');
    rc.width = rc.height = 64;
    const rg = rc.getContext('2d')!;
    rg.strokeStyle = 'rgba(255,225,77,1)';
    rg.lineWidth = 7;
    rg.beginPath();
    rg.arc(32, 32, 24, 0, Math.PI * 2);
    rg.stroke();
    rg.fillStyle = 'rgba(255,240,170,0.9)';
    rg.beginPath();
    rg.arc(32, 32, 6, 0, Math.PI * 2);
    rg.fill();
    const ringTex = new THREE.CanvasTexture(rc);
    const ringMat = new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthTest: false, depthWrite: false });
    this.crossMark = new THREE.Sprite(ringMat);
    this.crossMark.visible = false;
    this.crossMark.renderOrder = 5;
    this.scene.add(this.crossMark);
    this.disposables.push(ringTex, ringMat);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
  }

  private resize(): void {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // retrato: abre um pouco o campo de visão para caber céu
    this.camera.fov = w < h ? 70 : 58;
    this.camera.updateProjectionMatrix();
    this.placeHeld();
  }

  private side = 1;
  private lineHandY = -0.17;
  /** Mãos e lata no canto de baixo, proporcionais à largura visível (retrato estreito ≠ paisagem). */
  private placeHeld(): void {
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const at = (z: number) => ({ hw: z * tan * this.camera.aspect, hh: z * tan });
    const s = this.side;
    const c = at(0.5);
    const k = Math.min(1, c.hw / 0.2); // encolhe em telas estreitas
    this.can.scale.setScalar(0.75 * k + 0.15);
    // lata do lado oposto ao botão PUXAR (que fica do lado da mão dominante) para não ficar escondida
    this.can.position.set(-c.hw * 0.55 * s, -c.hh * 0.62, -0.5);
    const hz = at(0.36);
    this.hand.root.position.set(-hz.hw * 0.62 * s, -hz.hh * 0.78, -0.36);
    this.lineHandY = -hz.hh * 0.8;
    this.lineHand.root.position.set(hz.hw * 0.55 * s, this.lineHandY, -0.36);
    for (const r of [this.hand.root, this.lineHand.root]) r.scale.setScalar(0.01 * (0.7 * k + 0.3));
  }

  /** Brilho rápido no ponto do encontro. */
  burst(at: Vec3, strong: boolean): void {
    const m = new THREE.SpriteMaterial({ map: this.burstTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m);
    s.position.set(at.x, at.y, at.z);
    s.scale.setScalar(strong ? 5 : 3);
    this.scene.add(s);
    this.bursts.push({ s, life: 0.5 });
    if (strong) this.shake = 0.25;
  }

  /** Projeta um ponto no mundo para a tela (0…1); z > 1 = atrás da câmera. */
  project(p: Vec3): { x: number; y: number; behind: boolean } {
    const v = this.tmpA.set(p.x, p.y, p.z).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, behind: v.z > 1 };
  }

  frame(f: KiteFrame): void {
    const dt = Math.min(0.1, f.dt);
    if (this.adaptive.sample(dt)) this.renderer.setPixelRatio(this.baseDpr * this.adaptive.scale);

    // câmera segue a própria pipa (com folga); efeitos reduzidos = mais suave, sem tremor
    const me = f.flyers[0];
    const target = this.tmpB.set(me.pos.x * 0.85, Math.max(EYE + 4, me.pos.y * 0.9), me.pos.z);
    // pipa do Nando cortada: a câmera acompanha a queda para dar para ver
    if (f.flyers[1]?.visible) target.lerp(this.tmpA.set(f.flyers[1].pos.x, f.flyers[1].pos.y, f.flyers[1].pos.z), f.flyers[1].cut ? 0.6 : 0.18);
    // inclinação limitada: mantém telhados/horizonte na parte de baixo sempre que a pipa cabe na tela
    {
      const dx = target.x, dy = target.y - EYE, dz = target.z - 0.35;
      const flat = Math.hypot(dx, dz) || 1;
      const elev = Math.atan2(dy, flat);
      const half = (this.camera.fov * Math.PI) / 360;
      const pitch = Math.max(elev - half * 0.6, Math.min(elev, half - 0.1));
      const dist = Math.hypot(flat, dy);
      target.set((dx / flat) * Math.cos(pitch) * dist, EYE + Math.sin(pitch) * dist, 0.35 + (dz / flat) * Math.cos(pitch) * dist);
    }
    const follow = f.cameraEffects === 'off' ? 1.5 : f.cameraEffects === 'reduced' ? 2.5 : 4;
    this.lookAt.lerp(target, 1 - Math.exp(-follow * dt));
    this.camera.position.set(0, EYE, 0.35);
    if (this.shake > 0 && f.cameraEffects === 'full') {
      this.shake = Math.max(0, this.shake - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.08;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.08;
    } else this.shake = 0;
    this.camera.lookAt(this.lookAt);

    // pipas e linhas
    this.camera.updateMatrixWorld();
    const handWorld = this.can.getWorldPosition(this.tmpA.clone());
    f.flyers.forEach((fl, i) => {
      const k = this.kites[i];
      const vis = fl.visible;
      k.root.visible = vis;
      k.extras.forEach((o) => (o.visible = vis));
      this.lines[i].root.visible = vis;
      this.loose[i].root.visible = vis && !!fl.cut;
      if (!vis) return;
      const p = new THREE.Vector3(fl.pos.x, fl.pos.y, fl.pos.z);
      const anchor = i === 0 ? handWorld : new THREE.Vector3(fl.anchor.x, fl.anchor.y, fl.anchor.z);
      k.setShaken(fl.shaken > 0 || fl.cut ? 1 : 0);
      if (fl.cut) {
        // pipa solta: tomba e gira; o resto da linha cai frouxo da mão até onde arrebentou
        const sp = fl.cut.spin;
        const toward = this.tmpB.set(p.x + Math.sin(sp) * 3, p.y - 2.5, p.z + Math.cos(sp) * 3);
        k.place(p, toward.clone(), fl.heading, 1);
        k.updateTail(dt, f.windX, this.camera);
        const brk = new THREE.Vector3(fl.cut.breakAt.x, fl.cut.breakAt.y, fl.cut.breakAt.z);
        const slack = Math.min(1, 0.35 + fl.cut.t * 0.5);
        this.lines[i].update(anchor, brk, 0, this.camera, slack);
        // pedacinho de linha pendurado na pipa, balançando
        const end = new THREE.Vector3(p.x - Math.sin(sp) * 1.2, p.y - 5, p.z + 2.2);
        this.loose[i].update(k.bridle, end, 0, this.camera, 0.4);
      } else {
        k.place(p, anchor, fl.heading, fl.wobble);
        k.updateTail(dt, f.windX, this.camera);
        this.lines[i].update(anchor, k.bridle, fl.tension, this.camera);
      }
    });

    // cruzamento: anel no ponto onde as linhas passam mais perto, as duas linhas acendem
    const cr = f.cross;
    const close = cr ? cr.closeness : 0;
    this.lines.forEach((l) => l.setHighlight(close));
    if (cr && close > 0.05) {
      this.crossPulse += dt * (4 + 8 * close);
      const d = this.camera.position.distanceTo(this.tmpA.set(cr.at.x, cr.at.y, cr.at.z));
      this.crossMark.position.set(cr.at.x, cr.at.y, cr.at.z);
      this.crossMark.scale.setScalar(d * (0.05 + 0.03 * close) * (1 + 0.15 * Math.sin(this.crossPulse)));
      (this.crossMark.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.25 + close);
      this.crossMark.visible = true;
    } else this.crossMark.visible = false;

    // mãos: puxar = a mão da linha desce e a lata gira; soltar = lata gira ao contrário
    this.lineAnim.hold(lerpPose(POSES.rest, POSES.cocked, f.pulling ? 1 : 0.2));
    const pullY = f.pulling ? -0.03 * (1 + Math.sin(performance.now() / 120)) : 0;
    this.lineHand.root.position.y = this.lineHandY + pullY;
    this.canSpin += f.reel * dt * 14;
    this.can.rotation.x = this.canSpin;
    this.hand.apply(this.handAnim.update(dt));
    this.lineHand.apply(this.lineAnim.update(dt));

    // brilhos
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      (b.s.material as THREE.SpriteMaterial).opacity = Math.max(0, b.life / 0.5);
      if (b.life <= 0) {
        this.scene.remove(b.s);
        (b.s.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
      }
    }

    this.sky.update(dt, f.windX, this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  get resolutionScale(): number {
    return this.adaptive.scale;
  }

  dispose(): void {
    this.resizeObs.disconnect();
    this.kites.forEach((k) => k.dispose());
    this.lines.forEach((l) => l.dispose());
    this.loose.forEach((l) => l.dispose());
    this.hand.dispose();
    this.lineHand.dispose();
    this.sky.dispose();
    this.hood.dispose();
    this.crowd.dispose();
    this.nandoBody?.dispose();
    this.bursts.forEach((b) => (b.s.material as THREE.Material).dispose());
    this.burstTex.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** Bairro visto da laje: rua à frente, casas dos dois lados, campinho ao fundo (onde o vento leva). */
function buildLayout(seed: number, q: QualityProfile): Parameters<typeof createNeighborhood>[1] {
  const lots: Parameters<typeof createNeighborhood>[1]['lots'] = [];
  // a laje do jogador e a do Nando (atrás da câmera / à direita)
  lots.push({ x: 0, z: 2.5, w: 8, d: 9, floors: 1, roof: 'slab', ry: Math.PI });
  lots.push({ x: 9.5, z: 2.5, w: 8, d: 9, floors: 1, roof: 'slab', ry: Math.PI });
  // casas do nosso lado da rua
  for (const x of [-18, -9.5, 19, 28]) lots.push({ x, z: 2.5, w: 8, d: 9, floors: x === 19 ? 2 : 1, roof: x === -9.5 ? 'slab' : 'tile', ry: Math.PI });
  // outro lado da rua (fachada para +Z)
  for (let i = 0; i < 7; i++) {
    const x = -27 + i * 9;
    lots.push({ x, z: -21, w: 8, d: 9, floors: i % 3 === 1 ? 2 : 1, roof: i % 2 ? 'slab' : 'tile' });
  }
  // quarteirões ao fundo, mais baixos e mais simples em qualidade baixa
  const far = q.backgroundDetail === 0 ? 4 : 8;
  for (let i = 0; i < far; i++) {
    lots.push({ x: -36 + i * 10, z: -78, w: 9, d: 10, floors: i % 4 === 0 ? 2 : 1, roof: i % 3 ? 'tile' : 'slab' });
  }
  return {
    seed,
    lots,
    roads: [{ x: 0, z: -11, w: 90, d: 7 }],
    walks: [
      { x: 0, z: -6.6, w: 90, d: 1.8 },
      { x: 0, z: -15.4, w: 90, d: 1.8 },
    ],
    field: { x: 0, z: -48, w: 26, d: 36 },
    trees: [
      { x: -15, z: -32, s: 1.2 },
      { x: 16, z: -36, s: 1.4 },
      { x: -22, z: -55, s: 1.1 },
      { x: 20, z: -60, s: 1.3 },
      { x: 6, z: -16.6, s: 0.8 },
    ],
    poles: [
      { x: -13, z: -15.9 },
      { x: 13, z: -15.9 },
    ],
  };
}
