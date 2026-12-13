// All drawing for Lantern Depths: the lantern-lit maze view, the HUD strip,
// the filling minimap, and the title / pause / clear / victory screens.

import { keyOf } from "./maze.js";
import { cellHash } from "./rng.js";

export const W = 1280;
export const H = 720;
export const TILE = 64;
export const VIEW = { x: 24, y: 88, w: 856, h: 608 };
export const PANEL = { x: 904, y: 88, w: 352, h: 608 };
export const MAP_BOX = { x: PANEL.x + 18, y: PANEL.y + 52, w: PANEL.w - 36, h: 252 };

const INK = "#f0e2bc";
const PARCHMENT = "#d8c9a3";
const DIM = "#9db2c8";
const GOLD = "#f4c95d";
const EXIT_GREEN = "#7ee2a0";

export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ":" + String(s).padStart(2, "0");
}

export function cameraFor(state) {
  const { maze } = state.floor;
  const worldW = maze.cols * TILE;
  const worldH = maze.rows * TILE;
  const clampAxis = (focus, view, world) =>
    world <= view ? (world - view) / 2 : Math.min(Math.max(focus - view / 2, 0), world - view);
  return {
    x: clampAxis(state.player.x * TILE, VIEW.w, worldW),
    y: clampAxis(state.player.y * TILE, VIEW.h, worldH),
  };
}

export function screenToCell(state, px, py) {
  if (px < VIEW.x || px > VIEW.x + VIEW.w || py < VIEW.y || py > VIEW.y + VIEW.h) return null;
  const cam = cameraFor(state);
  return {
    x: Math.floor((px - VIEW.x + cam.x) / TILE),
    y: Math.floor((py - VIEW.y + cam.y) / TILE),
  };
}

export function mapCellAt(state, px, py) {
  const { maze } = state.floor;
  const cell = Math.min(MAP_BOX.w / maze.cols, MAP_BOX.h / maze.rows);
  const ox = MAP_BOX.x + (MAP_BOX.w - cell * maze.cols) / 2;
  const oy = MAP_BOX.y + (MAP_BOX.h - cell * maze.rows) / 2;
  const x = Math.floor((px - ox) / cell);
  const y = Math.floor((py - oy) / cell);
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows ? { x, y } : null;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = "rgba(16,24,38,0.88)") {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(216,201,163,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 18, color = INK, align = "left", weight = "normal", font = "Georgia, serif" } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

export function lanternRadius(state) {
  const frac = Math.max(0, state.oil / state.oilMax);
  return 1.5 + 2.6 * Math.sqrt(frac); // in cells; a full lantern reaches ~4 cells
}

function drawFloorCell(ctx, state, cx, cy, sx, sy) {
  const h1 = cellHash(cx, cy, state.levelIndex);
  const base = (cx + cy) % 2 === 0 ? "#33465e" : "#2d4056";
  ctx.fillStyle = base;
  ctx.fillRect(sx, sy, TILE, TILE);
  // Stone flags: seams and speckle, stable per cell.
  ctx.strokeStyle = "rgba(10,16,26,0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.beginPath();
  ctx.moveTo(sx + 4, sy + TILE * (0.35 + h1 * 0.3));
  ctx.lineTo(sx + TILE - 4, sy + TILE * (0.35 + h1 * 0.3));
  ctx.stroke();
  ctx.fillStyle = "rgba(240,226,188,0.10)";
  for (let i = 0; i < 3; i++) {
    const px = sx + 8 + cellHash(cx, cy, i * 3 + 1) * (TILE - 16);
    const py = sy + 8 + cellHash(cx, cy, i * 5 + 2) * (TILE - 16);
    ctx.beginPath();
    ctx.arc(px, py, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (cx === state.floor.start.x && cy === state.floor.start.y) {
    ctx.strokeStyle = "rgba(157,178,200,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx + TILE / 2, sy + TILE / 2, 15, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, "IN", sx + TILE / 2, sy + TILE / 2, { size: 13, color: DIM, align: "center", weight: "bold" });
  }
}

function drawWallSegment(ctx, x1, y1, x2, y2, tint) {
  const horizontal = y1 === y2;
  const thick = 13;
  const x = Math.min(x1, x2) - (horizontal ? 0 : thick / 2);
  const y = Math.min(y1, y2) - (horizontal ? thick / 2 : 0);
  const w = horizontal ? Math.abs(x2 - x1) : thick;
  const h = horizontal ? thick : Math.abs(y2 - y1);
  const grad = horizontal
    ? ctx.createLinearGradient(0, y, 0, y + h)
    : ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "#7d8aa0");
  grad.addColorStop(0.45, tint);
  grad.addColorStop(1, "#1b2637");
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  // Brick joints along the segment.
  ctx.strokeStyle = "rgba(8,12,20,0.5)";
  ctx.lineWidth = 1.5;
  const joints = 3;
  ctx.beginPath();
  for (let i = 1; i < joints; i++) {
    const t = i / joints;
    if (horizontal) { ctx.moveTo(x + w * t, y + 2); ctx.lineTo(x + w * t, y + h - 2); }
    else { ctx.moveTo(x + 2, y + h * t); ctx.lineTo(x + w - 2, y + h * t); }
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(255,244,214,0.20)";
  if (horizontal) ctx.fillRect(x, y, w, 2.5); else ctx.fillRect(x, y, 2.5, h);
}

function drawExitDoor(ctx, state, sx, sy, now) {
  const cx = sx + TILE / 2;
  const unlocked = state.hasKey;
  const glow = ctx.createRadialGradient(cx, sy + TILE / 2, 4, cx, sy + TILE / 2, TILE * 1.15);
  glow.addColorStop(0, unlocked ? "rgba(126,226,160,0.55)" : "rgba(244,201,93,0.40)");
  glow.addColorStop(1, "rgba(126,226,160,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sx - TILE, sy - TILE, TILE * 3, TILE * 3);
  // Arched door with a light seam; green when the key has turned.
  const dw = 38, dh = 52, dx = cx - dw / 2, dy = sy + TILE - dh - 4;
  ctx.fillStyle = unlocked ? "#1e5c3a" : "#5c4420";
  ctx.beginPath();
  ctx.moveTo(dx, dy + dh);
  ctx.lineTo(dx, dy + 16);
  ctx.arc(cx, dy + 16, dw / 2, Math.PI, 0);
  ctx.lineTo(dx + dw, dy + dh);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = unlocked ? EXIT_GREEN : GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  const seam = 0.55 + 0.45 * Math.sin(now / 380);
  ctx.fillStyle = unlocked ? `rgba(190,255,210,${0.75 * seam})` : `rgba(255,226,160,${0.5 * seam})`;
  ctx.fillRect(cx - 2, dy + 8, 4, dh - 8);
  ctx.beginPath();
  ctx.arc(cx + 11, dy + dh / 2 + 4, 4, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  const label = unlocked ? "EXIT ▸" : "EXIT · LOCKED";
  ctx.fillStyle = "rgba(6,12,10,0.82)";
  roundRect(ctx, cx - 44, sy - 1, 88, 21, 9);
  ctx.fill();
  ctx.strokeStyle = unlocked ? EXIT_GREEN : GOLD;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, label, cx, sy + 10, {
    size: 13.5, color: unlocked ? EXIT_GREEN : GOLD, align: "center", weight: "bold",
  });
}

function drawPickup(ctx, kind, sx, sy, now) {
  const cx = sx + TILE / 2;
  const bob = Math.sin(now / 420 + sx * 0.05) * 3;
  const cy = sy + TILE / 2 + bob;
  if (kind === "coin") {
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.strokeStyle = "#9a7414";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    text(ctx, "¢", cx, cy + 1, { size: 13, color: "#7a5a0e", align: "center", weight: "bold" });
  } else if (kind === "flask") {
    ctx.fillStyle = "#3f7d5a";
    roundRect(ctx, cx - 8, cy - 4, 16, 20, 5);
    ctx.fill();
    ctx.fillStyle = "#c98f4e";
    ctx.fillRect(cx - 4, cy - 12, 8, 8);
    ctx.fillStyle = "rgba(255,214,140,0.9)";
    ctx.beginPath();
    ctx.arc(cx, cy + 6, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "key") {
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
    glow.addColorStop(0, "rgba(244,201,93,0.65)");
    glow.addColorStop(1, "rgba(244,201,93,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 34, cy - 34, 68, 68);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx - 9, cy - 6, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy);
    ctx.lineTo(cx + 16, cy + 14);
    ctx.moveTo(cx + 9, cy + 7);
    ctx.lineTo(cx + 15, cy + 2);
    ctx.moveTo(cx + 14, cy + 12);
    ctx.lineTo(cx + 20, cy + 7);
    ctx.stroke();
    text(ctx, "KEY", cx, sy + 11, { size: 13, color: GOLD, align: "center", weight: "bold" });
  } else if (kind === "trap") {
    ctx.fillStyle = "rgba(20,14,18,0.75)";
    roundRect(ctx, sx + 8, sy + TILE - 20, TILE - 16, 13, 4);
    ctx.fill();
    ctx.fillStyle = "#c7cedb";
    for (let i = 0; i < 5; i++) {
      const bx = sx + 13 + i * 10;
      ctx.beginPath();
      ctx.moveTo(bx, sy + TILE - 8);
      ctx.lineTo(bx + 4, sy + TILE - 26);
      ctx.lineTo(bx + 8, sy + TILE - 8);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, state, sx, sy, now) {
  const p = state.player;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3.2 : Math.sin(now / 700) * 0.8;
  const lean = p.moving ? Math.sin(p.walkPhase) * 0.06 : 0;
  ctx.save();
  ctx.translate(sx, sy - bob);
  ctx.rotate(lean);
  // Soft shadow stays on the stones.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(0, 20 + bob, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -22, 0, 22);
  cloak.addColorStop(0, "#7a4a8c");
  cloak.addColorStop(1, "#3d2750");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.quadraticCurveTo(17, -8, 15, 20);
  ctx.quadraticCurveTo(0, 26, -15, 20);
  ctx.quadraticCurveTo(-17, -8, 0, -24);
  ctx.fill();
  ctx.strokeStyle = "rgba(240,226,188,0.5)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Hood and face, turned toward travel.
  ctx.fillStyle = "#5b3a70";
  ctx.beginPath();
  ctx.arc(0, -15, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2cfa7";
  ctx.beginPath();
  ctx.arc(Math.cos(p.angle) * 3.4, -14 + Math.sin(p.angle) * 2.4, 7.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b1d33";
  ctx.beginPath();
  ctx.arc(Math.cos(p.angle) * 5.6 - 2.6, -15 + Math.sin(p.angle) * 2.4, 1.3, 0, Math.PI * 2);
  ctx.arc(Math.cos(p.angle) * 5.6 + 2.6, -15 + Math.sin(p.angle) * 2.4, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, swinging from an outstretched hand.
  const sway = Math.sin(now / 300 + p.walkPhase * 0.7) * 0.22;
  const lx = Math.cos(p.angle + sway) * 21;
  const ly = 2 + Math.sin(p.angle + sway) * 12;
  ctx.strokeStyle = "#f2cfa7";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(6, 2);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  ctx.fillStyle = "#3a2c18";
  roundRect(ctx, lx - 6, ly - 8, 12, 16, 3);
  ctx.fill();
  const flame = 0.8 + 0.2 * Math.sin(now / 90);
  ctx.fillStyle = `rgba(255,196,86,${flame})`;
  ctx.beginPath();
  ctx.ellipse(lx, ly, 3.6, 5.4 * flame, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMazeView(ctx, state, now) {
  const { maze } = state.floor;
  const cam = cameraFor(state);
  ctx.save();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14);
  ctx.clip();
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);

  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const x1 = Math.min(maze.cols - 1, Math.ceil((cam.x + VIEW.w) / TILE));
  const y1 = Math.min(maze.rows - 1, Math.ceil((cam.y + VIEW.h) / TILE));
  const radius = lanternRadius(state);
  const px = state.player.x, py = state.player.y;

  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const sx = VIEW.x + cx * TILE - cam.x;
      const sy = VIEW.y + cy * TILE - cam.y;
      drawFloorCell(ctx, state, cx, cy, sx, sy);
    }
  }

  // Chalk marks the player left at junctions.
  ctx.strokeStyle = "rgba(245,245,240,0.92)";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  for (const k of state.chalk) {
    const [cx, cy] = k.split(",").map(Number);
    const sx = VIEW.x + (cx + 0.5) * TILE - cam.x;
    const sy = VIEW.y + (cy + 0.5) * TILE - cam.y;
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy - 9); ctx.lineTo(sx + 9, sy + 9);
    ctx.moveTo(sx + 9, sy - 9); ctx.lineTo(sx - 9, sy + 9);
    ctx.stroke();
  }

  for (const k of state.floor.traps) {
    const [cx, cy] = k.split(",").map(Number);
    drawPickup(ctx, "trap", VIEW.x + cx * TILE - cam.x, VIEW.y + cy * TILE - cam.y, now);
  }
  for (const k of state.floor.coins) {
    const [cx, cy] = k.split(",").map(Number);
    drawPickup(ctx, "coin", VIEW.x + cx * TILE - cam.x, VIEW.y + cy * TILE - cam.y, now);
  }
  for (const k of state.floor.flasks) {
    const [cx, cy] = k.split(",").map(Number);
    drawPickup(ctx, "flask", VIEW.x + cx * TILE - cam.x, VIEW.y + cy * TILE - cam.y, now);
  }
  if (!state.hasKey) {
    drawPickup(ctx, "key", VIEW.x + state.floor.key.x * TILE - cam.x, VIEW.y + state.floor.key.y * TILE - cam.y, now);
  }

  // Walls on top of the floor, only the north and west edge of each cell
  // plus the far borders, so every segment is drawn once.
  const tint = state.config.tint;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const mask = maze.walls[cy * maze.cols + cx];
      const sx = VIEW.x + cx * TILE - cam.x;
      const sy = VIEW.y + cy * TILE - cam.y;
      if (mask & 1) drawWallSegment(ctx, sx, sy, sx + TILE, sy, tint);
      if (mask & 8) drawWallSegment(ctx, sx, sy, sx, sy + TILE, tint);
      if (cx === maze.cols - 1 && (mask & 2)) drawWallSegment(ctx, sx + TILE, sy, sx + TILE, sy + TILE, tint);
      if (cy === maze.rows - 1 && (mask & 4)) drawWallSegment(ctx, sx, sy + TILE, sx + TILE, sy + TILE, tint);
    }
  }

  // The exit door draws after the walls so its label is never buried.
  drawExitDoor(ctx, state, VIEW.x + state.floor.exit.x * TILE - cam.x, VIEW.y + state.floor.exit.y * TILE - cam.y, now);

  // Compass pulse: the true route to the goal glows for a breath.
  if (state.pulsePath && state.pulseT > 0) {
    const alpha = Math.min(1, state.pulseT / 0.8);
    ctx.strokeStyle = `rgba(126,226,160,${0.85 * alpha})`;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.setLineDash([2, 14]);
    ctx.beginPath();
    state.pulsePath.forEach((cell, i) => {
      const sx = VIEW.x + (cell.x + 0.5) * TILE - cam.x;
      const sy = VIEW.y + (cell.y + 0.5) * TILE - cam.y;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Auto-walk route dots (click-to-walk).
  if (state.autoPath && state.autoPath.length > 1) {
    ctx.fillStyle = "rgba(157,178,200,0.85)";
    for (const cell of state.autoPath) {
      ctx.beginPath();
      ctx.arc(VIEW.x + (cell.x + 0.5) * TILE - cam.x, VIEW.y + (cell.y + 0.5) * TILE - cam.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const playerSx = VIEW.x + px * TILE - cam.x;
  const playerSy = VIEW.y + py * TILE - cam.y;
  drawPlayer(ctx, state, playerSx, playerSy, now);

  // Particles (pickups, door burst, victory sparks).
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(VIEW.x + particle.x * TILE - cam.x, VIEW.y + particle.y * TILE - cam.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Darkness: explored stone stays faintly remembered, the rest is black.
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const dist = Math.hypot(cx + 0.5 - px, cy + 0.5 - py);
      let alpha = Math.min(0.94, Math.max(0, (dist - radius) / 1.7));
      if (state.seen.has(keyOf(cx, cy))) alpha = Math.min(alpha, 0.40);
      if (alpha <= 0.01) continue;
      ctx.fillStyle = `rgba(4,7,14,${alpha})`;
      ctx.fillRect(VIEW.x + cx * TILE - cam.x, VIEW.y + cy * TILE - cam.y, TILE, TILE);
    }
  }
  // Warm lantern wash over the lit circle.
  const wash = ctx.createRadialGradient(playerSx, playerSy, 10, playerSx, playerSy, radius * TILE * 1.25);
  wash.addColorStop(0, "rgba(255,186,92,0.20)");
  wash.addColorStop(0.7, "rgba(255,160,70,0.07)");
  wash.addColorStop(1, "rgba(255,160,70,0)");
  ctx.fillStyle = wash;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);

  // The exit beacon: once seen, its light leaks through the dark.
  if (state.seen.has(keyOf(state.floor.exit.x, state.floor.exit.y))) {
    const ex = VIEW.x + (state.floor.exit.x + 0.5) * TILE - cam.x;
    const ey = VIEW.y + (state.floor.exit.y + 0.5) * TILE - cam.y;
    const beacon = ctx.createRadialGradient(ex, ey, 2, ex, ey, 60);
    beacon.addColorStop(0, state.hasKey ? "rgba(126,226,160,0.5)" : "rgba(244,201,93,0.4)");
    beacon.addColorStop(1, "rgba(126,226,160,0)");
    ctx.fillStyle = beacon;
    ctx.fillRect(ex - 60, ey - 60, 120, 120);
  }
  ctx.restore();

  ctx.strokeStyle = "rgba(216,201,163,0.35)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14);
  ctx.stroke();
}

function drawMinimap(ctx, state, now) {
  const { maze } = state.floor;
  text(ctx, "MAP — fills as you explore", PANEL.x + 18, PANEL.y + 26, { size: 16, color: PARCHMENT, weight: "bold" });
  ctx.fillStyle = "rgba(6,10,18,0.85)";
  roundRect(ctx, MAP_BOX.x - 6, MAP_BOX.y - 6, MAP_BOX.w + 12, MAP_BOX.h + 12, 10);
  ctx.fill();
  const cell = Math.min(MAP_BOX.w / maze.cols, MAP_BOX.h / maze.rows);
  const ox = MAP_BOX.x + (MAP_BOX.w - cell * maze.cols) / 2;
  const oy = MAP_BOX.y + (MAP_BOX.h - cell * maze.rows) / 2;

  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      if (!state.seen.has(keyOf(cx, cy))) continue;
      ctx.fillStyle = (cx + cy) % 2 === 0 ? "#3d5878" : "#35506e";
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "#c9d6e8";
  ctx.lineWidth = Math.max(1.6, cell * 0.14);
  ctx.beginPath();
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      if (!state.seen.has(keyOf(cx, cy))) continue;
      const mask = maze.walls[cy * maze.cols + cx];
      const sx = ox + cx * cell, sy = oy + cy * cell;
      if (mask & 1) { ctx.moveTo(sx, sy); ctx.lineTo(sx + cell, sy); }
      if (mask & 8) { ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + cell); }
      if (mask & 2) { ctx.moveTo(sx + cell, sy); ctx.lineTo(sx + cell, sy + cell); }
      if (mask & 4) { ctx.moveTo(sx, sy + cell); ctx.lineTo(sx + cell, sy + cell); }
    }
  }
  ctx.stroke();

  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const k of state.chalk) {
    const [cx, cy] = k.split(",").map(Number);
    dot(cx, cy, "#f5f5f0", Math.max(2, cell * 0.16));
  }
  if (!state.hasKey && state.seen.has(keyOf(state.floor.key.x, state.floor.key.y))) {
    dot(state.floor.key.x, state.floor.key.y, GOLD, Math.max(3, cell * 0.24));
  }
  if (state.seen.has(keyOf(state.floor.exit.x, state.floor.exit.y))) {
    const ex = ox + state.floor.exit.x * cell, ey = oy + state.floor.exit.y * cell;
    ctx.fillStyle = state.hasKey ? EXIT_GREEN : "#8a6d2f";
    roundRect(ctx, ex + 1, ey + 1, cell - 2, cell - 2, 3);
    ctx.fill();
    text(ctx, "EXIT", ex + cell / 2, ey - 8, { size: 11, color: EXIT_GREEN, align: "center", weight: "bold" });
  }
  const pulse = 0.75 + 0.25 * Math.sin(now / 240);
  dot(Math.floor(state.player.x), Math.floor(state.player.y), "#ffdf8e", Math.max(3.4, cell * 0.26) * pulse);
  ctx.strokeStyle = "#7a4a8c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + state.player.x * cell, oy + state.player.y * cell, Math.max(5, cell * 0.34), 0, Math.PI * 2);
  ctx.stroke();
}

function drawSidePanel(ctx, state) {
  panel(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
  drawMinimap(ctx, state, performance.now());
  let y = MAP_BOX.y + MAP_BOX.h + 42;
  const left = PANEL.x + 18;
  text(ctx, state.hasKey ? "Objective: reach the green EXIT door" : "Objective: find the brass KEY", left, y, { size: 17, color: state.hasKey ? EXIT_GREEN : GOLD, weight: "bold" });
  y += 30;
  text(ctx, state.hasKey ? "The door is unlocked. Mind the spikes." : "Then unlock the EXIT. Coins hide in dead ends.", left, y, { size: 14.5, color: DIM });
  y += 42;
  // Tool status: compass pulse and chalk.
  text(ctx, "Compass pulse  [Space]", left, y, { size: 16, color: INK, weight: "bold" });
  const ready = state.pulseCooldown <= 0;
  text(ctx, ready ? "READY · costs 4 oil" : `recharging ${state.pulseCooldown.toFixed(0)}s`, PANEL.x + PANEL.w - 18, y, { size: 14, color: ready ? EXIT_GREEN : DIM, align: "right" });
  y += 18;
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  roundRect(ctx, left, y, PANEL.w - 36, 9, 4);
  ctx.fill();
  ctx.fillStyle = EXIT_GREEN;
  const frac = ready ? 1 : 1 - state.pulseCooldown / 6;
  roundRect(ctx, left, y, (PANEL.w - 36) * Math.max(0, Math.min(1, frac)), 9, 4);
  ctx.fill();
  y += 34;
  text(ctx, "Chalk marks  [C]", left, y, { size: 16, color: INK, weight: "bold" });
  text(ctx, `${state.chalkLeft} left`, PANEL.x + PANEL.w - 18, y, { size: 14, color: DIM, align: "right" });
  y += 34;
  text(ctx, "Click a mapped cell to walk there.", left, y, { size: 14.5, color: DIM });
  y += 24;
  text(ctx, "Oil burns as you walk. Empty = dark = lost.", left, y, { size: 14.5, color: DIM });
  y += 24;
  text(ctx, "Spikes cost oil. Flasks refill it.", left, y, { size: 14.5, color: DIM });
}

function drawHud(ctx, state) {
  panel(ctx, 24, 16, W - 48, 58);
  text(ctx, "🏮 LANTERN DEPTHS", 44, 45, { size: 22, color: INK, weight: "bold" });
  text(ctx, `Floor ${state.levelIndex + 1}/5 · ${state.config.name}`, 330, 45, { size: 17, color: PARCHMENT });
  const stats = [
    ["TIME", formatTime(state.totalTimeMs)],
    ["STEPS", String(state.steps)],
    ["SCORE", String(state.score)],
    ["COINS", String(state.coinsGot)],
    ["KEY", state.hasKey ? "✓ held" : "—"],
  ];
  let x = 700;
  for (const [label, value] of stats) {
    text(ctx, label, x, 33, { size: 11, color: DIM, weight: "bold" });
    text(ctx, value, x, 55, { size: 19, color: label === "KEY" && state.hasKey ? GOLD : INK, weight: "bold" });
    x += label === "TIME" ? 86 : 78;
  }
  // Oil gauge at the far right.
  const oilFrac = Math.max(0, Math.min(1, state.oil / state.oilMax));
  text(ctx, "LANTERN OIL", 1096, 33, { size: 11, color: DIM, weight: "bold" });
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  roundRect(ctx, 1096, 44, 140, 14, 7);
  ctx.fill();
  const oilGrad = ctx.createLinearGradient(1096, 0, 1236, 0);
  oilGrad.addColorStop(0, oilFrac < 0.22 ? "#e05545" : "#e08a3c");
  oilGrad.addColorStop(1, "#f4c95d");
  ctx.fillStyle = oilGrad;
  if (oilFrac > 0) { roundRect(ctx, 1096, 44, 140 * oilFrac, 14, 7); ctx.fill(); }
  text(ctx, Math.ceil(state.oil) + " oil", 1166, 51, { size: 12.5, color: "#fff6dd", align: "center", weight: "bold" });
}

function drawMessage(ctx, state) {
  if (!state.message || state.messageT <= 0) return;
  const alpha = Math.min(1, state.messageT / 0.5);
  ctx.globalAlpha = alpha;
  const w = Math.max(320, state.message.length * 10.5);
  panel(ctx, VIEW.x + (VIEW.w - w) / 2, VIEW.y + VIEW.h - 64, w, 44, "rgba(10,16,28,0.92)");
  text(ctx, state.message, VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h - 42, { size: 19, color: INK, align: "center", weight: "bold" });
  ctx.globalAlpha = 1;
}

export const BUTTON = { x: W / 2 - 150, y: 556, w: 300, h: 58 };

function drawButton(ctx, label, now) {
  const hoverPulse = 0.5 + 0.5 * Math.sin(now / 500);
  const grad = ctx.createLinearGradient(BUTTON.x, BUTTON.y, BUTTON.x, BUTTON.y + BUTTON.h);
  grad.addColorStop(0, "#8a5aa8");
  grad.addColorStop(1, "#5b3a70");
  ctx.fillStyle = grad;
  roundRect(ctx, BUTTON.x, BUTTON.y, BUTTON.w, BUTTON.h, 14);
  ctx.fill();
  ctx.strokeStyle = `rgba(244,201,93,${0.55 + 0.4 * hoverPulse})`;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, label, W / 2, BUTTON.y + BUTTON.h / 2 + 1, { size: 24, color: "#fff6dd", align: "center", weight: "bold" });
}

function veil(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(5,8,15,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function drawStart(ctx, state, now) {
  veil(ctx, 0.55);
  panel(ctx, W / 2 - 400, 92, 800, 520, "rgba(14,21,35,0.94)");
  text(ctx, "🏮", W / 2, 158, { size: 52, align: "center" });
  text(ctx, "LANTERN DEPTHS", W / 2, 222, { size: 56, color: INK, align: "center", weight: "bold" });
  text(ctx, "Five dark floors. One lantern. Find the key, unlock the door, climb out.", W / 2, 268, { size: 19, color: PARCHMENT, align: "center" });
  const lines = [
    ["Move", "WASD / arrow keys — or click any mapped cell to walk there"],
    ["Map", "the chart on the right fills in as your light touches new stone"],
    ["Oil", "burns while you walk; flasks refill it, spikes spill it, empty is lost"],
    ["Tools", "Space: compass pulse shows the true route · C: chalk mark at a junction"],
    ["Loot", "coins hide in dead ends — wrong turns pay, if your oil holds"],
  ];
  let y = 322;
  for (const [label, body] of lines) {
    text(ctx, label, W / 2 - 330, y, { size: 18, color: GOLD, weight: "bold" });
    text(ctx, body, W / 2 - 238, y, { size: 17.5, color: INK });
    y += 36;
  }
  text(ctx, `Seed ${state.seed} · P pause · R restart floor · M mute`, W / 2, 524, { size: 15, color: DIM, align: "center" });
  drawButton(ctx, "BEGIN THE DESCENT ▸", now);
}

function drawPause(ctx, state, now) {
  veil(ctx, 0.6);
  panel(ctx, W / 2 - 300, 220, 600, 300, "rgba(14,21,35,0.95)");
  text(ctx, "PAUSED", W / 2, 292, { size: 44, color: INK, align: "center", weight: "bold" });
  text(ctx, `Floor ${state.levelIndex + 1} · ${state.config.name} · ${formatTime(state.totalTimeMs)} · ${state.steps} steps`, W / 2, 348, { size: 18, color: PARCHMENT, align: "center" });
  text(ctx, "The lantern waits. So does the dark.", W / 2, 390, { size: 17, color: DIM, align: "center" });
  drawButton(ctx, "RESUME ▸", now);
}

function drawClear(ctx, state, now) {
  veil(ctx, 0.5);
  panel(ctx, W / 2 - 340, 190, 680, 360, "rgba(14,21,35,0.95)");
  text(ctx, "🔓 FLOOR CLEARED", W / 2, 262, { size: 42, color: EXIT_GREEN, align: "center", weight: "bold" });
  text(ctx, `${state.config.name} is behind you.`, W / 2, 312, { size: 19, color: PARCHMENT, align: "center" });
  const rows = [
    ["Floor time", formatTime(state.floorTimeMs)],
    ["Steps this floor", String(state.floorSteps)],
    ["Oil bonus", "+" + state.lastOilBonus],
    ["Score so far", String(state.score)],
  ];
  let y = 362;
  for (const [label, value] of rows) {
    text(ctx, label, W / 2 - 190, y, { size: 18, color: DIM });
    text(ctx, value, W / 2 + 190, y, { size: 19, color: INK, align: "right", weight: "bold" });
    y += 34;
  }
  drawButton(ctx, `DESCEND TO FLOOR ${state.levelIndex + 2} ▸`, now);
}

function drawWin(ctx, state, now) {
  veil(ctx, 0.45);
  panel(ctx, W / 2 - 380, 120, 760, 500, "rgba(16,24,38,0.96)");
  text(ctx, "🌅", W / 2, 188, { size: 54, align: "center" });
  text(ctx, "YOU CLIMBED OUT!", W / 2, 252, { size: 50, color: EXIT_GREEN, align: "center", weight: "bold" });
  text(ctx, "All five floors of Lantern Depths, charted by one small flame.", W / 2, 298, { size: 19, color: PARCHMENT, align: "center" });
  const rows = [
    ["Total time", formatTime(state.totalTimeMs)],
    ["Total steps", String(state.steps)],
    ["Coins gathered", String(state.coinsGot)],
    ["FINAL SCORE", String(state.score)],
  ];
  let y = 356;
  for (const [label, value] of rows) {
    const last = label === "FINAL SCORE";
    text(ctx, label, W / 2 - 210, y, { size: last ? 22 : 19, color: last ? GOLD : DIM, weight: last ? "bold" : "normal" });
    text(ctx, value, W / 2 + 210, y, { size: last ? 28 : 20, color: last ? GOLD : INK, align: "right", weight: "bold" });
    y += last ? 52 : 38;
  }
  text(ctx, `Seed ${state.seed} — try ?seed= for a different descent`, W / 2, 522, { size: 15, color: DIM, align: "center" });
  drawButton(ctx, "PLAY AGAIN ▸", now);
}

function drawFailed(ctx, state, now) {
  veil(ctx, 0.72);
  panel(ctx, W / 2 - 330, 210, 660, 330, "rgba(20,14,20,0.96)");
  text(ctx, "🕯️ THE LANTERN DIED", W / 2, 286, { size: 40, color: "#e08a7a", align: "center", weight: "bold" });
  text(ctx, `The dark took floor ${state.levelIndex + 1}. Your chart of it remains.`, W / 2, 338, { size: 18, color: PARCHMENT, align: "center" });
  text(ctx, `Score kept: ${state.score} · Time: ${formatTime(state.totalTimeMs)}`, W / 2, 382, { size: 17, color: DIM, align: "center" });
  drawButton(ctx, "RELIGHT & RETRY ▸", now);
}

export function drawFrame(ctx, state, now) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#16233a");
  bg.addColorStop(1, "#0a101d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  drawHud(ctx, state);
  drawMazeView(ctx, state, now);
  drawSidePanel(ctx, state);
  drawMessage(ctx, state);
  if (state.mode === "start") drawStart(ctx, state, now);
  else if (state.mode === "pause") drawPause(ctx, state, now);
  else if (state.mode === "clear") drawClear(ctx, state, now);
  else if (state.mode === "win") drawWin(ctx, state, now);
  else if (state.mode === "failed") drawFailed(ctx, state, now);
}
