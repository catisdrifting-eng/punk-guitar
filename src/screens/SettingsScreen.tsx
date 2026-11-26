/** 설정 (PLAN.md 4-8): 소리 크기, 진동, 왼손잡이, 줄 순서, 효과 줄이기, 싱크 맞추기 */
import { useState } from 'react'
import { resetProgress, updateSettings, useStore } from '../lib/storage'
import { setMasterVolume, startAudio, uiGuitarInstance } from '../audio/engine'
import StampButton from '../components/StampButton'
import './SettingsScreen.css'

interface Props {
  onBack: () => void
  onSync: () => void
  onGuitar: () => void
}

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

export default function SettingsScreen({ onBack, onSync, onGuitar }: Props) {
  const s = useStore((st) => st.settings)
  const sync = useStore((st) => st.syncOffsetMs)
  const [resetStep, setResetStep] = useState(0)

  const setVolume = (v: number) => {
    updateSettings({ volume: v })
    setMasterVolume(v)
  }
  const testSound = () => {
    void startAudio().then(() => {
      setMasterVolume(s.volume)
      uiGuitarInstance().strum([0, 2, 2, -1, -1, -1], 'down', 0)
    })
  }

  return (
    <main className="settings paper-noise">
      <header className="settings__bar">
        <StampButton onClick={onBack}>‹ 지도</StampButton>
        <h1 className="settings__title">설정</h1>
      </header>
      <div className="settings__grid">
        <section className="settings__item settings__item--guitar">
          <h2>실제 기타</h2>
          <div className="settings__row">
            <StampButton tone="pink" onClick={onGuitar}>
              기타 연결
            </StampButton>
            <b>{s.inputSource === 'guitar' ? '켜짐' : '꺼짐 (화면 터치)'}</b>
          </div>
          <p>오디오 인터페이스로 일렉기타를 연결해서, 진짜 기타 소리로 판정해요</p>
        </section>

        <section className="settings__item">
          <h2>소리 크기</h2>
          <div className="settings__row">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              onPointerUp={testSound}
              aria-label="소리 크기"
            />
            <b className="settings__num">{Math.round(s.volume * 100)}</b>
          </div>
        </section>

        <section className="settings__item">
          <h2>치는 손</h2>
          <div className="settings__row">
            <StampButton selected={s.hand === 'right'} onClick={() => updateSettings({ hand: 'right' })}>
              오른손
            </StampButton>
            <StampButton selected={s.hand === 'left'} onClick={() => updateSettings({ hand: 'left' })}>
              왼손
            </StampButton>
          </div>
          <p>왼손이면 입력 영역의 좌우가 바뀌어요</p>
        </section>

        <section className="settings__item">
          <h2>줄 순서</h2>
          <div className="settings__row">
            <StampButton selected={s.stringOrder === 'tab'} onClick={() => updateSettings({ stringOrder: 'tab' })}>
              타브 악보
            </StampButton>
            <StampButton selected={s.stringOrder === 'guitar'} onClick={() => updateSettings({ stringOrder: 'guitar' })}>
              기타 모양
            </StampButton>
          </div>
          <p>{s.stringOrder === 'tab' ? '맨 위가 1번 줄(가는 줄)이에요' : '맨 위가 6번 줄(굵은 줄)이에요. 기타를 내려다본 모양'}</p>
        </section>

        <section className="settings__item">
          <h2>효과</h2>
          <div className="settings__row">
            <StampButton selected={s.effects === 'full'} onClick={() => updateSettings({ effects: 'full' })}>
              보통
            </StampButton>
            <StampButton selected={s.effects === 'reduced'} onClick={() => updateSettings({ effects: 'reduced' })}>
              줄이기
            </StampButton>
          </div>
          <p>화면이 버벅이거나 어지러우면 줄여요</p>
        </section>

        <section className="settings__item">
          <h2>진동</h2>
          <div className="settings__row">
            <StampButton selected={s.vibration && canVibrate} disabled={!canVibrate} onClick={() => updateSettings({ vibration: true })}>
              켜기
            </StampButton>
            <StampButton selected={!s.vibration || !canVibrate} disabled={!canVibrate} onClick={() => updateSettings({ vibration: false })}>
              끄기
            </StampButton>
          </div>
          <p>{canVibrate ? '미스일 때 짧게 떨려요' : '이 기기는 진동을 지원하지 않아요'}</p>
        </section>

        <section className="settings__item">
          <h2>싱크 맞추기</h2>
          <div className="settings__row">
            <StampButton tone="pink" onClick={onSync}>
              맞추러 가기
            </StampButton>
            <b className="settings__num">{sync}ms</b>
          </div>
          <p>블루투스 이어폰은 소리가 늦어서 꼭 해 주세요</p>
        </section>

        <section className="settings__item settings__item--danger">
          <h2>기록 지우기</h2>
          <div className="settings__row">
            {resetStep === 0 && <StampButton onClick={() => setResetStep(1)}>처음부터 다시</StampButton>}
            {resetStep === 1 && (
              <>
                <StampButton tone="ink" onClick={() => { resetProgress(); setResetStep(2) }}>
                  정말 지울래요
                </StampButton>
                <StampButton onClick={() => setResetStep(0)}>아니요</StampButton>
              </>
            )}
            {resetStep === 2 && <b>지웠어요</b>}
          </div>
          <p>별과 기록이 모두 지워져요</p>
        </section>
      </div>
    </main>
  )
}
