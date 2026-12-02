// shots.js — deterministic screenshot staging for SLIPSTREAM SURGE. Each
// ?shot= scene places the field, then runs the REAL simulation with
// autopilot inputs for a fixed number of steps, so every frame is a
// genuine mid-race state: cover (lap 2 pack, drafting, gantry in frame),
// start (grid under the lights), drift (hairpin slide with smoke and
// skid marks), finish (crossing the line, confetti, results panel).
import { STEP } from './config.js';
import { pointAtS, nearestOnTrack } from './tracks.js';
import { createRace, updateRace, finishRace, clearSkidAnchors } from './race.js';
import { autopilotInput } from './ai.js';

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

function byProgress(race) {
  return race.cars.slice().sort((a, b) => b.totalProgress - a.totalProgress);
}

function stageCover(seed, tracks) {
  // Neon Figure-Eight: its opening sweeper puts a curving pack AND the
  // start gantry with its checkered line in a single frame.
  const race = createRace({ track: tracks.neon, mode: { id: 'grandprix', name: 'Grand Prix', laps: 3, rivals: 7 }, playerCarIdx: 5, seed });
  race.phase = 'racing';
  race.time = 96.4;
  const ai = race.cars.filter((c) => !c.isPlayer);
  // Five-car pack on the opening sweeper, lap 2, gantry just behind.
  placeCar(race, ai[0], 300, -18, 240, 2);
  placeCar(race, ai[1], 245, 16, 236, 2);
  placeCar(race, ai[2], 198, -6, 233, 2);
  placeCar(race, race.player, 152, 4, 231, 2); // P4, tucked in the draft
  placeCar(race, ai[3], 104, -14, 228, 2);
  placeCar(race, ai[4], 18, 12, 224, 2);
  placeCar(race, ai[5], -300, -10, 218, 1);
  placeCar(race, ai[6], -640, 10, 212, 1);
  race.player.surgeMeter = 0.3;
  runSteps(race, 58, (r) => {
    const input = autopilotInput(r.player, r);
    input.surge = false;
    // Hold station in the draft instead of completing the pass.
    if (r.player.draftTarget) {
      const d = Math.hypot(r.player.draftTarget.x - r.player.x, r.player.draftTarget.y - r.player.y);
      if (d < 44) input.throttle = false;
    }
    return input;
  });
  race.player.surgeMeter = 0.8; // the meter the draft has been filling
  race.banner = null; race.popup = null;
  return { race, camOverride: null, overlay: null };
}

function stageStart(seed, tracks) {
  const race = createRace({ track: tracks.sakura, mode: { id: 'grandprix', name: 'Grand Prix', laps: 3, rivals: 7 }, playerCarIdx: 2, seed });
  race.phase = 'lights';
  race.lightsLit = 3;
  race.lightTimer = 3 * 0.75 + 0.3;
  race.time = 0;
  const mid = pointAtS(race.track, -118);
  return { race, camOverride: { x: mid.x, y: mid.y, zoom: 0.94 }, overlay: null };
}

function stageDrift(seed, tracks) {
  const race = createRace({ track: tracks.canyon, mode: { id: 'grandprix', name: 'Grand Prix', laps: 3, rivals: 7 }, playerCarIdx: 6, seed });
  race.phase = 'racing';
  race.time = 142.7;
  const track = race.track;
  // The sharpest hairpin on the circuit.
  let hairpin = track.samples[0];
  for (const p of track.samples) if (Math.abs(p.curv) > Math.abs(hairpin.curv)) hairpin = p;
  const dir = Math.sign(hairpin.curv) || 1;
  const ai = race.cars.filter((c) => !c.isPlayer);
  placeCar(race, ai[0], hairpin.s + 210, 10, 150, 2);
  placeCar(race, ai[1], hairpin.s + 120, -14, 138, 2);
  placeCar(race, race.player, hairpin.s - 34, -dir * 18, 196, 2);
  placeCar(race, ai[2], hairpin.s - 102, 12, 188, 2); // rival close behind
  placeCar(race, ai[3], hairpin.s - 260, -10, 205, 2);
  placeCar(race, ai[4], hairpin.s - 520, 16, 215, 2);
  placeCar(race, ai[5], hairpin.s - 840, -14, 210, 2);
  placeCar(race, ai[6], hairpin.s - 1200, 8, 205, 2);
  // Enter the slide: heading rotated into the turn, velocity still travelling.
  const p = race.player;
  const tangentAngle = p.angle;
  p.angle = tangentAngle + dir * 0.42;
  p.drifting = true; p.driftTime = 0.7; p.driftDir = dir;
  runSteps(race, 30, () => ({ steer: dir * 0.78, throttle: true, brake: true, surge: false }));
  // The clean exit has just paid out: boost live, popup on screen.
  p.boostTime = 1.05;
  race.popup = { text: 'DRIFT BOOST', until: race.time + 99 };
  race.banner = null;
  return { race, camOverride: null, overlay: null };
}

function stageFinish(seed, tracks) {
  const race = createRace({ track: tracks.harbor, mode: { id: 'grandprix', name: 'Grand Prix', laps: 3, rivals: 7 }, playerCarIdx: 1, seed });
  race.phase = 'racing';
  race.time = 151.3;
  const L = race.track.length;
  const ai = race.cars.filter((c) => !c.isPlayer);
  placeCar(race, ai[0], 150, -14, 196, 4); // winner, already across
  ai[0].finished = true;
  ai[0].finishTime = race.time - 1.35;
  ai[0].lap = 4;
  race.finishOrder.push(ai[0]);
  placeCar(race, race.player, L - 9, 6, 218, 3); // crossing the line now
  placeCar(race, ai[1], L - 120, -16, 224, 3);
  placeCar(race, ai[2], L - 210, 14, 221, 3);
  placeCar(race, ai[3], L - 360, -8, 218, 3);
  placeCar(race, ai[4], L - 560, 18, 214, 3);
  placeCar(race, ai[5], L - 820, -12, 210, 3);
  placeCar(race, ai[6], L - 1150, 10, 206, 3);
  runSteps(race, 16, (r) => {
    const input = autopilotInput(r.player, r);
    input.throttle = true;
    return input;
  });
  finishRace(race); // populate the results the finish panel shows
  // Best laps from each driver's own pace: the staged field shared one
  // estimate, so spread it — leader quickest, skill nudges each car,
  // seeded jitter keeps the column reading like a real timing sheet.
  const est = estLapTime(race.track);
  race.results.forEach((car, i) => {
    const pace = 0.968 + i * 0.0068 - (car.skill - 0.97) * 0.05 + (race.rng() - 0.5) * 0.008;
    car.bestLap = est * pace;
  });
  race.phase = 'racing'; // keep the world live behind the panel
  race.banner = { text: 'FINISH P2', sub: 'Race complete', until: race.time + 99 };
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
