import { useState } from 'react'
import { getScenario, scenarios, setScenario, type ScenarioId } from '@/mocks/proposals'

export function ScenarioSwitch() {
  const [id, setId] = useState(getScenario())
  return (
    <select
      aria-label="Demo-Szenario"
      value={id}
      onChange={(e) => { const v = e.target.value as ScenarioId; setId(v); setScenario(v) }}
      className="rounded bg-surface px-2 py-0.5 text-[11px] text-mist"
    >
      {scenarios.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
    </select>
  )
}
