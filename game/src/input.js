// input.js — keyboard + mouse. The pilot steers with keys and plots courses
// with the mouse: click a world to autopilot there, click the ship to stop.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: null }, // clicked: {x, y, worldX, worldY} once per click
    pressed: new Set(), // edge-triggered keys, consumed once per frame
  };

  const KEYMAP = {
    KeyW: 'thrust', ArrowUp: 'thrust',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyS: 'brake', ArrowDown: 'brake',
    KeyE: 'scan', KeyF: 'land',
    Enter: 'confirm', KeyR: 'restart', KeyM: 'mute', KeyP: 'pause',
    Escape: 'cancel',
  };

  window.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (!action) return;
    e.preventDefault();
    if (!e.repeat) input.pressed.add(action);
    input.keys.add(action);
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) input.keys.delete(action);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    input.mouse.clicked = { x, y };
  });

  return input;
}

// Snapshot of held controls for this frame's physics step.
export function readControls(input) {
  return {
    thrust: input.keys.has('thrust'),
    left: input.keys.has('left'),
    right: input.keys.has('right'),
    brake: input.keys.has('brake'),
  };
}

// Edge-triggered action: true once per key press, then consumed.
export function consumePress(input, action) {
  if (input.pressed.has(action)) {
    input.pressed.delete(action);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = null;
}
