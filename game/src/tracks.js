// tracks.js — the six circuits of SLIPSTREAM SURGE. Each track is a closed
// waypoint loop smoothed into a sampled centerline with tangents, normals
// and curvature, plus kerbs, braking-marker boards and themed scenery.
// Helpers answer the questions physics/AI/render ask every step:
// where is a car relative to the road, and what does the road do ahead?
// Waypoint lists start on a straight (s = 0 is the start line): the grid
// behind the line and the pit lane beside it both live on that straight,
// so a launch that simply holds the throttle runs down the main road
// instead of overshooting a corner apex into the pit wall.
import { makeRng, rngRange, rngInt, clamp, wrapAngle } from './random.js';
import { SECTOR_COUNT } from './config.js';

export const TRACK_DEFS = [
  {
    id: 'harbor', name: 'Harbor Loop', sub: 'Rain-soaked seaside oval — low grip, big spray', weather: 'rain',
    width: 124, theme: { ground: '#3d8b5f', ground2: '#357a52', road: '#3a3f47', edge: '#e8e8e8', kerbA: '#d93b3b', kerbB: '#f4f4f4', scenery: 'harbor', accent: '#ffd23f' },
    waypoints: [[650, 0], [1050, 60], [1300, 300], [1280, 620], [1000, 860], [600, 920], [220, 840], [60, 560], [120, 300], [60, 120], [0, 0]],
  },
  {
    id: 'sakura', name: 'Sakura Switchbacks', sub: 'Flowing S-curves under the blossom trees',
    width: 116, theme: { ground: '#6fae57', ground2: '#639c4d', road: '#3c4048', edge: '#f2e9e4', kerbA: '#e2547a', kerbB: '#fdf3f6', scenery: 'sakura', accent: '#ffb7cd' },
    waypoints: [[550, 0], [850, 120], [900, 360], [640, 520], [380, 430], [300, 650], [420, 880], [750, 950], [1050, 860], [1150, 600], [1000, 320], [1080, 80], [700, -140], [300, -120], [0, 0]],
  },
  {
    id: 'dune', name: 'Dune Spiral', sub: 'A tightening spiral carved into hot sand',
    width: 118, theme: { ground: '#d9b26a', ground2: '#cda55c', road: '#4a4238', edge: '#f7ead0', kerbA: '#c7512f', kerbB: '#f7ead0', scenery: 'dune', accent: '#ff8c42' },
    waypoints: [[700, 0], [1080, 220], [1080, 600], [760, 880], [320, 860], [80, 560], [200, 300], [480, 240], [700, 330], [640, 540], [380, 560], [220, 420], [260, 180], [0, 0]],
  },
  {
    id: 'canyon', name: 'Canyon Hairpins', sub: 'Three brutal hairpins between red rock walls',
    width: 112, theme: { ground: '#a05a2c', ground2: '#8f4f24', road: '#413a33', edge: '#f3e2c7', kerbA: '#d93b3b', kerbB: '#f7f3ea', scenery: 'canyon', accent: '#ffb347' },
    waypoints: [[500, 0], [760, 140], [700, 330], [420, 300], [300, 480], [430, 660], [720, 600], [860, 760], [700, 940], [300, 960], [80, 760], [140, 480], [60, 240], [0, 0]],
  },
  {
    id: 'neon', name: 'Neon Figure-Eight', sub: 'A glowing crossover loop through the night district',
    width: 118, theme: { ground: '#171b28', ground2: '#12151f', road: '#262b3a', edge: '#7df9ff', kerbA: '#ff2e88', kerbB: '#22d3ee', scenery: 'neon', accent: '#7df9ff' },
    waypoints: [[440, 600], [550, 380], [760, 655], [920, 630], [1060, 500], [1090, 330], [970, 160], [800, 105], [630, 165], [550, 380], [440, 170], [270, 105], [95, 200], [15, 380], [95, 560], [270, 655]],
  },
  {
    id: 'summit', name: 'Summit Climb', sub: 'Long valley straights, then a tight climb to the top',
    width: 120, theme: { ground: '#5b7a52', ground2: '#4f6c47', road: '#3a3f47', edge: '#eef3ee', kerbA: '#d93b3b', kerbB: '#f4f4f4', scenery: 'summit', accent: '#cfe8ff' },
    waypoints: [[820, 0], [1160, 140], [1170, 430], [880, 540], [940, 800], [600, 940], [240, 880], [70, 620], [150, 360], [70, 130], [0, 0]],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def, seed) {
  const wp = def.waypoints;
  const n = wp.length;
  const SUB = 26;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = wp[(i - 1 + n) % n], p1 = wp[i], p2 = wp[(i + 1) % n], p3 = wp[(i + 2) % n];
    for (let j = 0; j < SUB; j++) pts.push(catmullRom(p0, p1, p2, p3, j / SUB));
  }
  const m = pts.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < m; i++) {
    const prev = pts[(i - 1 + m) % m], cur = pts[i], next = pts[(i + 1) % m];
    if (i > 0) length += Math.hypot(cur[0] - pts[i - 1][0], cur[1] - pts[i - 1][1]);
    let tx = next[0] - prev[0], ty = next[1] - prev[1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    samples.push({ x: cur[0], y: cur[1], tx, ty, nx: -ty, ny: tx, s: length, curv: 0 });
  }
  length += Math.hypot(pts[0][0] - pts[m - 1][0], pts[0][1] - pts[m - 1][1]);
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 3 + m) % m], b = samples[(i + 3) % m];
    const angA = Math.atan2(a.ty, a.tx), angB = Math.atan2(b.ty, b.tx);
    let ds = b.s - a.s; if (ds <= 0) ds += length;
    samples[i].curv = wrapAngle(angB - angA) / Math.max(ds, 1);
  }
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of samples) {
    if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
  }
  const track = {
    id: def.id, name: def.name, sub: def.sub, width: def.width, theme: def.theme,
    weather: def.weather || 'dry',
    samples, length, bounds: { minX, minY, maxX, maxY },
    startAngle: Math.atan2(samples[0].ty, samples[0].tx),
    brakingBoards: [], scenery: [], kerbRuns: [], pitLane: null,
  };
  computeBrakingBoards(track);
  computeKerbRuns(track);
  computePitLane(track);
  placeScenery(track, seed);
  return track;
}

function computeBrakingBoards(track) {
  // A board pair (150 / 75) before every corner whose curvature demands
  // real braking, placed on the outside of the turn.
  const sm = track.samples, m = sm.length;
  const seen = [];
  for (let i = 0; i < m; i++) {
    if (Math.abs(sm[i].curv) < 0.0042) continue;
    const s = sm[i].s;
    // Circular distance: a corner straddling s=0 must not earn two
    // overlapping board pairs, one on each side of the wrap.
    const circ = (a, b) => { const d = Math.abs(a - b); return Math.min(d, track.length - d); };
    if (seen.some((v) => circ(v, s) < 260)) continue;
    seen.push(s);
    const side = sm[i].curv > 0 ? -1 : 1; // outside of the turn
    for (const back of [170, 95]) {
      const p = pointAtS(track, s - back);
      track.brakingBoards.push({
        x: p.x + p.nx * side * (track.width / 2 + 26),
        y: p.y + p.ny * side * (track.width / 2 + 26),
        angle: Math.atan2(p.ty, p.tx), side, label: back > 120 ? '150' : '75', s: s - back,
      });
    }
  }
}

function computePitLane(track) {
  // Pit lane parallel to the start straight, on the outside of the first
  // corner so it never crosses the racing line. s is relative to the
  // start line: negative approaching it. Pit boxes sit by the gantry.
  const ahead = pointAtS(track, 260);
  const side = ahead.curv > 0 ? -1 : 1;
  track.pitLane = {
    side,
    lat: track.width / 2 + 36,
    fromS: -320, toS: 90,
    boxFromS: -70, boxToS: 40,
  };
}

function computeKerbRuns(track) {
  // Red/white kerb runs along both edges wherever the road bends.
  const sm = track.samples, m = sm.length;
  let runStart = -1;
  for (let i = 0; i <= m; i++) {
    const bent = i < m && Math.abs(sm[i].curv) > 0.0016;
    if (bent && runStart < 0) runStart = i;
    if (!bent && runStart >= 0) {
      track.kerbRuns.push({ from: sm[runStart].s, to: sm[Math.min(i, m - 1)].s });
      runStart = -1;
    }
  }
}

function placeScenery(track, seed) {
  const rng = makeRng(seed * 7919 + track.id.length * 131);
  const kinds = {
    harbor: ['tree', 'tree', 'water', 'rock', 'building'],
    sakura: ['blossom', 'blossom', 'tree', 'rock'],
    dune: ['cactus', 'rock', 'rock', 'dune'],
    canyon: ['rock', 'rock', 'cactus', 'mesa'],
    neon: ['building', 'building', 'sign', 'lamp'],
    summit: ['pine', 'pine', 'rock', 'snow'],
  }[track.theme.scenery] || ['tree'];
  const b = track.bounds, pad = 460;
  let placed = 0, guard = 0;
  while (placed < 170 && guard++ < 4000) {
    const x = rngRange(rng, b.minX - pad, b.maxX + pad);
    const y = rngRange(rng, b.minY - pad, b.maxY + pad);
    const near = nearestOnTrack(track, x, y, -1);
    const d = Math.abs(near.lat);
    if (d < track.width / 2 + 40 || d > track.width / 2 + 430) continue;
    track.scenery.push({
      x, y, kind: kinds[rngInt(rng, 0, kinds.length - 1)],
      size: rngRange(rng, 14, 42), rot: rng() * Math.PI * 2, shade: rng(),
    });
    placed++;
  }
}

export function pointAtS(track, s) {
  const L = track.length;
  let ss = ((s % L) + L) % L;
  const sm = track.samples;
  let lo = 0, hi = sm.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (sm[mid].s <= ss) lo = mid; else hi = mid - 1; }
  const a = sm[lo], b = sm[(lo + 1) % sm.length];
  let segLen = b.s - a.s; if (segLen <= 0) segLen += L;
  const t = segLen > 0 ? clamp((ss - a.s) / segLen, 0, 1) : 0;
  return {
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny, curv: a.curv, idx: lo, s: ss,
  };
}

export function nearestOnTrack(track, x, y, hintIdx) {
  const sm = track.samples, m = sm.length;
  let best = null;
  const test = (i) => {
    const a = sm[i], b = sm[(i + 1) % m];
    const abx = b.x - a.x, aby = b.y - a.y;
    const len2 = abx * abx + aby * aby || 1;
    let t = ((x - a.x) * abx + (y - a.y) * aby) / len2;
    t = clamp(t, 0, 1);
    const px = a.x + abx * t, py = a.y + aby * t;
    const dx = x - px, dy = y - py;
    const d2 = dx * dx + dy * dy;
    if (!best || d2 < best.d2) {
      let segLen = b.s - a.s; if (segLen <= 0) segLen += track.length;
      const lat = dx * a.nx + dy * a.ny;
      best = { d2, s: (a.s + segLen * t) % track.length, lat, idx: i, px, py, curv: a.curv };
    }
  };
  if (hintIdx >= 0) {
    for (let k = -46; k <= 46; k++) test(((hintIdx + k) % m + m) % m);
    if (best.d2 > 260 * 260) { best = null; for (let i = 0; i < m; i += 2) test(i); }
  } else {
    for (let i = 0; i < m; i += 2) test(i);
  }
  best.dist = Math.sqrt(best.d2);
  return best;
}

export function curvatureAhead(track, s, ahead) {
  // Worst (largest) curvature in the next `ahead` units — what AI brakes for.
  let worst = 0;
  const steps = Math.max(2, Math.floor(ahead / 22));
  for (let i = 0; i <= steps; i++) {
    const c = Math.abs(pointAtS(track, s + (ahead * i) / steps).curv);
    if (c > worst) worst = c;
  }
  return worst;
}

export function sectorGateS(track, gate) {
  return (track.length * gate) / SECTOR_COUNT;
}

export function gridSlot(track, slot) {
  // Two rows of four behind the start line on the start straight.
  // Column spacing 34 and a 120-unit row gap clear the 30-unit
  // car-collision radius with room to read each machine; a 5-unit
  // stagger per column keeps the tower gaps honest.
  // Each car faces a racing-line point well past the line, not the
  // local tangent at its slot: the straight bends gently into turn
  // one, and a tangent launch drifts across the road edge into the
  // pit strip or the outside wall within seconds. Aiming at the
  // road ahead (keeping a third of the slot's lateral offset, so
  // the columns converge without crossing) makes even a
  // throttle-only launch track the main road down the straight.
  // The aim distance is chosen per slot: candidate headings are
  // ray-cast 620 units out (a full-throttle launch's first four
  // seconds) and the cleanest wins — wall contact and pit-strip
  // entry are penalised heavily, running wide mildly, and a small
  // term prefers headings near the slot tangent so the formation
  // stays parallel where the road allows it.
  const row = Math.floor(slot / 4), col = slot % 4;
  const back = 95 + row * 120 + col * 5;
  const lat = (col - 1.5) * 34;
  const p = pointAtS(track, -back);
  const x = p.x + p.nx * lat;
  const y = p.y + p.ny * lat;
  const slotTangent = Math.atan2(p.ty, p.tx);
  let bestAngle = slotTangent, bestScore = Infinity;
  for (const aimDist of [260, 320, 380, 440, 500, 560, 620, 680, 740]) {
    const aim = pointAtS(track, -back + aimDist);
    const angle = Math.atan2(aim.y + aim.ny * lat * 0.3 - y, aim.x + aim.nx * lat * 0.3 - x);
    let score = Math.abs(wrapAngle(angle - slotTangent)) * 6;
    let hint = p.idx;
    for (let d = 20; d <= 620; d += 20) {
      const n = nearestOnTrack(track, x + Math.cos(angle) * d, y + Math.sin(angle) * d, hint);
      hint = n.idx;
      const sRel = n.s > track.length - 400 ? n.s - track.length : n.s;
      const pit = track.pitLane;
      let limit = track.width / 2 + 26;
      if (pit && Math.sign(n.lat) === pit.side && sRel >= pit.fromS - 30 && sRel <= pit.toS + 30) limit = pit.lat + 24;
      const aLat = Math.abs(n.lat);
      if (aLat > limit) {
        // A wall hit ends the launch: the car grinds along the
        // barrier instead of continuing through it, so score the
        // remaining distance as lost and stop casting this ray.
        score += 600 + (620 - d) * 3 + (aLat - limit) * 4;
        break;
      }
      if (aLat > limit - 12) score += (aLat - (limit - 12)) * 2;
      else if (aLat > track.width / 2) score += (aLat - track.width / 2) * 1.5;
      if (pit && sRel >= pit.fromS && sRel <= pit.toS && Math.sign(n.lat) === pit.side && Math.abs(aLat - pit.lat) < 30) score += 250;
    }
    if (score < bestScore) { bestScore = score; bestAngle = angle; }
  }
  return {
    x,
    y,
    angle: bestAngle,
    s: track.length - back,
  };
}
