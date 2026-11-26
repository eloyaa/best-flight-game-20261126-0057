// Keyboard and mouse: arrows pitch and bank, W/S work the throttle, Space is
// the airbrake, the mouse steers toward where it points, and the wheel trims
// the throttle. Edge-triggered actions (confirm, pause, mute, restart, and the
// mission keys) are taken once per press.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_MISSION_1 = 16;
export const ACTION_MISSION_2 = 32;
export const ACTION_MISSION_3 = 64;

/** Wire the canvas and window up; returns the live input state. */
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, active: false };
  let actions = 0;
  let wheel = 0;

  function keyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'Digit1') actions |= ACTION_MISSION_1;
    if (event.code === 'Digit2') actions |= ACTION_MISSION_2;
    if (event.code === 'Digit3') actions |= ACTION_MISSION_3;
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function mouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) / Math.max(1, rect.width);
    mouse.y = (event.clientY - rect.top) / Math.max(1, rect.height);
    mouse.active = true;
  }

  function mouseDown(event) {
    mouseMove(event);
    actions |= ACTION_CONFIRM;
  }

  function wheelMove(event) {
    event.preventDefault();
    wheel += event.deltaY < 0 ? 0.06 : -0.06;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);
  canvas.addEventListener('wheel', wheelMove, { passive: false });

  /** Pitch and bank commands in [-1, 1], throttle change, and the brake. */
  function readControl() {
    let pitch = 0;
    let bank = 0;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ArrowLeft')) bank -= 1;
    if (keys.has('ArrowRight')) bank += 1;
    // The mouse steers too: point left or right to bank, up or down to pitch.
    if (mouse.active && !keys.has('ArrowLeft') && !keys.has('ArrowRight')) {
      bank = (mouse.x - 0.5) * 2 * 0.9;
    }
    if (mouse.active && !keys.has('ArrowUp') && !keys.has('ArrowDown')) {
      pitch = (0.5 - mouse.y) * 2 * 0.7;
    }
    let throttle = 0;
    if (keys.has('KeyW')) throttle += 0.7;
    if (keys.has('KeyS')) throttle -= 0.7;
    throttle += wheel;
    wheel = 0;
    return { pitch, bank, throttle, brake: keys.has('Space') };
  }

  /** The actions pressed since the last take, then cleared. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { readControl, takeActions };
}
