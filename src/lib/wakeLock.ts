/** 플레이 중 화면 꺼짐 방지 (PLAN.md 6.2-7, 지원되는 기기만) */
type Sentinel = { release: () => Promise<void> }
let lock: Sentinel | null = null

export async function keepAwake() {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock
    if (wl && !lock) lock = await wl.request('screen')
  } catch {
    lock = null
  }
}

export async function allowSleep() {
  try {
    await lock?.release()
  } catch {
    /* 무시 */
  }
  lock = null
}
