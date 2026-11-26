/**
 * 노트 길 그리기 (PixiJS). PLAN.md 4.1, 5.4 '플레이', 5.5
 * - 노트가 오른쪽에서 왼쪽 판정선으로 흘러와요.
 * - 위치는 매 프레임 오디오 시계로 계산한 곡 시각에서 구해요.
 * - 효과는 미리 만든 텍스처를 돌려 써요 (60fps 우선).
 */
import { Application, Container, Graphics, Rectangle, Sprite, Text, TilingSprite, type Texture } from 'pixi.js'
import type { HintLevel, Note, Stage } from '../data/types'
import { CHORDS, idx } from '../data/chords'
import type { Grade, JNote } from './judge'

/** tokens.css 색을 읽어서 숫자로 (Pixi용) */
function tokenColor(name: string): number {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return parseInt(v.replace('#', ''), 16)
}
function tokenFont(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

const LOOK = 2.0 // 판정선까지 보이는 시간(초)
const STRUM_L = 22 // 쓸기 노트 텍스처: 막대 가운데에서 왼쪽 끝까지
const STRUM_W = 72

interface NoteView {
  jn: JNote
  sprite: Container
  tail?: Sprite
}

interface Fx {
  sprite: Sprite
  age: number
  life: number
  vx: number
  vy: number
  kind: 'stamp' | 'splat' | 'smudge'
  s0: number
  s1: number
  active: boolean
}

export interface RendererOptions {
  stringOrder: 'tab' | 'guitar'
  hint: HintLevel
  reduced: boolean
}

export class LaneRenderer {
  app = new Application()
  private views: NoteView[] = []
  private lo = 0
  private strings: Graphics[] = []
  private amp = [0, 0, 0, 0, 0, 0, 0]
  private phase = 0
  private beatLines: Graphics[] = []
  private fx: Fx[] = []
  private tex = new Map<string, Texture>()
  private misA!: Graphics
  private misB!: Graphics
  private stickers: Sprite[] = []
  private noteLayer = new Container()
  private fxLayer = new Container()
  private w = 0
  private h = 0
  private top = 22
  private bottom = 8
  private jx = 60
  private pps = 100
  private spb = 1
  private lastBeat = 0
  private combo = 0
  private C = { paper: 0, ink: 0, pink: 0, yellow: 0, blue: 0, smudge: 0 }
  private fonts = { num: '', title: '', hand: '' }

  constructor(private host: HTMLElement, private opts: RendererOptions) {}

  async init(stage: Stage, secPerBeat: number, judged: JNote[], rests: JNote[]) {
    this.spb = secPerBeat
    this.C = {
      paper: tokenColor('--color-paper'),
      ink: tokenColor('--color-ink'),
      pink: tokenColor('--color-pink'),
      yellow: tokenColor('--color-yellow'),
      blue: tokenColor('--color-blue'),
      smudge: tokenColor('--color-smudge'),
    }
    this.fonts = { num: tokenFont('--font-num'), title: tokenFont('--font-title'), hand: tokenFont('--font-hand') }
    await Promise.all([
      document.fonts.load(`32px ${this.fonts.num}`),
      document.fonts.load(`32px ${this.fonts.title}`),
      document.fonts.load(`32px ${this.fonts.hand}`),
    ]).catch(() => {})

    const rect = this.host.getBoundingClientRect()
    this.w = Math.max(200, rect.width)
    this.h = Math.max(100, rect.height)
    await this.app.init({
      width: this.w,
      height: this.h,
      backgroundColor: this.C.paper,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      preference: 'webgl',
    })
    this.host.appendChild(this.app.canvas)
    this.jx = Math.max(56, this.w * 0.1)
    this.pps = (this.w - this.jx) / LOOK

    this.buildBackground()
    this.buildBeatLines()
    this.buildStrings()
    this.buildJudgeLine()
    this.app.stage.addChild(this.noteLayer, this.fxLayer)
    this.buildNotes([...judged, ...rests].sort((a, b) => a.time - b.time))
    this.buildFx()
    const last = stage.notes.reduce((m, n) => Math.max(m, n.beat), 0)
    this.lastBeat = last + 8
    this.app.ticker.stop() // 그리는 시점은 플레이 화면이 정해요
  }

  private rowY(s: number) {
    const r = this.opts.stringOrder === 'tab' ? s - 1 : 6 - s
    const rowH = (this.h - this.top - this.bottom) / 6
    return this.top + (r + 0.5) * rowH
  }
  private get rowH() {
    return (this.h - this.top - this.bottom) / 6
  }

  private makeTex(key: string, draw: () => Container, frame?: Rectangle): Texture {
    const hit = this.tex.get(key)
    if (hit) return hit
    const c = draw()
    const t = this.app.renderer.generateTexture({ target: c, frame, resolution: Math.min(window.devicePixelRatio || 1, 2) })
    c.destroy({ children: true })
    this.tex.set(key, t)
    return t
  }

  private buildBackground() {
    // 망점 무늬 (한 번만 만들고 반복)
    const dot = this.makeTex('halftone', () => {
      const g = new Graphics()
      g.rect(0, 0, 8, 8).fill({ color: this.C.paper })
      g.circle(4, 4, 1.1).fill({ color: this.C.ink, alpha: 0.12 })
      return g
    })
    const bg = new TilingSprite({ texture: dot, width: this.w, height: this.h })
    this.app.stage.addChild(bg)

    if (!this.opts.reduced) {
      const labels = ['★', 'OI!', 'LOUD']
      labels.forEach((l, i) => {
        const t = this.makeTex(`sticker-${l}`, () => {
          const c = new Container()
          const txt = new Text({ text: l, style: { fontFamily: this.fonts.num, fontSize: 22, fill: this.C.ink } })
          const g = new Graphics()
          g.roundRect(-6, -2, txt.width + 12, txt.height + 4, 3).fill({ color: [this.C.yellow, this.C.pink, this.C.blue][i] }).stroke({ color: this.C.ink, width: 2 })
          c.addChild(g, txt)
          return c
        })
        const s = new Sprite(t)
        s.anchor.set(0.5)
        s.alpha = 0.22
        s.rotation = [-0.2, 0.15, -0.1][i]
        s.position.set(this.w * [0.35, 0.62, 0.86][i], this.h * [0.3, 0.72, 0.4][i])
        this.stickers.push(s)
        this.app.stage.addChild(s)
      })
    }
  }

  private buildBeatLines() {
    const n = Math.ceil(LOOK / this.spb) + 4
    for (let i = 0; i < n; i++) {
      const g = new Graphics()
      this.beatLines.push(g)
      this.app.stage.addChild(g)
    }
  }

  private buildStrings() {
    for (let s = 1; s <= 6; s++) {
      const g = new Graphics()
      this.strings[s] = g
      this.app.stage.addChild(g)
      this.drawString(s)
    }
    // 줄 번호
    for (let s = 1; s <= 6; s++) {
      const t = new Text({ text: String(s), style: { fontFamily: this.fonts.num, fontSize: 11, fill: this.C.ink } })
      t.anchor.set(0, 0.5)
      t.position.set(4, this.rowY(s))
      t.alpha = 0.6
      this.app.stage.addChild(t)
    }
  }

  private drawString(s: number) {
    const g = this.strings[s]
    const y = this.rowY(s)
    const width = 0.8 + (s - 1) * 0.45
    g.clear()
    const a = this.amp[s]
    if (a < 0.15) {
      g.moveTo(0, y).lineTo(this.w, y).stroke({ color: this.C.ink, width })
      return
    }
    g.moveTo(0, y)
    const seg = 24
    for (let i = 1; i <= seg; i++) {
      const x = (i / seg) * this.w
      const env = Math.sin((Math.PI * x) / this.w)
      g.lineTo(x, y + a * env * Math.sin(this.phase * 2 + i * 0.9))
    }
    g.stroke({ color: this.C.ink, width })
  }

  private buildJudgeLine() {
    const c = new Container()
    this.misA = new Graphics()
    this.misB = new Graphics()
    const main = new Graphics()
    const H = this.h
    this.misA.rect(-3, 0, 6, H).fill({ color: this.C.pink })
    this.misB.rect(-3, 0, 6, H).fill({ color: this.C.blue })
    main.rect(-2.5, 0, 5, H).fill({ color: this.C.ink })
    this.misA.alpha = 0.9
    this.misB.alpha = 0.9
    c.addChild(this.misA, this.misB, main)
    c.x = this.jx
    this.app.stage.addChild(c)
  }

  /* ── 노트 텍스처 ── */

  private circleTex(label: string, ring: number, fill: number) {
    const R = Math.min(this.rowH * 0.5, 15)
    return this.makeTex(`c:${label}:${ring}:${fill}:${R}`, () => {
      const c = new Container()
      const txt = new Text({ text: label, style: { fontFamily: this.fonts.num, fontSize: Math.round(R * 1.15), fill: this.C.ink } })
      txt.anchor.set(0.5)
      const w = Math.max(R * 2, txt.width + 12)
      const g = new Graphics()
      g.roundRect(-w / 2 + 2, -R + 2, w, R * 2, R).fill({ color: this.C.ink })
      g.roundRect(-w / 2, -R, w, R * 2, R).fill({ color: fill }).stroke({ color: ring, width: 2.5 })
      c.addChild(g, txt)
      return c
    })
  }

  private strumTex(chordId: string, dir: 'down' | 'up', mute: boolean) {
    const hint = this.opts.hint
    const key = `s:${chordId}:${dir}:${mute}:${hint}:${this.h}`
    return this.makeTex(key, () => {
      const chord = CHORDS[chordId]
      const played = chord ? [1, 2, 3, 4, 5, 6].filter((s) => chord.frets[idx(s)] >= 0) : [1, 2, 3, 4, 5, 6]
      const ys = played.map((s) => this.rowY(s))
      const y0 = Math.min(...ys) - 12
      const y1 = Math.max(...ys) + 12
      const W = 30
      const c = new Container()
      const g = new Graphics()
      g.roundRect(-W / 2 + 3, y0 + 3, W, y1 - y0, 6).fill({ color: this.C.ink })
      g.roundRect(-W / 2, y0, W, y1 - y0, 6).fill({ color: dir === 'down' ? this.C.pink : this.C.yellow }).stroke({ color: this.C.ink, width: 2.5 })
      c.addChild(g)
      // 안 치는 줄 표시
      if (chord) {
        for (let s = 1; s <= 6; s++) {
          if (chord.frets[idx(s)] < 0) {
            const x = new Text({ text: '×', style: { fontFamily: this.fonts.num, fontSize: 12, fill: this.C.smudge } })
            x.anchor.set(0.5)
            x.position.set(0, this.rowY(s))
            c.addChild(x)
          }
        }
      }
      // 팜뮤트: 테이프로 칭칭
      if (mute) {
        const t = new Graphics()
        for (let y = y0 + 4; y < y1 - 4; y += 9) {
          t.poly([-W / 2 - 3, y, W / 2 + 3, y + 5, W / 2 + 3, y + 10, -W / 2 - 3, y + 5]).fill({ color: this.C.paper, alpha: 0.75 })
        }
        t.stroke({ color: this.C.ink, width: 0.5, alpha: 0.4 })
        c.addChild(t)
      }
      const arrow = new Text({ text: dir === 'down' ? '▼' : '▲', style: { fontFamily: this.fonts.num, fontSize: 14, fill: this.C.ink } })
      arrow.anchor.set(0.5)
      arrow.position.set(0, (y0 + y1) / 2)
      c.addChild(arrow)
      // 코드 이름
      if (chord && chord.id !== 'open') {
        const name = new Text({ text: chord.name, style: { fontFamily: this.fonts.num, fontSize: 14, fill: this.C.paper } })
        name.anchor.set(0.5, 1)
        const tag = new Graphics()
        tag.roundRect(-name.width / 2 - 4, y0 - name.height - 2, name.width + 8, name.height + 2, 2).fill({ color: this.C.ink })
        name.position.set(0, y0 - 1)
        c.addChild(tag, name)
      }
      // 힌트: 작은 코드 모양
      if (chord && chord.id !== 'open' && hint !== 'name') {
        const d = this.miniDiagram(chordId)
        d.alpha = hint === 'faded' ? 0.35 : 1
        d.position.set(W / 2 + 4, y0)
        c.addChild(d)
      }
      return c
    }, new Rectangle(-STRUM_L, 0, STRUM_W, this.h))
  }

  private miniDiagram(chordId: string): Container {
    const chord = CHORDS[chordId]
    const c = new Container()
    const g = new Graphics()
    const fs = chord.frets.filter((f) => f > 0)
    const base = fs.length && Math.max(...fs) > 4 ? Math.min(...fs) : 1
    const cw = 5
    const ch = 7
    g.rect(0, 0, cw * 5 + 6, ch * 4 + 6).fill({ color: this.C.paper, alpha: 0.9 })
    for (let i = 0; i < 6; i++) g.moveTo(3 + i * cw, 3).lineTo(3 + i * cw, 3 + ch * 4)
    for (let r = 0; r <= 4; r++) g.moveTo(3, 3 + r * ch).lineTo(3 + cw * 5, 3 + r * ch)
    g.stroke({ color: this.C.ink, width: 1 })
    chord.frets.forEach((f, i) => {
      if (f > 0) g.circle(3 + i * cw, 3 + (f - base + 0.5) * ch, 2.4).fill({ color: this.C.pink }).stroke({ color: this.C.ink, width: 0.8 })
    })
    c.addChild(g)
    return c
  }

  private labelOf(n: Note): string {
    switch (n.type) {
      case 'pick': return String(n.fret)
      case 'hammer': return `h${n.fret}`
      case 'pull': return `p${n.fret}`
      case 'slide': return `${n.fret}/${n.toFret}`
      case 'bend': return `${n.fret}↑`
      case 'vibrato': return `${n.fret}~`
      default: return ''
    }
  }

  private buildNotes(all: JNote[]) {
    for (const jn of all) {
      const n = jn.note
      let sprite: Container
      let tail: Sprite | undefined
      if (n.type === 'strum') {
        sprite = new Sprite(this.strumTex(n.chord, n.dir, !!n.mute))
        ;(sprite as Sprite).anchor.set(STRUM_L / STRUM_W, 0)
        sprite.y = 0
      } else if (n.type === 'rest') {
        const t = this.makeTex('rest', () => {
          const c = new Container()
          const txt = new Text({ text: '쉼', style: { fontFamily: this.fonts.title, fontSize: 18, fill: this.C.smudge } })
          txt.anchor.set(0.5)
          const g = new Graphics()
          g.roundRect(-18, -14, 36, 28, 4).fill({ color: this.C.paper }).stroke({ color: this.C.smudge, width: 2 })
          c.addChild(g, txt)
          return c
        })
        sprite = new Sprite(t)
        ;(sprite as Sprite).anchor.set(0.5)
        sprite.y = this.h / 2
        if (n.beats && n.beats > 0) {
          const len = n.beats * this.spb * this.pps
          tail = new Sprite(this.makeTex('restbar', () => new Graphics().rect(0, 0, 100, 4).fill({ color: this.C.smudge, alpha: 0.5 })))
          tail.width = len
          tail.anchor.set(0, 0.5)
          tail.y = this.h / 2
        }
      } else {
        const ring = n.type === 'pick' ? this.C.ink : n.type === 'bend' || n.type === 'vibrato' ? this.C.blue : this.C.pink
        const fill = n.type === 'pick' ? this.C.paper : this.C.yellow
        sprite = new Sprite(this.circleTex(this.labelOf(n), ring, fill))
        ;(sprite as Sprite).anchor.set(0.5)
        sprite.y = this.rowY(n.string)
        if (n.type === 'vibrato') {
          const len = n.beats * this.spb * this.pps
          tail = new Sprite(
            this.makeTex('wave', () => {
              const g = new Graphics()
              g.moveTo(0, 6)
              for (let x = 0; x <= 100; x += 5) g.lineTo(x, 6 + Math.sin(x / 5) * 4)
              g.stroke({ color: this.C.blue, width: 3 })
              return g
            }),
          )
          tail.width = len
          tail.anchor.set(0, 0.5)
          tail.y = this.rowY(n.string)
        }
      }
      sprite.visible = false
      if (tail) {
        tail.visible = false
        this.noteLayer.addChild(tail)
      }
      this.noteLayer.addChild(sprite)
      this.views.push({ jn, sprite, tail })
    }
    // 앞에 오는 노트가 위에 그려지게
    this.noteLayer.children.reverse()
  }

  /* ── 효과 ── */

  private buildFx() {
    const stamp = (key: string, label: string, color: number, rot: number) =>
      this.makeTex(key, () => {
        const c = new Container()
        const txt = new Text({ text: label, style: { fontFamily: this.fonts.title, fontSize: 24, fill: color } })
        txt.anchor.set(0.5)
        const g = new Graphics()
        g.roundRect(-txt.width / 2 - 8, -txt.height / 2 - 2, txt.width + 16, txt.height + 4, 4).stroke({ color, width: 3 })
        c.addChild(g, txt)
        c.rotation = rot
        return c
      })
    stamp('st-perfect', '퍼펙트', this.C.pink, -0.12)
    stamp('st-good', '굿', this.C.blue, 0.08)
    stamp('st-miss', '미스', this.C.smudge, -0.05)
    stamp('st-rest', '쉼!', this.C.smudge, 0.1)
    for (let v = 0; v < 3; v++) {
      this.makeTex(`splat${v}`, () => {
        const g = new Graphics()
        const pts: number[] = []
        const N = 9
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2
          const r = 6 + ((i * (v + 3)) % 4) * 1.6
          pts.push(Math.cos(a) * r, Math.sin(a) * r)
        }
        g.poly(pts).fill({ color: this.C.pink })
        return g
      })
    }
    this.makeTex('smudge', () => {
      const g = new Graphics()
      for (let i = 0; i < 5; i++) g.ellipse(i * 3, 0, 16 - i * 2, 7 - i).fill({ color: this.C.smudge, alpha: 0.25 })
      return g
    })
    for (let i = 0; i < 40; i++) {
      const s = new Sprite()
      s.anchor.set(0.5)
      s.visible = false
      this.fxLayer.addChild(s)
      this.fx.push({ sprite: s, age: 0, life: 0, vx: 0, vy: 0, kind: 'stamp', s0: 1, s1: 1, active: false })
    }
  }

  private spawn(kind: Fx['kind'], tex: string, x: number, y: number, life: number, vx = 0, vy = 0, s0 = 1, s1 = 1) {
    const f = this.fx.find((f) => !f.active)
    if (!f) return
    f.active = true
    f.kind = kind
    f.age = 0
    f.life = life
    f.vx = vx
    f.vy = vy
    f.s0 = s0
    f.s1 = s1
    f.sprite.texture = this.tex.get(tex)!
    f.sprite.position.set(x, y)
    f.sprite.scale.set(s0)
    f.sprite.alpha = 1
    f.sprite.rotation = kind === 'splat' ? Math.random() * 6 : 0
    f.sprite.visible = true
  }

  /** 판정 결과 효과: 도장, 잉크, 번짐, 줄 떨림 */
  onJudge(jn: JNote, grade: Grade, amended = false) {
    const n = jn.note
    const y = 'string' in n ? this.rowY(n.string) : this.h / 2
    const x = this.jx + 34
    if (amended) {
      this.spawn('stamp', 'st-good', x, y - 22, 0.45, 0, 0, 1.3, 1)
      return
    }
    if (grade === 'perfect') {
      this.spawn('stamp', 'st-perfect', x, y, 0.5, 0, 0, 1.8, 1)
      if (!this.opts.reduced) {
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2
          const sp = 60 + Math.random() * 90
          this.spawn('splat', `splat${i % 3}`, this.jx, y, 0.35, Math.cos(a) * sp, Math.sin(a) * sp, 0.6 + Math.random() * 0.6, 0.3)
        }
      }
    } else if (grade === 'good') {
      this.spawn('stamp', 'st-good', x, y, 0.45, 0, 0, 1.6, 1)
    } else {
      this.spawn('stamp', 'st-miss', x, y, 0.55, 0, 6, 1, 1.15)
      this.spawn('smudge', 'smudge', this.jx, y, 0.6, -20, 0, 1, 1.6)
    }
    const v = this.views.find((v) => v.jn === jn)
    if (v && grade !== 'miss') v.sprite.visible = false
    if (v && grade === 'miss') {
      ;(v.sprite as Sprite).tint = this.C.smudge
      v.sprite.alpha = 0.45
    }
  }

  restBreak() {
    this.spawn('stamp', 'st-rest', this.jx + 34, this.h / 2, 0.5, 0, 0, 1.6, 1)
  }

  /** 친 줄을 떨게 해요 */
  twang(strings: number[], strength = 3.2) {
    if (this.opts.reduced) strength *= 0.5
    for (const s of strings) this.amp[s] = Math.max(this.amp[s], strength)
  }

  setCombo(c: number) {
    this.combo = c
  }

  /** 매 프레임: t = 곡 시각(초) */
  frame(t: number, dt: number) {
    // 노트
    while (this.lo < this.views.length && this.views[this.lo].jn.end + 0.6 < t) {
      const v = this.views[this.lo]
      v.sprite.visible = false
      if (v.tail) v.tail.visible = false
      this.lo++
    }
    for (let k = this.lo; k < this.views.length; k++) {
      const v = this.views[k]
      const dtn = v.jn.time - t
      if (dtn > LOOK + 0.2) break
      const x = this.jx + dtn * this.pps
      if (v.jn.grade && v.jn.grade !== 'miss') {
        v.sprite.visible = false
        if (v.tail) {
          v.tail.visible = v.jn.end > t
          v.tail.x = x
        }
        continue
      }
      v.sprite.visible = true
      v.sprite.x = x
      if (v.tail) {
        v.tail.visible = true
        v.tail.x = x
      }
    }

    // 박자 선
    const beatNow = t / this.spb
    const first = Math.ceil(beatNow - this.jx / this.pps / this.spb)
    for (let i = 0; i < this.beatLines.length; i++) {
      const b = first + i
      const g = this.beatLines[i]
      const x = this.jx + (b * this.spb - t) * this.pps
      if (b < 0 || b > this.lastBeat || x > this.w + 4) {
        g.visible = false
        continue
      }
      g.visible = true
      const bar = b % 4 === 0
      if ((g as Graphics & { _bar?: number })._bar !== (bar ? 1 : 0) + 2) {
        g.clear()
        g.moveTo(0, this.top - 4).lineTo(0, this.h - this.bottom + 2).stroke({ color: this.C.ink, width: bar ? 2 : 1, alpha: bar ? 0.35 : 0.14 })
        ;(g as Graphics & { _bar?: number })._bar = (bar ? 1 : 0) + 2
      }
      g.x = x
    }

    // 줄 떨림
    this.phase += dt * 60
    for (let s = 1; s <= 6; s++) {
      if (this.amp[s] > 0.05) {
        this.amp[s] *= Math.pow(0.02, dt)
        if (this.amp[s] < 0.15) this.amp[s] = 0
        this.drawString(s)
      }
    }

    // 콤보: 인쇄가 어긋난 것처럼 + 스티커 들썩
    const mis = this.opts.reduced ? 0 : Math.min(this.combo / 25, 1) * 3.5
    this.misA.x = mis
    this.misB.x = -mis
    this.misA.visible = this.misB.visible = mis > 0.2
    if (this.stickers.length) {
      const bob = Math.min(this.combo / 20, 1) * 6
      const ph = (beatNow % 1 + 1) % 1
      const k = Math.exp(-ph * 6)
      this.stickers.forEach((s, i) => {
        s.y = this.h * [0.3, 0.72, 0.4][i] - bob * k * (i % 2 ? 1 : 0.7)
      })
    }

    // 효과
    for (const f of this.fx) {
      if (!f.active) continue
      f.age += dt
      const p = Math.min(f.age / f.life, 1)
      const s = f.sprite
      s.x += f.vx * dt
      s.y += f.vy * dt
      if (f.kind === 'stamp') {
        const ps = Math.min(f.age / 0.09, 1)
        s.scale.set(f.s0 + (f.s1 - f.s0) * ps)
        s.alpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4
      } else {
        s.scale.set(f.s0 + (f.s1 - f.s0) * p)
        s.alpha = 1 - p
      }
      if (p >= 1) {
        f.active = false
        s.visible = false
      }
    }

    this.app.renderer.render(this.app.stage)
  }

  destroy() {
    try {
      this.tex.forEach((t) => t.destroy(true))
      this.app.destroy({ removeView: true }, { children: true })
    } catch {
      /* 이미 정리됨 */
    }
  }
}
