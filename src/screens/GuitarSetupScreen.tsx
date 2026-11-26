/**
 * 기타 연결 (실제 기타 모드, PLAN.md 7단계)
 * 오디오 인터페이스를 고르고, 소리가 들어오는지 보고, 튜닝하고, 지연을 맞춰요.
 */
import { useEffect, useRef, useState } from 'react'
import { guitarInput } from '../audio/guitarInput'
import { Band, Scheduler, nativeContext, startAudio, type BandEvent } from '../audio/engine'
import { NOTE_LETTERS, NOTE_NAMES } from '../audio/dsp'
import { OPEN_MIDI, STRING_NAMES } from '../data/chords'
import { setGuitarOffset, updateSettings, useStore } from '../lib/storage'
import StampButton from '../components/StampButton'
import './GuitarSetupScreen.css'

interface Props {
  onBack: () => void
}

const CAL_BPM = 90
const CAL_NEED = 8

export default function GuitarSetupScreen({ onBack }: Props) {
  const s = useStore((st) => st.settings)
  const offset = useStore((st) => st.guitarOffsetMs)
  const [connected, setConnected] = useState(guitarInput.running)
  const [err, setErr] = useState<string | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [tune, setTune] = useState<{ midi: number } | null>(null)
  const [hit, setHit] = useState(0)
  const [cal, setCal] = useState<{ phase: 'idle' | 'run' | 'done'; n: number; ms?: number }>({ phase: 'idle', n: 0 })
  const bar = useRef<HTMLDivElement>(null)
  const calRef = useRef<{ band: Band; sched: Scheduler; t0: number; diffs: number[]; timer: number } | null>(null)

  const connect = async (deviceId = s.guitarDevice, channel = s.guitarChannel) => {
    setErr(null)
    try {
      await startAudio()
      await guitarInput.start(deviceId, channel)
      guitarInput.sensitivity = s.guitarSensitivity
      guitarInput.setMonitor(s.guitarMonitor)
      setConnected(true)
      setDevices(await guitarInput.devices())
    } catch (e) {
      setConnected(false)
      const name = (e as Error)?.name
      setErr(
        name === 'NotAllowedError'
          ? '마이크 권한이 꺼져 있어요. 브라우저 설정에서 이 사이트의 마이크를 허용해 주세요'
          : name === 'OverconstrainedError'
            ? '고른 장치를 찾지 못했어요. 다른 장치를 골라 주세요'
            : '입력을 열지 못했어요. 인터페이스 연결을 확인해 주세요',
      )
    }
  }

  // 들어오는 소리: 소리 크기 막대, 튜너, 어택 표시
  useEffect(() => {
    if (!connected) return
    guitarInput.trackPitch = true
    let lastTune = 0
    const offP = guitarInput.onPitch((f) => {
      const now = performance.now()
      if (now - lastTune < 80) return
      lastTune = now
      setTune(f.midi !== null && f.level > 0.01 ? { midi: f.midi } : null)
    })
    const offO = guitarInput.onOnset((o) => {
      setHit((h) => h + 1)
      const c = calRef.current
      if (c) {
        const spb = 60 / CAL_BPM
        const t = o.time - c.t0
        const k = Math.round(t / spb)
        if (k >= 4) {
          const d = t - k * spb
          if (Math.abs(d) < spb * 0.45) {
            c.diffs.push(d)
            setCal({ phase: 'run', n: c.diffs.length })
            if (c.diffs.length >= CAL_NEED) finishCal()
          }
        }
      }
    })
    let raf = 0
    const loop = () => {
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, guitarInput.levelNow * 2.5)})`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      offP()
      offO()
      cancelAnimationFrame(raf)
      guitarInput.trackPitch = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected])

  useEffect(() => () => stopCal(), [])

  const stopCal = () => {
    const c = calRef.current
    if (!c) return
    c.sched.stop()
    clearTimeout(c.timer)
    const band = c.band
    setTimeout(() => band.dispose(), 400)
    calRef.current = null
  }

  const startCal = async () => {
    stopCal()
    await startAudio()
    const band = new Band()
    const ev: BandEvent[] = []
    for (let i = 0; i < 4 + 24; i++) ev.push({ beat: i, kind: i % 4 === 0 ? 'stickHi' : 'stick' })
    const t0 = nativeContext().currentTime + 0.5
    const spb = 60 / CAL_BPM
    const sched = new Scheduler(ev, band, t0, spb)
    sched.start()
    // 끝나는 시점(UI용 타이머: 박자 계산과는 상관없어요)
    const timer = window.setTimeout(() => finishCal(), (0.5 + 28 * spb) * 1000 + 300)
    calRef.current = { band, sched, t0, diffs: [], timer }
    setCal({ phase: 'run', n: 0 })
  }

  const finishCal = () => {
    const c = calRef.current
    if (!c) return
    const d = [...c.diffs].sort((a, b) => a - b)
    stopCal()
    if (d.length < 4) {
      setCal({ phase: 'idle', n: 0 })
      setErr('어택을 충분히 못 들었어요. 감도를 올리거나 더 세게 쳐 보세요')
      return
    }
    const cut = Math.floor(d.length / 4)
    const mid = d.slice(cut, d.length - cut)
    const ms = Math.round((mid.reduce((a, b) => a + b, 0) / mid.length) * 1000)
    setGuitarOffset(ms)
    setCal({ phase: 'done', n: d.length, ms })
  }

  // 튜너: 가장 가까운 빈 줄
  const nearest = tune
    ? OPEN_MIDI.map((m, i) => ({ i, d: tune.midi - m })).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0]
    : null
  const cents = tune ? Math.round((tune.midi - Math.round(tune.midi)) * 100) : 0
  const r = tune ? Math.round(tune.midi) : 0

  return (
    <main className="gsetup paper-noise">
      <header className="gsetup__bar">
        <StampButton onClick={onBack}>‹ 뒤로</StampButton>
        <h1 className="gsetup__title">기타 연결</h1>
        <span className="gsetup__space" />
        <StampButton
          tone={s.inputSource === 'guitar' ? 'pink' : 'paper'}
          selected={s.inputSource === 'guitar'}
          disabled={!connected && s.inputSource !== 'guitar'}
          onClick={() => updateSettings({ inputSource: s.inputSource === 'guitar' ? 'screen' : 'guitar' })}
        >
          {s.inputSource === 'guitar' ? '실제 기타로 플레이: 켜짐' : '실제 기타로 플레이'}
        </StampButton>
      </header>

      <div className="gsetup__grid">
        <section className="gsetup__card">
          <h2>1. 연결</h2>
          {!connected ? (
            <>
              <p>오디오 인터페이스를 폰에 꽂고, 기타를 입력 1에 연결해요. 헤드폰은 인터페이스에 꽂으면 소리가 늦지 않아요.</p>
              <StampButton tone="pink" onClick={() => connect()}>
                기타 연결하기
              </StampButton>
            </>
          ) : (
            <>
              <label className="gsetup__field">
                입력 장치
                <select
                  value={s.guitarDevice ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null
                    updateSettings({ guitarDevice: id })
                    void connect(id)
                  }}
                >
                  <option value="">기본 입력</option>
                  {devices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `입력 ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
              <div className="gsetup__row">
                <span>채널</span>
                {[0, 1].map((c) => (
                  <StampButton
                    key={c}
                    selected={s.guitarChannel === c}
                    onClick={() => {
                      updateSettings({ guitarChannel: c })
                      guitarInput.setChannel(c)
                    }}
                  >
                    {c + 1}번
                  </StampButton>
                ))}
              </div>
              <div className="gsetup__meter" aria-label="들어오는 소리 크기">
                <div ref={bar} className="gsetup__level" />
              </div>
              <p>줄을 치면 막대가 움직여야 해요. 안 움직이면 채널이나 인터페이스의 입력 크기(GAIN)를 바꿔 보세요.</p>
            </>
          )}
          {err && <p className="gsetup__err">{err}</p>}
        </section>

        <section className="gsetup__card">
          <h2>2. 튜너</h2>
          <div className="gsetup__tuner">
            <span key={hit} className="gsetup__note">
              {tune ? NOTE_LETTERS[((r % 12) + 12) % 12] : '—'}
              <small>{tune ? NOTE_NAMES[((r % 12) + 12) % 12] : ''}</small>
            </span>
            <div className="gsetup__needle">
              <span className="gsetup__center" />
              {tune && <span className={`gsetup__dot ${Math.abs(cents) <= 8 ? 'is-ok' : ''}`} style={{ left: `${50 + cents}%` }} />}
            </div>
            <p>
              {nearest && Math.abs(nearest.d) < 2
                ? `${6 - nearest.i}번 줄(${STRING_NAMES[nearest.i]}) ${Math.abs(cents) <= 8 ? '딱 맞아요!' : cents > 0 ? '조금 높아요 ↓ 풀기' : '조금 낮아요 ↑ 감기'}`
                : connected
                  ? '빈 줄을 하나씩 쳐 보세요 (E A D G B E)'
                  : '먼저 연결해 주세요'}
            </p>
          </div>
        </section>

        <section className="gsetup__card">
          <h2>3. 감도</h2>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.guitarSensitivity}
            onChange={(e) => {
              const v = Number(e.target.value)
              updateSettings({ guitarSensitivity: v })
              guitarInput.sensitivity = v
            }}
            aria-label="감도"
          />
          <p>
            칠 때마다 아래 '팅!'이 한 번씩 찍히면 좋아요. 안 찍히면 올리고, 안 쳤는데 찍히면 내려요.{' '}
            <b key={hit} className="gsetup__ting">
              {hit ? `팅! ×${hit}` : ''}
            </b>
          </p>
          <div className="gsetup__row">
            <span>내 기타 소리 폰으로 듣기</span>
            <StampButton
              selected={s.guitarMonitor}
              onClick={() => {
                updateSettings({ guitarMonitor: !s.guitarMonitor })
                guitarInput.setMonitor(!s.guitarMonitor)
              }}
            >
              {s.guitarMonitor ? '켜짐' : '꺼짐'}
            </StampButton>
          </div>
          <p>인터페이스에 헤드폰을 꽂았다면 꺼 두세요 (폰을 거치면 소리가 늦어요)</p>
        </section>

        <section className="gsetup__card">
          <h2>4. 지연 맞추기</h2>
          <p>딸깍 소리에 맞춰 6번 줄(빈 줄)을 {CAL_NEED}번 쳐요. 지금 값: <b>{offset}ms</b></p>
          {cal.phase === 'run' ? (
            <p className="gsetup__cal">
              {cal.n < 1 ? '네 번 듣고 치기 시작…' : `${cal.n} / ${CAL_NEED}`}
            </p>
          ) : (
            <StampButton tone="pink" disabled={!connected} onClick={startCal}>
              {cal.phase === 'done' ? `다시 재기 (${cal.ms}ms)` : '시작'}
            </StampButton>
          )}
        </section>
      </div>
    </main>
  )
}
