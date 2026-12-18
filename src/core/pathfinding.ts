import { Direction, GameState, GridPos } from './types.ts';

const DIRS: Array<{ dr: number; dc: number; dir: Direction }> = [
  { dr: -1, dc: 0, dir: 'up' },
  { dr: 1, dc: 0, dir: 'down' },
  { dr: 0, dc: -1, dir: 'left' },
  { dr: 0, dc: 1, dir: 'right' },
];

export function dirToDelta(dir: Direction): { dr: number; dc: number } {
  switch (dir) {
    case 'up':
      return { dr: -1, dc: 0 };
    case 'down':
      return { dr: 1, dc: 0 };
    case 'left':
      return { dr: 0, dc: -1 };
    case 'right':
      return { dr: 0, dc: 1 };
  }
}

/**
 * In Car Match, ONLY the bottom edge of the grid leads to the exit road.
 * Top, left, and right boundaries are walled off.
 */
export function isExitCell(row: number, rows: number): boolean {
  return row === rows - 1;
}

/**
 * Every exit cell on the bottom row exits straight downward onto the exit road.
 */
export function getExitDirection(): Direction {
  return 'down';
}

/**
 * Build a fast boolean occupancy grid of all solid obstacles (walls, crates, tunnels, cars).
 */
export function buildBlockedGrid(state: GameState): Uint8Array {
  const { rows, cols } = state;
  const blocked = new Uint8Array(rows * cols);
  for (const w of state.walls) {
    blocked[w.row * cols + w.col] = 1;
  }
  for (const c of state.crates) {
    if (c.hp > 0) blocked[c.row * cols + c.col] = 1;
  }
  for (const t of state.tunnels) {
    blocked[t.row * cols + t.col] = 1;
  }
  for (const car of state.cars) {
    blocked[car.row * cols + car.col] = 1;
  }
  return blocked;
}

/**
 * BFS shortest path from a car's current cell to any cell on the bottom exit row (row === rows - 1).
 * Top, left, and right borders are blocked by surrounding walls.
 * Returns null if the car cannot reach the bottom exit.
 */
export function findExitPath(
  state: GameState,
  startRow: number,
  startCol: number,
  precomputedBlocked?: Uint8Array,
): { path: GridPos[]; exitDir: Direction } | null {
  const { rows, cols } = state;
  if (isExitCell(startRow, rows)) {
    return {
      path: [{ row: startRow, col: startCol }],
      exitDir: getExitDirection(),
    };
  }

  const blocked = precomputedBlocked ?? buildBlockedGrid(state);
  const total = rows * cols;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);

  const startIdx = startRow * cols + startCol;
  visited[startIdx] = 1;
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;

  while (head < tail) {
    const curr = queue[head++];
    const r = Math.floor(curr / cols);
    const c = curr % cols;

    for (const { dr, dc } of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = nr * cols + nc;
      if (visited[nIdx] || blocked[nIdx]) continue;

      visited[nIdx] = 1;
      parent[nIdx] = curr;

      if (isExitCell(nr, rows)) {
        const path: GridPos[] = [];
        let trace = nIdx;
        while (trace !== -1) {
          path.push({ row: Math.floor(trace / cols), col: trace % cols });
          trace = parent[trace];
        }
        path.reverse();
        return {
          path,
          exitDir: getExitDirection(),
        };
      }

      queue[tail++] = nIdx;
    }
  }

  return null;
}

/**
 * Fast reachability check: returns a Set of car IDs that currently have a clear path to the bottom exit.
 * Runs a single multi-source BFS starting only from empty cells on the bottom row — O(rows * cols).
 */
export function getMovableCarIds(state: GameState): Set<string> {
  const { rows, cols } = state;
  const blocked = buildBlockedGrid(state);
  const total = rows * cols;
  const reachableEmpty = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Seed BFS ONLY with empty cells on the bottom exit row
  const bottomRow = rows - 1;
  for (let c = 0; c < cols; c++) {
    const idx = bottomRow * cols + c;
    if (!blocked[idx] && !reachableEmpty[idx]) {
      reachableEmpty[idx] = 1;
      queue[tail++] = idx;
    }
  }

  // Flood fill all empty cells connected to the bottom exit
  while (head < tail) {
    const curr = queue[head++];
    const r = Math.floor(curr / cols);
    const c = curr % cols;
    for (const { dr, dc } of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = nr * cols + nc;
      if (!blocked[nIdx] && !reachableEmpty[nIdx]) {
        reachableEmpty[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // A car is movable if it is on the bottom exit row OR adjacent to any reachable empty cell
  const movable = new Set<string>();
  for (const car of state.cars) {
    if (isExitCell(car.row, rows)) {
      movable.add(car.id);
      continue;
    }
    for (const { dr, dc } of DIRS) {
      const nr = car.row + dr;
      const nc = car.col + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (reachableEmpty[nr * cols + nc]) {
        movable.add(car.id);
        break;
      }
    }
  }

  return movable;
}
