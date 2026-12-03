// physics.js — how a SLIPSTREAM SURGE car moves. Arcade bicycle model:
// velocity split into forward/lateral parts, grip kills the lateral part,
// too much steering demand at speed understeers wide (so braking early for
// corners genuinely wins time). Drift, off-track drag, wall scrapes and
// the slipstream-surge meter all live here.
import {
  SURGE_CONE_DIST, SURGE_CONE_ANGLE, SURGE_FILL_RATE, SURGE_DRAIN_RATE,
  SURGE_TIME, SURGE_TOP_MULT, SURGE_ACCEL_MULT, SURGE_MIN_SPEED,
  DRIFT_MIN_SPEED, DRIFT_GRIP_MULT, DRIFT_TURN_MULT, DRIFT_BOOST_TIME,
  DRIFT_BOOST_ACCEL, DRIFT_MIN_TIME, OFFTRACK_DRAG, OFFTRACK_TOP_MULT,
  WALL_MARGIN, SCRAPE_SPEED_LOSS, KMH_PER_UNIT,
  BRAKE_BOOST_ACCEL, BRAKE_BOOST_TOP_MULT,
  DIRTY_AIR_DIST, DIRTY_AIR_CURV, DIRTY_AIR_GRIP_MULT, DIRTY_AIR_TURN_MULT,
} from './config.js';
import { clamp, wrapAngle } from './random.js';
import { nearestOnTrack, pointAtS, curvatureAhead } from './tracks.js';
import { createTireState, tireGripFactor, updateTireWear, updatePitRefit } from './tires.js';
import { createSectorTracker } from './sectors.js';
import { createBrakeState, updateBraking, brakeForceFactor } from './braking.js';

const LAT_ACCEL_CAP = 310;   // lateral grip limit: demand past this = understeer
const BRAKE_DECEL = 185;
const REVERSE_TOP = 42;

export function makeCarState(def, driverName, isPlayer) {
  return {
    def, driverName, isPlayer,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, vf: 0, vl: 0, speed: 0, speedKmh: 0,
    steerVis: 0, braking: false, throttle: 0,
    drifting: false, driftTime: 0, driftDir: 0, boostTime: 0, smoking: false,
    surgeMeter: 0, surgeTime: 0, drafting: false, draftTarget: null, surging: false,
    offTrack: false, scraping: false, scrapeCooldown: 0,
    near: { s: 0, lat: 0, idx: 0, curv: 0 }, topMult: 1,
    lap: 1, nextGate: 1, progress: 0, totalProgress: 0, position: 8,
    lapStart: 0, lastLap: null, bestLap: null, sectorTimes: [], finished: false,
    finishTime: null, holdTime: 0, events: [], skill: 1, lineOffset: 0, aggression: 0.5,
    tires: createTireState(), sectors: createSectorTracker(), styleTag: 'SMOOTH',
    brakes: createBrakeState(), brakeTag: 'EARLY',
    dirtyAir: false, dirtyAirTarget: null,
    prevPosition: 8,
  };
}

// Is `car` tucked into the draft cone behind a rival? Returns the rival or
// null. This is the heart of SLIPSTREAM SURGE.
export function computeSlipstream(car, rivals) {
  if (car.vf < SURGE_MIN_SPEED) return null;
  let best = null, bestDist = 1e9;
  for (const r of rivals) {
    if (r === car || r.finished) continue;
    const dx = r.x - car.x, dy = r.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 16 || dist > SURGE_CONE_DIST || dist >= bestDist) continue;
    const toRival = Math.atan2(dy, dx);
    if (Math.abs(wrapAngle(toRival - car.angle)) > SURGE_CONE_ANGLE) continue;
    if (Math.abs(wrapAngle(r.angle - car.angle)) > 0.65) continue;
    best = r; bestDist = dist;
  }
  return best;
}

export function stepCarPhysics(car, input, race, dt) {
  const def = car.def;
  const track = race.track;
  car.events.length = 0;
  car.scraping = false;
  car.smoking = false;

  // --- slipstream meter + surge spend -------------------------------------
  const draft = computeSlipstream(car, race.cars);
  car.drafting = !!draft;
  car.draftTarget = draft;
  // DIRTY AIR: the slipstream's dark side. Tucked behind a rival on a
  // straight the draft is pure gain, but follow that closely through a
  // corner and the turbulent wake steals grip — the car pushes wide
  // until it drops out of the wake or the road straightens. The wake
  // is wider than the surge cone: any rival close ahead in a corner
  // counts, even mid-drift when headings diverge.
  car.dirtyAir = false;
  car.dirtyAirTarget = null;
  {
    let wake = null, wakeDist = 1e9;
    for (const r of race.cars) {
      if (r === car || r.finished) continue;
      const dx = r.x - car.x, dy = r.y - car.y;
      const d = Math.hypot(dx, dy);
      if (d < 16 || d > DIRTY_AIR_DIST || d >= wakeDist) continue;
      if (Math.abs(wrapAngle(Math.atan2(dy, dx) - car.angle)) > 0.95) continue;
      wake = r; wakeDist = d;
    }
    const cornerDemand = Math.max(Math.abs(car.near.curv || 0), curvatureAhead(track, car.near.s, 130));
    if (wake && cornerDemand > DIRTY_AIR_CURV && car.vf > 85) {
      car.dirtyAir = true;
      car.dirtyAirTarget = wake;
    }
  }
  if (draft && car.surgeTime <= 0) {
    const d = Math.hypot(draft.x - car.x, draft.y - car.y);
    const fill = SURGE_FILL_RATE * (1.15 - d / SURGE_CONE_DIST) * (car.dirtyAir ? 0.45 : 1);
    car.surgeMeter = clamp(car.surgeMeter + fill * dt, 0, 1);
  } else if (car.surgeTime <= 0) {
    car.surgeMeter = clamp(car.surgeMeter - SURGE_DRAIN_RATE * dt, 0, 1);
  }
  if (input.surge && car.surgeMeter >= 0.999 && car.surgeTime <= 0) {
    car.surgeTime = SURGE_TIME;
    car.surgeMeter = 0;
    car.events.push({ type: 'surgeStart' });
  }
  car.surging = car.surgeTime > 0;
  if (car.surgeTime > 0) {
    car.surgeTime -= dt;
    car.surgeMeter = clamp(car.surgeTime / SURGE_TIME, 0, 1); // bar drains as the surge burns
  }
  if (car.boostTime > 0) car.boostTime -= dt;
  if (car.scrapeCooldown > 0) car.scrapeCooldown -= dt;

  // --- where are we on the road? ------------------------------------------
  car.near = nearestOnTrack(track, car.x, car.y, car.near.idx);
  car.offTrack = Math.abs(car.near.lat) > track.width / 2;

  // --- brake window + thermal ---------------------------------------------
  updateBraking(car, input, race, dt);

  // --- steering, grip, understeer ------------------------------------------
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const nx = -fy, ny = fx;
  car.vf = car.vx * fx + car.vy * fy;
  car.vl = car.vx * nx + car.vy * ny;

  const wantDrift = input.brake && Math.abs(input.steer) > 0.45 && car.vf > DRIFT_MIN_SPEED;
  if (wantDrift && !car.drifting) {
    car.drifting = true; car.driftTime = 0; car.driftDir = Math.sign(input.steer);
    car.events.push({ type: 'driftStart' });
  }
  if (car.drifting) {
    car.driftTime += dt;
    car.smoking = true;
    const exit = car.vf < 58 || (!input.brake && Math.abs(input.steer) < 0.3);
    if (exit) {
      if (car.driftTime >= DRIFT_MIN_TIME && car.vf > 72) {
        car.boostTime = DRIFT_BOOST_TIME;
        car.events.push({ type: 'driftBoost' });
      }
      car.drifting = false;
    }
  }

  // Effective grip: car setup × tire wear × weather × dirty air. Worn
  // tires, a wet road and a rival's turbulent wake all lower the cap,
  // so braking points genuinely move and following through a corner
  // pushes the car wide.
  const gripEff = def.grip * tireGripFactor(car) * (race.weather ? race.weather.gripMult : 1)
    * (car.dirtyAir ? DIRTY_AIR_GRIP_MULT : 1);
  const speedFrac = clamp(Math.abs(car.vf) / def.topSpeed, 0, 1);
  let turnRate = input.steer * 2.35 * gripEff * clamp(Math.abs(car.vf) / 55, 0, 1) * (1 - 0.32 * speedFrac)
    * (car.dirtyAir ? DIRTY_AIR_TURN_MULT : 1);
  if (car.drifting) turnRate *= DRIFT_TURN_MULT * def.driftFactor;
  if (car.vf < 0) turnRate = -turnRate;
  // Understeer: lateral demand beyond the grip cap is simply not delivered,
  // so the car runs wide — brake earlier, turn sharper.
  const demand = Math.abs(car.vf * turnRate);
  const cap = LAT_ACCEL_CAP * gripEff * (car.drifting ? 2.2 : 1);
  if (demand > cap) turnRate *= cap / demand;
  car.angle = wrapAngle(car.angle + turnRate * dt);
  car.steerVis = input.steer;

  // Grip bleeds off lateral velocity (much less while drifting).
  const gripRate = 9.5 * gripEff * (car.drifting ? DRIFT_GRIP_MULT / def.driftFactor : 1);
  car.vl *= Math.exp(-gripRate * dt);

  // --- engine, brakes, surfaces --------------------------------------------
  let topEff = def.topSpeed * car.topMult;
  if (car.surging) topEff *= SURGE_TOP_MULT;
  if (car.brakes.boostTime > 0) topEff *= BRAKE_BOOST_TOP_MULT;
  if (car.offTrack) topEff *= OFFTRACK_TOP_MULT * (def.silhouette === 'pickup' ? 1.35 : 1);
  car.throttle = input.throttle ? 1 : 0;
  car.braking = !!input.brake;
  if (car.holdTime > 0) {
    car.holdTime -= dt;
    car.vf = Math.max(0, car.vf - BRAKE_DECEL * dt);
  } else if (input.throttle) {
    const accel = def.accel * (car.surging ? SURGE_ACCEL_MULT : 1);
    car.vf += accel * clamp(1 - car.vf / topEff, 0, 1) * dt + accel * 0.12 * dt;
  }
  if (input.brake && !car.drifting) {
    // Thermal fade: overheated brakes deliver less and less force.
    car.vf -= BRAKE_DECEL * (race.weather ? race.weather.brakeMult : 1) * brakeForceFactor(car) * dt;
    if (car.vf < -REVERSE_TOP) car.vf = -REVERSE_TOP;
  }
  if (car.drifting) car.vf -= 16 * dt; // sliding scrubs speed
  if (car.boostTime > 0) car.vf += DRIFT_BOOST_ACCEL * dt;
  if (car.brakes.boostTime > 0) car.vf += BRAKE_BOOST_ACCEL * dt; // BRAKE BOOST payout
  car.vf -= car.vf * 0.1 * dt; // rolling drag
  if (car.offTrack && car.vf > topEff) car.vf -= OFFTRACK_DRAG * 60 * dt;
  if (!input.throttle && !input.brake && Math.abs(car.vf) < 4) car.vf = 0;

  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  car.vx = nfx * car.vf + (-nfy) * car.vl;
  car.vy = nfy * car.vf + nfx * car.vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.speedKmh = Math.round(car.speed * KMH_PER_UNIT);

  // --- barrier scrape --------------------------------------------------------
  car.near = nearestOnTrack(track, car.x, car.y, car.near.idx);
  let limit = track.width / 2 + WALL_MARGIN;
  // The pit lane sits outside the barrier line on its side of the start
  // straight, so the wall opens there: entry, boxes, and exit.
  if (track.pitLane) {
    const sRel = car.near.s > track.length - 400 ? car.near.s - track.length : car.near.s;
    if (Math.sign(car.near.lat) === track.pitLane.side && sRel >= track.pitLane.fromS - 30 && sRel <= track.pitLane.toS + 30) {
      limit = track.pitLane.lat + 24;
    }
  }
  if (Math.abs(car.near.lat) > limit) {
    const p = pointAtS(track, car.near.s);
    const side = Math.sign(car.near.lat);
    car.x = p.x + p.nx * side * limit;
    car.y = p.y + p.ny * side * limit;
    const outward = car.vx * p.nx * side + car.vy * p.ny * side;
    if (outward > 0) { car.vx -= p.nx * side * outward; car.vy -= p.ny * side * outward; }
    const impact = Math.abs(outward);
    if (impact > 18 && car.scrapeCooldown <= 0) {
      car.vx *= SCRAPE_SPEED_LOSS; car.vy *= SCRAPE_SPEED_LOSS;
      car.scraping = true; car.scrapeCooldown = 0.35;
      car.events.push({ type: 'scrape', x: car.x, y: car.y, angle: Math.atan2(p.ty, p.tx) });
      if (car.drifting) car.drifting = false; // a scrape kills the drift (no boost)
    }
    car.near = nearestOnTrack(track, car.x, car.y, car.near.idx);
  }
  car.offTrack = Math.abs(car.near.lat) > track.width / 2;
  // The pit strip is paved: running through it is not "off track".
  updatePitRefit(car, track, dt);
  if (car.tires.inPitLane) car.offTrack = false;
  updateTireWear(car, dt);
}

// Simple circle push-apart so cars trade paint instead of ghosting through.
export function resolveCarCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.4; a.vy += uy * rel * 0.4;
          b.vx -= ux * rel * 0.4; b.vy -= uy * rel * 0.4;
          a.events.push({ type: 'bump', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }
}

// R key: put a stranded car back on the racing surface, facing along it.
export function resetCarToTrack(car, track) {
  const p = pointAtS(track, car.near.s);
  car.x = p.x; car.y = p.y;
  car.angle = Math.atan2(p.ty, p.tx);
  car.vx = p.tx * 40; car.vy = p.ty * 40;
  car.drifting = false;
  car.brakes.armed = false;
  car.brakes.boostTime = 0;
  car.near = nearestOnTrack(track, car.x, car.y, p.idx);
}
