// input.js — keyboard + mouse state for SLIPSTREAM SURGE. Driving keys
// become a {steer, throttle, brake, surge} input each step; menus read
// clicks and arrow keys. Holding the mouse button also accelerates.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys, mouseX: 0, mouseY: 0, mouseDown: false,
    clicks: [], pressed: new Set(),
  };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) input.pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  function toGameCoords(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = toGameCoords(e);
    input.mouseX = p.x; input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGameCoords(e);
    input.mouseDown = true;
    input.clicks.push(p);
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
  return input;
}

export function driveInput(input) {
  const k = input.keys;
  const left = k.has('arrowleft') || k.has('a');
  const right = k.has('arrowright') || k.has('d');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: k.has('arrowup') || k.has('w') || input.mouseDown,
    brake: k.has('arrowdown') || k.has('s') || k.has('shift'),
    surge: k.has(' ') || k.has('spacebar'),
  };
}

export function wasPressed(input, key) {
  return input.pressed.has(key);
}
export function clearFrame(input) {
  input.pressed.clear();
  input.clicks.length = 0;
}
export function hitButton(input, buttons) {
  for (const click of input.clicks) {
    for (const b of buttons) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) return b.id;
    }
  }
  return null;
}
