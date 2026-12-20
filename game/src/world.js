// The Bramblewick archipelago: islands, the home strip, sky-rings, village
// drop targets, thermals and the deterministic scatter of trees and houses.
// World units are metres; x east, z south, y up. Sea level is y = 0.

export const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 210, name: 'Bramblewick' },
  { x: -2600, z: -2100, r: 1050, h: 300, name: 'Tern Holm' },
  { x: 2900, z: -1500, r: 900, h: 170, name: 'Saltmarsh' },
  { x: 1500, z: 2700, r: 1150, h: 340, name: 'Gorse Fell' },
  { x: -3100, z: 1900, r: 800, h: 150, name: 'Low Wick' },
  { x: 600, z: -3900, r: 700, h: 240, name: 'Far Beacon' },
];

// Home strip on Bramblewick's south meadow, heading north (toward -z).
export const RUNWAY = { x: 0, z: 620, length: 760, width: 46, heading: 0, plateau: 26 };

// Sky-rings for the slalom leg: position, radius, and the heading you thread.
export const RINGS = [
  { x: -350, y: 330, z: -700, r: 62, heading: -0.45 },
  { x: -1250, y: 430, z: -1450, r: 58, heading: -0.85 },
  { x: -2150, y: 520, z: -1900, r: 54, heading: -1.15 },
  { x: -1850, y: 610, z: -2950, r: 52, heading: 0.25 },
  { x: -500, y: 560, z: -3300, r: 56, heading: 1.15 },
];

// Village drop targets: a painted ring on the ground, smoke by day.
export const TARGETS = [
  { x: -2620, z: -1980, r: 95, village: 'Tern Holm' },
  { x: 2950, z: -1420, r: 95, village: 'Saltmarsh' },
  { x: 1420, z: 2580, r: 105, village: 'Gorse Fell' },
];

// Sunlit-field thermals: free lift if you circle inside one.
export const THERMALS = [
  { x: -900, z: -500, r: 260, lift: 7.5 },
  { x: 1100, z: -2100, r: 300, lift: 8.5 },
  { x: 700, z: 1500, r: 280, lift: 7 },
  { x: -1900, z: 900, r: 240, lift: 6.5 },
];

function islandHeight(isl, x, z) {
  const dx = x - isl.x, dz = z - isl.z;
  const d = Math.hypot(dx, dz) / isl.r;
  if (d >= 1.25) return -30;
  const dome = Math.max(0, 1 - d * d);
  const ridge = 0.16 * Math.sin(dx * 0.004 + isl.x) * Math.cos(dz * 0.0035 - isl.z);
  const crag = 0.10 * Math.sin(dx * 0.013) * Math.sin(dz * 0.011 + 2.1);
  return isl.h * dome * dome * (1 + ridge + crag) - 14;
}

export function heightAt(x, z) {
  let h = -26;
  for (const isl of ISLANDS) h = Math.max(h, islandHeight(isl, x, z));
  // Flatten the home meadow so the strip sits on honest ground.
  const dx = Math.abs(x - RUNWAY.x), dz = Math.abs(z - RUNWAY.z);
  const mx = Math.max(0, 1 - Math.max(0, dx - 90) / 260);
  const mz = Math.max(0, 1 - Math.max(0, dz - RUNWAY.length / 2 - 60) / 300);
  const blend = Math.min(mx, mz);
  if (blend > 0) h = h * (1 - blend) + RUNWAY.plateau * blend;
  return h;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 6 &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2;
}

// Deterministic scatter (seeded LCG) so every pilot flies the same islands.
function scatter(seed, count, place) {
  let s = seed >>> 0;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const out = [];
  for (let i = 0; i < count; i++) {
    const p = place(rnd);
    if (p) out.push(p);
  }
  return out;
}

export const TREES = scatter(20261220, 900, (rnd) => {
  const isl = ISLANDS[Math.floor(rnd() * ISLANDS.length)];
  const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * isl.r * 0.92;
  const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
  const h = heightAt(x, z);
  if (h < 6 || h > 190 || onRunway(x, z)) return null;
  return { x, z, y: h, s: 0.7 + rnd() * 0.9, hue: rnd() };
});

export const HOUSES = [];
for (const t of TARGETS) {
  HOUSES.push(...scatter(t.x * 7 + t.z, 26, (rnd) => {
    const a = rnd() * Math.PI * 2, d = 40 + rnd() * 260;
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
    const h = heightAt(x, z);
    if (h < 3) return null;
    return { x, z, y: h, w: 16 + rnd() * 14, rot: rnd() * Math.PI, tone: rnd() };
  }));
}
// A few hangars and cottages beside the home strip.
HOUSES.push(...scatter(777, 14, (rnd) => {
  const side = rnd() < 0.5 ? -1 : 1;
  const x = side * (90 + rnd() * 130), z = RUNWAY.z - 320 + rnd() * 640;
  return { x, z, y: heightAt(x, z), w: 20 + rnd() * 18, rot: rnd() * 0.6, tone: rnd() };
}));

export const CLOUDS = scatter(4242, 90, (rnd) => ({
  x: (rnd() - 0.5) * 11000, z: (rnd() - 0.5) * 11000,
  y: 780 + rnd() * 520, s: 130 + rnd() * 260, drift: 0.6 + rnd(),
}));

export function thermalLiftAt(x, y, z) {
  let lift = 0;
  for (const t of THERMALS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r && y < 1250) lift = Math.max(lift, t.lift * (1 - d / t.r));
  }
  return lift;
}
