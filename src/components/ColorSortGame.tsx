import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  StyleSheet, View, Text, Pressable, useWindowDimensions,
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
      logic.tapNextLevel()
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
      </View>

      {/* Game canvas + win overlay */}
      <View style={{ width: canvasW, height: CANVAS_H }}>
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

        {snap.winState && (
          <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
            <View style={styles.winOverlay}>
              <View style={styles.winCard}>
                <Text style={styles.winTitle}>Level {snap.level} Complete!</Text>
                <Text style={styles.winMoves}>Moves: {snap.moves}</Text>
                {snap.newZoneName && (
                  <Text style={styles.zoneUnlock}>
                    ★  New Zone: {snap.newZoneName}  ★
                  </Text>
                )}
                <View style={styles.nextBtn}>
                  <Text style={styles.nextBtnLabel}>Level {snap.level + 1} →</Text>
                </View>
              </View>
            </View>
          </View>
        )}
      </View>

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

  winOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  winCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#4ade80',
    paddingVertical: 28,
    paddingHorizontal: 32,
    alignItems: 'center',
    gap: 10,
    width: '80%',
    maxWidth: 320,
  },
  winTitle: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
  winMoves: { color: '#94a3b8', fontSize: 14 },
  zoneUnlock: { color: '#c77dff', fontSize: 13, fontWeight: 'bold' },
  nextBtn: {
    marginTop: 8,
    backgroundColor: '#4ade80',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 32,
  },
  nextBtnLabel: { color: '#0f172a', fontSize: 14, fontWeight: 'bold' },
})
