// The sortie: four legs that teach, test and then judge the pilot.
import { RINGS, TARGETS } from './world.js';

export function createSortie() {
  return {
    leg: 0, score: 0, ringsThreaded: 0, parcelsDelivered: 0,
    startedAt: null, finishedAt: null, messages: [],
    ringState: RINGS.map(() => 'open'),
    targetState: TARGETS.map(() => 'waiting'),
  };
}

export const LEGS = [
  {
    title: 'Leg 1 · First light departure',
    brief: 'Full throttle (Shift), ease back (S) past 70 kt, climb through 1,000 ft.',
  },
  {
    title: 'Leg 2 · The sky-ring slalom',
    brief: 'Thread all five brass rings. Bank early; the wind is not neutral.',
  },
  {
    title: 'Leg 3 · Mail for three villages',
    brief: 'Drop a parcel (Space) into each painted ring. Lead the wind —\nthe canopy drifts downwind while it falls.',
  },
  {
    title: 'Leg 4 · Bring her home',
    brief: 'Land on the Bramblewick strip, aligned and gentle. Flare, do not float.',
  },
];

export function legObjective(sortie) {
  switch (sortie.leg) {
    case 0: return 'Climb through 300 m';
    case 1: return `Rings ${sortie.ringsThreaded} / ${RINGS.length}`;
    case 2: return `Villages served ${sortie.parcelsDelivered} / ${TARGETS.length}`;
    case 3: return 'Land on the home strip';
    default: return 'Sortie complete';
  }
}

// Did the plane just pass through ring i? Checked by plane-crossing the
// ring's disc between the previous and current position.
export function ringThreaded(ring, prev, now) {
  const nx = Math.sin(ring.heading), nz = -Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dNow = (now.x - ring.x) * nx + (now.z - ring.z) * nz;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return false;
  const f = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dNow));
  const cx = prev.x + (now.x - prev.x) * f;
  const cy = prev.y + (now.y - prev.y) * f;
  const cz = prev.z + (now.z - prev.z) * f;
  const radial = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  return radial < ring.r;
}

export function gradeSortie(sortie, plane, elapsedSec) {
  const fuelBonus = Math.round(plane.fuel * 4);
  const hullBonus = Math.round((100 - plane.damage) * 3);
  const timeBonus = Math.max(0, Math.round(900 - elapsedSec * 1.6));
  const total = sortie.score + fuelBonus + hullBonus + timeBonus;
  const grade = total >= 5200 ? 'S — Postmaster General'
    : total >= 4300 ? 'A — First-class postman'
    : total >= 3300 ? 'B — Reliable roundsman'
    : total >= 2200 ? 'C — The mail mostly arrived'
    : 'D — The gulls are reading it now';
  return { total, fuelBonus, hullBonus, timeBonus, grade };
}
