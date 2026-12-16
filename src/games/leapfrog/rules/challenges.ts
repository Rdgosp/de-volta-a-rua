import type { GameChallengeInfo } from '../../../core/contracts';

/**
 * Desafios da Pula-mula — TODOS como dados. Uma única mecânica monta qualquer fase a partir disto
 * (nada de fase programada à mão). Distâncias em metros a partir da marca de giz.
 */
export type ObstacleKind = 'cone' | 'bench' | 'gap';

export interface ObstacleDef {
  kind: ObstacleKind;
  /** Começo (m depois do fim da fila) e comprimento. */
  after: number;
  len: number;
  /** Altura (cone/banquinho) e meia-largura; o vão (valeta) tem altura 0 e ocupa a rua toda. */
  h?: number;
  halfW?: number;
  x?: number;
}

export interface ChallengeDef extends GameChallengeInfo {
  people: number;
  /** Espaço entre uma mula e outra (m) e tamanho das pessoas (1 = adulto, 0.85 = criança). */
  spacing: number;
  scale: number;
  /** Distância da marca até a primeira mula. */
  gap?: number;
  zone: { after: number; len: number; halfW: number; x?: number };
  obstacles?: ObstacleDef[];
  /** Vento lateral (m/s, + = direita). */
  wind?: number;
  /** Pontos para 2 e 3 estrelas (1 estrela = pousar dentro). */
  stars: [number, number];
  tip: string;
  /** Dica de que pede atributos altos (mostrado ao jogador; não bloqueia). */
  advanced?: boolean;
}

export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'lf-01',
    name: 'Primeiro pulo',
    description: 'Uma pessoa na mula. Toque na marca de giz e pouse no quadrado.',
    people: 1,
    spacing: 0.5,
    scale: 0.85,
    zone: { after: 0.4, len: 2.6, halfW: 1.2 },
    stars: [55, 80],
    tip: 'Toque quando o pé chegar na marca de giz.',
  },
  {
    id: 'lf-02',
    name: 'Dupla',
    description: 'Duas pessoas, uma atrás da outra.',
    people: 2,
    spacing: 0.5,
    scale: 0.85,
    zone: { after: 0.4, len: 2.4, halfW: 1.1 },
    stars: [58, 82],
    tip: 'Quanto mais perto da marca, mais longe você vai.',
  },
  {
    id: 'lf-03',
    name: 'Trio da rua',
    description: 'Três na fila. Agora a corrida conta.',
    people: 3,
    spacing: 0.5,
    scale: 0.85,
    zone: { after: 0.4, len: 2.2, halfW: 1.0 },
    stars: [60, 84],
    tip: 'Arraste o dedo para os lados no ar para mirar o meio do quadrado.',
  },
  {
    id: 'lf-04',
    name: 'Pouso no quadradinho',
    description: 'Três pessoas e um quadrado de giz bem menor.',
    people: 3,
    spacing: 0.5,
    scale: 0.85,
    zone: { after: 0.5, len: 1.1, halfW: 0.55 },
    stars: [62, 85],
    tip: 'Pulo bom na marca e ajuste pequeno no ar.',
  },
  {
    id: 'lf-05',
    name: 'Cone no caminho',
    description: 'Três pessoas e um cone logo depois da fila.',
    people: 3,
    spacing: 0.5,
    scale: 0.85,
    zone: { after: 1.0, len: 1.8, halfW: 0.9 },
    obstacles: [{ kind: 'cone', after: 0.25, len: 0.3, h: 0.45, halfW: 0.18 }],
    stars: [60, 84],
    tip: 'Pule alto e longe: o cone fica logo depois da última pessoa.',
  },
  {
    id: 'lf-06',
    name: 'Fila de cinco',
    description: 'Cinco pessoas. É aqui que a turma começa a olhar.',
    people: 5,
    spacing: 0.48,
    scale: 0.85,
    zone: { after: 0.35, len: 1.8, halfW: 0.9 },
    stars: [62, 85],
    tip: 'Pulo perfeito na marca faz muita diferença.',
  },
  {
    id: 'lf-07',
    name: 'Vento de lado',
    description: 'Quatro pessoas, vento empurrando e o quadrado fora do meio.',
    people: 4,
    spacing: 0.5,
    scale: 0.85,
    zone: { after: 0.4, len: 1.8, halfW: 0.6, x: -0.7 },
    wind: 0.55,
    stars: [55, 74],
    tip: 'O vento empurra para a direita. Arraste para a esquerda no ar.',
  },
  {
    id: 'lf-08',
    name: 'Valeta',
    description: 'Cinco pessoas e uma valeta antes do quadrado. Não pouse nela!',
    people: 5,
    spacing: 0.46,
    scale: 0.85,
    zone: { after: 0.8, len: 1.4, halfW: 0.9 },
    obstacles: [{ kind: 'gap', after: 0.25, len: 0.5 }],
    stars: [62, 86],
    tip: 'A valeta fica entre a fila e o quadrado: pule com força.',
  },
  {
    id: 'lf-09',
    name: 'Banquinho',
    description: 'Seis pessoas, um banquinho depois e pouso pequeno.',
    people: 6,
    spacing: 0.46,
    scale: 0.85,
    zone: { after: 0.95, len: 1.2, halfW: 0.6 },
    obstacles: [{ kind: 'bench', after: 0.2, len: 0.35, h: 0.4, halfW: 0.5 }],
    stars: [64, 87],
    tip: 'Passe por cima do banquinho e ajuste o pouso.',
  },
  {
    id: 'lf-10',
    name: 'Dez de uma vez',
    description: 'Dez pessoas na fila. Pulo de respeito.',
    people: 10,
    spacing: 0.42,
    scale: 0.82,
    zone: { after: 0.3, len: 1.6, halfW: 0.9 },
    stars: [62, 86],
    tip: 'Precisa de corrida boa e pulo na marca. Treinar Impulso e Impulsão ajuda.',
  },
  {
    id: 'lf-11',
    name: 'Vinte! A lenda da rua',
    description: 'Vinte crianças bem juntinhas. Só com Impulso e Impulsão bem treinados.',
    people: 20,
    spacing: 0.3,
    scale: 0.78,
    gap: 1.0,
    zone: { after: 0.3, len: 1.8, halfW: 1.0 },
    stars: [60, 85],
    tip: 'Corrida no máximo e pulo exatamente na marca.',
    advanced: true,
  },
];

export const getChallenge = (id: string | undefined): ChallengeDef => CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];

/** Estrelas de um pulo num desafio (0 se não pousou dentro). */
export function starsFor(def: ChallengeDef, success: boolean, score: number, touches: number): number {
  if (!success) return 0;
  if (score >= def.stars[1] && touches === 0) return 3;
  if (score >= def.stars[0]) return 2;
  return 1;
}
