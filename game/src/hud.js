// hud.js — everything SLIPSTREAM SURGE draws over the road: lap counter,
// speed readout, position tower, minimap, the SLIPSTREAM SURGE meter,
// banners and start lights, plus the title / car-select / track-select /
// results / championship screens. Panels hug the screen edges so the
// racing surface itself stays clear.
import { FIELD_W, FIELD_H } from './config.js';
import { clamp, formatLapTime, formatGap } from './random.js';
import { CARS } from './cars.js';
import { drawCarShape } from './cars.js';
import { championshipStandings } from './race.js';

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
  drawMinimap(ctx, race, FIELD_W - 202, 12, 190, 148);
  drawPositionTower(ctx, race, FIELD_W - 202, 168, 190);
  drawSpeedReadout(ctx, race);
  drawSurgeMeter(ctx, race);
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
  panel(ctx, 12, 12, 228, 138);
  const lapText = race.mode.id === 'timetrial' ? 'LAP ' + p.lap : 'LAP ' + Math.min(p.lap, race.lapsTotal) + '/' + race.lapsTotal;
  text(ctx, lapText, 24, 48, 32, '#ffffff');
  text(ctx, race.track.name, 24, 70, 13, '#9fd8ff', 'left', false);
  text(ctx, 'TIME  ' + formatLapTime(race.time), 24, 92, 14, '#e8eef7');
  text(ctx, 'LAST  ' + formatLapTime(p.lastLap) + '   BEST  ' + formatLapTime(p.bestLap), 24, 112, 12, '#c9d4e4');
  const s = p.sectorTimes;
  if (s.length) {
    text(ctx, 'SECTORS ' + s.map((v) => v.toFixed(2)).join(' · '), 24, 132, 11, '#8fa3bd', 'left', false);
  }
}

function drawPositionPanel(ctx, race) {
  const p = race.player;
  panel(ctx, FIELD_W / 2 - 104, 12, 208, 76);
  text(ctx, 'P' + p.position, FIELD_W / 2 - 8, 58, 40, '#ffd23f', 'right');
  text(ctx, '/ ' + race.cars.length, FIELD_W / 2 + 2, 58, 20, '#c9d4e4', 'left');
  const gapLine = race.cars.length > 1
    ? '▲ ' + (p.gapAhead == null ? '—' : formatGap(p.gapAhead)) + '    ▼ ' + (p.gapBehind == null ? '—' : formatGap(p.gapBehind))
    : 'SOLO — BEAT YOUR GHOST';
  text(ctx, gapLine, FIELD_W / 2, 80, 13, '#e8eef7', 'center');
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
  const rowH = 19;
  panel(ctx, x, y, w, 26 + race.cars.length * rowH);
  text(ctx, 'POSITIONS', x + 10, y + 17, 11, '#9fd8ff');
  const sorted = race.standings || race.cars;
  sorted.forEach((car, i) => {
    const ry = y + 26 + i * rowH;
    if (car.isPlayer) { ctx.fillStyle = 'rgba(255,210,63,0.18)'; ctx.fillRect(x + 4, ry - 3, w - 8, rowH); }
    text(ctx, String(i + 1), x + 12, ry + 11, 12, '#ffffff');
    ctx.fillStyle = car.def.color;
    ctx.fillRect(x + 28, ry + 2, 10, 9);
    text(ctx, car.driverName, x + 44, ry + 11, 12, car.isPlayer ? '#ffd23f' : '#e8eef7');
    const gap = i === 0 ? 'LEADER' : formatGap(car.gapAhead == null ? null : cumulativeGap(sorted, i));
    text(ctx, gap, x + w - 10, ry + 11, 11, '#8fa3bd', 'right');
  });
}
function cumulativeGap(sorted, i) {
  return Math.abs(sorted[0].totalProgress - sorted[i].totalProgress) / 175;
}

function drawSpeedReadout(ctx, race) {
  const p = race.player;
  const x = FIELD_W - 240, y = FIELD_H - 122;
  panel(ctx, x, y, 228, 110);
  text(ctx, String(p.speedKmh), x + 150, y + 62, 54, p.surging ? '#7df9ff' : '#ffffff', 'right');
  text(ctx, 'km/h', x + 158, y + 62, 16, '#9fd8ff');
  const frac = clamp(p.speed / (p.def.topSpeed * 1.24), 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 14, y + 78, 200, 10);
  ctx.fillStyle = p.surging ? '#22d3ee' : (frac > 0.85 ? '#ff7a1a' : '#37c978');
  ctx.fillRect(x + 14, y + 78, 200 * frac, 10);
  text(ctx, p.def.name.toUpperCase(), x + 14, y + 24, 11, '#9fd8ff');
  if (p.offTrack) text(ctx, 'OFF TRACK!', x + 214, y + 24, 12, '#ff8c42', 'right');
}

export function drawSurgeMeter(ctx, race) {
  const p = race.player;
  const x = 12, y = FIELD_H - 108;
  panel(ctx, x, y, 308, 96);
  // Title and status stack on separate lines so the longest status
  // ('DRAFT A RIVAL TO CHARGE') can never run into the title.
  text(ctx, 'SLIPSTREAM SURGE', x + 14, y + 19, 13, '#7df9ff');
  const full = p.surgeMeter >= 0.999;
  const state = p.surging ? 'SURGE!' : full ? 'SPACE = SURGE!' : p.drafting ? 'DRAFTING…' : p.boostTime > 0 ? 'DRIFT BOOST' : p.drifting ? 'DRIFTING…' : 'DRAFT A RIVAL TO CHARGE';
  text(ctx, state, x + 14, y + 34, 11, full || p.surging ? '#ffd23f' : '#c9d4e4');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 14, y + 40, 280, 14);
  const grad = ctx.createLinearGradient(x + 14, 0, x + 294, 0);
  grad.addColorStop(0, '#2563eb'); grad.addColorStop(0.7, '#22d3ee'); grad.addColorStop(1, '#a5f3fc');
  ctx.fillStyle = grad;
  ctx.fillRect(x + 14, y + 40, 280 * clamp(p.surgeMeter, 0, 1), 14);
  if (full && Math.floor(race.time * 5) % 2 === 0) {
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 13, y + 39, 282, 16);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 14 + i * 70, y + 40); ctx.lineTo(x + 14 + i * 70, y + 54); ctx.stroke();
  }
  text(ctx, 'Draft cone behind a rival fills the meter · brake+steer drifts', x + 14, y + 70, 10.5, '#8fa3bd', 'left', false);
  text(ctx, 'WASD/arrows drive · Space surge · Shift drift · R reset · P pause', x + 14, y + 85, 10.5, '#8fa3bd', 'left', false);
}

export function drawStartLights(ctx, race) {
  const cx = FIELD_W / 2, cy = 210;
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
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(b.text, FIELD_W / 2 + 3, 163);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(b.text, FIELD_W / 2, 160);
    if (b.sub) text(ctx, b.sub, FIELD_W / 2, 188, 16, '#ffffff', 'center');
  }
  if (race.popup && race.time < race.popup.until) {
    const label = race.popup.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 36;
    panel(ctx, FIELD_W / 2 - w / 2, 100, w, 34, 0.8);
    text(ctx, label, FIELD_W / 2, 123, 20, label === 'SURGE!' ? '#7df9ff' : '#ffd23f', 'center');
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
  text(ctx, '8 CARS · 6 TRACKS · 3 MODES — GRAND PRIX · CHAMPIONSHIP · TIME TRIAL', FIELD_W / 2, 224, 15, '#ffd23f', 'center');
  const modes = [
    ['grandprix', 'GRAND PRIX', '3 laps vs 7 AI rivals'],
    ['championship', 'CHAMPIONSHIP', '6 rounds · points 10-6-4-3-2-1'],
    ['timetrial', 'TIME TRIAL', 'Solo vs your best-lap ghost'],
  ];
  modes.forEach(([id, label, sub], i) => {
    button(ctx, ui, 'mode:' + id, FIELD_W / 2 - 240, 268 + i * 92, 480, 72, label, ui.selMode === id, sub);
  });
  text(ctx, 'WASD / arrows drive · Space = SURGE · Shift or S = brake-drift · R reset · P pause · M mute · mouse works in menus', FIELD_W / 2, 580, 13, '#8fa3bd', 'center', false);
  text(ctx, 'Brake early for hairpins — too much speed understeers wide. Clean drifts pay a boost.', FIELD_W / 2, 606, 13, '#8fa3bd', 'center', false);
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
    text(ctx, track.name, x + cw / 2, y + 158, 18, sel ? '#ffd23f' : '#ffffff', 'center');
    text(ctx, track.sub, x + cw / 2, y + 180, 12, '#9fd8ff', 'center', false);
    text(ctx, (track.length / 1000).toFixed(2) + ' km · ' + (ui.selMode === 'timetrial' ? 'unlimited laps' : '3 laps'), x + cw / 2, y + 200, 12, '#8fa3bd', 'center', false);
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

// Compact results strip shown over the live finish-line scene: final order,
// times and best laps, while the gantry and confetti stay in frame.
export function drawFinishPanel(ctx, race) {
  const results = race.results || race.standings || race.cars;
  const w = 560, rowH = 24;
  const x = FIELD_W / 2 - w / 2, y = FIELD_H - 64 - results.length * rowH;
  panel(ctx, x, y, w, 40 + results.length * rowH, 0.88);
  text(ctx, 'RESULTS — ' + race.track.name.toUpperCase(), x + w / 2, y + 24, 15, '#ffd23f', 'center');
  results.forEach((car, i) => {
    const ry = y + 40 + i * rowH;
    if (car.isPlayer) { ctx.fillStyle = 'rgba(255,210,63,0.18)'; ctx.fillRect(x + 4, ry - 4, w - 8, rowH); }
    text(ctx, 'P' + (i + 1), x + 16, ry + 13, 13, '#ffffff');
    ctx.fillStyle = car.def.color; ctx.fillRect(x + 52, ry + 3, 12, 10);
    text(ctx, car.driverName, x + 74, ry + 13, 13, car.isPlayer ? '#ffd23f' : '#e8eef7');
    text(ctx, car.def.name, x + 160, ry + 13, 12, '#c9d4e4', 'left', false);
    const t = car.finishTime != null
      ? (i === 0 ? formatLapTime(car.finishTime) : formatGap(car.finishTime - results[0].finishTime))
      : 'on track';
    text(ctx, t, x + 360, ry + 13, 12, '#e8eef7');
    text(ctx, 'best ' + formatLapTime(car.bestLap), x + w - 16, ry + 13, 12, '#8fa3bd', 'right');
  });
}

