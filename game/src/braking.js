// braking.js — BRAKE WINDOW + brake thermal for SLIPSTREAM SURGE GP.
// Every braking zone before a corner (the same corners that carry the
// 150/75 boards) has a green window: start braking inside it and the
// corner exit pays a BRAKE BOOST. Brake too late or too hard near the
// apex and the brakes heat up; hot brakes fade, so the same pedal
// delivers less and less until a straight cools them down. The HUD
// shows the window approach bar and the thermal gauge; physics asks
// this module how much brake force the car actually has.
import {
  BRAKE_WINDOW_FAR, BRAKE_WINDOW_NEAR, BRAKE_APPROACH_RANGE,
  BRAKE_BOOST_TIME, BRAKE_HEAT_LATE_RATE, BRAKE_HEAT_WINDOW_RATE,
  BRAKE_HEAT_CRUISE_RATE, BRAKE_COOL_RATE, BRAKE_FADE_START,
  BRAKE_FADE_MAX_LOSS,
} from './config.js';
import { clamp } from './random.js';
import { curvatureAhead } from './tracks.js';

export function createBrakeState() {
  return {
    thermal: 0,          // 0..100 brake temperature
    boostTime: 0,        // seconds of BRAKE BOOST left
    inWindow: false,     // car is inside a green window right now
    distToCorner: null,  // units to the next braking-zone corner
    windowFrac: null,    // 0..1 marker position on the HUD approach bar
    armed: false,        // braked in the window; boost waits at the exit
    armedExitProgress: 0,
    hitFlash: 0,         // keeps the HUD window lit briefly after a hit
    fade: 0,             // 0..1 how much brake force fade has taken
    prevBrake: false,
    lastZoneS: -1,
  };
}

// Braking zones derive from the track's braking boards: each 150 board
// sits 170 units before its corner, so the corner is board.s + 170.
// Zones are cached on the track the first time a car asks.
export function brakeZonesFor(track) {
  if (track._brakeZones) return track._brakeZones;
  const zones = [];
  for (const b of track.brakingBoards) {
    if (b.label !== '150') continue;
    const cornerS = ((b.s + 170) % track.length + track.length) % track.length;
    zones.push({ cornerS });
  }
  zones.sort((a, b) => a.cornerS - b.cornerS);
  track._brakeZones = zones;
  return zones;
}

function wrapDist(track, from, to) {
  // Forward distance from s=from to s=to along the lap.
  let d = to - from;
  if (d < 0) d += track.length;
  return d;
}

// The next braking zone ahead of s, with its forward distance.
export function nextBrakeZone(track, s) {
  const zones = brakeZonesFor(track);
  let best = null, bestDist = 1e9;
  for (const z of zones) {
    const d = wrapDist(track, s, z.cornerS);
    if (d < bestDist) { bestDist = d; best = z; }
  }
  return best ? { zone: best, dist: bestDist } : null;
}

// Brake force multiplier after thermal fade: full force until
// BRAKE_FADE_START, then a smooth slide to (1 - BRAKE_FADE_MAX_LOSS).
export function brakeForceFactor(car) {
  const t = car.brakes ? car.brakes.thermal : 0;
  if (t <= BRAKE_FADE_START) return 1;
  const f = clamp((t - BRAKE_FADE_START) / (100 - BRAKE_FADE_START), 0, 1);
  return 1 - BRAKE_FADE_MAX_LOSS * f * f;
}

// One fixed step of the brake system. Reads the same brake input the
// player/AI produced; pushes 'brakeBoost' / 'brakeFade' events for
// popups. Must run after car.near is fresh for this step.
export function updateBraking(car, input, race, dt) {
  const b = car.brakes;
  const track = race.track;
  if (b.boostTime > 0) b.boostTime -= dt;
  if (b.hitFlash > 0) b.hitFlash -= dt;

  const next = nextBrakeZone(track, car.near.s);
  const dist = next ? next.dist : null;
  b.distToCorner = dist;
  b.windowFrac = dist == null ? null : clamp(1 - dist / BRAKE_APPROACH_RANGE, 0, 1);
  b.inWindow = dist != null && dist <= BRAKE_WINDOW_FAR && dist >= BRAKE_WINDOW_NEAR && car.vf > 85;

  const brakePressed = !!input.brake && !car.drifting;
  const brakeStarted = brakePressed && !b.prevBrake;
  const speedFrac = clamp(Math.abs(car.vf) / car.def.topSpeed, 0, 1);
  const curvNow = Math.abs(car.near.curv || 0);
  const curvAhead = curvatureAhead(track, car.near.s, 110);

  // Window hit: the brake pedal goes down inside the green window at
  // real speed. The boost is armed and paid at the corner exit.
  if (brakeStarted && b.inWindow && next && b.lastZoneS !== next.zone.cornerS) {
    b.armed = true;
    b.lastZoneS = next.zone.cornerS;
    b.hitFlash = 1.6;
    const lapBase = Math.floor(car.totalProgress / track.length) * track.length;
    let exitProgress = lapBase + next.zone.cornerS + 45;
    if (exitProgress <= car.totalProgress) exitProgress += track.length;
    b.armedExitProgress = exitProgress;
    car.events.push({ type: 'brakeWindowHit' });
  }

  // Corner exit: pay the armed boost once the car is past the apex
  // and the road has opened up again (or well past the exit point,
  // on long hairpins whose curvature lingers).
  if (b.armed && car.totalProgress >= b.armedExitProgress
    && (curvAhead < 0.005 || car.totalProgress >= b.armedExitProgress + 120)) {
    b.armed = false;
    b.boostTime = BRAKE_BOOST_TIME;
    b.hitFlash = 1.6;
    car.events.push({ type: 'brakeBoost' });
  }

  // Thermal: late/hard braking near the apex cooks the brakes,
  // braking inside the window is gentle, straights cool them down.
  if (brakePressed && car.vf > 30) {
    const late = dist != null && dist < BRAKE_WINDOW_NEAR && curvAhead > 0.002;
    const apexHard = curvNow > 0.0032 && speedFrac > 0.45;
    let rate;
    if (late || apexHard) rate = BRAKE_HEAT_LATE_RATE * (0.55 + speedFrac);
    else if (b.inWindow) rate = BRAKE_HEAT_WINDOW_RATE;
    else rate = BRAKE_HEAT_CRUISE_RATE;
    b.thermal = clamp(b.thermal + rate * dt, 0, 100);
  } else if (car.vf > 80) {
    b.thermal = clamp(b.thermal - BRAKE_COOL_RATE * dt, 0, 100);
  } else {
    b.thermal = clamp(b.thermal - BRAKE_COOL_RATE * 0.4 * dt, 0, 100);
  }

  const wasFading = b.fade > 0.12;
  b.fade = 1 - brakeForceFactor(car);
  if (!wasFading && b.fade > 0.12) car.events.push({ type: 'brakeFade' });

  b.prevBrake = brakePressed;
}

// HUD helpers: where the green segment sits on the approach bar.
export const BRAKE_WINDOW_BAR = {
  from: 1 - BRAKE_WINDOW_FAR / BRAKE_APPROACH_RANGE,
  to: 1 - BRAKE_WINDOW_NEAR / BRAKE_APPROACH_RANGE,
};
