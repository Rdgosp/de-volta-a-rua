import type { MatchConfiguration } from '../../../core/contracts';
import { getRuleset, type MarblesRuleParams } from '../rules/rulesets';

export function makeConfig(over: Partial<MarblesRuleParams> = {}, seed = 7): MatchConfiguration {
  const base = getRuleset('triangulo-arcade-v1');
  return {
    matchId: 'm-test-' + seed,
    gameId: 'marbles',
    mode: 'single',
    ruleset: { ...base, params: { ...base.params, ...over } } as never,
    participants: [
      { id: 'human', name: 'Você', kind: 'human', equipmentId: 'marble-common', attributes: { power: 40, precision: 40, control: 40 } },
      { id: 'bot', name: 'Juninho', kind: 'bot', equipmentId: 'marble-common', attributes: { power: 40, precision: 40, control: 40 }, difficulty: 'normal' },
    ],
    seed,
    tutorial: false,
  };
}
