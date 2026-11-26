/**
 * 판정 (PLAN.md 3.1, 6.2-3)
 * 시간은 전부 '곡 시각'(초): 0박 = 0초. 입력 시각은 오디오 시계에서 싱크 값을 빼서 들어와요.
 */
import type { Note, Stage, StrumNote, VibratoNote } from '../data/types'
import { CHORDS, idx, shapeMatches } from '../data/chords'

/** 파워코드 (E5, G5f 같은 것) */
export const isPower = (id: string) => /5/.test(id)

export const PERFECT = 0.05
export const GOOD = 0.11

export type Grade = 'perfect' | 'good' | 'miss'

export interface JNote {
  i: number
  note: Note
  time: number
  end: number
  grade: Grade | null
  /** 판정 종류 표시용 */
  why?: string
  // 비브라토 진행 상황
  heldOk?: boolean
  wiggles?: number
}

export interface JudgeEvent {
  jn: JNote
  grade: Grade
  delta: number
  /** 이미 판정한 노트의 등급을 바꾼 경우 (쓸기 끝에 안 치는 줄을 건드림) */
  amended?: boolean
}

/** 손 상태: 줄마다 누른 프렛 (안 누르면 없음) + 코드 버튼 */
export interface Held {
  frets: Map<number, number>
  chord: string | null
}

export class Judge {
  readonly notes: JNote[]
  readonly rests: JNote[]
  counts = { perfect: 0, good: 0, miss: 0 }
  combo = 0
  maxCombo = 0
  private cursor = 0
  readonly lastTime: number
  /** 실제 기타 모드: 소리를 분석하는 시간만큼 미스 판정을 늦춰요 */
  missDelay = 0

  constructor(
    stage: Stage,
    readonly secPerBeat: number,
    private onJudge: (e: JudgeEvent) => void,
    private onRestBreak: (jn: JNote) => void = () => {},
  ) {
    const all = [...stage.notes].sort((a, b) => a.beat - b.beat)
    this.notes = []
    this.rests = []
    all.forEach((note, i) => {
      const time = note.beat * secPerBeat
      const len = note.type === 'vibrato' ? note.beats : note.type === 'rest' ? note.beats ?? 1 : 0
      const jn: JNote = { i, note, time, end: time + len * secPerBeat, grade: null }
      if (note.type === 'rest') this.rests.push(jn)
      else this.notes.push(jn)
    })
    const last = all[all.length - 1]
    this.lastTime = last ? last.beat * secPerBeat + (last.type === 'vibrato' ? last.beats * secPerBeat : 0) : 0
  }

  get total() {
    return this.notes.length
  }

  get judgedCount() {
    return this.counts.perfect + this.counts.good + this.counts.miss
  }

  accuracy(): number {
    if (!this.total) return 0
    return (this.counts.perfect + this.counts.good * 0.6) / this.total
  }

  /** 지금까지 판정한 것만으로 본 정확도 (플레이 중 표시용) */
  runningAccuracy(): number {
    const n = this.judgedCount
    if (!n) return 1
    return (this.counts.perfect + this.counts.good * 0.6) / n
  }

  private grade(jn: JNote, g: Grade, delta: number, why?: string) {
    jn.grade = g
    jn.why = why
    this.counts[g]++
    if (g === 'miss') this.combo = 0
    else {
      this.combo++
      this.maxCombo = Math.max(this.maxCombo, this.combo)
    }
    this.onJudge({ jn, grade: g, delta })
  }

  private byTime(d: number): Grade {
    const a = Math.abs(d)
    return a <= PERFECT ? 'perfect' : a <= GOOD ? 'good' : 'miss'
  }

  /** 시간 안에 있는 아직 안 친 노트 중 가장 가까운 것 */
  nearest(t: number, ok: (jn: JNote) => boolean): JNote | null {
    return this.find(t, ok)
  }

  /** 실제 기타 모드: 맞는 소리면 시간으로 등급, 틀린 소리면 미스. cap이 있으면 그 등급까지만 */
  hit(jn: JNote, t: number, right: boolean, why?: string, cap?: 'good') {
    if (jn.grade) return
    if (!right) return this.grade(jn, 'miss', t - jn.time, why)
    let g = this.byTime(t - jn.time)
    if (cap === 'good' && g === 'perfect') g = 'good'
    this.grade(jn, g, t - jn.time, cap ? why : undefined)
  }

  /** 다가오는 노트들 (앞뒤 range초 안) */
  around(t: number, range: number): JNote[] {
    const out: JNote[] = []
    for (let k = this.cursor; k < this.notes.length; k++) {
      const jn = this.notes[k]
      if (jn.time - t > range) break
      if (!jn.grade && jn.end + range >= t) out.push(jn)
    }
    return out
  }

  private find(t: number, ok: (jn: JNote) => boolean): JNote | null {
    let best: JNote | null = null
    let bestD = Infinity
    for (let k = this.cursor; k < this.notes.length; k++) {
      const jn = this.notes[k]
      if (jn.time - t > GOOD) break
      if (jn.grade || !ok(jn)) continue
      const d = Math.abs(jn.time - t)
      if (d <= GOOD && d < bestD) {
        best = jn
        bestD = d
      }
    }
    return best
  }

  /** 매 프레임: 지나간 노트는 미스, 비브라토는 끝날 때 판정 */
  update(t: number) {
    while (this.cursor < this.notes.length && this.notes[this.cursor].grade) this.cursor++
    for (let k = this.cursor; k < this.notes.length; k++) {
      const jn = this.notes[k]
      if (jn.time - t > GOOD) break
      if (jn.grade) continue
      if (jn.note.type === 'vibrato') {
        if (t >= jn.end + this.missDelay) {
          const g: Grade = jn.heldOk ? ((jn.wiggles ?? 0) >= 2 ? 'perfect' : 'good') : 'miss'
          this.grade(jn, g, 0, g === 'good' ? '흔들기' : undefined)
        }
        continue
      }
      if (t - jn.time > GOOD + this.missDelay) this.grade(jn, 'miss', t - jn.time)
    }
  }

  /** 다가오는 노트 (힌트용). 이미 친 건 건너뛰어요 */
  upcoming(t: number): JNote | null {
    for (let k = this.cursor; k < this.notes.length; k++) {
      const jn = this.notes[k]
      if (!jn.grade && jn.time > t - GOOD) return jn
    }
    return null
  }

  /** 탭 위치가 애매할 때 고를 줄: 지금 칠 노트들의 줄 */
  wantedStrings(t: number): number[] {
    const out: number[] = []
    for (let k = this.cursor; k < this.notes.length; k++) {
      const jn = this.notes[k]
      if (jn.time - t > GOOD * 2) break
      if (!jn.grade && 'string' in jn.note && Math.abs(jn.time - t) <= GOOD * 2) out.push(jn.note.string)
    }
    return out
  }

  /** 쉼표에 쳤는지 */
  checkRest(t: number) {
    for (const r of this.rests) {
      if (t > r.time + GOOD && t < r.end - GOOD) {
        this.combo = 0
        this.onRestBreak(r)
        return true
      }
    }
    return false
  }

  /** 줄 튕기기 */
  pick(string: number, fret: number, t: number) {
    const jn = this.find(t, (j) => j.note.type === 'pick' && j.note.string === string)
    if (!jn) {
      if (this.find(t, (j) => j.note.type === 'pick') === null) this.checkRest(t)
      return
    }
    const n = jn.note as { fret: number }
    if (n.fret !== fret) {
      this.grade(jn, 'miss', t - jn.time, '프렛')
      return
    }
    this.grade(jn, this.byTime(t - jn.time), t - jn.time)
  }

  /** 쓸기. 판정한 노트를 돌려줘서, 쓸기가 끝난 뒤 안 치는 줄 검사를 해요 */
  strum(dir: 'down' | 'up', bridge: boolean, held: Held, mode: string, t: number): JNote | null {
    const jn = this.find(t, (j) => j.note.type === 'strum')
    if (!jn) {
      this.checkRest(t)
      return null
    }
    const n = jn.note as StrumNote
    const chord = CHORDS[n.chord]
    let right = true
    if (mode === 'button') right = held.chord === n.chord || (n.chord === 'open' && !held.chord)
    else if (mode === 'shape' || mode === 'fret') right = chord ? shapeMatches(chord, held.frets) : true
    if (!right) {
      this.grade(jn, 'miss', t - jn.time, '코드')
      return null
    }
    let g = this.byTime(t - jn.time)
    let why: string | undefined
    if (g === 'perfect' && dir !== n.dir) {
      g = 'good'
      why = '방향'
    }
    if (g === 'perfect' && !!n.mute !== bridge) {
      g = 'good'
      why = n.mute ? '팜뮤트' : '브리지'
    }
    this.grade(jn, g, t - jn.time, why)
    return jn
  }

  /** 쓸기가 끝났을 때: 안 치는 줄(x)을 지나갔으면 퍼펙트 → 굿 */
  strumEnd(jn: JNote, crossed: Set<number>) {
    if (jn.grade !== 'perfect' || jn.note.type !== 'strum') return false
    const chord = CHORDS[jn.note.chord]
    if (!chord) return false
    // 파워코드는 나머지 줄을 손가락으로 막고 치니까 x 줄 검사를 안 해요 (PLAN.md 9.1)
    if (isPower(chord.id)) return false
    for (const s of crossed) {
      if (chord.frets[idx(s)] < 0) {
        this.counts.perfect--
        this.counts.good++
        jn.grade = 'good'
        jn.why = 'x 줄'
        this.onJudge({ jn, grade: 'good', delta: 0, amended: true })
        return true
      }
    }
    return false
  }

  /** 해머온(누르기), 풀오프(떼기) */
  legato(kind: 'hammer' | 'pull', string: number, fret: number, t: number) {
    const jn = this.find(t, (j) => j.note.type === kind && j.note.string === string)
    if (!jn) return false
    const n = jn.note as { fret: number }
    if (n.fret !== fret) return false
    this.grade(jn, this.byTime(t - jn.time), t - jn.time)
    return true
  }

  slide(string: number, toFret: number, t: number) {
    const jn = this.find(t, (j) => j.note.type === 'slide' && j.note.string === string)
    if (!jn || jn.note.type !== 'slide') return false
    if (jn.note.toFret !== toFret) return false
    this.grade(jn, this.byTime(t - jn.time), t - jn.time)
    return true
  }

  bend(string: number, fret: number, t: number): number | null {
    const jn = this.find(t, (j) => j.note.type === 'bend' && j.note.string === string)
    if (!jn || jn.note.type !== 'bend') return null
    if (jn.note.fret !== fret) return null
    this.grade(jn, this.byTime(t - jn.time), t - jn.time)
    return jn.note.semitones
  }

  /** 비브라토: 노트 시간 동안 그 자리를 누르고 흔들기 */
  vibratoTrack(held: Held, t: number, wiggled: { string: number } | null) {
    for (let k = this.cursor; k < this.notes.length; k++) {
      const jn = this.notes[k]
      if (jn.time - t > GOOD) break
      if (jn.grade || jn.note.type !== 'vibrato') continue
      const n = jn.note as VibratoNote
      const onIt = held.frets.get(n.string) === n.fret
      if (t <= jn.time + GOOD && onIt) jn.heldOk = true
      if (t > jn.time + GOOD && !onIt && jn.heldOk && t < jn.end - GOOD) jn.heldOk = false
      if (wiggled && wiggled.string === n.string && onIt && t >= jn.time - GOOD) jn.wiggles = (jn.wiggles ?? 0) + 1
    }
  }

  /** 구간(2마디)별로 잃은 점수: 가장 많이 틀린 구간 찾기용 */
  worstSection(): { from: number; to: number } | null {
    const lost = new Map<number, number>()
    for (const jn of this.notes) {
      const sec = Math.max(0, Math.floor((jn.note.beat - 4) / 8))
      const l = jn.grade === 'perfect' ? 0 : jn.grade === 'good' ? 0.4 : 1
      lost.set(sec, (lost.get(sec) ?? 0) + l)
    }
    let best = -1
    let bestL = 0
    for (const [s, l] of lost) {
      if (l > bestL) {
        bestL = l
        best = s
      }
    }
    if (best < 0) return null
    // 0마디는 카운트라서, 1마디부터 세요
    return { from: best * 2 + 1, to: best * 2 + 2 }
  }
}
