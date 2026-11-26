/** 스테이지 데이터 형식 (PLAN.md 6.3) */

export type InputMode = 'tap' | 'button' | 'shape' | 'fret'
export type HintLevel = 'full' | 'faded' | 'name'
export type StringNo = 1 | 2 | 3 | 4 | 5 | 6

interface NoteBase {
  beat: number
}

export interface PickNote extends NoteBase { type: 'pick'; string: StringNo; fret: number }
export interface StrumNote extends NoteBase { type: 'strum'; chord: string; dir: 'down' | 'up'; mute?: boolean }
export interface HammerNote extends NoteBase { type: 'hammer'; string: StringNo; fret: number }
export interface PullNote extends NoteBase { type: 'pull'; string: StringNo; fret: number }
export interface SlideNote extends NoteBase { type: 'slide'; string: StringNo; fret: number; toFret: number }
export interface BendNote extends NoteBase { type: 'bend'; string: StringNo; fret: number; semitones: number }
export interface VibratoNote extends NoteBase { type: 'vibrato'; string: StringNo; fret: number; beats: number }
export interface RestNote extends NoteBase { type: 'rest'; beats?: number }

export type Note = PickNote | StrumNote | HammerNote | PullNote | SlideNote | BendNote | VibratoNote | RestNote

export type BackingStyle = 'punk-basic' | 'half' | 'drive' | 'gallop' | 'solo' | 'sticks'

export interface Backing {
  style: BackingStyle
  bars: number
  /** 마디별 베이스 근음 (예: "E", "A"). 없으면 노트의 코드에서 자동으로 정해요. */
  roots?: string[]
}

/** 곡 중간에 입력 방식이 바뀌는 구간 (엔딩 곡용) */
export interface Section {
  fromBeat: number
  input: InputMode
  label?: string
}

export interface Stage {
  id: string
  world: number
  title: string
  /** 스테이지 카드에 보여줄 '배우는 것' */
  learn?: string
  bpm: number
  input: InputMode
  hint: HintLevel
  tutorial?: string
  boss?: boolean
  /** 코드 버튼 방식에서 보여줄 버튼 (없으면 곡에 나오는 코드) */
  buttons?: string[]
  backing: Backing
  sections?: Section[]
  notes: Note[]
}
