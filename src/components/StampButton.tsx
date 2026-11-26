import type { ButtonHTMLAttributes } from 'react'
import './StampButton.css'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'pink' | 'paper' | 'ink'
  size?: 'md' | 'lg'
  selected?: boolean
}

/** 고무 도장처럼 꾹 눌리는 버튼 (PLAN.md 5.4). */
export default function StampButton({
  tone = 'paper',
  size = 'md',
  selected,
  className = '',
  ...rest
}: Props) {
  return (
    <button
      type="button"
      className={`stamp stamp--${tone} stamp--${size} ${selected ? 'is-selected' : ''} ${className}`}
      aria-pressed={selected}
      {...rest}
    />
  )
}
