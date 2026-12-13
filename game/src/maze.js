// Maze generation and route-finding. A maze is a tile grid: 1 is solid stone,
// 0 is open floor. Cells live on odd coordinates; the recursive backtracker
// carves a perfect maze, then braiding knocks out a few walls so a wrong turn
// can loop back instead of always dead-ending — at the cost of oil and time.
import { makeRng } from './rng.js';

export const WALL = 1;
export const FLOOR = 0;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function tileKey(x, y) { return y * 4096 + x; }

/**
 * Grow one depth. Returns the grid plus every placed thing: start, the Dawn
 * Gate (exit), the brass key, the locked gate it opens, braziers to light,
 * oil flasks, and wisp roosts. The key always sits on the start side of the
 * gate, so the level is solvable by construction.
 */
export function generateMaze(level, seed) {
  const rng = makeRng(`${seed}:${level.name}`);
  const cols = level.cellsX * 2 + 1;
  const rows = level.cellsY * 2 + 1;
  const grid = new Uint8Array(cols * rows).fill(WALL);
  const at = (x, y) => grid[y * cols + x];
  const carve = (x, y) => { grid[y * cols + x] = FLOOR; };

  // Recursive backtracker over cells.
  const visited = new Set(['1,1']);
  const stack = [[1, 1]];
  carve(1, 1);
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => [cx + dx * 2, cy + dy * 2, cx + dx, cy + dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && !visited.has(`${nx},${ny}`));
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = rng.pick(options);
    carve(wx, wy); carve(nx, ny);
    visited.add(`${nx},${ny}`);
    stack.push([nx, ny]);
  }

  const start = { x: 1, y: 1 };
  let fromStart = bfsDistances(grid, cols, rows, start, null);
  // The Dawn Gate: the reachable floor farthest from where you enter.
  let exit = start;
  let best = -1;
  for (const [key, dist] of fromStart) {
    if (dist > best) { best = dist; exit = { x: key % 4096, y: Math.floor(key / 4096) }; }
  }
  let solution = findPath(grid, cols, rows, start, exit, null) || [start, exit];

  // Locked gate on the solution route, a little past halfway. It is placed
  // before braiding, and braiding below is forbidden from opening any route
  // around it — the key must truly be required. The key waits in a side
  // branch the player can reach without passing the gate.
  const gateIndex = Math.min(solution.length - 2, Math.max(4, Math.floor(solution.length * 0.58)));
  const gate = { ...solution[gateIndex] };
  const blocked = new Set([tileKey(gate.x, gate.y)]);

  // Braid: open extra loops, more in the shallows, fewer in the deep — but
  // never a loop that lets the keeper slip past the locked gate.
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (at(x, y) !== WALL) continue;
      const horizontal = at(x - 1, y) === FLOOR && at(x + 1, y) === FLOOR && at(x, y - 1) === WALL && at(x, y + 1) === WALL;
      const vertical = at(x, y - 1) === FLOOR && at(x, y + 1) === FLOOR && at(x - 1, y) === WALL && at(x + 1, y) === WALL;
      if (!(horizontal || vertical) || !rng.chance(level.braid)) continue;
      carve(x, y);
      const withoutGate = bfsDistances(grid, cols, rows, start, blocked);
      if (withoutGate.has(tileKey(exit.x, exit.y))) grid[y * cols + x] = WALL; // would bypass the gate
    }
  }
  fromStart = bfsDistances(grid, cols, rows, start, null);
  solution = findPath(grid, cols, rows, start, exit, null) || solution;
  const beforeGate = bfsDistances(grid, cols, rows, start, blocked);
  const deadEnds = [];
  const openFloor = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (at(x, y) !== FLOOR) continue;
      openFloor.push({ x, y });
      const degree = DIRS.filter(([dx, dy]) => at(x + dx, y + dy) === FLOOR).length;
      if (degree === 1) deadEnds.push({ x, y });
    }
  }
  const far = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const keySpots = deadEnds
    .filter((p) => beforeGate.has(tileKey(p.x, p.y)) && far(p, start) > 6)
    .sort((a, b) => (beforeGate.get(tileKey(b.x, b.y)) || 0) - (beforeGate.get(tileKey(a.x, a.y)) || 0));
  const key = keySpots.length ? { ...keySpots[rng.int(0, Math.min(2, keySpots.length - 1))] }
    : { ...solution[Math.max(1, Math.floor(solution.length * 0.3))] };

  // Braziers and flasks: spread out, favour dead ends, never on key spots.
  const taken = new Set([tileKey(start.x, start.y), tileKey(exit.x, exit.y), tileKey(key.x, key.y), tileKey(gate.x, gate.y)]);
  const spread = (count, pool) => {
    const chosen = [];
    const candidates = rng.shuffle([...pool]);
    for (const spot of candidates) {
      if (chosen.length >= count) break;
      if (taken.has(tileKey(spot.x, spot.y))) continue;
      if (chosen.some((c) => far(c, spot) < 5)) continue;
      chosen.push({ ...spot });
      taken.add(tileKey(spot.x, spot.y));
    }
    for (const spot of candidates) { // top up if spacing was too strict
      if (chosen.length >= count) break;
      if (taken.has(tileKey(spot.x, spot.y))) continue;
      chosen.push({ ...spot });
      taken.add(tileKey(spot.x, spot.y));
    }
    return chosen;
  };
  const braziers = spread(level.braziers, [...deadEnds, ...openFloor]);
  const flasks = spread(level.flasks, openFloor.filter((p) => far(p, start) > 5));

  // Wisps roost far from the entrance, spread apart.
  const roosts = openFloor
    .filter((p) => (fromStart.get(tileKey(p.x, p.y)) || 0) > best * 0.45 && far(p, exit) > 3)
    .sort((a, b) => far(b, start) - far(a, start));
  const wisps = [];
  for (const spot of rng.shuffle(roosts.slice(0, 24))) {
    if (wisps.length >= level.wisps) break;
    if (wisps.some((w) => far(w, spot) < 9)) continue;
    wisps.push({ ...spot });
  }

  return { grid, cols, rows, start, exit, gate, key, braziers, flasks, wisps, solutionLength: solution.length };
}

/** Breadth-first distances over open floor; `blocked` tiles are treated as stone. */
export function bfsDistances(grid, cols, rows, from, blocked) {
  const dist = new Map([[tileKey(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const { x, y } = queue[head];
    const d = dist.get(tileKey(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx; const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny * cols + nx] === WALL) continue;
      const key = tileKey(nx, ny);
      if (dist.has(key) || (blocked && blocked.has(key))) continue;
      dist.set(key, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** Shortest open-floor path from `from` to `to` (inclusive), or null. */
export function findPath(grid, cols, rows, from, to, blocked) {
  if (from.x === to.x && from.y === to.y) return [{ ...from }];
  const prev = new Map([[tileKey(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const { x, y } = queue[head];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx; const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny * cols + nx] === WALL) continue;
      const key = tileKey(nx, ny);
      if (prev.has(key) || (blocked && blocked.has(key))) continue;
      prev.set(key, { x, y });
      if (nx === to.x && ny === to.y) {
        const path = [{ x: nx, y: ny }];
        let cursor = { x, y };
        while (cursor) { path.push(cursor); cursor = prev.get(tileKey(cursor.x, cursor.y)); }
        return path.reverse();
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}
