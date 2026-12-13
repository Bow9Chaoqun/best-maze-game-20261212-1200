// Lantern Depths — game state and rules. Rendering lives in render.js,
// maze building in maze.js, sound in audio.js, input in input.js.

import { buildFloor, findPath, keyOf } from "./maze.js";
import { LEVELS, SCORE, TOOLS, levelConfig } from "./levels.js";
import { Input } from "./input.js";
import { LanternAudio } from "./audio.js";
import { drawFrame, screenToCell, mapCellAt, lanternRadius, BUTTON } from "./render.js";

const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");
const input = new Input(canvas);
const audio = new LanternAudio();
const params = new URLSearchParams(location.search);
const seed = params.get("seed") || "7";
const shot = params.get("shot");

const PLAYER_RADIUS = 0.27;
const WALL_HALF = 0.10;
const SPEED = 4.35; // cells per second

const state = {
  seed,
  mode: "start",
  levelIndex: 0,
  config: levelConfig(0),
  floor: null,
  wallSegments: [],
  player: { x: 0.5, y: 0.5, vx: 0, vy: 0, angle: -Math.PI / 2, moving: false, walkPhase: 0 },
  seen: new Set(),
  chalk: new Set(),
  chalkLeft: TOOLS.chalkLimit,
  hasKey: false,
  oil: 100,
  oilMax: 100,
  score: 0,
  coinsGot: 0,
  steps: 0,
  floorSteps: 0,
  totalTimeMs: 0,
  floorTimeMs: 0,
  pulseT: 0,
  pulsePath: null,
  pulseCooldown: 0,
  autoPath: null,
  particles: [],
  message: "",
  messageT: 0,
  lastOilBonus: 0,
  lockedMsgAt: 0,
  stepDistance: 0,
  frozen: Boolean(shot),
};

function wallSegmentsOf(maze) {
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const mask = maze.walls[y * maze.cols + x];
      if (mask & 1) segments.push([x, y, x + 1, y]);
      if (mask & 8) segments.push([x, y, x, y + 1]);
      if (x === maze.cols - 1 && (mask & 2)) segments.push([x + 1, y, x + 1, y + 1]);
      if (y === maze.rows - 1 && (mask & 4)) segments.push([x, y + 1, x + 1, y + 1]);
    }
  }
  return segments;
}

function loadFloor(index, { keepSeen = false } = {}) {
  state.levelIndex = index;
  state.config = levelConfig(index);
  state.floor = buildFloor(state.config, `${seed}:floor${index}`);
  state.wallSegments = wallSegmentsOf(state.floor.maze);
  state.player.x = state.floor.start.x + 0.5;
  state.player.y = state.floor.start.y + 0.5;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.angle = -Math.PI / 2;
  if (!keepSeen) state.seen = new Set();
  state.chalk = new Set();
  state.chalkLeft = TOOLS.chalkLimit;
  state.hasKey = false;
  state.oilMax = state.config.oil;
  state.oil = state.config.oil;
  state.floorSteps = 0;
  state.floorTimeMs = 0;
  state.pulseT = 0;
  state.pulsePath = null;
  state.pulseCooldown = 0;
  state.autoPath = null;
  revealAround(state.player.x, state.player.y);
}

function revealAround(px, py) {
  const { maze } = state.floor;
  const reach = lanternRadius(state) + 0.7;
  const x0 = Math.max(0, Math.floor(px - reach));
  const x1 = Math.min(maze.cols - 1, Math.ceil(px + reach));
  const y0 = Math.max(0, Math.floor(py - reach));
  const y1 = Math.min(maze.rows - 1, Math.ceil(py + reach));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= reach) state.seen.add(keyOf(x, y));
    }
  }
}

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageT = seconds;
}

function burst(x, y, color, count = 16, power = 1.6) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.4 + Math.random()) * power;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.7,
      life: 0.7 + Math.random() * 0.6,
      maxLife: 1.3,
      size: 2 + Math.random() * 3.2,
      color,
    });
  }
}

function collides(x, y) {
  const limit = PLAYER_RADIUS + WALL_HALF;
  for (const [x1, y1, x2, y2] of state.wallSegments) {
    if (x < Math.min(x1, x2) - 0.6 || x > Math.max(x1, x2) + 0.6) continue;
    if (y < Math.min(y1, y2) - 0.6 || y > Math.max(y1, y2) + 0.6) continue;
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2)) : 0;
    if (Math.hypot(x - (x1 + dx * t), y - (y1 + dy * t)) < limit) return true;
  }
  return false;
}

function movePlayer(dt) {
  const p = state.player;
  let want = input.moveVector();
  if (want.x || want.y) {
    state.autoPath = null; // hands on the keys override click-to-walk
  } else if (state.autoPath && state.autoPath.length) {
    const target = state.autoPath[0];
    const dx = target.x + 0.5 - p.x;
    const dy = target.y + 0.5 - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.09) state.autoPath.shift();
    else want = { x: dx / dist, y: dy / dist };
    if (!state.autoPath.length) state.autoPath = null;
  }

  // Smooth acceleration: the lantern-bearer leans into a run, never teleports.
  const blend = Math.min(1, dt * 11);
  p.vx += (want.x * SPEED - p.vx) * blend;
  p.vy += (want.y * SPEED - p.vy) * blend;
  if (!want.x && !want.y && Math.hypot(p.vx, p.vy) < 0.06) { p.vx = 0; p.vy = 0; }

  const beforeX = p.x, beforeY = p.y;
  const nextX = p.x + p.vx * dt;
  if (!collides(nextX, p.y)) p.x = nextX; else p.vx = 0;
  const nextY = p.y + p.vy * dt;
  if (!collides(p.x, nextY)) p.y = nextY; else p.vy = 0;

  const moved = Math.hypot(p.x - beforeX, p.y - beforeY);
  p.moving = moved > 0.0015;
  if (p.moving) {
    p.angle = Math.atan2(p.vy, p.vx);
    p.walkPhase += moved * 9.5;
    state.stepDistance += moved;
    if (state.stepDistance > 0.52) { state.stepDistance = 0; audio.footstep(); }
  }
  return moved;
}

function currentCell() {
  return { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
}

function onEnterCell(cell) {
  const k = keyOf(cell.x, cell.y);
  const floor = state.floor;
  if (floor.coins.has(k)) {
    floor.coins.delete(k);
    state.coinsGot++;
    state.score += SCORE.coin;
    audio.coin();
    burst(cell.x + 0.5, cell.y + 0.5, "#f4c95d", 12, 1.2);
    say(`Coin! +${SCORE.coin} score`, 1.4);
  }
  if (floor.flasks.has(k)) {
    floor.flasks.delete(k);
    state.oil = Math.min(state.oilMax, state.oil + TOOLS.flaskOilGain);
    state.score += SCORE.flask;
    audio.flask();
    burst(cell.x + 0.5, cell.y + 0.5, "#7ee2a0", 14, 1.1);
    say(`Oil flask: +${TOOLS.flaskOilGain} lantern oil`, 1.8);
  }
  if (!state.hasKey && cell.x === floor.key.x && cell.y === floor.key.y) {
    state.hasKey = true;
    state.score += SCORE.key;
    audio.keyPickup();
    burst(cell.x + 0.5, cell.y + 0.5, "#ffe28e", 26, 1.9);
    say("Brass key in hand — the EXIT door will open!", 3.2);
  }
  if (floor.traps.has(k)) {
    floor.traps.delete(k);
    state.oil = Math.max(0, state.oil - TOOLS.trapOilLoss);
    state.score = Math.max(0, state.score - SCORE.trapPenalty);
    audio.trap();
    burst(cell.x + 0.5, cell.y + 0.5, "#e05545", 18, 1.7);
    say(`Spikes! Spilled ${TOOLS.trapOilLoss} oil`, 2.2);
  }
  if (cell.x === floor.exit.x && cell.y === floor.exit.y) {
    if (state.hasKey) clearFloor();
    else if (performance.now() - state.lockedMsgAt > 2600) {
      state.lockedMsgAt = performance.now();
      audio.locked();
      say("Locked. The brass key is somewhere in the dark.", 2.6);
    }
  }
}

function clearFloor() {
  state.lastOilBonus = Math.round(state.oil) * SCORE.oilBonusPerPoint;
  state.score += SCORE.floorClear + state.lastOilBonus;
  burst(state.floor.exit.x + 0.5, state.floor.exit.y + 0.5, "#7ee2a0", 42, 2.4);
  if (state.levelIndex >= LEVELS.length - 1) {
    state.mode = "win";
    audio.fanfare();
  } else {
    state.mode = "clear";
    audio.doorOpen();
  }
}

function compassPulse() {
  if (state.pulseCooldown > 0) { say("The compass is still settling…", 1.4); return; }
  if (state.oil <= TOOLS.pulseOilCost + 1) { say("Too little oil to spare for a pulse.", 1.8); return; }
  const cell = currentCell();
  const goal = state.hasKey ? state.floor.exit : state.floor.key;
  const path = findPath(state.floor.maze, cell.x, cell.y, goal.x, goal.y);
  if (!path) return;
  state.oil -= TOOLS.pulseOilCost;
  state.pulsePath = path;
  state.pulseT = TOOLS.pulseReveal;
  state.pulseCooldown = TOOLS.pulseCooldown;
  audio.pulse();
  say(state.hasKey ? "The pulse traces the way to the EXIT." : "The pulse traces the way to the KEY.", 2.0);
}

function chalkMark() {
  const cell = currentCell();
  const k = keyOf(cell.x, cell.y);
  if (state.chalk.has(k)) {
    state.chalk.delete(k);
    state.chalkLeft++;
    say("Chalk mark wiped away.", 1.2);
    return;
  }
  if (state.chalkLeft <= 0) { say("No chalk left on this floor.", 1.6); return; }
  state.chalk.add(k);
  state.chalkLeft--;
  audio.chalk();
  say("Chalk ✕ — you have been this way.", 1.4);
}

function walkTo(cell) {
  if (!cell) return;
  const { maze } = state.floor;
  if (cell.x < 0 || cell.y < 0 || cell.x >= maze.cols || cell.y >= maze.rows) return;
  if (!state.seen.has(keyOf(cell.x, cell.y))) {
    say("That stone is still uncharted — walk it first.", 1.8);
    return;
  }
  const from = currentCell();
  const path = findPath(maze, from.x, from.y, cell.x, cell.y);
  if (path && path.length > 1) {
    state.autoPath = path.slice(1);
    say("Walking the charted route… (keys take over)", 1.6);
  }
}

function startRun() {
  state.score = 0;
  state.coinsGot = 0;
  state.steps = 0;
  state.totalTimeMs = 0;
  loadFloor(0);
  state.mode = "play";
  say("Floor 1: find the brass key, then the EXIT door.", 3.4);
}

function confirmButton() {
  audio.ensure();
  if (state.mode === "start" || state.mode === "win") startRun();
  else if (state.mode === "pause") state.mode = "play";
  else if (state.mode === "clear") {
    loadFloor(state.levelIndex + 1);
    state.mode = "play";
    say(`Floor ${state.levelIndex + 1}: ${state.config.name}`, 3.0);
  } else if (state.mode === "failed") {
    loadFloor(state.levelIndex, { keepSeen: true });
    state.mode = "play";
    say("Relit. Your chart of this floor survived.", 2.6);
  }
}

function handleActions() {
  for (const action of input.drainActions()) {
    if (action === "mute") {
      say(audio.toggleMute() ? "Sound off." : "Sound on.", 1.2);
      continue;
    }
    if (state.mode === "play") {
      if (action === "pulse") compassPulse();
      else if (action === "chalk") chalkMark();
      else if (action === "pause") state.mode = "pause";
      else if (action === "restart") {
        loadFloor(state.levelIndex);
        say("Floor restarted, lantern full.", 2.0);
      }
    } else if (action === "pause" && state.mode === "pause") state.mode = "play";
    else if (action === "confirm") confirmButton();
  }
  for (const click of input.drainClicks()) {
    audio.ensure();
    const onButton = click.x >= BUTTON.x && click.x <= BUTTON.x + BUTTON.w
      && click.y >= BUTTON.y && click.y <= BUTTON.y + BUTTON.h;
    if (state.mode !== "play") {
      if (onButton) confirmButton();
    } else if (click.button === 2) {
      chalkMark();
    } else {
      walkTo(screenToCell(state, click.x, click.y) || mapCellAt(state, click.x, click.y));
    }
  }
}

let lastCellKey = "";
function update(dt) {
  handleActions();
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 2.6 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.messageT > 0) state.messageT -= dt;
  if (state.mode !== "play" || state.frozen) return;

  state.totalTimeMs += dt * 1000;
  state.floorTimeMs += dt * 1000;
  if (state.pulseT > 0) state.pulseT -= dt;
  if (state.pulseCooldown > 0) state.pulseCooldown -= dt;

  const moved = movePlayer(dt);
  state.oil -= state.config.burn * dt * (moved > 0 ? 1.25 : 0.55);
  if (state.oil <= 0) {
    state.oil = 0;
    state.mode = "failed";
    audio.sputter();
    return;
  }
  revealAround(state.player.x, state.player.y);

  const cell = currentCell();
  const k = keyOf(cell.x, cell.y);
  if (k !== lastCellKey) {
    if (lastCellKey) { state.steps++; state.floorSteps++; }
    lastCellKey = k;
    onEnterCell(cell);
  }
}

// --- Deterministic showcase states for screenshots (?shot=...) --------------
function chartAlong(path, radiusCells = 1.6) {
  for (const cell of path) {
    const reach = radiusCells;
    for (let y = cell.y - 2; y <= cell.y + 2; y++) {
      for (let x = cell.x - 2; x <= cell.x + 2; x++) {
        if (x < 0 || y < 0 || x >= state.floor.maze.cols || y >= state.floor.maze.rows) continue;
        if (Math.hypot(x - cell.x, y - cell.y) <= reach) state.seen.add(keyOf(x, y));
      }
    }
  }
}

function setupShot(name) {
  if (name === "start") {
    loadFloor(0);
    chartAlong(findPath(state.floor.maze, state.floor.start.x, state.floor.start.y, 4, 4) || []);
    state.mode = "start";
    return;
  }
  if (name === "play") {
    loadFloor(1);
    const route = findPath(state.floor.maze, state.floor.start.x, state.floor.start.y, state.floor.exit.x, state.floor.exit.y);
    const keyRoute = findPath(state.floor.maze, state.floor.start.x, state.floor.start.y, state.floor.key.x, state.floor.key.y);
    chartAlong(keyRoute || []);
    chartAlong(route || []);
    const spot = route[Math.max(0, route.length - 4)];
    state.player.x = spot.x + 0.5;
    state.player.y = spot.y + 0.5;
    state.player.angle = Math.atan2(state.floor.exit.y - spot.y, state.floor.exit.x - spot.x);
    state.player.moving = true;
    state.player.walkPhase = 2.1;
    state.hasKey = true;
    state.oil = 67;
    state.score = 1240;
    state.coinsGot = 7;
    state.steps = 148;
    state.floorSteps = 63;
    state.totalTimeMs = 96_000;
    state.floorTimeMs = 58_000;
    state.chalk = new Set([keyOf(route[3].x, route[3].y), keyOf(route[Math.floor(route.length / 2)].x, route[Math.floor(route.length / 2)].y)]);
    state.chalkLeft = 22;
    state.pulsePath = route.slice(route.length - 4);
    state.pulseT = 2.2;
    state.pulseCooldown = 3.4;
    revealAround(state.player.x, state.player.y);
    burst(state.player.x + 0.7, state.player.y - 0.4, "#f4c95d", 10, 0.8);
    state.mode = "play";
    say("Key in hand — the green EXIT door is open!", 9);
    return;
  }
  if (name === "map") {
    loadFloor(2);
    const keyRoute = findPath(state.floor.maze, state.floor.start.x, state.floor.start.y, state.floor.key.x, state.floor.key.y);
    const exitRoute = findPath(state.floor.maze, state.floor.start.x, state.floor.start.y, state.floor.exit.x, state.floor.exit.y);
    chartAlong(keyRoute || [], 2.0);
    chartAlong((exitRoute || []).slice(0, Math.floor(exitRoute.length * 0.55)), 1.5);
    const spot = keyRoute[Math.floor(keyRoute.length * 0.62)];
    state.player.x = spot.x + 0.5;
    state.player.y = spot.y + 0.5;
    const next = keyRoute[Math.floor(keyRoute.length * 0.62) + 1] || spot;
    state.player.angle = Math.atan2(next.y - spot.y, next.x - spot.x);
    state.player.moving = true;
    state.player.walkPhase = 4.4;
    state.oil = 54;
    state.score = 2310;
    state.coinsGot = 13;
    state.steps = 264;
    state.floorSteps = 71;
    state.totalTimeMs = 171_000;
    state.floorTimeMs = 74_000;
    state.chalk = new Set([2, 6, 10].map((i) => keyOf(keyRoute[Math.min(i, keyRoute.length - 1)].x, keyRoute[Math.min(i, keyRoute.length - 1)].y)));
    state.chalkLeft = 21;
    state.autoPath = keyRoute.slice(Math.floor(keyRoute.length * 0.62) + 1, Math.floor(keyRoute.length * 0.62) + 6);
    revealAround(state.player.x, state.player.y);
    state.mode = "play";
    say("Chalk ✕ at the junctions — the map remembers the way.", 9);
    return;
  }
  if (name === "win") {
    loadFloor(4);
    const route = findPath(state.floor.maze, state.floor.start.x, state.floor.start.y, state.floor.exit.x, state.floor.exit.y);
    chartAlong(route || [], 2.1);
    state.player.x = state.floor.exit.x + 0.5;
    state.player.y = state.floor.exit.y + 0.5;
    state.hasKey = true;
    state.oil = 41;
    state.score = 5840;
    state.coinsGot = 38;
    state.steps = 612;
    state.totalTimeMs = 402_000;
    state.mode = "win";
  }
}

loadFloor(0);
if (shot) setupShot(shot);
lastCellKey = keyOf(Math.floor(state.player.x), Math.floor(state.player.y));

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  update(dt);
  drawFrame(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
