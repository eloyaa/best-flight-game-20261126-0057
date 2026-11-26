// Boot and the one loop: input is read every frame, the simulation advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and over (crashed or landed).
//
// ?seed=N fixes the valley, the ring course and the clouds. ?shot=title|rings|
// landing|storm (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createTerrain } from './terrain.js';
import { createAircraft, stepAircraft } from './aircraft.js';
import { createMission, checkRings, currentTarget, missionBanner } from './missions.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE, ACTION_RESTART, ACTION_MISSION_1, ACTION_MISSION_2, ACTION_MISSION_3 } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { drawCompass, drawSpeedAltitude, drawAttitude, drawEngine, drawBanner, drawMessage, drawWarnings, drawTitle, drawOverlay } from './hud.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

/** One sortie: the valley, the aircraft, the mission, and the clock. */
export function createSim(seedValue) {
  const terrain = createTerrain(seedValue);
  const sim = {
    terrain,
    plane: createAircraft(),
    mission: createMission(0, seedValue),
    now: 0,
    seed: seedValue,
    reset(missionIndex) {
      this.plane = createAircraft();
      this.mission = createMission(missionIndex, seedValue);
      this.now = 0;
    },
    /**
     * One fixed step. Storm weather adds gusts that push the wing around.
     * Returns what happened: a ring collected, a landing, or a crash.
     */
    step(control, dt) {
      this.now += dt;
      if (this.mission.def.weather === 'storm') {
        control = {
          ...control,
          bank: control.bank + Math.sin(this.now * 0.8) * 0.2 + Math.sin(this.now * 1.7) * 0.1,
          pitch: control.pitch + Math.sin(this.now * 1.3) * 0.07,
        };
      }
      const outcome = stepAircraft(this.plane, control, dt, this.terrain);
      const ring = checkRings(this.mission, this.plane, this.now);
      if (outcome === 'landed' && this.mission.status === 'flying') {
        this.mission.status = 'done';
        this.mission.landed = true;
        this.plane.score += 800 + Math.round(this.plane.fuel * 5);
        this.mission.message = 'TOUCHDOWN — RUNWAY 27';
        this.mission.messageTime = this.now;
      }
      if (outcome === 'crashed') {
        this.mission.status = 'crashed';
        this.mission.message = this.plane.cause ?? 'CRASHED';
        this.mission.messageTime = this.now;
      }
      return { ring, landed: outcome === 'landed', crashed: outcome === 'crashed' };
    },
  };
  return sim;
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const sim = createSim(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

/** Is high ground close ahead of the aircraft, low enough to threaten it? */
function terrainAhead(plane, terrain) {
  // On the runway final the ground ahead is the strip itself: no warning.
  const target = currentTarget(sim.mission);
  if (target.kind === 'runway' && Math.abs(plane.x) < 80 && plane.z > 4600) return false;
  const aheadX = plane.x + Math.sin(plane.heading) * 320;
  const aheadZ = plane.z + Math.cos(plane.heading) * 320;
  return plane.y < terrain.heightAt(aheadX, aheadZ) + 42;
}

/** Paint the world and the HUD for the current screen. */
function paint(screen, selected, best) {
  renderer.drawWorld(sim, sim.now, STEP);
  const plane = sim.plane;
  if (screen === 'title') {
    drawTitle(ctx, selected);
    return;
  }
  drawCompass(ctx, sim.plane.heading);
  drawSpeedAltitude(ctx, plane.speed, plane.y);
  drawAttitude(ctx, plane.pitch, plane.bank);
  drawEngine(ctx, plane.throttle, plane.fuel, plane.damage, plane.score);
  drawBanner(ctx, missionBanner(sim.mission));
  drawMessage(ctx, sim.mission.message, sim.now - sim.mission.messageTime);
  drawWarnings(ctx, plane, terrainAhead(plane, sim.terrain), sim.now);
  if (screen === 'paused') drawOverlay(ctx, 'PAUSED', 'Press P or click to fly on.  R restarts the sortie.');
  if (screen === 'over') {
    const won = sim.mission.status === 'done';
    drawOverlay(
      ctx,
      won ? 'MISSION COMPLETE' : 'CRASHED',
      won
        ? `Score ${plane.score}  ·  Best ${best}  —  press Enter to fly again.`
        : `${sim.mission.message}  ·  Score ${plane.score}  —  press Enter to fly again.`,
    );
  }
}

function runShot(name) {
  const scene = stageShot(name, sim);
  let painted = 0;
  function paintFrame() {
    if (scene.screen === 'title') {
      renderer.drawWorld(sim, sim.now, STEP);
      drawTitle(ctx, 0);
    } else {
      paint('play', 0, 0);
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintFrame);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintFrame);
}

function runGame() {
  const input = createInput(canvas);
  const audio2 = audio;
  let screen = 'title';
  let selected = 0;
  let best = readBest();
  let muted = false;
  let warnedLowFuel = false;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio2.ensure();
    sim.reset(selected);
    accumulator = 0;
    warnedLowFuel = false;
    screen = 'play';
    announce(`Flying ${sim.mission.def.name}.`);
  }

  function endGame() {
    screen = 'over';
    if (sim.plane.score > best) {
      best = sim.plane.score;
      saveBest(best);
    }
    announce(sim.mission.status === 'done' ? `Mission complete. Score ${sim.plane.score}.` : `Crashed. Score ${sim.plane.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (screen === 'title') {
      if (actions & ACTION_MISSION_1) selected = 0;
      if (actions & ACTION_MISSION_2) selected = 1;
      if (actions & ACTION_MISSION_3) selected = 2;
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_MUTE) {
      muted = !muted;
      audio2.setMuted(muted);
      announce(muted ? 'Muted. Press M again to unmute.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== 'title') {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === 'over') startGame();
    else if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'paused';
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      screen = 'play';
      announce('Flying.');
    }
  }

  function step() {
    if (screen !== 'play') return;
    audio2.ensure();
    const control = input.readControl();
    const events = sim.step(control, STEP);
    audio2.setFlight(sim.plane.throttle, sim.plane.speed);
    if (events.ring) audio2.chime();
    if (events.landed) {
      audio2.thud();
      endGame();
    }
    if (events.crashed) {
      audio2.crash();
      endGame();
    }
    if (sim.plane.fuel < 20 && !warnedLowFuel) {
      warnedLowFuel = true;
      audio2.warning();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'play') {
      while (accumulator >= STEP && screen === 'play') {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    paint(screen, selected, best);
  }

  // Leaving the tab pauses a running sortie rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      announce('Paused.');
    }
  });

  announce('Skylark Ridge. Choose a sortie with keys 1 to 3, press Enter to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
