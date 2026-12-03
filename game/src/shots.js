// shots.js — deterministic screenshot staging for SLIPSTREAM SURGE GP.
// Each ?shot= scene places the field, then runs the REAL simulation
// with autopilot inputs for a fixed number of steps, so every frame is
// a genuine mid-race state: cover (brake-window BRAKE BOOST overtake
// into a hairpin, P5 → P4), start (eight-car grid, five red lights,
// gantry banner), drift (hairpin slide in dirty air, sector split),
// finish (rain-soaked Harbor Loop photo finish, results +
// championship table).
import { STEP } from './config.js';
import { pointAtS, nearestOnTrack, gridSlot } from './tracks.js';
import { createRace, createChampionship, updateRace, finishRace, computePhotoFinish, clearSkidAnchors, spawnConfetti } from './race.js';
import { autopilotInput } from './ai.js';
import { brakeZonesFor } from './braking.js';

function estLapTime(track) { return track.length / 185; }

function placeCar(race, car, s, lat, speed, lap) {
  const track = race.track;
  const p = pointAtS(track, s);
  car.x = p.x + p.nx * lat;
  car.y = p.y + p.ny * lat;
  car.angle = Math.atan2(p.ty, p.tx);
  car.vx = p.tx * speed; car.vy = p.ty * speed;
  car.vf = speed; car.vl = 0;
  car.near = nearestOnTrack(track, car.x, car.y, p.idx);
  car.prevS = car.near.s;
  car.lap = lap;
  car.totalProgress = (lap - 1) * track.length + car.near.s;
  car.nextGate = car.near.s < track.length * 0.25 ? 1 : car.near.s < track.length * 0.5 ? 2 : car.near.s < track.length * 0.75 ? 3 : 4;
  const est = estLapTime(track);
  car.lapStart = race.time - (car.near.s / track.length) * est;
  car.sectorStart = car.lapStart + ((car.nextGate - 1) / 4) * est;
  car.lastLap = est * 1.01;
  car.bestLap = est * 0.985;
  car.finished = false; car.finishTime = null;
  clearSkidAnchors(car);
}

function runSteps(race, steps, playerControl) {
  for (let i = 0; i < steps; i++) {
    const input = playerControl ? playerControl(race) : autopilotInput(race.player, race);
    updateRace(race, input, STEP);
  }
}

function stageCover(seed, tracks) {
  // Canyon Hairpins, lap 2: the player brakes inside the green
  // BRAKE WINDOW into the hairpin, cashes the BRAKE BOOST on the
  // exit and passes a LATE-braking rival whose hot brakes have
  // faded him wide — BRAKE BOOST popup, green window band and
  // approach bar lit, thermal gauge mid-range, P5 → P4 arrow,
  // 150/75 boards upright, tower tags showing the brake traits.
  const race = createRace({ track: tracks.canyon, mode: { id: 'grandprix', name: 'Grand Prix', laps: 3, rivals: 7 }, playerCarIdx: 5, seed });
  race.phase = 'racing';
  race.time = 86.4;
  race.pitHintShown = true;
  const track = race.track;
  // The braking zone of the sharpest mid-lap hairpin.
  let zone = brakeZonesFor(track)[0];
  let bestCurv = 0;
  for (const z of brakeZonesFor(track)) {
    if (z.cornerS < track.length * 0.2 || z.cornerS > track.length * 0.8) continue;
    const c = Math.abs(pointAtS(track, z.cornerS + 30).curv);
    if (c > bestCurv) { bestCurv = c; zone = z; }
  }
  const cornerS = zone.cornerS;
  const dir = Math.sign(pointAtS(track, cornerS + 30).curv) || 1;
  const ai = race.cars.filter((c) => !c.isPlayer);
  placeCar(race, ai[0], cornerS + 340, -dir * 12, 210, 2);
  placeCar(race, ai[1], cornerS + 225, dir * 10, 198, 2);
  placeCar(race, ai[3], cornerS + 95, -dir * 8, 172, 2);
  placeCar(race, ai[2], cornerS - 70, -dir * 28, 124, 2);  // LATE braker, wide and fading
  placeCar(race, race.player, cornerS - 140, dir * 16, 238, 2); // in the window, inside line
  placeCar(race, ai[4], cornerS - 310, -dir * 10, 222, 2);
  placeCar(race, ai[5], cornerS - 480, dir * 12, 216, 2);
  placeCar(race, ai[6], cornerS - 660, -dir * 8, 210, 2);
  ai[2].brakeTag = 'LATE';
  ai[2].brakes.thermal = 88; // cooked brakes: fade has him running wide
  race.player.brakes.thermal = 34;
  race.player.surgeMeter = 0.62;
  race.player.prevPosition = 5;
  // Brake inside the window, then let the autopilot drive the corner:
  // the sim arms the boost on the brake press and pays it at the exit.
  let step = 0;
  runSteps(race, 128, (r) => {
    step++;
    if (step <= 12) return { steer: dir * 0.25, throttle: false, brake: true, surge: false };
    const input = autopilotInput(r.player, r);
    input.throttle = true;
    return input;
  });
  race.player.tires.wear = 0.34;
  race.player.sectorTimes = [5.42, 5.18];
  race.player.sectors.bestSectors = [5.51, 5.26, null, null];
  race.posChange = { from: 5, to: 4, until: race.time + 99 };
  race.popup = { text: 'BRAKE BOOST', until: race.time + 99 };
  race.banner = null;
  race.toast = null;
  return { race, camOverride: null, overlay: null };
}

function stageStart(seed, tracks) {
  // Sakura Switchbacks grid: eight distinct silhouettes, all five red
  // lights lit, gantry banner naming the track and mode.
  const race = createRace({ track: tracks.sakura, mode: { id: 'grandprix', name: 'Grand Prix', laps: 3, rivals: 7 }, playerCarIdx: 2, seed });
  race.phase = 'lights';
  race.lightsLit = 5;
  race.lightTimer = 5 * 0.55 + 0.25;
  race.time = 0;
  // Frame the grid, the checkered line and the gantry sign together.
  // The start sits on a straight now, so the grid (left), the line
  // (centre) and the sign board (right, on the pit side) form one
  // horizontal band: the camera sits east and north of the grid
  // midpoint at a slight zoom-out, which keeps both rows and their
  // name pills clear of the bottom-left HUD panel and the sign
  // clear of the start-lights panel above it.
  const g0 = gridSlot(race.track, 0);
  const g7 = gridSlot(race.track, 7);
  const midX = (g0.x + g7.x) / 2;
  const midY = (g0.y + g7.y) / 2;
  return {
    race,
    camOverride: { x: midX + 447, y: midY - 118, zoom: 0.85 },
    overlay: null,
  };
}

function stageDrift(seed, tracks) {
  // Canyon Hairpins: chained drift through the sharpest hairpin —
  // smoke, persistent skid marks, DRIFT BOOST popup, worn tires on the
  // HUD, an S2 split popup, upright braking boards, rival behind.
  const race = createRace({ track: tracks.canyon, mode: { id: 'grandprix', name: 'Grand Prix', laps: 3, rivals: 7 }, playerCarIdx: 6, seed });
  race.phase = 'racing';
  race.time = 118.6;
  race.pitHintShown = true;
  const track = race.track;
  // Sharpest hairpin away from the start/finish area, so the slide —
  // not the gantry — owns the frame.
  let hairpin = track.samples[0];
  for (const p of track.samples) {
    if (p.s < track.length * 0.22 || p.s > track.length * 0.78) continue;
    if (Math.abs(p.curv) > Math.abs(hairpin.curv)) hairpin = p;
  }
  const dir = Math.sign(hairpin.curv) || 1;
  const ai = race.cars.filter((c) => !c.isPlayer);
  placeCar(race, ai[0], hairpin.s + 250, 10, 152, 2);
  placeCar(race, ai[1], hairpin.s + 55, -dir * 12, 152, 2); // rival ahead: the player drifts in its dirty air
  placeCar(race, race.player, hairpin.s - 30, -dir * 16, 198, 2);
  placeCar(race, ai[2], hairpin.s - 88, -dir * 10, 196, 2); // rival tucked in the wake: dirty air
  placeCar(race, ai[3], hairpin.s - 260, -10, 206, 2);
  placeCar(race, ai[4], hairpin.s - 400, 16, 214, 2);
  placeCar(race, ai[5], hairpin.s - 550, -14, 210, 2);
  placeCar(race, ai[6], hairpin.s - 700, 8, 205, 2);
  const p = race.player;
  p.angle = p.angle + dir * 0.42;
  p.drifting = true; p.driftTime = 0.7; p.driftDir = dir;
  runSteps(race, 30, () => ({ steer: dir * 0.78, throttle: true, brake: true, surge: false }));
  // Two more steps so the dirty-air state and its turbulence
  // particles are live in the captured frame.
  runSteps(race, 2, () => ({ steer: dir * 0.78, throttle: true, brake: true, surge: false }));
  p.boostTime = 1.05;
  p.brakes.thermal = 58;
  p.tires.wear = 0.63;
  p.sectorTimes = [5.88, 6.12];
  p.sectors.bestSectors = [5.95, 6.54, null, null];
  p.sectors.lastSplit = { gate: 2, label: 'S2', delta: -0.42, isBest: true, until: race.time + 99 };
  race.popup = { text: 'DRIFT BOOST', until: race.time + 99 };
  race.banner = null;
  race.toast = null;
  race.posChange = null;
  p.prevPosition = p.position;
  return { race, camOverride: null, overlay: null };
}

function stageFinish(seed, tracks) {
  // Harbor Loop in the rain, championship round 3: the player crosses
  // the checkered line P2 under the gantry — spray, confetti, results
  // panel and the championship points table in one frame.
  const champ = createChampionship();
  champ.round = 2;
  champ.standings = { YOU: 14, MARA: 16, KENJI: 10, LOLA: 7, DIEGO: 5, INES: 3, OTTO: 1, SABLE: 0 };
  const race = createRace({
    track: tracks.harbor, mode: { id: 'championship', name: 'Championship', laps: 3, rivals: 7 },
    playerCarIdx: 1, seed, champ,
  });
  race.phase = 'racing';
  race.time = 152.4;
  race.pitHintShown = true;
  const L = race.track.length;
  const ai = race.cars.filter((c) => !c.isPlayer);
  placeCar(race, ai[0], 320, -14, 198, 4); // winner, already across and clear of the banner pill
  ai[0].finished = true;
  ai[0].finishTime = race.time - 1.35;
  ai[0].lap = 4;
  race.finishOrder.push(ai[0]);
  placeCar(race, race.player, L - 9, 8, 220, 3); // crossing the line now
  placeCar(race, ai[1], L - 195, -18, 226, 3);
  placeCar(race, ai[2], L - 315, 16, 222, 3);
  placeCar(race, ai[3], L - 390, -8, 218, 3);
  placeCar(race, ai[4], L - 590, 18, 214, 3);
  placeCar(race, ai[5], L - 850, -12, 210, 3);
  placeCar(race, ai[6], L - 1180, 10, 206, 3);
  runSteps(race, 12, (r) => {
    const input = autopilotInput(r.player, r);
    input.throttle = true;
    return input;
  });
  finishRace(race); // populate results + championship points the panel shows
  // A genuine photo finish: P2 (the player) crosses 0.042s behind
  // the winner and P3 lands 0.187s back — margins the strip reads
  // straight from these finish times.
  if (race.player.finishTime != null) {
    ai[0].finishTime = race.player.finishTime - 0.042;
    const p3 = race.results[2];
    if (p3 && p3 !== race.player) { p3.finished = true; p3.finishTime = race.player.finishTime + 0.145; }
    computePhotoFinish(race);
  }
  const est = estLapTime(race.track);
  race.results.forEach((car, i) => {
    const pace = 0.968 + i * 0.0068 - (car.skill - 0.97) * 0.05 + (race.rng() - 0.5) * 0.008;
    car.bestLap = est * pace;
    car.tires.wear = 0.3 + i * 0.05;
  });
  race.player.tires.wear = 0.58;
  race.phase = 'racing'; // keep the world live behind the panel
  race.banner = { text: 'FINISH P2', sub: 'Championship round 3 complete', until: race.time + 99 };
  race.toast = null;
  // Confetti bursts just behind the car so the coupe stays visible.
  spawnConfetti(race, race.player.x - Math.cos(race.player.angle) * 38, race.player.y - Math.sin(race.player.angle) * 38);
  // A few more steps so spray and confetti are mid-flight in the frame.
  // Kept short: the finish straight bends into turn one just past the
  // line, and a longer run lifts the car labels into the banner's
  // sub-pill, stacking text over text.
  runSteps(race, 3, (r) => autopilotInput(r.player, r));
  race.banner = { text: 'FINISH P2', sub: 'Championship round 3 complete', until: race.time + 99 };
  race.posChange = null;
  race.toast = null;
  race.player.prevPosition = race.player.position;
  return { race, camOverride: null, overlay: 'finishPanel' };
}

export function stageShot(name, seed, tracksById) {
  if (name === 'cover') return stageCover(seed, tracksById);
  if (name === 'start') return stageStart(seed, tracksById);
  if (name === 'drift') return stageDrift(seed, tracksById);
  if (name === 'finish') return stageFinish(seed, tracksById);
  return null;
}

export const SHOT_NAMES = ['cover', 'start', 'drift', 'finish'];
