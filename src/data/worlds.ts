/** 월드 정보 (PLAN.md 3장) */
export interface World {
  id: number
  title: string
  sub: string
  /** 포스터 종이색 */
  paper: 'yellow' | 'pink' | 'blue' | 'paper' | 'ink'
}

export const WORLDS: World[] = [
  { id: 1, title: '첫 소리', sub: '탭 · 속도 60→80', paper: 'yellow' },
  { id: 2, title: '파워코드', sub: '버튼 → 모양 · 70→100', paper: 'pink' },
  { id: 3, title: '쉬운 코드', sub: '버튼 → 모양 · 70→90', paper: 'blue' },
  { id: 4, title: '코드 바꾸기', sub: '버튼 → 모양 · 80→110', paper: 'paper' },
  { id: 5, title: '리프', sub: '지판 탭 · 70→110', paper: 'yellow' },
  { id: 6, title: '밴드처럼', sub: '모양 · 90→140', paper: 'pink' },
  { id: 7, title: '솔로 맛보기', sub: '지판 탭 · 80→120', paper: 'blue' },
  { id: 8, title: '첫 곡 완주', sub: '엔딩 · 3분', paper: 'ink' },
]
