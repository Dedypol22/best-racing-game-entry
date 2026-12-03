// hud.js — everything SLIPSTREAM SURGE draws over the road: lap counter,
// speed readout, position tower, minimap, the SLIPSTREAM SURGE meter,
// banners and start lights, plus the title / car-select / track-select /
// results / championship screens. Panels hug the screen edges so the
// racing surface itself stays clear.
import { FIELD_W, FIELD_H, CHAMP_POINTS } from './config.js';
import { clamp, formatLapTime, formatGap } from './random.js';
import { CARS } from './cars.js';
import { drawCarShape } from './cars.js';
import { championshipStandings } from './race.js';
import { tireWearPercent, tireWearColor } from './tires.js';
import { activeSectorSplit, formatSectorDelta, sectorSplitColor } from './sectors.js';
import { BRAKE_WINDOW_BAR } from './braking.js';

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = 'rgba(10,13,20,' + (alpha == null ? 0.72 : alpha) + ')';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
function text(ctx, str, x, y, size, color, align, bold) {
  ctx.font = (bold === false ? '' : 'bold ') + size + 'px system-ui, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color || '#ffffff';
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, race, ui) {
  const p = race.player;
  drawLapPanel(ctx, race);
  drawPositionPanel(ctx, race);
  drawMinimap(ctx, race, FIELD_W - 212, 12, 200, 152);
  drawPositionTower(ctx, race, FIELD_W - 230, 172, 218);
  // The finish overlay owns the bottom strip; hide the corner panels there.
  if (!(ui && ui.finishOverlay)) {
    drawSpeedReadout(ctx, race);
    drawSurgeMeter(ctx, race);
    drawBrakePanel(ctx, race);
    drawDirtyAirCallout(ctx, race);
  }
  drawSectorSplitPopup(ctx, race);
  drawToast(ctx, race);
  if (race.phase === 'lights') drawStartLights(ctx, race);
  drawBanners(ctx, race);
  if (ui && ui.paused) {
    panel(ctx, FIELD_W / 2 - 150, FIELD_H / 2 - 46, 300, 92, 0.85);
    text(ctx, 'PAUSED', FIELD_W / 2, FIELD_H / 2 + 2, 30, '#ffffff', 'center');
    text(ctx, 'P resume · R reset to track · Esc title', FIELD_W / 2, FIELD_H / 2 + 30, 13, '#c9d4e4', 'center', false);
  }
}

function drawLapPanel(ctx, race) {
  const p = race.player;
  panel(ctx, 12, 12, 252, 176);
  const lapText = race.mode.id === 'timetrial' ? 'LAP ' + p.lap : 'LAP ' + Math.min(p.lap, race.lapsTotal) + '/' + race.lapsTotal;
  text(ctx, lapText, 26, 54, 38, '#ffffff');
  text(ctx, race.track.name, 26, 78, 14, '#9fd8ff', 'left', false);
  text(ctx, 'TIME  ' + formatLapTime(race.time), 26, 102, 15, '#e8eef7');
  text(ctx, 'LAST  ' + formatLapTime(p.lastLap) + '   BEST  ' + formatLapTime(p.bestLap), 26, 124, 13, '#c9d4e4');
  const s = p.sectorTimes;
  const sectorLine = 'S1 ' + (s[0] != null ? s[0].toFixed(2) : '--') + ' · S2 ' + (s[1] != null ? s[1].toFixed(2) : '--') + ' · S3 ' + (s[2] != null ? s[2].toFixed(2) : '--');
  text(ctx, sectorLine, 26, 146, 12.5, '#8fa3bd', 'left', false);
  // Weather badge: rain changes braking points, so it is always visible.
  if (race.weather && race.weather.raining) {
    ctx.fillStyle = '#1d4e79';
    ctx.beginPath(); ctx.roundRect(26, 154, 150, 24, 6); ctx.fill();
    ctx.strokeStyle = '#7df9ff'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, 'RAIN · LOW GRIP', 101, 171, 12, '#a5f3fc', 'center');
  }
}

function drawPositionPanel(ctx, race) {
  const p = race.player;
  panel(ctx, FIELD_W / 2 - 116, 12, 232, 88);
  text(ctx, 'P' + p.position, FIELD_W / 2 - 10, 64, 46, '#ffd23f', 'right');
  text(ctx, '/ ' + race.cars.length, FIELD_W / 2 + 2, 64, 22, '#c9d4e4', 'left');
  const gapLine = race.cars.length > 1
    ? '▲ ' + (p.gapAhead == null ? '—' : formatGap(p.gapAhead)) + '    ▼ ' + (p.gapBehind == null ? '—' : formatGap(p.gapBehind))
    : 'SOLO — BEAT YOUR GHOST';
  text(ctx, gapLine, FIELD_W / 2, 90, 14, '#e8eef7', 'center');
  // Position-change arrow the moment a pass lands: P4 → P3.
  if (race.posChange && race.time < race.posChange.until) {
    const pc = race.posChange;
    const label = 'P' + pc.from + ' → P' + pc.to + ' ▲';
    ctx.font = 'bold 19px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 30;
    ctx.fillStyle = 'rgba(20,90,40,0.88)';
    ctx.beginPath(); ctx.roundRect(FIELD_W / 2 - w / 2, 148, w, 32, 8); ctx.fill();
    ctx.strokeStyle = '#37e08b'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, label, FIELD_W / 2, 171, 19, '#d9ffe8', 'center');
  }
}

function drawSectorSplitPopup(ctx, race) {
  const split = activeSectorSplit(race.player, race.time);
  if (!split) return;
  const label = split.label + '  ' + formatSectorDelta(split.delta) + (split.isBest ? '  BEST' : '');
  ctx.font = 'bold 22px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 40;
  const x = FIELD_W / 2 - w / 2, y = 108;
  panel(ctx, x, y, w, 38, 0.86);
  ctx.strokeStyle = sectorSplitColor(split); ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, 38, 10); ctx.stroke();
  text(ctx, label, FIELD_W / 2, y + 27, 22, sectorSplitColor(split), 'center');
}

function drawToast(ctx, race) {
  if (!race.toast || race.time >= race.toast.until || race.phase !== 'racing') return;
  ctx.font = 'bold 16px system-ui, sans-serif';
  const w = ctx.measureText(race.toast.text).width + 44;
  const x = FIELD_W / 2 - w / 2, y = FIELD_H - 58;
  panel(ctx, x, y, w, 38, 0.86);
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(x, y, w, 38, 10); ctx.stroke();
  text(ctx, race.toast.text, FIELD_W / 2, y + 25, 16, '#ffe9a3', 'center');
}

export function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const track = race.track;
  const b = track.bounds;
  const pad = 12;
  const scale = Math.min((w - pad * 2) / (b.maxX - b.minX), (h - pad * 2 - 14) / (b.maxY - b.minY));
  const ox = x + (w - (b.maxX - b.minX) * scale) / 2 - b.minX * scale;
  const oy = y + 8 + (h - 14 - (b.maxY - b.minY) * scale) / 2 - b.minY * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const mx = ox + p.x * scale, my = oy + p.y * scale;
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.closePath(); ctx.stroke();
  // Start/finish tick.
  const s0 = track.samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + s0.x * scale - 3, oy + s0.y * scale - 3, 6, 6);
  ctx.fillStyle = '#15161a';
  ctx.fillRect(ox + s0.x * scale, oy + s0.y * scale - 3, 3, 3);
  ctx.fillRect(ox + s0.x * scale - 3, oy + s0.y * scale, 3, 3);
  for (const car of race.cars) {
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 4.6 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.def.color;
    ctx.fill();
    if (car.isPlayer) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke(); }
  }
  text(ctx, track.name.toUpperCase(), x + w / 2, y + h - 6, 10, '#9fd8ff', 'center');
}

function drawPositionTower(ctx, race, x, y, w) {
  if (race.cars.length < 2) return;
  const rowH = 22;
  panel(ctx, x, y, w, 28 + race.cars.length * rowH);
  text(ctx, 'POSITIONS', x + 10, y + 18, 12, '#9fd8ff');
  text(ctx, 'FIELD CLOSE', x + w - 10, y + 18, 10, '#8fa3bd', 'right');
  const sorted = race.standings || race.cars;
  sorted.forEach((car, i) => {
    const ry = y + 28 + i * rowH;
    if (car.isPlayer) { ctx.fillStyle = 'rgba(255,210,63,0.18)'; ctx.fillRect(x + 4, ry - 3, w - 8, rowH); }
    text(ctx, String(i + 1), x + 12, ry + 13, 13, '#ffffff');
    ctx.fillStyle = car.def.color;
    ctx.fillRect(x + 28, ry + 3, 11, 10);
    text(ctx, car.driverName, x + 46, ry + 13, 13, car.isPlayer ? '#ffd23f' : '#e8eef7');
    // Rival tags right after the name: style (AGG lunges, DEF guards,
    // SMOOTH is clean) + brake trait (LATE dives deep and cooks the
    // brakes, EARLY hits the window and boosts out). Measured so the
    // tag never hits the gap readout.
    ctx.font = 'bold 13px system-ui, sans-serif';
    const nameW = ctx.measureText(car.driverName).width;
    if (!car.isPlayer && car.styleTag) {
      const tagColor = car.styleTag === 'AGG' ? '#ff8c42' : car.styleTag === 'DEF' ? '#7df9ff' : '#37c978';
      const tag = car.styleTag + '·' + (car.brakeTag || 'EARLY');
      text(ctx, tag, x + 54 + nameW, ry + 13, 9.5, tagColor);
    }
    if (car.tires && car.tires.inPitLane) text(ctx, 'PIT', x + 54 + nameW, ry + 13, 9.5, '#ffd23f');
    const gap = i === 0 ? 'LEADER' : formatGap(car.gapAhead == null ? null : cumulativeGap(sorted, i));
    text(ctx, gap, x + w - 10, ry + 13, 12, '#8fa3bd', 'right');
  });
}
function cumulativeGap(sorted, i) {
  return Math.abs(sorted[0].totalProgress - sorted[i].totalProgress) / 175;
}

// BRAKE WINDOW panel, stacked above the surge meter so the road
// stays clear: an approach bar whose green segment is the window
// (the marker is the car, the right edge is the corner), plus the
// brake thermal gauge that reddens toward fade.
function drawBrakePanel(ctx, race) {
  const p = race.player;
  const b = p.brakes;
  if (!b) return;
  // Grows upward only: the bottom edge stays at FIELD_H - 158 so
  // the surge meter below keeps its exact place.
  const x = 12, y = FIELD_H - 234, w = 330, h = 76;
  panel(ctx, x, y, w, h);
  const lit = b.inWindow || b.hitFlash > 0;
  if (lit) {
    ctx.strokeStyle = '#37e08b'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  }
  // Header row: title left, status as a measured pill right. The
  // pill's left edge comes from the text width, so it can never
  // run into the title; BRAKE TEMP sits on its own label line
  // above the thermal gauge, clear of the pill.
  text(ctx, 'BRAKE WINDOW', x + 14, y + 18, 13, '#37e08b');
  const status = b.boostTime > 0 ? 'BRAKE BOOST!' : b.armed ? 'BOOST ARMED' : b.inWindow ? 'BRAKE NOW!' : 'HIT THE GREEN';
  const statusColor = b.boostTime > 0 || b.inWindow ? '#ffd23f' : b.armed ? '#37e08b' : '#8fa3bd';
  ctx.font = 'bold 12px system-ui, sans-serif';
  const sw = ctx.measureText(status).width + 20;
  const sx = x + w - 14 - sw;
  ctx.fillStyle = b.boostTime > 0 || b.inWindow ? 'rgba(255,210,63,0.18)' : b.armed ? 'rgba(55,224,139,0.15)' : 'rgba(255,255,255,0.08)';
  ctx.beginPath(); ctx.roundRect(sx, y + 4, sw, 19, 9); ctx.fill();
  ctx.strokeStyle = statusColor; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, status, sx + sw / 2, y + 18, 12, statusColor, 'center');
  const tx = x + 224;
  text(ctx, 'BRAKE TEMP', tx, y + 36, 10, '#9fd8ff');
  // Approach bar: left = 260 units out, right = corner. Green = window.
  const bx = x + 14, bw = 196, by = y + 44;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(bx, by, bw, 11);
  ctx.fillStyle = lit ? '#37e08b' : 'rgba(55,224,139,0.55)';
  ctx.fillRect(bx + bw * BRAKE_WINDOW_BAR.from, by, bw * (BRAKE_WINDOW_BAR.to - BRAKE_WINDOW_BAR.from), 11);
  ctx.fillStyle = '#ff5a4e';
  ctx.fillRect(bx + bw - 3, by - 2, 3, 15); // corner tick
  if (b.windowFrac != null) {
    const mx = bx + bw * clamp(b.windowFrac, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(mx, by - 4); ctx.lineTo(mx - 5, by - 11); ctx.lineTo(mx + 5, by - 11);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(mx - 1, by, 2, 11);
  }
  text(ctx, '150', bx + bw * BRAKE_WINDOW_BAR.from - 2, by + 24, 9, '#8fa3bd');
  text(ctx, '75', bx + bw * BRAKE_WINDOW_BAR.to - 6, by + 24, 9, '#8fa3bd');
  // Thermal gauge: green → amber → red, FADE! past the fade point.
  const tw = 92;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(tx, by, tw, 11);
  const tColor = b.thermal < 45 ? '#37c978' : b.thermal < 70 ? '#ffb347' : '#ff5a4e';
  ctx.fillStyle = tColor;
  ctx.fillRect(tx, by, tw * clamp(b.thermal / 100, 0, 1), 11);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(tx + tw * 0.55, by - 2); ctx.lineTo(tx + tw * 0.55, by + 13); ctx.stroke();
  text(ctx, b.fade > 0.12 ? 'FADE! ' + Math.round(b.thermal) + '°' : Math.round(b.thermal) + '°', tx + tw, by + 24, 10, b.fade > 0.12 ? '#ff5a4e' : '#8fa3bd', 'right');
}

// DIRTY AIR callout: an amber pill under the position panel while
// the wake is stealing grip.
function drawDirtyAirCallout(ctx, race) {
  const p = race.player;
  if (!p.dirtyAir || race.phase !== 'racing') return;
  const label = 'DIRTY AIR — GRIP DOWN';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 36;
  const x = FIELD_W / 2 - w / 2, y = 260;
  ctx.fillStyle = 'rgba(80,50,8,0.9)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 30, 8); ctx.fill();
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, FIELD_W / 2, y + 21, 15, '#ffe0ae', 'center');
}

function drawSpeedReadout(ctx, race) {
  const p = race.player;
  const x = FIELD_W - 256, y = FIELD_H - 130;
  panel(ctx, x, y, 244, 118);
  text(ctx, String(p.speedKmh), x + 162, y + 68, 62, p.surging ? '#7df9ff' : '#ffffff', 'right');
  text(ctx, 'km/h', x + 170, y + 68, 17, '#9fd8ff');
  const frac = clamp(p.speed / (p.def.topSpeed * 1.24), 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 14, y + 86, 216, 11);
  ctx.fillStyle = p.surging ? '#22d3ee' : (frac > 0.85 ? '#ff7a1a' : '#37c978');
  ctx.fillRect(x + 14, y + 86, 216 * frac, 11);
  text(ctx, p.def.name.toUpperCase(), x + 14, y + 26, 12, '#9fd8ff');
  if (p.tires && p.tires.refitting) text(ctx, 'PIT REFIT…', x + 230, y + 26, 13, '#ffd23f', 'right');
  else if (p.tires && p.tires.inPitLane) text(ctx, 'PIT LANE', x + 230, y + 26, 13, '#ffd23f', 'right');
  else if (p.offTrack) text(ctx, 'OFF TRACK!', x + 230, y + 26, 13, '#ff8c42', 'right');
}

export function drawSurgeMeter(ctx, race) {
  const p = race.player;
  const x = 12, y = FIELD_H - 152;
  panel(ctx, x, y, 330, 140);
  // Title and status stack on separate lines so the longest status
  // ('DRAFT A RIVAL TO CHARGE') can never run into the title.
  text(ctx, 'SLIPSTREAM SURGE', x + 14, y + 21, 14, '#7df9ff');
  const full = p.surgeMeter >= 0.999;
  const state = p.surging ? 'SURGE!' : full ? 'SPACE = SURGE!' : p.dirtyAir ? 'DIRTY AIR' : p.drafting ? 'DRAFTING…' : p.boostTime > 0 ? 'DRIFT BOOST' : p.drifting ? 'DRIFTING…' : 'DRAFT TO CHARGE';
  text(ctx, state, x + 316, y + 21, 12, full || p.surging ? '#ffd23f' : '#c9d4e4', 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 14, y + 28, 302, 16);
  const grad = ctx.createLinearGradient(x + 14, 0, x + 316, 0);
  grad.addColorStop(0, '#2563eb'); grad.addColorStop(0.7, '#22d3ee'); grad.addColorStop(1, '#a5f3fc');
  ctx.fillStyle = grad;
  ctx.fillRect(x + 14, y + 28, 302 * clamp(p.surgeMeter, 0, 1), 16);
  if ((full || p.surging) && Math.floor(race.time * 5) % 2 === 0) {
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.4;
    ctx.strokeRect(x + 13, y + 27, 304, 18);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 14 + i * 75.5, y + 28); ctx.lineTo(x + 14 + i * 75.5, y + 44); ctx.stroke();
  }
  drawTireIndicator(ctx, race, x, y);
  text(ctx, 'WASD drive · Space surge · Shift drift · pit refits tires', x + 14, y + 130, 11, '#8fa3bd', 'left', false);
}

// Tire wear: percentage, grip bar, and four tire dots that redden as
// the rubber goes. Past 70% the panel calls for a pit refit.
function drawTireIndicator(ctx, race, x, y) {
  const p = race.player;
  const wear = p.tires ? p.tires.wear : 0;
  const pct = tireWearPercent(p);
  const color = tireWearColor(wear);
  text(ctx, 'TIRES', x + 14, y + 66, 12, '#9fd8ff');
  text(ctx, pct + '% WORN', x + 66, y + 66, 13, color);
  const gripPct = Math.round((1 - wear * 0.34) * (race.weather ? race.weather.gripMult : 1) * 100);
  text(ctx, 'GRIP ' + gripPct + '%', x + 316, y + 66, 12, '#e8eef7', 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 14, y + 74, 302, 11);
  ctx.fillStyle = color;
  ctx.fillRect(x + 14, y + 74, 302 * clamp(wear, 0, 1), 11);
  // Four tire dots: FL FR RL RR, all sharing the wear state.
  const labels = ['FL', 'FR', 'RL', 'RR'];
  labels.forEach((lab, i) => {
    const cx = x + 34 + i * 62, cy = y + 102;
    ctx.fillStyle = '#14161a';
    ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, lab, cx + 16, cy + 4, 10, '#8fa3bd');
  });
  if (p.tires && p.tires.refitting) text(ctx, 'REFIT…', x + 316, y + 106, 13, '#ffd23f', 'right');
  else if (wear > 0.7) text(ctx, 'PIT FOR TIRES ▸', x + 316, y + 106, 12, '#ff8c42', 'right');
  else if (p.tires && p.tires.inPitLane) text(ctx, 'PIT LANE', x + 316, y + 106, 12, '#ffd23f', 'right');
}

export function drawStartLights(ctx, race) {
  const cx = FIELD_W / 2, cy = 192;
  panel(ctx, cx - 190, cy - 74, 380, 128, 0.82);
  text(ctx, race.track.name.toUpperCase() + ' — ' + race.mode.name.toUpperCase(), cx, cy - 44, 14, '#9fd8ff', 'center');
  for (let i = 0; i < 5; i++) {
    const x = cx - 88 + i * 44;
    ctx.beginPath(); ctx.arc(x, cy, 17, 0, Math.PI * 2);
    ctx.fillStyle = i < race.lightsLit ? '#ff3b30' : '#3a3f47';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.stroke();
    if (i < race.lightsLit) {
      ctx.fillStyle = 'rgba(255,59,48,0.25)';
      ctx.beginPath(); ctx.arc(x, cy, 26, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(ctx, race.lightsLit >= 5 ? 'WAIT FOR GREEN…' : 'GET READY — DO NOT JUMP THE LIGHTS', cx, cy + 40, 13, '#ffffff', 'center');
}

function drawBanners(ctx, race) {
  if (race.banner && race.time < race.banner.until) {
    const b = race.banner;
    // Fixed low enough to clear the position panel, the sector-split
    // popup and the world-space gantry sign + start lights, which sit
    // in the upper frame at the finish line.
    const by = 246;
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(b.text, FIELD_W / 2 + 3, by + 3);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(b.text, FIELD_W / 2, by);
    if (b.sub) {
      // Subtitle on its own pill below the banner text, so it can never
      // stack onto the gantry board's track-name line.
      ctx.font = 'bold 17px system-ui, sans-serif';
      const w = ctx.measureText(b.sub).width + 36;
      panel(ctx, FIELD_W / 2 - w / 2, by + 22, w, 28, 0.85);
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(FIELD_W / 2 - w / 2, by + 22, w, 28, 10); ctx.stroke();
      text(ctx, b.sub, FIELD_W / 2, by + 42, 17, '#ffffff', 'center');
    }
  }
  if (race.popup && race.time < race.popup.until) {
    const label = race.popup.text;
    const isSurge = label === 'SURGE!';
    const isBrakeBoost = label === 'BRAKE BOOST';
    const size = isSurge ? 44 : isBrakeBoost ? 34 : 22;
    ctx.font = 'bold ' + size + 'px system-ui, sans-serif';
    const w = ctx.measureText(label).width + (isSurge ? 64 : 48);
    const h = isSurge ? 62 : isBrakeBoost ? 52 : 38;
    const y = 196;
    panel(ctx, FIELD_W / 2 - w / 2, y, w, h, 0.85);
    ctx.strokeStyle = isSurge ? '#7df9ff' : isBrakeBoost ? '#37e08b' : '#ffd23f'; ctx.lineWidth = isSurge || isBrakeBoost ? 3 : 2;
    ctx.beginPath(); ctx.roundRect(FIELD_W / 2 - w / 2, y, w, h, 10); ctx.stroke();
    text(ctx, label, FIELD_W / 2, y + h / 2 + size * 0.36, size, isSurge ? '#7df9ff' : isBrakeBoost ? '#37e08b' : '#ffd23f', 'center');
  }
}

// --- screens ------------------------------------------------------------------
function button(ctx, ui, id, x, y, w, h, label, active, sub) {
  ui.buttons.push({ id, x, y, w, h });
  ctx.fillStyle = active ? 'rgba(255,210,63,0.9)' : 'rgba(16,22,34,0.85)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = active ? 2.4 : 1.2; ctx.stroke();
  text(ctx, label, x + w / 2, y + (sub ? 30 : h / 2 + 7), 19, active ? '#15161a' : '#ffffff', 'center');
  if (sub) text(ctx, sub, x + w / 2, y + 52, 12, active ? '#3a3f47' : '#9fd8ff', 'center', false);
}

function screenBg(ctx, track) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  grad.addColorStop(0, '#0d1524'); grad.addColorStop(1, '#16283f');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  if (track) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#7df9ff'; ctx.lineWidth = 10; ctx.lineJoin = 'round';
    const b = track.bounds;
    const scale = Math.min(980 / (b.maxX - b.minX), 520 / (b.maxY - b.minY));
    const ox = FIELD_W / 2 - ((b.minX + b.maxX) / 2) * scale;
    const oy = FIELD_H / 2 + 40 - ((b.minY + b.maxY) / 2) * scale;
    ctx.beginPath();
    track.samples.forEach((p, i) => {
      const mx = ox + p.x * scale, my = oy + p.y * scale;
      if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    });
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
}

export function drawTitleScreen(ctx, ui, track) {
  ui.buttons.length = 0;
  screenBg(ctx, track);
  text(ctx, 'SLIPSTREAM SURGE', FIELD_W / 2, 150, 72, '#ffffff', 'center');
  text(ctx, 'Draft a rival. Charge the surge. Spend it and fly.', FIELD_W / 2, 190, 19, '#7df9ff', 'center', false);
  text(ctx, '8 CARS · 6 TRACKS · BRAKE-WINDOW BOOSTS · DIRTY AIR · TIRE WEAR & PIT REFITS · RAIN RACING', FIELD_W / 2, 224, 15, '#ffd23f', 'center');
  const modes = [
    ['grandprix', 'GRAND PRIX', '3 laps vs 7 AI rivals'],
    ['championship', 'CHAMPIONSHIP', '6 rounds · points 10-6-4-3-2-1'],
    ['timetrial', 'TIME TRIAL', 'Solo vs your best-lap ghost'],
  ];
  modes.forEach(([id, label, sub], i) => {
    button(ctx, ui, 'mode:' + id, FIELD_W / 2 - 240, 268 + i * 92, 480, 72, label, ui.selMode === id, sub);
  });
  text(ctx, 'WASD / arrows drive · Space = SURGE · Shift or S = brake-drift · R reset · P pause · M mute · mouse works in menus', FIELD_W / 2, 580, 13, '#8fa3bd', 'center', false);
  text(ctx, 'Brake in the green window for a BRAKE BOOST — brake late and the brakes fade. Draft on straights, beware dirty air in corners.', FIELD_W / 2, 606, 13, '#8fa3bd', 'center', false);
}

function statBar(ctx, x, y, w, label, frac) {
  text(ctx, label, x, y + 4, 10, '#8fa3bd');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 34, y - 4, w, 8);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(x + 34, y - 4, w * clamp(frac, 0, 1), 8);
}

export function drawCarSelect(ctx, ui) {
  ui.buttons.length = 0;
  screenBg(ctx, null);
  text(ctx, 'CHOOSE YOUR CAR', FIELD_W / 2, 64, 36, '#ffffff', 'center');
  text(ctx, 'The AI field races the other seven — every silhouette handles differently', FIELD_W / 2, 92, 14, '#9fd8ff', 'center', false);
  const cw = 292, ch = 196, x0 = 34, y0 = 116, gap = 14;
  CARS.forEach((car, i) => {
    const x = x0 + (i % 4) * (cw + gap), y = y0 + Math.floor(i / 4) * (ch + gap);
    const sel = ui.selCar === i;
    panel(ctx, x, y, cw, ch, sel ? 0.9 : 0.66);
    if (sel) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 10); ctx.stroke(); }
    ui.buttons.push({ id: 'car:' + i, x, y, w: cw, h: ch });
    ctx.save();
    ctx.translate(x + cw / 2, y + 52);
    ctx.scale(2.1, 2.1);
    drawCarShape(ctx, car, 0, false);
    ctx.restore();
    text(ctx, car.name, x + cw / 2, y + 106, 16, sel ? '#ffd23f' : '#ffffff', 'center');
    statBar(ctx, x + 22, y + 124, 150, 'SPD', (car.topSpeed - 220) / 50);
    statBar(ctx, x + 22, y + 140, 150, 'ACC', (car.accel - 100) / 45);
    statBar(ctx, x + 22, y + 156, 150, 'GRP', (car.grip - 0.8) / 0.4);
    statBar(ctx, x + 22, y + 172, 150, 'DRF', (car.driftFactor - 0.6) / 0.9);
  });
  const sel = CARS[ui.selCar];
  text(ctx, sel.name + ' — ' + sel.blurb, FIELD_W / 2, 560, 15, '#e8eef7', 'center', false);
  button(ctx, ui, 'back', 34, 600, 170, 54, '◀ BACK', false);
  button(ctx, ui, 'toTrack', FIELD_W - 274, 600, 240, 54, ui.selMode === 'championship' ? 'START ROUND 1 ▶' : 'PICK TRACK ▶', true);
}

export function drawTrackSelect(ctx, ui, tracks) {
  ui.buttons.length = 0;
  screenBg(ctx, null);
  text(ctx, 'CHOOSE YOUR TRACK', FIELD_W / 2, 64, 36, '#ffffff', 'center');
  const cw = 392, ch = 216, x0 = 34, y0 = 100, gap = 14;
  tracks.forEach((track, i) => {
    const x = x0 + (i % 3) * (cw + gap), y = y0 + Math.floor(i / 3) * (ch + gap);
    const sel = ui.selTrack === i;
    panel(ctx, x, y, cw, ch, sel ? 0.9 : 0.66);
    if (sel) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 10); ctx.stroke(); }
    ui.buttons.push({ id: 'track:' + i, x, y, w: cw, h: ch });
    const b = track.bounds;
    const scale = Math.min((cw - 40) / (b.maxX - b.minX), 118 / (b.maxY - b.minY));
    const ox = x + cw / 2 - ((b.minX + b.maxX) / 2) * scale;
    const oy = y + 74 - ((b.minY + b.maxY) / 2) * scale;
    ctx.strokeStyle = track.theme.accent; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.beginPath();
    track.samples.forEach((p, k) => {
      const mx = ox + p.x * scale, my = oy + p.y * scale;
      if (k === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    });
    ctx.closePath(); ctx.stroke();
    text(ctx, track.name + (track.weather === 'rain' ? ' — RAIN' : ''), x + cw / 2, y + 158, 18, sel ? '#ffd23f' : '#ffffff', 'center');
    text(ctx, track.sub, x + cw / 2, y + 180, 12, '#9fd8ff', 'center', false);
    text(ctx, (track.length / 1000).toFixed(2) + ' km · ' + (ui.selMode === 'timetrial' ? 'unlimited laps' : '3 laps') + ' · pit lane · sectors S1-S3', x + cw / 2, y + 200, 12, '#8fa3bd', 'center', false);
  });
  button(ctx, ui, 'back', 34, 600, 170, 54, '◀ BACK', false);
  button(ctx, ui, 'startRace', FIELD_W - 274, 600, 240, 54, 'START RACE ▶', true);
}

export function drawResultsScreen(ctx, ui, race) {
  ui.buttons.length = 0;
  screenBg(ctx, race.track);
  text(ctx, 'RESULTS — ' + race.track.name.toUpperCase(), FIELD_W / 2, 66, 32, '#ffffff', 'center');
  const results = race.results || race.standings || race.cars;
  const p = race.player;
  text(ctx, 'You finished P' + p.position + ' of ' + race.cars.length + ' · best lap ' + formatLapTime(p.bestLap), FIELD_W / 2, 96, 16, '#ffd23f', 'center');
  if (race.photoFinish) {
    const pf = race.photoFinish;
    ctx.font = 'bold 16px system-ui, sans-serif';
    const sw = ctx.measureText(pf.text).width + 40;
    ctx.fillStyle = pf.isPhoto ? 'rgba(90,16,60,0.92)' : 'rgba(10,13,20,0.9)';
    ctx.beginPath(); ctx.roundRect(FIELD_W / 2 - sw / 2, 108, sw, 32, 9); ctx.fill();
    ctx.strokeStyle = pf.isPhoto ? '#ff2e88' : '#7df9ff'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, pf.text, FIELD_W / 2, 130, 16, pf.isPhoto ? '#ffd7ea' : '#e8eef7', 'center');
  }
  // Podium blocks for the top three.
  const podium = [results[1], results[0], results[2]];
  const heights = [86, 120, 64];
  podium.forEach((car, i) => {
    if (!car) return;
    const x = FIELD_W / 2 - 300 + i * 200, base = 300;
    ctx.fillStyle = car.def.color;
    ctx.fillRect(x, base - heights[i], 180, heights[i]);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x, base - heights[i], 180, 8);
    text(ctx, 'P' + car.position, x + 90, base - heights[i] - 34, 22, '#ffffff', 'center');
    text(ctx, car.driverName, x + 90, base - heights[i] - 12, 15, car.isPlayer ? '#ffd23f' : '#e8eef7', 'center');
    ctx.save();
    ctx.translate(x + 90, base - heights[i] + 30);
    ctx.scale(1.5, 1.5);
    drawCarShape(ctx, car.def, 0, false);
    ctx.restore();
  });
  // Full table.
  const tx = FIELD_W / 2 - 340, ty = 330, tw = 680, rowH = 26;
  panel(ctx, tx, ty, tw, 30 + results.length * rowH);
  text(ctx, 'POS', tx + 16, ty + 20, 12, '#9fd8ff');
  text(ctx, 'DRIVER', tx + 70, ty + 20, 12, '#9fd8ff');
  text(ctx, 'CAR', tx + 200, ty + 20, 12, '#9fd8ff');
  text(ctx, 'TIME / GAP', tx + 400, ty + 20, 12, '#9fd8ff');
  text(ctx, 'BEST LAP', tx + 520, ty + 20, 12, '#9fd8ff');
  if (race.champ) text(ctx, 'PTS', tx + tw - 50, ty + 20, 12, '#9fd8ff');
  results.forEach((car, i) => {
    const ry = ty + 30 + i * rowH;
    if (car.isPlayer) { ctx.fillStyle = 'rgba(255,210,63,0.16)'; ctx.fillRect(tx + 4, ry - 4, tw - 8, rowH); }
    text(ctx, String(i + 1), tx + 16, ry + 14, 14, '#ffffff');
    ctx.fillStyle = car.def.color; ctx.fillRect(tx + 46, ry + 3, 12, 10);
    text(ctx, car.driverName, tx + 70, ry + 14, 14, car.isPlayer ? '#ffd23f' : '#e8eef7');
    text(ctx, car.def.name, tx + 200, ry + 14, 13, '#c9d4e4', 'left', false);
    const t = car.finishTime != null ? (i === 0 ? formatLapTime(car.finishTime) : formatGap(car.finishTime - results[0].finishTime)) : 'DNF';
    text(ctx, t, tx + 400, ry + 14, 13, '#e8eef7');
    text(ctx, formatLapTime(car.bestLap), tx + 520, ry + 14, 13, '#c9d4e4');
    if (race.champ) text(ctx, String(car.champPoints || 0), tx + tw - 50, ry + 14, 14, '#ffd23f');
  });
  if (race.champ) {
    button(ctx, ui, 'champTable', FIELD_W / 2 - 360, 600, 240, 54, 'STANDINGS', false);
    button(ctx, ui, 'nextRound', FIELD_W / 2 - 100, 600, 240, 54, race.champ.round >= 6 ? 'FINAL STANDINGS' : 'NEXT ROUND ▶', true);
    button(ctx, ui, 'title', FIELD_W / 2 + 160, 600, 200, 54, 'TITLE', false);
  } else {
    button(ctx, ui, 'raceAgain', FIELD_W / 2 - 260, 600, 240, 54, 'RACE AGAIN', true);
    button(ctx, ui, 'title', FIELD_W / 2 + 20, 600, 240, 54, 'TITLE', false);
  }
}

export function drawChampionshipScreen(ctx, ui, champ) {
  ui.buttons.length = 0;
  screenBg(ctx, null);
  const done = champ.round >= 6;
  text(ctx, done ? 'CHAMPIONSHIP — FINAL STANDINGS' : 'CHAMPIONSHIP STANDINGS', FIELD_W / 2, 84, 34, '#ffffff', 'center');
  text(ctx, done ? 'Six rounds complete. The trophy is decided.' : 'After round ' + champ.round + ' of 6 · points 10-6-4-3-2-1', FIELD_W / 2, 114, 15, '#9fd8ff', 'center', false);
  const rows = championshipStandings(champ);
  const tx = FIELD_W / 2 - 260, ty = 150, tw = 520, rowH = 34;
  panel(ctx, tx, ty, tw, 34 + rows.length * rowH);
  text(ctx, 'POS', tx + 20, ty + 24, 13, '#9fd8ff');
  text(ctx, 'DRIVER', tx + 90, ty + 24, 13, '#9fd8ff');
  text(ctx, 'POINTS', tx + tw - 90, ty + 24, 13, '#9fd8ff');
  rows.forEach((row, i) => {
    const ry = ty + 34 + i * rowH;
    if (row.name === 'YOU') { ctx.fillStyle = 'rgba(255,210,63,0.16)'; ctx.fillRect(tx + 4, ry - 4, tw - 8, rowH); }
    text(ctx, String(i + 1), tx + 20, ry + 20, 16, '#ffffff');
    text(ctx, row.name, tx + 90, ry + 20, 16, row.name === 'YOU' ? '#ffd23f' : '#e8eef7');
    text(ctx, String(row.points), tx + tw - 90, ry + 20, 16, '#ffd23f');
    if (i === 0) text(ctx, '★', tx + tw - 40, ry + 20, 18, '#ffd23f');
  });
  if (done) {
    const winner = rows[0];
    text(ctx, winner.name === 'YOU' ? 'CHAMPION! The surge was yours.' : winner.name + ' takes the championship.', FIELD_W / 2, ty + 34 + rows.length * rowH + 44, 18, '#ffd23f', 'center');
    button(ctx, ui, 'title', FIELD_W / 2 - 120, 600, 240, 54, 'TITLE', true);
  } else {
    button(ctx, ui, 'nextRound', FIELD_W / 2 - 120, 600, 240, 54, 'ROUND ' + (champ.round + 1) + ' ▶', true);
  }
}

// Results + championship strip over the live finish-line scene: final
// order with times and best laps on the left, the championship points
// table (10-6-4-3-2-1) on the right, gantry and confetti still in frame.
export function drawFinishPanel(ctx, race) {
  const results = race.results || race.standings || race.cars;
  const rowH = 23;
  const panelH = 44 + results.length * rowH;
  const y = FIELD_H - 18 - panelH;
  const rw = 540, cw = 300, gap = 14;
  const rx = FIELD_W / 2 - (rw + gap + cw) / 2;
  const cx = rx + rw + gap;
  // Photo-finish strip: top-three margins from the real finish times.
  if (race.photoFinish) {
    const pf = race.photoFinish;
    ctx.font = 'bold 17px system-ui, sans-serif';
    const sw = ctx.measureText(pf.text).width + 44;
    const sx = FIELD_W / 2 - sw / 2, sy = y - 42;
    ctx.fillStyle = pf.isPhoto ? 'rgba(90,16,60,0.92)' : 'rgba(10,13,20,0.9)';
    ctx.beginPath(); ctx.roundRect(sx, sy, sw, 34, 9); ctx.fill();
    ctx.strokeStyle = pf.isPhoto ? '#ff2e88' : '#7df9ff'; ctx.lineWidth = 2.2; ctx.stroke();
    text(ctx, pf.text, FIELD_W / 2, sy + 23, 17, pf.isPhoto ? '#ffd7ea' : '#e8eef7', 'center');
  }
  panel(ctx, rx, y, rw, panelH, 0.9);
  text(ctx, 'RESULTS — ' + race.track.name.toUpperCase(), rx + rw / 2, y + 24, 15, '#ffd23f', 'center');
  text(ctx, 'POS', rx + 14, y + 40, 10, '#9fd8ff');
  text(ctx, 'DRIVER', rx + 66, y + 40, 10, '#9fd8ff');
  text(ctx, 'TIME / GAP', rx + 290, y + 40, 10, '#9fd8ff');
  text(ctx, 'BEST LAP', rx + rw - 14, y + 40, 10, '#9fd8ff', 'right');
  results.forEach((car, i) => {
    const ry = y + 44 + i * rowH;
    if (car.isPlayer) { ctx.fillStyle = 'rgba(255,210,63,0.18)'; ctx.fillRect(rx + 4, ry - 4, rw - 8, rowH); }
    text(ctx, 'P' + (i + 1), rx + 14, ry + 13, 13, '#ffffff');
    ctx.fillStyle = car.def.color; ctx.fillRect(rx + 44, ry + 3, 12, 10);
    text(ctx, car.driverName, rx + 66, ry + 13, 13, car.isPlayer ? '#ffd23f' : '#e8eef7');
    text(ctx, car.def.name, rx + 150, ry + 13, 12, '#c9d4e4', 'left', false);
    const t = car.finishTime != null
      ? (i === 0 ? formatLapTime(car.finishTime) : formatGap(car.finishTime - results[0].finishTime))
      : 'on track';
    text(ctx, t, rx + 290, ry + 13, 12, '#e8eef7');
    text(ctx, formatLapTime(car.bestLap), rx + rw - 14, ry + 13, 12, '#8fa3bd', 'right');
  });
  // Championship standings: points earned this round + running totals.
  panel(ctx, cx, y, cw, panelH, 0.9);
  const roundNo = race.champ ? race.champ.round : 1;
  text(ctx, 'CHAMPIONSHIP · RD ' + roundNo + '/6', cx + cw / 2, y + 24, 13, '#7df9ff', 'center');
  text(ctx, 'POINTS 10-6-4-3-2-1', cx + cw / 2, y + 40, 10, '#9fd8ff', 'center');
  const rows = race.champ
    ? championshipStandings(race.champ)
    : results.map((car, i) => ({ name: car.driverName, points: CHAMP_POINTS[i] || 0 }));
  const earned = {};
  results.forEach((car, i) => { earned[car.driverName] = CHAMP_POINTS[i] || 0; });
  rows.forEach((row, i) => {
    const ry = y + 44 + i * rowH;
    if (row.name === 'YOU') { ctx.fillStyle = 'rgba(255,210,63,0.18)'; ctx.fillRect(cx + 4, ry - 4, cw - 8, rowH); }
    text(ctx, String(i + 1), cx + 14, ry + 13, 13, '#ffffff');
    text(ctx, row.name, cx + 40, ry + 13, 13, row.name === 'YOU' ? '#ffd23f' : '#e8eef7');
    text(ctx, '+' + (earned[row.name] || 0), cx + 180, ry + 13, 12, '#37e08b');
    text(ctx, String(row.points) + ' pts', cx + cw - 14, ry + 13, 13, '#ffd23f', 'right');
    if (i === 0) text(ctx, '★', cx + cw - 64, ry + 13, 13, '#ffd23f');
  });
}

