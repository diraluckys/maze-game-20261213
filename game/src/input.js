// Keyboard and mouse, gathered into one small state the world reads each tick.
// WASD/arrows steer; clicking a corridor sets a walk-to waypoint; the mouse
// also leans the lantern light toward where you are looking.
export function createInput(canvas, view) {
  const keys = new Set();
  const state = {
    moveX: 0, moveY: 0, sprint: false,
    mouseX: view.width / 2, mouseY: view.height / 2,
    click: null,        // {x, y} in view pixels, consumed by main
    pressed: new Set(), // one-shot keys this frame: chalk, pause, confirm…
  };

  const refreshAxes = () => {
    state.moveX = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    state.moveY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    state.sprint = keys.has('shift');
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ') state.pressed.add('chalk');
    if (key === 'p' || key === 'escape') state.pressed.add('pause');
    if (key === 'enter') state.pressed.add('confirm');
    if (key === 'r') state.pressed.add('restart');
    if (key === 'm') state.pressed.add('mute');
    if (key === 'h') state.pressed.add('help');
    refreshAxes();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
    refreshAxes();
  });
  window.addEventListener('blur', () => { keys.clear(); refreshAxes(); });

  const toView = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * view.width,
      y: (event.clientY - rect.top) / rect.height * view.height,
    };
  };
  canvas.addEventListener('pointermove', (event) => {
    const p = toView(event);
    state.mouseX = p.x; state.mouseY = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toView(event);
    state.mouseX = p.x; state.mouseY = p.y;
    state.click = p;
  });

  state.consumePressed = () => {
    const pressed = new Set(state.pressed);
    state.pressed.clear();
    return pressed;
  };
  return state;
}
