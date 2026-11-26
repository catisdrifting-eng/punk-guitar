import { useState } from 'react'
import RotateNotice from './components/RotateNotice'
import StartScreen from './screens/StartScreen'
import PlayScreen from './screens/PlayScreen'
import ResultScreen from './screens/ResultScreen'
import SyncScreen from './screens/SyncScreen'
import { useIsPortrait } from './lib/useIsPortrait'
import { stageById, nextStage } from './data/stages'
import { saveResult } from './lib/storage'
import type { PlayResult } from './lib/score'

type Screen =
  | { name: 'start' }
  | { name: 'play'; stageId: string; speed: number; nonce: number }
  | { name: 'result'; result: PlayResult; newBest: boolean }
  | { name: 'sync'; back: Screen }

export default function App() {
  const portrait = useIsPortrait()
  const [screen, setScreen] = useState<Screen>({ name: 'start' })

  const play = (stageId: string, speed = 1) => setScreen({ name: 'play', stageId, speed, nonce: Date.now() })

  let body: React.ReactNode = null
  switch (screen.name) {
    case 'start':
      body = <StartScreen onStart={() => play('1-1')} onSync={() => setScreen({ name: 'sync', back: screen })} />
      break
    case 'play': {
      const stage = stageById(screen.stageId)!
      body = (
        <PlayScreen
          key={screen.nonce}
          stage={stage}
          speed={screen.speed}
          onExit={() => setScreen({ name: 'start' })}
          onRetry={() => play(screen.stageId, screen.speed)}
          onFinish={(result) => {
            const { newBest } = saveResult(result.stageId, result.stars, result.accuracy)
            setScreen({ name: 'result', result, newBest })
          }}
        />
      )
      break
    }
    case 'result': {
      const stage = stageById(screen.result.stageId)!
      const next = nextStage(stage.id)
      body = (
        <ResultScreen
          stage={stage}
          result={screen.result}
          newBest={screen.newBest}
          hasNext={!!next}
          nextLocked={screen.result.stars === 0}
          onRetry={() => play(stage.id, screen.result.speed)}
          onNext={() => next && play(next.id)}
          onMap={() => setScreen({ name: 'start' })}
        />
      )
      break
    }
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
