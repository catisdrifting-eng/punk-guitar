/** 코드 도감 (PLAN.md 4-7): 배운 코드가 스티커 앨범에 모여요. 누르면 소리가 나고 모양이 보여요. */
import { useState } from 'react'
import { motion } from 'motion/react'
import { CHORDS } from '../data/chords'
import { useStore } from '../lib/storage'
import { uiGuitarInstance, startAudio } from '../audio/engine'
import ChordDiagram from '../components/ChordDiagram'
import StampButton from '../components/StampButton'
import './CodexScreen.css'

interface Props {
  onBack: () => void
}

const LIST = Object.values(CHORDS).filter((c) => c.id !== 'open')
const PAPERS = ['yellow', 'pink', 'blue', 'paper'] as const

export default function CodexScreen({ onBack }: Props) {
  const progress = useStore((s) => s.progress)
  const learned = (from: string) => (progress[from]?.stars ?? 0) > 0
  const [sel, setSel] = useState<string | null>(() => LIST.find((c) => learned(c.from))?.id ?? null)
  const count = LIST.filter((c) => learned(c.from)).length
  const cur = sel ? CHORDS[sel] : null

  const tap = (id: string) => {
    setSel(id)
    void startAudio().then(() => uiGuitarInstance().strum(CHORDS[id].frets, 'down', 0))
  }

  return (
    <main className="codex paper-noise">
      <header className="codex__bar">
        <StampButton onClick={onBack}>‹ 지도</StampButton>
        <h1 className="codex__title">코드 도감</h1>
        <span className="codex__count">
          {count} / {LIST.length}
        </span>
      </header>
      <div className="codex__body">
        <section className="codex__album">
          {LIST.map((c, i) => {
            const ok = learned(c.from)
            return (
              <button
                key={c.id}
                className={`codex__sticker codex__sticker--${PAPERS[i % 4]} ${ok ? '' : 'is-locked'} ${sel === c.id ? 'is-sel' : ''}`}
                style={{ rotate: `${[-4, 3, -2, 5, -3][i % 5]}deg` }}
                disabled={!ok}
                onClick={() => tap(c.id)}
                aria-label={ok ? `${c.name} 코드` : `${c.from}에서 배워요`}
              >
                {ok ? (
                  <>
                    <b>{c.name}</b>
                    {c.id.endsWith('f') && <small>3손가락</small>}
                    {c.id === 'A5h' && <small>5프렛</small>}
                  </>
                ) : (
                  <>
                    <b>?</b>
                    <small>{c.from}</small>
                  </>
                )}
              </button>
            )
          })}
        </section>
        <aside className="codex__detail">
          {cur ? (
            <motion.div key={cur.id} className="codex__big" initial={{ scale: 0.6, rotate: -10, opacity: 0 }} animate={{ scale: 1, rotate: -2, opacity: 1 }}>
              <span className="tape codex__tape" aria-hidden="true" />
              <span className="codex__name">{cur.name}</span>
              <ChordDiagram chord={cur} className="codex__diagram" />
              <span className="codex__frets">{cur.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}</span>
              <span className="codex__from">{cur.from}에서 배웠어요 · 누르면 소리가 나요</span>
            </motion.div>
          ) : (
            <p className="codex__empty">코드를 배우면 여기에 스티커가 붙어요</p>
          )}
        </aside>
      </div>
    </main>
  )
}
