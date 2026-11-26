/**
 * 튜토리얼 (PLAN.md 4-4, 5.4 '튜토리얼')
 * 손가락 스티커가 하나씩 '착착' 붙으면서 모양을 보여주고, 옮기는 법은 통째로 미끄러지게 보여줘요.
 * 그다음 진짜 입력 영역에서 한 번 따라 해요.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { InputMode, Stage } from '../data/types'
import { TUTORIALS, type TutorialAction } from '../data/tutorials'
import { CHORDS, fretted, idx, shapeMatches } from '../data/chords'
import InputPad, { fretWindow, type PadEvent, type PadHandle } from '../game/InputPad'
import { uiGuitarInstance } from '../audio/engine'
import { useStore } from '../lib/storage'
import { useReducedEffects } from '../lib/useReducedEffects'
import StampButton from '../components/StampButton'
import GuitarPanel from '../game/GuitarPanel'
import { guitarInput } from '../audio/guitarInput'
import { matchChord } from '../audio/dsp'
import { midiLabel, sameNote } from '../game/guitarJudge'
import { midiOf } from '../data/chords'
import './TutorialScreen.css'

interface Props {
  stage: Stage
  onDone: () => void
}

interface Spot {
  string: number
  fret: number
  finger?: number | null
}

function chordSpotsOf(id: string): Spot[] {
  const c = CHORDS[id]
  return c ? fretted(c).map((p) => ({ ...p, finger: c.fingers[idx(p.string)] })) : []
}

export default function TutorialScreen({ stage, onDone }: Props) {
  const tut = TUTORIALS[stage.tutorial ?? '']
  const settings = useStore((s) => s.settings)
  const reduced = useReducedEffects()
  const padRef = useRef<PadHandle>(null)
  const [step, setStep] = useState(0) // 몇 번째 코드를 보여주는지
  const [phase, setPhase] = useState<'show' | 'try' | 'done'>('show')
  const [progress, setProgress] = useState(0)
  const seq = useRef<{ i: number; armed: boolean; wiggles: number; dev: number }>({ i: 0, armed: false, wiggles: 0, dev: 0 })
  const guitarMode = settings.inputSource === 'guitar'
  const [heard, setHeard] = useState<{ label: string; ok: boolean | null; n: number } | null>(null)
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  const mode: InputMode = tut?.mode ?? (stage.sections ? 'shape' : stage.input)
  const chords = tut?.chords ?? []
  const spots: Spot[] = chords.length ? chordSpotsOf(chords[Math.min(step, chords.length - 1)]) : tut?.spots ?? []
  const curChord = chords.length ? CHORDS[chords[Math.min(step, chords.length - 1)]] : null

  const win = useMemo(() => {
    const fs: number[] = []
    chords.forEach((c) => CHORDS[c]?.frets.forEach((f) => fs.push(f)))
    tut?.spots?.forEach((s) => fs.push(s.fret))
    return fretWindow(fs)
  }, [chords, tut])

  const buttons = useMemo(() => {
    if (stage.buttons) return stage.buttons
    const ids = new Set<string>()
    chords.forEach((c) => ids.add(c))
    return [...ids]
  }, [stage, chords])

  // 보여주기: 스티커가 붙고, 코드가 여러 개면 차례로 미끄러져요
  useEffect(() => {
    if (!tut) return
    const per = reduced ? 900 : 1600
    const timers: number[] = []
    const g = uiGuitarInstance()
    chords.forEach((c, i) => {
      timers.push(
        window.setTimeout(() => {
          setStep(i)
          const ch = CHORDS[c]
          if (ch) g.strum(ch.frets, 'down', 0, { velocity: 0.7 })
        }, i * per + 500),
      )
    })
    timers.push(window.setTimeout(() => setPhase('try'), Math.max(1, chords.length) * per + 400))
    return () => timers.forEach(clearTimeout)
  }, [tut, chords, reduced])

  // 실제 기타로 따라 하기
  useEffect(() => {
    if (!guitarMode || !tut) return
    let n = 0
    let alive = true
    const a = tut.action
    const ok = () => {
      seq.current.i++
      setProgress(seq.current.i)
      const need = a.kind === 'taps' ? a.strings.length : a.kind === 'strum' ? a.dirs.length : 1
      if (seq.current.i >= need) {
        setPhase('done')
        setTimeout(onDone, 1100)
      }
    }
    const start = async () => {
      if (!guitarInput.running) {
        try {
          await guitarInput.start(settings.guitarDevice, settings.guitarChannel)
          guitarInput.sensitivity = settings.guitarSensitivity
        } catch {
          return
        }
      }
      if (!alive) return
      guitarInput.trackPitch = ['hammer', 'pull', 'slide', 'bend', 'vibrato'].includes(a.kind)
    }
    void start()
    const offO = guitarInput.onOnset((e) => {
      const label = e.midi !== null ? midiLabel(e.midi) : '?'
      if (phaseRef.current !== 'try') return setHeard({ label, ok: null, n: ++n })
      let good: boolean | null = null
      switch (a.kind) {
        case 'tap':
          good = e.midi !== null && sameNote(e.midi, midiOf(a.string, 0))
          break
        case 'taps':
          good = e.midi !== null && sameNote(e.midi, midiOf(a.strings[seq.current.i], 0))
          break
        case 'strum': {
          const id = a.chord ?? 'open'
          // 비교 후보: 이 스테이지에 나오는 코드들
          const cands = [...new Set([...(stage.buttons ?? []), ...stage.notes.flatMap((x) => (x.type === 'strum' ? [x.chord] : []))])]
          const m = matchChord(e.chroma, id, cands)
          good = m.ok
          setHeard({ label: m.heard ? CHORDS[m.heard]?.name ?? '?' : '?', ok: good, n: ++n })
          if (good) ok()
          return
        }
        case 'fret':
          good = e.midi !== null && sameNote(e.midi, midiOf(a.string, a.fret))
          break
        case 'hammer':
        case 'slide':
          seq.current.armed = e.midi !== null && sameNote(e.midi, midiOf(a.string, a.kind === 'hammer' ? 0 : a.fret))
          break
        case 'pull':
        case 'bend':
        case 'vibrato':
          seq.current.armed = e.midi !== null && sameNote(e.midi, midiOf(a.string, a.fret))
          break
      }
      setHeard({ label, ok: good, n: ++n })
      if (good) ok()
    })
    const offP = guitarInput.onPitch((f) => {
      if (phaseRef.current !== 'try' || !seq.current.armed || f.midi === null) return
      let good = false
      if (a.kind === 'hammer') good = sameNote(f.midi, midiOf(a.string, a.fret))
      if (a.kind === 'pull') good = sameNote(f.midi, midiOf(a.string, 0))
      if (a.kind === 'slide') good = sameNote(f.midi, midiOf(a.string, a.toFret))
      if (a.kind === 'bend') good = f.midi >= midiOf(a.string, a.fret) + 1.2
      if (a.kind === 'vibrato') {
        const dev = f.midi - midiOf(a.string, a.fret)
        if (Math.abs(dev) < 0.8 && Math.abs(dev) > 0.06) {
          if (seq.current.dev && Math.sign(dev) !== Math.sign(seq.current.dev)) seq.current.wiggles++
          seq.current.dev = dev
        }
        good = seq.current.wiggles >= 2
      }
      if (good) {
        seq.current.armed = false
        setHeard({ label: midiLabel(f.midi), ok: true, n: ++n })
        ok()
      }
    })
    return () => {
      alive = false
      offO()
      offP()
      guitarInput.trackPitch = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guitarMode, tut])

  useEffect(() => {
    if (!tut) onDone()
  }, [tut, onDone])
  if (!tut) return null

  const action: TutorialAction = tut.action
  const need = action.kind === 'taps' ? action.strings.length : action.kind === 'strum' ? action.dirs.length : 1

  const success = () => {
    setPhase('done')
    setTimeout(onDone, reduced ? 500 : 1100)
  }
  const advance = () => {
    seq.current.i++
    setProgress(seq.current.i)
    if (seq.current.i >= need) success()
  }

  const onInput = (e: PadEvent) => {
    if (phase === 'done') return
    const g = uiGuitarInstance()
    const held = padRef.current!.held()
    // 소리
    if (e.type === 'tap') {
      const s = e.candidates[0]
      const f = mode === 'button' ? Math.max(0, CHORDS[held.chord ?? '']?.frets[idx(s)] ?? 0) : held.frets.get(s) ?? 0
      if (action.kind !== 'strum') {
        g.pick(s, f, 0)
        padRef.current?.twang([s])
      }
    }
    if (e.type === 'strum') {
      let frets = CHORDS.open.frets
      if (mode === 'button') frets = (CHORDS[held.chord ?? 'open'] ?? CHORDS.open).frets
      else if (mode !== 'tap') {
        frets = [0, 0, 0, 0, 0, 0]
        held.frets.forEach((f, s) => (frets[idx(s)] = f))
        const want = action.kind === 'strum' && action.chord ? CHORDS[action.chord] : null
        if (want && shapeMatches(want, held.frets)) frets = want.frets
      }
      g.strum(frets, e.dir, 0, { mute: e.bridge })
      padRef.current?.twang([1, 2, 3, 4, 5, 6].filter((s) => frets[idx(s)] >= 0))
    }
    if (e.type === 'slide') g.legato(e.string, e.to, 0, 0.08)
    if (e.type === 'bend') g.bend(e.string, 2, 0)
    if (e.type === 'wiggle') g.wiggle(e.string, 0)
    if (e.type === 'press' && action.kind === 'hammer' && seq.current.armed && e.string === action.string) g.legato(e.string, e.fret, 0)

    if (phase !== 'try') return
    const a = action
    switch (a.kind) {
      case 'tap':
        if (e.type === 'tap' && e.candidates[0] === a.string) advance()
        break
      case 'taps':
        if (e.type === 'tap' && e.candidates[0] === a.strings[seq.current.i]) advance()
        break
      case 'strum':
        if (e.type === 'strum') {
          const want = a.dirs[seq.current.i]
          let chordOk = true
          if (a.chord && mode === 'button') chordOk = held.chord === a.chord
          else if (a.chord && mode !== 'tap') chordOk = shapeMatches(CHORDS[a.chord], held.frets)
          const muteOk = !a.mute || e.bridge
          if (chordOk && muteOk && e.dir === want) advance()
        }
        break
      case 'fret':
        if (e.type === 'tap' && e.candidates[0] === a.string && held.frets.get(a.string) === a.fret) advance()
        break
      case 'hammer':
        if (e.type === 'tap' && e.candidates[0] === a.string && !held.frets.has(a.string)) seq.current.armed = true
        if (e.type === 'press' && seq.current.armed && e.string === a.string && e.fret === a.fret) advance()
        break
      case 'pull':
        if (e.type === 'tap' && e.candidates[0] === a.string && held.frets.get(a.string) === a.fret) seq.current.armed = true
        if (e.type === 'release' && seq.current.armed && e.string === a.string) advance()
        break
      case 'slide':
        if (e.type === 'tap' && e.candidates[0] === a.string && held.frets.get(a.string) === a.fret) seq.current.armed = true
        if (e.type === 'slide' && seq.current.armed && e.string === a.string && e.to === a.toFret) advance()
        break
      case 'bend':
        if (e.type === 'tap' && e.candidates[0] === a.string && held.frets.get(a.string) === a.fret) seq.current.armed = true
        if (e.type === 'bend' && seq.current.armed && e.string === a.string) advance()
        break
      case 'vibrato':
        if (e.type === 'tap' && e.candidates[0] === a.string && held.frets.get(a.string) === a.fret) seq.current.armed = true
        if (e.type === 'wiggle' && seq.current.armed && e.string === a.string) {
          seq.current.wiggles++
          if (seq.current.wiggles >= 2) advance()
        }
        break
      case 'ok':
        break
    }
  }

  const cols = win.to - win.from + 1
  const rowOf = (s: number) => (settings.stringOrder === 'tab' ? s - 1 : 6 - s)
  const xPct = (f: number) => {
    const p = ((f - win.from + 0.5) / cols) * 100
    return settings.hand === 'left' ? 100 - p : p
  }
  const hint = phase !== 'show' ? { level: 'full' as const, chord: action.kind === 'strum' ? action.chord : undefined, spots } : null

  return (
    <main className="tut">
      <header className="tut__bar">
        <span className="tut__tag">10초 튜토리얼</span>
        <span className="tut__stage">{stage.id}</span>
        <span className="tut__space" />
        <button className="tut__skip" onClick={onDone}>
          건너뛰기 ›
        </button>
      </header>

      <section className="tut__top">
        <div className="tut__board" aria-label="지판 그림">
          <div className="bigboard">
            {[1, 2, 3, 4, 5, 6].map((s) => {
              const on = tut.strings?.includes(s)
              const x = curChord && curChord.frets[idx(s)] < 0
              const o = curChord && curChord.frets[idx(s)] === 0
              return (
                <div key={s} className={`bigboard__string ${on ? 'is-on' : ''} ${x ? 'is-x' : ''}`} style={{ top: `${((rowOf(s) + 0.5) / 6) * 100}%`, height: `${1.5 + (s - 1) * 0.6}px` }}>
                  <span className={`bigboard__mark ${settings.hand === 'left' ? 'is-right' : ''}`}>{x ? '×' : o ? '○' : on ? s : ''}</span>
                </div>
              )
            })}
            {Array.from({ length: cols + 1 }, (_, i) => (
              <div
                key={i}
                className={`bigboard__wire ${i === 0 && win.from === 1 ? 'is-nut' : ''}`}
                style={{ left: `${settings.hand === 'left' ? 100 - (i / cols) * 100 : (i / cols) * 100}%` }}
              />
            ))}
            {Array.from({ length: cols }, (_, i) => (
              <span key={i} className="bigboard__num" style={{ left: `${xPct(win.from + i)}%` }}>
                {win.from + i}
              </span>
            ))}
            {spots.map((p, i) => {
              const key = p.finger ? `f${p.finger}` : `s${i}`
              return (
                <motion.span
                  key={key}
                  className="bigboard__finger"
                  initial={reduced ? false : { scale: 2.2, opacity: 0, rotate: -20 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0, left: `${xPct(p.fret)}%`, top: `${((rowOf(p.string) + 0.5) / 6) * 100}%` }}
                  transition={{
                    delay: reduced ? 0 : i * 0.28,
                    left: { type: 'spring', stiffness: 160, damping: 18, delay: 0 },
                    top: { type: 'spring', stiffness: 160, damping: 18, delay: 0 },
                    scale: { type: 'spring', stiffness: 700, damping: 15, delay: reduced ? 0 : 0.2 + i * 0.28 },
                    opacity: { delay: reduced ? 0 : 0.2 + i * 0.28 },
                  }}
                  style={{ left: `${xPct(p.fret)}%`, top: `${((rowOf(p.string) + 0.5) / 6) * 100}%` }}
                >
                  {p.finger ?? ''}
                </motion.span>
              )
            })}
          </div>
          {curChord && curChord.id !== 'open' && (
            <motion.span key={curChord.id} className="tut__chordname" initial={reduced ? false : { scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
              {curChord.name}
              {curChord.id === 'A5h' ? ' (5프렛)' : ''}
            </motion.span>
          )}
        </div>
        <div className="tut__text">
          <h1 className="tut__title">{tut.title}</h1>
          {tut.lines.map((l, i) => (
            <p key={i} className="tut__line">
              {l}
            </p>
          ))}
          {phase === 'show' && <p className="tut__memo is-wait">잘 보세요…</p>}
          {phase === 'try' && (
            <p className="tut__memo">
              따라 해 봐요: {tut.memo}
              {need > 1 && (
                <b>
                  {' '}
                  {progress}/{need}
                </b>
              )}
            </p>
          )}
          {phase === 'try' && action.kind === 'ok' && (
            <StampButton tone="pink" onClick={success}>
              알겠어요
            </StampButton>
          )}
        </div>
        {phase === 'done' && (
          <motion.div className="tut__ok" initial={reduced ? false : { scale: 2.5, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: -8, opacity: 1 }}>
            좋아요!
          </motion.div>
        )}
      </section>

      <section className="tut__pad">
        {guitarMode ? (
          <GuitarPanel hint={hint} heard={heard} nextText={tut.memo} memo="진짜 기타로 쳐 보세요" />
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
      </section>
    </main>
  )
}
