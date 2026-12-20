// Instruments: compass ribbon, speed and altitude tapes, mission card,
// fuel and hull bars, wind arrow, chart inset, and the cockpit gauge panel.
import { ISLANDS, RINGS, TARGETS, RUNWAY } from './world.js';
import { LEGS, legObjective } from './missions.js';
import { STALL_SPEED } from './flight.js';

const INK = '#f4ead2', GOLD = '#ffd98a', PANEL = 'rgba(16,20,34,0.72)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function compassRibbon(ctx, W, headingDeg) {
  const w = 460, x = W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 40);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, 40, 10); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const px = W / 2 + (deg - headingDeg + (deg - headingDeg > 180 ? -360 : deg - headingDeg < -180 ? 360 : 0)) * 3.4;
    if (px < x + 6 || px > x + w - 6) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? GOLD : 'rgba(244,234,210,0.55)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(px, y + 26); ctx.lineTo(px, y + (major ? 14 : 20)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] ?? String(deg / 10).padStart(2, '0');
      ctx.fillStyle = label.length === 1 ? GOLD : INK;
      ctx.font = `bold ${label.length === 1 ? 17 : 13}px ui-monospace, monospace`;
      ctx.fillText(label, px, y + 13);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 40); ctx.lineTo(W / 2 + 7, y + 40); ctx.lineTo(W / 2, y + 50);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg) % 360).padStart(3, '0')}°`, W / 2, y + 66);
}

function tape(ctx, x, y, h, value, step, label, unit, dangerBelow = null) {
  panel(ctx, x, y, 74, h);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, 74, h, 10); ctx.clip();
  const pxPer = h / (step * 6);
  const base = Math.round(value / step) * step;
  ctx.textAlign = 'right';
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * pxPer;
    if (py < y + 8 || py > y + h - 8) continue;
    const danger = dangerBelow !== null && v < dangerBelow;
    ctx.strokeStyle = danger ? '#ff7a5c' : 'rgba(244,234,210,0.6)';
    ctx.beginPath(); ctx.moveTo(x + 52, py); ctx.lineTo(x + 66, py); ctx.stroke();
    ctx.fillStyle = danger ? '#ff9a7c' : INK;
    ctx.font = '12px ui-monospace, monospace';
    ctx.fillText(String(v), x + 48, py + 4);
  }
  ctx.restore();
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 15, 62, 30, 6);
  ctx.fillStyle = GOLD; ctx.fill();
  ctx.fillStyle = '#2a1a10';
  ctx.font = 'bold 19px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + 37, y + h / 2 + 7);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.fillText(`${label} ${unit}`, x + 37, y - 8);
}

function bar(ctx, x, y, w, label, frac, colour) {
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 4);
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w * frac), 11, 5);
  ctx.fillStyle = colour; ctx.fill();
}

function chartInset(ctx, W, H, plane, sortie) {
  const s = 150, x = W - s - 18, y = H - s - 18;
  panel(ctx, x, y, s, s, 12);
  const scale = s / 9500;
  const px = (wx) => x + s / 2 + wx * scale;
  const py = (wz) => y + s / 2 + wz * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, s, s, 12); ctx.clip();
  ctx.fillStyle = '#2c4a6e'; ctx.fillRect(x, y, s, s);
  for (const isl of ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(px(isl.x), py(isl.z), isl.r * scale, isl.r * scale * 0.9, 0, 0, 7);
    ctx.fillStyle = '#6f9a52'; ctx.fill();
    ctx.strokeStyle = '#e3c493'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.strokeStyle = '#f4ead2'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px(RUNWAY.x), py(RUNWAY.z - RUNWAY.length / 2));
  ctx.lineTo(px(RUNWAY.x), py(RUNWAY.z + RUNWAY.length / 2));
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    ctx.beginPath(); ctx.arc(px(ring.x), py(ring.z), 4.5, 0, 7);
    ctx.fillStyle = sortie.ringState[i] === 'done' ? '#7ddc8f' : GOLD; ctx.fill();
  });
  TARGETS.forEach((target, i) => {
    ctx.fillStyle = sortie.targetState[i] === 'done' ? '#7ddc8f' : '#ff8a5c';
    ctx.fillRect(px(target.x) - 4, py(target.z) - 4, 8, 8);
  });
  ctx.save();
  ctx.translate(px(plane.x), py(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ff5c43';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('BRAMBLEWICK CHART · N↑', x + 10, y + 16);
}

function gauge(ctx, cx, cy, r, label, frac, text, colour = GOLD) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = '#141824'; ctx.fill();
  ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(244,234,210,0.75)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7);
  ctx.fillStyle = GOLD; ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.fillText(text, cx, cy + r * 0.52 + 17);
}

function cockpitPanel(ctx, W, H, plane, headingDeg) {
  const y = H - 178;
  ctx.beginPath();
  ctx.moveTo(120, H); ctx.lineTo(210, y); ctx.lineTo(W - 210, y); ctx.lineTo(W - 120, H);
  ctx.closePath();
  const wood = ctx.createLinearGradient(0, y, 0, H);
  wood.addColorStop(0, '#4a3423'); wood.addColorStop(1, '#2c1e14');
  ctx.fillStyle = wood; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  const knots = plane.speed * 1.944, feet = plane.y * 3.281;
  gauge(ctx, W / 2 - 330, y + 86, 62, 'AIRSPEED KT', knots / 180, String(Math.round(knots)));
  // Artificial horizon.
  const hx = W / 2 - 165, hy = y + 86, hr = 62;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 90;
  ctx.fillStyle = '#6d9ec9'; ctx.fillRect(-hr, -hr + pitchPx, hr * 2, hr);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-hr, pitchPx, hr * 2, hr);
  ctx.strokeStyle = '#f4ead2'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-hr, pitchPx); ctx.lineTo(hr, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7);
  ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hx - 34, hy); ctx.lineTo(hx - 10, hy); ctx.lineTo(hx, hy + 7);
  ctx.lineTo(hx + 10, hy); ctx.lineTo(hx + 34, hy); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center'; ctx.fillText('HORIZON', hx, hy + hr * 0.62);
  gauge(ctx, W / 2, y + 86, 62, 'ALTITUDE FT', (feet % 1000) / 1000,
    feet.toLocaleString('en-US', { maximumFractionDigits: 0 }));
  gauge(ctx, W / 2 + 165, y + 86, 62, 'HEADING', headingDeg / 360,
    `${String(Math.round(headingDeg) % 360).padStart(3, '0')}°`);
  gauge(ctx, W / 2 + 330, y + 86, 62, 'FUEL', plane.fuel / 100,
    `${Math.round(plane.fuel)}%`, plane.fuel < 22 ? '#ff7a5c' : GOLD);
}

export function drawHud(ctx, W, H, state) {
  const { plane, sortie, wind, t, camera, message, marker, elapsed } = state;
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  const knots = plane.speed * 1.944;
  const feet = plane.y * 3.281;

  compassRibbon(ctx, W, headingDeg);
  tape(ctx, 18, 190, 300, knots, 10, 'SPEED', 'KT', STALL_SPEED * 1.944);
  tape(ctx, W - 92, 190, 300, feet, 200, 'ALT', 'FT');
  // Vertical speed readout under the altitude tape.
  panel(ctx, W - 92, 502, 74, 34);
  ctx.fillStyle = plane.vy >= 0 ? '#9fe8b4' : '#ffb08a';
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${plane.vy >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(plane.vy * 197))}`, W - 55, 524);
  ctx.fillStyle = GOLD; ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.fillText('FT/MIN', W - 55, 548);

  // Mission card.
  panel(ctx, 18, 18, 330, 96);
  const leg = LEGS[Math.min(sortie.leg, LEGS.length - 1)];
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(sortie.leg >= LEGS.length ? 'Sortie complete' : leg.title, 34, 44);
  ctx.fillStyle = INK;
  ctx.font = '13.5px Georgia, serif';
  const briefLines = (sortie.leg >= LEGS.length ? 'The villages have their post.' : leg.brief).split('\n');
  briefLines.forEach((line, i) => ctx.fillText(line, 34, 66 + i * 17));
  ctx.fillStyle = '#9fe8b4';
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText(legObjective(sortie), 34, 104);

  // Score and clock.
  panel(ctx, W - 218, 18, 200, 62);
  ctx.textAlign = 'right';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 24px ui-monospace, monospace';
  ctx.fillText(sortie.score.toLocaleString('en-US'), W - 36, 50);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(elapsed % 60)).padStart(2, '0');
  ctx.fillStyle = INK;
  ctx.font = '13px ui-monospace, monospace';
  ctx.fillText(`SCORE · ${mm}:${ss}`, W - 36, 70);

  // Objective marker (screen position computed by main via the renderer).
  if (marker) {
    const mx = Math.max(70, Math.min(W - 70, marker.x));
    const my = Math.max(110, Math.min(H - 90, marker.y));
    const off = mx !== marker.x || my !== marker.y || marker.behind;
    ctx.save();
    ctx.translate(mx, my);
    if (off) ctx.rotate(Math.atan2(marker.y - H / 2, marker.x - W / 2) + Math.PI / 2);
    ctx.fillStyle = 'rgba(255,205,84,0.92)';
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(11, 6); ctx.lineTo(0, 0); ctx.lineTo(-11, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = 'bold 12.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(marker.label, mx, my + 26);
  }

  // Fuel, hull, parcels, throttle, wind — bottom-left cluster.
  panel(ctx, 18, H - 132, 252, 114);
  bar(ctx, 36, H - 96, 216, `FUEL ${Math.round(plane.fuel)}%`, plane.fuel / 100,
    plane.fuel < 22 ? '#ff7a5c' : '#eda94e');
  bar(ctx, 36, H - 66, 216, `HULL ${Math.round(100 - plane.damage)}%`,
    (100 - plane.damage) / 100, plane.damage > 55 ? '#ff7a5c' : '#7ddc8f');
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`✉ PARCELS  ${plane.parcels} / 6`, 36, H - 30);
  panel(ctx, 286, H - 132, 150, 114);
  bar(ctx, 302, H - 96, 118, `THROTTLE ${Math.round(plane.throttle * 100)}%`,
    plane.throttle, '#ffd98a');
  ctx.fillStyle = INK;
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText(`WIND ${Math.round(wind.strength * 1.944)} KT`, 302, H - 58);
  ctx.save();
  ctx.translate(330, H - 38);
  ctx.rotate(wind.dir - plane.heading);
  ctx.fillStyle = '#9fd4e8';
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(6, 8); ctx.lineTo(0, 3); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#b9c2d8';
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillText('blowing to', 352, H - 34);

  if (camera === 'cockpit') cockpitPanel(ctx, W, H, plane, headingDeg);
  else chartInset(ctx, W, H, plane, sortie);

  // Warnings and toasts.
  ctx.textAlign = 'center';
  if (plane.stall > 0.35 && Math.floor(t * 3) % 2 === 0) {
    ctx.fillStyle = '#ff6a4a';
    ctx.font = 'bold 34px ui-monospace, monospace';
    ctx.fillText('⚠ STALL — NOSE DOWN, ADD POWER', W / 2, 150);
  } else if (plane.fuel < 18 && plane.airborne && Math.floor(t * 2) % 2 === 0) {
    ctx.fillStyle = '#ffb08a';
    ctx.font = 'bold 24px ui-monospace, monospace';
    ctx.fillText('LOW FUEL — HOME IS A DECISION NOW', W / 2, 150);
  } else if (plane.lift > 1.6) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText('☀ thermal lift — free height', W / 2, 148);
  }
  if (message && t < message.until) {
    ctx.font = 'bold 27px Georgia, serif';
    const w = ctx.measureText(message.text).width + 52;
    panel(ctx, W / 2 - w / 2, H * 0.285, w, 48, 24);
    ctx.fillStyle = '#ffe9bb';
    ctx.fillText(message.text, W / 2, H * 0.285 + 32);
  }
}
