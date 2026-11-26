import { getState } from './storage'

/** 진동 (지원되는 기기만, 설정에서 끌 수 있어요) */
export function buzz(ms: number) {
  if (!getState().settings.vibration) return
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* 지원 안 함 */
  }
}
