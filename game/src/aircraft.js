// The aircraft: one state object and the fixed-step physics that moves it.
// Arcade flight, but with the discipline the game rewards: speed comes from the
// throttle, climbs cost speed, turns bank the wing, and below flying speed the
// aircraft sinks. Terrain contact is a graze (damage and a bounce) or a crash.

import { FLIGHT, RUNWAY } from './config.js';

/** A fresh aircraft at the start of a sortie, parked before the valley entrance. */
export function createAircraft() {
  return {
    x: 0,
    y: 2,
    z: -300,
    heading: 0, // radians, 0 is straight down the valley (+z)
    pitch: 0, // radians, positive climbs
    bank: 0, // radians of roll, positive banks right
    speed: 0, // m/s forward
    throttle: 0.55,
    fuel: FLIGHT.fuelStart,
    damage: 0,
    score: 0,
    verticalSpeed: 0,
    grounded: true,
    crashed: false,
    landed: false,
  };
}

/** Clamp a value into [low, high]. */
function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/**
 * Advance the aircraft one step. `input` carries pitch and bank commands in
 * [-1, 1], a throttle change, and whether the airbrake is held. Returns one of
 * 'flying', 'landed' or 'crashed', and writes the cause on the state.
 */
export function stepAircraft(plane, input, dt, terrain) {
  if (plane.crashed || plane.landed) return plane.landed ? 'landed' : 'crashed';

  // Throttle: the stick sets a target speed, and the aircraft chases it.
  plane.throttle = clamp(plane.throttle + input.throttle * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  const targetSpeed = plane.throttle * FLIGHT.maxSpeed * (input.brake ? 0.55 : 1);
  const accel = targetSpeed > plane.speed ? FLIGHT.accelUp : FLIGHT.accelDown;
  plane.speed += clamp(targetSpeed - plane.speed, -accel * dt, accel * dt);

  // Bank and pitch ease toward the commanded angles, never snapping.
  const bankWant = input.bank * FLIGHT.maxBank;
  plane.bank += clamp(bankWant - plane.bank, -FLIGHT.bankRate * dt, FLIGHT.bankRate * dt);
  const pitchWant = input.pitch * FLIGHT.maxPitch;
  plane.pitch += clamp(pitchWant - plane.pitch, -FLIGHT.pitchRate * dt, FLIGHT.pitchRate * dt);

  // A banked wing turns the nose: the coordinated-turn rate, arcade-boosted.
  const turnRate = (9.8 * Math.tan(plane.bank)) / Math.max(plane.speed, 20);
  plane.heading += turnRate * FLIGHT.turnFactor * dt;

  // Climb comes from pitch and speed; under flying speed the wing gives up.
  const sink = plane.speed < FLIGHT.minFlySpeed ? (FLIGHT.minFlySpeed - plane.speed) * FLIGHT.sinkRate : 0;
  plane.verticalSpeed = Math.sin(plane.pitch) * plane.speed * FLIGHT.climbFactor - sink;
  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.y += plane.verticalSpeed * dt;

  // Fuel burns faster the harder the throttle is pushed.
  plane.fuel = Math.max(0, plane.fuel - (FLIGHT.fuelBurnIdle + plane.throttle * FLIGHT.fuelBurnFull) * dt);

  // Ground contact: the runway forgives a gentle touchdown, anything else hurts.
  // While still rolling on the ground below flying speed, the wing holds the
  // aircraft on its wheels: no sink, no crash, just the takeoff roll.
  const ground = terrain.heightAt(plane.x, plane.z);
  if (plane.y <= ground + 1.5) {
    plane.y = ground + 1.5;
    if (plane.grounded && plane.speed < FLIGHT.minFlySpeed) {
      plane.verticalSpeed = 0;
      return 'flying';
    }
    if (plane.verticalSpeed > 0 && plane.speed >= FLIGHT.minFlySpeed) {
      // Lifting off: the climb carries the aircraft clear of the ground.
      plane.y += plane.verticalSpeed * dt;
      plane.grounded = false;
      return 'flying';
    }
    if (terrain.isRunway(plane.x, plane.z) && plane.speed <= RUNWAY.maxTouchSpeed &&
        plane.verticalSpeed >= -RUNWAY.maxSink && Math.abs(plane.bank) <= RUNWAY.maxBank) {
      plane.landed = true;
      plane.speed = Math.max(0, plane.speed - 30 * dt);
      return 'landed';
    }
    if (Math.abs(plane.verticalSpeed) < 6 && plane.speed < 42) {
      // A hard graze: damage, a bounce, and half the speed gone.
      plane.damage += FLIGHT.grazeDamage;
      plane.y = ground + 8;
      plane.verticalSpeed = 4;
      plane.speed *= 0.55;
      plane.pitch = 0.08;
      if (plane.damage >= FLIGHT.crashDamage) {
        plane.crashed = true;
        plane.cause = 'Struck the ridge';
        return 'crashed';
      }
      return 'flying';
    }
    plane.crashed = true;
    plane.cause = terrain.isRunway(plane.x, plane.z)
      ? 'Crashed on the runway — too fast or too steep'
      : 'Flew into the terrain';
    return 'crashed';
  }
  return 'flying';
}

/** Knots from m/s, and feet from metres, for the HUD tapes. */
export function toKnots(speed) {
  return Math.round(speed * 1.94384);
}

export function toFeet(altitude) {
  return Math.round(altitude * 3.28084);
}
