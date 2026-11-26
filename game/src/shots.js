// The screenshot scenes behind ?shot=title|rings|landing|storm. Each one plays
// the real rules forward from a fresh sortie for a fixed number of steps,
// steered by a simple autopilot (bank toward the next target, pitch to hold
// altitude, throttle to hold speed), so the frame is what a short flight really
// looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { currentTarget } from './missions.js';

/** Seconds each scene flies before its frame is taken. */
const SCENE_SECONDS = {
  title: 0,
  rings: 24,
  landing: 108,
  storm: 24,
};

/**
 * Steer toward the next target. Bank and pitch are fractions of the
 * aircraft's maxima (see aircraft.js), and throttle is a rate per second:
 * ease toward the speed the target asks for — slow near a ring so the turn
 * can line the gate up, slower still on the runway final.
 */
export function autopilotControl(sim) {
  const plane = sim.plane;
  const target = currentTarget(sim.mission);
  const dx = target.x - plane.x;
  const dz = target.z - plane.z;
  const dist = Math.hypot(dx, dz);
  const wantHeading = Math.atan2(dx, dz);
  let headingError = wantHeading - plane.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;
  const bank = Math.max(-0.9, Math.min(0.9, headingError * 2.5));
  const ground = sim.terrain.heightAt(plane.x, plane.z);
  const wantAltitude =
    target.kind === 'runway'
      ? ground + (dist < 600 ? 2 : dist < 1200 ? 12 : 60)
      : Math.max(target.y, ground + 55);
  const pitch = Math.max(-0.8, Math.min(0.8, (wantAltitude - plane.y) * 0.03));
  const wantSpeed =
    target.kind === 'runway' ? (dist < 1500 ? 45 : 58) : dist < 500 ? 42 : 58;
  const throttle = Math.max(-0.7, Math.min(0.7, (wantSpeed - plane.speed) * 0.02));
  return { pitch, bank, throttle, brake: false };
}

/**
 * Set the simulation to the named scene (title, rings, landing or storm; any
 * other name is title) and return the screen to draw over it.
 */
export function stageShot(name, sim) {
  const scene = SCENE_SECONDS[name] !== undefined ? name : 'title';
  sim.reset(scene === 'title' ? 1 : scene === 'landing' ? 1 : scene === 'storm' ? 2 : 0);
  if (scene === 'title') {
    // Parked on the runway threshold, engine idling, title over the top.
    sim.plane.x = 0;
    sim.plane.y = 2;
    sim.plane.z = 5280;
    sim.plane.heading = 0;
    sim.plane.speed = 0;
    sim.plane.throttle = 0;
    sim.plane.grounded = true;
    return { screen: 'title' };
  }
  const seconds = SCENE_SECONDS[scene];
  for (let step = 0; step < seconds / STEP; step += 1) {
    sim.step(autopilotControl(sim), STEP);
    if (sim.mission.status !== 'flying') break;
  }
  return { screen: 'play' };
}
