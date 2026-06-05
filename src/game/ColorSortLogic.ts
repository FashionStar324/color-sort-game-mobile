import AsyncStorage from '@react-native-async-storage/async-storage'
import { Tube, Color, GameState, GameCallbacks } from './types'
import { generateLevel, getLevelConfig, PALETTE_NAMES } from './utils'

const SAVE_KEY = 'colorsort_save'

export interface AnimationState {
  fromTube: number
  toTube: number
  color: Color
  segmentCount: number
  progress: number  // 0..1
  duration: number  // ms
}

export interface ShakeState {
  tubeIdx: number
  startTime: number
  duration: number
}

export interface LogicSnapshot {
  tubes: Tube[]
  selected: number | null
  animation: AnimationState | null
  shake: ShakeState | null
  level: number
  moves: number
  paletteIndex: number
  newZoneName: string | null
  winState: boolean
  locked: boolean
}

export class ColorSortLogic {
  private tubes: Tube[] = []
  private selected: number | null = null
  private animation: AnimationState | null = null
  private shake: ShakeState | null = null
  private history: Tube[][] = []
  private moves = 0
  private level = 1
  private paletteIndex = 0
  private newZoneName: string | null = null
  private winState = false
  private locked = false
  private callbacks: GameCallbacks
  private onChange: (snap: LogicSnapshot) => void

  constructor(
    callbacks: GameCallbacks,
    onChange: (snap: LogicSnapshot) => void,
    savedState?: GameState
  ) {
    this.callbacks = callbacks
    this.onChange = onChange

    if (savedState) {
      this.tubes = savedState.tubes
      this.moves = savedState.moves
      this.level = savedState.level
      this.winState = savedState.isComplete
    } else {
      this.tubes = generateLevel(this.level)
    }

    this.paletteIndex = getLevelConfig(this.level).paletteIndex
    this.emit()
  }

  // ── Input ──────────────────────────────────────────────────────────────

  tap(x: number, y: number, tubeRects: Array<{ x: number; y: number; w: number; h: number }>) {
    if (this.locked) return

    if (this.winState) {
      const btnHit = this.isNextLevelBtnHit(x, y)
      if (btnHit) this.nextLevel()
      return
    }

    const idx = this.getTubeAt(x, y, tubeRects)
    if (idx === null) { this.selected = null; this.emit(); return }
    if (this.selected === null) {
      if (this.tubes[idx].segments.length > 0) this.selected = idx
      this.emit()
      return
    }
    if (this.selected === idx) { this.selected = null; this.emit(); return }
    this.tryPour(this.selected, idx)
  }

  private getTubeAt(
    px: number, py: number,
    rects: Array<{ x: number; y: number; w: number; h: number }>
  ): number | null {
    const pad = 10
    for (let i = 0; i < rects.length; i++) {
      const { x, y, w, h } = rects[i]
      if (px >= x - pad && px <= x + w + pad && py >= y - pad && py <= y + h + pad) return i
    }
    return null
  }

  private isNextLevelBtnHit(_x: number, _y: number): boolean {
    // Hit detection for the Next Level button is handled by the renderer
    // via a separate onNextLevel callback — this is a no-op stub.
    return false
  }

  tapNextLevel() {
    this.nextLevel()
  }

  // ── Pour ───────────────────────────────────────────────────────────────

  private tryPour(from: number, to: number) {
    const src = this.tubes[from]
    const dst = this.tubes[to]

    if (src.segments.length === 0) { this.selected = null; this.emit(); return }
    if (dst.segments.length >= dst.capacity) {
      this.triggerShake(to); this.selected = null; this.emit(); return
    }

    const topColor = src.segments[src.segments.length - 1]
    if (dst.segments.length > 0 && dst.segments[dst.segments.length - 1] !== topColor) {
      this.triggerShake(to); this.selected = null; this.emit(); return
    }

    let count = 0
    for (let i = src.segments.length - 1; i >= 0; i--) {
      if (src.segments[i] === topColor) count++
      else break
    }
    count = Math.min(count, dst.capacity - dst.segments.length)

    this.history.push(this.tubes.map(t => ({ ...t, segments: [...t.segments] })))
    this.locked = true
    this.selected = null
    this.animation = {
      fromTube: from,
      toTube: to,
      color: topColor,
      segmentCount: count,
      progress: 0,
      duration: 180 + count * 60,
    }
    this.emit()
  }

  completePour() {
    if (!this.animation) return
    const { fromTube, toTube, color, segmentCount } = this.animation

    for (let i = 0; i < segmentCount; i++) {
      this.tubes[fromTube].segments.pop()
      this.tubes[toTube].segments.push(color)
    }

    this.moves++
    this.animation = null
    this.locked = false
    this.callbacks.onStateChange(this.getState())
    this.saveState()
    this.checkWin()
    this.emit()
  }

  advanceAnimation(dt: number) {
    if (!this.animation) return
    this.animation.progress += dt / this.animation.duration
    if (this.animation.progress >= 1) {
      this.animation.progress = 1
      this.completePour()
    } else {
      this.emit()
    }
  }

  // ── Shake ──────────────────────────────────────────────────────────────

  private triggerShake(tubeIdx: number) {
    this.shake = { tubeIdx, startTime: performance.now(), duration: 400 }
  }

  clearShake() {
    this.shake = null
    this.emit()
  }

  // ── Win ────────────────────────────────────────────────────────────────

  private checkWin() {
    const won = this.tubes.every(t =>
      t.segments.length === 0 ||
      (t.segments.length === t.capacity && t.segments.every(c => c === t.segments[0]))
    )
    if (!won) return

    const score = Math.max(1000 - this.moves * 10, 100)
    this.callbacks.onScore(score)
    this.callbacks.onMilestone('level_complete')

    const nextPalette = getLevelConfig(this.level + 1).paletteIndex
    if (nextPalette !== this.paletteIndex) {
      this.newZoneName = PALETTE_NAMES[nextPalette]
    }

    this.winState = true
    this.emit()
  }

  // ── Actions ────────────────────────────────────────────────────────────

  undo() {
    if (this.history.length === 0 || this.locked || this.winState) return
    this.tubes = this.history.pop()!
    this.moves++
    this.selected = null
    this.callbacks.onMilestone('undo')
    this.callbacks.onStateChange(this.getState())
    this.saveState()
    this.emit()
  }

  private nextLevel() {
    if (!this.winState) return
    this.winState = false
    this.newZoneName = null
    this.level++
    this.paletteIndex = getLevelConfig(this.level).paletteIndex
    this.tubes = generateLevel(this.level)
    this.history = []
    this.moves = 0
    this.callbacks.onStateChange(this.getState())
    this.saveState()
    this.emit()
  }

  restart() {
    if (this.winState) return
    this.winState = false
    this.newZoneName = null
    this.tubes = generateLevel(this.level)
    this.history = []
    this.moves = 0
    this.selected = null
    this.animation = null
    this.locked = false
    this.callbacks.onStateChange(this.getState())
    this.saveState()
    this.emit()
  }

  // ── Persistence ────────────────────────────────────────────────────────

  private saveState() {
    AsyncStorage.setItem(SAVE_KEY, JSON.stringify(this.getState())).catch(() => {})
  }

  static async loadState(): Promise<GameState | null> {
    try {
      const raw = await AsyncStorage.getItem(SAVE_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  static async clearState() {
    await AsyncStorage.removeItem(SAVE_KEY).catch(() => {})
  }

  // ── Snapshot ───────────────────────────────────────────────────────────

  private getState(): GameState {
    return {
      tubes: this.tubes.map(t => ({ ...t, segments: [...t.segments] })),
      moves: this.moves,
      level: this.level,
      isComplete: this.winState,
    }
  }

  snapshot(): LogicSnapshot {
    return {
      tubes: this.tubes.map(t => ({ ...t, segments: [...t.segments] })),
      selected: this.selected,
      animation: this.animation ? { ...this.animation } : null,
      shake: this.shake ? { ...this.shake } : null,
      level: this.level,
      moves: this.moves,
      paletteIndex: this.paletteIndex,
      newZoneName: this.newZoneName,
      winState: this.winState,
      locked: this.locked,
    }
  }

  get isWin() { return this.winState }

  private emit() {
    this.onChange(this.snapshot())
  }
}
