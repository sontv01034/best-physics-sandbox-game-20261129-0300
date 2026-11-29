# Tumbleworks — Scrapyard Physics Sandbox

[![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sontv01034/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sontv01034/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An original 2D physics sandbox game that runs in a desktop browser from static
files — no network, no build step. Build structures from beams, planks, wheels,
springs, rockets and anchors, then run the simulation and watch them hold,
roll, fly, or snap apart.

## Play

Serve `game/` with any static server (for example `python3 -m http.server`
inside `game/`) and open `index.html` in desktop Chrome.

- **Build** with the mouse: drag beams, planks and springs between two points
  (endpoints weld to nearby joints), click to place wheels, wrecker balls,
  rockets and anchors. Drag while placing a rocket to aim its thrust.
- **Keys:** 1–7 pick a part, 8 is the eraser, Space runs/pauses the simulation,
  R resets the level, C clears your build, M toggles sound.
- **Challenges:** *Bridge the Gap* — span the chasm so the motor cart rolls to
  the flag; *Topple the Tower* — knock eight crates off the platform any way
  you like; *Free Build* — no goal, no clock, just scrap and gravity.
- Every part costs scrap from the level budget; finishing under budget earns
  more stars. Beams snap when overstretched, so a bridge that looks fine can
  still fail loudly under the cart.

## How it works

The simulation is a small verlet engine written for this game
(`game/src/physics.js`): particles joined by distance constraints, with
ground, beam and crate collision, motor wheels, rocket thrust and breakable
joints. Parts (`game/src/parts.js`), levels and goals (`game/src/levels.js`),
rendering (`game/src/render.js`), input and the toolbar (`game/src/input.js`)
and synthesised sound effects (`game/src/audio.js`) are separate modules;
`game/src/main.js` wires them together and runs the loop. The scripted
screenshot scenes (`game/src/shots.js`) build their scenes with the same part
factories the player uses and play them forward with the real simulation.

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Entry for the [best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
bounty on [make.fun](https://make.fun). License: MIT — see `LICENSE`.
