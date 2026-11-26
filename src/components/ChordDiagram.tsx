import type { Chord } from '../data/chords'

/** 작은 코드 모양 그림. 세로줄 6개(왼쪽이 6번 줄), 가로줄이 프렛이에요. */
export default function ChordDiagram({ chord, className = '', fingers = true }: { chord: Chord; className?: string; fingers?: boolean }) {
  const fs = chord.frets.filter((f) => f > 0)
  const max = fs.length ? Math.max(...fs) : 1
  const min = fs.length ? Math.min(...fs) : 1
  const base = max <= 4 ? 1 : min
  const rowsN = Math.max(4, max - base + 1)
  const W = 60
  const H = 14 + rowsN * 14
  const gx = (i: number) => 8 + i * 9
  const gy = (r: number) => 12 + r * 14
  return (
    <svg className={`chord-diagram ${className}`} viewBox={`0 0 ${W + 8} ${H}`} aria-label={`${chord.name} 코드 모양`}>
      {base > 1 && (
        <text x={W + 1} y={gy(0) + 10} fontSize="9" fontFamily="var(--font-num)" fill="currentColor">
          {base}
        </text>
      )}
      <line x1={gx(0)} x2={gx(5)} y1={gy(0)} y2={gy(0)} stroke="currentColor" strokeWidth={base === 1 ? 3.5 : 1.2} />
      {Array.from({ length: rowsN }, (_, r) => (
        <line key={r} x1={gx(0)} x2={gx(5)} y1={gy(r + 1)} y2={gy(r + 1)} stroke="currentColor" strokeWidth="1.2" />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <line key={i} x1={gx(i)} x2={gx(i)} y1={gy(0)} y2={gy(rowsN)} stroke="currentColor" strokeWidth="1.2" />
      ))}
      {chord.frets.map((f, i) => {
        if (f < 0)
          return (
            <text key={i} x={gx(i)} y={8} fontSize="9" textAnchor="middle" fill="currentColor" fontWeight="900">
              ×
            </text>
          )
        if (f === 0) return <circle key={i} cx={gx(i)} cy={5} r={2.6} fill="none" stroke="currentColor" strokeWidth="1.2" />
        const cy = gy(f - base) + 7
        return (
          <g key={i}>
            <circle cx={gx(i)} cy={cy} r={4.6} fill="var(--color-pink)" stroke="currentColor" strokeWidth="1" />
            {fingers && chord.fingers[i] && (
              <text x={gx(i)} y={cy + 3} fontSize="7" textAnchor="middle" fill="var(--color-ink)" fontWeight="900">
                {chord.fingers[i]}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
