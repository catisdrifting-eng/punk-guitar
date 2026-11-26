import RotateNotice from './components/RotateNotice'
import StartScreen from './screens/StartScreen'
import { useIsPortrait } from './lib/useIsPortrait'

export default function App() {
  const portrait = useIsPortrait()
  return (
    <>
      <StartScreen />
      {portrait && <RotateNotice />}
    </>
  )
}
