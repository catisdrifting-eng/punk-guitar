/** 결과 화면 (PLAN.md 4-6, 5.4 '결과') */
import type { CSSProperties } from 'react'
import { motion } from 'motion/react'
import type { PlayResult } from '../lib/score'
import type { Stage } from '../data/types'
import StampButton from '../components/StampButton'
import { useReducedEffects } from '../lib/useReducedEffects'
import './ResultScreen.css'

interface Props {
  stage: Stage
  result: PlayResult
  newBest?: boolean
  hasNext: boolean
  nextLocked?: boolean
  onRetry: () => void
  onNext: () => void
  onMap: () => void
}

const scraps = ['paper', 'pink', 'yellow', 'blue', 'ink'] as const

export default function ResultScreen({ stage, result, newBest, hasNext, nextLocked, onRetry, onNext, onMap }: Props) {
  const reduced = useReducedEffects()
  const pct = String(Math.round(result.accuracy * 100))
  const cleared = result.stars > 0
  const d = reduced ? 0 : 1
  const message = !cleared
    ? '아깝다! 70%면 클리어예요'
    : result.stars === 3
      ? '완벽해요!'
      : result.speed < 1
        ? '클리어! 별 2~3개는 100% 속도에서 받아요'
        : result.stars === 2
          ? '좋아요! 95%면 별 3개'
          : '클리어! 85%면 별 2개'

  return (
    <main className="result paper-noise">
      {result.stars === 3 && !reduced && (
        <div className="result__burst" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ '--i': i } as CSSProperties} />
          ))}
        </div>
      )}

      <section className="result__left">
        <p className="result__stage">
          <b>{stage.id}</b> {stage.title}
          {result.speed < 1 && <em> · 속도 {Math.round(result.speed * 100)}%</em>}
        </p>
        <div className="result__score" aria-label={`정확도 ${pct}퍼센트`}>
          {[...pct, '%'].map((ch, i) => (
            <motion.span
              key={i}
              className={`result__digit result__digit--${scraps[(i * 3 + 1) % scraps.length]}`}
              initial={d ? { scale: 2.4, opacity: 0, rotate: 0 } : false}
              animate={{ scale: 1, opacity: 1, rotate: [-8, 6, -4, 7][i % 4] }}
              transition={{ delay: 0.15 + i * 0.18 * d, type: 'spring', stiffness: 500, damping: 18 }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
        <div className="result__stars" aria-label={`별 ${result.stars}개`}>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className={`result__star ${i < result.stars ? 'is-on' : ''}`}
              initial={d ? { scale: 0, rotate: -40 } : false}
              animate={{ scale: 1, rotate: [-12, 4, 14][i] }}
              transition={{ delay: 0.8 * d + i * 0.22 * d, type: 'spring', stiffness: 600, damping: 14 }}
            >
              ★
            </motion.span>
          ))}
        </div>
        <p className="result__msg">{message}</p>
      </section>

      <section className="result__card">
        <span className="tape result__tape" aria-hidden="true" />
        {newBest && cleared && <span className="result__best">최고 기록!</span>}
        <dl className="result__counts">
          <div className="is-perfect"><dt>퍼펙트</dt><dd>{result.perfect}</dd></div>
          <div className="is-good"><dt>굿</dt><dd>{result.good}</dd></div>
          <div className="is-miss"><dt>미스</dt><dd>{result.miss}</dd></div>
          <div><dt>최대 콤보</dt><dd>{result.maxCombo}</dd></div>
        </dl>
        <p className="result__worst">
          {result.worst && result.miss + result.good > 0
            ? `가장 많이 틀린 곳: ${result.worst.from}~${result.worst.to}마디`
            : '틀린 곳 없음!'}
        </p>
        <div className="result__buttons">
          <StampButton onClick={onRetry}>다시 하기</StampButton>
          {hasNext ? (
            <StampButton tone="pink" onClick={onNext} disabled={nextLocked}>
              {nextLocked ? '클리어하면 열려요' : '다음'}
            </StampButton>
          ) : (
            <StampButton tone="pink" onClick={onMap}>지도로</StampButton>
          )}
        </div>
        {hasNext && (
          <button className="result__map" onClick={onMap}>
            월드맵으로
          </button>
        )}
      </section>
    </main>
  )
}
