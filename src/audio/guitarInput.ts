/**
 * 실제 기타 입력 (오디오 인터페이스 / 마이크)
 *
 * - 게임과 같은 AudioContext에 입력을 연결해서, 모든 시각이 같은 오디오 시계예요 (PLAN.md 6.2-1).
 * - 워클릿이 1024샘플마다 '첫 샘플의 오디오 시각'과 함께 보내 줘요. 그래서 줄을 친 순간을 샘플 단위로 알아요.
 * - 어택(줄 친 순간)을 찾고, 조금 뒤 소리로 음높이와 코드를 판별해요.
 */
import { nativeContext } from './engine'
import { chroma, hzToMidi, yin } from './dsp'

export interface Onset {
  /** 줄을 친 순간 (오디오 시각, 초) */
  time: number
  /** 음높이 (MIDI, 실수). 못 찾으면 null */
  midi: number | null
  /** 12음 세기 */
  chroma: Float32Array
  /** 세기 (0~1) */
  level: number
}

export interface PitchFrame {
  time: number
  midi: number | null
  level: number
}

type Listener<T> = (v: T) => void

const RING_SEC = 2
const CHROMA_N = 8192

class GuitarInput {
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private node: AudioWorkletNode | null = null
  private sink: GainNode | null = null
  private monitorGain: GainNode | null = null
  private moduleLoaded = false

  private sr = 48000
  private ring = new Float32Array(48000 * RING_SEC)
  private ringEnd = 0 // 지금까지 받은 샘플 수
  private ringStartTime = 0 // 샘플 0번의 오디오 시각

  // 어택 찾기
  private prevHp = 0
  private prevX = 0
  private hist: number[] = []
  private lastOnset = -1
  private noise = 1e-4
  private pending: number[] = []
  sensitivity = 0.5

  levelNow = 0
  trackPitch = false

  private onsetL = new Set<Listener<Onset>>()
  private pitchL = new Set<Listener<PitchFrame>>()

  get running() {
    return !!this.node
  }

  /** 입력 장치 목록 (권한을 받은 뒤에 이름이 보여요) */
  async devices(): Promise<MediaDeviceInfo[]> {
    try {
      return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput')
    } catch {
      return []
    }
  }

  async start(deviceId: string | null, channel: number): Promise<void> {
    this.stop()
    const ctx = nativeContext()
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('이 브라우저는 오디오 입력을 쓸 수 없어요')
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        // 기타 소리를 그대로 받으려고, 목소리용 처리는 다 꺼요
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: { ideal: 2 },
      },
    })
    if (!this.moduleLoaded) {
      await ctx.audioWorklet.addModule('/guitar-tap.worklet.js')
      this.moduleLoaded = true
    }
    this.sr = ctx.sampleRate
    this.ring = new Float32Array(Math.round(this.sr * RING_SEC))
    this.ringEnd = 0
    this.hist = []
    this.pending = []
    this.source = ctx.createMediaStreamSource(this.stream)
    this.node = new AudioWorkletNode(ctx, 'guitar-tap', { numberOfInputs: 1, numberOfOutputs: 1, processorOptions: { channel } })
    this.sink = ctx.createGain()
    this.sink.gain.value = 0
    this.source.connect(this.node)
    this.node.connect(this.sink)
    this.sink.connect(ctx.destination)
    this.node.port.onmessage = (e: MessageEvent<{ t: number; sr: number; data: Float32Array }>) => this.onChunk(e.data.t, e.data.data)
  }

  setChannel(channel: number) {
    this.node?.port.postMessage({ channel })
  }

  /** 내 기타 소리를 스피커로 듣기 (인터페이스에 다이렉트 모니터가 없을 때) */
  setMonitor(on: boolean) {
    const ctx = nativeContext()
    if (on && this.source && !this.monitorGain) {
      this.monitorGain = ctx.createGain()
      this.monitorGain.gain.value = 0.9
      this.source.connect(this.monitorGain).connect(ctx.destination)
    } else if (!on && this.monitorGain) {
      this.monitorGain.disconnect()
      this.monitorGain = null
    }
  }

  stop() {
    this.node?.port.close()
    this.node?.disconnect()
    this.source?.disconnect()
    this.sink?.disconnect()
    this.monitorGain?.disconnect()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.node = null
    this.source = null
    this.sink = null
    this.monitorGain = null
    this.stream = null
  }

  onOnset(l: Listener<Onset>) {
    this.onsetL.add(l)
    return () => this.onsetL.delete(l)
  }
  onPitch(l: Listener<PitchFrame>) {
    this.pitchL.add(l)
    return () => this.pitchL.delete(l)
  }

  /** 링 버퍼에서 시각 t부터 n샘플 꺼내기 */
  private slice(t: number, n: number): Float32Array | null {
    const start = Math.round((t - this.ringStartTime) * this.sr)
    if (start < this.ringEnd - this.ring.length || start + n > this.ringEnd) return null
    const out = new Float32Array(n)
    const L = this.ring.length
    for (let i = 0; i < n; i++) out[i] = this.ring[(((start + i) % L) + L) % L]
    return out
  }

  private onChunk(t: number, data: Float32Array) {
    // 시간 맞추기: 샘플 번호 0의 시각
    this.ringStartTime = t - this.ringEnd / this.sr
    const L = this.ring.length
    const base = this.ringEnd
    for (let i = 0; i < data.length; i++) this.ring[(base + i) % L] = data[i]
    this.ringEnd += data.length

    // 128샘플마다 세기를 재서 어택을 찾아요 (고역 강조: 줄을 칠 때 생기는 '착' 소리)
    const HOP = 128
    let peak = 0
    for (let h = 0; h < data.length; h += HOP) {
      let e = 0
      let firstLoud = -1
      for (let i = h; i < h + HOP; i++) {
        const x = data[i]
        const hp = x - this.prevX + 0.97 * this.prevHp
        this.prevX = x
        this.prevHp = hp
        e += hp * hp
        const ax = Math.abs(x)
        if (ax > peak) peak = ax
        if (firstLoud < 0 && ax > 0.02) firstLoud = i
      }
      e /= HOP
      const avg = this.hist.length ? this.hist.reduce((a, b) => a + b, 0) / this.hist.length : e
      this.hist.push(e)
      if (this.hist.length > 12) this.hist.shift()
      // 바닥 소음: 조용한 값은 바로 따라가고, 커질 때는 아주 천천히 (줄이 울리는 동안은 안 올라가요)
      this.noise = e < this.noise ? Math.max(e, 1e-9) : this.noise * 1.0008
      // 감도가 높을수록 작은 소리도 어택으로 봐요
      const k = 4 - this.sensitivity * 2.5
      const floor = Math.max(this.noise * (40 - this.sensitivity * 34), 1e-7)
      const time = t + (h + (firstLoud >= h && firstLoud < h + HOP ? firstLoud - h : 0)) / this.sr
      if (e > floor && e > avg * k && time - this.lastOnset > 0.07) {
        this.lastOnset = time
        this.pending.push(time)
      }
    }
    this.levelNow = Math.max(peak, this.levelNow * 0.85)

    // 어택 뒤 소리가 충분히 모이면 판별
    const endTime = this.ringStartTime + this.ringEnd / this.sr
    while (this.pending.length) {
      const on = this.pending[0]
      // 코드는 낮은 음까지 구분하려고 긴 창(약 0.17초)을 써요. 판정 시각은 어택 시각 그대로예요.
      const pitchStart = on + 0.03
      const need = on + 0.02 + CHROMA_N / this.sr
      if (endTime < need) break
      this.pending.shift()
      const pw = this.slice(pitchStart, 2048)
      const cw = this.slice(on + 0.02, CHROMA_N)
      if (!pw || !cw) continue
      const hz = yin(pw, this.sr)
      let lv = 0
      for (let i = 0; i < pw.length; i++) lv = Math.max(lv, Math.abs(pw[i]))
      const ev: Onset = { time: on, midi: hz ? hzToMidi(hz) : null, chroma: chroma(cw, this.sr), level: lv }
      this.onsetL.forEach((l) => l(ev))
    }

    // 계속 음높이 재기 (해머온, 슬라이드, 벤딩, 비브라토 때만)
    if (this.trackPitch && this.pitchL.size) {
      const tEnd = endTime - 2048 / this.sr
      const w = this.slice(tEnd, 2048)
      if (w) {
        let lv = 0
        for (let i = 0; i < w.length; i++) lv = Math.max(lv, Math.abs(w[i]))
        const hz = lv > 0.01 ? yin(w, this.sr, 70, 1400, 0.2) : null
        const fr: PitchFrame = { time: tEnd + 1024 / this.sr, midi: hz ? hzToMidi(hz) : null, level: lv }
        this.pitchL.forEach((l) => l(fr))
      }
    }
  }
}

/** 앱 전체에서 하나만 써요 (한 번 연결하면 화면을 옮겨도 그대로) */
export const guitarInput = new GuitarInput()
