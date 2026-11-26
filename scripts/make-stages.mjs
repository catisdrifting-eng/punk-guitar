/**
 * 스테이지 JSON 만들기 (오리지널 곡 악보)
 * 실행: node scripts/make-stages.mjs
 * 만든 파일은 src/data/stages/<id>.json 이에요. 에디터(/editor)에서 열어서 고칠 수도 있어요.
 * 시간 단위는 박. 0~3박은 카운트라서 노트는 4박부터예요.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'stages')

/* ── 노트 만들기 도우미 ── */
const pick = (beat, string, fret = 0) => ({ beat, type: 'pick', string, fret })
const strum = (beat, chord, dir = 'down', mute = false) => (mute ? { beat, type: 'strum', chord, dir, mute: true } : { beat, type: 'strum', chord, dir })
const rest = (beat, beats = 1) => ({ beat, type: 'rest', beats })
const hammer = (beat, string, fret) => ({ beat, type: 'hammer', string, fret })
const pull = (beat, string, fret) => ({ beat, type: 'pull', string, fret })
const slide = (beat, string, fret, toFret) => ({ beat, type: 'slide', string, fret, toFret })
const bend = (beat, string, fret, semitones = 2) => ({ beat, type: 'bend', string, fret, semitones })
const vib = (beat, string, fret, beats = 1) => ({ beat, type: 'vibrato', string, fret, beats })

/** 마디 b(1부터)의 시작 박 */
const bar = (b) => b * 4

/**
 * 마디 패턴 문자열로 노트 만들기
 * 칸 하나 = step 박. '.'은 빈칸, '-'는 쉼표(그 칸만큼)
 * 예: tab("6 6 5 -", 1, 1) → 1마디에 6번, 6번, 5번 줄, 쉼표
 */
function tab(pattern, startBar, step = 1, fretOf = () => 0) {
  const out = []
  pattern
    .trim()
    .split(/\s+/)
    .forEach((tok, i) => {
      const beat = bar(startBar) + i * step
      if (tok === '.') return
      if (tok === '-') return out.push(rest(beat, step))
      // "6" 또는 "6:3"(줄:프렛)
      const [s, f] = tok.split(':').map(Number)
      out.push(pick(beat, s, Number.isFinite(f) ? f : fretOf(s)))
    })
  return out
}

/**
 * 코드 쓸기 패턴: "D . D U" 같은 문자열 (D 다운, U 업, d/u 팜뮤트, . 빈칸)
 */
function strums(pattern, chord, startBar, step = 0.5) {
  const out = []
  pattern
    .trim()
    .split(/\s+/)
    .forEach((tok, i) => {
      const beat = bar(startBar) + i * step
      if (tok === '.') return
      if (tok === '-') return out.push(rest(beat, step))
      const dir = tok.toLowerCase() === 'u' ? 'up' : 'down'
      out.push(strum(beat, chord, dir, tok === 'd' || tok === 'u'))
    })
  return out
}

/** 코드 진행: [[코드, 패턴], ...] 마디마다 하나씩 */
function prog(list, startBar, step = 0.5) {
  return list.flatMap(([chord, pattern], i) => strums(pattern, chord, startBar + i, step))
}

/* ── JSON 쓰기 (노트는 한 줄에 하나) ── */
function dump(stage) {
  const { notes, ...rest } = stage
  const head = JSON.stringify(rest, null, 2).replace(/\n}$/, '')
  const body = notes.map((n) => '    ' + JSON.stringify(n)).join(',\n')
  return `${head},\n  "notes": [\n${body}\n  ]\n}\n`
}

const stages = []
function stage(s) {
  const notes = s.notes.flat().sort((a, b) => a.beat - b.beat)
  const last = notes.reduce((m, n) => Math.max(m, n.beat + (n.beats ?? 0)), 0)
  const bars = s.bars ?? Math.ceil((last + 1) / 4) + 1
  stages.push({
    id: s.id,
    world: Number(s.id.split('-')[0]) || 8,
    title: s.title,
    learn: s.learn,
    bpm: s.bpm,
    input: s.input,
    hint: s.hint ?? 'full',
    ...(s.tutorial ? { tutorial: s.tutorial } : {}),
    ...(s.boss ? { boss: true } : {}),
    ...(s.buttons ? { buttons: s.buttons } : {}),
    backing: { style: s.style ?? 'punk-basic', bars, ...(s.roots ? { roots: s.roots } : {}) },
    ...(s.sections ? { sections: s.sections } : {}),
    notes,
  })
}

/* ═════════════ 월드 1. 첫 소리 (탭, 60→80) ═════════════ */

stage({
  id: '1-1',
  title: '6번 줄 튕기기',
  learn: '제일 굵은 줄을 한 박에 한 번 쳐요',
  bpm: 60,
  input: 'tap',
  tutorial: 'string-6',
  style: 'half',
  roots: ['E'],
  notes: [tab('6 6 6 6', 1), tab('6 6 6 6', 2), tab('6 6 6 6', 3), tab('6 6 6 6', 4), tab('6 6 6 6', 5), tab('6 6 6 6', 6), tab('6 6 6 6', 7), tab('6 6 6 6', 8), tab('6 . . .', 9)],
})

stage({
  id: '1-2',
  title: '줄 바꾸기',
  learn: '6번, 5번, 4번 줄을 오가요',
  bpm: 64,
  input: 'tap',
  tutorial: 'string-change',
  style: 'half',
  roots: ['E', 'E', 'A', 'E', 'D', 'E', 'A', 'E', 'D', 'E', 'E'],
  notes: [
    tab('6 6 6 6', 1), tab('5 5 5 5', 2), tab('6 6 5 5', 3), tab('4 4 4 4', 4), tab('6 6 4 4', 5),
    tab('5 5 5 5', 6), tab('6 5 4 5', 7), tab('4 5 6 6', 8), tab('6 5 4 4', 9),
  ],
})

stage({
  id: '1-3',
  title: '줄 이름',
  learn: '6번에서 1번 줄까지 미 라 레 솔 시 미 (E A D G B E)',
  bpm: 68,
  input: 'tap',
  tutorial: 'string-names',
  style: 'half',
  roots: ['E', 'E', 'E', 'A', 'D', 'G', 'E', 'A', 'E', 'E', 'E'],
  notes: [
    tab('6 5 4 3', 1), tab('2 1 2 1', 2), tab('1 2 3 4', 3), tab('5 6 5 6', 4), tab('3 3 2 2', 5),
    tab('1 1 2 3', 6), tab('6 4 5 3', 7), tab('4 2 3 1', 8), tab('6 5 4 3', 9), tab('2 1 . .', 10),
  ],
})

stage({
  id: '1-4',
  title: '쉬는 박자',
  learn: '쉼표에서는 치지 않아요',
  bpm: 70,
  input: 'tap',
  tutorial: 'rest',
  style: 'half',
  roots: ['E', 'E', 'E', 'A', 'E', 'D', 'E', 'A', 'E', 'E'],
  notes: [
    tab('6 6 6 -', 1), tab('6 6 6 -', 2), tab('5 - 5 -', 3), tab('6 6 - 6', 4), tab('- 6 - 6', 5),
    tab('4 4 4 -', 6), tab('6 - 5 5', 7), tab('- 5 - 6', 8), tab('6 - 6 -', 9),
  ],
})

stage({
  id: '1-5',
  title: '다운·업',
  learn: '8분음표로, 아래로 위로 번갈아 쓸어요',
  bpm: 72,
  input: 'tap',
  tutorial: 'strum',
  style: 'punk-basic',
  roots: ['E', 'E', 'E', 'A', 'A', 'E', 'E', 'A', 'E', 'E'],
  notes: [
    strums('D . D . D . D .', 'open', 1), strums('D . D . D . D .', 'open', 2),
    strums('D U D U D . D .', 'open', 3), strums('D U D U D U D .', 'open', 4),
    strums('D U D U D U D U', 'open', 5), strums('D U D U D U D U', 'open', 6),
    strums('D . D U D . D U', 'open', 7), strums('D U D U D U D .', 'open', 8),
  ],
})

stage({
  id: '1-6',
  title: '보스 "첫 리프"',
  learn: '빈 줄만으로 치는 리프. 탭과 쓸기를 섞어요',
  bpm: 80,
  input: 'tap',
  hint: 'name',
  boss: true,
  style: 'drive',
  roots: ['E', 'E', 'E', 'E', 'A', 'E', 'E', 'E', 'A', 'E', 'E', 'E', 'E'],
  notes: [
    tab('6 . 6 5 6 . 4 .', 1, 0.5), tab('6 . 6 5 4 . 5 .', 2, 0.5),
    tab('6 . 6 5 6 . 4 .', 3, 0.5), strums('D . D . D U D .', 'open', 4),
    tab('5 . 5 4 5 . 3 .', 5, 0.5), tab('6 . 6 5 4 . 5 .', 6, 0.5),
    tab('6 6 5 5 4 4 5 5', 7, 0.5), strums('D U D U D . D .', 'open', 8),
    tab('6 . 6 5 6 . 4 .', 9, 0.5), tab('3 . 4 . 5 . 6 .', 10, 0.5),
    strums('D U D U D U D U', 'open', 11), strums('D . . . D . . .', 'open', 12),
  ],
})


/* ═════════════ 월드 2. 파워코드 (버튼 → 모양, 70→100) ═════════════ */

const Q = 'D . D . D . D .' // 4분음표 다운
const E8 = 'D D D D D D D D' // 8분음표 다운 (펑크식 다운피킹)

stage({
  id: '2-1',
  title: 'E5',
  learn: '손가락 하나로 내는 첫 록 사운드. 버튼을 누른 채로 쓸어요',
  bpm: 70,
  input: 'button',
  tutorial: 'chord-E5',
  buttons: ['E5'],
  style: 'half',
  notes: [
    strums('D . . . D . . .', 'E5', 1), strums('D . . . D . . .', 'E5', 2),
    strums(Q, 'E5', 3), strums(Q, 'E5', 4), strums(Q, 'E5', 5), strums(Q, 'E5', 6),
    strums('D . D . D D D .', 'E5', 7), strums('D . D . D D D .', 'E5', 8), strums('D . . . . . . .', 'E5', 9),
  ],
})

stage({
  id: '2-2',
  title: 'A5',
  learn: 'E5 모양을 한 줄만 옮기면 A5',
  bpm: 74,
  input: 'button',
  tutorial: 'move-E5-A5',
  buttons: ['E5', 'A5'],
  style: 'half',
  notes: [
    strums('D . . . D . . .', 'A5', 1), strums(Q, 'A5', 2), strums(Q, 'A5', 3), strums('D . D . D D D .', 'A5', 4),
    strums(Q, 'A5', 5), strums(Q, 'A5', 6), strums(Q, 'E5', 7), strums(Q, 'A5', 8), strums('D . . . . . . .', 'A5', 9),
  ],
})

stage({
  id: '2-3',
  title: 'E5 ↔ A5',
  learn: '두 코드를 바꿔 가며 쳐요',
  bpm: 78,
  input: 'button',
  buttons: ['E5', 'A5'],
  notes: [
    prog([['E5', Q], ['A5', Q], ['E5', Q], ['A5', Q]], 1),
    prog([['E5', 'D . D . . . . .'], ['E5', Q]], 5),
    strums('. . . . D . D .', 'A5', 5),
    prog([['A5', 'D D D D . . . .'], ['E5', Q], ['A5', 'D . D . D . . .']], 7),
    strums('. . . . D D D D', 'E5', 7),
  ],
})

stage({
  id: '2-4',
  title: 'G5',
  learn: '검지와 약지로 잡는, 옮길 수 있는 모양',
  bpm: 80,
  input: 'button',
  tutorial: 'chord-G5',
  buttons: ['E5', 'G5', 'A5'],
  notes: [
    prog([['G5', Q], ['G5', Q], ['E5', Q], ['G5', Q], ['E5', Q], ['G5', Q], ['A5', Q], ['G5', E8], ['E5', 'D . . . . . . .']], 1),
  ],
})

stage({
  id: '2-5',
  title: '모양 미끄러지기',
  learn: '같은 모양으로 F5(1프렛), G5(3프렛), A5(5프렛)',
  bpm: 84,
  input: 'button',
  tutorial: 'move-F5-G5-A5h',
  buttons: ['F5', 'G5', 'A5h'],
  notes: [
    prog([['F5', Q], ['G5', Q], ['A5h', Q], ['G5', Q], ['F5', E8], ['G5', E8], ['A5h', E8], ['G5', 'D . D . D . . .'], ['F5', 'D . . . . . . .']], 1),
  ],
})

stage({
  id: '2-6',
  title: '5번 줄에서',
  learn: '같은 모양을 5번 줄에서: C5(3프렛), D5(5프렛)',
  bpm: 88,
  input: 'button',
  tutorial: 'move-C5-D5',
  buttons: ['G5', 'C5', 'D5'],
  notes: [
    prog([['C5', Q], ['D5', Q], ['C5', Q], ['G5', Q], ['C5', E8], ['D5', E8], ['G5', E8], ['C5', 'D D D D D . . .'], ['D5', 'D . . . . . . .']], 1),
  ],
})

stage({
  id: '2-7',
  title: '팜뮤트',
  learn: "손바닥으로 줄을 살짝 막아 '칙칙' 소리 내기. 오른쪽 끝 줄무늬에서 쓸어요",
  bpm: 92,
  input: 'button',
  tutorial: 'palm-mute',
  buttons: ['E5', 'A5', 'G5'],
  style: 'drive',
  notes: [
    prog(
      [
        ['E5', 'd . d . d . d .'],
        ['E5', 'd d d d d d d d'],
        ['E5', 'd d d d D . D .'],
        ['A5', 'd d d d D . D .'],
        ['E5', 'd d d d D . D .'],
        ['G5', 'd d d d D . . .'],
        ['A5', 'd d d d d d D .'],
        ['E5', 'd d d d D . . .'],
      ],
      1,
    ),
  ],
})

stage({
  id: '2-8',
  title: '직접 잡기',
  learn: '버튼 없이 지판에서 E5, A5, G5를 잡아요',
  bpm: 90,
  input: 'shape',
  tutorial: 'shape-grab',
  notes: [
    prog([['E5', Q], ['E5', Q], ['A5', Q], ['A5', Q], ['G5', Q], ['G5', Q], ['E5', 'D . D . D D D .'], ['A5', 'D . D . D D D .'], ['E5', 'D . . . . . . .']], 1),
  ],
})

stage({
  id: '2-9',
  title: '보스 "첫 록 곡"',
  learn: 'E5–G5–A5, 팜뮤트, 8분음표 다운피킹',
  bpm: 100,
  input: 'shape',
  hint: 'name',
  boss: true,
  style: 'drive',
  notes: [
    prog(
      [
        ['E5', 'd d d d d d d d'],
        ['E5', 'd d d d D . D .'],
        ['G5', E8],
        ['A5', E8],
        ['E5', 'd d d d d d d d'],
        ['E5', 'd d d d D . D .'],
        ['G5', E8],
        ['A5', 'D . D . D . D .'],
        ['E5', E8],
        ['G5', 'D D D D d d d d'],
        ['A5', E8],
        ['E5', 'd d d d D . . .'],
        ['G5', 'D . D .'],
      ],
      1,
    ),
    strums('. . . . D D D D', 'A5', 13),
    strums('D . . . . . . .', 'E5', 14),
  ],
})

/* ═════════════ 파일 쓰기 ═════════════ */
for (const s of stages) writeFileSync(join(OUT, `${s.id}.json`), dump(s))
console.log(`스테이지 ${stages.length}개를 만들었어요`)
