import { lazy, Suspense, useState } from 'react'
import RotateNotice from './components/RotateNotice'
import StartScreen from './screens/StartScreen'
import ResultScreen from './screens/ResultScreen'
import SyncScreen from './screens/SyncScreen'
import MapScreen from './screens/MapScreen'
import StageCard from './screens/StageCard'
import TutorialScreen from './screens/TutorialScreen'
import CodexScreen from './screens/CodexScreen'
import SettingsScreen from './screens/SettingsScreen'
import BossIntro from './screens/BossIntro'
import GuitarSetupScreen from './screens/GuitarSetupScreen'
import { TUTORIALS } from './data/tutorials'
import { useIsPortrait } from './lib/useIsPortrait'
import { stageById, nextStage } from './data/stages'
import { getState, saveResult, setOnboarded } from './lib/storage'
import { startAudio } from './audio/engine'
import type { PlayResult } from './lib/score'

// 플레이 화면은 PixiJS가 커서 따로 불러와요 (첫 화면이 빨리 떠요)
const PlayScreen = lazy(() => import('./screens/PlayScreen'))

type Screen =
  | { name: 'start' }
  | { name: 'map'; card?: string | null; justCleared?: string | null }
  | { name: 'play'; stageId: string; speed: number; nonce: number }
  | { name: 'tutorial'; stageId: string; speed: number }
  | { name: 'codex' }
  | { name: 'settings' }
  | { name: 'guitar' }
  | { name: 'boss'; stageId: string; speed: number }
  | { name: 'result'; result: PlayResult; newBest: boolean; firstClear: boolean }
  | { name: 'sync'; back: Screen }

export default function App() {
  const portrait = useIsPortrait()
  const [screen, setScreen] = useState<Screen>(() => {
    // 자동 테스트용: ?debug&stage=2-8 이면 그 스테이지를 바로 시작
    const q = new URLSearchParams(location.search)
    const direct = q.has('debug') ? q.get('stage') : null
    if (direct && stageById(direct)) return { name: 'play', stageId: direct, speed: 1, nonce: 1 }
    // 확인용: ?stage=6-3 이면 월드맵에서 그 스테이지 카드를 열어요 ('시작'을 눌러야 iOS 소리가 켜져요)
    const card = q.get('stage')
    if (card && stageById(card)) return { name: 'map', card }
    return getState().onboarded ? { name: 'map' } : { name: 'start' }
  })

  /** 버튼을 누른 순간에 오디오를 켜요 (iOS 규칙) */
  const play = (stageId: string, speed = 1) => {
    void startAudio()
    setScreen({ name: 'play', stageId, speed, nonce: Date.now() })
  }

  /** 새 개념이 있는 스테이지는 처음에 튜토리얼부터 (깬 다음엔 건너뛰어요) */
  const begin = (stageId: string, speed = 1, forceTutorial = false) => {
    const st = stageById(stageId)
    const cleared = (getState().progress[stageId]?.stars ?? 0) > 0
    if (st?.tutorial && TUTORIALS[st.tutorial] && (!cleared || forceTutorial)) {
      void startAudio()
      setScreen({ name: 'tutorial', stageId, speed })
    } else if (st?.boss || st?.id === 'E-1') {
      void startAudio()
      setScreen({ name: 'boss', stageId, speed })
    } else play(stageId, speed)
  }

  const toMap = (justCleared: string | null = null) => {
    setOnboarded()
    setScreen({ name: 'map', justCleared })
  }

  let body: React.ReactNode = null
  switch (screen.name) {
    case 'start':
      body = <StartScreen onStart={() => begin('1-1')} onSync={() => setScreen({ name: 'sync', back: screen })} />
      break
    case 'map':
      body = (
        <>
          <MapScreen
            justCleared={screen.justCleared}
            onOpen={(id) => setScreen({ ...screen, card: id, justCleared: null })}
            onCodex={() => setScreen({ name: 'codex' })}
            onSettings={() => setScreen({ name: 'settings' })}
          />
          {screen.card && stageById(screen.card) && (
            <StageCard
              stage={stageById(screen.card)!}
              onClose={() => setScreen({ name: 'map' })}
              onStart={(speed) => begin(screen.card!, speed)}
              onTutorial={() => begin(screen.card!, 1, true)}
            />
          )}
        </>
      )
      break
    case 'play': {
      const stage = stageById(screen.stageId)!
      body = (
        <Suspense fallback={<div className="loading">준비 중…</div>}>
          <PlayScreen
            key={screen.nonce}
            stage={stage}
            speed={screen.speed}
            onExit={() => toMap()}
            onRetry={() => play(screen.stageId, screen.speed)}
            onFinish={(result) => {
              const { newBest, firstClear } = saveResult(result.stageId, result.stars, result.accuracy)
              setScreen({ name: 'result', result, newBest, firstClear })
            }}
          />
        </Suspense>
      )
      break
    }
    case 'result': {
      const stage = stageById(screen.result.stageId)!
      const next = nextStage(stage.id)
      const cleared = (getState().progress[stage.id]?.stars ?? 0) > 0
      const justCleared = screen.firstClear ? stage.id : null
      body = (
        <ResultScreen
          stage={stage}
          result={screen.result}
          newBest={screen.newBest}
          hasNext={!!next}
          nextLocked={!cleared}
          onRetry={() => play(stage.id, screen.result.speed)}
          onNext={() => {
            if (!next) return
            // 보스를 깨면 지도로 가서 새 포스터가 붙는 걸 봐요
            if (stage.boss && screen.firstClear) toMap(justCleared)
            else begin(next.id)
          }}
          onMap={() => toMap(justCleared)}
        />
      )
      break
    }
    case 'tutorial': {
      const st = stageById(screen.stageId)!
      body = <TutorialScreen key={st.id} stage={st} onDone={() => play(st.id, screen.speed)} />
      break
    }
    case 'boss': {
      const st = stageById(screen.stageId)!
      body = <BossIntro stage={st} onDone={() => play(st.id, screen.speed)} />
      break
    }
    case 'settings':
      body = (
        <SettingsScreen
          onBack={() => setScreen({ name: 'map' })}
          onSync={() => setScreen({ name: 'sync', back: { name: 'settings' } })}
          onGuitar={() => setScreen({ name: 'guitar' })}
        />
      )
      break
    case 'guitar':
      body = <GuitarSetupScreen onBack={() => setScreen({ name: 'settings' })} />
      break
    case 'codex':
      body = <CodexScreen onBack={() => setScreen({ name: 'map' })} />
      break
    case 'sync':
      body = <SyncScreen onBack={() => setScreen(screen.back)} />
      break
  }

  return (
    <>
      {body}
      {portrait && <RotateNotice />}
    </>
  )
}
