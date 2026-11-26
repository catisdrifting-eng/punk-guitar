import { useState } from 'react'
import CutoutTitle from '../components/CutoutTitle'
import StampButton from '../components/StampButton'
import { startAudio, uiGuitarInstance } from '../audio/engine'
import { loadSettings, saveSettings, type Hand } from '../lib/storage'
import './StartScreen.css'

interface Props {
  onStart: () => void
  onSync?: () => void
}

/** 첫 실행 화면 (PLAN.md 4-1): 어느 손으로 치는지 묻고, '시작'에서 오디오를 켜요. */
export default function StartScreen({ onStart, onSync }: Props) {
  const [hand, setHand] = useState<Hand>(() => loadSettings().hand)
  const [soundOn, setSoundOn] = useState(true)

  const pickHand = (h: Hand) => {
    setHand(h)
    saveSettings({ ...loadSettings(), hand: h })
  }

  const start = async () => {
    saveSettings({ ...loadSettings(), hand })
    const ok = await startAudio()
    setSoundOn(ok)
    if (!ok) return
    uiGuitarInstance().pick(6, 0, 0, { mute: true, dur: 0.1 })
    onStart()
  }

  return (
    <main className={`start paper-noise ${hand === 'left' ? 'start--left' : ''}`}>
      {/* 뒤에 붙은 종이 조각과 스티커 */}
      <div className="start__stripe" aria-hidden="true" />
      <div className="start__strings" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <span key={n} style={{ height: `${n * 0.6 + 1}px` }} />
        ))}
      </div>
      <span className="start__sticker start__sticker--star" aria-hidden="true">★</span>
      <span className="start__sticker start__sticker--chord" aria-hidden="true">E5</span>
      <span className="start__sticker start__sticker--loud" aria-hidden="true">LOUD!</span>

      <section className="start__poster">
        <span className="start__tag">가제</span>
        <h1 className="start__title">
          <CutoutTitle text="펑크 기타" seed={3} />
        </h1>
        <p className="start__memo">폰으로 배우는 일렉기타</p>
        <ul className="start__steps" aria-label="배우는 순서">
          <li>리듬</li>
          <li>파워코드</li>
          <li>코드</li>
          <li>리프</li>
          <li>솔로</li>
        </ul>
      </section>

      <section className="start__card" aria-live="polite">
        <span className="tape start__tape start__tape--a" aria-hidden="true" />
        <span className="tape start__tape start__tape--b" aria-hidden="true" />

        <h2 className="start__question">어느 손으로 쳐요?</h2>
        <p className="start__hint">줄을 치는 손이에요</p>
        <div className="start__hands" role="group" aria-label="치는 손">
          <StampButton selected={hand === 'right'} onClick={() => pickHand('right')}>
            오른손
          </StampButton>
          <StampButton selected={hand === 'left'} onClick={() => pickHand('left')}>
            왼손
          </StampButton>
        </div>
        <StampButton tone="pink" size="lg" className="start__go" onClick={start}>
          시작
        </StampButton>
        <p className="start__small">{soundOn ? '소리가 나요. 볼륨을 켜 주세요' : '소리가 안 켜졌어요. 무음 모드를 끄고 다시 눌러 주세요'}</p>
        {onSync && (
          <button className="start__link" onClick={onSync}>
            블루투스 이어폰이면: 싱크 맞추기
          </button>
        )}
      </section>
    </main>
  )
}
