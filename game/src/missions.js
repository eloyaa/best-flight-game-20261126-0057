// The sorties: three missions with different goals, each a list of sky rings
// and, for the landing sortie, the runway at the valley's end. Rings are
// vertical circles the aircraft flies through; the next one is always the
// target the HUD points at and the autopilot steers toward.

import { createRandom } from './random.js';

/** Mission cards shown on the title screen. */
export const MISSIONS = [
  {
    id: 'rings',
    name: '1 — Ring Run',
    short: 'Fly all 8 sky rings before the fuel runs dry.',
    fuel: 100,
    weather: 'clear',
  },
  {
    id: 'landing',
    name: '2 — Valley Landing',
    short: 'Thread 3 rings, then put her down on runway 27.',
    fuel: 100,
    weather: 'clear',
  },
  {
    id: 'storm',
    name: '3 — Storm Ridge',
    short: 'Ten rings in low cloud and gusts. Mind the ridge.',
    fuel: 100,
    weather: 'storm',
  },
];

/** Ring course for the Ring Run: eight rings weaving down the valley. */
function ringRunRings(random) {
  const rings = [];
  for (let index = 0; index < 8; index += 1) {
    rings.push({
      x: (index % 2 === 0 ? -1 : 1) * (110 + random() * 90),
      y: 130 + random() * 130,
      z: 750 + index * 520,
      r: 24,
      passed: false,
    });
  }
  return rings;
}

/** Three bonus rings on the way to the runway. */
function landingRings(random) {
  return [
    { x: -140, y: 170 + random() * 40, z: 1500, r: 24, passed: false },
    { x: 150, y: 200 + random() * 40, z: 2800, r: 24, passed: false },
    { x: -60, y: 150 + random() * 40, z: 4100, r: 24, passed: false },
  ];
}

/** Ten rings in the storm, wider apart and higher over the ridge. */
function stormRings(random) {
  const rings = [];
  for (let index = 0; index < 10; index += 1) {
    rings.push({
      x: (index % 2 === 0 ? -1 : 1) * (140 + random() * 110),
      y: 150 + random() * 160,
      z: 650 + index * 470,
      r: 24,
      passed: false,
    });
  }
  return rings;
}

/** Start one mission: its rings, its goal text, and an empty progress log. */
export function createMission(index, seed) {
  const def = MISSIONS[index] ?? MISSIONS[0];
  const random = createRandom(seed + index * 977);
  const rings = def.id === 'rings' ? ringRunRings(random) : def.id === 'landing' ? landingRings(random) : stormRings(random);
  return {
    def,
    rings,
    nextRing: 0,
    status: 'flying', // flying | done | crashed
    message: '',
    messageTime: 0,
    landed: false,
  };
}

/** The next objective: the next ring, or the runway once the rings are done. */
export function currentTarget(mission) {
  if (mission.nextRing < mission.rings.length) {
    const ring = mission.rings[mission.nextRing];
    return { kind: 'ring', x: ring.x, y: ring.y, z: ring.z, label: `RING ${mission.nextRing + 1} / ${mission.rings.length}` };
  }
  if (mission.def.id === 'landing') {
    return { kind: 'runway', x: 0, y: 0, z: 5600, label: 'LAND ON RUNWAY 27' };
  }
  return { kind: 'done', x: 0, y: 0, z: 0, label: 'COURSE COMPLETE' };
}

/**
 * Check the aircraft against the next ring; on a pass, mark it, score it and
 * flash the message. Returns true when a ring was just collected.
 */
export function checkRings(mission, plane, now) {
  if (mission.nextRing >= mission.rings.length) return false;
  const ring = mission.rings[mission.nextRing];
  const dz = plane.z - ring.z;
  if (Math.abs(dz) > 12) return false;
  const dx = plane.x - ring.x;
  const dy = plane.y - ring.y;
  if (Math.hypot(dx, dy) > ring.r) return false;
  ring.passed = true;
  mission.nextRing += 1;
  plane.score += 250;
  mission.message = `RING ${mission.nextRing} — +250`;
  mission.messageTime = now;
  if (mission.nextRing >= mission.rings.length && mission.def.id !== 'landing') {
    mission.status = 'done';
    plane.score += 500;
    mission.message = 'COURSE COMPLETE — +500';
  }
  return true;
}

/** A short line for the HUD banner, by mission and progress. */
export function missionBanner(mission) {
  const target = currentTarget(mission);
  if (mission.status === 'done') return 'MISSION COMPLETE';
  if (mission.def.id === 'landing' && mission.nextRing >= mission.rings.length) return 'FINAL — LAND ON RUNWAY 27';
  return `${mission.def.name}  ·  ${target.label}`;
}
