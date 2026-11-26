// The heads-up display: glass instruments over the world — a compass strip,
// speed and altitude tapes, an attitude ball, throttle and fuel, damage and
// score — plus the title, pause and end screens. Everything is drawn, never an
// image, so the instruments are lit in every screenshot.

import { VIEW, PALETTE } from './config.js';
import { toFeet, toKnots } from './aircraft.js';
import { MISSIONS } from './missions.js';

const W = VIEW.width;
const H = VIEW.height;

/** A filled rounded rectangle, the glass panel behind the instruments. */
function panel(ctx, x, y, w, h, radius = 8) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = 'rgba(8, 18, 28, 0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 220, 240, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Compass points, in degrees, for the heading strip. */
const COMPASS_POINTS = [
  [0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'],
  [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'],
];

/** The heading strip across the top: ticks every 15 degrees, N/E/S/W named. */
export function drawCompass(ctx, heading) {
  const centreX = W / 2;
  const top = 14;
  panel(ctx, centreX - 210, top, 420, 34);
  ctx.save();
  ctx.beginPath();
  ctx.rect(centreX - 210, top, 420, 34);
  ctx.clip();
  const degrees = ((heading * 180) / Math.PI % 360 + 360) % 360;
  const pxPerDegree = 2.4;
  for (let offset = -90; offset <= 90; offset += 15) {
    const angle = Math.round((degrees + offset) / 15) * 15;
    const shown = ((angle % 360) + 360) % 360;
    const x = centreX + (angle - degrees) * pxPerDegree;
    const point = COMPASS_POINTS.find(([deg]) => deg === shown);
    ctx.strokeStyle = PALETTE.hudWhite;
    ctx.lineWidth = point ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, top + 8);
    ctx.lineTo(x, top + (point ? 20 : 15));
    ctx.stroke();
    if (point) {
      ctx.fillStyle = PALETTE.hudWhite;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(point[1], x, top + 31);
    }
  }
  ctx.restore();
  // The lubber line: a fixed caret over the current heading.
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(centreX - 7, top + 2);
  ctx.lineTo(centreX + 7, top + 2);
  ctx.lineTo(centreX, top + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const shownDegrees = degrees === 360 ? 0 : degrees;
  ctx.fillText(`${String(Math.round(shownDegrees)).padStart(3, '0')}°`, centreX, top + 62);
}

/** A vertical tape: ticks, numbers and a boxed current value. */
function drawTape(ctx, x, y, height, value, unit, step, format) {
  panel(ctx, x, y, 86, height);
  const centreY = y + height / 2;
  const pxPerUnit = height / (step * 8);
  const base = Math.round(value / step) * step;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, 86, height);
  ctx.clip();
  for (let delta = -4; delta <= 4; delta += 1) {
    const tickValue = base + delta * step;
    if (tickValue < 0) continue;
    const ty = centreY - (tickValue - value) * pxPerUnit;
    if (ty < y + 12 || ty > y + height - 12) continue;
    ctx.strokeStyle = 'rgba(242, 247, 250, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 8, ty);
    ctx.lineTo(x + 20, ty);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudWhite;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(format(tickValue), x + 24, ty + 4);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.fillRect(x + 2, centreY - 13, 82, 26);
  ctx.fillStyle = '#0a1a12';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${format(value)} ${unit}`, x + 43, centreY + 6);
}

/** Speed on the left, altitude on the right. */
export function drawSpeedAltitude(ctx, speed, altitude) {
  drawTape(ctx, 16, 90, 260, toKnots(speed), 'KT', 20, (v) => String(Math.round(v)));
  drawTape(ctx, W - 102, 90, 260, toFeet(altitude), 'FT', 500, (v) => String(Math.round(v)));
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AIRSPEED', 16, 82);
  ctx.textAlign = 'right';
  ctx.fillText('ALTITUDE', W - 16, 82);
}

/** The attitude ball: sky and ground halves, a horizon line, pitch ladder. */
export function drawAttitude(ctx, pitch, bank) {
  const cx = W / 2;
  const cy = H - 118;
  const radius = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-bank);
  const pitchPx = Math.max(-radius, Math.min(radius, pitch * 120));
  ctx.fillStyle = '#3f8fd0';
  ctx.fillRect(-radius, -radius - pitchPx, radius * 2, radius + pitchPx);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-radius, -pitchPx, radius * 2, radius + pitchPx);
  ctx.strokeStyle = PALETTE.hudWhite;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius, -pitchPx);
  ctx.lineTo(radius, -pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(242, 247, 250, 0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Fixed wings: the aircraft symbol never moves with the ball.
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy);
  ctx.lineTo(cx - 12, cy);
  ctx.moveTo(cx + 12, cy);
  ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 4);
  ctx.lineTo(cx, cy + 4);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + radius + 16);
}

/** Throttle bar, fuel gauge and damage bar along the bottom. */
export function drawEngine(ctx, throttle, fuel, damage, score) {
  // Throttle, bottom left.
  panel(ctx, 16, H - 118, 34, 100);
  const fillH = 92 * throttle;
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.fillRect(20, H - 22 - fillH, 26, fillH);
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', 33, H - 126);
  ctx.fillText(`${Math.round(throttle * 100)}%`, 33, H - 8);
  // Fuel, beside it.
  panel(ctx, 58, H - 118, 150, 30);
  ctx.fillStyle = fuel < 25 ? PALETTE.hudRed : PALETTE.hudGreen;
  ctx.fillRect(62, H - 114, 142 * Math.max(0, fuel / 100), 22);
  ctx.fillStyle = '#0a1a12';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`FUEL ${Math.round(fuel)}`, 133, H - 97);
  // Damage, under the fuel.
  panel(ctx, 58, H - 82, 150, 30);
  ctx.fillStyle = damage > 0 ? PALETTE.hudRed : 'rgba(242, 247, 250, 0.25)';
  ctx.fillRect(62, H - 78, 142 * Math.min(1, damage / 100), 22);
  ctx.fillStyle = damage > 0 ? '#fff' : PALETTE.hudWhite;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(damage > 0 ? `DAMAGE ${Math.round(damage)}` : 'DAMAGE 0', 133, H - 61);
  // Score, bottom right.
  panel(ctx, W - 178, H - 118, 162, 52);
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCORE', W - 97, H - 98);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(String(score), W - 97, H - 74);
}

/** The mission banner under the compass. */
export function drawBanner(ctx, text) {
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, 100);
}

/** A big centre message (ring collected, course complete) that fades. */
export function drawMessage(ctx, text, age) {
  if (!text || age > 2.2) return;
  const alpha = age < 1.6 ? 1 : 1 - (age - 1.6) / 0.6;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, 190);
  ctx.restore();
}

/** Flashing warnings: low fuel, terrain ahead, pull up. */
export function drawWarnings(ctx, plane, terrainAhead, now) {
  const warnings = [];
  if (plane.fuel > 0 && plane.fuel < 20) warnings.push('LOW FUEL');
  if (terrainAhead) warnings.push('TERRAIN — PULL UP');
  if (plane.fuel <= 0) warnings.push('FUEL EMPTY — GLIDING');
  if (warnings.length === 0) return;
  if (Math.floor(now * 2) % 2 === 0) return; // blink
  ctx.fillStyle = PALETTE.hudRed;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(warnings.join('   ·   '), W / 2, 240);
}

/** The title screen: name, the three sorties, and the keys. */
export function drawTitle(ctx, selected) {
  ctx.fillStyle = 'rgba(6, 14, 24, 0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKYLARK RIDGE', W / 2, 190);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('A flight game over one valley, three sorties, one runway.', W / 2, 226);
  MISSIONS.forEach((mission, index) => {
    const y = 300 + index * 62;
    if (index === selected) {
      ctx.fillStyle = 'rgba(141, 255, 158, 0.16)';
      ctx.fillRect(W / 2 - 320, y - 30, 640, 60);
      ctx.strokeStyle = PALETTE.hudGreen;
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 320, y - 30, 640, 60);
    }
    ctx.fillStyle = index === selected ? PALETTE.hudGreen : PALETTE.hudWhite;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(mission.name, W / 2 - 300, y);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(242, 247, 250, 0.85)';
    ctx.fillText(mission.short, W / 2 - 300, y + 24);
    ctx.textAlign = 'right';
    ctx.fillText(index === selected ? '▶ ENTER' : 'key ' + (index + 1), W / 2 + 300, y);
  });
  ctx.fillStyle = 'rgba(242, 247, 250, 0.9)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Arrows pitch and bank  ·  W/S throttle  ·  Space airbrake  ·  Mouse steers  ·  P pause  ·  M mute', W / 2, 540);
  ctx.fillText('Fly the rings, mind the fuel, and put her down on runway 27.', W / 2, 566);
}

/** A dim overlay with one line of text. */
export function drawOverlay(ctx, title, sub) {
  ctx.fillStyle = 'rgba(6, 14, 24, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, H / 2 - 10);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242, 247, 250, 0.9)';
  ctx.fillText(sub, W / 2, H / 2 + 30);
}
