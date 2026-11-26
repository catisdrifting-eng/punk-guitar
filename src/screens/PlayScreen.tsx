/**
 * 플레이 화면 (PLAN.md 4-5, 4.1)
 * 위: 얇은 바 / 가운데: 노트 길(PixiJS) / 아래: 입력 영역
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { InputMode, Stage } from '../data/types'
import { CHORDS, detectChord, idx } from '../data/chords'
import { Band, Guitar, Scheduler, nativeContext, setMasterVolume, startAudio } from '../audio/engine'
import { buildBacking } from '../audio/backing'
import { AudioClock } from '../game/clock'
import { Judge, isPower, type JNote, type JudgeEvent } from '../game/judge'
import { LaneRenderer } from '../game/renderer'
import InputPad, { chordSpots, fretWindow, type PadEvent, type PadHandle, type PadHint } from '../game/InputPad'
import { getState, useStore } from '../lib/storage'
import { starsFor, type PlayResult } from '../lib/score'
import { allowSleep, keepAwake } from '../lib/wakeLock'
import { buzz } from '../lib/vibrate'
import { useIsPortrait } from '../lib/useIsPortrait'
import { useReducedEffects } from '../lib/useReducedEffects'
import StampButton from '../components/StampButton'
import GuitarPanel, { describeNote } from '../game/GuitarPanel'
import { GuitarJudge } from '../game/guitarJudge'
import { guitarInput } from '../audio/guitarInput'
import './PlayScreen.css'

interface Props {
  stage: Stage
  speed: number
  onFinish: (r: PlayResult) => void
  onExit: () => void
  onRetry: () => void
}

interface Run {
  guitar: Guitar
  band: Band
  scheduler: Scheduler
  judge: Judge
  renderer: LaneRenderer
  clock: AudioClock
  t0: number
  sync: number
  spb: number
  raf: number
  lastFrame: number
  strums: Map<number, JNote | null>
  hintKey: string
  countBeat: number
  finished: boolean
  sectionIdx: number
  gj: GuitarJudge | null
}

export default function PlayScreen({ stage, speed, onFinish, onExit, onRetry }: Props) {
  const laneRef = useRef<HTMLDivElement>(null)
  const padRef = useRef<PadHandle>(null)
  const run = useRef<Run | null>(null)
  const settings = useStore((s) => s.settings)
  const reduced = useReducedEffects()
  const portrait = useIsPortrait()

  const [hud, setHud] = useState({ combo: 0, acc: 1 })
  const [paused, setPaused] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [count, setCount] = useState<number | null>(null)
  const [hint, setHint] = useState<PadHint | null>(null)
  const [mode, setMode] = useState<InputMode>(stage.sections?.[0]?.input ?? stage.input)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 실제 기타 모드
  const [guitarMode, setGuitarMode] = useState(settings.inputSource === 'guitar')
  const [heard, setHeard] = useState<{ label: string; ok: boolean | null; n: number } | null>(null)
  const [nextText, setNextText] = useState<string | undefined>(undefined)
  const [guitarMsg, setGuitarMsg] = useState<string | null>(null)
  const modeRef = useRef(mode)
  modeRef.current = mode

  const buttons = useMemo(() => {
    if (stage.buttons) return stage.buttons.slice(0, 4)
    const ids: string[] = []
    for (const n of stage.notes) if (n.type === 'strum' && !ids.includes(n.chord) && n.chord !== 'open') ids.push(n.chord)
    return ids.slice(0, 4)
  }, [stage])

  const win = useMemo(() => {
    const fs: number[] = []
    for (const n of stage.notes) {
      if ('fret' in n) fs.push(n.fret)
      if (n.type === 'slide') fs.push(n.toFret)
      if (n.type === 'strum') CHORDS[n.chord]?.frets.forEach((f) => fs.push(f))
    }
    return fretWindow(fs)
  }, [stage])

  const hasPicks = useMemo(() => stage.notes.some((n) => n.type === 'pick'), [stage])

  /* ── 매 프레임 ── */
  const frame = useCallback(() => {
    const r = run.current
    if (!r || r.finished) return
    const now = performance.now()
    const dt = Math.min(0.05, (now - r.lastFrame) / 1000)
    r.lastFrame = now
    const t = r.clock.now() - r.t0 - r.sync
    if (r.gj) r.gj.frame(t)
    else {
      const held = padRef.current?.held() ?? { frets: new Map(), chord: null }
      r.judge.vibratoTrack(held, t, null)
    }
    r.judge.update(t)
    r.renderer.frame(t, dt)

    // 카운트 (첫 마디)
    const beat = Math.floor(t / r.spb)
    if (beat !== r.countBeat) {
      r.countBeat = beat
      setCount(beat >= 0 && beat < 4 ? beat + 1 : null)
    }

    // 구간마다 입력 방식 (엔딩 곡)
    if (stage.sections && stage.sections.length > 1) {
      let si = 0
      stage.sections.forEach((s, i) => {
        if (t / r.spb >= s.fromBeat - 2) si = i
      })
      if (si !== r.sectionIdx) {
        r.sectionIdx = si
        setMode(stage.sections[si].input)
      }
    }

    // 힌트: 다음 노트가 바뀔 때만 화면을 고쳐요
    const up = r.judge.upcoming(t)
    const key = up ? String(up.i) : '-'
    if (key !== r.hintKey) {
      r.hintKey = key
      if (!up) setHint(null)
      else {
        const n = up.note
        setNextText(n.type === 'strum' || n.type === 'rest' ? undefined : describeNote(n))
        if (n.type === 'strum') setHint({ level: stage.hint, chord: n.chord, spots: chordSpots(n.chord) })
        else if ('fret' in n && n.fret > 0) setHint({ level: stage.hint, spots: [{ string: n.string, fret: n.type === 'slide' ? n.toFret : n.fret }] })
        else setHint({ level: stage.hint })
      }
    }

    // 끝
    if (t > r.judge.lastTime + 1.2 && r.judge.judgedCount >= r.judge.total) {
      r.finished = true
      const acc = r.judge.accuracy()
      const c = r.judge.counts
      setTimeout(() => {
        onFinish({
          stageId: stage.id,
          speed,
          perfect: c.perfect,
          good: c.good,
          miss: c.miss,
          total: r.judge.total,
          accuracy: acc,
          stars: starsFor(acc, speed),
          maxCombo: r.judge.maxCombo,
          worst: r.judge.worstSection(),
        })
      }, 300)
      return
    }
    r.raf = requestAnimationFrame(frame)
  }, [stage, speed, onFinish])

  /* ── 시작, 정리 ── */
  useEffect(() => {
    let cancelled = false
    let localRun: Run | null = null
    ;(async () => {
      try {
        await startAudio()
        setMasterVolume(getState().settings.volume)
        // 실제 기타: 연결이 안 돼 있으면 저장된 장치로 다시 연결해요. 안 되면 화면 입력으로 해요.
        let useGuitar = getState().settings.inputSource === 'guitar'
        if (useGuitar && !guitarInput.running) {
          try {
            const gs = getState().settings
            await guitarInput.start(gs.guitarDevice, gs.guitarChannel)
            guitarInput.sensitivity = gs.guitarSensitivity
            guitarInput.setMonitor(gs.guitarMonitor)
          } catch {
            useGuitar = false
            setGuitarMsg('기타 입력을 열지 못해서 화면으로 쳐요')
          }
        }
        setGuitarMode(useGuitar)
        const spb = 60 / (stage.bpm * speed)
        const guitar = new Guitar(undefined, stage.world === 3 || stage.world === 4 ? 0.35 : 0.55)
        const band = new Band()
        const judge = new Judge(
          stage,
          spb,
          (e: JudgeEvent) => {
            run.current?.renderer.onJudge(e.jn, e.grade, e.amended)
            run.current?.renderer.setCombo(judge.combo)
            setHud({ combo: judge.combo, acc: judge.runningAccuracy() })
            if (e.grade === 'miss' && !e.amended) buzz(25)
          },
          () => {
            run.current?.renderer.restBreak()
            run.current?.renderer.setCombo(0)
            setHud({ combo: 0, acc: judge.runningAccuracy() })
          },
        )
        const renderer = new LaneRenderer(laneRef.current!, { stringOrder: settings.stringOrder, hint: stage.hint, reduced })
        await renderer.init(stage, spb, judge.notes, judge.rests)
        if (cancelled) {
          renderer.destroy()
          guitar.dispose()
          band.dispose()
          return
        }
        const clock = new AudioClock()
        const t0 = nativeContext().currentTime + 0.8
        const events = buildBacking(stage)
        const scheduler = new Scheduler(events, band, t0, spb)
        scheduler.start()
        let heardN = 0
        const gj = useGuitar
          ? new GuitarJudge(judge, stage, {
              t0,
              offset: getState().guitarOffsetMs / 1000,
              onHear: (label, ok) => setHeard({ label, ok, n: ++heardN }),
            })
          : null
        localRun = {
          guitar,
          band,
          scheduler,
          judge,
          renderer,
          clock,
          t0,
          sync: getState().syncOffsetMs / 1000,
          spb,
          raf: 0,
          lastFrame: performance.now(),
          strums: new Map(),
          hintKey: '',
          countBeat: -99,
          finished: false,
          sectionIdx: 0,
          gj,
        }
        run.current = localRun
        // 자동 테스트용 (주소에 ?debug 가 있을 때만)
        if (location.search.includes('debug')) {
          const w = window as unknown as { __pgRun: unknown; __pgGuitar: unknown }
          w.__pgRun = Object.assign(localRun, { __win: win })
          w.__pgGuitar = guitarInput
        }
        setReady(true)
        keepAwake()
        localRun.raf = requestAnimationFrame(frame)
      } catch (err) {
        console.error(err)
        setError('플레이 화면을 열지 못했어요. 다시 해 주세요.')
      }
    })()
    return () => {
      cancelled = true
      const r = localRun
      if (r) {
        r.finished = true
        cancelAnimationFrame(r.raf)
        r.scheduler.stop()
        r.gj?.dispose()
        r.guitar.out.gain.rampTo(0, 0.1)
        r.band.out.gain.rampTo(0, 0.1)
        setTimeout(() => {
          r.guitar.dispose()
          r.band.dispose()
        }, 400)
        r.renderer.destroy()
      }
      run.current = null
      allowSleep()
      if (nativeContext().state === 'suspended') nativeContext().resume().catch(() => {})
    }
    // 스테이지마다 한 번만 시작해요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ── 일시정지 ── */
  const pause = useCallback(() => {
    const r = run.current
    if (!r || r.finished || paused) return
    cancelAnimationFrame(r.raf)
    nativeContext().suspend().catch(() => {})
    setPaused(true)
    allowSleep()
  }, [paused])

  const resume = useCallback(() => {
    const r = run.current
    if (!r) return
    setPaused(false)
    setCountdown(3)
    let n = 3
    // 카운트다운은 화면 표시용이에요 (박자는 오디오 시계가 멈춰 있다가 그대로 이어져요)
    const step = () => {
      n--
      if (n > 0) {
        setCountdown(n)
        setTimeout(step, 450)
      } else {
        setCountdown(null)
        nativeContext()
          .resume()
          .then(() => {
            r.clock.reset()
            r.lastFrame = performance.now()
            keepAwake()
            r.raf = requestAnimationFrame(frame)
          })
          .catch(() => {})
      }
    }
    setTimeout(step, 450)
  }, [frame])

  useEffect(() => {
    if (portrait) pause()
  }, [portrait, pause])

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) pause()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [pause])

  /* ── 입력 ── */
  const onInput = useCallback(
    (e: PadEvent) => {
      const r = run.current
      if (!r || r.finished || paused || countdown !== null) return
      const t = r.clock.heardAt(e.ts) - r.t0 - r.sync
      const now = nativeContext().currentTime
      const held = padRef.current!.held()
      const m = modeRef.current
      switch (e.type) {
        case 'tap': {
          if (!hasPicks) return
          const wanted = r.judge.wantedStrings(t)
          const s = e.candidates.find((c) => wanted.includes(c)) ?? e.candidates[0]
          const fret = m === 'button' ? Math.max(0, CHORDS[held.chord ?? '']?.frets[idx(s)] ?? 0) : held.frets.get(s) ?? 0
          r.judge.pick(s, fret, t)
          r.guitar.pick(s, fret, now)
          r.renderer.twang([s])
          padRef.current?.twang([s])
          break
        }
        case 'strum': {
          let frets: number[]
          if (m === 'button') frets = (CHORDS[held.chord ?? 'open'] ?? CHORDS.open).frets
          else if (m === 'tap') frets = CHORDS.open.frets
          else {
            frets = [0, 0, 0, 0, 0, 0]
            held.frets.forEach((f, s) => (frets[idx(s)] = f))
            const c = detectChord(held.frets)
            if (c) frets = c.frets
          }
          const jn = r.judge.strum(e.dir, e.bridge, held, m, t)
          r.strums.set(e.id, jn)
          r.guitar.strum(frets, e.dir, now, { mute: e.bridge })
          const played = [1, 2, 3, 4, 5, 6].filter((s) => frets[idx(s)] >= 0)
          r.renderer.twang(played)
          padRef.current?.twang(played)
          break
        }
        case 'strumEnd': {
          const jn = r.strums.get(e.id)
          r.strums.delete(e.id)
          if (jn && jn.note.type === 'strum') {
            const chord = CHORDS[jn.note.chord]
            const xs = isPower(jn.note.chord) ? [] : [...e.crossed].filter((s) => chord && chord.frets[idx(s)] < 0)
            if (xs.length) xs.forEach((s) => r.guitar.thud(s, now))
            r.judge.strumEnd(jn, e.crossed)
          }
          break
        }
        case 'press': {
          if (r.judge.legato('hammer', e.string, e.fret, t)) {
            r.guitar.legato(e.string, e.fret, now)
            r.renderer.twang([e.string], 1.6)
          }
          break
        }
        case 'release': {
          const remaining = held.frets.get(e.string) ?? 0
          if (r.judge.legato('pull', e.string, remaining, t)) {
            r.guitar.legato(e.string, remaining, now)
            r.renderer.twang([e.string], 1.6)
          }
          break
        }
        case 'slide': {
          r.guitar.legato(e.string, e.to, now, 0.08)
          r.judge.slide(e.string, e.to, t)
          break
        }
        case 'bend': {
          const semis = r.judge.bend(e.string, e.fret, t)
          r.guitar.bend(e.string, semis ?? 1, now)
          break
        }
        case 'wiggle': {
          r.guitar.wiggle(e.string, now)
          r.judge.vibratoTrack(held, t, { string: e.string })
          break
        }
        case 'chord':
          break
      }
    },
    [paused, countdown, hasPicks],
  )

  return (
    <div className="play">
      <header className="play__bar">
        <button className="play__pause" onClick={pause} aria-label="일시정지">
          <span />
          <span />
        </button>
        <span className="play__title">
          <b>{stage.id}</b> {stage.title}
          {speed < 1 && <em> · {Math.round(speed * 100)}%</em>}
        </span>
        <span className="play__combo">
          {hud.combo > 1 ? (
            <>
              <b>{hud.combo}</b> 콤보
            </>
          ) : null}
        </span>
        <span className="play__acc">{Math.round(hud.acc * 100)}%</span>
      </header>

      <div className="play__lane" ref={laneRef}>
        {count !== null && <div className="play__count" key={count}>{count}</div>}
        {!ready && !error && <div className="play__loading">준비 중…</div>}
        {error && (
          <div className="play__loading">
            {error}
            <StampButton onClick={onExit}>나가기</StampButton>
          </div>
        )}
      </div>

      <div className="play__input">
        {guitarMode ? (
          <GuitarPanel hint={hint} nextText={nextText} heard={heard} memo={guitarMsg ?? undefined} />
        ) : (
        <InputPad
          ref={padRef}
          mode={mode}
          hand={settings.hand}
          stringOrder={settings.stringOrder}
          buttons={buttons}
          fretFrom={win.from}
          fretTo={win.to}
          hint={hint}
          showNames={stage.world === 1}
          reduced={reduced}
          onInput={onInput}
        />
        )}
        {guitarMsg && !guitarMode && <div className="play__toast">{guitarMsg}</div>}
      </div>

      {paused && (
        <div className="play__menu">
          <div className="play__menu-card">
            <span className="tape play__menu-tape" aria-hidden="true" />
            <h2>잠깐 멈춤</h2>
            <StampButton tone="pink" size="lg" onClick={resume}>
              계속하기
            </StampButton>
            <div className="play__menu-row">
              <StampButton onClick={onRetry}>다시 하기</StampButton>
              <StampButton tone="ink" onClick={onExit}>
                나가기
              </StampButton>
            </div>
          </div>
        </div>
      )}
      {countdown !== null && <div className="play__count play__count--big" key={`c${countdown}`}>{countdown}</div>}
    </div>
  )
}
