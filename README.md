# Color Sort — Mobile

A casual color-sort puzzle game built with React Native and Expo. Sort the colored segments between tubes until every tube holds a single solid color.

## Screens

| Home |
|---|
| Dark-themed game board with HUD (level, moves, score), interactive tubes, and undo/restart controls |

## Tech Stack

| Layer | Library |
|---|---|
| Framework | [Expo SDK 52](https://expo.dev) + [Expo Router](https://expo.github.io/router) |
| Rendering | [@shopify/react-native-skia](https://shopify.github.io/react-native-skia) |
| Gestures | [react-native-gesture-handler](https://docs.swmansion.com/react-native-gesture-handler) |
| Animation | [react-native-reanimated](https://docs.swmansion.com/react-native-reanimated) |
| Persistence | [@react-native-async-storage/async-storage](https://react-native-async-storage.github.io/async-storage) |
| Language | TypeScript |

## Project Structure

```
mobile/
├── app/
│   ├── _layout.tsx        # Root layout (GestureHandlerRootView, StatusBar)
│   └── index.tsx          # Home screen
├── src/
│   ├── game/
│   │   ├── types.ts        # Tube, GameState, GameCallbacks
│   │   ├── utils.ts        # Palettes, level configs, level generator
│   │   └── ColorSortLogic.ts  # Pure game state machine
│   └── components/
│       ├── ColorSortRenderer.tsx  # Skia canvas drawing
│       └── ColorSortGame.tsx      # Screen component (wires logic + renderer)
├── app.json
├── babel.config.js
├── package.json
└── tsconfig.json
```

## Game Rules

- Tap a tube to select it (must have at least one segment).
- Tap a second tube to pour — the top color transfers if the destination is empty or matches.
- All same-color segments pour together in one move.
- A tube is **complete** when it holds 4 segments of the same color (glows green).
- Win when every tube is either empty or complete.

## Levels & Zones

20 hand-tuned levels across 6 color zones. Difficulty scales by increasing the number of colors and reducing the number of empty tubes.

| Levels | Zone | Colors |
|---|---|---|
| 1–4 | Candy | 3–4 |
| 5–8 | Ocean | 5–6 |
| 9–12 | Neon | 6–7 |
| 13–15 | Sunset | 8 |
| 16–18 | Forest | 6–8 |
| 19–20 | Galaxy | 7–8 |

Beyond level 20 the game cycles through all zones at expert difficulty (8 colors, 1 empty tube).

## Getting Started

**Prerequisites:** Node 18+, Expo CLI, and either Expo Go (device) or an Android/iOS simulator.

```bash
npm install
npm start
```

Then press `a` for Android, `i` for iOS, or scan the QR code with Expo Go.

## Architecture Notes

Game logic (`ColorSortLogic`) is fully decoupled from rendering. It emits a plain `LogicSnapshot` object on every state change. The Skia renderer reads that snapshot each frame — no shared mutable state between logic and UI.

Persistence uses `AsyncStorage` (async, unlike `localStorage`). State is loaded once on mount before the first render.
