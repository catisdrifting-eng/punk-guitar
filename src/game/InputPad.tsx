/**
 * 입력 영역 (PLAN.md 2.1, 4.1)
 * 왼쪽: 무엇을 칠지 (코드 버튼, 지판). 오른쪽: 언제 칠지 (탭, 쓸기, 브리지 구역 = 팜뮤트).
 * 왼손잡이는 좌우가 바뀌어요.
 *
 * Pointer Events로 멀티터치를 받아요. 시각은 event.timeStamp를 그대로 넘기고,
 * 오디오 시각으로 바꾸는 건 부모(플레이 화면)가 해요.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { HintLevel, InputMode } from '../data/types'
import { CHORDS, STRING_LETTERS, STRING_NAMES, fretted } from '../data/chords'
import type { Held } from './judge'
import ChordDiagram from '../components/ChordDiagram'
import './InputPad.css'

export type PadEvent =
  | { type: 'tap'; candidates: number[]; ts: number }
  | { type: 'strum'; id: number; dir: 'down' | 'up'; bridge: boolean; ts: number }
  | { type: 'strumEnd'; id: number; crossed: Set<number>; ts: number }
  | { type: 'chord'; chord: string | null; ts: number }
  | { type: 'press'; string: number; fret: number; ts: number }
  | { type: 'release'; string: number; fret: number; ts: number }
  | { type: 'slide'; string: number; from: number; to: number; ts: number }
  | { type: 'bend'; string: number; fret: number; ts: number }
  | { type: 'wiggle'; string: number; ts: number }

export interface PadHint {
  level: HintLevel
  chord?: string
  spots?: { string: number; fret: number; finger?: number | null }[]
}

export interface PadHandle {
  held(): Held
  twang(strings: number[]): void
}

interface Props {
  mode: InputMode
  hand: 'right' | 'left'
  stringOrder: 'tab' | 'guitar'
  buttons?: string[]
  fretFrom?: number
  fretTo?: number
  hint?: PadHint | null
  /** 1-3처럼 줄 이름을 크게 보여줄 때 */
  showNames?: boolean
  reduced?: boolean
  onInput: (e: PadEvent) => void
}

const TH = 12 // 쓸기로 보는 최소 이동(px)
const TOUCH_HALF = 22 // 터치 영역 44px의 절반

interface FretTouch {
  string: number
  fret: number
  y0: number
  lastY: number
  vdir: number
  bent: boolean
}

interface StrumGesture {
  startY: number
  lastY: number
  extremeY: number
  dir: 'down' | 'up' | null
  id: number
  crossed: Set<number>
  bridge: boolean
  points: string[]
}

let strumSeq = 1

const InputPad = forwardRef<PadHandle, Props>(function InputPad(
  { mode, hand, stringOrder, buttons = [], fretFrom = 1, fretTo = 5, hint, showNames, reduced, onInput },
  ref,
) {
  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const stringEls = useRef<(HTMLDivElement | null)[]>([])
  const trailRef = useRef<SVGPolylineElement>(null)
  const onInputRef = useRef(onInput)
  onInputRef.current = onInput

  const frets = useRef(new Map<number, FretTouch>())
  const buttonsHeld = useRef(new Map<number, string>())
  const strums = useRef(new Map<number, StrumGesture>())
  const chordRef = useRef<string | null>(null)

  const [pressed, setPressed] = useState<{ string: number; fret: number }[]>([])
  const [pressedBtn, setPressedBtn] = useState<string | null>(null)

  const rowOf = useCallback((s: number) => (stringOrder === 'tab' ? s - 1 : 6 - s), [stringOrder])
  const stringAtRow = useCallback((r: number) => (stringOrder === 'tab' ? r + 1 : 6 - r), [stringOrder])

  const heldMap = () => {
    const m = new Map<number, number>()
    for (const t of frets.current.values()) m.set(t.string, Math.max(m.get(t.string) ?? 0, t.fret))
    return m
  }

  const refreshPressed = () => setPressed([...frets.current.values()].map((t) => ({ string: t.string, fret: t.fret })))

  useImperativeHandle(ref, () => ({
    held: () => ({ frets: heldMap(), chord: chordRef.current }),
    twang: (strings: number[]) => {
      if (reduced) return
      for (const s of strings) {
        const el = stringEls.current[s]
        if (!el) continue
        el.animate(
          [
            { transform: 'translateY(0)' },
            { transform: 'translateY(-3px)' },
            { transform: 'translateY(2.5px)' },
            { transform: 'translateY(-1.5px)' },
            { transform: 'translateY(1px)' },
            { transform: 'translateY(0)' },
          ],
          { duration: 260, easing: 'linear' },
        )
      }
    },
  }))

  const cols = fretTo - fretFrom + 1

  /** 지판 위 좌표 → (줄, 프렛) */
  const cellAt = (x: number, y: number) => {
    const r = leftRef.current!.getBoundingClientRect()
    const rowH = r.height / 6
    const row = Math.min(5, Math.max(0, Math.floor((y - r.top) / rowH)))
    let cx = (x - r.left) / r.width
    if (hand === 'left') cx = 1 - cx // 왼손잡이: 지판도 좌우 반전 (줄 머리가 바깥쪽)
    const col = Math.min(cols - 1, Math.max(0, Math.floor(cx * cols)))
    return { string: stringAtRow(row), fret: fretFrom + col, rowH }
  }

  /** 스트럼 영역 y → 가까운 줄들 (44px 안) */
  const stringsNear = (y: number) => {
    const r = rightRef.current!.getBoundingClientRect()
    const rowH = r.height / 6
    const ys = (y - r.top) / rowH - 0.5
    const list: { s: number; d: number }[] = []
    for (let row = 0; row < 6; row++) {
      const d = Math.abs(row - ys) * rowH
      list.push({ s: stringAtRow(row), d })
    }
    list.sort((a, b) => a.d - b.d)
    const near = list.filter((l) => l.d <= TOUCH_HALF).map((l) => l.s)
    return near.length ? near : [list[0].s]
  }

  const rowsBetween = (y1: number, y2: number, set: Set<number>) => {
    const r = rightRef.current!.getBoundingClientRect()
    const rowH = r.height / 6
    const a = Math.min(y1, y2) - r.top
    const b = Math.max(y1, y2) - r.top
    for (let row = 0; row < 6; row++) {
      const c = (row + 0.5) * rowH
      if (c >= a - rowH * 0.25 && c <= b + rowH * 0.25) set.add(stringAtRow(row))
    }
  }

  const inBridge = (x: number) => {
    const r = rightRef.current!.getBoundingClientRect()
    const fx = (x - r.left) / r.width
    return hand === 'left' ? fx < 0.2 : fx > 0.8
  }

  const zoneOf = (x: number, y: number): 'left' | 'right' | null => {
    const l = leftRef.current?.getBoundingClientRect()
    const rr = rightRef.current?.getBoundingClientRect()
    if (rr && x >= rr.left && x <= rr.right && y >= rr.top - 8 && y <= rr.bottom) return 'right'
    if (l && x >= l.left && x <= l.right && y >= l.top - 8 && y <= l.bottom) return 'left'
    return null
  }

  const drawTrail = (g: StrumGesture) => {
    const el = trailRef.current
    if (!el || reduced) return
    el.setAttribute('points', g.points.join(' '))
    el.getAnimations().forEach((a) => a.cancel())
    el.style.opacity = '0.85'
  }
  const fadeTrail = () => {
    const el = trailRef.current
    if (!el || reduced) return
    el.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 380, fill: 'forwards' })
  }

  const onDown = (e: React.PointerEvent) => {
    const zone = zoneOf(e.clientX, e.clientY)
    if (!zone) return
    e.preventDefault()
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    } catch {
      /* 캡처가 안 되는 포인터는 그냥 둬요 */
    }
    const ts = e.timeStamp
    if (zone === 'right') {
      const rr = rightRef.current!.getBoundingClientRect()
      const g: StrumGesture = {
        startY: e.clientY,
        lastY: e.clientY,
        extremeY: e.clientY,
        dir: null,
        id: 0,
        crossed: new Set(),
        bridge: inBridge(e.clientX),
        points: [`${e.clientX - rr.left},${e.clientY - rr.top}`],
      }
      strums.current.set(e.pointerId, g)
      onInputRef.current({ type: 'tap', candidates: stringsNear(e.clientY), ts })
      return
    }
    if (mode === 'button') {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-chord]')
      if (!target) return
      const id = target.dataset.chord!
      buttonsHeld.current.set(e.pointerId, id)
      chordRef.current = id
      setPressedBtn(id)
      onInputRef.current({ type: 'chord', chord: id, ts })
      return
    }
    if (mode === 'shape' || mode === 'fret') {
      const c = cellAt(e.clientX, e.clientY)
      frets.current.set(e.pointerId, { string: c.string, fret: c.fret, y0: e.clientY, lastY: e.clientY, vdir: 0, bent: false })
      refreshPressed()
      onInputRef.current({ type: 'press', string: c.string, fret: c.fret, ts })
    }
  }

  const onMove = (e: React.PointerEvent) => {
    const g = strums.current.get(e.pointerId)
    if (g) {
      const rr = rightRef.current!.getBoundingClientRect()
      const evs = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[]
      const list = evs.length ? evs : [e.nativeEvent]
      for (const pe of list) {
        const y = pe.clientY
        g.points.push(`${pe.clientX - rr.left},${y - rr.top}`)
        if (g.points.length > 24) g.points.shift()
        if (!g.dir) {
          if (Math.abs(y - g.startY) >= TH) {
            g.dir = y > g.startY ? 'down' : 'up'
            g.id = strumSeq++
            g.extremeY = y
            rowsBetween(g.startY, y, g.crossed)
            onInputRef.current({ type: 'strum', id: g.id, dir: g.dir, bridge: g.bridge, ts: pe.timeStamp })
          }
        } else {
          const same = g.dir === 'down' ? y >= g.extremeY : y <= g.extremeY
          if (same) {
            rowsBetween(g.extremeY, y, g.crossed)
            g.extremeY = y
          } else if (Math.abs(y - g.extremeY) >= TH) {
            // 방향을 바꿔서 다시 쓸기 (다운 → 업)
            onInputRef.current({ type: 'strumEnd', id: g.id, crossed: g.crossed, ts: pe.timeStamp })
            const from = g.extremeY
            g.dir = g.dir === 'down' ? 'up' : 'down'
            g.id = strumSeq++
            g.crossed = new Set()
            rowsBetween(from, y, g.crossed)
            g.extremeY = y
            g.bridge = inBridge(pe.clientX)
            onInputRef.current({ type: 'strum', id: g.id, dir: g.dir, bridge: g.bridge, ts: pe.timeStamp })
          }
        }
        g.lastY = y
      }
      drawTrail(g)
      return
    }
    const f = frets.current.get(e.pointerId)
    if (f) {
      const c = cellAt(e.clientX, e.clientY)
      if (c.string !== f.string) {
        // 다른 줄로 넘어감: 떼고 새로 누른 걸로 봐요
        onInputRef.current({ type: 'release', string: f.string, fret: f.fret, ts: e.timeStamp })
        f.string = c.string
        f.fret = c.fret
        f.y0 = e.clientY
        f.bent = false
        refreshPressed()
        onInputRef.current({ type: 'press', string: c.string, fret: c.fret, ts: e.timeStamp })
      } else if (c.fret !== f.fret) {
        const from = f.fret
        f.fret = c.fret
        f.y0 = e.clientY
        refreshPressed()
        onInputRef.current({ type: 'slide', string: f.string, from, to: c.fret, ts: e.timeStamp })
      } else {
        const dy = e.clientY - f.lastY
        if (!f.bent && Math.abs(e.clientY - f.y0) > c.rowH * 0.32) {
          f.bent = true
          onInputRef.current({ type: 'bend', string: f.string, fret: f.fret, ts: e.timeStamp })
        }
        if (Math.abs(dy) >= 4) {
          const d = Math.sign(dy)
          if (f.vdir !== 0 && d !== f.vdir) onInputRef.current({ type: 'wiggle', string: f.string, ts: e.timeStamp })
          f.vdir = d
          f.lastY = e.clientY
        }
      }
    }
  }

  const onUp = (e: React.PointerEvent) => {
    const g = strums.current.get(e.pointerId)
    if (g) {
      strums.current.delete(e.pointerId)
      if (g.dir) onInputRef.current({ type: 'strumEnd', id: g.id, crossed: g.crossed, ts: e.timeStamp })
      fadeTrail()
      return
    }
    if (buttonsHeld.current.has(e.pointerId)) {
      buttonsHeld.current.delete(e.pointerId)
      const rest = [...buttonsHeld.current.values()]
      const next = rest.length ? rest[rest.length - 1] : null
      chordRef.current = next
      setPressedBtn(next)
      onInputRef.current({ type: 'chord', chord: next, ts: e.timeStamp })
      return
    }
    const f = frets.current.get(e.pointerId)
    if (f) {
      frets.current.delete(e.pointerId)
      refreshPressed()
      onInputRef.current({ type: 'release', string: f.string, fret: f.fret, ts: e.timeStamp })
    }
  }

  // 왼손 영역 모양이 바뀌면(버튼 ↔ 지판) 누르던 손을 다 뗀 걸로 해요.
  // 모양 잡기와 지판 탭은 같은 지판이라 그대로 둬요 (엔딩 곡에서 구간이 바뀔 때)
  const leftKind = mode === 'button' ? 'button' : mode === 'tap' ? 'tap' : 'board'
  useEffect(() => {
    frets.current.clear()
    buttonsHeld.current.clear()
    chordRef.current = null
    setPressed([])
    setPressedBtn(null)
  }, [leftKind])

  const rows = [0, 1, 2, 3, 4, 5]
  const hintSpots = hint && hint.level !== 'name' && (mode === 'shape' || mode === 'fret') ? hint.spots ?? [] : []
  const showFretboard = mode !== 'button'

  return (
    <div
      className={`pad ${hand === 'left' ? 'pad--left' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={leftRef} className={`pad__left pad__left--${mode}`}>
        {showFretboard && (
          <div className={`fretboard ${mode === 'tap' ? 'fretboard--idle' : ''}`}>
            {rows.map((r) => (
              <div key={r} className="fretboard__string" style={{ top: `${((r + 0.5) / 6) * 100}%`, height: `${1 + (stringAtRow(r) - 1) * 0.5}px` }} />
            ))}
            {Array.from({ length: cols + 1 }, (_, i) => (
              <div
                key={i}
                className={`fretboard__wire ${i === 0 && fretFrom === 1 ? 'fretboard__wire--nut' : ''}`}
                style={{ [hand === 'left' ? 'right' : 'left']: `${(i / cols) * 100}%` } as React.CSSProperties}
              />
            ))}
            {Array.from({ length: cols }, (_, i) => {
              const f = fretFrom + i
              const side = hand === 'left' ? 'right' : 'left'
              return (
                <span key={f} className="fretboard__num" style={{ [side]: `${((i + 0.5) / cols) * 100}%` } as React.CSSProperties}>
                  {[3, 5, 7, 9, 12].includes(f) ? <b className="fretboard__inlay" /> : null}
                  {f}
                </span>
              )
            })}
            {hintSpots.map((p, i) => {
              if (p.fret < fretFrom || p.fret > fretTo) return null
              const side = hand === 'left' ? 'right' : 'left'
              return (
                <span
                  key={`h${i}`}
                  className={`fretboard__hint ${hint?.level === 'faded' ? 'is-faded' : ''}`}
                  style={{ top: `${((rowOf(p.string) + 0.5) / 6) * 100}%`, [side]: `${((p.fret - fretFrom + 0.5) / cols) * 100}%` } as React.CSSProperties}
                >
                  {hint?.level === 'full' && p.finger ? p.finger : ''}
                </span>
              )
            })}
            {pressed.map((p, i) => {
              if (p.fret < fretFrom || p.fret > fretTo) return null
              const side = hand === 'left' ? 'right' : 'left'
              return (
                <span
                  key={`p${i}`}
                  className="fretboard__finger"
                  style={{ top: `${((rowOf(p.string) + 0.5) / 6) * 100}%`, [side]: `${((p.fret - fretFrom + 0.5) / cols) * 100}%` } as React.CSSProperties}
                />
              )
            })}
            {mode === 'tap' && <span className="fretboard__memo">왼손은 쉬어요</span>}
          </div>
        )}
        {mode === 'button' && (
          <div className="chordbtns">
            {buttons.map((id) => {
              const c = CHORDS[id]
              const next = hint?.chord === id && hint.level !== 'name'
              return (
                <div
                  key={id}
                  data-chord={id}
                  className={`chordbtn ${pressedBtn === id ? 'is-down' : ''} ${next ? (hint?.level === 'faded' ? 'is-next-faded' : 'is-next') : ''}`}
                >
                  <span className="chordbtn__name">
                    {c?.name ?? id}
                    {id === 'A5h' && <small> 5프렛</small>}
                  </span>
                  {c && c.id !== 'open' && hint?.level !== 'name' && (
                    <ChordDiagram chord={c} className={`chordbtn__diagram ${hint?.level === 'faded' ? 'is-faded' : ''}`} />
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div ref={rightRef} className="pad__right">
        <div className="strum__bridge" aria-hidden="true">
          <span>팜뮤트</span>
        </div>
        {rows.map((r) => {
          const s = stringAtRow(r)
          return (
            <div key={r} className="strum__row" style={{ top: `${((r + 0.5) / 6) * 100}%` }}>
              <div
                ref={(el) => {
                  stringEls.current[s] = el
                }}
                className="strum__string"
                style={{ height: `${1 + (s - 1) * 0.6}px` }}
              />
              <span className={`strum__label ${showNames ? 'is-big' : ''}`}>
                {s}
                {showNames && <em>{STRING_LETTERS[6 - s]} {STRING_NAMES[6 - s]}</em>}
              </span>
            </div>
          )
        })}
        <svg className="strum__trail" aria-hidden="true">
          <polyline ref={trailRef} points="" />
        </svg>
        <span className="strum__memo">{mode === 'tap' ? '줄을 탭, 위아래로 쓸기' : '위아래로 쓸기'}</span>
      </div>
    </div>
  )
})

export default InputPad

/** 스테이지에 나오는 프렛으로 지판 창 범위를 정해요 (최소 5칸) */
export function fretWindow(fretsUsed: number[]): { from: number; to: number } {
  const fs = fretsUsed.filter((f) => f > 0)
  if (!fs.length) return { from: 1, to: 5 }
  let from = Math.min(...fs)
  let to = Math.max(...fs)
  from = from <= 3 ? 1 : from - 1
  if (to - from < 4) to = from + 4
  return { from, to }
}

/** 코드 → 지판 힌트 자리 */
export function chordSpots(id: string) {
  const c = CHORDS[id]
  if (!c) return []
  return fretted(c).map((p) => ({ ...p, finger: c.fingers[6 - p.string] }))
}
