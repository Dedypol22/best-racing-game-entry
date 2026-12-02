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

function wheels(ctx, len, wid, steer) {
  ctx.fillStyle = '#14161a';
  const wx = len * 0.32, wy = wid * 0.52;
  for (const [sx, sy, st] of [[1, -1, steer], [1, 1, steer], [-1, -1, 0], [-1, 1, 0]]) {
    ctx.save();
    ctx.translate(sx * wx, sy * wy);
    ctx.rotate(st * 0.5);
    rr(ctx, -5.5, -3.2, 11, 6.4, 2.4); ctx.fill();
    ctx.restore();
  }
}

// Draws one car centered at the origin, nose pointing +x. Caller translates
// and rotates. `steer` (-1..1) turns the front wheels; `braking` lights the
// tail lamps so braking reads in a still frame.
export function drawCarShape(ctx, def, steer, braking) {
  const L = 38, W = 20;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(1.5, 2.5, L * 0.52, W * 0.56, 0, 0, Math.PI * 2); ctx.fill();
  wheels(ctx, L, W, steer || 0);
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
  // Cabin / details per silhouette.
  ctx.fillStyle = def.trim;
  if (s === 'wedge') {
    ctx.beginPath(); ctx.moveTo(L * 0.16, 0); ctx.lineTo(-L * 0.12, -W * 0.2); ctx.lineTo(-L * 0.3, 0); ctx.lineTo(-L * 0.12, W * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillRect(-L * 0.56, -W * 0.52, L * 0.09, W * 1.04); // rear wing
  } else if (s === 'prototype') {
    ctx.beginPath(); ctx.ellipse(-L * 0.05, 0, L * 0.2, W * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-L * 0.4, -1.6, L * 0.34, 3.2); // dorsal fin
    ctx.fillRect(-L * 0.56, -W * 0.5, L * 0.08, W);
  } else if (s === 'pickup') {
    rr(ctx, L * 0.08, -W * 0.36, L * 0.26, W * 0.72, 3); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, -L * 0.46, -W * 0.36, L * 0.44, W * 0.72, 3); ctx.fill();
  } else if (s === 'roadster') {
    ctx.beginPath(); ctx.ellipse(-L * 0.08, 0, L * 0.16, W * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#20242c'; ctx.beginPath(); ctx.arc(-L * 0.08, 0, 4.6, 0, Math.PI * 2); ctx.fill(); // driver helmet
  } else if (s === 'kart') {
    ctx.fillStyle = '#20242c'; ctx.beginPath(); ctx.arc(-L * 0.12, 0, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = def.trim; rr(ctx, -L * 0.3, -W * 0.2, L * 0.14, W * 0.4, 2); ctx.fill();
  } else if (s === 'classic') {
    ctx.beginPath(); ctx.ellipse(-L * 0.16, 0, L * 0.17, W * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.trim; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(L * 0.46, 0); ctx.lineTo(L * 0.05, 0); ctx.stroke(); // bonnet stripe
  } else { // coupe + hatch cabin
    rr(ctx, -L * 0.24, -W * 0.3, L * 0.4, W * 0.6, 5); ctx.fill();
    if (s === 'hatch') { ctx.fillStyle = def.color; ctx.fillRect(-L * 0.52, -W * 0.34, L * 0.07, W * 0.68); }
  }
  // Number roundel + tail lamps.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath(); ctx.arc(L * 0.08, 0, 4.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = braking ? '#ff2e2e' : '#7a1f1f';
  ctx.fillRect(-L * 0.52, -W * 0.36, 2.6, 4.4);
  ctx.fillRect(-L * 0.52, W * 0.36 - 4.4, 2.6, 4.4);
  if (braking) {
    ctx.fillStyle = 'rgba(255,60,60,0.35)';
    ctx.beginPath(); ctx.arc(-L * 0.54, 0, 7, 0, Math.PI * 2); ctx.fill();
  }
}
