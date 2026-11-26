/**
 * iOS는 첫 터치 이후에만 소리가 나요 (PLAN.md 6.2-4).
 * '시작' 버튼에서 이 함수를 불러 오디오를 켜요.
 * 2단계에서 Tone.js가 이 AudioContext를 그대로 이어서 써요.
 */
let ctx: AudioContext | null = null

export function getAudioContext(): AudioContext {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new Ctor({ latencyHint: 'interactive' })
  }
  return ctx
}

/** 오디오를 켜고, 켜졌다는 걸 알 수 있게 짧은 '칙' 소리를 내요. */
export async function unlockAudio(): Promise<boolean> {
  try {
    const ac = getAudioContext()
    if (ac.state !== 'running') await ac.resume()
    playClick(ac)
    return ac.state === 'running'
  } catch {
    return false
  }
}

function playClick(ac: AudioContext) {
  const t = ac.currentTime
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = 'square'
  osc.frequency.setValueAtTime(164.8, t) // 6번 줄 미(E3)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.18, t + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
  osc.connect(gain).connect(ac.destination)
  osc.start(t)
  osc.stop(t + 0.2)
}
