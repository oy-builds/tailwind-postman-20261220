// Flight model: throttle, pitch and bank discipline, stall, wind, thermals,
// fuel and damage. Arcade-honest: energy trades height for speed and back.
import { heightAt, onRunway, thermalLiftAt, RUNWAY } from './world.js';

export const STALL_SPEED = 26;      // m/s; below this the wing lets go
export const MAX_SPEED = 86;

export function createPlane() {
  return {
    x: RUNWAY.x, y: RUNWAY.plateau + 3, z: RUNWAY.z + RUNWAY.length / 2 - 60,
    heading: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, vy: 0,
    fuel: 100, damage: 0, parcels: 6, airborne: false, crashed: false,
    landed: false, stall: 0, lift: 0, propSpin: 0,
  };
}

// Wind: a slow veering breeze plus gusts, stronger with altitude.
export function windAt(t, y) {
  const base = 0.65 + 0.35 * Math.sin(t * 0.011);
  const gust = 1.6 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1.7);
  const strength = (5.5 + Math.min(9, y * 0.012)) * base + gust;
  const dir = 2.25 + 0.45 * Math.sin(t * 0.017); // blows toward SSW..WSW
  return { x: Math.sin(dir) * strength, z: -Math.cos(dir) * strength, strength, dir };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const approach = (v, target, rate, dt) =>
  v + clamp(target - v, -rate * dt, rate * dt);

// input: {pitch:-1..1, roll:-1..1, throttleDelta}  events: array of strings out
export function stepFlight(p, input, dt, t, events) {
  if (p.crashed) return;
  const wind = windAt(t, p.y);
  p.throttle = clamp(p.throttle + input.throttleDelta * dt, 0, 1);
  if (p.fuel <= 0) p.throttle = Math.max(0, p.throttle - dt * 0.4);
  else p.fuel = Math.max(0, p.fuel - dt * (0.045 + p.throttle * 0.30));

  const authority = clamp(p.speed / 38, 0.15, 1); // controls bite with airflow
  p.roll = approach(p.roll, input.roll * 1.05, 2.6 * authority + 0.4, dt);
  if (p.airborne) {
    p.pitch = approach(p.pitch, input.pitch * 0.52, 1.7 * authority, dt);
    p.heading += Math.sin(p.roll) * clamp(p.speed / 46, 0.35, 1.5) * 0.62 * dt;
  } else {
    p.pitch = approach(p.pitch, p.speed > 34 ? input.pitch * 0.4 : 0, 1.4, dt);
    p.heading += input.roll * clamp(p.speed / 30, 0, 1) * 0.25 * dt; // taxi steer
  }

  // Energy: engine pulls toward a throttle speed, climbing bleeds it off.
  const targetSpeed = p.throttle * MAX_SPEED;
  const accel = (targetSpeed - p.speed) * 0.16 - Math.sin(p.pitch) * 9.5
    - Math.abs(Math.sin(p.roll)) * 1.8;
  p.speed = clamp(p.speed + accel * dt, 0, MAX_SPEED + 18);
  p.propSpin += dt * (4 + p.throttle * 55);

  p.lift = p.airborne ? thermalLiftAt(p.x, p.y, p.z) : 0;
  const stalling = p.airborne && p.speed < STALL_SPEED;
  p.stall = approach(p.stall, stalling ? 1 : 0, 2.2, dt);
  if (stalling) p.pitch = approach(p.pitch, -0.42, 1.1, dt); // nose drops

  const ground = heightAt(p.x, p.z);
  if (!p.airborne) {
    p.y = ground + 3;
    p.vy = 0;
    const fwd = p.speed;
    p.x += Math.sin(p.heading) * fwd * dt;
    p.z += -Math.cos(p.heading) * fwd * dt;
    if (p.speed > 36 && p.pitch > 0.10) {
      p.airborne = true; p.landed = false;
      events.push('takeoff');
    } else if (p.speed > 20 && !onRunway(p.x, p.z) && ground < 4) {
      events.push('ran-off-strip');
      p.crashed = true; p.damage = 100;
    }
    return;
  }

  p.vy = Math.sin(p.pitch) * p.speed * 0.92 + p.lift
    - p.stall * 13 - Math.max(0, 30 - p.speed) * 0.22;
  p.x += (Math.sin(p.heading) * Math.cos(p.pitch) * p.speed + wind.x * 0.55) * dt;
  p.z += (-Math.cos(p.heading) * Math.cos(p.pitch) * p.speed + wind.z * 0.55) * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 2400);

  if (p.y <= ground + 3) {
    const gentle = p.vy > -6.5 && Math.abs(p.roll) < 0.38 && p.speed < 58;
    const aligned = Math.abs(((p.heading + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.35
      || Math.abs(Math.abs(((p.heading + Math.PI) % (Math.PI * 2)) - Math.PI) - Math.PI) < 0.35;
    if (onRunway(p.x, p.z) && gentle && aligned) {
      p.y = ground + 3; p.airborne = false; p.landed = true;
      p.pitch = 0; p.roll = 0;
      events.push('landed');
    } else if (ground > 2 && gentle && p.speed < 40) {
      // A rough field landing: survivable, bent, and not home.
      p.y = ground + 3; p.airborne = false; p.landed = true;
      p.damage = Math.min(100, p.damage + 34);
      events.push('field-landing');
    } else {
      p.y = Math.max(ground, 0) + 2;
      p.crashed = true; p.damage = 100;
      events.push(ground <= 2 ? 'ditched' : 'crashed');
    }
  }
}

// A dropped parcel: inherits the plane's motion, drifts with the wind,
// opens a little red canopy after a second. Returns landing info or null.
export function dropParcel(p) {
  if (p.parcels <= 0 || !p.airborne) return null;
  p.parcels--;
  return {
    x: p.x, y: p.y - 3, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.92,
    vz: -Math.cos(p.heading) * p.speed * 0.92,
    vy: p.vy * 0.6, age: 0, landed: false,
  };
}

export function stepParcel(parcel, dt, t) {
  if (parcel.landed) return null;
  parcel.age += dt;
  const wind = windAt(t, parcel.y);
  const canopy = parcel.age > 0.9;
  const drag = canopy ? 1.5 : 0.25;
  parcel.vx += (wind.x - parcel.vx) * drag * dt;
  parcel.vz += (wind.z - parcel.vz) * drag * dt;
  parcel.vy = approach(parcel.vy, canopy ? -7.5 : -46, canopy ? 26 : 30, dt);
  parcel.x += parcel.vx * dt;
  parcel.z += parcel.vz * dt;
  parcel.y += parcel.vy * dt;
  const ground = Math.max(heightAt(parcel.x, parcel.z), 0);
  if (parcel.y <= ground + 1) {
    parcel.y = ground + 1;
    parcel.landed = true;
    return { x: parcel.x, z: parcel.z, inSea: heightAt(parcel.x, parcel.z) <= 2 };
  }
  return null;
}
