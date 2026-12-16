import type { GraphicsQuality } from '../../../core/contracts';

/** Parâmetros concretos de um nível de qualidade. */
export interface QualityProfile {
  level: Exclude<GraphicsQuality, 'auto'>;
  /** Teto de devicePixelRatio. */
  maxDpr: number;
  antialias: boolean;
  /** Sombras reais (shadow map) só nas bolinhas/mão. Sem isso, sombras de contato (manchas). */
  shadows: boolean;
  textureSize: number;
  sphereSegments: number;
  pebbles: number;
  grass: number;
  envMapSize: number;
  /** Detalhe do bairro ao fundo (0 = só silhuetas). */
  backgroundDetail: 0 | 1 | 2;
}

export const QUALITY: Record<QualityProfile['level'], QualityProfile> = {
  low: { level: 'low', maxDpr: 1, antialias: false, shadows: false, textureSize: 512, sphereSegments: 18, pebbles: 50, grass: 40, envMapSize: 64, backgroundDetail: 0 },
  medium: { level: 'medium', maxDpr: 1.5, antialias: false, shadows: false, textureSize: 1024, sphereSegments: 26, pebbles: 120, grass: 90, envMapSize: 128, backgroundDetail: 1 },
  high: { level: 'high', maxDpr: 2, antialias: true, shadows: true, textureSize: 1024, sphereSegments: 36, pebbles: 220, grass: 160, envMapSize: 256, backgroundDetail: 2 },
};

export interface DeviceHints {
  memoryGb?: number;
  cores?: number;
  dpr: number;
  minSide: number;
  /** Renderer de software (SwiftShader/llvmpipe) — usado em testes automatizados. */
  softwareGpu?: boolean;
}

/** Escolha inicial do "Automático": conservadora; a resolução adaptativa ajusta depois. */
export function pickAutoQuality(h: DeviceHints): QualityProfile['level'] {
  if (h.softwareGpu) return 'low';
  const mem = h.memoryGb ?? 4;
  const cores = h.cores ?? 4;
  if (mem <= 2 || cores <= 2) return 'low';
  if (mem >= 8 && cores >= 8 && h.minSide >= 700) return 'high';
  return 'medium';
}

export function resolveQuality(q: GraphicsQuality, h: DeviceHints): QualityProfile {
  return QUALITY[q === 'auto' ? pickAutoQuality(h) : q];
}

/**
 * Resolução interna adaptativa: mede o tempo de quadro e ajusta a escala de renderização
 * para manter ~60 FPS (ou 30 estáveis no pior caso). Puro e determinístico para testes.
 */
export class AdaptiveResolution {
  scale = 1;
  private acc = 0;
  private frames = 0;
  private goodWindows = 0;
  constructor(
    public min = 0.55,
    public max = 1,
    private windowSec = 1.5,
  ) {}

  /** Registra um quadro; devolve true quando a escala mudou. */
  sample(dtSec: number): boolean {
    if (!(dtSec > 0) || dtSec > 0.5) return false; // aba em segundo plano / pausa
    this.acc += dtSec;
    this.frames++;
    if (this.acc < this.windowSec) return false;
    const fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    const before = this.scale;
    if (fps < 45) {
      this.scale = Math.max(this.min, this.scale - (fps < 30 ? 0.2 : 0.1));
      this.goodWindows = 0;
    } else if (fps > 57) {
      if (++this.goodWindows >= 3) {
        this.scale = Math.min(this.max, this.scale + 0.1);
        this.goodWindows = 0;
      }
    } else this.goodWindows = 0;
    return before !== this.scale;
  }
}

/** Renderizador de software (SwiftShader/llvmpipe) → qualidade baixa. */
export function detectSoftwareGpu(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return /swiftshader|llvmpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}
