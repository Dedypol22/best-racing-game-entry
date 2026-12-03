[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Dedypol22/best-racing-game-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Dedypol22/best-racing-game-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# SLIPSTREAM SURGE GP — brake-window boost racing: 8 cars, 6 tracks, tire wear & pit refits, rain racing, drift chains, photo finishes, championship ladder, ghost time trials

A top-down grand-prix racer built around two named mechanics that fight each
other: **SLIPSTREAM SURGE** and the **BRAKE WINDOW**. Tuck into the draft cone
behind a rival and the SURGE meter charges; spend a full meter for a burst of
top speed, wind streaks flying. But every corner now has a green brake window
painted on the road between the 150 and 75 boards: brake inside it and the
corner exit pays a BRAKE BOOST — brake too late and your brakes cook until
they fade. Drafting is two-sided, too: free speed on the straights, but follow
a rival that closely through a corner and their dirty air steals your grip.
Around that core sit a full racing game: eight distinct cars, six circuits,
three modes, drifts that pay a boost, tire wear that forces pit refits, a
rain-soaked Harbor Loop, sector splits against your best, photo-finish
margins at the flag, and a field of seven AI rivals — tagged AGG·LATE,
DEF·EARLY, SMOOTH·LATE — that stays close all race.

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
| S / ↓ / Shift | Brake — in the green window for BRAKE BOOST; with steering at speed, this drifts |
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
- **Brake Window + thermal fade** — every braking zone before a corner paints
  a green window on the road between the 150 and 75 boards, mirrored by the
  HUD approach bar. Start braking inside the window and the corner exit pays a
  1.4 s BRAKE BOOST (green streaks, `BRAKE BOOST` popup). Brake late or hard
  near the apex and the brake temperature climbs on its gauge; past 55° the
  brakes fade — the same pedal delivers up to 45% less force, glowing orange
  at the wheels — until a straight cools them down. Steering demand past the
  lateral grip cap understeers wide, so the window is genuinely the fast way
  in.
- **Dirty air** — the slipstream's dark side. Follow a rival closely through a
  corner and their turbulent wake cuts your grip: the car pushes wide,
  turbulence boils off their rear wing, the HUD calls `DIRTY AIR — GRIP DOWN`,
  and even the surge meter charges at half rate. Drop out of the wake or wait
  for the straight and full grip returns.
- **Drift boost** — brake + steer above 110 units/s breaks traction: smoke,
  persistent skid marks, a rotated slide. Exit cleanly and the car earns a
  1.1 s DRIFT BOOST. Scrape a wall mid-drift and the boost is gone.
- **Surfaces** — grass and gravel cap top speed hard (the Dune Pickup suffers
  less); barriers scrape with sparks, a speed cut and a screen shake.
- **Tire wear + pit refits** — drifting, off-track running and scrapes wear the
  tires (HUD percentage, grip bar, four tire dots); worn rubber lowers the grip
  cap so braking points move. Every circuit has a pit lane beside the start
  straight with marked boxes and a PIT sign: slow in the box and a refit
  restores fresh tires. AI rivals pit on their own when their tires are gone.
- **Rain racing** — the Harbor Loop runs wet: rain streaks, tire spray, a
  shining road, and lower grip for everyone, so the same corner brakes
  earlier and drifts break loose sooner. The HUD carries a RAIN badge.
- **Sector splits** — a lap counts only after passing S1, S2, S3 and the
  finish gate in order, so the checkered line means something; each gate
  pops your split against your best sector (green faster, red slower), and
  the gates stand on the road as pylons with S1/S2/S3 boards.
- **Start lights** — five reds, a random hold, then green. Jump the lights and
  your car is held 1.6 s while the field leaves.
- **AI field** — seven rivals follow racing lines with per-driver offsets,
  brake by corner curvature, step aside to overtake, drift hairpins, spend
  their own surge on straights, pit for fresh tires, and rubber-band mildly
  (capped ±6%) so the pack stays close. The position tower tags each rival
  with a style and a brake trait — AGG·LATE lunges deep and cooks its brakes,
  DEF·EARLY guards the inside and boosts out of every window, SMOOTH·LATE is
  quick until the fade bites — and a P5 → P4 arrow pops the moment your pass
  lands.
- **Photo finishes** — the results panel carries a photo-finish strip with
  the real top-three margins (`P1 2:32.558 · P2 +0.042s · P3 +0.187s`); a
  P1–P2 gap under 0.100 s is called a PHOTO FINISH.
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

Harbor Loop (rain-soaked, low grip), Sakura Switchbacks, Dune Spiral,
Canyon Hairpins, Neon Figure-Eight (a true crossover), Summit Climb —
each with kerbs, a start gantry with checkered line and start lights,
upright braking boards, sector-gate pylons, a pit lane with refit boxes,
and themed scenery, all readable at a glance in the minimap.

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
| `game/src/physics.js` | `stepCarPhysics`, `computeSlipstream`, dirty air, drift, scrapes |
| `game/src/braking.js` | Brake window zones, BRAKE BOOST, brake thermal + fade |
| `game/src/tires.js` | Tire wear, grip loss, pit-lane refits |
| `game/src/weather.js` | Rain: grip/brake factors, streaks, spray |
| `game/src/sectors.js` | S1/S2/S3 splits against your best sector |
| `game/src/ai.js` | Rival drivers: racing lines, LATE/EARLY brake traits, pit stops, rubber-banding |
| `game/src/race.js` | Race state machine: lights, laps, sectors, points, ghost |
| `game/src/render.js` | World drawing: road, gantry, cars, particles, camera |
| `game/src/hud.js` | HUD panels, minimap, menus, results, standings |
| `game/src/input.js` | Keyboard + mouse state |
| `game/src/audio.js` | Procedural WebAudio engine and cues |
| `game/src/shots.js` | Deterministic `?shot=` scenes from the real sim |
| `game/src/main.js` | Boot, screens, fixed-step loop, `window.__race` hook |
| `vendor/makefun-game.ts` | make.fun dossier library (copied unmodified) |
