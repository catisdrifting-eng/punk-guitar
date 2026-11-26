/** 보스 등장 (PLAN.md 5.4): 포스터가 찢어지면서 곡 제목이 오려붙인 글자로 등장해요. 곡이 시작되기 전에만 보여요. */
import { useEffect } from 'react'
import type { Stage } from '../data/types'
import CutoutTitle from '../components/CutoutTitle'
import { useReducedEffects } from '../lib/useReducedEffects'
import './BossIntro.css'

export default function BossIntro({ stage, onDone }: { stage: Stage; onDone: () => void }) {
  const reduced = useReducedEffects()
  useEffect(() => {
    const t = setTimeout(onDone, reduced ? 1200 : 2600)
    return () => clearTimeout(t)
  }, [onDone, reduced])
  const title = stage.title.replace(/^보스\s*/, '').replace(/^엔딩\s*/, '').replace(/"/g, '') || stage.title
  return (
    <div className={`boss ${reduced ? 'is-reduced' : ''}`} onClick={onDone} role="dialog" aria-label={`보스 ${title}`}>
      <div className="boss__stage">
        <span className="boss__label">{stage.id === 'E-1' ? 'FINAL' : 'BOSS'}</span>
        <CutoutTitle text={title} seed={stage.world * 13} className="boss__title" />
        <span className="boss__memo">{stage.learn}</span>
      </div>
      <div className="boss__half boss__half--l" />
      <div className="boss__half boss__half--r" />
      <span className="boss__skip">탭하면 바로 시작</span>
    </div>
  )
}
