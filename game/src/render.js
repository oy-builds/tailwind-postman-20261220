// Software 3D renderer on a 2D canvas: dawn sky, painter-sorted island
// terrain, villages, rings, the strip, and the little red mail plane.
import { heightAt, TREES, HOUSES, CLOUDS, RINGS, TARGETS, THERMALS, RUNWAY } from './world.js';

const SUN_DIR = { x: 0.72, y: 0.20, z: -0.66 };

function basis(heading, pitch, roll) {
  const f = {
    x: Math.sin(heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: -Math.cos(heading) * Math.cos(pitch),
  };
  let r = { x: -f.z, y: 0, z: f.x };
  const rl = Math.hypot(r.x, r.z) || 1;
  r = { x: r.x / rl, y: 0, z: r.z / rl };
  const u = {
    x: r.y * f.z - r.z * f.y,
    y: r.z * f.x - r.x * f.z,
    z: r.x * f.y - r.y * f.x,
  };
  const c = Math.cos(roll), s = Math.sin(roll);
  return {
    f,
    r: { x: r.x * c - u.x * s, y: r.y * c - u.y * s, z: r.z * c - u.z * s },
    u: { x: r.x * s + u.x * c, y: r.y * s + u.y * c, z: r.z * s + u.z * c },
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const focal = H * 0.98;
  let cam = null, camBasis = null;
  const heightCache = new Map();
  const cachedHeight = (x, z) => {
    const key = x + ',' + z;
    let h = heightCache.get(key);
    if (h === undefined) { h = Math.max(heightAt(x, z), 0); heightCache.set(key, h); }
    return h;
  };

  function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * camBasis.f.x + dy * camBasis.f.y + dz * camBasis.f.z;
    if (cz < 4) return null;
    const cx = dx * camBasis.r.x + dy * camBasis.r.y + dz * camBasis.r.z;
    const cy = dx * camBasis.u.x + dy * camBasis.u.y + dz * camBasis.u.z;
    return { x: W / 2 + (cx / cz) * focal, y: H / 2 - (cy / cz) * focal, z: cz };
  }

  function poly(points, fill) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawSkyAndSea(plane, camPitch, camRoll) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(camRoll);
    const horizon = Math.tan(camPitch) * focal;
    const sky = ctx.createLinearGradient(0, -H, 0, horizon);
    sky.addColorStop(0, '#2c3e70');
    sky.addColorStop(0.45, '#7d7fb4');
    sky.addColorStop(0.78, '#e8907c');
    sky.addColorStop(1, '#ffc98a');
    ctx.fillStyle = sky;
    ctx.fillRect(-W, -H, W * 2, H + horizon);
    const sea = ctx.createLinearGradient(0, horizon, 0, H);
    sea.addColorStop(0, '#e8a37e');
    sea.addColorStop(0.12, '#5d7fa8');
    sea.addColorStop(1, '#274b73');
    ctx.fillStyle = sea;
    ctx.fillRect(-W, horizon, W * 2, H - horizon + H * 0.2);
    ctx.restore();
    // The sun, low in the east, with a dawn halo.
    const sun = project(cam.x + SUN_DIR.x * 9000, cam.y + SUN_DIR.y * 9000,
      cam.z + SUN_DIR.z * 9000);
    if (sun) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 230);
      glow.addColorStop(0, 'rgba(255,236,190,0.95)');
      glow.addColorStop(0.18, 'rgba(255,190,120,0.55)');
      glow.addColorStop(1, 'rgba(255,160,110,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 240, sun.y - 240, 480, 480);
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, 7);
      ctx.fillStyle = '#fff3cf'; ctx.fill();
    }
    void plane;
  }

  function terrainColour(h, slope, hash) {
    if (h < 1.5) return hash > 0.972 ? '#7d9ec0' : '#3e6894';
    if (h < 7) return '#e3c493';                       // sand
    if (h < 55) return hash > 0.5 ? '#7fa653' : '#729a4b'; // meadow
    if (h < 120) return hash > 0.5 ? '#4f7d43' : '#456f3c'; // pine slopes
    if (h < 200) return slope > 0.55 ? '#7a6a63' : '#5d7a4a';
    return h > 265 ? '#eef0f2' : '#8a7a70';            // crag and snowcap
  }

  function drawTerrain(plane) {
    const cell = 92, n = 30;
    const cx0 = Math.round(plane.x / cell), cz0 = Math.round(plane.z / cell);
    const verts = [];
    for (let j = -n; j <= n; j++) {
      const row = [];
      for (let i = -n; i <= n; i++) {
        const x = (cx0 + i) * cell, z = (cz0 + j) * cell;
        const h = cachedHeight(x, z);
        row.push({ x, z, h, p: project(x, h, z) });
      }
      verts.push(row);
    }
    const quads = [];
    for (let j = 0; j < 2 * n; j++) {
      for (let i = 0; i < 2 * n; i++) {
        const a = verts[j][i], b = verts[j][i + 1];
        const c = verts[j + 1][i + 1], d = verts[j + 1][i];
        if (!a.p || !b.p || !c.p || !d.p) continue;
        const depth = (a.p.z + b.p.z + c.p.z + d.p.z) / 4;
        if (depth > 5200) continue;
        quads.push({ a, b, c, d, depth, i: cx0 + i, j: cz0 + j });
      }
    }
    quads.sort((p, q) => q.depth - p.depth);
    for (const q of quads) {
      const h = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
      const slope = Math.max(Math.abs(q.a.h - q.c.h), Math.abs(q.b.h - q.d.h)) / cell;
      const hash = Math.abs(Math.sin(q.i * 12.9898 + q.j * 78.233) * 43758.5453) % 1;
      let colour = terrainColour(h, slope, hash);
      // Dawn shading: east faces catch the light.
      const east = (q.b.h + q.c.h - q.a.h - q.d.h) / (2 * cell);
      if (h >= 1.5 && east > 0.12) colour = shade(colour, 1.14);
      if (h >= 1.5 && east < -0.12) colour = shade(colour, 0.82);
      // Distance haze toward the dawn.
      if (q.depth > 2600) colour = mix(colour, '#c99a8d', (q.depth - 2600) / 2600);
      poly([q.a.p, q.b.p, q.c.p, q.d.p], colour);
    }
  }

  function rgbOf(colour) {
    if (colour[0] === '#') { const n = parseInt(colour.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    return colour.match(/\d+/g).map(Number);
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) * f);
    const g = Math.min(255, ((n >> 8) & 255) * f);
    const b = Math.min(255, (n & 255) * f);
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  function mix(hex, other, f) {
    const a = rgbOf(hex), b = rgbOf(other);
    const ch = (i) => Math.round(a[i] * (1 - f) + b[i] * f);
    return `rgb(${ch(0)},${ch(1)},${ch(2)})`;
  }

  function groundQuad(x, z, w, l, heading, lift, fill) {
    const s = Math.sin(heading), c = Math.cos(heading);
    const corners = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]]
      .map(([lx, lz]) => {
        const wx = x + lx * c + lz * s, wz = z + lx * s - lz * c;
        return project(wx, heightAt(wx, wz) + lift, wz);
      });
    if (corners.some((p) => !p)) return;
    poly(corners, fill);
  }

  function drawRunway(t) {
    const { x, z, length, width } = RUNWAY;
    groundQuad(x, z, width + 26, length + 60, 0, 0.4, '#8a7a5c');
    groundQuad(x, z, width, length, 0, 0.9, '#3c414d');
    for (let i = 0; i < 9; i++) {
      groundQuad(x, z - length / 2 + 60 + i * 82, 3.2, 42, 0, 1.4, '#f2ead2');
    }
    for (const end of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        groundQuad(x + i * 8.5, z + end * (length / 2 - 26), 4.6, 34, 0, 1.4, '#f2ead2');
      }
    }
    // Edge lamps, lit for first light.
    for (let i = 0; i <= 10; i++) {
      for (const side of [-1, 1]) {
        const lx = x + side * (width / 2 + 7), lz = z - length / 2 + i * (length / 10);
        const p = project(lx, heightAt(lx, lz) + 2.4, lz);
        if (!p || p.z > 3200) continue;
        const r = Math.max(1.4, 260 / p.z);
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, 7);
        ctx.fillStyle = 'rgba(255,196,96,0.28)'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7);
        ctx.fillStyle = '#ffd98a'; ctx.fill();
      }
    }
    // Windsock by the threshold.
    const wx = x + width / 2 + 34, wz = z + length / 2 - 70;
    const base = project(wx, heightAt(wx, wz), wz);
    const top = project(wx, heightAt(wx, wz) + 17, wz);
    if (base && top) {
      ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1, 90 / top.z);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      const flap = Math.sin(t * 3.1) * 3;
      ctx.fillStyle = '#e8643c';
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + 44 * (160 / top.z) + 8, top.y + 4 + flap * (60 / top.z));
      ctx.lineTo(top.x, top.y + 9 * (160 / top.z) + 2);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawRing(ring, state, t, isNext) {
    const side = { x: Math.cos(ring.heading), z: Math.sin(ring.heading) };
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      pts.push(project(
        ring.x + side.x * Math.cos(a) * ring.r,
        ring.y + Math.sin(a) * ring.r,
        ring.z + side.z * Math.cos(a) * ring.r));
    }
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) return;
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(t * 4) : 1;
    const colour = state === 'done' ? 'rgba(140,220,160,0.35)'
      : isNext ? `rgba(255,205,84,${pulse})` : 'rgba(232,164,76,0.85)';
    for (const [widthScale, style] of [[3.4, 'rgba(255,170,60,0.20)'], [1, colour]]) {
      ctx.beginPath();
      let pen = false;
      for (const p of pts) {
        if (!p) { pen = false; continue; }
        if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = style;
      ctx.lineWidth = Math.max(2.4, (760 / centre.z) * widthScale);
      ctx.stroke();
    }
    // Corner lamps on the ring.
    for (let i = 0; i < 8; i++) {
      const p = pts[i * 5];
      if (!p) continue;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 300 / p.z), 0, 7);
      ctx.fillStyle = state === 'done' ? '#9fe8b4' : '#ffe2a0'; ctx.fill();
    }
  }

  function drawTarget(target, state, t) {
    const gy = Math.max(heightAt(target.x, target.z), 0);
    for (let i = 0; i < 28; i++) {
      const a0 = (i / 28) * Math.PI * 2, a1 = ((i + 1) / 28) * Math.PI * 2;
      const p0 = project(target.x + Math.cos(a0) * target.r, gy + 2,
        target.z + Math.sin(a0) * target.r);
      const p1 = project(target.x + Math.cos(a1) * target.r, gy + 2,
        target.z + Math.sin(a1) * target.r);
      if (!p0 || !p1) continue;
      ctx.strokeStyle = state === 'done' ? '#7ddc8f'
        : i % 2 ? '#f4ead2' : '#d84f35';
      ctx.lineWidth = Math.max(2, 900 / p0.z);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    // Smoke column: the villagers are awake and expecting post.
    for (let i = 0; i < 9; i++) {
      const f = ((t * 0.055 + i / 9) % 1);
      const p = project(target.x + Math.sin(f * 9 + target.x) * 14 - f * 90,
        gy + 16 + f * 190, target.z + f * 46);
      if (!p) continue;
      const r = (10 + f * 44) * (320 / p.z);
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, r), 0, 7);
      ctx.fillStyle = `rgba(240,238,244,${0.34 * (1 - f)})`;
      ctx.fill();
    }
    if (state !== 'done') {
      const top = project(target.x, gy + 340, target.z);
      const bot = project(target.x, gy, target.z);
      if (top && bot) {
        ctx.strokeStyle = 'rgba(255,205,84,0.30)';
        ctx.lineWidth = Math.max(2, 1400 / bot.z);
        ctx.beginPath(); ctx.moveTo(bot.x, bot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      }
    }
  }

  function drawTree(tree) {
    const p = project(tree.x, tree.y, tree.z);
    if (!p || p.z > 2900) return;
    const s = (30 * tree.s * focal) / p.z / 10;
    if (s < 1.2) return;
    ctx.fillStyle = tree.hue > 0.75 ? '#5d7a35' : '#2f5d3a';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 2.5);
    ctx.lineTo(p.x - s * 0.75, p.y);
    ctx.lineTo(p.x + s * 0.75, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,120,0.35)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 2.5);
    ctx.lineTo(p.x + s * 0.75, p.y);
    ctx.lineTo(p.x, p.y);
    ctx.closePath(); ctx.fill();
  }

  function drawHouse(house) {
    const p = project(house.x, house.y, house.z);
    if (!p || p.z > 3200) return;
    const s = (house.w * focal) / p.z / 10;
    if (s < 1.4) return;
    const wall = house.tone > 0.5 ? '#e8dcc2' : '#d9c8a8';
    ctx.fillStyle = wall;
    ctx.fillRect(p.x - s, p.y - s * 0.95, s * 2, s * 0.95);
    ctx.fillStyle = house.tone > 0.72 ? '#7a4a3a' : '#a34a34';
    ctx.beginPath();
    ctx.moveTo(p.x - s * 1.18, p.y - s * 0.95);
    ctx.lineTo(p.x, p.y - s * 1.75);
    ctx.lineTo(p.x + s * 1.18, p.y - s * 0.95);
    ctx.closePath(); ctx.fill();
    if (s > 5) { // lit window, kettle on
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(p.x - s * 0.42, p.y - s * 0.68, s * 0.34, s * 0.4);
    }
  }

  function drawCloud(cloud, t) {
    const drift = (t * cloud.drift * 3) % 12000;
    let x = cloud.x + drift;
    if (x > 6000) x -= 12000;
    const p = project(x, cloud.y, cloud.z);
    if (!p || p.z > 7000) return;
    const s = (cloud.s * focal) / p.z / 16;
    ctx.fillStyle = 'rgba(255,220,205,0.55)';
    for (const [ox, oy, r] of [[0, 0, 1], [-0.8, 0.14, 0.7], [0.85, 0.1, 0.75], [0.2, -0.3, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, r * s, r * s * 0.34, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(146,130,180,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.22, s * 1.15, s * 0.24, 0, 0, 7);
    ctx.fill();
  }

  function drawThermal(th, t) {
    for (let i = 0; i < 5; i++) {
      const f = ((t * 0.09 + i / 5) % 1);
      const a = f * 7 + th.x;
      const p = project(th.x + Math.cos(a) * th.r * 0.45, 60 + f * 900,
        th.z + Math.sin(a) * th.r * 0.45);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.5, (26 * (1 - f)) * 200 / p.z), 0, 7);
      ctx.fillStyle = `rgba(255,240,200,${0.30 * (1 - f)})`;
      ctx.fill();
    }
  }

  function drawParcel(parcel) {
    const p = project(parcel.x, parcel.y, parcel.z);
    if (!p) return;
    const s = Math.max(3.5, 1700 / p.z);
    if (parcel.age > 0.9 && !parcel.landed) {
      ctx.fillStyle = '#d84f35';
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 2.1, s * 1.7, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(244,234,210,0.9)';
      ctx.lineWidth = 1;
      for (const dx of [-1.5, 0, 1.5]) {
        ctx.beginPath();
        ctx.moveTo(p.x + dx * s, p.y - s * 2.1);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#b98a52';
    ctx.fillRect(p.x - s * 0.8, p.y - s * 0.6, s * 1.6, s * 1.2);
    ctx.strokeStyle = '#7a5a34';
    ctx.strokeRect(p.x - s * 0.8, p.y - s * 0.6, s * 1.6, s * 1.2);
  }

  // The mail plane from behind and above: red wings, cream tips, a sack of
  // letters, and a prop disc that blurs with the throttle.
  function drawPlaneChase(plane, t) {
    const anchor = project(plane.x, plane.y, plane.z);
    const cx = anchor ? anchor.x : W / 2;
    const cy = (anchor ? anchor.y : H / 2) + 26;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.roll * 0.55);
    const flex = Math.sin(t * 7) * 1.6 + Math.abs(plane.roll) * 5;
    // Tailplane and fin (nearest the camera).
    ctx.fillStyle = '#a83a2c';
    ctx.beginPath();
    ctx.moveTo(-86, 74); ctx.lineTo(-14, 58); ctx.lineTo(14, 58); ctx.lineTo(86, 74);
    ctx.lineTo(78, 88); ctx.lineTo(-78, 88); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9452f';
    ctx.beginPath();
    ctx.moveTo(-7, 88); ctx.lineTo(0, 34); ctx.lineTo(9, 88); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ead2';
    ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✉', 0, 80);
    // Main wing with cream tips and envelope roundels.
    const wing = ctx.createLinearGradient(-238, 0, 238, 0);
    wing.addColorStop(0, '#e8d9b0'); wing.addColorStop(0.16, '#c9452f');
    wing.addColorStop(0.5, '#d8503a'); wing.addColorStop(0.84, '#c9452f');
    wing.addColorStop(1, '#e8d9b0');
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.moveTo(-238, -6 - flex); ctx.lineTo(-40, -26); ctx.lineTo(40, -26);
    ctx.lineTo(238, -6 - flex); ctx.lineTo(230, 16 - flex); ctx.lineTo(36, 4);
    ctx.lineTo(-36, 4); ctx.lineTo(-230, 16 - flex); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,30,20,0.45)'; ctx.lineWidth = 1.4;
    for (const x of [-180, -120, -64, 64, 120, 180]) {
      ctx.beginPath(); ctx.moveTo(x, -18 + Math.abs(x) * 0.045);
      ctx.lineTo(x, 8 - Math.abs(x) * 0.02); ctx.stroke();
    }
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(side * 152, -4 - flex * 0.6, 21, 0, 7);
      ctx.fillStyle = '#f4ead2'; ctx.fill();
      ctx.strokeStyle = '#a83a2c'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#a83a2c'; ctx.font = 'bold 19px Georgia, serif';
      ctx.fillText('✉', side * 152, 3 - flex * 0.6);
      // Aileron hinge line.
      ctx.strokeStyle = 'rgba(90,30,20,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(side * 120, 10 - flex * 0.5);
      ctx.lineTo(side * 224, 12 - flex);
      ctx.stroke();
    }
    // Fuselage spine, canopy and mail sack.
    const body = ctx.createLinearGradient(-26, 0, 26, 0);
    body.addColorStop(0, '#8f3122'); body.addColorStop(0.5, '#d8503a');
    body.addColorStop(1, '#8f3122');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-15, 86); ctx.quadraticCurveTo(-27, 10, -19, -44);
    ctx.quadraticCurveTo(-13, -78, 0, -84);
    ctx.quadraticCurveTo(13, -78, 19, -44);
    ctx.quadraticCurveTo(27, 10, 15, 86);
    ctx.quadraticCurveTo(0, 94, -15, 86); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ead2';
    ctx.fillRect(-19, 30, 38, 9);
    ctx.beginPath(); ctx.ellipse(0, -26, 13.5, 24, 0, 0, 7);
    ctx.fillStyle = '#9fd4e8'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-4, -36, 5, 12, -0.3, 0, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    ctx.fillStyle = '#b98a52';
    ctx.beginPath(); ctx.ellipse(0, 52, 14, 17, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-13, 42); ctx.quadraticCurveTo(0, 50, 13, 42); ctx.stroke();
    ctx.fillStyle = '#5d4020'; ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText('POST', 0, 58);
    // Struts and fixed gear.
    ctx.strokeStyle = '#5d4a3a'; ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 16, 6); ctx.lineTo(side * 44, 40); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(side * 48, 48, 8, 13, 0, 0, 7);
      ctx.fillStyle = '#26262e'; ctx.fill();
      ctx.beginPath(); ctx.arc(side * 48, 48, 3.4, 0, 7);
      ctx.fillStyle = '#c9c2ae'; ctx.fill();
    }
    // Propeller disc at the nose.
    const blur = 0.16 + plane.throttle * 0.3;
    ctx.beginPath(); ctx.ellipse(0, -86, 66, 13, 0, 0, 7);
    ctx.fillStyle = `rgba(40,34,40,${blur})`; ctx.fill();
    ctx.save();
    ctx.translate(0, -86); ctx.rotate(plane.propSpin);
    ctx.fillStyle = 'rgba(70,48,34,0.85)';
    ctx.fillRect(-64, -3.4, 128, 6.8);
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, -86, 7, 0, 7);
    ctx.fillStyle = '#e8c96a'; ctx.fill();
    ctx.restore();
  }

  function drawCockpitFrame(plane) {
    // Nose and prop ahead, windshield pillars, leather coaming.
    ctx.beginPath(); ctx.ellipse(W / 2, H * 0.60, 66, 15, 0, 0, 7);
    ctx.fillStyle = `rgba(40,34,40,${0.14 + plane.throttle * 0.26})`; ctx.fill();
    ctx.save();
    ctx.translate(W / 2, H * 0.60); ctx.rotate(plane.propSpin);
    ctx.fillStyle = 'rgba(70,48,34,0.8)';
    ctx.fillRect(-92, -4, 184, 8);
    ctx.restore();
    const nose = ctx.createLinearGradient(W / 2 - 90, 0, W / 2 + 90, 0);
    nose.addColorStop(0, '#8f3122'); nose.addColorStop(0.5, '#d8503a');
    nose.addColorStop(1, '#8f3122');
    ctx.fillStyle = nose;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 34, H * 0.60);
    ctx.quadraticCurveTo(W / 2 - 62, H * 0.80, W / 2 - 78, H);
    ctx.lineTo(W / 2 + 78, H);
    ctx.quadraticCurveTo(W / 2 + 62, H * 0.80, W / 2 + 34, H * 0.60);
    ctx.quadraticCurveTo(W / 2, H * 0.555, W / 2 - 34, H * 0.60);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a2a20';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side < 0 ? 0 : W, 0);
      ctx.lineTo(side < 0 ? 64 : W - 64, 0);
      ctx.lineTo(side < 0 ? 205 : W - 205, H * 0.72);
      ctx.lineTo(side < 0 ? 0 : W, H * 0.86);
      ctx.closePath();
      ctx.fillStyle = 'rgba(38,28,24,0.92)';
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(38,28,24,0.95)';
    ctx.fillRect(0, 0, W, 34);
  }

  function drawShadow(plane) {
    const gy = Math.max(heightAt(plane.x, plane.z), 0);
    const p = project(plane.x, gy + 1, plane.z);
    if (!p) return;
    const agl = Math.max(0, plane.y - gy);
    const s = Math.max(6, (1500 / Math.max(p.z, 60)) * Math.max(0.25, 1 - agl / 700));
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s * 2.1, s * 0.5, -plane.roll * 0.4, 0, 7);
    ctx.fillStyle = `rgba(20,26,40,${Math.max(0.05, 0.34 - agl / 1600)})`;
    ctx.fill();
  }

  return {
    project: (x, y, z) => project(x, y, z),
    draw(state) {
      const { plane, sortie, parcels, particles, t, camera } = state;
      const chase = camera === 'chase';
      const camPitch = chase ? plane.pitch * 0.52 - 0.055 : plane.pitch;
      const camRoll = chase ? plane.roll * 0.42 : plane.roll;
      if (chase) {
        const back = 46, up = 13;
        cam = {
          x: plane.x - Math.sin(plane.heading) * back,
          y: plane.y + up,
          z: plane.z + Math.cos(plane.heading) * back,
        };
      } else {
        cam = { x: plane.x, y: plane.y + 2.2, z: plane.z };
      }
      camBasis = basis(plane.heading, camPitch, camRoll);
      drawSkyAndSea(plane, camPitch, camRoll);
      for (const cloud of CLOUDS) drawCloud(cloud, t);
      drawTerrain(plane);
      drawRunway(t);
      for (const th of THERMALS) drawThermal(th, t);
      TARGETS.forEach((target, i) => drawTarget(target, sortie.targetState[i], t));
      // Far-to-near scatter so villages sit in their fields.
      const scatter = [];
      for (const tree of TREES) {
        const d = Math.hypot(tree.x - plane.x, tree.z - plane.z);
        if (d < 2900) scatter.push({ d, fn: () => drawTree(tree) });
      }
      for (const house of HOUSES) {
        const d = Math.hypot(house.x - plane.x, house.z - plane.z);
        if (d < 3200) scatter.push({ d, fn: () => drawHouse(house) });
      }
      scatter.sort((a, b) => b.d - a.d);
      for (const item of scatter) item.fn();
      const nextRing = sortie.ringState.findIndex((s) => s === 'open');
      RINGS.forEach((ring, i) => drawRing(ring, sortie.ringState[i], t, i === nextRing));
      for (const parcel of parcels) drawParcel(parcel);
      drawShadow(plane);
      for (const pt of particles) {
        const p = project(pt.x, pt.y, pt.z);
        if (!p) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, pt.size * 220 / p.z), 0, 7);
        ctx.fillStyle = pt.colour;
        ctx.fill();
      }
      if (chase) drawPlaneChase(plane, t);
      else drawCockpitFrame(plane);
    },
  };
}
