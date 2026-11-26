import './RotateNotice.css'

/** 세로로 들면 뜨는 안내 (PLAN.md 4-10). 웹은 방향을 고정할 수 없어서 이렇게 알려줘요. */
export default function RotateNotice() {
  return (
    <div className="rotate paper-noise" role="alertdialog" aria-label="가로로 돌려주세요">
      <div className="rotate__card">
        <span className="tape rotate__tape" aria-hidden="true" />
        <svg className="rotate__phone" viewBox="0 0 120 120" aria-hidden="true">
          <g className="rotate__device">
            <rect x="38" y="18" width="44" height="84" rx="7" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="5" />
            <line x1="52" y1="92" x2="68" y2="92" stroke="var(--color-ink)" strokeWidth="5" strokeLinecap="round" />
            {/* 화면 속 기타 줄 */}
            <g stroke="var(--color-pink)" strokeWidth="3">
              <line x1="46" y1="34" x2="74" y2="34" />
              <line x1="46" y1="46" x2="74" y2="46" />
              <line x1="46" y1="58" x2="74" y2="58" />
            </g>
          </g>
          <path d="M98 34 a40 40 0 0 1 4 40" fill="none" stroke="var(--color-ink)" strokeWidth="5" strokeLinecap="round" />
          <path d="M94 70 l8 8 l6 -10" fill="none" stroke="var(--color-ink)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="rotate__title">가로로 돌려주세요</p>
        <p className="rotate__memo">기타처럼 옆으로 들고 쳐요!</p>
      </div>
    </div>
  )
}
