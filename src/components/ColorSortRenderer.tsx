import React from 'react'
import {
  Canvas,
  Paint,
  RoundedRect,
  Rect,
  LinearGradient,
  vec,
  Group,
  BlurMask,
} from '@shopify/react-native-skia'
import { LogicSnapshot, AnimationState, ShakeState } from '../game/ColorSortLogic'
import { ZONE_BACKGROUNDS } from '../game/utils'
import { Tube, Color } from '../game/types'

interface TubeRect { x: number; y: number; w: number; h: number }

interface Props {
  snapshot: LogicSnapshot
  width: number
  height: number
  tubeRects: TubeRect[]
  now: number
}

const RADIUS = 10

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4)
}

// ── Segment ───────────────────────────────────────────────────────────────

function SegmentView({
  x, y, w, h, color, isBottom, opacity = 1,
}: {
  x: number; y: number; w: number; h: number
  color: Color; isBottom: boolean; opacity?: number
}) {
  return (
    <Group opacity={opacity}>
      {isBottom ? (
        <RoundedRect x={x} y={y} width={w} height={h + 1} r={RADIUS} color={color} />
      ) : (
        <Rect x={x} y={y} width={w} height={h + 1} color={color} />
      )}
      {/* Shine */}
      {isBottom ? (
        <RoundedRect x={x} y={y} width={w * 0.4} height={h + 1} r={RADIUS} color="transparent">
          <LinearGradient
            start={vec(x, y)} end={vec(x + w, y)}
            colors={['rgba(255,255,255,0.25)', 'rgba(255,255,255,0)']}
          />
        </RoundedRect>
      ) : (
        <Rect x={x} y={y} width={w * 0.4} height={h + 1} color="transparent">
          <LinearGradient
            start={vec(x, y)} end={vec(x + w, y)}
            colors={['rgba(255,255,255,0.25)', 'rgba(255,255,255,0)']}
          />
        </Rect>
      )}
    </Group>
  )
}

// ── Tube ──────────────────────────────────────────────────────────────────

function TubeView({
  tube, rect, isSelected, isAnimFrom, isAnimTo, animation, shake, now,
}: {
  tube: Tube
  rect: TubeRect
  isSelected: boolean
  isAnimFrom: boolean
  isAnimTo: boolean
  animation: AnimationState | null
  shake: ShakeState | null
  now: number
}) {
  const { x, y, w, h } = rect
  const segH = (h - 8) / tube.capacity
  const isComplete =
    tube.segments.length === tube.capacity &&
    tube.segments.every(c => c === tube.segments[0])

  let offsetX = 0
  if (shake) {
    const elapsed = now - shake.startTime
    if (elapsed < shake.duration) {
      const t = elapsed / shake.duration
      offsetX = Math.sin(t * Math.PI * 6) * 6 * (1 - t)
    }
  }

  const strokeColor = isComplete ? '#4ade80' : isSelected ? '#ffffff' : 'rgba(255,255,255,0.2)'
  const strokeWidth = isSelected ? 3 : 2

  return (
    <Group transform={[{ translateX: offsetX }]}>
      {/* Drop shadow */}
      <RoundedRect x={x + 2} y={y + 4} width={w} height={h} r={RADIUS} color="rgba(0,0,0,0.35)">
        <BlurMask blur={6} style="normal" />
      </RoundedRect>

      {/* Tube body fill */}
      <RoundedRect x={x} y={y} width={w} height={h} r={RADIUS} color="rgba(255,255,255,0.05)" />

      {/* Segments */}
      {tube.segments.map((color, si) => (
        <SegmentView
          key={si}
          x={x + 2} y={y + h - (si + 1) * segH}
          w={w - 4} h={segH}
          color={color} isBottom={si === 0}
        />
      ))}

      {/* Animated incoming segment */}
      {isAnimTo && animation && (
        <SegmentView
          x={x + 2}
          y={y + h - (tube.segments.length + 1) * segH}
          w={w - 4} h={segH}
          color={animation.color}
          isBottom={tube.segments.length === 0}
          opacity={easeOutQuart(animation.progress)}
        />
      )}

      {/* Animated outgoing segment */}
      {isAnimFrom && animation && tube.segments.length > 0 && (
        <SegmentView
          x={x + 2}
          y={y + h - tube.segments.length * segH}
          w={w - 4} h={segH}
          color={animation.color}
          isBottom={tube.segments.length - 1 === 0}
          opacity={1 - easeOutQuart(animation.progress)}
        />
      )}

      {/* Border */}
      <RoundedRect
        x={x} y={y} width={w} height={h} r={RADIUS}
        color={strokeColor}
        style="stroke"
        strokeWidth={strokeWidth}
      />

      {/* Complete glow border */}
      {isComplete && (
        <RoundedRect
          x={x} y={y} width={w} height={h} r={RADIUS}
          color="#4ade80"
          style="stroke"
          strokeWidth={2}
        >
          <BlurMask blur={8} style="solid" />
        </RoundedRect>
      )}
    </Group>
  )
}

// ── Win Overlay ───────────────────────────────────────────────────────────

function WinOverlay({ W, H, newZoneName }: { W: number; H: number; newZoneName: string | null }) {
  const ch = newZoneName ? 240 : 200
  const cw = Math.min(W - 48, 320)
  const cx = (W - cw) / 2
  const cy = (H - ch) / 2
  const btnY = cy + ch - 52

  return (
    <Group>
      <Rect x={0} y={0} width={W} height={H} color="rgba(0,0,0,0.65)" />

      {/* Card background */}
      <RoundedRect x={cx} y={cy} width={cw} height={ch} r={16} color="#1e293b" />

      {/* Card border */}
      <RoundedRect x={cx} y={cy} width={cw} height={ch} r={16} color="#4ade80" style="stroke" strokeWidth={2} />

      {/* Next Level button */}
      <RoundedRect x={cx + cw / 2 - 80} y={btnY} width={160} height={40} r={8} color="#4ade80" />
    </Group>
  )
}

// ── Main Renderer ──────────────────────────────────────────────────────────

export default function ColorSortRenderer({ snapshot, width: W, height: H, tubeRects, now }: Props) {
  const { tubes, selected, animation, shake, paletteIndex, winState, newZoneName } = snapshot

  const [bgTop, bgBot] = ZONE_BACKGROUNDS[paletteIndex] ?? ZONE_BACKGROUNDS[0]

  return (
    <Canvas style={{ width: W, height: H }}>
      {/* Background gradient */}
      <Rect x={0} y={0} width={W} height={H} color={bgTop}>
        <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[bgTop, bgBot]} />
      </Rect>

      {/* Tubes */}
      {tubes.map((tube, i) => (
        <TubeView
          key={tube.id}
          tube={tube}
          rect={tubeRects[i] ?? { x: 0, y: 0, w: 40, h: 160 }}
          isSelected={selected === i}
          isAnimFrom={animation?.fromTube === i}
          isAnimTo={animation?.toTube === i}
          animation={animation}
          shake={shake?.tubeIdx === i ? shake : null}
          now={now}
        />
      ))}

      {/* Win overlay (Skia layer — buttons drawn here, text in RN layer above) */}
      {winState && <WinOverlay W={W} H={H} newZoneName={newZoneName} />}
    </Canvas>
  )
}

export function computeTubeRects(W: number, H: number, count: number): TubeRect[] {
  const cols = Math.ceil(count / 2)
  const tubeW = Math.min(48, (W - 32) / cols - 12)
  const tubeH = Math.min(180, (H - 80) / 2 - 16)
  const gap = Math.min(14, (W - 32 - cols * tubeW) / (cols - 1 || 1))

  const totalW = cols * tubeW + (cols - 1) * gap
  const startX = (W - totalW) / 2
  const startY = (H - (2 * tubeH + 24)) / 2 + 16

  return Array.from({ length: count }, (_, i) => {
    const row = i < cols ? 0 : 1
    const col = i < cols ? i : i - cols
    return {
      x: startX + col * (tubeW + gap),
      y: startY + row * (tubeH + 24),
      w: tubeW,
      h: tubeH,
    }
  })
}
