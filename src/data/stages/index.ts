import type { Stage } from '../types'

const files = import.meta.glob<Stage>('./*.json', { eager: true, import: 'default' })

function order(id: string): number {
  if (id === 'E-1') return 9999
  const [w, n] = id.split('-').map(Number)
  return w * 100 + n
}

/** 모든 스테이지 (월드 → 번호 순서) */
export const STAGES: Stage[] = Object.values(files).sort((a, b) => order(a.id) - order(b.id))

export function stageById(id: string): Stage | undefined {
  return STAGES.find((s) => s.id === id)
}

export function nextStage(id: string): Stage | undefined {
  const i = STAGES.findIndex((s) => s.id === id)
  return i >= 0 ? STAGES[i + 1] : undefined
}
