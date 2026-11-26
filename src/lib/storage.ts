/** 기기에 저장 (PLAN.md 6.5). 개인 창 등에서 막혀도 게임은 그대로 돌아가요. */

export type Hand = 'right' | 'left'

export interface Settings {
  hand: Hand
  stringOrder: 'tab' | 'guitar'
  effects: 'full' | 'reduced'
  volume: number
  vibration: boolean
}

export const defaultSettings: Settings = {
  hand: 'right',
  stringOrder: 'tab',
  effects: 'full',
  volume: 0.8,
  vibration: true,
}

const KEY = 'settings'

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...defaultSettings }
    return { ...defaultSettings, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    return { ...defaultSettings }
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    /* 저장이 막힌 기기: 이번 판에서만 기억해요 */
  }
}
