// Keyboard and pointer input. Held keys give throttle, brake and steering; one-shot
// presses (start, restart, pause) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. Touch and mouse
// steer by holding the left or right half of the screen, with the bottom strip as brake.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const STEER_LEFT = new Set(['ArrowLeft', 'KeyA']);
const STEER_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THROTTLE = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  const held = { left: false, right: false, throttle: false, brake: false };
  let pointerSteer = 0;
  let pointerBrake = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    // Space is both the brake and the start button: it brakes while held, and one
    // press also queues a confirm, which the title and results screens act on.
    if (event.code === 'Space') {
      held.brake = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
      return;
    }
    if (STEER_LEFT.has(event.code)) held.left = true;
    else if (STEER_RIGHT.has(event.code)) held.right = true;
    else if (THROTTLE.has(event.code)) held.throttle = true;
    else if (BRAKE.has(event.code)) held.brake = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') held.brake = false;
    else if (STEER_LEFT.has(event.code)) held.left = false;
    else if (STEER_RIGHT.has(event.code)) held.right = false;
    else if (THROTTLE.has(event.code)) held.throttle = false;
    else if (BRAKE.has(event.code)) held.brake = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    held.left = false;
    held.right = false;
    held.throttle = false;
    held.brake = false;
    pointerSteer = 0;
    pointerBrake = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (y > 0.82) pointerBrake = true;
    else pointerSteer = x < 0.5 ? -1 : 1;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', () => {
    pointerSteer = 0;
    pointerBrake = false;
  });
  target.addEventListener('pointercancel', () => {
    pointerSteer = 0;
    pointerBrake = false;
  });

  return {
    /** The player's drive input for this frame: throttle, brake and steer. */
    drive() {
      const steer = (held.right ? 1 : 0) - (held.left ? 1 : 0) + pointerSteer;
      return {
        throttle: held.throttle || pointerSteer !== 0 ? 1 : 0,
        brake: held.brake || pointerBrake ? 1 : 0,
        steer: Math.max(-1, Math.min(1, steer)),
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
