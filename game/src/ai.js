// ai.js — rival drivers for SLIPSTREAM SURGE. Each AI follows a racing
// line (centerline plus a per-driver offset that tucks toward the inside
// of the next corner), brakes for corners by their curvature, steps aside
// to overtake, drifts the hairpins, spends its surge on straights, and
// rubber-bands mildly so the field stays close all race.
import { RUBBER_BAND_MAX } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { pointAtS, curvatureAhead } from './tracks.js';
import { wantsPitStop } from './tires.js';

const AI_LAT_CAP = 295; // lateral accel an AI trusts its tires with

// Corner speed the road ahead allows: v = sqrt(lateral grip / curvature).
export function cornerSpeedFor(track, s, ahead, skill) {
  const curv = curvatureAhead(track, s, ahead);
  if (curv < 0.0004) return 9999;
  return Math.sqrt((AI_LAT_CAP * skill) / curv);
}

export function aiInput(car, race) {
  const track = race.track;
  const input = { steer: 0, throttle: true, brake: false, surge: false };
  if (race.phase !== 'racing' || car.finished) {
    input.throttle = false;
    if (car.finished) input.brake = car.vf > 30;
    return input;
  }

  // Rubber-banding: a capped top-speed nudge toward the player's pace.
  const player = race.player;
  const gapUnits = player.totalProgress - car.totalProgress;
  car.topMult = 1 + clamp(gapUnits / 5200, -1, 1) * RUBBER_BAND_MAX;

  // Racing line: aim ahead, offset toward the inside of the coming bend,
  // plus this driver's personal line and an overtaking step-aside.
  const lookahead = 60 + car.vf * 0.55;
  const aheadP = pointAtS(track, car.near.s + lookahead);
  let offset = car.lineOffset - Math.sign(aheadP.curv) * clamp(Math.abs(aheadP.curv) * 5200, 0, track.width * 0.3);
  let carAhead = null, aheadDist = 1e9;
  for (const r of race.cars) {
    if (r === car) continue;
    const dx = r.x - car.x, dy = r.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d < aheadDist && Math.abs(wrapAngle(Math.atan2(dy, dx) - car.angle)) < 0.5) { carAhead = r; aheadDist = d; }
  }
  if (carAhead && aheadDist < 85) {
    const side = (carAhead.near.lat > car.near.lat ? -1 : 1);
    offset += side * (26 + car.aggression * 16);
    if (aheadDist < 38 && car.vf > carAhead.vf + 6) input.throttle = false; // don't rear-end
  }
  // DEF drivers guard the inside when a rival is close behind.
  if (car.styleTag === 'DEF') {
    for (const r of race.cars) {
      if (r === car) continue;
      const behind = car.totalProgress - r.totalProgress;
      if (behind > 0 && behind < 90) {
        offset = clamp(offset + Math.sign(r.near.lat - car.near.lat) * 14, -track.width * 0.34, track.width * 0.34);
        break;
      }
    }
  }
  offset = clamp(offset, -track.width * 0.38, track.width * 0.38);
  // Pit stop: worn tires send the AI down the pit lane beside the start
  // straight, slow through the boxes, then back out on fresh rubber.
  const pit = track.pitLane;
  if (pit && wantsPitStop(car) && car.lap < race.lapsTotal) {
    const sRel = car.near.s > track.length - 500 ? car.near.s - track.length : car.near.s;
    if (sRel > -520 && sRel < pit.toS) {
      offset = pit.side * pit.lat;
      if (sRel > pit.boxFromS - 90 && car.vf > 62) { input.throttle = false; input.brake = true; }
      if (car.tires.inPitLane && car.tires.wear > 0.05 && sRel > pit.boxFromS && sRel < pit.boxToS) {
        input.throttle = false; input.brake = car.vf > 8;
      }
    }
  }
  const tx = aheadP.x + aheadP.nx * offset;
  const ty = aheadP.y + aheadP.ny * offset;
  const targetAngle = Math.atan2(ty - car.y, tx - car.x);
  input.steer = clamp(wrapAngle(targetAngle - car.angle) * 2.3, -1, 1);

  // Brake for the corner the road is about to throw at us. The brake
  // trait shapes how: EARLY brakers lift sooner and brake inside the
  // green window, collecting BRAKE BOOST on the exit; LATE brakers
  // carry speed deeper, brake harder near the apex, and pay for it in
  // brake temperature — faded brakes make them run wide.
  const lateBraker = car.brakeTag === 'LATE';
  const brakeLook = lateBraker ? 150 + car.vf * 0.45 : 300 + car.vf * 0.8;
  const vCorner = cornerSpeedFor(track, car.near.s, brakeLook, car.skill);
  let brakePoint = vCorner * (0.94 + car.aggression * 0.1);
  if (lateBraker) brakePoint *= 0.93; else brakePoint *= 1.05;
  // Faded brakes: a LATE braker with hot brakes backs off earlier —
  // the pedal simply has less to give.
  if (car.brakes && car.brakes.thermal > 65) brakePoint *= 1.08;
  if (car.vf > brakePoint + 4) {
    input.throttle = false;
    input.brake = true;
    // Aggressive drivers turn the braking into a hairpin drift.
    if (vCorner < 125 && car.aggression > 0.55 && Math.abs(input.steer) > 0.4) {
      input.brake = true; // physics converts brake+steer at speed into drift
    }
  } else if (car.vf > brakePoint - 14) {
    input.throttle = false; // lift and coast to the apex
  }

  // Spend a full surge meter when the road ahead is straight enough.
  if (car.surgeMeter >= 0.999 && curvatureAhead(track, car.near.s, 300) < 0.0016) {
    input.surge = true;
  }
  // Recover from a spin: point back at the road.
  if (car.vf < 12 && Math.abs(wrapAngle(Math.atan2(aheadP.ty, aheadP.tx) - car.angle)) > 1.6) {
    input.throttle = false; input.brake = true; input.steer = -input.steer;
  }
  return input;
}

// Autopilot used by the screenshot staging: the player car driven by the
// same AI brain, so staged frames are genuine sim states.
export function autopilotInput(car, race) {
  return aiInput(car, race);
}
