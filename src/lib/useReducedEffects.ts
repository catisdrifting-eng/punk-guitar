import { useEffect, useState } from 'react'
import { useStore } from './storage'

/** 설정의 '효과 줄이기' 또는 기기의 '동작 줄이기' (PLAN.md 5.5) */
export function useReducedEffects(): boolean {
  const effects = useStore((s) => s.settings.effects)
  const [sys, setSys] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setSys(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return effects === 'reduced' || sys
}
