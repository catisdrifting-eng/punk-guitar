/**
 * 실제 기타 소리로 판정하기
 * - 어택(줄 친 순간) → 가까운 노트를 찾아서, 한 음이면 음높이를, 코드면 크로마를 비교해요.
 * - 해머온, 풀오프, 슬라이드, 벤딩, 비브라토는 계속 재는 음높이로 판정해요.
 * - 쓸기 방향, 팜뮤트, x 줄은 소리만으로 확실히 알기 어려워서 보지 않아요.
 */
import type { Stage } from '../data/types'
import { CHORDS, midiOf } from '../data/chords'
import { matchChord, NOTE_LETTERS } from '../audio/dsp'
import { guitarInput, type Onset, type PitchFrame } from '../audio/guitarInput'
import { GOOD, type Judge, type JNote } from './judge'

export interface GuitarJudgeOpts {
  /** 곡 0박의 오디오 시각 */
  t0: number
  /** 기타 지연(초) */
  offset: number
  /** 알아들은 소리 이름 (화면 표시용) */
  onHear?: (label: string, ok: boolean | null) => void
}

const LEGATO = new Set(['hammer', 'pull', 'slide', 'bend', 'vibrato'])

export function midiLabel(m: number): string {
  const r = Math.round(m)
  return `${NOTE_LETTERS[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}`
}

/** 노트가 기다리는 음 */
function targetMidi(jn: JNote): number | null {
  const n = jn.note
  switch (n.type) {
    case 'pick':
    case 'hammer':
    case 'pull':
    case 'vibrato':
      return midiOf(n.string, n.fret)
    case 'slide':
      return midiOf(n.string, n.toFret)
    case 'bend':
      return midiOf(n.string, n.fret) + n.semitones
    default:
      return null
  }
}

/** 음이 맞는지: 같은 음이거나 한 옥타브 차이(배음 때문에 헷갈릴 때) */
export function sameNote(heard: number, want: number): boolean {
  const d = Math.round(heard) - want
  return d === 0 || Math.abs(d) === 12
}

export class GuitarJudge {
  private offs: (() => void)[] = []
  private chords: string[]
  private lastPitch = new Map<number, number>() // 노트 번호 → 지난 음높이 (비브라토)

  constructor(private judge: Judge, stage: Stage, private o: GuitarJudgeOpts) {
    // 후보는 이 곡에 나오는 코드들 (그중에서 가장 닮은 걸 골라요)
    const set = new Set<string>()
    stage.notes.forEach((n) => n.type === 'strum' && set.add(n.chord))
    stage.buttons?.forEach((c) => set.add(c))
    this.chords = [...set]
    judge.missDelay = 0.3
    this.offs.push(guitarInput.onOnset((e) => this.onOnset(e)))
    this.offs.push(guitarInput.onPitch((f) => this.onPitch(f)))
  }

  private songTime(audioTime: number) {
    return audioTime - this.o.t0 - this.o.offset
  }

  private onOnset(e: Onset) {
    const t = this.songTime(e.time)
    const jn = this.judge.nearest(t, (j) => j.note.type !== 'vibrato' && j.note.type !== 'bend')
    if (!jn) {
      this.judge.checkRest(t)
      this.o.onHear?.(e.midi !== null ? midiLabel(e.midi) : '?', null)
      return
    }
    const n = jn.note
    if (n.type === 'strum') {
      const m = matchChord(e.chroma, n.chord, this.chords)
      this.o.onHear?.(m.heard ? CHORDS[m.heard]?.name ?? m.heard : '?', m.ok)
      this.judge.hit(jn, t, m.ok, '코드')
      return
    }
    const want = targetMidi(jn)
    if (want === null) return
    if (e.midi === null) {
      // 음높이를 못 들었으면 타이밍만 보고 굿까지
      this.o.onHear?.('?', null)
      this.judge.hit(jn, t, true, '음?', 'good')
      return
    }
    // 해머온, 풀오프, 슬라이드는 어택이 약해서 음높이로도 판정해요. 여기서는 맞을 때만 처리
    const ok = sameNote(e.midi, want)
    this.o.onHear?.(midiLabel(e.midi), ok)
    if (LEGATO.has(n.type) && !ok) return
    this.judge.hit(jn, t, ok, '음')
  }

  private onPitch(f: PitchFrame) {
    const t = this.songTime(f.time)
    for (const jn of this.judge.around(t, GOOD)) {
      const n = jn.note
      if (n.type === 'vibrato') {
        const base = midiOf(n.string, n.fret)
        if (t < jn.time - GOOD || t > jn.end) continue
        const onIt = f.midi !== null && Math.abs(f.midi - base) < 0.8
        if (onIt && t <= jn.time + GOOD * 2) jn.heldOk = true
        if (onIt && f.midi !== null) {
          const prev = this.lastPitch.get(jn.i)
          const dev = f.midi - base
          if (prev !== undefined && Math.abs(dev) > 0.06 && Math.sign(dev) !== Math.sign(prev)) jn.wiggles = (jn.wiggles ?? 0) + 1
          if (Math.abs(dev) > 0.06) this.lastPitch.set(jn.i, dev)
        }
        continue
      }
      if (!LEGATO.has(n.type) || f.midi === null) continue
      if (Math.abs(jn.time - t) > GOOD) continue
      const want = targetMidi(jn)!
      const ok = n.type === 'bend' ? f.midi >= want - 0.5 && f.midi < want + 1 : sameNote(f.midi, want)
      if (ok) {
        this.o.onHear?.(midiLabel(f.midi), true)
        this.judge.hit(jn, t, true)
      }
    }
  }

  /** 매 프레임: 음높이를 계속 잴지 정해요 (필요할 때만 켜서 폰이 덜 바빠요) */
  frame(t: number) {
    guitarInput.trackPitch = this.judge.around(t, 0.4).some((j) => LEGATO.has(j.note.type))
  }

  dispose() {
    this.offs.forEach((f) => f())
    guitarInput.trackPitch = false
  }
}
