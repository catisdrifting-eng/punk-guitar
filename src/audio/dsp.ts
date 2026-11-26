/**
 * 기타 소리 분석 (실제 기타 모드)
 * - 음높이: YIN 알고리즘 (한 음 노트, 해머온, 슬라이드, 벤딩, 비브라토)
 * - 코드: FFT → 크로마(12음 세기) → 코드 모양과 비교
 */
import { CHORDS, OPEN_MIDI } from '../data/chords'

/** YIN: 기본 주파수(Hz)를 찾아요. 못 찾으면 null */
export function yin(x: Float32Array, sr: number, minHz = 70, maxHz = 1400, threshold = 0.15): number | null {
  const maxLag = Math.min(Math.floor(sr / minHz), Math.floor(x.length / 2))
  const minLag = Math.max(2, Math.floor(sr / maxHz))
  const W = x.length - maxLag
  if (W < 64) return null
  const d = new Float32Array(maxLag + 1)
  for (let tau = minLag; tau <= maxLag; tau++) {
    let s = 0
    for (let i = 0; i < W; i++) {
      const v = x[i] - x[i + tau]
      s += v * v
    }
    d[tau] = s
  }
  // 누적 평균으로 나누기
  let run = 0
  const cm = new Float32Array(maxLag + 1)
  for (let tau = 1; tau <= maxLag; tau++) {
    run += d[tau] || 0
    cm[tau] = tau >= minLag && run > 0 ? (d[tau] * tau) / run : 1
  }
  let tau = -1
  for (let t = minLag; t <= maxLag; t++) {
    if (cm[t] < threshold) {
      while (t + 1 <= maxLag && cm[t + 1] < cm[t]) t++
      tau = t
      break
    }
  }
  if (tau < 0) return null
  // 포물선 보간
  const a = cm[tau - 1] ?? cm[tau]
  const b = cm[tau]
  const c = cm[tau + 1] ?? cm[tau]
  const den = a + c - 2 * b
  const shift = den !== 0 ? (a - c) / (2 * den) : 0
  return sr / (tau + shift)
}

export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440)
export const NOTE_NAMES = ['도', '도#', '레', '레#', '미', '파', '파#', '솔', '솔#', '라', '라#', '시']
export const NOTE_LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** 실수 FFT (길이는 2의 거듭제곱). 크기 스펙트럼을 돌려줘요 */
export function magnitude(x: Float32Array): Float32Array {
  const n = x.length
  const re = new Float32Array(n)
  const im = new Float32Array(n)
  // 한 창(Hann)
  for (let i = 0; i < n; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)))
  // 비트 뒤집기
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const t = re[i]
      re[i] = re[j]
      re[j] = t
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k]
        const ai = im[i + k]
        const br = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci
        const bi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr
        re[i + k] = ar + br
        im[i + k] = ai + bi
        re[i + k + len / 2] = ar - br
        im[i + k + len / 2] = ai - bi
        const ncr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = ncr
      }
    }
  }
  const mag = new Float32Array(n / 2)
  for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i])
  return mag
}

/** 크로마: 12음(도~시) 세기, 합이 1 */
export function chroma(x: Float32Array, sr: number): Float32Array {
  const mag = magnitude(x)
  const n = x.length
  const c = new Float32Array(12)
  for (let k = 1; k < mag.length; k++) {
    const f = (k * sr) / n
    if (f < 75 || f > 1600) continue
    const m = hzToMidi(f)
    const pc = ((Math.round(m) % 12) + 12) % 12
    // 저음일수록 배음이 많아서 살짝 줄여요
    c[pc] += Math.sqrt(mag[k])
  }
  let sum = 0
  for (let i = 0; i < 12; i++) sum += c[i]
  if (sum > 0) for (let i = 0; i < 12; i++) c[i] /= sum
  return c
}

/** 코드의 음 이름 묶음 (안 치는 줄 빼고) */
export function chordPitchClasses(id: string): number[] {
  const ch = CHORDS[id]
  if (!ch) return []
  const set = new Set<number>()
  ch.frets.forEach((f, i) => {
    if (f >= 0) set.add((OPEN_MIDI[i] + f) % 12)
  })
  return [...set]
}

/**
 * 코드가 실제로 내는 소리의 크로마 모양.
 * 기타 줄은 배음(2배, 3배, 4배…)이 함께 울려서, 3배음은 5도 위, 5배음은 장3도 위 소리가 섞여요.
 * 그래서 줄마다 배음까지 더한 모양과 비교해요.
 */
const templates = new Map<string, Float32Array>()
function chordTemplate(id: string): Float32Array | null {
  const hit = templates.get(id)
  if (hit) return hit
  const ch = CHORDS[id]
  if (!ch) return null
  const t = new Float32Array(12)
  ch.frets.forEach((f, i) => {
    if (f < 0) return
    const m = OPEN_MIDI[i] + f
    for (let h = 1; h <= 6; h++) {
      const pm = m + 12 * Math.log2(h)
      t[((Math.round(pm) % 12) + 12) % 12] += Math.pow(1 / h, 0.7)
    }
  })
  templates.set(id, t)
  return t
}

/** 크로마와 코드 소리가 얼마나 닮았는지 (0~1) */
export function chordScore(c: Float32Array, id: string): number {
  const t = chordTemplate(id)
  if (!t) return 0
  let dot = 0
  let nc = 0
  let nt = 0
  for (let i = 0; i < 12; i++) {
    dot += c[i] * t[i]
    nc += c[i] * c[i]
    nt += t[i] * t[i]
  }
  return nc > 0 ? dot / Math.sqrt(nc * nt) : 0
}

/** 후보 코드 중 가장 닮은 것 */
export function bestChord(c: Float32Array, candidates: string[]): { id: string; score: number } | null {
  let best: { id: string; score: number } | null = null
  for (const id of candidates) {
    const s = chordScore(c, id)
    if (!best || s > best.score) best = { id, score: s }
  }
  return best
}

/** 코드 뿌리음 (E5 → E, Am → A, A5h → A) */
function rootPc(id: string): number | null {
  const ch = CHORDS[id]
  if (!ch) return null
  for (let i = 0; i < 6; i++) if (ch.frets[i] >= 0) return (OPEN_MIDI[i] + ch.frets[i]) % 12
  return null
}

/**
 * 들린 소리가 기다리는 코드인지.
 * candidates: 그 곡에 나오는 코드들. 파워코드(5)는 같은 뿌리음의 쉬운 코드와 소리가 거의 같아서
 * (예: D5의 음은 D 코드 안에 다 들어 있어요) 둘 중 하나가 파워코드면 같은 것으로 봐요.
 */
export function matchChord(c: Float32Array, want: string, candidates: string[]): { ok: boolean; heard: string | null } {
  const cands = [...new Set([...candidates, want])]
  const best = bestChord(c, cands)
  const sc = chordScore(c, want)
  if (!best) return { ok: false, heard: null }
  const power = (id: string) => /5/.test(id)
  const family = best.id !== want && rootPc(best.id) === rootPc(want) && (power(best.id) || power(want))
  const ok = sc >= 0.5 && (best.id === want || sc >= best.score - 0.005 || family)
  return { ok, heard: ok ? want : best.id }
}
