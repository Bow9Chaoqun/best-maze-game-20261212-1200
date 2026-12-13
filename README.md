# Lantern Depths 🏮

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Bow9Chaoqun/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Bow9Chaoqun/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Five dark floors, one lantern. You are the lantern-bearer descending a
seeded underground maze: find the brass key hidden far from both the
entrance and the door, unlock the glowing EXIT, and climb out — before
your oil runs dry.

## How it plays

- **A maze you can see, a map that fills.** Your lantern lights a few
  cells around you; every stone the light touches is charted on the map
  panel, which fills in as you explore. Explored stone stays faintly
  remembered in the dark.
- **Timed and counted.** The HUD tracks total time, steps, score, coins,
  key state and lantern oil across all five floors.
- **Five floors, harder for a reason.** Each floor is larger, burns oil
  faster and hides more spike traps: the Gatehouse Cellar, Flooded
  Galleries, the Chalk Warrens, Ember Vaults and the Sunken Door.
- **Wrong turns cost — and pay.** Oil burns while you walk, spikes spill
  it, and an empty lantern loses the floor. But coins hide in dead ends,
  so a detour can be worth it if your oil holds. Oil flasks refill you.
- **Tools that change the route.** `Space` fires a compass pulse that
  traces the true route to the key (or the exit) for a breath, at a cost
  of oil and a cooldown. `C` leaves a chalk ✕ at a junction so you never
  loop the same corridor twice. Clicking any charted cell walks you
  there along the known route; the keys take over the moment you press
  them.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | move (smooth, with wall sliding) |
| Mouse click | walk to a charted cell (in the view or on the map) |
| Right click / C / Q | chalk mark |
| Space / E | compass pulse |
| P / Esc | pause |
| R | restart the floor |
| M | mute |
| Enter / button | begin, descend, retry |

## Run it

Static files only, no build step, no network requests:

```sh
node serve.ts          # then open http://localhost:8080/
```

or serve `game/` with any static server and open `game/index.html`.
Add `?seed=anything` for a different (but reproducible) descent;
`?shot=play|start|map|win` shows the deterministic showcase states the
screenshots were taken from.

## Layout

- `game/index.html`, `game/style.css` — the page shell
- `game/src/game.js` — state, rules, movement, tools, floor flow
- `game/src/maze.js` — seeded maze generation, BFS routes, loot placement
- `game/src/render.js` — canvas drawing: maze, lantern light, HUD, minimap, screens
- `game/src/levels.js` — the five floors, scoring and tool tuning
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised WebAudio sound, no audio files
- `game/src/rng.js` — seeded randomness
- `main.ts` — hand-in: copies `game/` + `screenshots/` out, writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed; see `LICENSE`.
