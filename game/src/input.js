// Keyboard and mouse state. Held keys drive smooth movement; discrete presses
// (pulse, chalk, pause...) are queued as actions the game drains each frame.

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const ACTION_KEYS = {
  Space: "pulse", KeyE: "pulse",
  KeyC: "chalk", KeyQ: "chalk",
  KeyP: "pause", Escape: "pause",
  KeyR: "restart",
  KeyM: "mute",
  Enter: "confirm",
};

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.actions = [];
    this.mouse = { x: 640, y: 360, inside: false };
    this.clicks = [];

    window.addEventListener("keydown", (event) => {
      if (MOVE_KEYS[event.code] || event.code === "Space") event.preventDefault();
      if (event.repeat) return;
      if (MOVE_KEYS[event.code]) this.held.add(event.code);
      const action = ACTION_KEYS[event.code];
      if (action) this.actions.push(action);
    });
    window.addEventListener("keyup", (event) => this.held.delete(event.code));
    window.addEventListener("blur", () => this.held.clear());

    const toCanvas = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    canvas.addEventListener("mousemove", (event) => {
      const p = toCanvas(event);
      this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.inside = true;
    });
    canvas.addEventListener("mouseleave", () => { this.mouse.inside = false; });
    canvas.addEventListener("mousedown", (event) => {
      const p = toCanvas(event);
      this.clicks.push({ x: p.x, y: p.y, button: event.button });
    });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  // Normalised movement vector from held keys; diagonals are not faster.
  moveVector() {
    let x = 0, y = 0;
    for (const code of this.held) {
      const [dx, dy] = MOVE_KEYS[code];
      x += dx; y += dy;
    }
    const len = Math.hypot(x, y);
    return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  drainActions() {
    const out = this.actions;
    this.actions = [];
    return out;
  }

  drainClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }
}
