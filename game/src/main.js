// main.js — boots SLIPSTREAM SURGE and wires everything together:
// screens (title, car select, track select, race, results, championship),
// the deterministic fixed-step loop, input, rendering, HUD and audio.
// ?shot=cover|start|drift|finish stages a screenshot scene instead.
import { STEP, MODES } from './config.js';
import { TRACK_DEFS, buildTrack, pointAtS } from './tracks.js';
import { clamp, wrapAngle } from './random.js';
import { createRace, updateRace, finishRace, createChampionship } from './race.js';
import { resetCarToTrack } from './physics.js';
import { computeCamera, drawWorld } from './render.js';
import {
  drawHud, drawTitleScreen, drawCarSelect, drawTrackSelect,
  drawResultsScreen, drawChampionshipScreen, drawFinishPanel,
} from './hud.js';
import { createInput, driveInput, wasPressed, clearFrame, hitButton } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');

const TRACKS = TRACK_DEFS.map((def) => buildTrack(def, seed));
const tracksById = {};
for (const t of TRACKS) tracksById[t.id] = t;

const input = createInput(canvas);
const audio = createAudio();
window.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('keydown', () => audio.unlock());

const ui = {
  screen: 'title', selMode: 'grandprix', selCar: 1, selTrack: 0,
  buttons: [], paused: false, champ: null,
};
let race = null;
let shot = null;
if (shotName) {
  shot = stageShot(shotName, seed, tracksById);
  if (shot) race = shot.race;
}

function startRace() {
  const mode = MODES[ui.selMode];
  race = createRace({
    track: TRACKS[ui.selTrack], mode, playerCarIdx: ui.selCar, seed,
    champ: ui.selMode === 'championship' ? ui.champ : null,
  });
  ui.screen = 'race';
  ui.paused = false;
  audio.unlock();
}

function goTitle() {
  ui.screen = 'title';
  ui.champ = null;
  race = null;
  audio.stopEngine();
}

function nextChampionshipRound() {
  if (!ui.champ || ui.champ.round >= 6) { ui.screen = 'champ'; return; }
  ui.selTrack = ui.champ.round; // rounds run the six tracks in order
  startRace();
}

function handleMenuInput() {
  const hit = hitButton(input, ui.buttons);
  if (ui.screen === 'title') {
    if (wasPressed(input, 'enter')) { ui.selMode = 'grandprix'; startRace(); return; } // quick start
    if (hit && hit.startsWith('mode:')) { ui.selMode = hit.slice(5); ui.screen = 'carSelect'; }
    if (wasPressed(input, '1')) { ui.selMode = 'grandprix'; ui.screen = 'carSelect'; }
    if (wasPressed(input, '2')) { ui.selMode = 'championship'; ui.screen = 'carSelect'; }
    if (wasPressed(input, '3')) { ui.selMode = 'timetrial'; ui.screen = 'carSelect'; }
  } else if (ui.screen === 'carSelect') {
    if (hit && hit.startsWith('car:')) ui.selCar = parseInt(hit.slice(4), 10);
    if (wasPressed(input, 'arrowright') || wasPressed(input, 'd')) ui.selCar = (ui.selCar + 1) % 8;
    if (wasPressed(input, 'arrowleft') || wasPressed(input, 'a')) ui.selCar = (ui.selCar + 7) % 8;
    if (wasPressed(input, 'arrowdown') || wasPressed(input, 's')) ui.selCar = (ui.selCar + 4) % 8;
    if (wasPressed(input, 'arrowup') || wasPressed(input, 'w')) ui.selCar = (ui.selCar + 4) % 8;
    if (hit === 'back' || wasPressed(input, 'escape')) ui.screen = 'title';
    if (hit === 'toTrack' || wasPressed(input, 'enter')) {
      if (ui.selMode === 'championship') {
        ui.champ = createChampionship();
        ui.selTrack = 0;
        startRace();
      } else ui.screen = 'trackSelect';
    }
  } else if (ui.screen === 'trackSelect') {
    if (hit && hit.startsWith('track:')) ui.selTrack = parseInt(hit.slice(6), 10);
    if (wasPressed(input, 'arrowright') || wasPressed(input, 'd')) ui.selTrack = (ui.selTrack + 1) % 6;
    if (wasPressed(input, 'arrowleft') || wasPressed(input, 'a')) ui.selTrack = (ui.selTrack + 5) % 6;
    if (wasPressed(input, 'arrowdown') || wasPressed(input, 's')) ui.selTrack = (ui.selTrack + 3) % 6;
    if (wasPressed(input, 'arrowup') || wasPressed(input, 'w')) ui.selTrack = (ui.selTrack + 3) % 6;
    if (hit === 'back' || wasPressed(input, 'escape')) ui.screen = 'carSelect';
    if (hit === 'startRace' || wasPressed(input, 'enter')) startRace();
  } else if (ui.screen === 'results') {
    if (hit === 'raceAgain') startRace();
    if (hit === 'title' || wasPressed(input, 'escape')) goTitle();
    if (hit === 'champTable') ui.screen = 'champ';
    if (hit === 'nextRound' || wasPressed(input, 'enter')) nextChampionshipRound();
  } else if (ui.screen === 'champ') {
    if (hit === 'nextRound' || wasPressed(input, 'enter')) nextChampionshipRound();
    if (hit === 'title' || wasPressed(input, 'escape')) goTitle();
  }
}

function handleRaceKeys() {
  if (wasPressed(input, 'p')) ui.paused = !ui.paused;
  if (wasPressed(input, 'm')) audio.toggleMute();
  if (wasPressed(input, 'r') && race) resetCarToTrack(race.player, race.track);
  if (wasPressed(input, 'escape')) goTitle();
  if (race && race.mode.id === 'timetrial' && wasPressed(input, 'enter')) {
    race.player.finished = true;
    race.player.finishTime = race.time;
    race.finishOrder.push(race.player);
    finishRace(race);
    ui.screen = 'results';
  }
}

let acc = 0;
let lastTs = 0;
let statusTimer = 0;

function frame(ts) {
  requestAnimationFrame(frame);
  const frameDt = Math.min(0.1, lastTs ? (ts - lastTs) / 1000 : STEP);
  lastTs = ts;

  if (shot) {
    drawShot();
    clearFrame(input);
    return;
  }

  if (ui.screen === 'race' && race) {
    handleRaceKeys();
    if (!ui.paused) {
      acc += frameDt;
      let guard = 0;
      while (acc >= STEP && guard++ < 8) {
        updateRace(race, driveInput(input), STEP);
        acc -= STEP;
      }
      for (const cue of race.audioCues) audio.cue(cue.type);
      const p = race.player;
      audio.setEngine(Math.min(1, p.speed / p.def.topSpeed), p.throttle > 0, p.surging);
      if (race.phase === 'finished') {
        audio.stopEngine();
        ui.screen = 'results';
      }
    }
    statusTimer += frameDt;
    if (statusTimer > 0.5 && race) {
      statusTimer = 0;
      const p = race.player;
      statusEl.textContent = 'Lap ' + Math.min(p.lap, race.lapsTotal) + ' of ' + race.lapsTotal +
        ', position ' + p.position + ' of ' + race.cars.length + ', ' + p.speedKmh + ' km/h' +
        (p.drafting ? ', drafting' : '') + (p.surging ? ', surging' : '');
    }
  } else {
    handleMenuInput();
  }

  draw();
  clearFrame(input);
}

function draw() {
  if (shot) { drawShot(); return; }
  if (ui.screen === 'title') drawTitleScreen(ctx, ui, TRACKS[ui.selTrack]);
  else if (ui.screen === 'carSelect') drawCarSelect(ctx, ui);
  else if (ui.screen === 'trackSelect') drawTrackSelect(ctx, ui, TRACKS);
  else if (ui.screen === 'results' && race) drawResultsScreen(ctx, ui, race);
  else if (ui.screen === 'champ' && ui.champ) drawChampionshipScreen(ctx, ui, ui.champ);
  else if (race) {
    const cam = computeCamera(race);
    drawWorld(ctx, race, cam);
    drawHud(ctx, race, ui);
  }
}

function drawShot() {
  const cam = shot.camOverride || computeCamera(race);
  ui.finishOverlay = shot.overlay === 'finishPanel';
  drawWorld(ctx, race, cam);
  drawHud(ctx, race, ui);
  if (shot.overlay === 'finishPanel') drawFinishPanel(ctx, race);
  statusEl.textContent = 'shot:' + shotName + ' ready';
}

// Test hook: a plain snapshot of the live race for headless checks.
window.__race = {
  snapshot() {
    if (!race) return { screen: ui.screen, race: null };
    const p = race.player;
    // Steering telemetry for headless keyboard probes. Pure
    // observation: it aims at a centerline point ahead using the
    // same pointAtS lookahead geometry the AI steers with
    // (ai.js), minus the AI's per-driver line offset so the
    // signal stays a clean centerline error. Never touches
    // race state. lineError > 0 means the target sits clockwise
    // (right) of the nose, so steer right (D / ArrowRight) to
    // converge; lateral > 0 means the car is right of the
    // centerline; cornerDir is the next bend's direction.
    const track = race.track;
    const lookahead = clamp(60 + Math.max(p.vf, 0) * 0.55, 60, 240);
    const aheadP = pointAtS(track, p.near.s + lookahead);
    const targetAngle = Math.atan2(aheadP.y - p.y, aheadP.x - p.x);
    const lineError = Math.round(wrapAngle(targetAngle - p.angle) * 1000) / 1000 || 0;
    const lateral = Math.round(p.near.lat * 10) / 10 || 0;
    let cornerDir = 0;
    for (let d = 30; d <= 700; d += 25) {
      const c = pointAtS(track, p.near.s + d).curv;
      if (Math.abs(c) >= 0.0018) { cornerDir = c > 0 ? 1 : -1; break; }
    }
    return {
      screen: ui.screen, phase: race.phase, time: race.time,
      track: race.track.id, mode: race.mode.id,
      lap: p.lap, lapsTotal: race.lapsTotal, position: p.position,
      speedKmh: p.speedKmh, surgeMeter: p.surgeMeter,
      drafting: p.drafting, surging: p.surging, drifting: p.drifting,
      tireWear: p.tires ? Math.round(p.tires.wear * 100) : 0,
      inPitLane: p.tires ? p.tires.inPitLane : false,
      weather: race.weather ? race.weather.kind : 'dry',
      sectorSplit: p.sectors && p.sectors.lastSplit ? p.sectors.lastSplit.label + ' ' + p.sectors.lastSplit.delta.toFixed(2) : null,
      posChange: race.posChange ? 'P' + race.posChange.from + '->P' + race.posChange.to : null,
      brakeBoost: p.brakes ? p.brakes.boostTime > 0 : false,
      brakeBoostTime: p.brakes ? Math.round(p.brakes.boostTime * 100) / 100 : 0,
      brakeThermal: p.brakes ? Math.round(p.brakes.thermal) : 0,
      brakeFade: p.brakes ? Math.round(p.brakes.fade * 100) / 100 : 0,
      inBrakeWindow: p.brakes ? p.brakes.inWindow : false,
      brakeWindowArmed: p.brakes ? p.brakes.armed : false,
      distToCorner: p.brakes && p.brakes.distToCorner != null ? Math.round(p.brakes.distToCorner) : null,
      lineError, lateral, cornerDir,
      dirtyAir: !!p.dirtyAir,
      photoFinish: race.photoFinish ? race.photoFinish.text : null,
      standings: (race.standings || race.cars).map((c) => c.driverName),
      cars: race.cars.map((c) => ({
        name: c.driverName, car: c.def.id, lap: c.lap, position: c.position,
        speedKmh: c.speedKmh, finished: c.finished,
        styleTag: c.styleTag, brakeTag: c.brakeTag,
        brakeThermal: c.brakes ? Math.round(c.brakes.thermal) : 0,
        dirtyAir: !!c.dirtyAir,
      })),
    };
  },
  ui, getRace: () => race,
};

draw(); // first frame synchronously, so a screenshot never waits on rAF
requestAnimationFrame(frame);
