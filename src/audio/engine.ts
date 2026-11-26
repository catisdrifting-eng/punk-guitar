/**
 * 소리 엔진 (PLAN.md 6.2-8): Tone.js로 합성해요.
 * 기타는 줄마다 신스 하나(같은 줄을 다시 치면 앞 소리가 끊겨요, 실제 기타처럼),
 * 반주는 드럼과 베이스예요.
 */
import * as Tone from 'tone'
import { midiOf } from '../data/chords'

let started = false

/** '시작' 같은 첫 터치에서 불러요. iOS는 이때만 소리를 켤 수 있어요. */
export async function startAudio(): Promise<boolean> {
  try {
    if (!started) {
      Tone.getContext().lookAhead = 0
      await Tone.start()
      started = true
    } else if (Tone.getContext().state !== 'running') {
      await Tone.getContext().resume()
    }
    return Tone.getContext().state === 'running'
  } catch {
    return false
  }
}

/** Tone 안의 진짜 AudioContext (오디오 시계를 읽을 때 써요) */
export function nativeContext(): AudioContext {
  const raw = Tone.getContext().rawContext as unknown as { _nativeAudioContext?: AudioContext }
  return raw._nativeAudioContext ?? (raw as unknown as AudioContext)
}

export function setMasterVolume(v: number) {
  Tone.getDestination().volume.value = v <= 0.001 ? -Infinity : Tone.gainToDb(v)
}

const freq = (midi: number) => Tone.Frequency(midi, 'midi').toFrequency()

/* ───────────── 기타 ───────────── */

export interface PlayOpts {
  mute?: boolean
  velocity?: number
  /** 소리 길이(초) */
  dur?: number
}

export class Guitar {
  readonly out: Tone.Gain
  private voices: Tone.MonoSynth[] = []
  private dist: Tone.Distortion
  private cab: Tone.Filter
  private current: number[] = [0, 0, 0, 0, 0, 0] // 줄마다 지금 midi
  private last: number[] = [0, 0, 0, 0, 0, 0] // 줄마다 마지막으로 예약한 시각 (빠르게 쓸 때 순서가 꼬이지 않게)

  /** 같은 줄의 예약 시각은 항상 앞으로만 가야 해요 (Tone.js 규칙) */
  private at(i: number, time: number): number {
    const t = Math.max(time, Tone.immediate(), this.last[i] + 0.002)
    this.last[i] = t
    return t
  }

  constructor(destination: Tone.InputNode = Tone.getDestination(), drive = 0.55) {
    this.out = new Tone.Gain(Tone.dbToGain(-9))
    this.cab = new Tone.Filter({ frequency: 3800, type: 'lowpass', rolloff: -24 })
    this.dist = new Tone.Distortion({ distortion: drive, oversample: 'none' })
    this.dist.connect(this.cab)
    this.cab.connect(this.out)
    this.out.connect(destination)
    for (let i = 0; i < 6; i++) {
      const v = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        envelope: { attack: 0.002, decay: 1.4, sustain: 0.05, release: 0.25 },
        filter: { Q: 1, type: 'lowpass', rolloff: -12 },
        filterEnvelope: { attack: 0.001, decay: 0.35, sustain: 0.35, release: 0.3, baseFrequency: 260, octaves: 3.6 },
        volume: -10,
      })
      v.connect(this.dist)
      this.voices.push(v)
    }
  }

  /** string: 1~6, fret: 0~ , time: 오디오 시각(초) */
  pick(string: number, fret: number, time: number, opts: PlayOpts = {}) {
    const v = this.voices[6 - string]
    const midi = midiOf(string, fret)
    this.current[6 - string] = midi
    if (opts.mute) {
      v.envelope.decay = 0.09
      v.filterEnvelope.octaves = 1.6
    } else {
      v.envelope.decay = 1.4
      v.filterEnvelope.octaves = 3.6
    }
    const dur = opts.dur ?? (opts.mute ? 0.12 : 1.2)
    try {
      v.triggerAttackRelease(freq(midi), dur, this.at(6 - string, time), opts.velocity ?? 0.9)
    } catch {
      /* 소리 하나 못 내도 게임은 계속 */
    }
  }

  /** frets: 6번→1번 줄, -1은 안 치는 줄 */
  strum(frets: number[], dir: 'down' | 'up', time: number, opts: PlayOpts = {}) {
    const order = [0, 1, 2, 3, 4, 5].filter((i) => frets[i] >= 0)
    if (dir === 'up') order.reverse()
    order.forEach((i, k) => {
      this.pick(6 - i, frets[i], time + k * 0.011, { ...opts, velocity: (opts.velocity ?? 0.85) * (dir === 'up' ? 0.8 : 1) })
    })
  }

  /** 안 치는 줄을 건드렸을 때 나는 탁한 소리 */
  thud(string: number, time: number) {
    this.pick(string, 1, time, { mute: true, velocity: 0.7, dur: 0.06 })
  }

  /** 줄에서 지금 나는 소리의 높이를 바꿔요 (해머온, 풀오프, 슬라이드) */
  legato(string: number, fret: number, time: number, glide = 0) {
    const v = this.voices[6 - string]
    const midi = midiOf(string, fret)
    this.current[6 - string] = midi
    const t = this.at(6 - string, time)
    if (glide > 0) {
      v.frequency.cancelScheduledValues(t)
      v.frequency.setValueAtTime(v.frequency.value, t)
      v.frequency.exponentialRampToValueAtTime(freq(midi), t + glide)
    } else {
      v.envelope.decay = 1.2
      v.triggerAttackRelease(freq(midi), 0.9, t, 0.55)
    }
  }

  /** 벤딩: 반음 몇 개만큼 올렸다가 유지 */
  bend(string: number, semitones: number, time: number) {
    const v = this.voices[6 - string]
    const t = this.at(6 - string, time)
    v.frequency.cancelScheduledValues(t)
    v.frequency.setValueAtTime(v.frequency.value, t)
    v.frequency.exponentialRampToValueAtTime(freq(this.current[6 - string] + semitones), t + 0.14)
  }

  /** 비브라토: 살짝 흔들기 */
  wiggle(string: number, time: number) {
    const v = this.voices[6 - string]
    const base = freq(this.current[6 - string])
    const t = this.at(6 - string, time)
    v.frequency.cancelScheduledValues(t)
    v.frequency.setValueAtTime(base, t)
    v.frequency.linearRampToValueAtTime(base * 1.02, t + 0.06)
    v.frequency.linearRampToValueAtTime(base, t + 0.12)
  }

  /** 줄을 손으로 막아서 소리 끄기 */
  stop(string: number, time: number) {
    this.voices[6 - string].triggerRelease(this.at(6 - string, time))
  }

  dispose() {
    this.voices.forEach((v) => v.dispose())
    this.dist.dispose()
    this.cab.dispose()
    this.out.dispose()
  }
}

/* ───────────── 드럼, 베이스 ───────────── */

export class Band {
  readonly out: Tone.Gain
  private kick: Tone.MembraneSynth
  private snare: Tone.NoiseSynth
  private snareBody: Tone.MembraneSynth
  private hat: Tone.NoiseSynth
  private hatFilter: Tone.Filter
  private bass: Tone.MonoSynth
  private stick: Tone.Synth

  constructor(destination: Tone.InputNode = Tone.getDestination()) {
    this.out = new Tone.Gain(1).connect(destination)
    this.kick = new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 6, envelope: { attack: 0.001, decay: 0.28, sustain: 0 }, volume: -6 }).connect(this.out)
    this.snare = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.16, sustain: 0 }, volume: -14 }).connect(this.out)
    this.snareBody = new Tone.MembraneSynth({ pitchDecay: 0.01, octaves: 2, envelope: { attack: 0.001, decay: 0.1, sustain: 0 }, volume: -16 }).connect(this.out)
    this.hatFilter = new Tone.Filter({ frequency: 8000, type: 'highpass' }).connect(this.out)
    this.hat = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.04, sustain: 0 }, volume: -22 }).connect(this.hatFilter)
    this.bass = new Tone.MonoSynth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.004, decay: 0.2, sustain: 0.5, release: 0.08 },
      filter: { Q: 2, type: 'lowpass' },
      filterEnvelope: { attack: 0.001, decay: 0.12, sustain: 0.3, baseFrequency: 120, octaves: 2.4 },
      volume: -15,
    }).connect(this.out)
    this.stick = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 }, volume: -10 }).connect(this.out)
  }

  hit(kind: DrumHit, time: number, midi = 40, dur = 0.2) {
    switch (kind) {
      case 'kick': this.kick.triggerAttackRelease('C1', 0.2, time); break
      case 'snare':
        this.snare.triggerAttackRelease(0.15, time)
        this.snareBody.triggerAttackRelease('G2', 0.1, time)
        break
      case 'hat': this.hat.triggerAttackRelease(0.03, time, 0.8); break
      case 'hatSoft': this.hat.triggerAttackRelease(0.03, time, 0.4); break
      case 'stick': this.stick.triggerAttackRelease('E6', 0.04, time, 0.9); break
      case 'stickHi': this.stick.triggerAttackRelease('A6', 0.04, time, 1); break
      case 'bass': this.bass.triggerAttackRelease(freq(midi), dur, time, 0.9); break
    }
  }

  dispose() {
    ;[this.kick, this.snare, this.snareBody, this.hat, this.hatFilter, this.bass, this.stick, this.out].forEach((n) => n.dispose())
  }
}

export type DrumHit = 'kick' | 'snare' | 'hat' | 'hatSoft' | 'stick' | 'stickHi' | 'bass'

export interface BandEvent {
  /** 박 */
  beat: number
  kind: DrumHit
  midi?: number
  /** 길이 (박) */
  beats?: number
}

/**
 * 반주 예약기: 오디오 시각을 기준으로 조금씩 앞서 예약해요.
 * 타이머는 '언제 예약할지'만 정하고, 소리 시각은 전부 오디오 시계에서 계산해요.
 */
export class Scheduler {
  private i = 0
  private timer: number | null = null

  constructor(
    private events: BandEvent[],
    private band: Band,
    /** 0박의 오디오 시각 */
    private t0: number,
    private secPerBeat: number,
  ) {}

  start() {
    this.tick()
    this.timer = window.setInterval(() => this.tick(), 40)
  }

  private tick() {
    const ctx = nativeContext()
    if (ctx.state !== 'running') return
    const horizon = ctx.currentTime + 0.3
    while (this.i < this.events.length) {
      const e = this.events[this.i]
      const t = this.t0 + e.beat * this.secPerBeat
      if (t > horizon) break
      if (t >= ctx.currentTime - 0.02) this.band.hit(e.kind, t, e.midi, (e.beats ?? 0.5) * this.secPerBeat)
      this.i++
    }
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }
}

/** 메뉴용 짧은 소리 (버튼 확인용) */
let uiGuitar: Guitar | null = null
export function uiGuitarInstance(): Guitar {
  if (!uiGuitar) uiGuitar = new Guitar()
  return uiGuitar
}
