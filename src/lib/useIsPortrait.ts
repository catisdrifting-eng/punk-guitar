import { useEffect, useState } from 'react'

const query = '(orientation: portrait)'

/** 폰을 세로로 들고 있으면 true. 플레이 화면은 이걸 보고 자동으로 일시정지해요. */
export function useIsPortrait(): boolean {
  const [portrait, setPortrait] = useState(() => window.matchMedia(query).matches)

  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setPortrait(mq.matches)
    mq.addEventListener('change', onChange)
    window.addEventListener('resize', onChange)
    return () => {
      mq.removeEventListener('change', onChange)
      window.removeEventListener('resize', onChange)
    }
  }, [])

  return portrait
}
