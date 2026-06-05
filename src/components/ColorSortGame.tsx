import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  StyleSheet, View, Text, Pressable, useWindowDimensions, LayoutChangeEvent,
} from 'react-native'
import { GestureDetector, Gesture } from 'react-native-gesture-handler'
import { ColorSortLogic, LogicSnapshot } from '../game/ColorSortLogic'
import { GameCallbacks } from '../game/types'
import ColorSortRenderer, { computeTubeRects } from './ColorSortRenderer'

interface Props {
  onScore?: (score: number) => void
  onMilestone?: (event: 'level_complete' | 'bonus' | 'undo') => void
}

const CANVAS_MAX_W = 420
const CANVAS_H = 480

export default function ColorSortGame({ onScore, onMilestone }: Props) {
  const { width: screenW } = useWindowDimensions()
  const canvasW = Math.min(screenW - 32, CANVAS_MAX_W)

  const logicRef = useRef<ColorSortLogic | null>(null)
  const [snap, setSnap] = useState<LogicSnapshot | null>(null)
  const [now, setNow] = useState(performance.now())
  const rafRef = useRef<number>(0)
  const lastTimeRef = useRef(performance.now())

  // Bootstrap logic after loading saved state
  useEffect(() => {
    let cancelled = false

    ColorSortLogic.loadState().then(saved => {
      if (cancelled) return

      const callbacks: GameCallbacks = {
        onScore:  (s) => onScore?.(s),
        onMilestone: (e) => onMilestone?.(e),
        onStateChange: () => {},
      }

      logicRef.current = new ColorSortLogic(
        callbacks,
        (s) => setSnap(s),
        saved ?? undefined
      )
    })

    return () => { cancelled = true }
  }, [])

  // RAF loop — drives animation progress and shake timing
  useEffect(() => {
    const loop = (t: number) => {
      const dt = t - lastTimeRef.current
      lastTimeRef.current = t
      setNow(t)
      logicRef.current?.advanceAnimation(dt)
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [])

  const tubeRects = snap ? computeTubeRects(canvasW, CANVAS_H, snap.tubes.length) : []

  // Tap gesture
  const tap = Gesture.Tap().runOnJS(true).onEnd((e) => {
    const logic = logicRef.current
    if (!logic || !snap) return

    if (snap.winState) {
      // Check Next Level button hit — card dims match WinOverlay in renderer
      const ch = snap.newZoneName ? 240 : 200
      const cw = Math.min(canvasW - 48, 320)
      const cx = (canvasW - cw) / 2
      const cy = (CANVAS_H - ch) / 2
      const btnX = cx + cw / 2 - 80
      const btnY = cy + ch - 52
      const { x, y } = e
      if (x >= btnX && x <= btnX + 160 && y >= btnY && y <= btnY + 40) {
        logic.tapNextLevel()
      }
      return
    }

    logic.tap(e.x, e.y, tubeRects)
  })

  const handleUndo = useCallback(() => logicRef.current?.undo(), [])
  const handleRestart = useCallback(() => {
    if (snap?.winState) return
    ColorSortLogic.clearState().then(() => logicRef.current?.restart())
  }, [snap])

  if (!snap) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {/* HUD */}
      <View style={styles.hud}>
        <View style={styles.chip}>
          <Text style={styles.chipText}>Lv {snap.level}</Text>
        </View>
        <View style={styles.chip}>
          <Text style={styles.chipText}>Moves {snap.moves}</Text>
        </View>
        <View style={[styles.chip, styles.scoreChip]}>
          <Text style={styles.scoreText}>
            {snap.winState
              ? `Score ${Math.max(1000 - snap.moves * 10, 100)}`
              : 'Score —'}
          </Text>
        </View>
      </View>

      {/* Game canvas */}
      <GestureDetector gesture={tap}>
        <View style={{ width: canvasW, height: CANVAS_H }}>
          <ColorSortRenderer
            snapshot={snap}
            width={canvasW}
            height={CANVAS_H}
            tubeRects={tubeRects}
            now={now}
          />
        </View>
      </GestureDetector>

      {/* Win overlay labels (text drawn outside Skia for font simplicity) */}
      {snap.winState && (
        <View style={[styles.winLabels, { width: canvasW, top: -(CANVAS_H) }]}
          pointerEvents="none">
          <View style={styles.winCard}>
            <Text style={styles.winTitle}>Level {snap.level} Complete!</Text>
            <Text style={styles.winMoves}>Moves: {snap.moves}</Text>
            <Text style={styles.winScore}>
              Score: {Math.max(1000 - snap.moves * 10, 100)}
            </Text>
            {snap.newZoneName && (
              <Text style={styles.zoneUnlock}>
                ★  New Zone: {snap.newZoneName}  ★
              </Text>
            )}
            <Text style={styles.nextBtnLabel}>Level {snap.level + 1} →</Text>
          </View>
        </View>
      )}

      {/* Controls */}
      <View style={styles.controls}>
        <Pressable style={styles.btn} onPress={handleUndo}>
          <Text style={styles.btnText}>↩ Undo</Text>
        </Pressable>
        <Pressable style={styles.btn} onPress={handleRestart}>
          <Text style={styles.btnText}>↺ Restart</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    gap: 12,
    paddingBottom: 8,
    userSelect: 'none',
  },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: '#94a3b8', fontSize: 14 },

  hud: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    paddingHorizontal: 8,
  },
  chip: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  chipText: { color: '#cbd5e1', fontSize: 13, fontWeight: '600' },
  scoreChip: { backgroundColor: 'rgba(245,158,11,0.15)' },
  scoreText: { color: '#fcd34d', fontSize: 13, fontWeight: '600' },

  controls: {
    flexDirection: 'row',
    gap: 12,
    alignSelf: 'stretch',
    paddingHorizontal: 16,
  },
  btn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#334155',
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '600' },

  // Win overlay text (positioned on top of Skia canvas)
  winLabels: {
    position: 'absolute',
    height: CANVAS_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  winCard: { alignItems: 'center', gap: 8 },
  winTitle: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
  winMoves: { color: '#94a3b8', fontSize: 14 },
  winScore: { color: '#fbbf24', fontSize: 17, fontWeight: 'bold' },
  zoneUnlock: { color: '#c77dff', fontSize: 13, fontWeight: 'bold' },
  nextBtnLabel: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 16,
  },
})
