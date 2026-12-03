// sectors.js — sector splits for SLIPSTREAM SURGE. Every lap is cut by
// three sector gates (S1, S2, S3) plus the finish line. Crossing a gate
// compares the sector just driven against the driver's best sector of
// the race and pops the difference on screen: green when faster, red
// when slower, so a still screenshot can show a lap being won or lost
// corner by corner. Gates are drawn as pylons with S1/S2/S3 boards.

export const SECTOR_LABELS = ['S1', 'S2', 'S3', 'FINISH'];

export function createSectorTracker() {
  return {
    bestSectors: [null, null, null, null],
    lastSplit: null, // { gate, delta, isBest, until }
  };
}

// Record one sector crossing. Returns the split to display, or null on
// the very first pass when there is no best to compare against yet.
export function recordSectorSplit(car, gate, sectorTime, now) {
  const tr = car.sectors;
  const idx = gate - 1;
  const best = tr.bestSectors[idx];
  const isBest = best == null || sectorTime < best;
  if (isBest) tr.bestSectors[idx] = sectorTime;
  if (best == null) return null;
  const split = {
    gate,
    label: SECTOR_LABELS[idx],
    delta: sectorTime - best,
    isBest,
    until: now + 2.6,
  };
  tr.lastSplit = split;
  return split;
}

export function formatSectorDelta(delta) {
  const sign = delta <= 0 ? '-' : '+';
  return sign + Math.abs(delta).toFixed(2);
}

export function sectorSplitColor(split) {
  return split.delta <= 0 ? '#37e08b' : '#ff6b5e';
}

// The split currently worth showing for this car, if any.
export function activeSectorSplit(car, now) {
  const s = car.sectors && car.sectors.lastSplit;
  return s && now < s.until ? s : null;
}
