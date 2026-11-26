import type { CSSProperties } from 'react'
import './CutoutTitle.css'

/** 오려붙인 글자: 글자마다 다른 종이 조각 위에 올려요 (PLAN.md 5.3). */
const scraps = ['paper', 'ink', 'pink', 'yellow', 'blue'] as const
const fonts = ['title', 'title', 'num'] as const

// 같은 글자는 늘 같은 모양이 되게, 순서로 정해지는 가짜 난수를 써요.
function rand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

interface Props {
  text: string
  seed?: number
  className?: string
}

export default function CutoutTitle({ text, seed = 1, className = '' }: Props) {
  return (
    <span className={`cutout ${className}`} aria-label={text} role="img">
      {[...text].map((ch, i) => {
        if (ch === ' ') return <span key={i} className="cutout__gap" />
        const r = (k: number) => rand(seed * 31 + i * 7 + k)
        const scrap = scraps[Math.floor(r(1) * scraps.length)]
        const font = fonts[Math.floor(r(2) * fonts.length)]
        const style = {
          '--rot': `${(r(3) - 0.5) * 14}deg`,
          '--lift': `${(r(4) - 0.5) * 10}px`,
          '--cut': `polygon(${r(5) * 8}% 0, 100% ${r(6) * 10}%, ${100 - r(7) * 6}% 100%, 0 ${100 - r(8) * 8}%)`,
        } as CSSProperties
        return (
          <span
            key={i}
            aria-hidden="true"
            className={`cutout__ch cutout__ch--${scrap} cutout__ch--${font}`}
            style={style}
          >
            {ch}
          </span>
        )
      })}
    </span>
  )
}
