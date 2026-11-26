// The valley's ground: a seeded height function, a flat runway strip, farmland
// patches on the valley floor, and the clouds that hang over it.
// Height is in metres above the valley datum; the runway strip is exactly 0.

import { RUNWAY } from './config.js';
import { createRandom } from './random.js';

/** Smoothstep between 0 and 1 for a value in [edge0, edge1]. */
export function smoothstep(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Build the terrain for one seed: heightAt, field colour and cloud placement. */
export function createTerrain(seed) {
  const random = createRandom(seed);
  const phaseA = random() * 6.2832;
  const phaseB = random() * 6.2832;
  const phaseC = random() * 6.2832;
  const phaseD = random() * 6.2832;
  const phaseE = random() * 6.2832;

  /** Rolling hills, rising into ridges away from the corridor. */
  function rawHeight(x, z) {
    const away = Math.abs(x);
    const valley = Math.min(1, away / 420);
    const hills =
      22 * Math.sin(x * 0.004 + phaseA) * Math.sin(z * 0.0021 + phaseB) +
      12 * Math.sin(x * 0.011 + z * 0.0013 + phaseC) +
      6 * Math.sin(z * 0.005 + phaseD);
    const ridge =
      away > 320
        ? Math.pow(away - 320, 1.25) * 0.055 * (1 + 0.3 * Math.sin(z * 0.0016 + phaseE))
        : 0;
    // A raised floor so the valley undulates instead of clamping flat at 0.
    return Math.max(0, 8 + hills * (0.45 + 0.55 * valley) + ridge);
  }

  /** The river winding down the valley floor. */
  function riverAt(z) {
    return -90 + 70 * Math.sin(z * 0.0011 + phaseA);
  }

  /** Distance in metres from (x, z) to the runway rectangle, 0 while inside it. */
  function runwayDistance(x, z) {
    const dx = Math.max(RUNWAY.xMin - x, 0, x - RUNWAY.xMax);
    const dz = Math.max(RUNWAY.zStart - z, 0, z - RUNWAY.zEnd);
    return Math.hypot(dx, dz);
  }

  /** Ground height: the hills, flattened smoothly to 0 over the runway strip. */
  function heightAt(x, z) {
    const blend = smoothstep(0, 130, runwayDistance(x, z));
    return rawHeight(x, z) * blend;
  }

  /** True while (x, z) is over the runway strip itself. */
  function isRunway(x, z) {
    return x >= RUNWAY.xMin && x <= RUNWAY.xMax && z >= RUNWAY.zStart && z <= RUNWAY.zEnd;
  }

  /** Farmland patch colour for the valley floor, by a slow checker of sines. */
  function fieldShade(x, z) {
    const patch = Math.sin(x * 0.0016 + phaseB) * Math.sin(z * 0.0012 + phaseA);
    return patch > 0.35 ? 'A' : patch < -0.35 ? 'B' : '';
  }

  /** Clouds at fixed seeded spots along the valley, each a cluster of puffs. */
  const clouds = [];
  for (let index = 0; index < 16; index += 1) {
    clouds.push({
      x: (random() - 0.5) * 2600,
      y: 260 + random() * 160,
      z: 300 + random() * 7200,
      size: 60 + random() * 130,
    });
  }

  return { heightAt, isRunway, fieldShade, riverAt, clouds };
}
