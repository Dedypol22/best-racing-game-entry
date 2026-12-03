// weather.js — rain racing for SLIPSTREAM SURGE. The Harbor Loop runs
// wet: rain streaks cross the camera, tires throw spray, the road
// shines, and grip drops for everyone, so braking points move earlier
// and drifts break loose sooner. Weather is a property of the circuit,
// chosen once per race, so screenshot scenes stay deterministic.
import { clamp } from './random.js';

export const RAIN_GRIP_MULT = 0.82;      // lateral grip kept in the rain
export const RAIN_BRAKE_MULT = 0.88;     // braking power kept in the rain
export const RAIN_SPRAY_MIN_SPEED = 90;  // spray starts above this speed

export function createWeather(track) {
  const raining = track.weather === 'rain';
  return {
    kind: raining ? 'rain' : 'dry',
    raining,
    gripMult: raining ? RAIN_GRIP_MULT : 1,
    brakeMult: raining ? RAIN_BRAKE_MULT : 1,
    label: raining ? 'RAIN · LOW GRIP' : 'DRY',
  };
}

export function weatherGripFactor(race) {
  return race.weather ? race.weather.gripMult : 1;
}

// Deterministic rain streaks for one frame: positions derive from the
// race clock and a fixed per-streak seed, never from Math.random, so a
// staged screenshot reproduces exactly. Streaks fall diagonally across
// the world view; `view` is the world-space rectangle on screen.
export function rainStreaksForView(race, view) {
  if (!race.weather || !race.weather.raining) return [];
  const streaks = [];
  const w = view.x1 - view.x0, h = view.y1 - view.y0;
  const fall = (race.time * 620) % 97;
  for (let i = 0; i < 110; i++) {
    const seedA = ((i * 2654435761) >>> 0) / 4294967296;
    const seedB = ((i * 2246822519 + 3266489917) >>> 0) / 4294967296;
    const x = view.x0 + ((seedA * w + fall * 0.35) % w);
    const y = view.y0 + ((seedB * h + fall) % h);
    streaks.push({ x, y, len: 16 + seedA * 14 });
  }
  return streaks;
}

// Wet-road sheen strength for the renderer (0 dry, 1 soaked).
export function roadSheen(race) {
  return race.weather && race.weather.raining ? 1 : 0;
}

// Spray intensity behind a car: faster and wetter means a bigger rooster tail.
export function sprayIntensity(car, race) {
  if (!race.weather || !race.weather.raining) return 0;
  return clamp((car.speed - RAIN_SPRAY_MIN_SPEED) / 160, 0, 1);
}
