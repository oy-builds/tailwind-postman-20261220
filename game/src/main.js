// Tailwind Postman: sortie state machine, input, and the frame loop.
// Legs: departure -> sky-ring slalom -> parcel drops -> graded home landing.
import { createPlane, stepFlight, dropParcel, stepParcel, windAt } from './flight.js';
import { RINGS, TARGETS, RUNWAY, heightAt } from './world.js';
import { createSortie, ringThreaded, gradeSortie, LEGS } from './missions.js';
import { createRenderer } from './render.js';
import { drawHud } from './hud.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const briefEl = document.getElementById('brief');
const debriefEl = document.getElementById('debrief');
const renderer = createRenderer(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let plane, sortie, parcels, particles, camera, started, paused, finished;
let message = null, startT = 0, elapsed = 0, stallHornAt = 0;
const keys = new Set();
let mouseSteer = null;

function reset() {
  plane = createPlane();
  sortie = createSortie();
  parcels = [];
  particles = [];
  camera = 'chase';
  started = false;
  paused = false;
  finished = false;
  message = null;
  elapsed = 0;
}

function toast(text, t, seconds = 3.4) {
  message = { text, until: t + seconds };
}

function burst(x, y, z, colour, count = 26, speed = 16) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 2;
    particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(),
      vy: e * speed * 0.7,
      vz: Math.sin(a) * speed * Math.random(),
      size: 2.2 + Math.random() * 3, colour, life: 1.1 + Math.random() * 0.7,
    });
  }
}

function finishSortie(t, title, body, success) {
  finished = true;
  sortie.finishedAt = t;
  const mins = Math.floor(elapsed / 60), secs = Math.floor(elapsed % 60);
  document.getElementById('debrief-kicker').textContent =
    success ? 'SORTIE COMPLETE' : 'SORTIE ENDED EARLY';
  document.getElementById('debrief-title').textContent = title;
  document.getElementById('debrief-body').textContent =
    `${body}\n\nRings ${sortie.ringsThreaded}/${RINGS.length} · ` +
    `Villages ${sortie.parcelsDelivered}/${TARGETS.length} · ` +
    `Time ${mins}:${String(secs).padStart(2, '0')}\n` +
    `Final score ${sortie.score.toLocaleString('en-US')}`;
  debriefEl.hidden = false;
}

function completeSortie(t) {
  const g = gradeSortie(sortie, plane, elapsed);
  sortie.score = g.total;
  audio.delivered();
  finishSortie(t, 'Mail delivered, plane home',
    `Grade ${g.grade}\nFuel bonus ${g.fuelBonus} · Hull bonus ${g.hullBonus} · ` +
    `Time bonus ${g.timeBonus}`, true);
}

function handleEvents(events, t) {
  for (const ev of events) {
    if (ev === 'takeoff') {
      toast('Airborne — climb through 1,000 ft', t);
      if (!sortie.startedAt) { sortie.startedAt = t; startT = t; }
    } else if (ev === 'landed') {
      if (sortie.leg >= 3) completeSortie(t);
      else toast('Down safe — the sortie is not finished. Take off again.', t, 4);
    } else if (ev === 'field-landing') {
      audio.thud();
      toast('Rough field landing — hull bent. Throttle up to fly out.', t, 4.5);
    } else if (ev === 'crashed' || ev === 'ditched' || ev === 'ran-off-strip') {
      audio.crash();
      burst(plane.x, plane.y + 4, plane.z, 'rgba(90,84,96,0.8)', 46, 22);
      finishSortie(t, ev === 'ditched' ? 'Ditched in the sound' : 'The post plane is down',
        ev === 'ditched'
          ? 'The gulls have the mail now. Airspeed is life: keep her above the red.'
          : 'Terrain always wins ties. Flare gently, aligned, over the strip.', false);
    }
  }
}

function advanceLegs(prev, t) {
  if (sortie.leg === 0 && plane.y > 305) {
    sortie.leg = 1;
    sortie.score += 400;
    toast('Departure made — now the sky-rings', t);
    audio.ring();
  }
  if (sortie.leg === 1 && plane.airborne) {
    RINGS.forEach((ring, i) => {
      if (sortie.ringState[i] === 'open' && ringThreaded(ring, prev, plane)) {
        sortie.ringState[i] = 'done';
        sortie.ringsThreaded++;
        sortie.score += 350;
        burst(ring.x, ring.y, ring.z, 'rgba(255,205,84,0.95)', 30, 18);
        audio.ring();
        toast(`Ring ${sortie.ringsThreaded} of ${RINGS.length} — +350`, t);
        if (sortie.ringsThreaded === RINGS.length) {
          sortie.leg = 2;
          sortie.score += 500;
          toast('Slalom clean! Mail for three villages — follow the smoke', t, 4.5);
        }
      }
    });
  }
}

function handleParcelLanding(landing, t) {
  let best = -1, bestDist = Infinity;
  TARGETS.forEach((target, i) => {
    const d = Math.hypot(landing.x - target.x, landing.z - target.z);
    if (d < bestDist) { bestDist = d; best = i; }
  });
  const target = TARGETS[best];
  if (bestDist <= target.r && sortie.targetState[best] !== 'done') {
    sortie.targetState[best] = 'done';
    sortie.parcelsDelivered++;
    const accuracy = Math.round((1 - bestDist / target.r) * 300);
    sortie.score += 600 + accuracy;
    burst(landing.x, heightAt(landing.x, landing.z) + 8, landing.z,
      'rgba(125,220,143,0.95)', 34, 15);
    audio.delivered();
    toast(`✉ ${target.village} served — +${600 + accuracy}`, t, 4);
    if (sortie.parcelsDelivered === TARGETS.length && sortie.leg === 2) {
      sortie.leg = 3;
      toast('All villages served. Bring her home to Bramblewick', t, 4.5);
    }
  } else {
    audio.thud();
    toast(landing.inSea
      ? 'Splash. The fish are reading that one.'
      : `Missed ${target.village} by ${Math.round(bestDist - target.r)} m — lead the wind`, t, 4);
  }
  if (sortie.leg === 2 && plane.parcels === 0 &&
      !parcels.some((p) => !p.landed) &&
      sortie.parcelsDelivered < TARGETS.length) {
    sortie.leg = 3;
    toast('Out of parcels — bring her home anyway', t, 4.5);
  }
}

function objectivePoint() {
  if (sortie.leg === 0) return { x: 0, y: 340, z: -900, label: 'CLIMB 1,000 FT' };
  if (sortie.leg === 1) {
    const i = sortie.ringState.findIndex((s) => s === 'open');
    if (i >= 0) return { ...RINGS[i], label: `RING ${i + 1}` };
  }
  if (sortie.leg === 2) {
    const i = sortie.targetState.findIndex((s) => s !== 'done');
    if (i >= 0) {
      const target = TARGETS[i];
      return { x: target.x, y: heightAt(target.x, target.z) + 60, z: target.z,
        label: target.village.toUpperCase() };
    }
  }
  return { x: RUNWAY.x, y: RUNWAY.plateau + 30, z: RUNWAY.z, label: 'HOME STRIP' };
}

function markerFor(point) {
  const dist = Math.hypot(point.x - plane.x, point.z - plane.z);
  const p = renderer.project(point.x, point.y, point.z);
  const label = `${point.label} · ${(dist / 1000).toFixed(1)} km`;
  if (p) return { x: p.x, y: p.y, label, behind: false };
  const bearing = Math.atan2(point.x - plane.x, -(point.z - plane.z));
  let diff = bearing - plane.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return { x: canvas.width / 2 + Math.sin(diff) * canvas.width * 0.8,
    y: canvas.height * 0.92, label, behind: true };
}

function readInput(dt) {
  let pitch = 0, roll = 0, throttleDelta = 0;
  if (keys.has('KeyS') || keys.has('ArrowDown')) pitch += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) pitch -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 0.55;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 0.55;
  if (mouseSteer) {
    roll = Math.max(-1, Math.min(1, mouseSteer.dx / 130));
    pitch = Math.max(-1, Math.min(1, -mouseSteer.dy / 130));
  }
  void dt;
  return { pitch, roll, throttleDelta };
}

function step(dt, t) {
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const events = [];
  stepFlight(plane, readInput(dt), dt, t, events);
  handleEvents(events, t);
  advanceLegs(prev, t);
  for (const parcel of parcels) {
    const landing = stepParcel(parcel, dt, t);
    if (landing) handleParcelLanding(landing, t);
  }
  // Exhaust puffs and particle ageing.
  if (plane.throttle > 0.25 && !plane.crashed && Math.random() < dt * 26) {
    particles.push({
      x: plane.x - Math.sin(plane.heading) * 9, y: plane.y - 1,
      z: plane.z + Math.cos(plane.heading) * 9,
      vx: 0, vy: 1.5, vz: 0, size: 1.6, life: 0.8,
      colour: 'rgba(235,228,220,0.5)',
    });
  }
  for (const pt of particles) {
    pt.life -= dt;
    pt.x += (pt.vx ?? 0) * dt; pt.y += (pt.vy ?? 0) * dt; pt.z += (pt.vz ?? 0) * dt;
  }
  particles = particles.filter((pt) => pt.life > 0);
  if (plane.stall > 0.5 && t - stallHornAt > 0.85) {
    stallHornAt = t;
    audio.stallHorn();
  }
  audio.update(plane);
}

function startFlight(t) {
  if (started) return;
  started = true;
  briefEl.hidden = true;
  audio.start();
  toast('Shift for full throttle — rotate past 70 kt with S', t, 4.5);
}

// Deterministic scenes for screenshots: the real game, posed mid-sortie.
function poseForShot(name, t) {
  started = true;
  briefEl.hidden = true;
  plane.airborne = true;
  plane.throttle = 0.74;
  plane.speed = 54;
  plane.fuel = 81;
  sortie.startedAt = t - 140;
  startT = t - 140;
  elapsed = 140;
  if (name === 'cover') {
    Object.assign(plane, { x: -70, y: 302, z: -120, heading: -0.46, pitch: 0.06, roll: -0.34 });
    sortie.leg = 1; sortie.score = 1250;
    toast('Ring 1 of 5 — bank into the wind', t, 999);
  } else if (name === 'cockpit') {
    Object.assign(plane, { x: 2600, y: 395, z: -1160, heading: 0.94, pitch: 0.01, roll: 0.14 });
    sortie.leg = 2; sortie.score = 3050; sortie.ringsThreaded = 5;
    sortie.ringState = RINGS.map(() => 'done');
    sortie.parcelsDelivered = 1; sortie.targetState[0] = 'done';
    plane.parcels = 5; camera = 'cockpit';
    toast('Saltmarsh smoke ahead — lead the wind', t, 999);
  } else if (name === 'drop') {
    Object.assign(plane, { x: 2500, y: 470, z: -880, heading: 0.69, pitch: -0.03, roll: 0.40 });
    sortie.leg = 2; sortie.score = 3680; sortie.ringsThreaded = 5;
    sortie.ringState = RINGS.map(() => 'done');
    sortie.parcelsDelivered = 1; sortie.targetState[0] = 'done';
    plane.parcels = 4;
    parcels.push({ x: 2740, y: 345, z: -1200, vx: 6, vz: -4, vy: -7.5, age: 2.4, landed: false });
    toast('Parcel away — canopy drifting downwind', t, 999);
  } else if (name === 'landing') {
    Object.assign(plane, { x: 24, y: 152, z: 1440, heading: -0.03, pitch: -0.055, roll: 0.05 });
    plane.speed = 39; plane.throttle = 0.3; plane.fuel = 34;
    sortie.leg = 3; sortie.score = 4890; sortie.ringsThreaded = 5;
    sortie.ringState = RINGS.map(() => 'done');
    sortie.parcelsDelivered = 3; sortie.targetState = TARGETS.map(() => 'done');
    plane.parcels = 2; elapsed = 402;
    toast('Final — flare over the numbers', t, 999);
  }
}

reset();
if (shot) poseForShot(shot, performance.now() / 1000);

addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  const t = performance.now() / 1000;
  if (e.code === 'Enter' && !started) startFlight(t);
  if (e.code === 'KeyR' && (started || finished)) {
    reset();
    debriefEl.hidden = true;
    briefEl.hidden = true;
    startFlight(t);
  }
  if (!started || finished) return;
  if (e.code === 'Space' && !e.repeat) {
    const parcel = dropParcel(plane);
    if (parcel) {
      parcels.push(parcel);
      toast(`Parcel away — ${plane.parcels} left`, t, 1.8);
    } else if (plane.parcels === 0) toast('No parcels left in the sack', t, 2);
  }
  if (e.code === 'KeyC' && !e.repeat) {
    camera = camera === 'chase' ? 'cockpit' : 'chase';
    toast(camera === 'cockpit' ? 'Cockpit — instruments lit' : 'Chase view', t, 1.6);
  }
  if (e.code === 'KeyP' && !e.repeat) paused = !paused;
  if (e.code === 'KeyM' && !e.repeat) toast(audio.toggleMute() ? 'Sound off' : 'Sound on', t, 1.4);
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
document.getElementById('launch').addEventListener('click',
  () => startFlight(performance.now() / 1000));
document.getElementById('again').addEventListener('click', () => {
  reset();
  debriefEl.hidden = true;
  briefEl.hidden = true;
  startFlight(performance.now() / 1000);
});
canvas.addEventListener('pointerdown', (e) => {
  mouseSteer = { x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
});
addEventListener('pointermove', (e) => {
  if (mouseSteer) {
    mouseSteer.dx = e.clientX - mouseSteer.x0;
    mouseSteer.dy = e.clientY - mouseSteer.y0;
  }
});
addEventListener('pointerup', () => { mouseSteer = null; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  plane.throttle = Math.max(0, Math.min(1, plane.throttle - Math.sign(e.deltaY) * 0.06));
}, { passive: false });

let last = performance.now() / 1000;
function frame(nowMs) {
  const t = nowMs / 1000;
  const dt = Math.min(0.05, Math.max(0, t - last));
  last = t;
  if (started && !paused && !finished && !shot) {
    // Fixed substeps keep the flight model honest at any refresh rate.
    const steps = Math.max(1, Math.round(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) step(dt / steps, t);
    if (sortie.startedAt) elapsed = t - startT;
  } else if (shot) {
    plane.propSpin += dt * 42;
  }
  const wind = windAt(t, plane.y);
  renderer.draw({ plane, sortie, parcels, particles, t, camera });
  if (started) {
    drawHud(ctx, canvas.width, canvas.height, {
      plane, sortie, wind, t, camera, message, elapsed,
      marker: finished ? null : markerFor(objectivePoint()),
    });
    if (paused) {
      ctx.fillStyle = 'rgba(10,12,22,0.45)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffe9bb';
      ctx.font = 'bold 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused — the wind waits', canvas.width / 2, canvas.height / 2);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void LEGS;
