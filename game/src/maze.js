// Maze generation and graph queries. A cell's walls are a 4-bit mask
// (N=1, E=2, S=4, W=8); carving clears the bit on both neighbours.

import { makeRng } from "./rng.js";

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opposite: 4, name: "north" },
  { dx: 1, dy: 0, bit: 2, opposite: 8, name: "east" },
  { dx: 0, dy: 1, bit: 4, opposite: 1, name: "south" },
  { dx: -1, dy: 0, bit: 8, opposite: 2, name: "west" },
];

export const keyOf = (x, y) => x + "," + y;

export function generateMaze(cols, rows, seed, braidChance) {
  const rng = makeRng(seed);
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const at = (x, y) => y * cols + x;
  const stack = [[0, rows - 1]];
  visited[at(0, rows - 1)] = 1;

  // Recursive-backtracker carve, iterative so big floors cannot blow the stack.
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[at(nx, ny)];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = rng.pick(options);
    const nx = cx + d.dx, ny = cy + d.dy;
    walls[at(cx, cy)] &= ~d.bit;
    walls[at(nx, ny)] &= ~d.opposite;
    visited[at(nx, ny)] = 1;
    stack.push([nx, ny]);
  }

  // Braiding: knock through a few extra walls so loops exist and a wrong turn
  // is a detour with a price, not always a dead stop.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const d of [DIRS[1], DIRS[2]]) {
        const nx = x + d.dx, ny = y + d.dy;
        if (nx >= cols || ny >= rows) continue;
        if ((walls[at(x, y)] & d.bit) && rng.next() < braidChance) {
          walls[at(x, y)] &= ~d.bit;
          walls[at(nx, ny)] &= ~d.opposite;
        }
      }
    }
  }
  return { cols, rows, walls };
}

export function openNeighbours(maze, x, y) {
  const out = [];
  const mask = maze.walls[y * maze.cols + x];
  for (const d of DIRS) {
    if (!(mask & d.bit)) out.push({ x: x + d.dx, y: y + d.dy, dir: d });
  }
  return out;
}

export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const n of openNeighbours(maze, x, y)) {
      const i = n.y * maze.cols + n.x;
      if (dist[i] === -1) { dist[i] = dist[y * maze.cols + x] + 1; queue.push([n.x, n.y]); }
    }
  }
  return dist;
}

export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Map([[keyOf(sx, sy), null]]);
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const n of openNeighbours(maze, x, y)) {
      const k = keyOf(n.x, n.y);
      if (prev.has(k)) continue;
      prev.set(k, { x, y });
      if (n.x === tx && n.y === ty) {
        const path = [{ x: tx, y: ty }];
        let cur = prev.get(k);
        while (cur) { path.push(cur); cur = prev.get(keyOf(cur.x, cur.y)); }
        return path.reverse();
      }
      queue.push([n.x, n.y]);
    }
  }
  return null;
}

function farthestCell(maze, dist, taken) {
  let best = null, bestD = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[y * maze.cols + x];
      if (d > bestD && !taken.has(keyOf(x, y))) { bestD = d; best = { x, y, d }; }
    }
  }
  return best;
}

// Build one playable floor: maze plus exit, key, coins, oil flasks and traps.
// The exit is the farthest cell from the start; the key hides far from both,
// so the route bends; coins favour dead ends, rewarding the wrong turns.
export function buildFloor(config, seed) {
  const maze = generateMaze(config.cols, config.rows, seed, config.braid);
  const rng = makeRng(seed + ":loot");
  const start = { x: 0, y: maze.rows - 1 };
  const fromStart = bfsDistances(maze, start.x, start.y);
  const taken = new Set([keyOf(start.x, start.y)]);

  const exit = farthestCell(maze, fromStart, taken);
  taken.add(keyOf(exit.x, exit.y));

  const fromExit = bfsDistances(maze, exit.x, exit.y);
  let key = null, keyScore = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (taken.has(keyOf(x, y))) continue;
      const score = fromStart[y * maze.cols + x] + fromExit[y * maze.cols + x] * 1.4 + rng.next() * 3;
      if (score > keyScore) { keyScore = score; key = { x, y }; }
    }
  }
  taken.add(keyOf(key.x, key.y));

  const deadEnds = [], ordinary = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (taken.has(keyOf(x, y))) continue;
      (openNeighbours(maze, x, y).length === 1 ? deadEnds : ordinary).push({ x, y });
    }
  }
  const coinPool = [...rng.shuffle(deadEnds), ...rng.shuffle(ordinary)];
  const coins = new Set();
  for (const cell of coinPool) {
    if (coins.size >= config.coins) break;
    coins.add(keyOf(cell.x, cell.y));
    taken.add(keyOf(cell.x, cell.y));
  }

  const free = rng.shuffle(ordinary.filter((c) => !taken.has(keyOf(c.x, c.y))));
  const flasks = new Set(), traps = new Set();
  for (const cell of free) {
    if (flasks.size < config.flasks) { flasks.add(keyOf(cell.x, cell.y)); taken.add(keyOf(cell.x, cell.y)); }
    else if (traps.size < config.traps && fromStart[cell.y * maze.cols + cell.x] > 4) {
      traps.add(keyOf(cell.x, cell.y)); taken.add(keyOf(cell.x, cell.y));
    }
    if (flasks.size >= config.flasks && traps.size >= config.traps) break;
  }

  return { maze, start, exit: { x: exit.x, y: exit.y }, key, coins, flasks, traps };
}
