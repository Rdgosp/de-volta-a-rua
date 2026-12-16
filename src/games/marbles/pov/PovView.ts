import * as THREE from 'three';
import { DualSticks, type StickState } from '../../../core/input/DualSticks';
import type { MatchEvent } from '../gameplay/MatchController';
import type { Body, PhysicsWorld } from '../physics/world';
import type { AimVisual } from '../render/Renderer';
import { FIELD } from '../rules/field';
import type { MarblesView, ViewFrameState, ViewHost } from '../view/types';
import { createEnvironment, type Environment } from './environment';
import { createHandRig, DEFAULT_APPEARANCE, HandAnimator, lerpPose, POSES, SKIN_TONES, yawForLaunchAngle, type HandAppearance, type HandRig } from './hands';
import { createMarbleKit, rollMarble, type MarbleKit } from './marbles3d';
import { createOpponent, type Opponent } from './opponent';
import {
  aimFromGesture,
  angleTo,
  cameraHalfLife,
  crouchCamera,
  damp,
  dampAngle,
  dir3,
  observeCamera,
  opponentCamera,
  orbitFromSwipe,
  placeFromSwipe,
  verticalFov,
  wrapAngle,
  type CameraMode,
  type CameraTarget,
  type Vec3,
} from './povMath';
import { AdaptiveResolution, detectSoftwareGpu, resolveQuality, type QualityProfile } from './quality';
import { blobShadowTexture, dashTexture, puffTexture } from './textures';

/**
 * Visão em primeira pessoa (POV) da bolinha de gude, em Three.js.
 *
 * Só APRESENTAÇÃO: lê `world.bodies` a cada quadro e traduz gestos em intenções para o ViewHost.
 * A física continua 2D, determinística e idêntica à da vista de cima. Nada aqui muda corpos.
 *
 * Gestos (um dedo, sem joysticks):
 * - Deslizar para os lados fora da mão: muda de lugar na linha (se a regra permitir); senão gira a visão.
 *   Girar a visão NUNCA move a bolinha.
 * - Encostar na mão/bolinha e segurar: mirar. Para os lados = direção; puxar para baixo = força.
 *   Soltar lança; soltar com pouca força ou encostar um segundo dedo cancela.
 */

const ORBIT_LIMIT = 1.15; // rad para cada lado do triângulo
const FORWARD = -Math.PI / 2;

interface MarbleNode {
  g: THREE.Group;
  spin: THREE.Object3D;
  shadow: THREE.Mesh;
  x: number;
  y: number;
  look: string;
  r: number;
}

interface Puff {
  s: THREE.Sprite;
  life: number;
  max: number;
  vx: number;
  vy: number;
  vz: number;
  grow: number;
}

type InputMode = 'idle' | 'aim' | 'place' | 'orbit';


export function createPovView(host: HTMLElement, vh: ViewHost): MarblesView {
  return new PovView(host, vh);
}

export class PovView implements MarblesView {
  readonly kind = '3d' as const;
  debug = false;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private q: QualityProfile;
  private env: Environment;
  private kit: MarbleKit;
  private hand: HandRig;
  private handAnim = new HandAnimator();
  private opponent: Opponent;
  private adaptive = new AdaptiveResolution();
  private baseDpr = 1;
  private marbles = new Map<string, MarbleNode>();
  private shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private shadowMat: THREE.MeshBasicMaterial;
  private puffs: Puff[] = [];
  private puffTex: THREE.Texture;
  private trail: THREE.Mesh;
  private trailTex: THREE.Texture;
  private ghost: THREE.Mesh;
  private ghostDir: THREE.Mesh;
  private overlay: HTMLDivElement;
  private power: HTMLDivElement;
  private powerFill: HTMLElement;
  private ro: ResizeObserver | null = null;
  private lost = false;
  private destroyed = false;
  private size = { w: 1, h: 1 };

  // câmera
  private cam: CameraTarget | null = null;
  private viewYaw = FORWARD;
  private launchYaw = FORWARD;
  private launchFrom: CameraTarget | null = null;
  private shake = 0;
  private lastAim: AimVisual | null = null;
  private handSpot: { x: number; y: number; yaw: number } | null = null;
  private handAwayTimer = 0;

  // entrada
  private mode: InputMode = 'idle';
  private pointerId: number | null = null;
  private start = { x: 0, y: 0, yaw: FORWARD, shooterX: 0 };
  private aim: AimVisual | null = null;
  // v0.4: joysticks — esquerdo gira a mira, direito puxa (força) e lança ao soltar
  private sticks: DualSticks;
  private stickAim = false;
  private aimYaw = FORWARD;

  private tmpV = new THREE.Vector3();

  constructor(
    private host: HTMLElement,
    private vh: ViewHost,
  ) {
    const s = vh.settings;
    const probe = { dpr: window.devicePixelRatio || 1, minSide: Math.min(window.innerWidth, window.innerHeight) };
    const nav = navigator as Navigator & { deviceMemory?: number };
    // Primeiro cria o renderer com o perfil mais leve possível de antialias; o resto segue o perfil.
    const preQ = resolveQuality(s.quality, { ...probe, memoryGb: nav.deviceMemory, cores: navigator.hardwareConcurrency });
    this.renderer = new THREE.WebGLRenderer({ antialias: preQ.antialias, powerPreference: 'high-performance', alpha: false, stencil: false });
    const soft = detectSoftwareGpu(this.renderer.getContext());
    this.q = soft && s.quality === 'auto' ? resolveQuality('auto', { ...probe, softwareGpu: true }) : preQ;

    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = this.q.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.baseDpr = Math.min(window.devicePixelRatio || 1, this.q.maxDpr);
    r.setPixelRatio(this.baseDpr);
    const cv = r.domElement;
    cv.className = 'game-canvas pov-canvas';
    cv.setAttribute('data-testid', 'pov-canvas');
    host.appendChild(cv);

    this.camera = new THREE.PerspectiveCamera(60, 1, 1.2, 6500);
    this.scene.fog = new THREE.Fog(0xcbbfae, 1400, 6000);

    this.env = createEnvironment(this.q, r, vh.match.params.triangleSide);
    this.scene.add(this.env.root);
    if (this.env.envMap) this.scene.environment = this.env.envMap;

    this.kit = createMarbleKit(this.q.sphereSegments);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false, opacity: 0.75, color: 0x000000 });
    this.shadowMat.polygonOffset = true;
    this.shadowMat.polygonOffsetFactor = -2;

    this.hand = createHandRig(this.appearance(), { segments: this.q.level === 'low' ? 8 : 12 });
    this.scene.add(this.hand.root);
    this.handAnim.go(POSES.rest, 0.01);

    this.opponent = createOpponent();
    this.scene.add(this.opponent.root);

    // linha de mira curta no chão
    this.trailTex = dashTexture();
    this.trailTex.wrapT = THREE.RepeatWrapping;
    const trailGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ map: this.trailTex, transparent: true, depthWrite: false, opacity: 0.75, color: 0xfff4dc, fog: false }));
    this.trail.visible = false;
    this.trail.renderOrder = 3;
    this.scene.add(this.trail);
    this.ghost = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: 0.6, depthWrite: false, fog: false }),
    );
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.ghostDir = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    this.ghostDir.visible = false;
    this.scene.add(this.ghostDir);

    this.puffTex = puffTexture();
    for (let i = 0; i < 28; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, color: 0xb89a78, transparent: true, depthWrite: false, opacity: 0 }));
      sp.visible = false;
      this.scene.add(sp);
      this.puffs.push({ s: sp, life: 0, max: 1, vx: 0, vy: 0, vz: 0, grow: 1 });
    }

    // HUD mínimo da POV: só o indicador de força (aparece ao mirar)
    this.overlay = document.createElement('div');
    this.overlay.className = 'pov-overlay';
    this.power = document.createElement('div');
    this.power.className = 'pov-power';
    this.power.setAttribute('aria-hidden', 'true');
    this.powerFill = document.createElement('i');
    this.power.appendChild(this.powerFill);
    this.overlay.appendChild(this.power);
    host.appendChild(this.overlay);

    this.sticks = new DualSticks(host, {
      left: { label: 'DIREÇÃO', axis: 'x', hint: 'para os lados' },
      right: { label: 'FORÇA', axis: 'y', hint: 'puxe para baixo e solte' },
      ignore: 'button, .overlay, .hud-top, .coach-card',
      onPress: (side) => this.onStickPress(side),
      onRelease: (side, last) => this.onStickRelease(side, last),
    });

    this.bindInput();
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(host);
    } else window.addEventListener('resize', this.resize);

    const m = vh.match;
    if (m.shooter) this.viewYaw = this.defaultYaw(m.shooter);
  }

  private appearance(): HandAppearance {
    const s = this.vh.settings;
    return { ...DEFAULT_APPEARANCE, handedness: s.handedness ?? 'right', skin: SKIN_TONES[s.skinTone ?? 2] ?? DEFAULT_APPEARANCE.skin };
  }

  /** Para a bolinha olhar para o centro do triângulo. */
  private defaultYaw(s: { x: number; y: number }): number {
    return angleTo(s, FIELD.triangleCenter);
  }

  // ---------- contrato ----------

  layout(_hudTop: number, _hudBottom: number): void {
    this.resize();
  }

  setTriangleSide(side: number): void {
    this.env.setTriangleSide(side);
  }

  impact(x: number, y: number, intensity: number, kind: 'hit' | 'rock' | 'wall' | 'out'): void {
    const fx = this.vh.settings.cameraEffects;
    if (kind === 'hit' && fx === 'full' && !this.vh.settings.reducedEffects) this.shake = Math.min(1, this.shake + intensity * 0.5);
    if (kind === 'out') return;
    const n = kind === 'hit' ? 2 : 4;
    for (let i = 0; i < n; i++) this.spawnPuff(x, y, 0.6 + intensity * 0.8, kind === 'hit' ? 0.35 : 0.6);
  }

  launchDust(x: number, y: number, angle: number, power: number): void {
    const d = dir3(angle);
    for (let i = 0; i < 3 + Math.round(power * 4); i++) this.spawnPuff(x - d.x * 1.5, y - d.z * 1.5, 0.5 + power, 0.55, -d.x, -d.z);
  }

  scorePop(x: number, y: number, text: string, color?: string): void {
    const p = this.screenPoint(x, y);
    if (!p) return;
    const el = document.createElement('div');
    el.className = 'pov-pop';
    el.textContent = text;
    if (color) el.style.color = color;
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    this.overlay.appendChild(el);
    window.setTimeout(() => el.remove(), 1100);
  }

  onMatchEvent(e: MatchEvent): void {
    const m = this.vh.match;
    if (e.type === 'turn-start') {
      this.launchFrom = null;
      this.handSpot = null;
      const s = m.shooter;
      if (s) this.viewYaw = this.defaultYaw(s);
      this.handAnim.go(POSES.rest, 0.25);
      this.opponent.anim.go(POSES.rest, 0.2);
    } else if (e.type === 'launch') {
      const s = m.shooter;
      const yaw = this.lastAim?.angle ?? this.viewYaw;
      this.launchYaw = yaw;
      this.launchFrom = this.cam ? { eye: { ...this.cam.eye }, look: { ...this.cam.look } } : null;
      // O estalo é só visual: o lançamento físico já foi aplicado pelo MatchController.
      if (e.player === m.human.id) {
        if (s) this.handSpot = { x: s.x, y: s.y, yaw };
        this.handAnim.go(POSES.release, 0.05).then(POSES.open, 0.35);
        this.handAwayTimer = 0.9;
      } else {
        this.opponent.anim.go(POSES.release, 0.05).then(POSES.open, 0.35);
      }
    }
  }

  frame(world: PhysicsWorld, dt: number, aim: AimVisual | null, st: ViewFrameState): void {
    if (this.destroyed || this.lost) return;
    if (aim) this.lastAim = aim;
    this.stickFrame(dt);
    if (this.adaptive.sample(dt)) this.renderer.setPixelRatio(this.baseDpr * this.adaptive.scale);
    this.syncMarbles(world, dt);
    this.updateFigures(world, dt, aim);
    this.updateAimVisual(world, aim);
    this.updatePuffs(dt);
    this.updateCamera(world, dt, aim, st);
    this.renderer.render(this.scene, this.camera);
  }

  screenPoint(x: number, y: number): { x: number; y: number } | null {
    this.tmpV.set(x, 1, y).project(this.camera);
    if (this.tmpV.z > 1 || this.tmpV.z < -1) return null;
    return { x: ((this.tmpV.x + 1) / 2) * this.size.w, y: ((1 - this.tmpV.y) / 2) * this.size.h };
  }

  cancelInput(): void {
    if (this.pointerId !== null) {
      try {
        this.renderer.domElement.releasePointerCapture(this.pointerId);
      } catch {
        /* ignorado */
      }
    }
    this.pointerId = null;
    this.mode = 'idle';
    this.stickAim = false;
    this.sticks.reset();
    this.power.classList.remove('show');
    if (this.aim) {
      this.aim = null;
      this.vh.setAim(null);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelInput();
    this.sticks.destroy();
    this.ro?.disconnect();
    window.removeEventListener('resize', this.resize);
    for (const n of this.marbles.values()) n.g.removeFromParent();
    this.marbles.clear();
    this.kit.dispose();
    this.env.dispose();
    this.hand.dispose();
    this.opponent.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.map?.dispose();
    this.shadowMat.dispose();
    this.trail.geometry.dispose();
    (this.trail.material as THREE.Material).dispose();
    (this.ghostDir.material as THREE.Material).dispose();
    this.trailTex.dispose();
    this.ghost.geometry.dispose();
    (this.ghost.material as THREE.Material).dispose();
    for (const p of this.puffs) p.s.material.dispose();
    this.puffTex.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.overlay.remove();
  }

  // ---------- cena ----------

  private resize = (): void => {
    const w = Math.max(1, this.host.clientWidth || window.innerWidth);
    const h = Math.max(1, this.host.clientHeight || window.innerHeight);
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = verticalFov(w / h);
    this.camera.updateProjectionMatrix();
  };

  private syncMarbles(world: PhysicsWorld, _dt: number): void {
    const seen = new Set<string>();
    for (const b of world.bodies) {
      if (b.kind === 'rock') continue;
      seen.add(b.id);
      let n = this.marbles.get(b.id);
      if (!n || n.look !== b.look || n.r !== b.r) {
        if (n) n.g.removeFromParent();
        n = this.makeMarble(b);
        this.marbles.set(b.id, n);
      }
      n.g.visible = b.active;
      n.shadow.visible = b.active;
      if (!b.active) continue;
      const dx = b.x - n.x;
      const dz = b.y - n.y;
      if (dx !== 0 || dz !== 0) {
        // teleporte (recolocação na linha, novo rack) não gira; rolamento sim
        if (Math.hypot(dx, dz) < b.r * 4) rollMarble(n.spin, dx, dz, b.r);
        n.x = b.x;
        n.y = b.y;
      }
      n.g.position.set(b.x, b.r, b.y);
      n.shadow.position.set(b.x + 0.35 * b.r, 0.06, b.y + 0.2 * b.r);
    }
    for (const [id, n] of this.marbles) {
      if (!seen.has(id)) {
        n.g.removeFromParent();
        n.shadow.removeFromParent();
        this.marbles.delete(id);
      }
    }
  }

  private makeMarble(b: Body): MarbleNode {
    const g = this.kit.make(b.look, b.r);
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = this.q.shadows;
    });
    const spin = g.getObjectByName('spin') ?? g;
    // orientação inicial variada (o veio de cada bolinha aparece diferente)
    let h = 0;
    for (const c of b.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    spin.rotation.set((h % 628) / 100, ((h >> 8) % 628) / 100, ((h >> 16) % 628) / 100);
    this.scene.add(g);
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.set(b.r * 2.6, 1, b.r * 2.6);
    shadow.renderOrder = 1;
    this.scene.add(shadow);
    return { g, spin, shadow, x: b.x, y: b.y, look: b.look, r: b.r };
  }

  private updateFigures(world: PhysicsWorld, dt: number, aim: AimVisual | null): void {
    const m = this.vh.match;
    const s = m.shooter;
    const botTurn = m.current.kind === 'bot';
    const rolling = m.phase === 'rolling';

    // ----- mão do jogador -----
    let handVisible = false;
    if (!botTurn && s && s.active && m.phase === 'aiming') {
      handVisible = true;
      const yaw = this.aim?.angle ?? this.viewYaw;
      this.placeHand(this.hand.root, s.x, s.y, yaw);
      if ((this.mode === 'aim' || this.stickAim) && this.aim) this.handAnim.hold(lerpPose(POSES.rest, POSES.cocked, Math.min(1, this.aim.power * 1.2)));
    } else if (!botTurn && this.handSpot && (rolling || this.handAwayTimer > 0)) {
      handVisible = true;
      this.placeHand(this.hand.root, this.handSpot.x, this.handSpot.y, this.handSpot.yaw);
      this.handAwayTimer -= dt;
      if (this.handAwayTimer <= 0 && this.handAwayTimer > -dt * 1.5) this.handAnim.go(POSES.away, 0.5);
    }
    this.hand.root.visible = handVisible;
    if (handVisible) this.hand.apply(this.handAnim.update(dt));

    // ----- Juninho -----
    const o = this.opponent;
    if (botTurn && s) {
      const yaw = aim?.owner === 'bot' ? aim.angle : rolling ? this.launchYaw : this.defaultYaw(s);
      const d = dir3(yaw);
      if (!rolling) {
        o.root.position.set(s.x - d.x * 9, 0, s.y - d.z * 9);
        o.root.rotation.y = yawForLaunchAngle(yaw);
      }
      if (aim?.owner === 'bot') o.anim.hold(lerpPose(POSES.rest, POSES.cocked, aim.power));
    } else {
      // na vez do jogador, Juninho espera agachado do outro lado do triângulo, olhando para ele
      const wx = FIELD.triangleCenter.x + 30;
      const wy = FIELD.triangleCenter.y - 14;
      o.root.position.set(wx, 0, wy);
      o.root.rotation.y = yawForLaunchAngle(angleTo({ x: wx, y: wy }, FIELD.triangleCenter));
      void world;
    }
    o.hand.apply(o.anim.update(dt));
    // nunca deixar o boneco tapar a visão: perto demais da câmera, ele some
    const cam = this.camera.position;
    o.root.visible = Math.hypot(o.root.position.x - cam.x, o.root.position.z - cam.z) > 18;
  }

  /** Mão atrás da bolinha, nós dos dedos no chão, polegar armado atrás dela. */
  private placeHand(root: THREE.Object3D, x: number, y: number, yaw: number): void {
    const d = dir3(yaw);
    const side = this.appearance().handedness === 'left' ? -1 : 1;
    // direita da direção de tiro no plano (x,z)
    const rx = -d.z;
    const rz = d.x;
    root.position.set(x - d.x * 7.5 + rx * 1.2 * side, 2.4, y - d.z * 7.5 + rz * 1.2 * side);
    // apoiada de lado (dedo mínimo no chão), antebraço subindo em direção à câmera
    root.rotation.set(0, 0, 0);
    root.rotateY(yawForLaunchAngle(yaw));
    root.rotateZ(-0.5 * side);
    root.rotateX(-0.18);
  }

  private updateAimVisual(world: PhysicsWorld, aim: AimVisual | null): void {
    const show = !!aim && !aim.belowMin && !!aim.preview && aim.owner === 'human';
    this.trail.visible = show;
    this.ghost.visible = false;
    this.ghostDir.visible = false;
    if (!show || !aim || !aim.preview) return;
    const s = this.vh.match.shooter;
    if (!s) return;
    const end = aim.preview.hit ? aim.preview.hit.ghost : aim.preview.end;
    const len = Math.hypot(end.x - s.x, end.y - s.y);
    const start = s.r * 1.2;
    const L = Math.max(0.01, len - start);
    const d = dir3(aim.angle);
    this.trail.position.set(s.x + d.x * start, 0.12, s.y + d.z * start);
    this.trail.rotation.y = yawForLaunchAngle(aim.angle);
    this.trail.scale.set(0.55, 1, L);
    this.trailTex.repeat.set(1, L / 3.2);
    if (aim.preview.hit) {
      const g = aim.preview.hit.ghost;
      this.ghost.visible = true;
      this.ghost.position.set(g.x, 0.14, g.y);
      this.ghost.scale.setScalar(s.r);
      if (aim.preview.hit.kind === 'target') {
        const t = world.bodies.find((b) => b.id === aim.preview!.hit!.bodyId);
        if (t) {
          this.ghostDir.visible = true;
          this.ghostDir.position.set(t.x, 0.13, t.y);
          this.ghostDir.rotation.y = yawForLaunchAngle(aim.preview.hit.targetDir);
          this.ghostDir.scale.set(0.4, 1, 6);
        }
      }
    }
  }

  private spawnPuff(x: number, y: number, size: number, life: number, bx = 0, bz = 0): void {
    if (this.vh.settings.reducedEffects) size *= 0.6;
    const p = this.puffs.find((q) => q.life <= 0);
    if (!p) return;
    const a = Math.random() * Math.PI * 2;
    const sp = 1.5 + Math.random() * 2.5;
    p.life = p.max = life * (0.8 + Math.random() * 0.4);
    p.vx = Math.cos(a) * sp + bx * 6;
    p.vz = Math.sin(a) * sp + bz * 6;
    p.vy = 1.5 + Math.random() * 2;
    p.grow = size * 4;
    p.s.position.set(x, 0.8, y);
    p.s.scale.setScalar(size * 1.5);
    p.s.visible = true;
  }

  private updatePuffs(dt: number): void {
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        continue;
      }
      const k = p.life / p.max;
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt;
      p.s.position.z += p.vz * dt;
      p.vx *= 0.92;
      p.vz *= 0.92;
      const sc = p.s.scale.x + p.grow * dt;
      p.s.scale.setScalar(sc);
      p.s.material.opacity = 0.45 * k;
    }
  }

  private updateCamera(world: PhysicsWorld, dt: number, aim: AimVisual | null, st: ViewFrameState): void {
    const m = this.vh.match;
    const s = m.shooter;
    const fx = this.vh.settings.cameraEffects;
    const anchor = s && s.active ? s : this.handSpot ?? FIELD.triangleCenter;
    let mode: CameraMode;
    let target: CameraTarget;
    if (m.phase === 'rolling' || (m.phase === 'finished' && this.launchFrom)) {
      mode = 'observe';
      const from = this.launchFrom ?? crouchCamera(anchor, this.launchYaw, 'aim');
      // jogada do Juninho: observa de lado, para o boneco (atrás da bolinha dele) não tapar a visão
      const obsYaw = m.current.kind === 'bot' ? this.launchYaw + 0.6 : this.launchYaw;
      target = observeCamera(from, this.observeFocus(world), obsYaw, fx);
    } else if (m.current.kind === 'bot') {
      mode = 'opponent';
      const yaw = aim?.owner === 'bot' ? aim.angle : this.defaultYaw(anchor);
      target = opponentCamera(anchor, yaw, FIELD.triangleCenter);
    } else if ((this.mode === 'aim' || this.stickAim) && this.aim) {
      mode = 'aim';
      target = crouchCamera(anchor, this.aim.angle, 'aim');
    } else {
      mode = 'position';
      target = crouchCamera(anchor, this.viewYaw, 'position');
    }
    void st;
    if (!this.cam) this.cam = { eye: { ...target.eye }, look: { ...target.look } };
    const hl = cameraHalfLife(mode, fx);
    const dv = (c: Vec3, t: Vec3) => {
      c.x = damp(c.x, t.x, hl, dt);
      c.y = damp(c.y, t.y, hl, dt);
      c.z = damp(c.z, t.z, hl, dt);
    };
    dv(this.cam.eye, target.eye);
    dv(this.cam.look, target.look);
    const e = this.cam.eye;
    let ox = 0;
    let oy = 0;
    if (this.shake > 0.001) {
      ox = (Math.random() - 0.5) * this.shake * 0.8;
      oy = (Math.random() - 0.5) * this.shake * 0.5;
      this.shake = damp(this.shake, 0, 0.06, dt);
    }
    this.camera.position.set(e.x + ox, e.y + oy, e.z);
    this.camera.lookAt(this.cam.look.x, this.cam.look.y, this.cam.look.z);
  }

  /** Ponto de interesse depois do lançamento: entre a atiradora e o que estiver se mexendo. */
  private observeFocus(world: PhysicsWorld): { x: number; y: number } {
    let sx = 0;
    let sy = 0;
    let w = 0;
    for (const b of world.bodies) {
      if (!b.active || b.kind === 'rock') continue;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp < 0.5) continue;
      const k = Math.min(3, sp / 20) + (b.kind === 'shooter' ? 1 : 0);
      sx += b.x * k;
      sy += b.y * k;
      w += k;
    }
    const c = FIELD.triangleCenter;
    if (w === 0) return { x: c.x, y: c.y };
    const fx = sx / w;
    const fy = sy / w;
    const k = 0.55;
    return { x: c.x + (fx - c.x) * k, y: Math.max(FIELD.curbY + 6, c.y + (fy - c.y) * k) };
  }

  // ---------- joysticks (v0.4) ----------

  private onStickPress(side: 'left' | 'right'): void {
    this.vh.unlockAudio();
    if (this.pointerId !== null) this.cancelInput();
    // começa sempre de onde a visão está olhando
    const other = side === 'left' ? this.sticks.right : this.sticks.left;
    if (!this.stickAim && !other.active) this.aimYaw = this.viewYaw;
  }

  private onStickRelease(side: 'left' | 'right', last: StickState): void {
    if (side !== 'right') return;
    const aim = this.aim;
    const power = Math.max(0, -last.y);
    if (!this.vh.canAct() || !aim) return;
    if (power >= this.vh.minPower() + 0.03) {
      this.lastAim = { ...aim, power };
      this.stickAim = false;
      this.aim = null;
      this.vh.setAim(null);
      this.power.classList.remove('show');
      if (this.vh.shoot(aim.angle, power)) this.vh.hint('');
    } else if (power > 0.02) {
      this.handAnim.go(POSES.rest, 0.2);
      this.vh.hint('Cancelado — puxe mais o joystick da FORÇA');
    }
  }

  /** Lê os dois joysticks a cada quadro. Só gera INTENÇÕES (mira e força), como o gesto antigo. */
  private stickFrame(dt: number): void {
    const can = this.vh.canAct() && !!this.vh.match.shooter;
    this.sticks.setEnabled(can);
    const L = this.sticks.left;
    const R = this.sticks.right;
    if (!can || this.mode !== 'idle' || (!L.active && !R.active)) {
      if (this.stickAim) {
        this.stickAim = false;
        this.power.classList.remove('show');
        if (this.aim) {
          this.aim = null;
          this.vh.setAim(null);
        }
      }
      return;
    }
    if (L.active && L.x !== 0) {
      // curva suave: perto do centro gira devagar (ajuste fino), na beirada gira rápido
      const rate = Math.sign(L.x) * L.x * L.x * 1.5 * this.vh.settings.cameraSensitivity;
      this.aimYaw = wrapAngle(this.aimYaw + rate * dt);
    }
    const power = Math.max(0, -R.y);
    const belowMin = power < this.vh.minPower() + 0.03;
    this.stickAim = true;
    this.viewYaw = this.aimYaw;
    this.aim = { owner: 'human', angle: this.aimYaw, power, belowMin, preview: this.vh.previewFor(this.aimYaw, Math.max(power, 0.25)) };
    this.vh.setAim(this.aim);
    this.power.classList.toggle('show', R.active);
    this.power.classList.toggle('weak', belowMin);
    this.powerFill.style.transform = `scaleX(${power.toFixed(3)})`;
  }

  // ---------- entrada ----------

  private bindInput(): void {
    const cv = this.renderer.domElement;
    cv.addEventListener('pointerdown', (e) => this.onDown(e));
    cv.addEventListener('pointermove', (e) => this.onMove(e));
    cv.addEventListener('pointerup', (e) => this.onUp(e));
    cv.addEventListener('pointercancel', () => this.cancelInput());
    cv.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === this.pointerId) this.cancelInput();
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.cancelInput();
      this.vh.hint('Recuperando o vídeo…');
    });
    cv.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.vh.hint('');
    });
  }

  private local(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  /** A "mão" é a faixa de baixo, no meio da tela, ou perto da bolinha. */
  private inHandZone(p: { x: number; y: number }): boolean {
    const { w, h } = this.size;
    if (p.y > h * 0.52 && Math.abs(p.x - w / 2) < w * 0.32) return true;
    const s = this.vh.match.shooter;
    const sp = s ? this.screenPoint(s.x, s.y) : null;
    return !!sp && Math.hypot(p.x - sp.x, p.y - sp.y) < 70;
  }

  private onDown(e: PointerEvent): void {
    e.preventDefault();
    this.vh.unlockAudio();
    if (this.pointerId !== null) {
      this.cancelInput();
      this.vh.hint('Lançamento cancelado');
      return;
    }
    if (!this.vh.canAct()) return;
    const m = this.vh.match;
    const s = m.shooter;
    if (!s) return;
    const p = this.local(e);
    this.pointerId = e.pointerId;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      /* navegadores antigos */
    }
    this.start = { x: p.x, y: p.y, yaw: this.viewYaw, shooterX: s.x };
    if (this.inHandZone(p)) {
      this.mode = 'aim';
      this.updateAim(p);
    } else {
      this.mode = m.canPlace ? 'place' : 'orbit';
    }
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const p = this.local(e);
    const dx = p.x - this.start.x;
    const sens = this.vh.settings.cameraSensitivity;
    if (this.mode === 'aim') this.updateAim(p);
    else if (this.mode === 'place') {
      // a câmera olha quase sempre para o triângulo (-z): direita na tela = +x no campo.
      // Se a visão estiver girada, o deslize ainda anda ao longo da linha (regra), nunca em outra direção.
      const facing = Math.cos(this.viewYaw - FORWARD) >= 0 ? 1 : -1;
      this.vh.place(placeFromSwipe(this.start.shooterX, dx * facing, this.size.w, sens));
      const s = this.vh.match.shooter;
      if (s) this.viewYaw = this.defaultYaw(s);
    } else if (this.mode === 'orbit') {
      const y = orbitFromSwipe(this.start.yaw, -dx, this.size.w, sens);
      this.viewYaw = FORWARD + Math.max(-ORBIT_LIMIT, Math.min(ORBIT_LIMIT, wrapAngle(y - FORWARD)));
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const mode = this.mode;
    const aim = this.aim;
    this.pointerId = null;
    this.mode = 'idle';
    this.aim = null;
    this.power.classList.remove('show');
    this.vh.setAim(null);
    if (mode !== 'aim') return;
    if (aim && !aim.belowMin && this.vh.canAct()) {
      this.lastAim = aim;
      if (this.vh.shoot(aim.angle, aim.power)) this.vh.hint('');
    } else {
      this.handAnim.go(POSES.rest, 0.2);
      this.vh.hint('Cancelado — puxe mais para lançar');
    }
  }

  private updateAim(p: { x: number; y: number }): void {
    const r = aimFromGesture({
      baseYaw: this.start.yaw,
      dx: p.x - this.start.x,
      dy: p.y - this.start.y,
      screenW: this.size.w,
      sensitivity: this.vh.settings.cameraSensitivity,
      minPower: this.vh.minPower(),
    });
    this.aim = { owner: 'human', angle: r.angle, power: r.power, belowMin: r.belowMin, preview: this.vh.previewFor(r.angle, r.power) };
    this.viewYaw = dampAngle(this.viewYaw, r.angle, 0.01, 1);
    this.vh.setAim(this.aim);
    this.power.classList.add('show');
    this.power.classList.toggle('weak', r.belowMin);
    this.powerFill.style.transform = `scaleX(${r.power.toFixed(3)})`;
  }
}
