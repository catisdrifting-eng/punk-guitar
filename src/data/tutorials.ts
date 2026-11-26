/**
 * 10초 튜토리얼 (PLAN.md 2장, 4-4)
 * 모양을 보여주고(손가락 스티커가 '착착'), 한 번 따라 하게 해요.
 */
import type { InputMode } from './types'

export type TutorialAction =
  | { kind: 'tap'; string: number }
  | { kind: 'taps'; strings: number[] }
  | { kind: 'strum'; dirs: ('down' | 'up')[]; chord?: string; mute?: boolean }
  | { kind: 'fret'; string: number; fret: number }
  | { kind: 'hammer'; string: number; fret: number }
  | { kind: 'pull'; string: number; fret: number }
  | { kind: 'slide'; string: number; fret: number; toFret: number }
  | { kind: 'bend'; string: number; fret: number }
  | { kind: 'vibrato'; string: number; fret: number }
  | { kind: 'ok' }

export interface Tutorial {
  title: string
  lines: string[]
  /** 지판에 보여줄 코드 (여러 개면 차례로 미끄러져요) */
  chords?: string[]
  /** 코드 대신 보여줄 자리 */
  spots?: { string: number; fret: number; finger?: number }[]
  /** 강조할 줄 (빈 줄 튕기기 등) */
  strings?: number[]
  /** 따라 하기 입력 방식 (없으면 스테이지 입력 방식) */
  mode?: InputMode
  action: TutorialAction
  /** 안내 메모 (손글씨) */
  memo?: string
}

export const TUTORIALS: Record<string, Tutorial> = {
  'string-6': {
    title: '6번 줄 튕기기',
    lines: ['제일 굵은 줄이 6번 줄이에요.', '노트가 왼쪽 검은 선에 닿을 때 오른쪽 6번 줄을 탭해요.'],
    strings: [6],
    action: { kind: 'tap', string: 6 },
    memo: '6번 줄을 한 번 탭해 봐요',
  },
  'string-change': {
    title: '줄 바꾸기',
    lines: ['6번 줄 위가 5번, 그 위가 4번 줄이에요.', '노트가 있는 줄을 탭해요.'],
    strings: [6, 5, 4],
    action: { kind: 'taps', strings: [6, 5, 4] },
    memo: '6 → 5 → 4 차례로 탭',
  },
  'string-names': {
    title: '줄 이름',
    lines: ['6번부터 1번까지: 미 라 레 솔 시 미', '영어로는 E A D G B E. 굵은 줄이 낮은 소리예요.'],
    strings: [6, 5, 4, 3, 2, 1],
    action: { kind: 'taps', strings: [6, 5, 4, 3, 2, 1] },
    memo: '6번부터 1번까지 차례로',
  },
  rest: {
    title: '쉬는 박자',
    lines: ["'쉼' 표시가 지나갈 때는 치지 않고 기다려요.", '쉼표에 치면 콤보가 끊겨요.'],
    action: { kind: 'ok' },
    memo: '쉼도 음악이에요',
  },
  strum: {
    title: '다운·업',
    lines: ['오른쪽 줄 영역을 아래로 쓸면 다운, 위로 쓸면 업이에요.', '분홍 노트는 다운, 노란 노트는 업이에요.'],
    strings: [6, 5, 4, 3, 2, 1],
    action: { kind: 'strum', dirs: ['down', 'up'] },
    memo: '아래로 한 번, 위로 한 번',
  },
  'chord-E5': {
    title: '새 코드: E5',
    lines: ['검지로 5번 줄 2프렛을 누르면 E5예요.', '왼쪽 버튼을 누른 채로, 오른쪽을 아래로 쓸어요.'],
    chords: ['E5'],
    action: { kind: 'strum', dirs: ['down'], chord: 'E5' },
    memo: 'E5 버튼을 누른 채 쓸기',
  },
  'move-E5-A5': {
    title: '새 코드: A5',
    lines: ['E5 모양을 얇은 줄 쪽으로 한 줄 옮기면 A5예요.', '6번 줄은 치지 않아요(x).'],
    chords: ['E5', 'A5'],
    action: { kind: 'strum', dirs: ['down'], chord: 'A5' },
    memo: 'A5 버튼을 누른 채 쓸기',
  },
  'chord-G5': {
    title: '새 코드: G5',
    lines: ['검지는 6번 줄 3프렛, 약지는 5번 줄 5프렛.', '이 모양은 통째로 옮길 수 있어요.'],
    chords: ['G5'],
    action: { kind: 'strum', dirs: ['down'], chord: 'G5' },
    memo: 'G5 버튼을 누른 채 쓸기',
  },
  'move-F5-G5-A5h': {
    title: '모양 미끄러지기',
    lines: ['G5 모양 그대로 1프렛이면 F5, 5프렛이면 A5.', '손 모양은 그대로, 위치만 옮겨요.'],
    chords: ['F5', 'G5', 'A5h'],
    action: { kind: 'strum', dirs: ['down'], chord: 'A5h' },
    memo: 'A5(5프렛)를 누른 채 쓸기',
  },
  'move-C5-D5': {
    title: '5번 줄에서',
    lines: ['같은 모양을 5번 줄에서 잡아요.', '3프렛이면 C5, 5프렛이면 D5. 6번 줄은 치지 않아요.'],
    chords: ['C5', 'D5'],
    action: { kind: 'strum', dirs: ['down'], chord: 'C5' },
    memo: 'C5를 누른 채 쓸기',
  },
  'palm-mute': {
    title: '팜뮤트',
    lines: ['손바닥을 브리지 쪽 줄에 살짝 대면 "칙칙" 소리가 나요.', '오른쪽 끝 줄무늬 구역에서 쓸면 팜뮤트예요. 테이프 감긴 노트가 팜뮤트!'],
    chords: ['E5'],
    action: { kind: 'strum', dirs: ['down'], chord: 'E5', mute: true },
    memo: 'E5를 누르고 줄무늬에서 쓸기',
  },
  'shape-grab': {
    title: '직접 잡기',
    lines: ['이제 버튼 없이 지판에서 직접 눌러요.', '폰을 책상이나 무릎에 놓고 왼손 손가락으로 누르세요.'],
    chords: ['E5'],
    mode: 'shape',
    action: { kind: 'strum', dirs: ['down'], chord: 'E5' },
    memo: '5번 줄 2프렛을 누르고 쓸기',
  },
  'chord-Em': {
    title: '새 코드: Em',
    lines: ['손가락 2개로 잡고 6줄을 다 쓸어요.', '중지 5번 줄 2프렛, 약지 4번 줄 2프렛.'],
    chords: ['Em'],
    action: { kind: 'strum', dirs: ['down'], chord: 'Em' },
    memo: 'Em 버튼을 누른 채 쓸기',
  },
  'x-string': {
    title: '새 코드: Am (x 줄)',
    lines: ['Am은 6번 줄을 치지 않아요. 5번 줄부터 쓸어요.', 'x 줄을 건드리면 퍼펙트 대신 굿이 돼요.'],
    chords: ['Am'],
    action: { kind: 'strum', dirs: ['down'], chord: 'Am' },
    memo: '5번 줄부터 아래로 쓸기',
  },
  'move-Em-Am': {
    title: 'Em → Am',
    lines: ['두 손가락을 얇은 줄 쪽으로 한 줄씩 옮기고,', '검지를 2번 줄 1프렛에 더해요.'],
    chords: ['Em', 'Am'],
    action: { kind: 'strum', dirs: ['down'], chord: 'Am' },
    memo: 'Am을 누른 채 쓸기',
  },
  'move-Am-E': {
    title: '새 코드: E',
    lines: ['Am 모양을 굵은 줄 쪽으로 한 줄 옮기면 E예요.', 'E는 6줄을 다 쳐요.'],
    chords: ['Am', 'E'],
    action: { kind: 'strum', dirs: ['down'], chord: 'E' },
    memo: 'E를 누른 채 쓸기',
  },
  'chord-D': {
    title: '새 코드: D',
    lines: ['D는 4번 줄부터 4줄만 쳐요.', '삼각형 모양: 검지 3번 줄 2프렛, 약지 2번 줄 3프렛, 중지 1번 줄 2프렛.'],
    chords: ['D'],
    action: { kind: 'strum', dirs: ['down'], chord: 'D' },
    memo: '4번 줄부터 쓸기',
  },
  'strum-pattern': {
    title: '기본 스트럼',
    lines: ['다운, 다운-업, 업-다운-업.', '손은 계속 위아래로 흔들고, 노트가 있을 때만 줄에 닿아요.'],
    chords: ['Em'],
    action: { kind: 'strum', dirs: ['down', 'down', 'up'], chord: 'Em' },
    memo: '다운, 다운, 업',
  },
  'chord-C': {
    title: '새 코드: C',
    lines: ['손가락을 계단 모양으로 벌려요.', '약지 5번 줄 3프렛, 중지 4번 줄 2프렛, 검지 2번 줄 1프렛.'],
    chords: ['C'],
    action: { kind: 'strum', dirs: ['down'], chord: 'C' },
    memo: 'C를 누른 채 쓸기',
  },
  'chord-G': {
    title: '새 코드: G',
    lines: ['양쪽 끝 줄을 잡아요.', '중지 6번 줄 3프렛, 검지 5번 줄 2프렛, 약지 1번 줄 3프렛.'],
    chords: ['G'],
    action: { kind: 'strum', dirs: ['down'], chord: 'G' },
    memo: 'G를 누른 채 쓸기',
  },
  'fret-press': {
    title: '프렛 누르기',
    lines: ['왼쪽 지판에서 칸을 누른 채, 오른쪽에서 그 줄을 탭해요.', '노트 숫자 = 프렛 번호. 0은 아무것도 안 누른 빈 줄이에요. 이게 타브 악보 읽는 법!'],
    spots: [{ string: 6, fret: 3, finger: 3 }],
    strings: [6],
    mode: 'fret',
    action: { kind: 'fret', string: 6, fret: 3 },
    memo: '6번 줄 3프렛 누르고 6번 줄 탭',
  },
  'mixed': {
    title: '섞어 치기',
    lines: ['파워코드를 쓸다가, 한 음씩 튕기기도 해요.', '코드는 쓸고, 숫자 노트는 그 줄을 탭.'],
    chords: ['E5'],
    mode: 'shape',
    action: { kind: 'strum', dirs: ['down'], chord: 'E5' },
    memo: 'E5를 잡고 쓸기',
  },
  hammer: {
    title: '해머온·풀오프',
    lines: ['해머온(h): 줄을 친 뒤, 오른손 없이 더 높은 프렛을 탁 눌러요.', '풀오프(p): 누르던 손가락을 떼면 소리가 바뀌어요.'],
    spots: [{ string: 5, fret: 2, finger: 2 }],
    strings: [5],
    mode: 'fret',
    action: { kind: 'hammer', string: 5, fret: 2 },
    memo: '5번 줄 탭 → 2프렛을 탁!',
  },
  slide: {
    title: '슬라이드',
    lines: ['줄을 친 뒤, 누른 손가락을 떼지 않고 옆으로 끌어요.', '2/4는 2프렛에서 4프렛으로 미끄러지기.'],
    spots: [{ string: 5, fret: 2, finger: 1 }, { string: 5, fret: 4 }],
    strings: [5],
    mode: 'fret',
    action: { kind: 'slide', string: 5, fret: 2, toFret: 4 },
    memo: '2프렛 누르고 탭 → 4프렛으로 끌기',
  },
  offbeat: {
    title: '엇박',
    lines: ['박자와 박자 사이(앤)에 쳐요.', '발로 박자를 세면서, 발이 올라갈 때 쳐 봐요.'],
    chords: ['E5'],
    mode: 'shape',
    action: { kind: 'strum', dirs: ['down', 'up'], chord: 'E5' },
    memo: '쿵-짝 사이에',
  },
  sixteenth: {
    title: '16분음표',
    lines: ['한 박에 네 번: 다운-업-다운-업.', '손목을 작게, 빠르게 흔들어요.'],
    chords: ['E5'],
    mode: 'shape',
    action: { kind: 'strum', dirs: ['down', 'up', 'down', 'up'], chord: 'E5' },
    memo: '다운 업 다운 업',
  },
  gallop: {
    title: '갤럽',
    lines: ["팜뮤트로 '다-다닥' 말이 달리는 리듬.", '8분 하나 + 16분 둘: 다운, 다운, 업.'],
    chords: ['E5'],
    mode: 'shape',
    action: { kind: 'strum', dirs: ['down', 'down', 'up'], chord: 'E5', mute: true },
    memo: '줄무늬에서 다운 다운 업',
  },
  'chord-G5f': {
    title: '꽉 찬 파워코드',
    lines: ['G5에 새끼손가락을 더해요: 4번 줄 5프렛.', '손가락 3개라 소리가 두꺼워져요.'],
    chords: ['G5', 'G5f'],
    mode: 'shape',
    action: { kind: 'strum', dirs: ['down'], chord: 'G5f' },
    memo: '세 손가락 G5로 쓸기',
  },
  penta: {
    title: '펜타토닉',
    lines: ['솔로에 쓰는 음 묶음이에요. A 마이너 펜타토닉, 5프렛 모양.', '5프렛은 검지, 7프렛은 약지, 8프렛은 새끼.'],
    spots: [
      { string: 6, fret: 5, finger: 1 }, { string: 6, fret: 8, finger: 4 },
      { string: 5, fret: 5, finger: 1 }, { string: 5, fret: 7, finger: 3 },
      { string: 4, fret: 5, finger: 1 }, { string: 4, fret: 7, finger: 3 },
      { string: 3, fret: 5, finger: 1 }, { string: 3, fret: 7, finger: 3 },
      { string: 2, fret: 5, finger: 1 }, { string: 2, fret: 8, finger: 4 },
      { string: 1, fret: 5, finger: 1 }, { string: 1, fret: 8, finger: 4 },
    ],
    mode: 'fret',
    action: { kind: 'fret', string: 6, fret: 5 },
    memo: '6번 줄 5프렛 누르고 탭',
  },
  bend: {
    title: '벤딩',
    lines: ['줄을 친 뒤, 누른 손가락으로 줄을 위(또는 아래)로 밀어요.', '음이 올라가요. 7↑ 노트가 벤딩!'],
    spots: [{ string: 3, fret: 7, finger: 3 }],
    strings: [3],
    mode: 'fret',
    action: { kind: 'bend', string: 3, fret: 7 },
    memo: '3번 줄 7프렛: 탭 → 밀기',
  },
  vibrato: {
    title: '비브라토',
    lines: ['줄을 친 뒤, 누른 채로 위아래로 살살 흔들어요.', '물결 노트(~)가 지나가는 동안 흔들어요.'],
    spots: [{ string: 2, fret: 8, finger: 4 }],
    strings: [2],
    mode: 'fret',
    action: { kind: 'vibrato', string: 2, fret: 8 },
    memo: '2번 줄 8프렛: 탭 → 흔들기',
  },
}
