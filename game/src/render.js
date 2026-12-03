// render.js — draws the SLIPSTREAM SURGE world: themed ground and scenery,
// the road with kerbs and braking boards, the start gantry with its
// checkered line, skid marks, cars, smoke/sparks/confetti, and a camera
// that follows the player with lookahead and a touch of speed zoom-out.
import { FIELD_W, FIELD_H, CAM_LOOKAHEAD, CAM_ZOOM_FAST } from './config.js';
import { clamp } from './random.js';
import { pointAtS, sectorGateS } from './tracks.js';
import { drawCarShape } from './cars.js';
import { ghostAt } from './race.js';
import { rainStreaksForView, roadSheen } from './weather.js';
import { SECTOR_LABELS } from './sectors.js';

export function computeCamera(race, focus) {
  const car = focus || race.player;
  const speedFrac = clamp(car.speed / car.def.topSpeed, 0, 1);
  const zoom = 1 - (1 - CAM_ZOOM_FAST) * speedFrac * speedFrac;
  let x = car.x + car.vx * CAM_LOOKAHEAD;
  let y = car.y + car.vy * CAM_LOOKAHEAD;
  if (race.shake > 0) {
    const amp = race.shake * 26;
    x += Math.sin(race.time * 91) * amp;
    y += Math.cos(race.time * 113) * amp;
  }
  return { x, y, zoom };
}

function viewRect(cam) {
  const w = FIELD_W / cam.zoom, h = FIELD_H / cam.zoom;
  return { x0: cam.x - w / 2 - 90, y0: cam.y - h / 2 - 90, x1: cam.x + w / 2 + 90, y1: cam.y + h / 2 + 90 };
}

export function drawWorld(ctx, race, cam) {
  const track = race.track;
  const view = viewRect(cam);
  ctx.save();
  ctx.translate(FIELD_W / 2, FIELD_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, track, view);
  drawScenery(ctx, track, view, false);
  drawTrackSurface(ctx, track);
  drawBrakeWindowZone(ctx, race, view);
  drawPitLane(ctx, track, view);
  drawSectorGates(ctx, track, view);
  drawSkidMarks(ctx, race, view);
  drawBrakingBoards(ctx, track, view);
  drawStartGantry(ctx, race);
  drawScenery(ctx, track, view, true);
  drawParticles(ctx, race, view, 'under');
  drawCars(ctx, race);
  drawParticles(ctx, race, view, 'over');
  drawRain(ctx, race, view);
  ctx.restore();
  drawSpeedLines(ctx, race);
}

function drawGround(ctx, track, view) {
  ctx.fillStyle = track.theme.ground;
  ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  if (!track._dots) {
    track._dots = [];
    let a = 1234567;
    const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
    for (let i = 0; i < 900; i++) {
      track._dots.push({
        x: track.bounds.minX - 500 + rnd() * (track.bounds.maxX - track.bounds.minX + 1000),
        y: track.bounds.minY - 500 + rnd() * (track.bounds.maxY - track.bounds.minY + 1000),
        r: 3 + rnd() * 9,
      });
    }
  }
  ctx.fillStyle = track.theme.ground2;
  ctx.globalAlpha = 0.5;
  for (const d of track._dots) {
    if (d.x < view.x0 || d.x > view.x1 || d.y < view.y0 || d.y > view.y1) continue;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function offsetPath(ctx, track, offset) {
  const sm = track.samples;
  ctx.beginPath();
  for (let i = 0; i <= sm.length; i++) {
    const p = sm[i % sm.length];
    const x = p.x + p.nx * offset, y = p.y + p.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawTrackSurface(ctx, track) {
  const w = track.width;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Shoulder, then asphalt.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = w + 16;
  offsetPath(ctx, track, 0); ctx.stroke();
  ctx.strokeStyle = track.theme.road; ctx.lineWidth = w;
  offsetPath(ctx, track, 0); ctx.stroke();
  if (track.weather === 'rain') {
    // Wet sheen: a pale reflective band down the middle of the road.
    ctx.strokeStyle = 'rgba(170,205,235,0.20)'; ctx.lineWidth = w * 0.55;
    offsetPath(ctx, track, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,225,250,0.10)'; ctx.lineWidth = w * 0.9;
    offsetPath(ctx, track, 0); ctx.stroke();
  }
  // Kerbs on the bends, alternating colors along each run.
  const sm = track.samples;
  ctx.lineWidth = 9;
  for (const run of track.kerbRuns) {
    for (const side of [-1, 1]) {
      let flip = false;
      for (let i = 0; i < sm.length; i++) {
        const p = sm[i];
        if (p.s < run.from || p.s > run.to) continue;
        const q = sm[(i + 1) % sm.length];
        ctx.strokeStyle = flip ? track.theme.kerbB : track.theme.kerbA;
        ctx.beginPath();
        ctx.moveTo(p.x + p.nx * side * (w / 2 + 3), p.y + p.ny * side * (w / 2 + 3));
        ctx.lineTo(q.x + q.nx * side * (w / 2 + 3), q.y + q.ny * side * (w / 2 + 3));
        ctx.stroke();
        if (i % 2 === 0) flip = !flip;
      }
    }
  }
  // Edge lines + center dashes.
  ctx.strokeStyle = track.theme.edge; ctx.lineWidth = 3.5;
  offsetPath(ctx, track, -w / 2 + 3); ctx.stroke();
  offsetPath(ctx, track, w / 2 - 3); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
  ctx.setLineDash([24, 30]);
  offsetPath(ctx, track, 0); ctx.stroke();
  ctx.setLineDash([]);
  drawCheckeredLine(ctx, track);
}

export function drawCheckeredLine(ctx, track) {
  // Sit just past the gantry banner (which is 22 units deep at s=0) so the
  // checkered strip stays readable instead of hiding underneath it.
  const p = pointAtS(track, 32);
  const w = track.width;
  const cols = 8, rows = 3, cell = w / cols, depth = 18;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f8f8' : '#15161a';
      ctx.fillRect(-depth / 2 + r * (depth / rows), -w / 2 + c * cell, depth / rows, cell);
    }
  }
  ctx.restore();
}

export function drawStartGantry(ctx, race) {
  const track = race.track;
  const p = pointAtS(track, 0);
  const w = track.width;
  // Two posts at the road edges with a beam across — drawn in road space.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  ctx.fillStyle = '#23262e';
  ctx.fillRect(-6, -w / 2 - 22, 12, 18);
  ctx.fillRect(-6, w / 2 + 4, 12, 18);
  ctx.fillStyle = '#2c3038';
  ctx.fillRect(-5, -w / 2 - 14, 10, w + 28);
  ctx.restore();
  // The banner is an upright sign board beside the road on the pit side,
  // clear of the racing surface: track name + mode readable at a glance,
  // never rotated along the road and never covering the cars. Anchored
  // 295 units down-track so the board and its start lights clear the
  // top-left HUD panel, the position-change pill and the grid name
  // labels in every camera framing.
  const signW = 290, signH = 50;
  const side = track.pitLane ? track.pitLane.side : 1;
  const cx = p.x + p.tx * 295 + p.nx * side * (w / 2 + 173);
  const cy = p.y + p.ty * 295 + p.ny * side * (w / 2 + 173);
  const sx = cx - signW / 2, sy = cy - signH / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.roundRect(sx + 3, sy + 4, signW, signH, 9); ctx.fill();
  ctx.fillStyle = '#141922';
  ctx.beginPath(); ctx.roundRect(sx, sy, signW, signH, 9); ctx.fill();
  ctx.strokeStyle = track.theme.accent; ctx.lineWidth = 3; ctx.stroke();
  // Checkered strip along the bottom edge of the sign.
  const cell = 13;
  for (let i = 0; i * cell < signW - 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8f8f8' : '#15161a';
    ctx.fillRect(sx + 8 + i * cell, sy + signH - 12, cell, 7);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(track.name.toUpperCase() + ' — ' + race.mode.name.toUpperCase(), cx, sy + 16);
  // Start lights: a row of five lamps under the sign, facing the grid.
  const racing = race.phase !== 'lights';
  const ly = sy + signH + 14;
  ctx.fillStyle = '#1b1e26';
  ctx.beginPath(); ctx.roundRect(cx - 72, ly - 12, 144, 24, 7); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const lx = cx - 48 + i * 24;
    ctx.beginPath(); ctx.arc(lx, ly, 8, 0, Math.PI * 2);
    ctx.fillStyle = racing ? '#2fe07a' : (i < race.lightsLit ? '#ff3b30' : '#3a3f47');
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
}

// The green brake window painted on the road itself: a translucent
// band across the braking zone nearest the player, so "brake here"
// reads at racing speed and in a still screenshot.
function drawBrakeWindowZone(ctx, race, view) {
  const track = race.track;
  const p = race.player;
  if (!p || !p.brakes) return;
  // Show the zone being approached, or the zone just hit while its
  // boost payout is still fresh in the frame.
  let cornerS;
  if (p.brakes.hitFlash > 0 && p.brakes.lastZoneS >= 0 && (p.brakes.distToCorner == null || p.brakes.distToCorner > 340)) {
    cornerS = p.brakes.lastZoneS;
  } else if (p.brakes.distToCorner != null && p.brakes.distToCorner <= 340) {
    cornerS = p.near.s + p.brakes.distToCorner;
  } else return;
  const w = track.width;
  const lit = p.brakes.inWindow || p.brakes.hitFlash > 0;
  ctx.fillStyle = lit ? 'rgba(55,224,139,0.30)' : 'rgba(55,224,139,0.16)';
  ctx.beginPath();
  let first = true;
  for (let s = cornerS - 190; s <= cornerS - 70; s += 14) {
    const q = pointAtS(track, s);
    const x = q.x - q.nx * (w / 2 - 4), y = q.y - q.ny * (w / 2 - 4);
    if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
  }
  for (let s = cornerS - 70; s >= cornerS - 190; s -= 14) {
    const q = pointAtS(track, s);
    ctx.lineTo(q.x + q.nx * (w / 2 - 4), q.y + q.ny * (w / 2 - 4));
  }
  ctx.closePath();
  ctx.fill();
  // Window entry/exit lines across the road.
  ctx.strokeStyle = lit ? '#37e08b' : 'rgba(55,224,139,0.6)';
  ctx.lineWidth = 3;
  for (const s of [cornerS - 190, cornerS - 70]) {
    const q = pointAtS(track, s);
    ctx.beginPath();
    ctx.moveTo(q.x - q.nx * w / 2, q.y - q.ny * w / 2);
    ctx.lineTo(q.x + q.nx * w / 2, q.y + q.ny * w / 2);
    ctx.stroke();
  }
}

function drawBrakingBoards(ctx, track, view) {
  // Boards are always drawn upright (the camera never rotates), standing
  // outside the road edge on a short post — 150 and 75 read correctly
  // on both sides of every corner.
  for (const b of track.brakingBoards) {
    if (b.x < view.x0 || b.x > view.x1 || b.y < view.y0 || b.y > view.y1) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(2, 16, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c3038'; ctx.fillRect(-2.5, 2, 5, 14);
    ctx.fillStyle = '#f7f3ea'; ctx.strokeStyle = '#15161a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-21, -20, 42, 24, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d93b3b';
    ctx.fillRect(-21, -20, 42, 5);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, 0, -6);
    ctx.restore();
  }
}

function drawPitLane(ctx, track, view) {
  const pit = track.pitLane;
  if (!pit) return;
  const mid = pointAtS(track, -110);
  if (mid.x < view.x0 - 400 || mid.x > view.x1 + 400 || mid.y < view.y0 - 400 || mid.y > view.y1 + 400) return;
  // Pit strip: a paved lane parallel to the start straight.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = '#4a4f58'; ctx.lineWidth = 44;
  ctx.beginPath();
  for (let s = pit.fromS; s <= pit.toS; s += 24) {
    const p = pointAtS(track, s);
    const x = p.x + p.nx * pit.side * pit.lat, y = p.y + p.ny * pit.side * pit.lat;
    if (s === pit.fromS) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.5;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  for (let s = pit.fromS; s <= pit.toS; s += 24) {
    const p = pointAtS(track, s);
    const x = p.x + p.nx * pit.side * pit.lat, y = p.y + p.ny * pit.side * pit.lat;
    if (s === pit.fromS) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // Pit boxes by the gantry + an upright PIT sign.
  for (let i = 0; i < 3; i++) {
    const p = pointAtS(track, pit.boxFromS + 14 + i * 36);
    const x = p.x + p.nx * pit.side * pit.lat, y = p.y + p.ny * pit.side * pit.lat;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5;
    ctx.strokeRect(-16, -17, 32, 34);
    ctx.restore();
  }
  const sp = pointAtS(track, pit.boxFromS - 26);
  const signX = sp.x + sp.nx * pit.side * (pit.lat + 34);
  const signY = sp.y + sp.ny * pit.side * (pit.lat + 34);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.roundRect(signX - 34, signY - 15, 68, 30, 5); ctx.fill();
  ctx.strokeStyle = '#15161a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#15161a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('PIT ▸', signX, signY + 1);
}

function drawSectorGates(ctx, track, view) {
  for (let gate = 1; gate <= 3; gate++) {
    const p = pointAtS(track, sectorGateS(track, gate));
    if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) continue;
    const w = track.width;
    // Gate line across the road + pylons at both edges.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(p.x - p.nx * w / 2, p.y - p.ny * w / 2);
    ctx.lineTo(p.x + p.nx * w / 2, p.y + p.ny * w / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const side of [-1, 1]) {
      const x = p.x + p.nx * side * (w / 2 + 12), y = p.y + p.ny * side * (w / 2 + 12);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0b2a3a'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    // Upright S1/S2/S3 board beside the gate.
    const bx = p.x + p.nx * (w / 2 + 30), by = p.y + p.ny * (w / 2 + 30);
    ctx.fillStyle = '#0e2a3a';
    ctx.beginPath(); ctx.roundRect(bx - 19, by - 13, 38, 26, 4); ctx.fill();
    ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#a5f3fc';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(SECTOR_LABELS[gate - 1], bx, by + 1);
  }
}

function drawRain(ctx, race, view) {
  if (!roadSheen(race)) return;
  const streaks = rainStreaksForView(race, view);
  ctx.strokeStyle = 'rgba(190,220,250,0.5)';
  ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of streaks) {
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.len * 0.35, s.y + s.len);
  }
  ctx.stroke();
}

function drawScenery(ctx, track, view, tallOnly) {
  for (const s of track.scenery) {
    if (s.x < view.x0 - 60 || s.x > view.x1 + 60 || s.y < view.y0 - 60 || s.y > view.y1 + 60) continue;
    const tall = s.kind === 'tree' || s.kind === 'pine' || s.kind === 'blossom' || s.kind === 'building' || s.kind === 'lamp' || s.kind === 'sign';
    if (tall !== tallOnly) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    const z = s.size;
    if (s.kind === 'tree' || s.kind === 'pine' || s.kind === 'blossom') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(3, 4, z * 0.62, z * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = s.kind === 'blossom' ? (s.shade > 0.5 ? '#f2a7c3' : '#e98bb0') : (s.shade > 0.5 ? '#2e7d46' : '#276b3b');
      ctx.beginPath(); ctx.arc(0, 0, z * 0.58, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(-z * 0.16, -z * 0.16, z * 0.3, 0, Math.PI * 2); ctx.fill();
      if (s.kind === 'pine') {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath(); ctx.arc(0, 0, z * 0.3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (s.kind === 'rock' || s.kind === 'mesa') {
      ctx.fillStyle = track.theme.scenery === 'canyon' ? '#7d3f1d' : '#8a8f96';
      ctx.beginPath();
      ctx.moveTo(-z * 0.6, z * 0.3); ctx.lineTo(-z * 0.2, -z * 0.45); ctx.lineTo(z * 0.45, -z * 0.3);
      ctx.lineTo(z * 0.62, z * 0.32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.beginPath(); ctx.moveTo(-z * 0.2, -z * 0.45); ctx.lineTo(z * 0.45, -z * 0.3); ctx.lineTo(z * 0.1, z * 0.05); ctx.closePath(); ctx.fill();
    } else if (s.kind === 'cactus') {
      ctx.strokeStyle = '#2e7d46'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, z * 0.4); ctx.lineTo(0, -z * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -z * 0.1); ctx.lineTo(-z * 0.3, -z * 0.1); ctx.lineTo(-z * 0.3, -z * 0.32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, z * 0.05); ctx.lineTo(z * 0.3, z * 0.05); ctx.lineTo(z * 0.3, -z * 0.2); ctx.stroke();
    } else if (s.kind === 'water') {
      ctx.fillStyle = '#2b6cb0';
      ctx.beginPath(); ctx.ellipse(0, 0, z * 1.25, z * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, z * 0.8, z * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (s.kind === 'dune' || s.kind === 'snow') {
      ctx.fillStyle = s.kind === 'snow' ? 'rgba(255,255,255,0.75)' : 'rgba(255,240,200,0.5)';
      ctx.beginPath(); ctx.ellipse(0, 0, z * 1.3, z * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'building') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-z * 0.6 + 4, -z * 0.5 + 5, z * 1.2, z);
      ctx.fillStyle = track.theme.scenery === 'neon' ? '#232839' : '#c8b8a2';
      ctx.fillRect(-z * 0.6, -z * 0.5, z * 1.2, z);
      ctx.fillStyle = track.theme.scenery === 'neon' ? '#ffd76a' : 'rgba(70,90,110,0.8)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-z * 0.42 + (i % 2) * z * 0.45, -z * 0.32 + Math.floor(i / 2) * z * 0.4, z * 0.24, z * 0.2);
    } else if (s.kind === 'sign') {
      ctx.fillStyle = '#232839'; ctx.fillRect(-2, -4, 4, 16);
      ctx.fillStyle = s.shade > 0.5 ? '#ff2e88' : '#22d3ee';
      ctx.fillRect(-z * 0.55, -z * 0.42, z * 1.1, z * 0.42);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(-z * 0.42, -z * 0.28, z * 0.84, 3);
    } else if (s.kind === 'lamp') {
      ctx.fillStyle = '#2c3038'; ctx.fillRect(-2, -6, 4, 14);
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath(); ctx.arc(0, -8, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,233,163,0.18)';
      ctx.beginPath(); ctx.arc(0, -8, 16, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawSkidMarks(ctx, race, view) {
  ctx.strokeStyle = 'rgba(18,18,22,0.55)';
  ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of race.skids) {
    if (s.x1 < view.x0 || s.x1 > view.x1 || s.y1 < view.y0 || s.y1 > view.y1) continue;
    ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2);
  }
  ctx.stroke();
}

function drawCars(ctx, race) {
  if (race.mode.id === 'timetrial') {
    const g = ghostAt(race, race.ghost.lapT);
    if (g) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.translate(g.x, g.y); ctx.rotate(g.angle);
      drawCarShape(ctx, race.player.def, 0, false);
      ctx.restore();
    }
  }
  const sorted = race.cars.slice().sort((a, b) => a.y - b.y);
  for (const car of sorted) {
    // Draft streaks: wind lines from the rival ahead into the drafting car.
    if (car.drafting && car.draftTarget) {
      ctx.strokeStyle = 'rgba(160,230,255,0.85)';
      ctx.lineWidth = 3;
      const t = car.draftTarget;
      for (const off of [-11, 0, 11]) {
        const nx = -Math.sin(car.angle), ny = Math.cos(car.angle);
        ctx.beginPath();
        ctx.moveTo(t.x - Math.cos(t.angle) * 24 + nx * off, t.y - Math.sin(t.angle) * 24 + ny * off);
        ctx.lineTo(car.x + Math.cos(car.angle) * 26 + nx * off * 0.6, car.y + Math.sin(car.angle) * 26 + ny * off * 0.6);
        ctx.stroke();
      }
    }
    // BRAKE BOOST: green streaks streaming past a car cashing in a
    // brake-window hit — the reward is visible in a still frame.
    if (car.brakes && car.brakes.boostTime > 0) {
      ctx.strokeStyle = 'rgba(55,224,139,0.92)';
      ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
      const nx = -fy, ny = fx;
      for (const off of [-21, -11, 11, 21]) {
        ctx.beginPath();
        ctx.moveTo(car.x + fx * 30 + nx * off, car.y + fy * 30 + ny * off);
        ctx.lineTo(car.x - fx * 48 + nx * off, car.y - fy * 48 + ny * off);
        ctx.stroke();
      }
    }
    // Hot brakes glow: orange discs at the wheels once thermal
    // climbs toward fade, so a LATE braker's trouble reads visually.
    if (car.brakes && car.brakes.thermal > 55) {
      const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
      const nx = -fy, ny = fx;
      const glow = Math.min(1, (car.brakes.thermal - 55) / 45);
      ctx.fillStyle = 'rgba(255,110,40,' + (0.35 + 0.45 * glow).toFixed(3) + ')';
      for (const [lx, ly] of [[15, -12], [15, 12], [-15, -12], [-15, 12]]) {
        ctx.beginPath();
        ctx.arc(car.x + fx * lx + nx * ly, car.y + fy * lx + ny * ly, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Surge wind: bright streaks streaming past a surging car.
    if (car.surging) {
      ctx.strokeStyle = 'rgba(125,249,255,0.9)';
      ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
      const nx = -fy, ny = fx;
      for (const off of [-20, -10, 10, 20]) {
        ctx.beginPath();
        ctx.moveTo(car.x + fx * 30 + nx * off, car.y + fy * 30 + ny * off);
        ctx.lineTo(car.x - fx * 46 + nx * off, car.y - fy * 46 + ny * off);
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    drawCarShape(ctx, car.def, car.steerVis, car.braking);
    ctx.restore();
  }
  drawCarLabels(ctx, race);
}

// Labels only for the player and the two nearest rivals, each on a pill
// with a leader line to its car. Pills are pushed apart until none
// overlap, so a pack never becomes a stack of unreadable name tags.
function drawCarLabels(ctx, race) {
  const player = race.player;
  const rivals = race.cars.filter((c) => !c.isPlayer)
    .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))
    .slice(0, 2);
  const labeled = [player, ...rivals];
  ctx.font = 'bold 12.5px system-ui, sans-serif';
  const pills = labeled.map((car, i) => {
    const label = car.driverName + ' P' + car.position;
    const w = ctx.measureText(label).width + 22;
    if (race.phase === 'lights') {
      // On the grid, pills sit ahead of each car's nose, toward the
      // start line: the space above the grid belongs to the gantry
      // sign, its lights and the braking boards.
      const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
      return { car, label, w, h: 19, x: car.x + fx * 46, y: car.y + fy * 46, ax: car.x + fx * 22, ay: car.y + fy * 22 };
    }
    // Player pill sits highest; rivals stagger outward from their cars.
    const lift = car.isPlayer ? 58 : 46 + i * 8;
    const side = car.x >= player.x ? 1 : -1;
    return { car, label, w, h: 19, x: car.x + (car.isPlayer ? 0 : side * 14), y: car.y - lift, ax: car.x, ay: car.y - 14 };
  });
  // Anti-collision: nudge overlapping pills apart horizontally, then up.
  for (let iter = 0; iter < 24; iter++) {
    let moved = false;
    for (let i = 0; i < pills.length; i++) {
      for (let j = i + 1; j < pills.length; j++) {
        const a = pills[i], b = pills[j];
        const overlapX = (a.w + b.w) / 2 + 4 - Math.abs(a.x - b.x);
        const overlapY = a.h + 3 - Math.abs(a.y - b.y);
        if (overlapX > 0 && overlapY > 0) {
          const push = overlapX / 2 + 2;
          const dir = a.x <= b.x ? 1 : -1;
          a.x -= dir * push; b.x += dir * push;
          b.y -= 6;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  for (const pill of pills) {
    const car = pill.car;
    // Leader line from pill to car roof.
    ctx.strokeStyle = car.isPlayer ? 'rgba(255,210,63,0.9)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pill.x, pill.y + pill.h / 2);
    ctx.lineTo(pill.ax, pill.ay);
    ctx.stroke();
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#ffffff';
    ctx.beginPath(); ctx.arc(pill.ax, pill.ay, 2.6, 0, Math.PI * 2); ctx.fill();
    // Pill with a car-color dot.
    ctx.fillStyle = 'rgba(8,11,18,0.82)';
    ctx.beginPath(); ctx.roundRect(pill.x - pill.w / 2, pill.y - pill.h / 2, pill.w, pill.h, 6); ctx.fill();
    ctx.strokeStyle = car.isPlayer ? '#ffd23f' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = car.isPlayer ? 2 : 1.2; ctx.stroke();
    ctx.fillStyle = car.def.color;
    ctx.beginPath(); ctx.arc(pill.x - pill.w / 2 + 10, pill.y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pill.label, pill.x + 5, pill.y + 1);
    if (car.isPlayer) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 30); ctx.lineTo(car.x - 7, car.y - 39); ctx.lineTo(car.x + 7, car.y - 39);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawParticles(ctx, race, view, layer) {
  for (const p of race.particles) {
    if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) continue;
    const t = p.life / p.maxLife;
    if (p.kind === 'smoke' && layer === 'under') {
      ctx.fillStyle = 'rgba(225,225,230,' + (0.5 * (1 - t)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'spray' && layer === 'under') {
      ctx.fillStyle = 'rgba(200,228,250,' + (0.55 * (1 - t)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'spark' && layer === 'over') {
      ctx.strokeStyle = 'rgba(255,190,60,' + (1 - t).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
    } else if (p.kind === 'turb' && layer === 'under') {
      // Dirty-air turbulence: gray swirl arcs boiling off the car ahead.
      ctx.strokeStyle = 'rgba(200,205,215,' + (0.6 * (1 - t)).toFixed(3) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, p.rot, p.rot + 4.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.55, p.rot + 2, p.rot + 5.6);
      ctx.stroke();
    } else if (p.kind === 'bstreak' && layer === 'over') {
      ctx.strokeStyle = 'rgba(120,255,180,' + (0.85 * (1 - t)).toFixed(3) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - Math.cos(p.angle) * p.size, p.y - Math.sin(p.angle) * p.size); ctx.stroke();
    } else if (p.kind === 'streak' && layer === 'over') {
      ctx.strokeStyle = 'rgba(190,240,255,' + (0.85 * (1 - t)).toFixed(3) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - Math.cos(p.angle) * p.size, p.y - Math.sin(p.angle) * p.size); ctx.stroke();
    } else if (p.kind === 'confetti' && layer === 'over') {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = 1 - t * 0.6;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

// Screen-space wind at the frame edges: speed you can see in a still image.
function drawSpeedLines(ctx, race) {
  const car = race.player;
  const frac = clamp(car.speed / car.def.topSpeed, 0, 1);
  if (frac < 0.5 && !car.surging) return;
  const intensity = car.surging ? 1 : (frac - 0.5) / 0.5;
  ctx.strokeStyle = car.surging
    ? 'rgba(165,243,252,' + (0.55 * intensity).toFixed(3) + ')'
    : 'rgba(255,255,255,' + (0.4 * intensity).toFixed(3) + ')';
  ctx.lineWidth = car.surging ? 3.4 : 2.4;
  ctx.lineCap = 'round';
  const cx = FIELD_W / 2, cy = FIELD_H / 2;
  const count = car.surging ? 22 : 14;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(race.time * 3 + i) * 0.06;
    const r0 = 310 + (i % 3) * 55, len = 70 + intensity * 130;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.62);
    ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len) * 0.62);
    ctx.stroke();
  }
}
