// tires.js — tire wear and pit refits for SLIPSTREAM SURGE. Drifting and
// off-track running chew the rubber; worn tires lose grip, so a driver
// who slides every corner eventually has to visit the pit lane beside
// the start straight, where a refit restores full grip. The HUD shows
// wear as a percentage, a bar, and four tire dots that redden as grip fades.
import { clamp } from './random.js';

export const TIRE_WEAR_DRIFT_RATE = 0.055;   // wear per second while drifting
export const TIRE_WEAR_OFFTRACK_RATE = 0.045; // wear per second off the road
export const TIRE_WEAR_ROLLING_RATE = 0.0035; // gentle wear just racing
export const TIRE_WEAR_SCRAPE_BONUS = 0.02;   // extra wear per wall scrape
export const TIRE_GRIP_LOSS_MAX = 0.34;       // grip lost at 100% wear
export const PIT_REFIT_RATE = 0.45;           // wear removed per second in the pit box
export const PIT_SPEED_LIMIT = 70;            // refit only works below this speed
export const PIT_WEAR_THRESHOLD = 0.72;       // AI pits once wear passes this

export function createTireState() {
  return { wear: 0, inPitLane: false, refitting: false, pitStops: 0 };
}

// Grip multiplier from wear: fresh rubber 1.0, fully worn 0.66.
export function tireGripFactor(car) {
  return 1 - clamp(car.tires.wear, 0, 1) * TIRE_GRIP_LOSS_MAX;
}

export function tireWearPercent(car) {
  return Math.round(clamp(car.tires.wear, 0, 1) * 100);
}

// Wear grows from what the car is actually doing this step.
export function updateTireWear(car, dt) {
  const t = car.tires;
  let rate = TIRE_WEAR_ROLLING_RATE;
  if (car.drifting) rate += TIRE_WEAR_DRIFT_RATE;
  if (car.offTrack) rate += TIRE_WEAR_OFFTRACK_RATE;
  if (car.scraping) rate += TIRE_WEAR_SCRAPE_BONUS / Math.max(dt, 0.001) * dt;
  t.wear = clamp(t.wear + rate * dt, 0, 1);
}

// The pit lane runs parallel to the start straight on the outside of the
// road. A car counts as "in the pit lane" inside that strip, and the
// refit only happens slow, in the pit boxes near the gantry.
export function updatePitRefit(car, track, dt) {
  const t = car.tires;
  const pit = track.pitLane;
  if (!pit) { t.inPitLane = false; t.refitting = false; return; }
  const s = car.near.s;
  const L = track.length;
  const sRel = s > L - 400 ? s - L : s; // negative before the line
  const inStrip = sRel >= pit.fromS && sRel <= pit.toS &&
    Math.sign(car.near.lat) === pit.side &&
    Math.abs(Math.abs(car.near.lat) - pit.lat) < 30;
  t.inPitLane = inStrip;
  const inBox = inStrip && sRel >= pit.boxFromS && sRel <= pit.boxToS;
  const wasRefitting = t.refitting;
  t.refitting = inBox && car.speed < PIT_SPEED_LIMIT && t.wear > 0.02;
  if (t.refitting) {
    t.wear = clamp(t.wear - PIT_REFIT_RATE * dt, 0, 1);
    if (!wasRefitting) t.pitStops++;
    if (t.wear <= 0.02) car.events.push({ type: 'pitRefitDone' });
  }
}

// Should this driver head for the pits? Used by the AI brain.
export function wantsPitStop(car) {
  return car.tires.wear >= PIT_WEAR_THRESHOLD;
}

// HUD color ramp: green fresh, amber mid-life, red gone.
export function tireWearColor(wear) {
  if (wear < 0.4) return '#37c978';
  if (wear < 0.7) return '#ffb347';
  return '#ff5a4e';
}
