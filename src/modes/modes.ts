import type { ModeId } from '../core/contracts';

export interface ModeDefinition {
  id: ModeId;
  name: string;
  description: string;
  available: boolean;
  /** Texto honesto exibido quando o modo ainda não existe. */
  unavailableText?: string;
}

/** Modos da plataforma. Só o Single Player existe na v0.1; os demais são arquitetura preparada. */
export const MODES: ModeDefinition[] = [
  { id: 'single', name: 'Contra o Juninho', description: 'Você contra o bot da rua, no seu aparelho.', available: true },
  {
    id: 'multiplayer',
    name: 'Multiplayer',
    description: 'Jogar com amigos pela internet.',
    available: false,
    unavailableText: 'Ainda não disponível. Precisa de servidor, salas e anti-trapaça — está no roteiro, não nesta versão.',
  },
  {
    id: 'arena',
    name: 'Arena',
    description: 'Partidas ranqueadas por temporada.',
    available: false,
    unavailableText: 'Ainda não disponível. Depende do multiplayer e de validação no servidor.',
  },
  {
    id: 'events',
    name: 'Eventos',
    description: 'Desafios com regras especiais por tempo limitado.',
    available: false,
    unavailableText: 'Ainda não disponível. A estrutura de eventos já existe no código, mas sem eventos ativos.',
  },
];
