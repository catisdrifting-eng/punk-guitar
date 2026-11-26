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
  let notes = s.notes.flat().sort((a, b) => a.beat - b.beat)
  let last = notes.reduce((m, n) => Math.max(m, n.beat + (n.beats ?? 0)), 0)
  let roots = s.roots
  // 곡은 30~60초 (PLAN.md 3.1): 짧으면 한 번 더 (2절)
  if (!s.bars) {
    const body = notes
    const bodyBars = Math.ceil((last + 1) / 4) - 1
    let k = 1
    while (((last + 4) * 60) / s.bpm < 30 && k < 4) {
      const shift = bodyBars * 4 * k
      notes = [...notes, ...body.map((n) => ({ ...n, beat: n.beat + shift }))]
      if (roots && roots.length > 1) roots = [...roots, ...s.roots.slice(1, bodyBars + 1)]
      last = notes.reduce((m, n) => Math.max(m, n.beat + (n.beats ?? 0)), 0)
      k++
    }
  }
  s = { ...s, roots }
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


/* ═════════════ 월드 3. 쉬운 코드 (버튼 → 모양, 70→90) ═════════════ */

const DDU = 'D . D U . U D U' // 기본 스트럼: 다운, 다운-업, 업-다운-업
const DU = 'D . D U D . D U'

stage({
  id: '3-1', title: 'Em', learn: '손가락 2개로 잡고 6줄을 다 쓸어요', bpm: 70, input: 'button', tutorial: 'chord-Em', buttons: ['Em'], style: 'half',
  notes: [prog([['Em', 'D . . . D . . .'], ['Em', Q], ['Em', Q], ['Em', Q], ['Em', 'D . D . D . D U'], ['Em', 'D . D . D . D U'], ['Em', Q], ['Em', 'D . . . . . . .']], 1)],
})

stage({
  id: '3-2', title: 'Am', learn: '6번 줄은 안 치고 5번 줄부터 쓸어요 (x 줄)', bpm: 74, input: 'button', tutorial: 'x-string', buttons: ['Em', 'Am'], style: 'half',
  notes: [prog([['Am', 'D . . . D . . .'], ['Am', Q], ['Am', Q], ['Em', Q], ['Am', Q], ['Am', 'D . D . D . D U'], ['Em', Q], ['Am', 'D . . . . . . .']], 1)],
})

stage({
  id: '3-3', title: 'Em ↔ Am', learn: '두 손가락을 얇은 줄 쪽으로 한 줄씩 옮기고 검지를 더해요', bpm: 78, input: 'button', tutorial: 'move-Em-Am', buttons: ['Em', 'Am'],
  notes: [prog([['Em', Q], ['Am', Q], ['Em', Q], ['Am', Q], ['Em', DU], ['Am', DU], ['Em', DU], ['Am', 'D . . . . . . .']], 1)],
})

stage({
  id: '3-4', title: 'E', learn: 'Am 모양을 굵은 줄 쪽으로 한 줄 옮기면 E', bpm: 80, input: 'button', tutorial: 'move-Am-E', buttons: ['Am', 'E', 'Em'],
  notes: [prog([['E', Q], ['E', Q], ['Am', Q], ['E', Q], ['Am', DU], ['E', DU], ['Em', DU], ['E', 'D . . . . . . .']], 1)],
})

stage({
  id: '3-5', title: 'D', learn: '4번 줄부터 4줄만 쓸어요', bpm: 82, input: 'button', tutorial: 'chord-D', buttons: ['D', 'Em', 'Am'],
  notes: [prog([['D', Q], ['D', Q], ['Em', Q], ['D', Q], ['Am', DU], ['D', DU], ['Em', DU], ['D', 'D . . . . . . .']], 1)],
})

stage({
  id: '3-6', title: '기본 스트럼', learn: '다운, 다운-업, 업-다운-업 패턴', bpm: 84, input: 'button', tutorial: 'strum-pattern', buttons: ['Em', 'Am', 'D', 'E'],
  notes: [prog([['Em', 'D . D . D . D .'], ['Em', 'D . D U D . D U'], ['Em', DDU], ['Am', DDU], ['D', DDU], ['Em', DDU], ['Am', DDU], ['E', DDU], ['Em', 'D . . . . . . .']], 1)],
})

stage({
  id: '3-7', title: '직접 잡기', learn: '월드 3 코드를 지판에서 직접 잡아요', bpm: 86, input: 'shape', hint: 'faded',
  notes: [prog([['Em', Q], ['Em', DU], ['Am', Q], ['Am', DU], ['E', Q], ['E', DU], ['D', Q], ['D', DU], ['Em', 'D . . . . . . .']], 1)],
})

stage({
  id: '3-8', title: '보스', learn: 'Em–D–Am–E', bpm: 90, input: 'shape', hint: 'name', boss: true,
  notes: [prog([['Em', DDU], ['D', DDU], ['Am', DDU], ['E', DDU], ['Em', DDU], ['D', DDU], ['Am', DU], ['E', DU], ['Em', DDU], ['D', DDU], ['Am', 'D . D . D . D .'], ['E', 'D . . . . . . .']], 1)],
})

/* ═════════════ 월드 4. 코드 바꾸기 (버튼 → 모양, 80→110) ═════════════ */

stage({
  id: '4-1', title: 'C', learn: '손가락을 계단 모양으로 벌려요', bpm: 80, input: 'button', tutorial: 'chord-C', buttons: ['C', 'Am', 'Em'],
  notes: [prog([['C', Q], ['C', Q], ['Am', Q], ['C', Q], ['Em', DU], ['C', DU], ['Am', DU], ['C', 'D . . . . . . .']], 1)],
})

stage({
  id: '4-2', title: 'G', learn: '양쪽 끝 줄을 잡아요', bpm: 84, input: 'button', tutorial: 'chord-G', buttons: ['G', 'C', 'Em'],
  notes: [prog([['G', Q], ['G', Q], ['C', Q], ['G', Q], ['Em', DU], ['G', DU], ['C', DU], ['G', 'D . . . . . . .']], 1)],
})

stage({
  id: '4-3', title: 'C ↔ G', learn: '두 코드를 바꿔요', bpm: 88, input: 'button', buttons: ['C', 'G'],
  notes: [prog([['C', Q], ['G', Q], ['C', Q], ['G', Q], ['C', DDU], ['G', DDU], ['C', DDU], ['G', DDU], ['C', 'D . . . . . . .']], 1)],
})

stage({
  id: '4-4', title: 'G ↔ D, D ↔ Em', learn: '자주 나오는 바꾸기 연습', bpm: 92, input: 'button', buttons: ['G', 'D', 'Em'],
  notes: [prog([['G', Q], ['D', Q], ['G', Q], ['D', Q], ['D', DU], ['Em', DU], ['D', DU], ['Em', DU], ['G', DDU], ['D', DDU], ['Em', 'D . . . . . . .']], 1)],
})

stage({
  id: '4-5', title: 'G–D–Em–C', learn: '수많은 노래에 나오는 진행', bpm: 96, input: 'button', buttons: ['G', 'D', 'Em', 'C'],
  notes: [prog([['G', Q], ['D', Q], ['Em', Q], ['C', Q], ['G', DDU], ['D', DDU], ['Em', DDU], ['C', DDU], ['G', DDU], ['D', DDU], ['Em', DDU], ['C', 'D . . . . . . .']], 1)],
})

stage({
  id: '4-6', title: '순서 바꾸기', learn: '같은 코드로 Em–C–G–D, 이번엔 직접 잡기', bpm: 100, input: 'shape', hint: 'faded',
  notes: [prog([['Em', Q], ['C', Q], ['G', Q], ['D', Q], ['Em', DU], ['C', DU], ['G', DU], ['D', DU], ['Em', 'D . . . . . . .']], 1)],
})

const half = (a, b, pa = 'D . D U', pb = 'D . D U') => [
  ...strums(pa, a, 0, 0.5),
  ...strums(pb, b, 0, 0.5).map((n) => ({ ...n, beat: n.beat + 2 })),
]
function halves(list, startBar) {
  return list.flatMap(([a, b], i) => half(a, b).map((n) => ({ ...n, beat: n.beat + bar(startBar + i) })))
}

stage({
  id: '4-7', title: '빠르게 바꾸기', learn: '2박마다 코드를 바꿔요', bpm: 104, input: 'shape', hint: 'faded',
  notes: [
    prog([['G', Q], ['D', Q]], 1),
    halves([['G', 'D'], ['Em', 'C'], ['G', 'D'], ['Em', 'C'], ['C', 'G'], ['D', 'Em']], 3),
    strums('D . . . . . . .', 'G', 9),
  ],
})

stage({
  id: '4-8', title: '보스', learn: 'G–D–Em–C 곡 하나를 스트럼 패턴으로 끝까지', bpm: 110, input: 'shape', hint: 'name', boss: true,
  notes: [prog([['G', DDU], ['D', DDU], ['Em', DDU], ['C', DDU], ['G', DDU], ['D', DDU], ['Em', DU], ['C', DU], ['G', DDU], ['D', DDU], ['Em', DDU], ['C', DDU], ['G', 'D . . . . . . .']], 1)],
})

/* ═════════════ 월드 5. 리프 (지판 탭, 70→110) ═════════════ */

/** "6:3 5:0 ..." 탭 패턴 (칸 = step 박) */
const riff = (pattern, startBar, step = 0.5) => tab(pattern, startBar, step)

stage({
  id: '5-1', title: '프렛 누르기', learn: '6번 줄 0·1·3프렛 (미·파·솔). 타브 악보 읽는 법도 배워요', bpm: 70, input: 'fret', tutorial: 'fret-press', roots: ['E'],
  notes: [riff('6:0 6:0 6:3 6:3', 1, 1), riff('6:0 6:0 6:1 6:1', 2, 1), riff('6:0 6:1 6:3 6:1', 3, 1), riff('6:0 6:3 6:1 6:0', 4, 1), riff('6:3 6:3 6:1 6:0', 5, 1), riff('6:0 6:1 6:3 6:3', 6, 1), riff('6:1 6:0 6:1 6:3', 7, 1), riff('6:0 . . .', 8, 1)],
})

stage({
  id: '5-2', title: '두 줄 리프', learn: '6·5번 줄 0~3프렛으로 리프', bpm: 76, input: 'fret', roots: ['E', 'E', 'E', 'A', 'E', 'E', 'A', 'E', 'E'],
  notes: [riff('6:0 6:3 5:0 5:2', 1, 1), riff('6:0 6:3 5:0 5:2', 2, 1), riff('5:3 5:2 5:0 6:3', 3, 1), riff('6:0 6:3 5:0 .', 4, 1), riff('6:0 . 6:3 . 5:0 5:2 5:3 .', 5), riff('5:2 5:0 6:3 . 6:0 . . .', 6), riff('6:0 6:0 6:3 6:0 5:0 5:0 5:2 .', 7), riff('6:3 6:2 6:0 . . . . .', 8)],
})

stage({
  id: '5-3', title: '손가락 체조', learn: '손가락 하나에 한 프렛씩 1-2-3-4', bpm: 80, input: 'fret', roots: ['E'],
  notes: [riff('6:1 6:2 6:3 6:4', 1, 1), riff('5:1 5:2 5:3 5:4', 2, 1), riff('4:1 4:2 4:3 4:4', 3, 1), riff('4:4 4:3 4:2 4:1', 4, 1), riff('6:1 6:2 6:3 6:4 5:1 5:2 5:3 5:4', 5), riff('4:1 4:2 4:3 4:4 3:1 3:2 3:3 3:4', 6), riff('3:4 3:3 3:2 3:1 4:4 4:3 4:2 4:1', 7), riff('6:1 . . .', 8, 1)],
})

stage({
  id: '5-4', title: '섞어 치기', learn: '파워코드와 한 음 치기를 섞어요', bpm: 86, input: 'shape', tutorial: 'mixed', hint: 'faded',
  notes: [
    strums('D . D . . . . .', 'E5', 1), riff('. . . . 6:3 . 6:0 .', 1),
    strums('D . D . . . . .', 'A5', 2), riff('. . . . 5:3 . 5:0 .', 2),
    strums('D . D . . . . .', 'G5', 3), riff('. . . . 6:5 . 6:3 .', 3),
    strums('D . D . D . . .', 'E5', 4), riff('. . . . . . 6:0 .', 4),
    strums('D . D . . . . .', 'E5', 5), riff('. . . . 6:3 . 6:0 .', 5),
    strums('D . D . . . . .', 'A5', 6), riff('. . . . 5:3 . 5:0 .', 6),
    strums('D . D . D . D .', 'G5', 7), strums('D . . . . . . .', 'E5', 8),
  ],
})

stage({
  id: '5-5', title: '해머온·풀오프', learn: '줄을 안 치고 왼손으로만 소리 내요 (h, p)', bpm: 90, input: 'fret', tutorial: 'hammer', roots: ['A', 'A', 'A', 'E'],
  notes: [
    [1, 2, 3, 4, 5, 6, 7].flatMap((b) =>
      b % 2
        ? [pick(bar(b), 5, 0), hammer(bar(b) + 0.5, 5, 2), pick(bar(b) + 2, 5, 0), hammer(bar(b) + 2.5, 5, 2)]
        : [pick(bar(b), 5, 2), pull(bar(b) + 0.5, 5, 0), pick(bar(b) + 2, 6, 3), pick(bar(b) + 3, 6, 0)],
    ),
    pick(bar(8), 5, 0),
  ],
})

stage({
  id: '5-6', title: '슬라이드', learn: '누른 채로 미끄러져요 (2/4는 2프렛에서 4프렛으로)', bpm: 96, input: 'fret', tutorial: 'slide', roots: ['E', 'E', 'A', 'E'],
  notes: [
    [1, 2, 3, 4, 5, 6, 7].flatMap((b) =>
      b % 2
        ? [pick(bar(b), 5, 2), slide(bar(b) + 1, 5, 2, 4), pick(bar(b) + 2, 5, 4), pick(bar(b) + 3, 6, 0)]
        : [pick(bar(b), 6, 3), slide(bar(b) + 1, 6, 3, 5), pick(bar(b) + 2, 6, 5), pick(bar(b) + 3, 6, 0)],
    ),
    pick(bar(8), 6, 0),
  ],
})

stage({
  id: '5-7', title: '보스 "리프 마스터"', learn: '월드 5 전부', bpm: 110, input: 'fret', hint: 'name', boss: true, style: 'drive', roots: ['E', 'E', 'E', 'E', 'A', 'E', 'E', 'E', 'A', 'E', 'E', 'E'],
  notes: [
    riff('6:0 6:0 6:3 6:0 6:5 . 6:3 .', 1), riff('6:0 6:0 6:3 6:0 5:2 . 5:0 .', 2),
    [pick(bar(3), 5, 0), hammer(bar(3) + 0.5, 5, 2), pick(bar(3) + 1, 5, 0), hammer(bar(3) + 1.5, 5, 2), pick(bar(3) + 2, 6, 3), pick(bar(3) + 3, 6, 0)],
    [pick(bar(4), 6, 3), slide(bar(4) + 1, 6, 3, 5), pick(bar(4) + 2, 6, 5), pick(bar(4) + 3, 6, 3)],
    riff('5:0 5:0 5:3 5:0 5:5 . 5:3 .', 5), riff('6:0 6:0 6:3 6:0 5:2 . 5:0 .', 6),
    [pick(bar(7), 5, 2), pull(bar(7) + 0.5, 5, 0), pick(bar(7) + 1, 6, 3), pick(bar(7) + 2, 5, 2), pull(bar(7) + 2.5, 5, 0), pick(bar(7) + 3, 6, 3)],
    riff('6:1 6:2 6:3 6:4 5:1 5:2 5:3 5:4', 8),
    riff('6:0 6:0 6:3 6:0 6:5 . 6:3 .', 9),
    [pick(bar(10), 5, 2), slide(bar(10) + 1, 5, 2, 4), pick(bar(10) + 2, 5, 0), hammer(bar(10) + 2.5, 5, 2), pick(bar(10) + 3, 6, 0)],
    pick(bar(11), 6, 0),
  ],
})

/* ═════════════ 월드 6. 밴드처럼 (모양, 90→140) ═════════════ */

stage({
  id: '6-1', title: '엇박', learn: '박자와 박자 사이에 쳐요', bpm: 90, input: 'shape', tutorial: 'offbeat', hint: 'full',
  notes: [prog([['E5', 'D . D . D . D .'], ['E5', '. D . D . D . D'], ['A5', '. D . D . D . D'], ['E5', 'D . . D . D . D'], ['G5', '. D . D . D . D'], ['A5', 'D . . D . . D .'], ['E5', '. D . D . D . D'], ['E5', 'D . . . . . . .']], 1)],
})

const S16 = (p, chord, b) => strums(p, chord, b, 0.25)
stage({
  id: '6-2', title: '16분음표', learn: '한 박에 네 번, 빠르게 다운-업', bpm: 96, input: 'shape', tutorial: 'sixteenth', hint: 'faded',
  notes: [
    prog([['E5', 'D U D U D U D U']], 1), S16('D U D U D . D . D U D U D . D .', 'E5', 2),
    prog([['A5', 'D U D U D U D U']], 3), S16('D U D U D . D . D U D U D . D .', 'A5', 4),
    S16('d u d u d u d u D . D . D . D .', 'E5', 5), S16('d u d u d u d u D . D . D . D .', 'G5', 6),
    S16('D U D U D U D U D U D U D . . .', 'E5', 7), strums('D . . . . . . .', 'E5', 8),
  ],
})

const GAL = 'd . d u d . d u d . d u d . d u' // 갤럽: 8분 + 16분 16분
stage({
  id: '6-3', title: '갤럽', learn: "팜뮤트로 '다다닥' 달리는 리듬", bpm: 110, input: 'shape', tutorial: 'gallop', hint: 'faded', style: 'gallop',
  notes: [prog([['E5', 'd . d . d . d .']], 1), S16(GAL, 'E5', 2), S16(GAL, 'E5', 3), S16('d . d u d . d u D . . . D . . .', 'G5', 4), S16(GAL, 'E5', 5), S16(GAL, 'A5', 6), S16('d . d u d . d u D . . . D . . .', 'G5', 7), strums('D . . . . . . .', 'E5', 8)],
})

stage({
  id: '6-4', title: '꽉 찬 파워코드', learn: '손가락 3개 파워코드 (옥타브 추가)', bpm: 120, input: 'shape', tutorial: 'chord-G5f', hint: 'full', style: 'drive',
  notes: [prog([['G5f', Q], ['G5f', E8], ['E5f', Q], ['E5f', E8], ['A5f', Q], ['A5f', E8], ['C5f', Q], ['D5f', E8], ['G5f', E8], ['E5f', 'D . . . . . . .']], 1)],
})

stage({
  id: '6-5', title: '섞어 바꾸기', learn: '파워코드와 쉬운 코드를 섞어서 바꿔요', bpm: 130, input: 'shape', hint: 'faded',
  notes: [prog([['E5f', E8], ['Em', 'D . D . D . D U'], ['G5f', E8], ['C', 'D . D . D . D U'], ['A5f', E8], ['Am', 'D . D . D . D U'], ['D5f', E8], ['D', 'D . D . D . D U'], ['E5f', E8], ['E5f', 'D . . . . . . .']], 1)],
})

stage({
  id: '6-6', title: '보스 "라이브 무대"', learn: '월드 6 전부', bpm: 140, input: 'shape', hint: 'name', boss: true, style: 'drive',
  notes: [
    prog([['E5f', 'D U D U D U D U'], ['E5f', '. D . D . D . D']], 1),
    S16(GAL, 'E5', 3), S16(GAL, 'E5', 4),
    prog([['G5f', 'D U D U D U D U'], ['A5f', 'D U D U D U D U'], ['C5f', '. D . D . D . D'], ['D5f', 'D U D U D . D .']], 5),
    prog([['Em', 'D . D U . U D U'], ['C', 'D . D U . U D U']], 9),
    S16(GAL, 'E5', 11), S16('d . d u d . d u D . . . D . . .', 'G5', 12),
    prog([['E5f', 'D U D U D U D U'], ['E5f', 'D . . . . . . .']], 13),
  ],
})

/* ═════════════ 월드 7. 솔로 맛보기 (지판 탭, 80→120) ═════════════ */

const PENTA_UP = '6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7 2:5 2:8 1:5 1:8'.split(' ')
const PENTA_DOWN = [...PENTA_UP].reverse()
const SOLO_ROOTS = ['A', 'A', 'A', 'C', 'G', 'A', 'A', 'D', 'E', 'A', 'A', 'A', 'A']

stage({
  id: '7-1', title: '펜타토닉', learn: 'A 마이너 펜타토닉, 5프렛 첫 모양', bpm: 80, input: 'fret', tutorial: 'penta', style: 'solo', roots: ['A'],
  notes: [
    riff(PENTA_UP.slice(0, 4).join(' '), 1, 1), riff(PENTA_UP.slice(4, 8).join(' '), 2, 1), riff(PENTA_UP.slice(8, 12).join(' '), 3, 1), riff('1:5 . . .', 4, 1),
    riff(PENTA_DOWN.slice(0, 4).join(' '), 5, 1), riff(PENTA_DOWN.slice(4, 8).join(' '), 6, 1), riff(PENTA_DOWN.slice(8, 12).join(' '), 7, 1), riff('6:5 . . .', 8, 1),
  ],
})

stage({
  id: '7-2', title: '오르내리기', learn: '펜타토닉을 위아래로', bpm: 88, input: 'fret', style: 'solo', roots: SOLO_ROOTS,
  notes: [riff(PENTA_UP.slice(0, 8).join(' '), 1), riff(PENTA_UP.slice(4, 12).join(' '), 2), riff(PENTA_DOWN.slice(0, 8).join(' '), 3), riff(PENTA_DOWN.slice(4, 12).join(' '), 4), riff(PENTA_UP.slice(0, 8).join(' '), 5), riff(PENTA_DOWN.slice(4, 12).join(' '), 6), riff('6:5 . . . . . . .', 7)],
})

stage({
  id: '7-3', title: '솔로 문장', learn: '짧은 솔로 문장(리크)', bpm: 96, input: 'fret', style: 'solo', roots: SOLO_ROOTS, hint: 'faded',
  notes: [
    riff('1:8 1:5 2:8 2:5 3:7 . 3:5 .', 1), riff('4:7 . 4:5 . 3:7 . . .', 2), riff('1:8 1:5 2:8 2:5 3:7 . 3:5 .', 3), riff('4:7 4:5 5:7 . 5:5 . . .', 4),
    riff('3:5 3:7 2:5 2:8 1:5 . 1:8 .', 5), riff('1:5 . 2:8 . 2:5 . 3:7 .', 6), riff('3:5 3:7 2:5 2:8 1:5 1:8 1:5 .', 7), riff('2:5 . 3:7 . 4:7 . . .', 8),
  ],
})

stage({
  id: '7-4', title: '벤딩', learn: '줄을 밀어 올려 음을 높여요 (7↑)', bpm: 104, input: 'fret', tutorial: 'bend', style: 'solo', roots: SOLO_ROOTS, hint: 'faded',
  notes: [
    [1, 3, 5, 7].flatMap((b) => [pick(bar(b), 3, 7), bend(bar(b) + 1, 3, 7, 2), pick(bar(b) + 2, 2, 5), pick(bar(b) + 3, 1, 5)]),
    riff('1:8 1:5 2:8 2:5 3:7 . . .', 2), riff('1:5 . 2:8 . 2:5 . . .', 4),
    [pick(bar(6), 2, 8), bend(bar(6) + 1, 2, 8, 1), pick(bar(6) + 2, 1, 5), pick(bar(6) + 3, 2, 8)],
    riff('3:7 . 3:5 . 4:7 . . .', 8),
  ],
})

stage({
  id: '7-5', title: '비브라토', learn: '누른 채로 살살 흔들어 음을 떨어요 (~)', bpm: 110, input: 'fret', tutorial: 'vibrato', style: 'solo', roots: SOLO_ROOTS, hint: 'faded',
  notes: [
    [1, 3, 5, 7].flatMap((b) => [pick(bar(b), 1, 5), pick(bar(b) + 0.5, 2, 8), pick(bar(b) + 1, 2, 5), pick(bar(b) + 1.5, 2, 8), vib(bar(b) + 2, 2, 8, 1.5)]),
    riff('3:7 . 3:5 . 4:7 . . .', 2), riff('1:8 1:5 2:8 2:5 3:7 . . .', 4), riff('2:5 2:8 1:5 1:8 1:5 . . .', 6),
    pick(bar(8), 4, 7), vib(bar(8) + 0.5, 4, 7, 2),
  ],
})

stage({
  id: '7-6', title: '보스 "첫 솔로"', learn: '반주 위에 솔로', bpm: 120, input: 'fret', hint: 'name', boss: true, style: 'solo', roots: SOLO_ROOTS,
  notes: [
    riff('3:5 3:7 2:5 2:8 1:5 1:8 1:5 .', 1),
    [pick(bar(2), 3, 7), bend(bar(2) + 1, 3, 7, 2), pick(bar(2) + 2, 2, 5), pick(bar(2) + 3, 1, 5)],
    riff('1:8 1:5 2:8 2:5 3:7 . 3:5 .', 3),
    [pick(bar(4), 4, 7), pick(bar(4) + 1, 4, 5), pick(bar(4) + 2, 5, 7), vib(bar(4) + 2.5, 5, 7, 1.5)],
    riff(PENTA_UP.slice(0, 8).join(' '), 5), riff(PENTA_UP.slice(4, 12).join(' '), 6),
    [pick(bar(7), 2, 8), bend(bar(7) + 1, 2, 8, 1), pick(bar(7) + 2, 1, 5), vib(bar(7) + 2.5, 1, 5, 1.5)],
    riff(PENTA_DOWN.slice(0, 8).join(' '), 8),
    [pick(bar(9), 3, 7), bend(bar(9) + 0.5, 3, 7, 2), pick(bar(9) + 1.5, 2, 5), pick(bar(9) + 2, 2, 8), vib(bar(9) + 2.5, 2, 8, 1.5)],
    riff('3:5 3:7 2:5 2:8 1:5 1:8 1:5 2:8', 10),
    pick(bar(11), 1, 5), vib(bar(11) + 0.5, 1, 5, 2),
  ],
})

/* ═════════════ 엔딩. 첫 곡 완주 (3분, 구간마다 입력 방식이 바뀌어요) ═════════════ */
{
  const notes = []
  const roots = ['E']
  const put = (list, r) => {
    notes.push(...list)
    roots.push(...r)
  }
  let b = 1
  // 인트로 리프 (월드 5) 8마디
  for (let i = 0; i < 4; i++) {
    put(riff('6:0 6:0 6:3 6:0 6:5 . 6:3 .', b), ['E'])
    put(i % 2 ? [pick(bar(b + 1), 5, 0), hammer(bar(b + 1) + 0.5, 5, 2), pick(bar(b + 1) + 1, 6, 3), pick(bar(b + 1) + 2, 6, 0)] : riff('6:0 6:0 6:3 6:0 5:2 . 5:0 .', b + 1), ['E'])
    b += 2
  }
  const introEnd = b
  // 벌스 (월드 3·4) 16마디
  const verse = [['Em', DDU], ['C', DDU], ['G', DDU], ['D', DDU]]
  for (let i = 0; i < 4; i++) {
    put(prog(verse, b), ['E', 'C', 'G', 'D'])
    b += 4
  }
  const chorusStart = b
  // 코러스 (월드 2·6) 16마디
  const chorus = (start) => {
    const ch = [['E5', 'd d d d D . D .'], ['G5', 'd d d d D . D .'], ['A5', 'D D D D D D D D'], ['C5', 'd d d d D . . .']]
    for (let i = 0; i < 4; i++) put(prog(ch, start + i * 4), ['E', 'G', 'A', 'C'])
  }
  chorus(b)
  b += 16
  // 벌스 2 8마디
  for (let i = 0; i < 2; i++) {
    put(prog([['Am', DDU], ['E', DDU], ['Em', DDU], ['D', DDU]], b), ['A', 'E', 'E', 'D'])
    b += 4
  }
  // 코러스 2 16마디
  chorus(b)
  b += 16
  const soloStart = b
  // 솔로 (월드 7) 12마디
  const licks = [
    riff('3:5 3:7 2:5 2:8 1:5 1:8 1:5 .', b),
    [pick(bar(b + 1), 3, 7), bend(bar(b + 1) + 1, 3, 7, 2), pick(bar(b + 1) + 2, 2, 5), pick(bar(b + 1) + 3, 1, 5)],
    riff('1:8 1:5 2:8 2:5 3:7 . 3:5 .', b + 2),
    [pick(bar(b + 3), 4, 7), pick(bar(b + 3) + 1, 4, 5), vib(bar(b + 3) + 2, 4, 7, 1.5)],
    riff(PENTA_UP.slice(0, 8).join(' '), b + 4),
    riff(PENTA_UP.slice(4, 12).join(' '), b + 5),
    [pick(bar(b + 6), 2, 8), bend(bar(b + 6) + 1, 2, 8, 1), pick(bar(b + 6) + 2, 1, 5), vib(bar(b + 6) + 2.5, 1, 5, 1.5)],
    riff(PENTA_DOWN.slice(0, 8).join(' '), b + 7),
    riff('1:8 1:5 2:8 2:5 3:7 . 3:5 .', b + 8),
    [pick(bar(b + 9), 3, 7), bend(bar(b + 9) + 0.5, 3, 7, 2), pick(bar(b + 9) + 2, 2, 5), pick(bar(b + 9) + 3, 2, 8)],
    riff('3:5 3:7 2:5 2:8 1:5 1:8 1:5 2:8', b + 10),
    [pick(bar(b + 11), 1, 5), vib(bar(b + 11) + 0.5, 1, 5, 3)],
  ]
  put(licks.flat(), ['A', 'G', 'A', 'E', 'A', 'G', 'A', 'E', 'A', 'G', 'A', 'A'])
  b += 12
  const outroStart = b
  // 아웃로 8마디
  put(prog([['E5', 'D . . . D . . .'], ['G5', 'D . . . D . . .'], ['A5', 'D . . . D . . .'], ['C5', 'D . D . D . D .'], ['E5', 'D D D D D D D D'], ['E5', 'D U D U D U D U'], ['E5', 'D . . . . . . .']], b), ['E', 'G', 'A', 'C', 'E', 'E', 'E'])
  b += 7
  stage({
    id: 'E-1',
    title: '엔딩 "첫 곡 완주"',
    learn: '인트로 리프 → 벌스 코드 → 코러스 파워코드 → 솔로 → 아웃로. 3분짜리 첫 곡!',
    bpm: 120,
    input: 'shape',
    hint: 'faded',
    style: 'punk-basic',
    roots,
    bars: b + 1,
    sections: [
      { fromBeat: 0, input: 'fret', label: '인트로 리프' },
      { fromBeat: bar(introEnd), input: 'shape', label: '벌스' },
      { fromBeat: bar(chorusStart), input: 'shape', label: '코러스' },
      { fromBeat: bar(soloStart), input: 'fret', label: '솔로' },
      { fromBeat: bar(outroStart), input: 'shape', label: '아웃로' },
    ],
    notes,
  })
}

/* ═════════════ 파일 쓰기 ═════════════ */
for (const s of stages) writeFileSync(join(OUT, `${s.id}.json`), dump(s))
console.log(`스테이지 ${stages.length}개를 만들었어요`)
