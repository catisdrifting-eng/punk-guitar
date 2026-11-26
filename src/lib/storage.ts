/** 기기에 저장 (PLAN.md 6.5). 개인 창 등에서 막혀도 게임은 그대로 돌아가요. */
import { useSyncExternalStore } from 'react'

export type Hand = 'right' | 'left'

export interface Settings {
  hand: Hand
  /** tab: 맨 위가 1번 줄(타브 악보), guitar: 맨 위가 6번 줄(기타를 내려다본 모양) */
  stringOrder: 'tab' | 'guitar'
  effects: 'full' | 'reduced'
  volume: number
  vibration: boolean
  /** screen: 화면 터치로, guitar: 실제 기타 소리로 판정 */
  inputSource: 'screen' | 'guitar'
  guitarDevice: string | null
  /** 오디오 인터페이스 입력 채널 (0 = 1번, 1 = 2번) */
  guitarChannel: number
  /** 어택 감도 0~1 */
  guitarSensitivity: number
  /** 내 기타 소리를 폰 스피커/이어폰으로 듣기 */
  guitarMonitor: boolean
}

export interface StageRecord {
  stars: number
  bestAccuracy: number
}

export interface Streak {
  /** 마지막으로 플레이한 날 (YYYY-MM-DD, 기기 시간) */
  last: string
  days: number
}

export const defaultSettings: Settings = {
  hand: 'right',
  stringOrder: 'tab',
  effects: 'full',
  volume: 0.8,
  vibration: true,
  inputSource: 'screen',
  guitarDevice: null,
  guitarChannel: 0,
  guitarSensitivity: 0.5,
  guitarMonitor: false,
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 저장이 막힌 기기: 이번 판에서만 기억해요 */
  }
}

interface State {
  settings: Settings
  progress: Record<string, StageRecord>
  syncOffsetMs: number
  /** 기타 소리가 들어오기까지 걸리는 시간 (기타 지연 맞추기 값) */
  guitarOffsetMs: number
  onboarded: boolean
  streak: Streak
}

let state: State = {
  settings: { ...defaultSettings, ...read<Partial<Settings>>('settings', {}) },
  progress: read<Record<string, StageRecord>>('progress', {}),
  syncOffsetMs: read<number>('syncOffsetMs', 0),
  guitarOffsetMs: read<number>('guitarOffsetMs', 0),
  onboarded: read<boolean>('onboarded', false),
  streak: read<Streak>('streak', { last: '', days: 0 }),
}

const listeners = new Set<() => void>()
function emit() {
  listeners.forEach((l) => l())
}

export function getState(): State {
  return state
}

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => pick(state),
  )
}

export function loadSettings(): Settings {
  return state.settings
}

export function saveSettings(settings: Settings): void {
  state = { ...state, settings }
  write('settings', settings)
  emit()
}

export function updateSettings(patch: Partial<Settings>) {
  saveSettings({ ...state.settings, ...patch })
}

export function setSyncOffset(ms: number) {
  state = { ...state, syncOffsetMs: ms }
  write('syncOffsetMs', ms)
  emit()
}

export function setGuitarOffset(ms: number) {
  state = { ...state, guitarOffsetMs: ms }
  write('guitarOffsetMs', ms)
  emit()
}

export function setOnboarded() {
  state = { ...state, onboarded: true }
  write('onboarded', true)
  emit()
}

function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 결과를 저장하고, 새 기록인지 알려줘요 */
export function saveResult(id: string, stars: number, accuracy: number): { newBest: boolean; firstClear: boolean } {
  const prev = state.progress[id]
  const rec: StageRecord = {
    stars: Math.max(prev?.stars ?? 0, stars),
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracy),
  }
  const progress = { ...state.progress, [id]: rec }
  // 연속 기록: 어제도 했으면 +1, 오늘 이미 했으면 그대로, 아니면 1
  const t = today()
  let streak = state.streak
  if (streak.last !== t) {
    const y = new Date()
    y.setDate(y.getDate() - 1)
    const yd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
    streak = { last: t, days: streak.last === yd ? streak.days + 1 : 1 }
    write('streak', streak)
  }
  state = { ...state, progress, streak }
  write('progress', progress)
  emit()
  return { newBest: !prev || accuracy > prev.bestAccuracy, firstClear: (prev?.stars ?? 0) === 0 && stars > 0 }
}

/** 연속 기록 (어제 이후로 안 했으면 0) */
export function currentStreak(s: Streak): number {
  if (!s.last) return 0
  const last = new Date(s.last + 'T00:00:00')
  const now = new Date(today() + 'T00:00:00')
  const diff = Math.round((now.getTime() - last.getTime()) / 86400000)
  return diff <= 1 ? s.days : 0
}

export function resetProgress() {
  state = { ...state, progress: {}, streak: { last: '', days: 0 } }
  write('progress', {})
  write('streak', state.streak)
  emit()
}
