/** 정확도 → 별 (PLAN.md 3.1). 연습 속도(70%, 85%)는 별 1개까지만. */
export function starsFor(accuracy: number, speed: number): number {
  const s = accuracy >= 0.95 ? 3 : accuracy >= 0.85 ? 2 : accuracy >= 0.7 ? 1 : 0
  return speed < 1 ? Math.min(s, 1) : s
}

export interface PlayResult {
  stageId: string
  speed: number
  perfect: number
  good: number
  miss: number
  total: number
  accuracy: number
  stars: number
  maxCombo: number
  worst: { from: number; to: number } | null
}
