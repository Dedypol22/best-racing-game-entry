// race.js — the SLIPSTREAM SURGE race state machine: grid, start lights
// (with a false-start hold), sector gates that make the finish line mean
// something (a lap counts only after every gate in order), live positions
// and gaps, lap/sector times, finish order, championship points, and the
// time-trial ghost. Physics moves cars; this file decides what it means.
import { STEP, LIGHT_INTERVAL, FALSE_START_HOLD, CHAMP_POINTS, SECTOR_COUNT, PHOTO_FINISH_MARGIN, TOAST_DRAFT_HINT, TOAST_BRAKE_HINT, TOAST_PIT_HINT } from './config.js';
import { makeRng, rngRange, shuffleSeeded, clamp } from './random.js';
import { gridSlot, sectorGateS, nearestOnTrack } from './tracks.js';
import { CARS, DRIVER_NAMES } from './cars.js';
import { makeCarState, stepCarPhysics, resolveCarCollisions } from './physics.js';
import { aiInput } from './ai.js';
import { createWeather, sprayIntensity } from './weather.js';
import { recordSectorSplit } from './sectors.js';

export function createChampionship() {
  const standings = {};
  for (const name of DRIVER_NAMES) standings[name] = 0;
  return { round: 0, standings, history: [] }; // round = rounds completed
}

export function championshipStandings(champ) {
  return Object.entries(champ.standings)
    .map(([name, points]) => ({ name, points }))
    .sort((a, b) => b.points - a.points);
}

export function createRace(opts) {
  const { track, mode, playerCarIdx, seed } = opts;
  const rng = makeRng(seed);
  const race = {
    track, mode, seed, rng,
    phase: 'lights', time: 0, stepCount: 0,
    lightsLit: 0, lightTimer: 0, greenHold: rngRange(rng, 0.4, 1.4),
    falseStart: false, lapsTotal: mode.laps,
    cars: [], player: null, finishOrder: [],
    skids: [], particles: [], audioCues: [],
    banner: null, popup: null, finishDelay: 0,
    ghost: { recording: [], best: null, bestTime: null, lapT: 0 },
    results: null, champ: opts.champ || null, shake: 0,
    weather: createWeather(track),
    toast: null, toastStage: 0, posChange: null, pitHintShown: false,
    photoFinish: null,
  };
  const playerDef = CARS[playerCarIdx];
  const aiDefs = shuffleSeeded(rng, CARS.filter((c) => c.id !== playerDef.id));
  const field = mode.rivals > 0 ? [playerDef, ...aiDefs.slice(0, mode.rivals)] : [playerDef];
  const playerSlot = mode.rivals > 0 ? 4 : 0; // player starts P5: a pack to fight through
  const slots = [];
  let aiCursor = 0;
  for (let slot = 0; slot < field.length; slot++) {
    if (slot === playerSlot) slots.push({ def: playerDef, isPlayer: true });
    else slots.push({ def: aiDefs[aiCursor++], isPlayer: false });
  }
  slots.forEach((entry, slot) => {
    const name = entry.isPlayer ? DRIVER_NAMES[0] : DRIVER_NAMES[1 + (slot > playerSlot ? slot - 1 : slot) % 7];
    const car = makeCarState(entry.def, name, entry.isPlayer);
    const g = gridSlot(track, slot);
    car.x = g.x; car.y = g.y; car.angle = g.angle;
    car.near = nearestOnTrack(track, car.x, car.y, -1);
    car.prevS = car.near.s;
    car.totalProgress = -(track.length - g.s);
    car.skill = entry.isPlayer ? 1 : rngRange(rng, 0.93, 1.015);
    car.lineOffset = entry.isPlayer ? 0 : rngRange(rng, -16, 16);
    car.aggression = entry.isPlayer ? 0.5 : rngRange(rng, 0.25, 0.95);
    // Rival style tags shown in the position tower: AGG lunges, DEF
    // guards the inside, SMOOTH is quick and clean. The brake trait
    // rides beside it: LATE brakers dive deep and cook their brakes,
    // EARLY brakers hit the green window and boost out.
    car.styleTag = entry.isPlayer ? 'YOU' : car.aggression > 0.68 ? 'AGG' : car.aggression < 0.42 ? 'DEF' : 'SMOOTH';
    car.brakeTag = entry.isPlayer ? 'EARLY' : (rng() < 0.5 ? 'LATE' : 'EARLY');
    car.launchDelay = entry.isPlayer ? 0 : rngRange(rng, 0.04, 0.34);
    car.gridSlot = slot;
    race.cars.push(car);
    if (entry.isPlayer) race.player = car;
  });
  updatePositions(race);
  return race;
}

function setBanner(race, text, sub, secs) {
  race.banner = { text, sub: sub || '', until: race.time + secs };
}
function setPopup(race, text, secs) {
  race.popup = { text, until: race.time + secs };
}

export function updateRace(race, playerInput, dt) {
  race.stepCount++;
  race.audioCues.length = 0;
  if (race.shake > 0) race.shake = Math.max(0, race.shake - dt);

  if (race.phase === 'lights') {
    race.lightTimer += dt;
    if (playerInput.throttle) race.falseStart = true;
    const litTarget = Math.min(5, Math.floor(race.lightTimer / LIGHT_INTERVAL));
    if (litTarget > race.lightsLit) {
      race.lightsLit = litTarget;
      race.audioCues.push({ type: 'lightBeep' });
    }
    if (race.lightsLit >= 5 && race.lightTimer >= 5 * LIGHT_INTERVAL + race.greenHold) {
      race.phase = 'racing';
      race.time = 0;
      race.audioCues.push({ type: 'greenBeep' });
      setBanner(race, 'GO!', '', 1.1);
      if (race.falseStart) {
        race.player.holdTime = FALSE_START_HOLD;
        setPopup(race, 'FALSE START — HELD ' + FALSE_START_HOLD.toFixed(1) + 's', 2.2);
      }
      for (const car of race.cars) { car.lapStart = 0; car.holdTime = Math.max(car.holdTime, car.launchDelay || 0); }
      race.toast = { text: TOAST_DRAFT_HINT, until: 6.5 };
      race.toastStage = 1;
    }
    return;
  }

  race.time += dt;
  // Opening-hook toasts: draft hint at the start, braking hint as the
  // first hairpin approaches, pit hint once the tires first look worn.
  if (race.toastStage === 1 && race.time > 6.5) {
    race.toast = { text: TOAST_BRAKE_HINT, until: race.time + 5 };
    race.toastStage = 2;
  } else if (race.toastStage === 2 && race.time > 12) {
    race.toastStage = 3;
  }
  if (!race.pitHintShown && race.player.tires.wear > 0.55) {
    race.pitHintShown = true;
    race.toast = { text: TOAST_PIT_HINT, until: race.time + 5 };
  }
  for (const car of race.cars) {
    const input = car.isPlayer ? playerInput : aiInput(car, race);
    stepCarPhysics(car, input, race, dt);
    handleCarEvents(race, car);
    trackProgress(race, car);
    laySkidMarks(race, car);
  }
  resolveCarCollisions(race.cars);
  for (const car of race.cars) handleCarEvents(race, car, false);
  updatePositions(race);
  updateParticles(race, dt);
  recordGhost(race, dt);

  const p = race.player;
  if (p.finished && race.phase === 'racing') {
    race.finishDelay += dt;
    const allDone = race.cars.every((c) => c.finished);
    if (allDone || race.finishDelay > 14) finishRace(race);
  }
}

function handleCarEvents(race, car, spawnAmbient) {
  const evs = car.events.splice(0); // drain: post-collision calls see only new events
  for (const ev of evs) {
    if (ev.type === 'scrape') {
      spawnSparks(race, ev.x, ev.y, ev.angle);
      if (car.isPlayer) { race.shake = 0.28; race.audioCues.push({ type: 'scrape' }); }
    } else if (ev.type === 'bump') {
      spawnSparks(race, ev.x, ev.y, car.angle);
      if (car.isPlayer) race.shake = Math.max(race.shake, 0.16);
    } else if (ev.type === 'surgeStart' && car.isPlayer) {
      setPopup(race, 'SURGE!', 1.6);
      race.audioCues.push({ type: 'surge' });
    } else if (ev.type === 'driftBoost' && car.isPlayer) {
      setPopup(race, 'DRIFT BOOST', 1.4);
      race.audioCues.push({ type: 'boost' });
    } else if (ev.type === 'pitRefitDone' && car.isPlayer) {
      setPopup(race, 'FRESH TIRES — GO!', 1.8);
      race.audioCues.push({ type: 'boost' });
    } else if (ev.type === 'brakeBoost' && car.isPlayer) {
      setPopup(race, 'BRAKE BOOST', 1.5);
      race.audioCues.push({ type: 'boost' });
    } else if (ev.type === 'brakeFade' && car.isPlayer) {
      setPopup(race, 'BRAKE FADE!', 1.5);
      race.audioCues.push({ type: 'scrape' });
    }
  }
  if (spawnAmbient !== false) {
    if (car.smoking) spawnSmoke(race, car);
    if (car.surging) spawnSurgeStreaks(race, car);
    if (car.brakes && car.brakes.boostTime > 0) spawnBrakeBoostStreaks(race, car);
    if (car.dirtyAir && car.dirtyAirTarget) spawnTurbulence(race, car.dirtyAirTarget);
    if (sprayIntensity(car, race) > 0.15 && race.stepCount % 2 === 0) spawnSpray(race, car);
  }
}

function trackProgress(race, car) {
  const L = race.track.length;
  let delta = car.near.s - car.prevS;
  if (delta < -L / 2) delta += L;
  if (delta > L / 2) delta -= L;
  car.prevS = car.near.s;
  if (delta > -30) car.totalProgress += delta; // ignore teleport-sized jumps
  car.progress = car.totalProgress;

  // Sector gates in order; gate SECTOR_COUNT is the start/finish line.
  const gateS = car.nextGate >= SECTOR_COUNT ? L : sectorGateS(race.track, car.nextGate);
  const threshold = (car.lap - 1) * L + gateS;
  if (car.totalProgress >= threshold && !car.finished) {
    const sectorTime = race.time - (car.sectorStart || 0);
    car.sectorTimes[car.nextGate - 1] = sectorTime;
    car.sectorStart = race.time;
    if (car.isPlayer) recordSectorSplit(car, car.nextGate, sectorTime, race.time);
    if (car.nextGate >= SECTOR_COUNT) {
      const lapTime = race.time - car.lapStart;
      car.lastLap = lapTime;
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = race.time;
      car.lap++;
      car.nextGate = 1;
      car.sectorTimes = [];
      if (car.isPlayer) {
        race.audioCues.push({ type: 'lapBeep' });
        if (race.mode.id === 'timetrial') settleGhostLap(race, lapTime);
        else if (car.lap === race.lapsTotal) setBanner(race, 'FINAL LAP', 'One lap to go', 2.4);
        else if (car.lap <= race.lapsTotal) setPopup(race, 'LAP ' + car.lap + '/' + race.lapsTotal, 1.6);
      }
      if (race.mode.id !== 'timetrial' && car.lap > race.lapsTotal) {
        car.finished = true;
        car.finishTime = race.time;
        race.finishOrder.push(car);
        if (car.isPlayer) {
          setBanner(race, 'FINISH P' + race.finishOrder.length, 'Race complete', 4);
          spawnConfetti(race, car.x, car.y);
          race.audioCues.push({ type: 'finish' });
        }
      }
    } else {
      car.nextGate++;
    }
  }
}

function updatePositions(race) {
  const sorted = race.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((car, i) => {
    car.position = i + 1;
    const ahead = sorted[i - 1], behind = sorted[i + 1];
    car.gapAhead = ahead ? Math.abs(ahead.totalProgress - car.totalProgress) / 175 : null;
    car.gapBehind = behind ? Math.abs(car.totalProgress - behind.totalProgress) / 175 : null;
  });
  race.standings = sorted;
  // Position-change callout for the player: P4 → P3 the moment a pass lands.
  const p = race.player;
  if (race.phase === 'racing' && p.prevPosition && p.position < p.prevPosition) {
    race.posChange = { from: p.prevPosition, to: p.position, until: race.time + 2.4 };
  }
  p.prevPosition = p.position;
}

// PHOTO FINISH: the top-three margins from real finish times. A
// P1–P2 gap under PHOTO_FINISH_MARGIN earns the label; the strip
// reads "P1 2:32.358 · P2 +0.042s · P3 +0.187s".
export function computePhotoFinish(race) {
  const results = race.results || race.finishOrder;
  if (!results || results.length < 2) { race.photoFinish = null; return null; }
  const top = results.slice(0, 3);
  if (top[0].finishTime == null || top[1].finishTime == null) { race.photoFinish = null; return null; }
  const fmt = (t) => {
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + s.toFixed(3).padStart(6, '0');
  };
  const margins = top.map((car, i) => (i === 0 ? 0 : car.finishTime - top[0].finishTime));
  const isPhoto = margins[1] < PHOTO_FINISH_MARGIN;
  const parts = top.map((car, i) => (i === 0
    ? 'P1 ' + fmt(car.finishTime)
    : 'P' + (i + 1) + ' +' + margins[i].toFixed(3) + 's'));
  race.photoFinish = {
    isPhoto,
    margins,
    text: (isPhoto ? 'PHOTO FINISH — ' : 'TOP 3 — ') + parts.join(' · '),
  };
  return race.photoFinish;
}

export function finishRace(race) {
  race.phase = 'finished';
  const rest = race.cars.filter((c) => !c.finished)
    .sort((a, b) => b.totalProgress - a.totalProgress);
  race.results = [...race.finishOrder, ...rest];
  race.results.forEach((car, i) => { car.position = i + 1; });
  computePhotoFinish(race);
  if (race.champ) {
    race.results.forEach((car, i) => {
      const pts = CHAMP_POINTS[i] || 0;
      race.champ.standings[car.driverName] = (race.champ.standings[car.driverName] || 0) + pts;
      car.champPoints = pts;
    });
    race.champ.history.push(race.results.map((c) => c.driverName));
    race.champ.round++;
  }
}

// --- ghost (time trial) ------------------------------------------------------
function recordGhost(race, dt) {
  if (race.mode.id !== 'timetrial') return;
  const p = race.player;
  race.ghost.lapT = race.time - p.lapStart;
  if (race.stepCount % 3 === 0) {
    race.ghost.recording.push({ t: race.ghost.lapT, x: p.x, y: p.y, angle: p.angle });
  }
}
function settleGhostLap(race, lapTime) {
  if (!race.ghost.bestTime || lapTime < race.ghost.bestTime) {
    race.ghost.bestTime = lapTime;
    race.ghost.best = race.ghost.recording;
    setPopup(race, 'BEST LAP — GHOST SAVED', 2);
  }
  race.ghost.recording = [];
}
export function ghostAt(race, lapT) {
  const g = race.ghost.best;
  if (!g || g.length === 0) return null;
  let lo = 0, hi = g.length - 1;
  if (lapT >= g[hi].t) return g[hi];
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (g[mid].t <= lapT) lo = mid; else hi = mid - 1; }
  return g[lo];
}

// --- skid marks + particles ---------------------------------------------------
function laySkidMarks(race, car) {
  if (Math.abs(car.vl) < 26 && !car.drifting) return;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const nx = -fy, ny = fx;
  for (const side of [-1, 1]) {
    const wx = car.x - fx * 11 + nx * side * 8;
    const wy = car.y - fy * 11 + ny * side * 8;
    const key = side < 0 ? '_skidL' : '_skidR';
    if (car[key]) race.skids.push({ x1: car[key].x, y1: car[key].y, x2: wx, y2: wy });
    car[key] = { x: wx, y: wy };
  }
  if (race.skids.length > 1400) race.skids.splice(0, race.skids.length - 1400);
}
export function clearSkidAnchors(car) { car._skidL = null; car._skidR = null; }

function spawnSmoke(race, car) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  race.particles.push({
    kind: 'smoke', x: car.x - fx * 12, y: car.y - fy * 12,
    vx: -fx * 18 + (race.rng() - 0.5) * 22, vy: -fy * 18 + (race.rng() - 0.5) * 22,
    life: 0, maxLife: 0.75, size: 7 + race.rng() * 6,
  });
}
function spawnSparks(race, x, y, angle) {
  for (let i = 0; i < 10; i++) {
    const a = angle + Math.PI + (race.rng() - 0.5) * 1.6;
    const sp = 90 + race.rng() * 180;
    race.particles.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, maxLife: 0.32, size: 2 });
  }
}
function spawnSpray(race, car) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const nx = -fy, ny = fx;
  const side = race.rng() > 0.5 ? 1 : -1;
  race.particles.push({
    kind: 'spray', x: car.x - fx * 16 + nx * side * 8, y: car.y - fy * 16 + ny * side * 8,
    vx: -fx * 70 + (race.rng() - 0.5) * 40, vy: -fy * 70 + (race.rng() - 0.5) * 40,
    life: 0, maxLife: 0.5, size: 6 + race.rng() * 7,
  });
}
// Turbulence boiling off the back of the car ahead: dirty air you can
// see in a still frame.
function spawnTurbulence(race, lead) {
  const fx = Math.cos(lead.angle), fy = Math.sin(lead.angle);
  const nx = -fy, ny = fx;
  const side = race.rng() > 0.5 ? 1 : -1;
  race.particles.push({
    kind: 'turb', x: lead.x - fx * 26 + nx * side * 9, y: lead.y - fy * 26 + ny * side * 9,
    vx: -fx * 55 + nx * side * 26, vy: -fy * 55 + ny * side * 26,
    life: 0, maxLife: 0.55, size: 8 + race.rng() * 7, rot: race.rng() * 6.28,
  });
}
function spawnBrakeBoostStreaks(race, car) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const side = race.rng() > 0.5 ? 1 : -1;
  race.particles.push({
    kind: 'bstreak', x: car.x + (-fy) * side * 15, y: car.y + fx * side * 15,
    vx: -fx * 300, vy: -fy * 300, life: 0, maxLife: 0.2, size: 24, angle: car.angle,
  });
}
function spawnSurgeStreaks(race, car) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const side = race.rng() > 0.5 ? 1 : -1;
  race.particles.push({
    kind: 'streak', x: car.x + (-fy) * side * 16, y: car.y + fx * side * 16,
    vx: -fx * 320, vy: -fy * 320, life: 0, maxLife: 0.22, size: 26, angle: car.angle,
  });
}
export function spawnConfetti(race, x, y) {
  const colors = ['#ff7a1a', '#2f7fe0', '#37c978', '#f5d90a', '#e2547a', '#22d3ee'];
  for (let i = 0; i < 90; i++) {
    const a = race.rng() * Math.PI * 2, sp = 40 + race.rng() * 190;
    race.particles.push({
      kind: 'confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0, maxLife: 1.6 + race.rng(), size: 4 + race.rng() * 4,
      color: colors[i % colors.length], rot: race.rng() * 6.28, vr: (race.rng() - 0.5) * 9,
    });
  }
}
function updateParticles(race, dt) {
  const ps = race.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.life += dt;
    if (p.life >= p.maxLife) { ps.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'confetti') { p.vy += 130 * dt; p.rot += p.vr * dt; p.vx *= 0.99; }
    if (p.kind === 'smoke') { p.size += 26 * dt; p.vx *= 0.96; p.vy *= 0.96; }
    if (p.kind === 'turb') { p.size += 20 * dt; p.rot += 7 * dt; p.vx *= 0.97; p.vy *= 0.97; }
  }
  if (ps.length > 700) ps.splice(0, ps.length - 700);
}

export { STEP };
