/**
 * 월드맵 (PLAN.md 4-2, 5.4 '월드맵')
 * 월드 하나하나가 벽에 붙은 공연 포스터이고, 스테이지는 그 위에 붙은 스티커예요.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { STAGES } from '../data/stages'
import { WORLDS } from '../data/worlds'
import { currentStreak, useStore } from '../lib/storage'
import { currentStage, isUnlocked, totalStars, worldUnlocked } from '../lib/progress'
import { useReducedEffects } from '../lib/useReducedEffects'
import CutoutTitle from '../components/CutoutTitle'
import './MapScreen.css'

interface Props {
  /** 방금 처음 깬 스테이지: 별 도장이 '쾅' */
  justCleared?: string | null
  onOpen: (stageId: string) => void
  onCodex?: () => void
  onSettings?: () => void
}

const SEEN = 'seenWorlds'
function readSeen(): number[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN) ?? '[1]') as number[]
  } catch {
    return [1]
  }
}

// 포스터 위 스티커 자리 (지그재그 길)
const SPOTS = [
  [12, 62], [30, 40], [48, 66], [64, 38], [80, 62], [30, 84], [56, 86], [82, 86], [12, 86],
]

export default function MapScreen({ justCleared, onOpen, onCodex, onSettings }: Props) {
  const progress = useStore((s) => s.progress)
  const streakRaw = useStore((s) => s.streak)
  const reduced = useReducedEffects()
  const wall = useRef<HTMLDivElement>(null)
  const [newWorld, setNewWorld] = useState<number | null>(null)
  const stars = totalStars(progress)
  const max = STAGES.length * 3
  const streak = currentStreak(streakRaw)
  const cur = currentStage(progress)

  // 새로 열린 월드: 포스터가 테이프로 '착'
  useEffect(() => {
    const seen = readSeen()
    const open = WORLDS.filter((w) => worldUnlocked(w.id, progress)).map((w) => w.id)
    const fresh = open.find((id) => !seen.includes(id))
    if (fresh) {
      setNewWorld(fresh)
      try {
        localStorage.setItem(SEEN, JSON.stringify([...seen, fresh]))
      } catch {
        /* 무시 */
      }
    }
  }, [progress])

  // 지금 할 월드로 스크롤
  useLayoutEffect(() => {
    const w = STAGES.find((s) => s.id === cur)?.world ?? 1
    const el = wall.current?.querySelector<HTMLElement>(`[data-world="${newWorld ?? w}"]`)
    if (el && wall.current) wall.current.scrollLeft = el.offsetLeft - 24
  }, [cur, newWorld])

  return (
    <main className="map">
      <header className="map__bar">
        <span className="map__logo">펑크 기타</span>
        <span className="map__stat" aria-label={`별 ${stars}개`}>
          <b className="map__star">★</b> {stars}
          <small>/{max}</small>
        </span>
        <span className="map__stat map__streak" aria-label={`연속 ${streak}일`}>
          연속 <b>{streak}</b>일
        </span>
        <span className="map__space" />
        {onCodex && (
          <button className="map__btn" onClick={onCodex}>
            코드 도감
          </button>
        )}
        {onSettings && (
          <button className="map__btn" onClick={onSettings} aria-label="설정">
            설정
          </button>
        )}
      </header>

      <div className="map__wall" ref={wall}>
        {WORLDS.map((w, wi) => {
          const list = STAGES.filter((s) => s.world === w.id)
          if (!list.length) return null
          const open = worldUnlocked(w.id, progress)
          const fresh = newWorld === w.id && !reduced
          const got = list.reduce((a, s) => a + (progress[s.id]?.stars ?? 0), 0)
          return (
            <motion.section
              key={w.id}
              data-world={w.id}
              className={`poster poster--${w.paper} ${open ? '' : 'is-locked'}`}
              style={{ rotate: [-1.5, 1.2, -0.8, 1.6][wi % 4] }}
              initial={fresh ? { scale: 1.25, y: -40, opacity: 0 } : false}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ delay: 0.25, type: 'spring', stiffness: 420, damping: 20 }}
            >
              <span className="tape poster__tape poster__tape--l" aria-hidden="true" />
              <span className="tape poster__tape poster__tape--r" aria-hidden="true" />
              <div className="poster__head">
                <span className="poster__no">{w.id === 8 ? 'END' : `WORLD ${w.id}`}</span>
                <h2 className="poster__title">
                  <CutoutTitle text={w.title} seed={w.id * 5} className="poster__cutout" />
                </h2>
                <span className="poster__sub">
                  {w.sub} · ★{got}/{list.length * 3}
                </span>
              </div>
              {list.length > 1 && (
                <svg className="poster__path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <polyline points={list.map((_, i) => SPOTS[i % SPOTS.length].join(',')).join(' ')} />
                </svg>
              )}
              {list.map((s, i) => {
                const rec = progress[s.id]
                const unlocked = isUnlocked(s.id, progress)
                const [x, y] = list.length === 1 ? [50, 66] : SPOTS[i % SPOTS.length]
                const boss = s.boss || s.id === 'E-1'
                const stamp = justCleared === s.id && !reduced
                return (
                  <button
                    key={s.id}
                    className={`sticker ${boss ? 'sticker--boss' : ''} ${unlocked ? '' : 'is-locked'} ${s.id === cur ? 'is-current' : ''} ${rec?.stars ? 'is-cleared' : ''}`}
                    style={{ left: `${x}%`, top: `${y}%` }}
                    disabled={!unlocked}
                    onClick={() => onOpen(s.id)}
                    aria-label={`${s.id} ${s.title}${unlocked ? '' : ' (잠김)'}`}
                  >
                    <span className="sticker__id">{boss ? (s.id === 'E-1' ? '끝' : '보스') : s.id.split('-')[1]}</span>
                    {rec?.stars ? (
                      <motion.span
                        className="sticker__stars"
                        initial={stamp ? { scale: 3, opacity: 0, rotate: -30 } : false}
                        animate={{ scale: 1, opacity: 1, rotate: -8 }}
                        transition={{ delay: 0.5, type: 'spring', stiffness: 700, damping: 16 }}
                      >
                        {'★'.repeat(rec.stars)}
                        <i>{'★'.repeat(3 - rec.stars)}</i>
                      </motion.span>
                    ) : null}
                    {!unlocked && <span className="sticker__lock" aria-hidden="true">잠김</span>}
                  </button>
                )
              })}
              {!open && <p className="poster__lockmsg">앞 월드의 보스를 깨면 열려요</p>}
            </motion.section>
          )
        })}
        <div className="map__end" aria-hidden="true" />
      </div>
    </main>
  )
}
