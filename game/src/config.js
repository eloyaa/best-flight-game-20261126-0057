// Skylark Ridge — shared constants for the flight game.
// Units are metres and seconds; speeds show on the HUD in knots (1 m/s = 1.944 kt).
// The world is a valley: a flat corridor down the middle, ridges rising on both
// sides, and one runway at the far end of the valley (z 5150..6050).

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const BEST_KEY = 'skylark-ridge-best';

/** Fixed-step physics tuning for the aircraft. */
export const FLIGHT = {
  maxSpeed: 120, // m/s at full throttle, about 233 kt
  minFlySpeed: 26, // below this the wing stops flying and the aircraft sinks
  accelUp: 13, // m/s^2 toward the throttle's target speed
  accelDown: 22,
  maxBank: 0.85, // radians of roll the pilot can command
  bankRate: 2.6, // radians per second the bank moves toward the command
  maxPitch: 0.38, // radians of climb or dive the pilot can command
  pitchRate: 2.2,
  turnFactor: 1.55, // arcade multiplier on the coordinated-turn rate
  climbFactor: 0.92, // share of forward speed turned into climb
  sinkRate: 0.55, // extra sink per m/s under the flying speed
  fuelBurnIdle: 0.22, // fuel units per second at closed throttle
  fuelBurnFull: 0.78, // extra fuel units per second at full throttle
  fuelStart: 100,
  crashDamage: 100,
  grazeDamage: 34,
};

/** The runway: a flat strip the terrain function clears, at the valley's end. */
export const RUNWAY = {
  xMin: -40,
  xMax: 40,
  zStart: 5150,
  zEnd: 6050,
  // A landing counts when the aircraft is over the strip, slow and shallow.
  maxTouchSpeed: 55, // m/s
  maxSink: 5.5, // m/s downward
  maxBank: 0.22, // radians of roll at touchdown
};

/** How far the camera sits behind and above the aircraft, in metres. */
export const CAMERA = {
  behind: 26,
  above: 7,
  lookAhead: 46,
  focal: 640, // focal length in pixels at a 1280 px wide view
  halfFov: 0.62, // radians either side of the view direction
  far: 4200, // metres of terrain drawn ahead
};

/** Sky, terrain and light colours, one consistent palette. */
export const PALETTE = {
  skyTop: '#2e6cb0',
  skyMid: '#7fb6dd',
  skyHorizon: '#cfe8f2',
  sun: '#fff3c4',
  sunGlow: 'rgba(255, 236, 170, 0.55)',
  cloud: 'rgba(255, 255, 255, 0.88)',
  grassLow: '#5f8f4b',
  grassHigh: '#7cab5e',
  fieldA: '#8aa653',
  fieldB: '#b5a05e',
  river: '#3f7fa8',
  rock: '#8d8172',
  snow: '#e9eef2',
  haze: '#cfe8f2',
  asphalt: '#3b4046',
  asphaltEdge: '#e8e8e8',
  ringNext: '#ffc93c',
  ringDone: '#7ed07e',
  ringFar: '#d8b25a',
  hudGreen: '#8dff9e',
  hudAmber: '#ffc93c',
  hudRed: '#ff6b5e',
  hudWhite: '#f2f7fa',
};
