/** 스테이지 데이터로 반주(드럼, 베이스) 악보를 만들어요. 첫 마디는 스틱으로 세는 카운트예요. */
import type { Stage } from '../data/types'
import { CHORDS } from '../data/chords'
import type { BandEvent } from './engine'

const SEMI: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }

/** 베이스 음: 38~49 (D2~C#3) 안에서 */
export function bassMidi(root: string): number {
  const s = SEMI[root] ?? 4
  let m = 36 + s
  if (m < 38) m += 12
  return m
}

function rootOfChord(id: string): string | null {
  const c = CHORDS[id]
  if (!c) return null
  if (id === 'open') return 'E'
  const n = c.name
  return n.length > 1 && n[1] === '#' ? n.slice(0, 2) : n[0]
}

/** 마디별 근음: 지정값 → 그 마디 첫 코드 → 앞 마디 → E */
export function barRoots(stage: Stage): string[] {
  const bars = stage.backing.bars
  const out: string[] = []
  let prev = 'E'
  for (let b = 0; b < bars; b++) {
    let r = stage.backing.roots?.[b] ?? null
    if (!r) {
      const n = stage.notes.find((n) => n.type === 'strum' && n.beat >= b * 4 && n.beat < b * 4 + 4)
      if (n && n.type === 'strum') r = rootOfChord(n.chord)
    }
    if (!r && stage.backing.roots?.length) r = stage.backing.roots[stage.backing.roots.length - 1]
    prev = r ?? prev
    out.push(prev)
  }
  return out
}

export function buildBacking(stage: Stage): BandEvent[] {
  const ev: BandEvent[] = []
  const roots = barRoots(stage)
  const style = stage.backing.style
  // 카운트 (첫 마디)
  for (let i = 0; i < 4; i++) ev.push({ beat: i, kind: i === 0 ? 'stickHi' : 'stick' })

  for (let b = 1; b < stage.backing.bars; b++) {
    const s = b * 4
    const bm = bassMidi(roots[b])
    const bass = (beat: number, beats: number) => ev.push({ beat: s + beat, kind: 'bass', midi: bm, beats })
    switch (style) {
      case 'sticks':
        for (let i = 0; i < 4; i++) ev.push({ beat: s + i, kind: i === 0 ? 'stickHi' : 'stick' })
        break
      case 'half':
        ev.push({ beat: s, kind: 'kick' }, { beat: s + 2, kind: 'snare' })
        for (let i = 0; i < 4; i++) ev.push({ beat: s + i, kind: 'hat' })
        bass(0, 1.8)
        bass(2, 1.8)
        break
      case 'punk-basic':
        ev.push({ beat: s, kind: 'kick' }, { beat: s + 2, kind: 'kick' }, { beat: s + 1, kind: 'snare' }, { beat: s + 3, kind: 'snare' })
        for (let i = 0; i < 8; i++) ev.push({ beat: s + i / 2, kind: i % 2 ? 'hatSoft' : 'hat' })
        for (let i = 0; i < 8; i++) bass(i / 2, 0.4)
        break
      case 'drive':
        ev.push({ beat: s, kind: 'kick' }, { beat: s + 1.5, kind: 'kick' }, { beat: s + 2, kind: 'kick' }, { beat: s + 1, kind: 'snare' }, { beat: s + 3, kind: 'snare' })
        for (let i = 0; i < 16; i++) ev.push({ beat: s + i / 4, kind: i % 2 ? 'hatSoft' : 'hat' })
        for (let i = 0; i < 8; i++) bass(i / 2, 0.4)
        break
      case 'gallop':
        ev.push({ beat: s, kind: 'kick' }, { beat: s + 2, kind: 'kick' }, { beat: s + 1, kind: 'snare' }, { beat: s + 3, kind: 'snare' })
        for (let i = 0; i < 8; i++) ev.push({ beat: s + i / 2, kind: 'hat' })
        for (let i = 0; i < 4; i++) {
          bass(i, 0.4)
          bass(i + 0.5, 0.2)
          bass(i + 0.75, 0.2)
        }
        break
      case 'solo':
        ev.push({ beat: s, kind: 'kick' }, { beat: s + 2, kind: 'kick' }, { beat: s + 1, kind: 'snare' }, { beat: s + 3, kind: 'snare' })
        for (let i = 0; i < 4; i++) ev.push({ beat: s + i, kind: 'hat' })
        for (let i = 0; i < 4; i++) bass(i, 0.9)
        break
    }
  }
  return ev.sort((a, b) => a.beat - b.beat)
}
