import type { LangCode } from './languages'
import type { BaseScenario, Phrase, Scenario } from './scenarioTypes'
import { WORK_SCENARIOS } from './scenariosWork'
import { HEALTH_SCENARIOS } from './scenariosHealth'
import { PAY_SCENARIOS } from './scenariosPay'
import { EXTRA_PHRASES } from './scenarioExtra'

function withExtras(scenario: BaseScenario): Scenario {
  const extra = EXTRA_PHRASES[scenario.id]
  if (!extra) throw new Error(`Missing Telugu/English phrases for scenario: ${scenario.id}`)
  return {
    ...scenario,
    phrases: {
      ...scenario.phrases,
      tel: extra.tel,
      eng: extra.eng,
    } as Record<LangCode, Phrase>,
  }
}

export const SCENARIOS: Scenario[] = [
  ...WORK_SCENARIOS,
  ...HEALTH_SCENARIOS,
  ...PAY_SCENARIOS,
].map(withExtras)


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
