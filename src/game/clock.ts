/**
 * 오디오 시계 (PLAN.md 6.2-1, 6.2-2)
 *
 * 박자와 판정은 전부 AudioContext 시각으로 계산해요.
 * - 화면: 매 프레임 '지금 들리는 오디오 시각'을 읽어서 노트 위치를 정해요.
 * - 터치: 이벤트가 생긴 순간(event.timeStamp)을 오디오 시각으로 바꿔서 판정해요.
 *
 * 브라우저가 알려주는 출력 지연(스피커까지 걸리는 시간)도 빼요.
 * 블루투스처럼 브라우저도 모르는 지연은 '싱크 맞추기' 값으로 보정해요.
 */
import { nativeContext } from '../audio/engine'

export class AudioClock {
  private ctx: AudioContext
  private offset = 0 // 오디오 시각 - 성능 시각(초)
  private ready = false
  private lastCt = -1

  constructor() {
    this.ctx = nativeContext()
  }

  private latency(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number }
    const out = typeof c.outputLatency === 'number' && c.outputLatency > 0 ? c.outputLatency : 0
    return (c.baseLatency || 0) + out
  }

  /** 성능 시각(ms, performance.now / event.timeStamp)을 '들리는' 오디오 시각(초)으로 바꿔요 */
  heardAt(perfMs: number): number {
    const c = this.ctx
    if (typeof c.getOutputTimestamp === 'function') {
      const ts = c.getOutputTimestamp()
      if (ts.performanceTime && ts.performanceTime > 0 && ts.contextTime && ts.contextTime > 0) {
        return ts.contextTime + (perfMs - ts.performanceTime) / 1000
      }
    }
    // 대신 쓰는 방법: currentTime과 performance.now를 같이 재서 부드럽게 맞춰요.
    const nowPerf = performance.now()
    const ct = c.currentTime
    if (ct !== this.lastCt) {
      const cand = ct - this.latency() - nowPerf / 1000
      if (!this.ready || Math.abs(cand - this.offset) > 0.04) {
        this.offset = cand
        this.ready = true
      } else {
        this.offset += (cand - this.offset) * 0.08
      }
      this.lastCt = ct
    }
    return perfMs / 1000 + this.offset
  }

  /** 지금 들리는 오디오 시각 */
  now(): number {
    return this.heardAt(performance.now())
  }

  /** 소리를 예약할 때 쓰는 오디오 시각 (스피커 지연 전) */
  scheduleNow(): number {
    return this.ctx.currentTime
  }

  /** 일시정지 뒤에는 다시 맞춰요 */
  reset() {
    this.ready = false
    this.lastCt = -1
  }

  get running(): boolean {
    return this.ctx.state === 'running'
  }
}
