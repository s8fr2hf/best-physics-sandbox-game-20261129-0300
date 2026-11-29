# Tumbleworks — Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/s8fr2hf/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/s8fr2hf/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Tumbleworks** is a 2D physics sandbox game: build towers, bridges, catapults and
spring buggies out of balls, crates, planks and springs, then smash them apart —
or take on the Knockdown Challenge and knock every red target to the ground.

## What it is

- **A real physics engine, written from scratch** (`game/src/physics.js`):
  gravity, circle and box rigid bodies, impulse collision with friction and
  restitution, springs and breakable joints, stacking and sleep.
- **Build / spawn toolbar**: grab, ball, box, plank, spring, bomb and eraser.
  Drag bodies to fling them; springs snap under heavy strain; bombs explode.
- **Preset scenes**: Tower, Rope Bridge, Catapult, Domino Run, Spring Buggy and
  the Knockdown Challenge — each one a different machine to break and rebuild.
- **A goal beyond free play**: knock all 3 red targets down to win, with score
  and a time bonus. Every knocked target is +100.
- **Feel and polish**: gravity slider (and flip gravity with `G`), pause,
  synthesized impact / pop / explosion sounds (WebAudio, no files), particles,
  screen shake, ghost placement previews and a live HUD.
- **Fully offline**: static files under `game/`, no build step, no network
  requests. Everything it loads lives under `game/`.

## How to run

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## Controls

| Input | Action |
| --- | --- |
| Mouse drag | Grab and fling bodies |
| Click (with a spawn tool) | Place a ball, box, plank, bomb or target |
| 1–7 | Grab / Ball / Box / Plank / Spring / Bomb / Erase |
| Spring tool | Click two bodies to link them with a spring |
| Space | Pause / resume |
| R | Reset the current scene |
| C | Jump to the Knockdown Challenge |
| G | Flip gravity |
| Gravity slider | 0×–2× gravity |

Screenshot scenes: `?shot=tower`, `?shot=collapse`, `?shot=vehicle`,
`?shot=bridge`, `?shot=catapult`, `?shot=domino`, `?shot=challenge`.

## Layout

- `game/index.html` — page, toolbar and HUD
- `game/src/main.js` — game shell: input, tools, presets, challenge scoring, loop
- `game/src/physics.js` — the physics engine
- `game/src/scenes.js` — preset scenes and spawn helpers
- `game/src/render.js` — canvas rendering, particles and effects
- `game/src/audio.js` — synthesized sound effects
- `main.ts` — hands the game in to make.fun (`MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `serve.ts` — local static server

<sub>Entered on [make.fun](https://make.fun/?ref=hwnj64tj&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
