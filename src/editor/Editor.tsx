/**
 * 스테이지 에디터 (PLAN.md 7장 3단계, 개발용)
 * 박자 칸에 노트를 찍고, 미리 듣고, JSON을 복사해요. '바로 플레이'로 게임에서 해볼 수 있어요.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { BackingStyle, HintLevel, InputMode, Note, Stage, StringNo } from '../data/types'
import { CHORDS } from '../data/chords'
import { STAGES } from '../data/stages'
import { Band, Guitar, Scheduler, nativeContext, startAudio } from '../audio/engine'
import { buildBacking } from '../audio/backing'
import { AudioClock } from '../game/clock'
import StampButton from '../components/StampButton'
import type { PlayResult } from '../lib/score'
import './Editor.css'

const PlayScreen = lazy(() => import('../screens/PlayScreen'))

type Tool = Note['type']
const TOOLS: { id: Tool; label: string }[] = [
  { id: 'pick', label: '튕기기' },
  { id: 'strum', label: '쓸기' },
  { id: 'hammer', label: '해머온' },
  { id: 'pull', label: '풀오프' },
  { id: 'slide', label: '슬라이드' },
  { id: 'bend', label: '벤딩' },
  { id: 'vibrato', label: '비브라토' },
  { id: 'rest', label: '쉼표' },
]
const STYLES: BackingStyle[] = ['half', 'punk-basic', 'drive', 'gallop', 'solo', 'sticks']
const DRAFT = 'editorDraft'

function blank(): Stage {
  return {
    id: 'new',
    world: 1,
    title: '새 스테이지',
    learn: '',
    bpm: 80,
    input: 'tap',
    hint: 'full',
    backing: { style: 'punk-basic', bars: 9 },
    notes: [],
  }
}

function loadDraft(): Stage {
  try {
    const raw = localStorage.getItem(DRAFT)
    if (raw) return JSON.parse(raw) as Stage
  } catch {
    /* 없음 */
  }
  return blank()
}

/** 사람이 읽기 좋은 JSON: 노트는 한 줄에 하나 */
export function stageToJson(s: Stage): string {
  const { notes, ...rest } = s
  const head = JSON.stringify(rest, null, 2).replace(/\n}$/, '')
  const body = notes.map((n) => '    ' + JSON.stringify(n)).join(',\n')
  return `${head},\n  "notes": [\n${body}\n  ]\n}\n`
}

export default function Editor() {
  const [stage, setStage] = useState<Stage>(loadDraft)
  const [tool, setTool] = useState<Tool>('pick')
  const [fret, setFret] = useState(0)
  const [toFret, setToFret] = useState(3)
  const [chord, setChord] = useState('E5')
  const [dir, setDir] = useState<'down' | 'up'>('down')
  const [mute, setMute] = useState(false)
  const [len, setLen] = useState(1)
  const [semis, setSemis] = useState(1)
  const [step, setStep] = useState(0.5)
  const [playing, setPlaying] = useState(false)
  const [head, setHead] = useState(-1)
  const [testing, setTesting] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [jsonOpen, setJsonOpen] = useState(false)
  const [paste, setPaste] = useState('')
  const preview = useRef<{ band: Band; guitar: Guitar; sched: Scheduler; raf: number; timers: number } | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT, JSON.stringify(stage))
    } catch {
      /* 저장 안 됨 */
    }
  }, [stage])

  const totalBeats = stage.backing.bars * 4
  const cols = Math.round(totalBeats / step)
  const set = (patch: Partial<Stage>) => setStage((s) => ({ ...s, ...patch }))

  const noteAt = (beat: number, row: number) =>
    stage.notes.findIndex((n) => {
      if (Math.abs(n.beat - beat) > 1e-6) return false
      if (row === 0) return n.type === 'strum'
      if (row === 7) return n.type === 'rest'
      return 'string' in n && n.string === row
    })

  const toggle = (beat: number, row: number) => {
    const i = noteAt(beat, row)
    if (i >= 0) {
      setStage((s) => ({ ...s, notes: s.notes.filter((_, k) => k !== i) }))
      return
    }
    let n: Note | null = null
    const string = row as StringNo
    if (row === 0) n = { beat, type: 'strum', chord, dir, ...(mute ? { mute: true } : {}) }
    else if (row === 7) n = { beat, type: 'rest', beats: len }
    else if (tool === 'pick') n = { beat, type: 'pick', string, fret }
    else if (tool === 'hammer' || tool === 'pull') n = { beat, type: tool, string, fret }
    else if (tool === 'slide') n = { beat, type: 'slide', string, fret, toFret }
    else if (tool === 'bend') n = { beat, type: 'bend', string, fret, semitones: semis }
    else if (tool === 'vibrato') n = { beat, type: 'vibrato', string, fret, beats: len }
    else if (tool === 'strum') n = { beat, type: 'strum', chord, dir, ...(mute ? { mute: true } : {}) }
    else if (tool === 'rest') n = { beat, type: 'rest', beats: len }
    if (!n) return
    setStage((s) => ({ ...s, notes: [...s.notes, n!].sort((a, b) => a.beat - b.beat) }))
  }

  const label = (n: Note) => {
    switch (n.type) {
      case 'pick': return String(n.fret)
      case 'strum': return `${CHORDS[n.chord]?.name ?? n.chord}${n.dir === 'down' ? '↓' : '↑'}${n.mute ? 'M' : ''}`
      case 'hammer': return `h${n.fret}`
      case 'pull': return `p${n.fret}`
      case 'slide': return `${n.fret}/${n.toFret}`
      case 'bend': return `${n.fret}b`
      case 'vibrato': return `${n.fret}~`
      case 'rest': return '쉼'
    }
  }

  /* ── 미리 듣기 ── */
  const stopPreview = () => {
    const p = preview.current
    if (!p) return
    cancelAnimationFrame(p.raf)
    clearInterval(p.timers)
    p.sched.stop()
    p.band.out.gain.rampTo(0, 0.05)
    p.guitar.out.gain.rampTo(0, 0.05)
    setTimeout(() => {
      p.band.dispose()
      p.guitar.dispose()
    }, 300)
    preview.current = null
    setPlaying(false)
    setHead(-1)
  }

  const startPreview = async () => {
    stopPreview()
    await startAudio()
    const band = new Band()
    const guitar = new Guitar()
    const spb = 60 / stage.bpm
    const t0 = nativeContext().currentTime + 0.3
    const sched = new Scheduler(buildBacking(stage), band, t0, spb)
    sched.start()
    const notes = [...stage.notes].sort((a, b) => a.beat - b.beat)
    let ni = 0
    // 노트 소리도 오디오 시각으로 예약 (타이머는 예약 시점만 정해요)
    const timers = window.setInterval(() => {
      const horizon = nativeContext().currentTime + 0.3
      while (ni < notes.length && t0 + notes[ni].beat * spb < horizon) {
        const n = notes[ni++]
        const t = t0 + n.beat * spb
        if (n.type === 'strum') guitar.strum((CHORDS[n.chord] ?? CHORDS.open).frets, n.dir, t, { mute: n.mute })
        else if (n.type === 'pick' || n.type === 'vibrato' || n.type === 'hammer' || n.type === 'pull') guitar.pick(n.string, n.fret, t)
        else if (n.type === 'slide') {
          guitar.pick(n.string, n.fret, t)
          guitar.legato(n.string, n.toFret, t + spb * 0.4, 0.08)
        } else if (n.type === 'bend') {
          guitar.pick(n.string, n.fret, t)
          guitar.bend(n.string, n.semitones, t + 0.05)
        }
      }
    }, 40)
    const clock = new AudioClock()
    const p = { band, guitar, sched, raf: 0, timers }
    preview.current = p
    setPlaying(true)
    const loop = () => {
      const beat = (clock.now() - t0) / spb
      setHead(beat)
      if (beat > totalBeats + 1) {
        stopPreview()
        return
      }
      p.raf = requestAnimationFrame(loop)
    }
    p.raf = requestAnimationFrame(loop)
  }

  useEffect(() => stopPreview, [])

  const json = useMemo(() => stageToJson(stage), [stage])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json)
      setMsg('JSON을 복사했어요')
    } catch {
      setJsonOpen(true)
      setMsg('복사가 막혔어요. 아래 글을 길게 눌러 복사하세요')
    }
  }

  const load = (id: string) => {
    if (id === '__new') return setStage(blank())
    const s = STAGES.find((s) => s.id === id)
    if (s) setStage(JSON.parse(JSON.stringify(s)))
  }

  const importJson = () => {
    try {
      const s = JSON.parse(paste) as Stage
      if (!Array.isArray(s.notes)) throw new Error()
      setStage(s)
      setMsg('불러왔어요')
      setPaste('')
    } catch {
      setMsg('JSON이 올바르지 않아요')
    }
  }

  if (testing !== null) {
    return (
      <Suspense fallback={<div className="editor__loading">준비 중…</div>}>
        <PlayScreen
          key={testing}
          stage={stage}
          speed={1}
          onExit={() => setTesting(null)}
          onRetry={() => setTesting(Date.now())}
          onFinish={(r: PlayResult) => {
            setTesting(null)
            setMsg(`결과: ${Math.round(r.accuracy * 100)}% (퍼펙트 ${r.perfect}, 굿 ${r.good}, 미스 ${r.miss})`)
          }}
        />
      </Suspense>
    )
  }

  const rows = [0, 1, 2, 3, 4, 5, 6, 7]
  const rowName = (r: number) => (r === 0 ? '쓸기' : r === 7 ? '쉼' : `${r}번`)
  const needsFret = ['pick', 'hammer', 'pull', 'slide', 'bend', 'vibrato'].includes(tool)

  return (
    <main className="editor">
      <header className="editor__top">
        <b className="editor__logo">에디터</b>
        <select value="" onChange={(e) => load(e.target.value)} aria-label="불러오기">
          <option value="">불러오기…</option>
          <option value="__new">새로 만들기</option>
          {STAGES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id} {s.title}
            </option>
          ))}
        </select>
        <input className="editor__w60" value={stage.id} onChange={(e) => set({ id: e.target.value })} aria-label="번호" />
        <input className="editor__w140" value={stage.title} onChange={(e) => set({ title: e.target.value })} aria-label="이름" />
        <label>
          BPM
          <input className="editor__w48" type="number" value={stage.bpm} onChange={(e) => set({ bpm: Number(e.target.value) || 60 })} />
        </label>
        <select value={stage.input} onChange={(e) => set({ input: e.target.value as InputMode })} aria-label="입력">
          <option value="tap">탭</option>
          <option value="button">코드 버튼</option>
          <option value="shape">모양 잡기</option>
          <option value="fret">지판 탭</option>
        </select>
        <select value={stage.hint} onChange={(e) => set({ hint: e.target.value as HintLevel })} aria-label="힌트">
          <option value="full">힌트 다</option>
          <option value="faded">힌트 흐리게</option>
          <option value="name">이름만</option>
        </select>
        <select value={stage.backing.style} onChange={(e) => set({ backing: { ...stage.backing, style: e.target.value as BackingStyle } })} aria-label="반주">
          {STYLES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <label>
          마디
          <input
            className="editor__w48"
            type="number"
            value={stage.backing.bars}
            onChange={(e) => set({ backing: { ...stage.backing, bars: Math.max(2, Number(e.target.value) || 2) } })}
          />
        </label>
      </header>

      <section className="editor__tools">
        {TOOLS.map((t) => (
          <button key={t.id} className={`editor__tool ${tool === t.id ? 'is-on' : ''}`} onClick={() => setTool(t.id)}>
            {t.label}
          </button>
        ))}
        {needsFret && (
          <label>
            프렛
            <input className="editor__w48" type="number" min={0} max={15} value={fret} onChange={(e) => setFret(Number(e.target.value))} />
          </label>
        )}
        {tool === 'slide' && (
          <label>
            →
            <input className="editor__w48" type="number" min={0} max={15} value={toFret} onChange={(e) => setToFret(Number(e.target.value))} />
          </label>
        )}
        {tool === 'bend' && (
          <label>
            반음
            <input className="editor__w48" type="number" min={1} max={2} value={semis} onChange={(e) => setSemis(Number(e.target.value))} />
          </label>
        )}
        {(tool === 'vibrato' || tool === 'rest') && (
          <label>
            길이(박)
            <input className="editor__w48" type="number" min={0.5} step={0.5} value={len} onChange={(e) => setLen(Number(e.target.value))} />
          </label>
        )}
        <span className="editor__sep" />
        <select value={chord} onChange={(e) => setChord(e.target.value)} aria-label="코드">
          {Object.values(CHORDS).map((c) => (
            <option key={c.id} value={c.id}>
              {c.id === c.name ? c.name : `${c.name} (${c.id})`}
            </option>
          ))}
        </select>
        <button className="editor__tool" onClick={() => setDir(dir === 'down' ? 'up' : 'down')}>
          {dir === 'down' ? '↓ 다운' : '↑ 업'}
        </button>
        <button className={`editor__tool ${mute ? 'is-on' : ''}`} onClick={() => setMute(!mute)}>
          팜뮤트
        </button>
        <select value={step} onChange={(e) => setStep(Number(e.target.value))} aria-label="칸 크기">
          <option value={1}>칸=1박</option>
          <option value={0.5}>칸=1/2박</option>
          <option value={0.25}>칸=1/4박</option>
        </select>
      </section>

      <section className="editor__grid" style={{ touchAction: 'pan-x pan-y' }}>
        <div className="editor__rows" style={{ width: `${cols * 34 + 48}px` }}>
          {rows.map((r) => (
            <div key={r} className={`editor__row ${r === 0 ? 'is-strum' : ''}`}>
              <span className="editor__rowname">{rowName(r)}</span>
              {Array.from({ length: cols }, (_, c) => {
                const beat = Math.round(c * step * 1000) / 1000
                const i = noteAt(beat, r)
                const n = i >= 0 ? stage.notes[i] : null
                const onBeat = Math.abs(beat - Math.round(beat)) < 1e-6
                const bar = onBeat && Math.round(beat) % 4 === 0
                return (
                  <button
                    key={c}
                    className={`editor__cell ${onBeat ? 'is-beat' : ''} ${bar ? 'is-bar' : ''} ${beat < 4 ? 'is-count' : ''} ${n ? 'has-note' : ''}`}
                    onClick={() => toggle(beat, r)}
                  >
                    {n ? label(n) : r === 0 && bar ? Math.round(beat) / 4 : ''}
                  </button>
                )
              })}
            </div>
          ))}
          {head >= 0 && <div className="editor__head" style={{ left: `${48 + (head / step) * 34}px` }} />}
        </div>
      </section>

      <footer className="editor__bottom">
        {playing ? <StampButton onClick={stopPreview}>■ 멈춤</StampButton> : <StampButton onClick={startPreview}>▶ 미리 듣기</StampButton>}
        <StampButton
          tone="pink"
          onClick={() => {
            stopPreview()
            setTesting(Date.now())
          }}
          disabled={!stage.notes.length}
        >
          바로 플레이
        </StampButton>
        <StampButton onClick={copy}>JSON 복사</StampButton>
        <StampButton onClick={() => setJsonOpen(!jsonOpen)}>{jsonOpen ? '닫기' : 'JSON 보기'}</StampButton>
        <span className="editor__msg">
          노트 {stage.notes.filter((n) => n.type !== 'rest').length}개 · {msg}
        </span>
        <a className="editor__home" href="/">
          게임으로
        </a>
      </footer>

      {jsonOpen && (
        <div className="editor__json">
          <textarea readOnly value={json} onFocus={(e) => e.currentTarget.select()} />
          <div className="editor__paste">
            <textarea placeholder="여기에 JSON을 붙여넣고 '불러오기'" value={paste} onChange={(e) => setPaste(e.target.value)} />
            <StampButton onClick={importJson} disabled={!paste}>
              불러오기
            </StampButton>
          </div>
        </div>
      )}
    </main>
  )
}
