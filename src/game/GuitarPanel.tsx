/** 실제 기타 모드에서 입력 영역 대신 보여주는 판: 소리 크기, 들린 소리, 다음에 칠 것 */
import { useEffect, useRef } from 'react'
import { CHORDS, STRING_NAMES } from '../data/chords'
import { guitarInput } from '../audio/guitarInput'
import ChordDiagram from '../components/ChordDiagram'
import type { PadHint } from './InputPad'
import './GuitarPanel.css'

interface Props {
  hint: PadHint | null
  /** 다음 노트 설명 (예: "6번 줄 3프렛") */
  nextText?: string
  heard: { label: string; ok: boolean | null; n: number } | null
  memo?: string
}

export default function GuitarPanel({ hint, nextText, heard, memo }: Props) {
  const bar = useRef<HTMLDivElement>(null)

  // 소리 크기 막대: 매 프레임 transform만 바꿔요 (가벼움)
  useEffect(() => {
    let raf = 0
    const loop = () => {
      const v = Math.min(1, guitarInput.levelNow * 2.5)
      if (bar.current) bar.current.style.transform = `scaleX(${v})`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const chord = hint?.chord ? CHORDS[hint.chord] : null
  return (
    <div className="gpanel">
      <section className="gpanel__next">
        <span className="gpanel__tag">다음</span>
        {chord && chord.id !== 'open' ? (
          <div className="gpanel__chord">
            <b>{chord.name}</b>
            {chord.id === 'A5h' && <small>5프렛</small>}
            {hint?.level !== 'name' && <ChordDiagram chord={chord} className={`gpanel__diagram ${hint?.level === 'faded' ? 'is-faded' : ''}`} />}
          </div>
        ) : chord?.id === 'open' ? (
          <div className="gpanel__chord">
            <b>빈 줄</b>
            <small>6줄을 다 쓸기</small>
          </div>
        ) : (
          <p className="gpanel__text">{nextText ?? '…'}</p>
        )}
      </section>
      <section className="gpanel__ear">
        <span className="gpanel__tag">들린 소리</span>
        <span key={heard?.n} className={`gpanel__heard ${heard?.ok === true ? 'is-ok' : heard?.ok === false ? 'is-bad' : ''}`}>
          {heard?.label ?? '—'}
        </span>
        <div className="gpanel__meter" aria-hidden="true">
          <div ref={bar} className="gpanel__bar" />
        </div>
        {memo && <p className="gpanel__memo">{memo}</p>}
      </section>
    </div>
  )
}

/** 노트를 말로 (예: "6번 줄(미) 3프렛") */
export function describeNote(n: { type: string; string?: number; fret?: number; toFret?: number; semitones?: number }): string {
  if (n.string === undefined) return ''
  const s = `${n.string}번 줄(${STRING_NAMES[6 - n.string]})`
  const f = n.fret === 0 ? '빈 줄' : `${n.fret}프렛`
  switch (n.type) {
    case 'hammer': return `${s} ${f} 해머온`
    case 'pull': return `${s} ${f}로 풀오프`
    case 'slide': return `${s} ${n.fret}→${n.toFret}프렛 슬라이드`
    case 'bend': return `${s} ${f} 벤딩 ↑`
    case 'vibrato': return `${s} ${f} 비브라토 ~`
    default: return `${s} ${f}`
  }
}
