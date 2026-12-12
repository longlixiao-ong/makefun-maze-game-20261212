# Starlight Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/longlixiao-ong/makefun-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/longlixiao-ong/makefun-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Built for [make.fun's "Make the best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200) ($100 in USDC).

Eight mazes. One lantern. Every door needs its golden key.

You are the lantern keeper, relighting eight darkened realms one maze at a
time. In every realm a golden key is hidden somewhere in the labyrinth and
the star door stays locked until you hold it. Gems reward detours into dead
ends, ghostly sentinels patrol the corridors and cost you a heart on
contact, and the deeper realms dim your lantern to a small pool of light —
the minimap remembers where you have been.

A complete, self-contained browser game: plain HTML, CSS and ES modules on a
single canvas. No libraries, no images, no fonts, no sound files, no network
requests. Every visual is drawn with canvas paths and gradients; every sound
is synthesized with WebAudio.

## How to play

- **Goal:** find the golden **KEY**, then reach the **star EXIT** door.
- **Move:** WASD or arrow keys. On touch screens, swipe or use the
  on-screen direction pad.
- **Pause:** P or Esc. **Restart level:** R. **Mute:** M.
- **Gems** are worth 100 points, more when grabbed in quick succession.
  The key is worth 250. Clearing a level pays 500, beating par time pays
  10 per second saved, and finishing untouched pays a 300 bonus.
- **Sentinels** wander their territory and chase when you come close
  (red ring, warning chime). One touch costs a heart and sends you back
  to the start pad. Lose all three hearts and the lantern fades.
- **Heart pickups** restore a heart, or pay 150 points at full health.

## The eight realms

| # | Realm | Maze | Generator | Sentinels | Lantern |
|---|-------|------|-----------|-----------|---------|
| 1 | Dawn Garden | 11×8 | Recursive backtracker | 0 | Daylight |
| 2 | Ember Caves | 13×9 | Randomized Prim | 1 | Daylight |
| 3 | Frozen Archive | 15×10 | Randomized Kruskal | 1 | Daylight |
| 4 | Violet Hollow | 16×11 | Recursive backtracker | 2 | Dim |
| 5 | Sunken Reef | 18×12 | Randomized Prim | 2 | Dim |
| 6 | Clockwork Vault | 19×12 | Randomized Kruskal | 3 | Dimmer |
| 7 | Crimson Thicket | 21×13 | Recursive backtracker | 3 | Dimmer |
| 8 | The Star Chamber | 23×14 | Randomized Prim | 4 | Dimmest |

Each maze is generated from a seed, braided with a few extra loops so a
sentinel can always be dodged, and dressed in its own palette. The door is
placed at the farthest cell from the start; the key hides in a distant dead
end; gems favour dead ends; sentinels patrol by breadth-first pathfinding
and switch to a chase when the keeper is near.

## Run it

Serve the `game/` folder with any static file server and open it in a
desktop or mobile browser, for example:

```sh
npx serve game        # or: python3 -m http.server -d game
```

Add `?seed=12345` to the URL for a different set of mazes.

## Source layout

- `game/index.html` — the page shell (canvas + status line).
- `game/src/main.js` — game state, input, movement, sentinel AI, loop.
- `game/src/maze.js` — three maze generators, braiding, BFS distances/paths.
- `game/src/levels.js` — the eight realm definitions and scoring table.
- `game/src/render.js` — all canvas drawing: maze, keeper, sentinels, HUD.
- `game/src/screens.js` — title, pause, tally, game-over and victory panels.
- `game/src/audio.js` — WebAudio-synthesized sound effects.
- `game/src/rng.js` — seeded random generator (reproducible mazes).
- `main.ts` — the entry program that packages `game/` and `screenshots/`
  with a dossier for the make.fun gate.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see `LICENSE`.
