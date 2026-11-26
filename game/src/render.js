// The world painter: sky, sun and clouds, a voxel-marched valley floor, the
// runway, the sky rings and the aircraft itself, all in one consistent style.
// The camera chases the aircraft from behind, its heading and pitch smoothed
// so the view never fights the pilot.

import { VIEW, CAMERA, PALETTE, RUNWAY } from './config.js';
import { smoothstep } from './terrain.js';

const W = VIEW.width;
const H = VIEW.height;
const COLS = 320;
const COL_W = W / COLS;
const TAN_HALF_FOV = Math.tan(CAMERA.halfFov);

/** Parse a '#rrggbb' or 'rgb(r, g, b)' colour into [r, g, b]. */
function parseColour(colour) {
  if (colour[0] === '#') {
    const value = parseInt(colour.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }
  const match = colour.match(/rgb\((\d+), (\d+), (\d+)\)/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [0, 0, 0];
}

/** Mix two colours by t (0 is the first, 1 the second); either may be hex or rgb(). */
function mixHex(a, b, t) {
  const pa = parseColour(a);
  const pb = parseColour(b);
  const r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
  const g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
  const bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Build the renderer for one canvas; the camera state lives inside it. */
export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const cam = { heading: 0, pitch: 0, x: 0, y: 60, z: -26 };
  const yBuffer = new Float32Array(COLS);

  /** Ease the camera toward the aircraft's heading and pitch. */
  function updateCamera(plane, dt) {
    const blend = Math.min(1, dt * 3.2);
    let dHeading = plane.heading - cam.heading;
    while (dHeading > Math.PI) dHeading -= Math.PI * 2;
    while (dHeading < -Math.PI) dHeading += Math.PI * 2;
    cam.heading += dHeading * blend;
    cam.pitch += (plane.pitch * 0.7 - cam.pitch) * blend;
    cam.x = plane.x - Math.sin(cam.heading) * CAMERA.behind;
    cam.z = plane.z - Math.cos(cam.heading) * CAMERA.behind;
    cam.y = plane.y + CAMERA.above;
  }

  /**
   * Project a world point into screen space, rotating by the camera's heading
   * and pitch. Returns null when the point is behind the camera.
   */
  function project(x, y, z) {
    const dx = x - cam.x;
    const dz = z - cam.z;
    const dy = y - cam.y;
    const cosH = Math.cos(cam.heading);
    const sinH = Math.sin(cam.heading);
    const rx = dx * cosH - dz * sinH;
    const rz = dx * sinH + dz * cosH;
    if (rz < 2) return null;
    const cosP = Math.cos(cam.pitch);
    const sinP = Math.sin(cam.pitch);
    const ry = dy * cosP - rz * sinP;
    const rz2 = dy * sinP + rz * cosP;
    if (rz2 < 2) return null;
    return {
      x: W / 2 + (rx * CAMERA.focal) / rz2,
      y: H / 2 - (ry * CAMERA.focal) / rz2,
      dist: rz2,
    };
  }

  /** The sky: a vertical gradient, the sun, and the haze band at the horizon. */
  function drawSky(now, storm) {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, storm ? '#5a6d80' : PALETTE.skyTop);
    gradient.addColorStop(0.55, storm ? '#8fa3b5' : PALETTE.skyMid);
    gradient.addColorStop(0.72, storm ? '#b9c8d2' : PALETTE.skyHorizon);
    gradient.addColorStop(1, storm ? '#b9c8d2' : PALETTE.skyHorizon);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
    // The sun hangs to the right of the valley, its glow over the haze.
    const sunAngle = cam.heading + 0.55;
    const sunPoint = {
      x: cam.x + Math.sin(sunAngle) * 3000,
      y: cam.y + 900,
      z: cam.z + Math.cos(sunAngle) * 3000,
    };
    const sun = project(sunPoint.x, sunPoint.y, sunPoint.z);
    if (sun && !storm) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 130);
      glow.addColorStop(0, PALETTE.sunGlow);
      glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 130, sun.y - 130, 260, 260);
      ctx.fillStyle = PALETTE.sun;
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    void now;
  }

  /** Ground colour for a height: river, grass, farmland, rock, then snow. */
  function groundColour(height, x, z, terrain, haze) {
    let base;
    if (height < 25 && Math.abs(x - terrain.riverAt(z)) < 24) base = PALETTE.river;
    else if (height > 115) base = PALETTE.snow;
    else if (height > 62) base = mixHex(PALETTE.rock, PALETTE.snow, (height - 62) / 53);
    else if (height > 26) base = mixHex(PALETTE.grassHigh, PALETTE.rock, (height - 26) / 36);
    else {
      const field = terrain.fieldShade(x, z);
      base = field === 'A' ? PALETTE.fieldA : field === 'B' ? PALETTE.fieldB : height > 12 ? PALETTE.grassHigh : PALETTE.grassLow;
    }
    // A slow mottling breaks the flat look of a slope without banding.
    const mottle = 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.037);
    base = mixHex(base, '#2c3a26', mottle * 0.1);
    return mixHex(base, PALETTE.haze, haze);
  }

  /** The valley floor, marched column by column from far to near. */
  function drawTerrain(terrain) {
    // The buffer starts at the bottom of the screen: each sample paints the
    // strip of ground it newly reveals, near ground first, so the valley
    // floor (fields, river, slopes) is drawn, not just the ridges.
    for (let col = 0; col < COLS; col += 1) yBuffer[col] = H;
    const cosP = Math.cos(cam.pitch);
    const sinP = Math.sin(cam.pitch);
    for (let col = 0; col < COLS; col += 1) {
      const u = ((col + 0.5) / COLS) * 2 - 1;
      const ray = cam.heading + Math.atan(u * TAN_HALF_FOV);
      const sinR = Math.sin(ray);
      const cosR = Math.cos(ray);
      let d = 60;
      // The screen row of the nearest painted sample: ground closer than
      // that sits below the frame edge and is filled flat.
      let lowest = H;
      while (d < CAMERA.far) {
        const px = cam.x + sinR * d;
        const pz = cam.z + cosR * d;
        const groundY = terrain.heightAt(px, pz);
        const dy = groundY - cam.y;
        const ry = dy * cosP - d * sinP;
        const rz = dy * sinP + d * cosP;
        if (rz > 2) {
          const sy = H / 2 - (ry * CAMERA.focal) / rz;
          if (sy < yBuffer[col]) {
            if (lowest === H) lowest = sy;
            const haze = Math.min(0.72, d / CAMERA.far);
            ctx.fillStyle = groundColour(groundY, px, pz, terrain, haze);
            ctx.fillRect(col * COL_W, sy, COL_W + 1, yBuffer[col] - sy);
            yBuffer[col] = sy;
          }
        }
        d = d * 1.05 + 1.5;
      }
      // Anything left below the nearest painted ground is the near ground itself.
      if (lowest < H) {
        ctx.fillStyle = mixHex(PALETTE.grassLow, PALETTE.haze, 0.08);
        ctx.fillRect(col * COL_W, lowest, COL_W + 1, H - lowest);
      }
    }
  }

  /** The runway: asphalt quad, centreline dashes, thresholds and edge lights. */
  function drawRunway() {
    // The near end may sit behind the camera: clamp it just ahead instead.
    const nearZ = Math.max(RUNWAY.zStart, cam.z + 10);
    const corners = [
      project(RUNWAY.xMin, 0, nearZ),
      project(RUNWAY.xMax, 0, nearZ),
      project(RUNWAY.xMax, 0, RUNWAY.zEnd),
      project(RUNWAY.xMin, 0, RUNWAY.zEnd),
    ];
    if (corners.some((point) => point === null)) return;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    corners.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.closePath();
    ctx.fillStyle = PALETTE.asphalt;
    ctx.fill();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Centreline dashes.
    ctx.fillStyle = '#f4f4f4';
    for (let z = RUNWAY.zStart + 120; z < RUNWAY.zEnd - 60; z += 160) {
      const a = project(-2, 0.4, z);
      const b = project(2, 0.4, z);
      const c = project(2, 0.4, z + 70);
      const d = project(-2, 0.4, z + 70);
      if (!a || !b || !c || !d) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    // Threshold bars at the near end, and the runway number.
    for (let index = -3; index <= 3; index += 1) {
      const a = project(index * 8 - 3, 0.4, RUNWAY.zStart + 12);
      const b = project(index * 8 + 3, 0.4, RUNWAY.zStart + 12);
      const c = project(index * 8 + 3, 0.4, RUNWAY.zStart + 42);
      const d = project(index * 8 - 3, 0.4, RUNWAY.zStart + 42);
      if (!a || !b || !c || !d) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fillStyle = '#f4f4f4';
      ctx.fill();
    }
    const num = project(0, 1, RUNWAY.zStart + 110);
    if (num && num.dist < 2600) {
      ctx.fillStyle = '#f4f4f4';
      ctx.font = `bold ${Math.max(10, Math.round(900 / num.dist))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('27', num.x, num.y);
    }
    // Edge lights along both sides.
    ctx.fillStyle = '#cfe8ff';
    for (let z = RUNWAY.zStart + 200; z < RUNWAY.zEnd; z += 400) {
      [RUNWAY.xMin, RUNWAY.xMax].forEach((x) => {
        const light = project(x, 1, z);
        if (light) {
          ctx.beginPath();
          ctx.arc(light.x, light.y, Math.max(1.5, 60 / light.dist), 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  }

  /** One sky ring: a glowing circle standing over the course. */
  function drawRing(ring, isNext, now) {
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) return;
    const pulse = isNext ? 1 + 0.05 * Math.sin(now * 4) : 1;
    const radius = (ring.r * CAMERA.focal) / centre.dist * pulse;
    if (radius < 2 || radius > 900) return;
    ctx.save();
    ctx.globalAlpha = ring.passed ? 0.45 : Math.max(0.35, 1 - centre.dist / 5200);
    ctx.strokeStyle = ring.passed ? PALETTE.ringDone : isNext ? PALETTE.ringNext : PALETTE.ringFar;
    ctx.lineWidth = Math.max(2, radius * 0.09);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = isNext ? 18 : 6;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * 0.86, 0, Math.PI * 2);
    ctx.stroke();
    if (isNext) {
      ctx.fillStyle = PALETTE.ringNext;
      ctx.font = `bold ${Math.max(13, Math.round(radius * 0.5))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('NEXT', centre.x, centre.y - radius - 10);
    }
    ctx.restore();
  }

  /** Clouds as soft white clusters, placed in the world. */
  function drawClouds(terrain) {
    terrain.clouds.forEach((cloud) => {
      const point = project(cloud.x, cloud.y, cloud.z);
      if (!point || point.dist < 30) return;
      const size = (cloud.size * CAMERA.focal) / point.dist;
      if (size < 4 || size > 420) return;
      const alpha = Math.max(0.25, 0.85 - point.dist / 6000);
      // Each puff fades out at its edge, so the cluster reads as one soft cloud.
      const puff = (cx, cy, r) => {
        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        gradient.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      };
      puff(point.x, point.y, size);
      puff(point.x - size * 0.55, point.y + size * 0.1, size * 0.62);
      puff(point.x + size * 0.55, point.y + size * 0.08, size * 0.66);
    });
  }

  /** The aircraft from behind, banked with the turn, exhaust glowing. */
  function drawAircraft(plane, terrain, now) {
    // Its shadow on the ground below: capped in size, fading as it climbs.
    const ground = terrain.heightAt(plane.x, plane.z);
    const shadow = project(plane.x, ground + 1, plane.z + 6);
    if (shadow) {
      const heightAbove = Math.max(6, plane.y - ground);
      const size = Math.min(110, Math.max(14, 700 / heightAbove));
      ctx.fillStyle = `rgba(10, 20, 26, ${Math.max(0.1, Math.min(0.3, 50 / heightAbove))})`;
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, size, size * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const ax = W / 2;
    const ay = H * 0.62;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(plane.bank * 0.9);
    // Main wings.
    ctx.fillStyle = '#c8d4dc';
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-96, 22);
    ctx.lineTo(-96, 30);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -6);
    ctx.lineTo(96, 22);
    ctx.lineTo(96, 30);
    ctx.lineTo(10, 12);
    ctx.closePath();
    ctx.fill();
    // Tailplane and fin.
    ctx.fillStyle = '#aebac2';
    ctx.beginPath();
    ctx.moveTo(-8, -34);
    ctx.lineTo(-34, -52);
    ctx.lineTo(-30, -44);
    ctx.lineTo(-6, -26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -34);
    ctx.lineTo(34, -52);
    ctx.lineTo(30, -44);
    ctx.lineTo(6, -26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.moveTo(-5, -30);
    ctx.lineTo(0, -66);
    ctx.lineTo(5, -30);
    ctx.closePath();
    ctx.fill();
    // Fuselage, nose away from the viewer.
    const body = ctx.createLinearGradient(-12, 0, 12, 0);
    body.addColorStop(0, '#8fa3b0');
    body.addColorStop(0.5, '#e8eef2');
    body.addColorStop(1, '#8fa3b0');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, -6, 13, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    // Canopy glint.
    ctx.fillStyle = '#9fd8ef';
    ctx.beginPath();
    ctx.ellipse(0, -30, 6, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Engine glow, brighter with the throttle.
    const glow = 6 + plane.throttle * 10;
    const exhaust = ctx.createRadialGradient(0, 38, 1, 0, 38, glow + 10);
    exhaust.addColorStop(0, 'rgba(255, 190, 80, 0.95)');
    exhaust.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = exhaust;
    ctx.beginPath();
    ctx.arc(0, 38, glow + 10, 0, Math.PI * 2);
    ctx.fill();
    // Wingtip navigation lights.
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-96, 26, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4dff88';
    ctx.beginPath();
    ctx.arc(96, 26, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Storm weather: a veil of fog over the whole frame. */
  function drawFog(strength) {
    if (strength <= 0) return;
    ctx.fillStyle = `rgba(210, 222, 230, ${strength})`;
    ctx.fillRect(0, 0, W, H);
  }

  /** Paint one frame of the world for the given simulation state. */
  function drawWorld(sim, now, dt) {
    const storm = sim.mission.def.weather === 'storm';
    updateCamera(sim.plane, dt);
    drawSky(now, storm);
    drawClouds(sim.terrain);
    drawTerrain(sim.terrain);
    drawRunway();
    sim.mission.rings.forEach((ring, index) => drawRing(ring, index === sim.mission.nextRing, now));
    drawAircraft(sim.plane, sim.terrain, now);
    if (storm) drawFog(0.22);
  }

  return { drawWorld, project };
}
