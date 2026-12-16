import * as THREE from 'three';
import { puffTexture } from '../textures/textures';

/**
 * Céu compartilhado (pipa e pula-mula): cúpula com degradê feito em shader barato
 * + nuvens em sprites que andam com o vento. Sem texturas externas.
 */
export interface Sky {
  root: THREE.Group;
  update(dt: number, windX: number, cameraPos: THREE.Vector3): void;
  dispose(): void;
}

export interface SkyOptions {
  top?: THREE.ColorRepresentation;
  horizon?: THREE.ColorRepresentation;
  bottom?: THREE.ColorRepresentation;
  clouds?: number;
  radius?: number;
  seed?: number;
}

export function createSky(o: SkyOptions = {}): Sky {
  const root = new THREE.Group();
  root.name = 'sky';
  const radius = o.radius ?? 400;
  const geo = new THREE.SphereGeometry(radius, 24, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(o.top ?? '#3f86c9') },
      horizon: { value: new THREE.Color(o.horizon ?? '#cfe3ee') },
      bottom: { value: new THREE.Color(o.bottom ?? '#d8d2c2') },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vP;' +
      'void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(min(h*1.6,1.0), 0.7)) : mix(horizon, bottom, min(-h*6.0,1.0)); gl_FragColor = vec4(c,1.0); }',
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  root.add(dome);

  const tex = puffTexture();
  const cloudMat = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  const clouds: { s: THREE.Sprite; speed: number }[] = [];
  let seed = o.seed ?? 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = o.clouds ?? 14;
  for (let i = 0; i < n; i++) {
    // Cada nuvem = 3 bolinhas juntas (fica fofa sem custo).
    for (let k = 0; k < 3; k++) {
      const s = new THREE.Sprite(cloudMat);
      const a = rnd() * Math.PI * 2;
      const d = 120 + rnd() * 200;
      const w = 30 + rnd() * 40;
      s.scale.set(w, w * 0.55, 1);
      s.position.set(Math.cos(a) * d + (k - 1) * w * 0.45, 60 + rnd() * 70 + (k === 1 ? 6 : 0), Math.sin(a) * d - 60);
      s.renderOrder = -9;
      root.add(s);
      clouds.push({ s, speed: 0.6 + rnd() * 0.6 });
    }
  }
  return {
    root,
    update(dt, windX, cam) {
      root.position.set(cam.x, 0, cam.z);
      for (const c of clouds) {
        c.s.position.x += windX * c.speed * dt;
        if (c.s.position.x > 320) c.s.position.x -= 640;
        if (c.s.position.x < -320) c.s.position.x += 640;
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
      cloudMat.dispose();
    },
  };
}
