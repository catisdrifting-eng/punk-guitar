/**
 * 싱크 맞추기 (PLAN.md 4-9)
 * 딸깍 소리에 맞춰 8번 탭하면, 평균 차이를 오프셋으로 저장해요.
 * 블루투스 이어폰은 소리가 늦게 들려서 꼭 필요해요.
 */
import { useEffect, useRef, useState } from 'react'
import { Band, Scheduler, nativeContext, setMasterVolume, startAudio, type BandEvent } from '../audio/engine'
import { AudioClock } from '../game/clock'
import { getState, setSyncOffset, useStore } from '../lib/storage'
import StampButton from '../components/StampButton'
import './SyncScreen.css'

const BPM = 90
const NEED = 8

interface Props {
  onBack: () => void
}

export default function SyncScreen({ onBack }: Props) {
  const saved = useStore((s) => s.syncOffsetMs)
  const [phase, setPhase] = useState<'idle' | 'run' | 'done'>('idle')
  const [taps, setTaps] = useState(0)
  const [result, setResult] = useState<number | null>(null)
  const [beat, setBeat] = useState(-1)
  const ref = useRef<{ band: Band; sched: Scheduler; clock: AudioClock; t0: number; diffs: number[]; raf: number } | null>(null)

  const stop = () => {
    const r = ref.current
    if (!r) return
    cancelAnimationFrame(r.raf)
    r.sched.stop()
    const band = r.band
    setTimeout(() => band.dispose(), 400)
    ref.current = null
  }

  useEffect(() => stop, [])

  const begin = async () => {
    stop()
    await startAudio()
    setMasterVolume(getState().settings.volume)
    const band = new Band()
    const spb = 60 / BPM
    const events: BandEvent[] = []
    for (let i = 0; i < 4 + 20; i++) events.push({ beat: i, kind: i % 4 === 0 ? 'stickHi' : 'stick' })
    const t0 = nativeContext().currentTime + 0.5
    const sched = new Scheduler(events, band, t0, spb)
    sched.start()
    const clock = new AudioClock()
    const r = { band, sched, clock, t0, diffs: [] as number[], raf: 0 }
    ref.current = r
    setTaps(0)
    setResult(null)
    setPhase('run')
    const loop = () => {
      const t = clock.now() - t0
      const b = Math.floor(t / spb)
      setBeat(b)
      if (b >= 24) {
        finish()
        return
      }
      r.raf = requestAnimationFrame(loop)
    }
    r.raf = requestAnimationFrame(loop)
  }

  const finish = () => {
    const r = ref.current
    if (!r) return
    const d = [...r.diffs].sort((a, b) => a - b)
    stop()
    if (d.length < 4) {
      setPhase('idle')
      return
    }
    // 너무 튀는 값은 빼고 평균 (가운데 값들만)
    const cut = Math.floor(d.length / 4)
    const mid = d.slice(cut, d.length - cut)
    const avg = mid.reduce((a, b) => a + b, 0) / mid.length
    const ms = Math.round(avg * 1000)
    setResult(ms)
    setSyncOffset(ms)
    setPhase('done')
  }

  const onTap = (e: React.PointerEvent) => {
    e.preventDefault()
    const r = ref.current
    if (!r || phase !== 'run') return
    const spb = 60 / BPM
    const t = r.clock.heardAt(e.timeStamp) - r.t0
    const nearest = Math.round(t / spb)
    if (nearest < 4) return // 카운트 동안은 듣기만
    const diff = t - nearest * spb
    if (Math.abs(diff) > spb * 0.45) return
    r.diffs.push(diff)
    setTaps(r.diffs.length)
    if (r.diffs.length >= NEED) finish()
  }

  const describe = (ms: number) =>
    Math.abs(ms) < 15 ? '거의 딱 맞아요!' : ms > 0 ? `소리가 ${ms}ms 늦게 들려요. 맞춰 둘게요` : `${-ms}ms 일찍 치는 편이에요. 맞춰 둘게요`

  return (
    <main className="sync paper-noise">
      <section className="sync__info">
        <h1 className="sync__title">싱크 맞추기</h1>
        <p className="sync__memo">딸깍 소리에 맞춰 오른쪽을 {NEED}번 탭해요</p>
        <p className="sync__small">
          화면 말고 <b>소리</b>에 맞춰요. 블루투스 이어폰을 쓰면 꼭 해 주세요.
          <br />
          지금 값: <b>{saved}ms</b>
        </p>
        <div className="sync__buttons">
          <StampButton onClick={onBack}>돌아가기</StampButton>
          {saved !== 0 && phase !== 'run' && <StampButton onClick={() => setSyncOffset(0)}>0으로</StampButton>}
        </div>
      </section>

      <section className={`sync__pad ${phase === 'run' ? 'is-run' : ''}`} onPointerDown={onTap}>
        {phase === 'idle' && (
          <StampButton tone="pink" size="lg" onClick={begin}>
            시작
          </StampButton>
        )}
        {phase === 'run' && (
          <>
            <div className="sync__dots" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={beat >= 0 && ((beat % 4) + 4) % 4 === i ? 'is-on' : ''} />
              ))}
            </div>
            <p className="sync__count">{beat < 4 ? '잘 듣고…' : `여기를 탭! ${taps} / ${NEED}`}</p>
          </>
        )}
        {phase === 'done' && result !== null && (
          <div className="sync__done">
            <span className="sync__stamp">{result}ms</span>
            <p>{describe(result)}</p>
            <StampButton onClick={begin}>다시 재기</StampButton>
          </div>
        )}
      </section>
    </main>
  )
}
