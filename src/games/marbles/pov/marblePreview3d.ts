import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createMarbleKit } from './marbles3d';

/**
 * Prévia 3D de uma bolinha (loja / Minhas bolinhas). Carregada sob demanda, um renderizador só,
 * pequeno, e liberado ao fechar. Arrastar gira a bolinha.
 */
export function mountMarblePreview(container: HTMLElement, look: string): () => void {
  const size = Math.min(container.clientWidth || 180, 220);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(size, size);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.className = 'marble-3d';
  renderer.domElement.setAttribute('aria-label', 'Bolinha em 3D: arraste para girar');
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  pm.dispose();
  scene.environment = env;
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.2);
  sun.position.set(-2, 3, 2);
  scene.add(sun, new THREE.HemisphereLight(0xdfe8f0, 0x6b5440, 0.6));

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.5, 4.8);
  camera.lookAt(0, 0, 0);

  const kit = createMarbleKit(48);
  const holder = kit.make(look, 1);
  holder.position.y = 0; // centralizada (no jogo ela fica apoiada no chão)
  const marble = holder.getObjectByName('spin')!;
  scene.add(holder);

  let raf = 0;
  let last = performance.now();
  let spinY = 0.6;
  let rotX = -0.3;
  let rotY = 0;
  let drag: { x: number; y: number } | null = null;
  const el = renderer.domElement;
  const down = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    rotY += (e.clientX - drag.x) * 0.012;
    rotX = Math.max(-1.2, Math.min(1.2, rotX + (e.clientY - drag.y) * 0.012));
    spinY = (e.clientX - drag.x) * 0.6;
    drag = { x: e.clientX, y: e.clientY };
  };
  const up = () => (drag = null);
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!drag) {
      spinY += ((reduce ? 0 : 0.6) - spinY) * Math.min(1, dt * 2);
      rotY += spinY * dt;
    }
    marble.rotation.set(rotX, rotY, 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    kit.dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    el.remove();
  };
}
