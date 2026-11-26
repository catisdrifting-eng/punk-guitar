/** 스테이지 카드 (PLAN.md 4-3): 배울 것, 최고 기록, 속도, 시작 */
import { useState } from 'react'
import { motion } from 'motion/react'
import type { Stage } from '../data/types'
import { useStore } from '../lib/storage'
import StampButton from '../components/StampButton'
import './StageCard.css'

interface Props {
  stage: Stage
  onStart: (speed: number) => void
  onClose: () => void
  onTutorial?: () => void
}

const INPUT_NAME: Record<string, string> = {
  tap: '탭',
  button: '코드 버튼',
  shape: '모양 잡기',
  fret: '지판 탭',
}

const SPEEDS = [0.7, 0.85, 1]

export default function StageCard({ stage, onStart, onClose, onTutorial }: Props) {
  const rec = useStore((s) => s.progress[stage.id])
  const [speed, setSpeed] = useState(1)

  return (
    <div className="card-wrap" onClick={onClose}>
      <motion.div
        className={`card ${stage.boss ? 'card--boss' : ''}`}
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.7, rotate: -8, opacity: 0 }}
        animate={{ scale: 1, rotate: -1.5, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 520, damping: 22 }}
        role="dialog"
        aria-label={`${stage.id} ${stage.title}`}
      >
        <span className="tape card__tape" aria-hidden="true" />
        <button className="card__close" onClick={onClose} aria-label="닫기">
          ×
        </button>
        <div className="card__left">
          <span className="card__id">{stage.id === 'E-1' ? '엔딩' : stage.id}</span>
          <h2 className="card__title">{stage.title}</h2>
          <p className="card__learn">{stage.learn}</p>
          <p className="card__meta">
            {INPUT_NAME[stage.sections ? 'shape' : stage.input]}
            {stage.sections ? ' + 구간마다 바뀜' : ''} · 속도 {stage.bpm}
          </p>
          {rec && stage.tutorial && onTutorial && (
            <button className="card__tut" onClick={onTutorial}>
              튜토리얼 다시 보기
            </button>
          )}
        </div>
        <div className="card__right">
          <div className="card__best">
            {rec ? (
              <>
                <span className="card__stars">
                  {'★'.repeat(rec.stars)}
                  <i>{'★'.repeat(3 - rec.stars)}</i>
                </span>
                <span>최고 {Math.round(rec.bestAccuracy * 100)}%</span>
              </>
            ) : (
              <span>아직 기록이 없어요</span>
            )}
          </div>
          <div className="card__speeds" role="group" aria-label="속도">
            {SPEEDS.map((s) => (
              <StampButton key={s} selected={speed === s} onClick={() => setSpeed(s)}>
                {Math.round(s * 100)}%
              </StampButton>
            ))}
          </div>
          <p className="card__note">{speed < 1 ? '연습 속도: 클리어는 되지만 별은 1개까지예요' : '100%에서 별 3개까지 받아요'}</p>
          <StampButton tone="pink" size="lg" onClick={() => onStart(speed)}>
            시작
          </StampButton>
        </div>
      </motion.div>
    </div>
  )
}
