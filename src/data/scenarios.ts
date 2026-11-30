import type { LangCode } from './languages'
import type { Scenario } from './scenarioTypes'
import { WORK_SCENARIOS } from './scenariosWork'
import { HEALTH_SCENARIOS } from './scenariosHealth'
import { PAY_SCENARIOS } from './scenariosPay'

export const SCENARIOS: Scenario[] = [...WORK_SCENARIOS, ...HEALTH_SCENARIOS, ...PAY_SCENARIOS]

export const GUIDE_SCENARIOS = SCENARIOS.filter((scenario) => !scenario.sampleOnly)

export const SCENARIO_BY_ID = Object.fromEntries(
  SCENARIOS.map((scenario) => [scenario.id, scenario]),
) as Record<string, Scenario>

export function getPhrase(scenarioId: string, lang: LangCode): { text: string; phon: string } {
  const scenario = SCENARIO_BY_ID[scenarioId]
  if (!scenario) return { text: '', phon: '' }
  return scenario.phrases[lang]
}

export { WORK_SCENARIOS, HEALTH_SCENARIOS, PAY_SCENARIOS }
