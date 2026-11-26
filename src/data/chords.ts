/** 코드 데이터 (PLAN.md 3.10). 배열은 6번 줄 → 1번 줄 순서. -1은 안 치는 줄(x). */

export interface Chord {
  id: string
  name: string
  frets: number[]
  fingers: (number | null)[]
  /** 처음 나오는 스테이지 */
  from: string
}

const x = -1
const _ = null

export const CHORDS: Record<string, Chord> = {
  open: { id: 'open', name: '빈 줄', frets: [0, 0, 0, 0, 0, 0], fingers: [_, _, _, _, _, _], from: '1-5' },
  E5: { id: 'E5', name: 'E5', frets: [0, 2, x, x, x, x], fingers: [_, 1, _, _, _, _], from: '2-1' },
  A5: { id: 'A5', name: 'A5', frets: [x, 0, 2, x, x, x], fingers: [_, _, 1, _, _, _], from: '2-2' },
  G5: { id: 'G5', name: 'G5', frets: [3, 5, x, x, x, x], fingers: [1, 3, _, _, _, _], from: '2-4' },
  F5: { id: 'F5', name: 'F5', frets: [1, 3, x, x, x, x], fingers: [1, 3, _, _, _, _], from: '2-5' },
  A5h: { id: 'A5h', name: 'A5', frets: [5, 7, x, x, x, x], fingers: [1, 3, _, _, _, _], from: '2-5' },
  C5: { id: 'C5', name: 'C5', frets: [x, 3, 5, x, x, x], fingers: [_, 1, 3, _, _, _], from: '2-6' },
  D5: { id: 'D5', name: 'D5', frets: [x, 5, 7, x, x, x], fingers: [_, 1, 3, _, _, _], from: '2-6' },
  Em: { id: 'Em', name: 'Em', frets: [0, 2, 2, 0, 0, 0], fingers: [_, 2, 3, _, _, _], from: '3-1' },
  Am: { id: 'Am', name: 'Am', frets: [x, 0, 2, 2, 1, 0], fingers: [_, _, 2, 3, 1, _], from: '3-2' },
  E: { id: 'E', name: 'E', frets: [0, 2, 2, 1, 0, 0], fingers: [_, 2, 3, 1, _, _], from: '3-4' },
  D: { id: 'D', name: 'D', frets: [x, x, 0, 2, 3, 2], fingers: [_, _, _, 1, 3, 2], from: '3-5' },
  C: { id: 'C', name: 'C', frets: [x, 3, 2, 0, 1, 0], fingers: [_, 3, 2, _, 1, _], from: '4-1' },
  G: { id: 'G', name: 'G', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, _, _, _, 3], from: '4-2' },
  // 손가락 3개 파워코드 (6-4)
  E5f: { id: 'E5f', name: 'E5', frets: [0, 2, 2, x, x, x], fingers: [_, 1, 2, _, _, _], from: '6-4' },
  G5f: { id: 'G5f', name: 'G5', frets: [3, 5, 5, x, x, x], fingers: [1, 3, 4, _, _, _], from: '6-4' },
  A5f: { id: 'A5f', name: 'A5', frets: [x, 0, 2, 2, x, x], fingers: [_, _, 1, 2, _, _], from: '6-4' },
  C5f: { id: 'C5f', name: 'C5', frets: [x, 3, 5, 5, x, x], fingers: [_, 1, 3, 4, _, _], from: '6-4' },
  D5f: { id: 'D5f', name: 'D5', frets: [x, 5, 7, 7, x, x], fingers: [_, 1, 3, 4, _, _], from: '6-4' },
}

/** 줄 번호(1~6) → frets 배열 위치 */
export const idx = (s: number) => 6 - s

/** 빈 줄 음 (6번 → 1번): E2 A2 D3 G3 B3 E4 의 MIDI 번호 */
export const OPEN_MIDI = [40, 45, 50, 55, 59, 64]
export const STRING_NAMES = ['미', '라', '레', '솔', '시', '미'] // 6→1
export const STRING_LETTERS = ['E', 'A', 'D', 'G', 'B', 'E']

export function midiOf(string: number, fret: number): number {
  return OPEN_MIDI[idx(string)] + fret
}

/** 코드에서 손가락이 누르는 자리 (줄, 프렛) 목록 */
export function fretted(chord: Chord): { string: number; fret: number }[] {
  const out: { string: number; fret: number }[] = []
  chord.frets.forEach((f, i) => {
    if (f > 0) out.push({ string: 6 - i, fret: f })
  })
  return out
}

/** 누르고 있는 자리 모양이 어떤 코드인지 찾아요 */
export function detectChord(held: Map<number, number>): Chord | null {
  for (const c of Object.values(CHORDS)) {
    if (c.id === 'open') continue
    const need = fretted(c)
    if (need.length !== held.size) continue
    if (need.every((p) => held.get(p.string) === p.fret)) return c
  }
  return null
}

/** 같은 모양인지 (A5와 A5h처럼 이름이 같아도 자리가 다르면 다른 코드) */
export function shapeMatches(chord: Chord, held: Map<number, number>): boolean {
  const need = fretted(chord)
  if (need.length !== held.size) return false
  return need.every((p) => held.get(p.string) === p.fret)
}
