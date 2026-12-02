[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Dedypol22/best-racing-game-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Dedypol22/best-racing-game-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# SLIPSTREAM SURGE — 8 cars, 6 tracks, 3 modes

A top-down grand-prix racer built around one named mechanic: **SLIPSTREAM SURGE**.
Tuck into the draft cone behind a rival and the SURGE meter charges; spend a full
meter for a burst of top speed and acceleration, wind streaks flying. Around that
core sit a full racing game: eight distinct cars, six circuits, three modes,
braking zones that reward braking early, drifts that pay a boost, and a field of
seven AI rivals that stays close all race.

## How to run

```sh
node serve.ts            # play at http://localhost:8080/
MAKEFUN_OUTPUT_DIR=out node main.ts   # build the make.fun hand-in (game/ + screenshots/ + dossier.json)
```

Desktop Chrome, static files, no network, no libraries. Everything is drawn with
canvas shapes; the engine sound is a WebAudio oscillator whose pitch follows speed.

## Controls

| Input | Action |
| --- | --- |
| W / ↑ (or hold mouse) | Accelerate |
| S / ↓ / Shift | Brake — with steering at speed, this drifts |
| A D / ← → | Steer |
| Space | Spend a full SLIPSTREAM SURGE meter |
| R | Reset car to the track |
| P | Pause |
| M | Mute |
| Esc | Back / title |
| Mouse | Menus and buttons |

## The systems

- **Slipstream Surge** — drafting inside a cone behind a rival (close, aligned,
  at speed) fills the meter shown bottom-left; at 100% press Space for +24% top
  speed and +85% acceleration for 2.4 s. The HUD calls out `DRAFTING…` and
  `SURGE!`, and wind streaks stream between the two cars.
- **Drift boost** — brake + steer above 110 units/s breaks traction: smoke,
  persistent skid marks, a rotated slide. Exit cleanly and the car earns a
  1.1 s DRIFT BOOST. Scrape a wall mid-drift and the boost is gone.
- **Braking zones** — red/white kerbs mark the bends and 150/75 braking boards
  stand before every hairpin. Steering demand past the lateral grip cap
  understeers wide, so braking early genuinely wins time.
- **Surfaces** — grass and gravel cap top speed hard (the Dune Pickup suffers
  less); barriers scrape with sparks, a speed cut and a screen shake.
- **Sector gates** — a lap counts only after passing all four sector gates in
  order, so the checkered line means something; sector splits show in the HUD.
- **Start lights** — five reds, a random hold, then green. Jump the lights and
  your car is held 1.6 s while the field leaves.
- **AI field** — seven rivals follow racing lines with per-driver offsets,
  brake by corner curvature, step aside to overtake, drift hairpins, spend
  their own surge on straights, and rubber-band mildly (capped ±6%) so the
  pack stays close.
- **Championship points** — six rounds, one per track, points 10-6-4-3-2-1,
  with a standings table between rounds.
- **Ghost time trial** — solo laps against a replay of your best lap, with
  lap and sector times.
- **Deterministic sim** — fixed 60 Hz steps and a seeded RNG (`?seed=`), so
  races and the four `?shot=` scenes reproduce exactly.

## Cars (8)

Vortex Wedge (top-speed dart), Harbor Coupe (balanced), Sakura Roadster
(drift-happy), Dune Pickup (off-road tough), Metro Hatch (nimble), Neon
Prototype (downforce), Summit Classic (long slides), Pocket Kart (quickest
launch). Each is a distinct drawn silhouette with its own top speed,
acceleration, grip and drift factor; pick yours, the AI races the other seven.

## Tracks (6)

Harbor Loop, Sakura Switchbacks, Dune Spiral, Canyon Hairpins, Neon
Figure-Eight (a true crossover), Summit Climb — each with kerbs, a start
gantry with checkered line and start lights, braking boards, and themed
scenery, all readable at a glance in the minimap.

## Modes (3)

Grand Prix (3 laps vs 7 AI), Championship (6 rounds, points), Time Trial
(solo, best-lap ghost).

## File map

| File | Job |
| --- | --- |
| `main.ts` | Hand-in program: copies `game/` + `screenshots/`, writes `dossier.json` |
| `serve.ts` | Tiny static server for local play |
| `game/index.html` | Page shell: canvas, live status region, module script |
| `game/src/config.js` | Every tuning number: surge/drift constants, race rules |
| `game/src/random.js` | Seeded RNG (mulberry32) and formatting helpers |
| `game/src/tracks.js` | Six circuits: centerlines, kerbs, braking boards, scenery |
| `game/src/cars.js` | Eight cars: stats and drawn silhouettes |
| `game/src/physics.js` | `stepCarPhysics`, `computeSlipstream`, drift, scrapes |
| `game/src/ai.js` | Rival drivers: racing lines, corner braking, rubber-banding |
| `game/src/race.js` | Race state machine: lights, laps, sectors, points, ghost |
| `game/src/render.js` | World drawing: road, gantry, cars, particles, camera |
| `game/src/hud.js` | HUD panels, minimap, menus, results, standings |
| `game/src/input.js` | Keyboard + mouse state |
| `game/src/audio.js` | Procedural WebAudio engine and cues |
| `game/src/shots.js` | Deterministic `?shot=` scenes from the real sim |
| `game/src/main.js` | Boot, screens, fixed-step loop, `window.__race` hook |
| `vendor/makefun-game.ts` | make.fun dossier library (copied unmodified) |
