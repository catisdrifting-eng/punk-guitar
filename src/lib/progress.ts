import { STAGES } from '../data/stages'
import type { StageRecord } from './storage'

/** 앞 스테이지를 깨면 다음 스테이지가 열려요. 보스를 깨야 다음 월드가 열려요. */
export function isUnlocked(id: string, progress: Record<string, StageRecord>): boolean {
  const i = STAGES.findIndex((s) => s.id === id)
  if (i <= 0) return true
  return (progress[STAGES[i - 1].id]?.stars ?? 0) > 0
}

export function worldUnlocked(world: number, progress: Record<string, StageRecord>): boolean {
  const first = STAGES.find((s) => s.world === world)
  return first ? isUnlocked(first.id, progress) : false
}

export function totalStars(progress: Record<string, StageRecord>): number {
  return Object.values(progress).reduce((a, r) => a + r.stars, 0)
}

/** 지금 할 차례인 스테이지 (안 깬 것 중 첫 번째) */
export function currentStage(progress: Record<string, StageRecord>): string {
  const s = STAGES.find((s) => !(progress[s.id]?.stars ?? 0))
  return (s ?? STAGES[STAGES.length - 1]).id
}
