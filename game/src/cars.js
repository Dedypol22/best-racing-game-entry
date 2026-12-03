// cars.js — the eight SLIPSTREAM SURGE machines. Each has a distinct drawn
// silhouette (wedge, coupe, roadster, pickup, hatch, prototype, classic,
// kart) and its own handling: top speed, acceleration, grip, drift factor.
// The player picks one; the AI field races the other seven.
export const CARS = [
  { id: 'wedge', name: 'Vortex Wedge', silhouette: 'wedge', color: '#ff7a1a', trim: '#1c1c22', topSpeed: 262, accel: 118, grip: 0.86, driftFactor: 0.8, blurb: 'Top-speed dart. Fastest on straights, nervous in hairpins.' },
  { id: 'coupe', name: 'Harbor Coupe', silhouette: 'coupe', color: '#2f7fe0', trim: '#e8f2ff', topSpeed: 248, accel: 122, grip: 1.0, driftFactor: 0.9, blurb: 'Balanced all-rounder with honest, friendly grip.' },
  { id: 'roadster', name: 'Sakura Roadster', silhouette: 'roadster', color: '#e2547a', trim: '#fff0f4', topSpeed: 244, accel: 126, grip: 0.95, driftFactor: 1.25, blurb: 'Open-top slider. Drifts early, boosts often.' },
  { id: 'pickup', name: 'Dune Pickup', silhouette: 'pickup', color: '#e0a32f', trim: '#3a2c14', topSpeed: 238, accel: 112, grip: 0.92, driftFactor: 0.7, blurb: 'Heavy hauler. Shrugs off grass and gravel.' },
  { id: 'hatch', name: 'Metro Hatch', silhouette: 'hatch', color: '#37c978', trim: '#0e2a1a', topSpeed: 240, accel: 130, grip: 1.04, driftFactor: 1.0, blurb: 'Nimble city hatch. Brakes late, turns on a coin.' },
  { id: 'prototype', name: 'Neon Prototype', silhouette: 'prototype', color: '#8b5cf6', trim: '#22d3ee', topSpeed: 258, accel: 124, grip: 1.08, driftFactor: 0.85, blurb: 'Downforce monster. Corners like it is on rails.' },
  { id: 'classic', name: 'Summit Classic', silhouette: 'classic', color: '#c93b3b', trim: '#f6e8c8', topSpeed: 242, accel: 116, grip: 0.9, driftFactor: 1.35, blurb: 'Old-school grand tourer. Loves a long slide.' },
  { id: 'kart', name: 'Pocket Kart', silhouette: 'kart', color: '#f5d90a', trim: '#20242c', topSpeed: 232, accel: 138, grip: 1.12, driftFactor: 1.15, blurb: 'Tiny rocket. Slowest top end, quickest everywhere else.' },
];

export const DRIVER_NAMES = ['YOU', 'MARA', 'KENJI', 'LOLA', 'DIEGO', 'INES', 'OTTO', 'SABLE'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wheels(ctx, len, wid, steer, exposed) {
  const wx = len * 0.33, wy = wid * (exposed ? 0.58 : 0.53);
  for (const [sx, sy, st] of [[1, -1, steer], [1, 1, steer], [-1, -1, 0], [-1, 1, 0]]) {
    ctx.save();
    ctx.translate(sx * wx, sy * wy);
    ctx.rotate(st * 0.5);
    ctx.fillStyle = '#101216';
    rr(ctx, -7, -4, 14, 8, 3); ctx.fill();
    ctx.fillStyle = '#c8ccd4'; // hub so the wheel reads at screenshot size
    ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function rearWing(ctx, len, wid, color, big) {
  const w = wid * (big ? 1.18 : 1.02);
  ctx.fillStyle = color;
  ctx.fillRect(-len * 0.58, -w / 2, len * 0.1, w); // wing plane
  ctx.fillStyle = 'rgba(10,10,14,0.65)';
  ctx.fillRect(-len * 0.58, -w / 2, len * 0.1, 2.4); // endplates
  ctx.fillRect(-len * 0.58, w / 2 - 2.4, len * 0.1, 2.4);
  ctx.fillRect(-len * 0.5, -1.4, len * 0.1, 2.8); // mount
}

function glassCabin(ctx, x, w, h) {
  ctx.fillStyle = '#16283f';
  rr(ctx, x, -h / 2, w, h, 5); ctx.fill();
  ctx.fillStyle = 'rgba(170,220,255,0.55)';
  rr(ctx, x + w * 0.55, -h / 2 + 2, w * 0.32, h - 4, 3); ctx.fill(); // windscreen shine
}

// Draws one car centered at the origin, nose pointing +x. Caller translates
// and rotates. `steer` (-1..1) turns the front wheels; `braking` lights the
// tail lamps so braking reads in a still frame.
export function drawCarShape(ctx, def, steer, braking) {
  const L = 47, W = 24;
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(2, 3, L * 0.54, W * 0.58, 0, 0, Math.PI * 2); ctx.fill();
  wheels(ctx, L, W, steer || 0, def.silhouette === 'kart');
  ctx.fillStyle = def.color;
  ctx.strokeStyle = 'rgba(10,10,14,0.55)';
  ctx.lineWidth = 1.4;
  const s = def.silhouette;
  ctx.beginPath();
  if (s === 'wedge') { // sharp nose, wide rear, big wing
    ctx.moveTo(L * 0.55, 0); ctx.lineTo(L * 0.18, -W * 0.34); ctx.lineTo(-L * 0.42, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.3); ctx.lineTo(-L * 0.5, W * 0.3); ctx.lineTo(-L * 0.42, W * 0.5);
    ctx.lineTo(L * 0.18, W * 0.34); ctx.closePath();
  } else if (s === 'prototype') { // enclosed canopy, fin, splitter
    ctx.moveTo(L * 0.56, 0); ctx.lineTo(L * 0.3, -W * 0.3); ctx.lineTo(-L * 0.1, -W * 0.48);
    ctx.lineTo(-L * 0.52, -W * 0.42); ctx.lineTo(-L * 0.52, W * 0.42); ctx.lineTo(-L * 0.1, W * 0.48);
    ctx.lineTo(L * 0.3, W * 0.3); ctx.closePath();
  } else if (s === 'pickup') { // cab + open bed
    ctx.moveTo(L * 0.5, -W * 0.3); ctx.lineTo(L * 0.52, W * 0.3); ctx.lineTo(L * 0.3, W * 0.46);
    ctx.lineTo(-L * 0.52, W * 0.46); ctx.lineTo(-L * 0.52, -W * 0.46); ctx.lineTo(L * 0.3, -W * 0.46);
    ctx.closePath();
  } else if (s === 'kart') { // tiny frame, exposed seat
    ctx.moveTo(L * 0.42, 0); ctx.lineTo(L * 0.1, -W * 0.3); ctx.lineTo(-L * 0.34, -W * 0.4);
    ctx.lineTo(-L * 0.4, W * 0.4); ctx.lineTo(L * 0.1, W * 0.3); ctx.closePath();
  } else if (s === 'classic') { // long bonnet, round tail
    ctx.moveTo(L * 0.52, 0); ctx.lineTo(L * 0.34, -W * 0.36); ctx.lineTo(-L * 0.2, -W * 0.44);
    ctx.lineTo(-L * 0.5, -W * 0.26); ctx.lineTo(-L * 0.54, 0); ctx.lineTo(-L * 0.5, W * 0.26);
    ctx.lineTo(-L * 0.2, W * 0.44); ctx.lineTo(L * 0.34, W * 0.36); ctx.closePath();
  } else { // coupe / roadster / hatch: rounded body
    ctx.moveTo(L * 0.52, 0); ctx.lineTo(L * 0.3, -W * 0.42); ctx.lineTo(-L * 0.3, -W * 0.48);
    ctx.lineTo(-L * 0.5, -W * 0.3); ctx.lineTo(-L * 0.5, W * 0.3); ctx.lineTo(-L * 0.3, W * 0.48);
    ctx.lineTo(L * 0.3, W * 0.42); ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  // Cabin / details per silhouette — each car must read as a different
  // machine at contact-sheet size: wing, cabin, and nose all differ.
  ctx.fillStyle = def.trim;
  if (s === 'wedge') {
    ctx.beginPath(); ctx.moveTo(L * 0.18, 0); ctx.lineTo(-L * 0.1, -W * 0.2); ctx.lineTo(-L * 0.3, 0); ctx.lineTo(-L * 0.1, W * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillRect(-L * 0.34, -1.3, L * 0.3, 2.6); // shark fin
    rearWing(ctx, L, W, def.trim, true);
    ctx.fillRect(L * 0.44, -W * 0.3, L * 0.1, W * 0.6); // front wing
  } else if (s === 'prototype') {
    glassCabin(ctx, -L * 0.22, L * 0.34, W * 0.46);
    ctx.fillStyle = def.trim;
    ctx.fillRect(-L * 0.44, -1.6, L * 0.24, 3.2); // dorsal fin
    rearWing(ctx, L, W, def.trim, true);
    ctx.fillRect(L * 0.4, -W * 0.42, L * 0.12, W * 0.84); // splitter
  } else if (s === 'pickup') {
    glassCabin(ctx, L * 0.06, L * 0.26, W * 0.68);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; rr(ctx, -L * 0.46, -W * 0.36, L * 0.44, W * 0.72, 3); ctx.fill();
    ctx.strokeStyle = def.trim; ctx.lineWidth = 2;
    ctx.strokeRect(-L * 0.46, -W * 0.36, L * 0.44, W * 0.72); // bed rails
  } else if (s === 'roadster') {
    ctx.fillStyle = '#20242c';
    ctx.beginPath(); ctx.ellipse(-L * 0.06, 0, L * 0.15, W * 0.3, 0, 0, Math.PI * 2); ctx.fill(); // open cockpit
    ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.arc(-L * 0.06, 0, 4.8, 0, Math.PI * 2); ctx.fill(); // helmet
    ctx.strokeStyle = def.trim; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-L * 0.2, -W * 0.28); ctx.lineTo(-L * 0.2, W * 0.28); ctx.stroke(); // roll bar
    rearWing(ctx, L, W, def.trim, false);
  } else if (s === 'kart') {
    ctx.fillStyle = '#20242c'; ctx.beginPath(); ctx.arc(-L * 0.1, 0, 5.6, 0, Math.PI * 2); ctx.fill(); // driver
    ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.arc(-L * 0.1, 0, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = def.trim; rr(ctx, -L * 0.32, -W * 0.22, L * 0.14, W * 0.44, 2); ctx.fill(); // seat back
    ctx.fillRect(L * 0.3, -W * 0.34, L * 0.12, W * 0.68); // nose cone
  } else if (s === 'classic') {
    glassCabin(ctx, -L * 0.3, L * 0.3, W * 0.56);
    ctx.strokeStyle = def.trim; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(L * 0.48, 0); ctx.lineTo(L * 0.04, 0); ctx.stroke(); // bonnet stripe
    ctx.fillStyle = def.trim;
    ctx.fillRect(-L * 0.54, -W * 0.3, L * 0.06, W * 0.6); // ducktail
  } else if (s === 'hatch') {
    glassCabin(ctx, -L * 0.26, L * 0.36, W * 0.6);
    rearWing(ctx, L, W, def.trim, false); // roof spoiler
    ctx.fillStyle = def.trim;
    ctx.fillRect(L * 0.2, -W * 0.44, L * 0.2, 3); // side skirt flash
    ctx.fillRect(L * 0.2, W * 0.44 - 3, L * 0.2, 3);
  } else { // coupe
    glassCabin(ctx, -L * 0.24, L * 0.4, W * 0.6);
    ctx.strokeStyle = def.trim; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(L * 0.44, 0); ctx.lineTo(-L * 0.4, 0); ctx.stroke(); // racing stripe
    rearWing(ctx, L, W, def.trim, false);
  }
  // Number roundel + tail lamps.
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.beginPath(); ctx.arc(L * 0.14, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = braking ? '#ff2e2e' : '#7a1f1f';
  ctx.fillRect(-L * 0.52, -W * 0.36, 2.6, 4.4);
  ctx.fillRect(-L * 0.52, W * 0.36 - 4.4, 2.6, 4.4);
  if (braking) {
    ctx.fillStyle = 'rgba(255,60,60,0.35)';
    ctx.beginPath(); ctx.arc(-L * 0.54, 0, 7, 0, Math.PI * 2); ctx.fill();
  }
}
