import { GameState } from './types.ts';
import { applyMove, countRemainingCars } from './engine.ts';
import { getMovableCarIds } from './pathfinding.ts';

export interface SolveResult {
  solvable: boolean;
  moves: string[];
  minMoves: number;
  statesExplored: number;
  durationMs: number;
  hitLimit: boolean;
}

/**
 * Compact canonical hash for a GameState so equivalent states aren't re-explored.
 */
function hashState(state: GameState): string {
  // Cars sorted by row, col, color
  const carsKey = state.cars
    .map((c) => `${c.row},${c.col},${c.color[0]}`)
    .sort()
    .join(';');

  // Tunnel remaining lengths (queues are fixed suffixes)
  const tunnelsKey = state.tunnels.map((t) => t.queue.length).join(',');

  // Crates hp
  const cratesKey = state.crates.map((cr) => `${cr.row},${cr.col}:${cr.hp}`).join(',');

  // Tray color multiset (order inside tray doesn't affect match-3 rules)
  const trayKey = state.tray
    .map((t) => t.color[0])
    .sort()
    .join('');

  return `${carsKey}|${tunnelsKey}|${cratesKey}|${trayKey}`;
}

interface SearchNode {
  state: GameState;
  path: string[];
  score: number;
}

/**
 * Simple binary min-heap for Best-First Search.
 */
class MinHeap<T> {
  private items: T[] = [];
  private compare: (a: T, b: T) => number;
  constructor(compare: (a: T, b: T) => number) {
    this.compare = compare;
  }

  get size(): number {
    return this.items.length;
  }

  push(item: T): void {
    this.items.push(item);
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.compare(this.items[idx], this.items[parent]) >= 0) break;
      [this.items[idx], this.items[parent]] = [this.items[parent], this.items[idx]];
      idx = parent;
    }
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        let smallest = idx;
        const left = idx * 2 + 1;
        const right = idx * 2 + 2;
        if (left < len && this.compare(this.items[left], this.items[smallest]) < 0) smallest = left;
        if (right < len && this.compare(this.items[right], this.items[smallest]) < 0) smallest = right;
        if (smallest === idx) break;
        [this.items[idx], this.items[smallest]] = [this.items[smallest], this.items[idx]];
        idx = smallest;
      }
    }
    return top;
  }
}

/**
 * Lower score = better state to explore first.
 */
function evaluateState(state: GameState): number {
  const remaining = countRemainingCars(state);
  // Count distinct colors in tray & pairs (2 of same color is much better than 2 singles)
  const trayCounts = new Map<string, number>();
  for (const item of state.tray) {
    trayCounts.set(item.color, (trayCounts.get(item.color) ?? 0) + 1);
  }
  let distinctColors = 0;
  let singles = 0;
  for (const count of trayCounts.values()) {
    distinctColors++;
    if (count === 1) singles++;
  }

  // Strongly prefer fewer remaining cars, shorter tray, fewer distinct colors in tray
  return remaining * 10 + state.tray.length * 4 + distinctColors * 3 + singles * 2;
}

/**
 * Solves a Car Match state using Best-First Search with visited memoization.
 * Note: Every winning solution requires clearing every car once (exact move count = total remaining cars),
 * so any winning path has the exact minimum number of moves!
 */
export function solveLevel(initialState: GameState, maxStates = 50000): SolveResult {
  const startTime = performance.now();

  if (initialState.status === 'won') {
    return {
      solvable: true,
      moves: [],
      minMoves: 0,
      statesExplored: 1,
      durationMs: performance.now() - startTime,
      hitLimit: false,
    };
  }

  if (initialState.status === 'lost') {
    return {
      solvable: false,
      moves: [],
      minMoves: -1,
      statesExplored: 1,
      durationMs: performance.now() - startTime,
      hitLimit: false,
    };
  }

  const visited = new Set<string>();
  const heap = new MinHeap<SearchNode>((a, b) => a.score - b.score);

  const startHash = hashState(initialState);
  visited.add(startHash);
  heap.push({ state: initialState, path: [], score: evaluateState(initialState) });

  let statesExplored = 0;

  while (heap.size > 0 && statesExplored < maxStates) {
    const current = heap.pop()!;
    statesExplored++;

    const movableIds = getMovableCarIds(current.state);
    if (movableIds.size === 0) continue;

    // Count colors currently in tray to prioritize matching moves
    const trayColorCounts = new Map<string, number>();
    for (const item of current.state.tray) {
      trayColorCounts.set(item.color, (trayColorCounts.get(item.color) ?? 0) + 1);
    }

    for (const carId of movableIds) {
      const res = applyMove(current.state, carId);
      if (!res.success) continue;

      const nextState = res.nextState;
      if (nextState.status === 'won') {
        const solution = [...current.path, carId];
        return {
          solvable: true,
          moves: solution,
          minMoves: solution.length,
          statesExplored,
          durationMs: performance.now() - startTime,
          hitLimit: false,
        };
      }

      if (nextState.status === 'lost') continue;

      const h = hashState(nextState);
      if (visited.has(h)) continue;
      visited.add(h);

      let score = evaluateState(nextState);
      // Slight bonus for completing a match or breaking crates
      if (res.matchedColor) score -= 8;
      if (res.crateEvents.length > 0) score -= 2;

      heap.push({
        state: nextState,
        path: [...current.path, carId],
        score,
      });
    }
  }

  return {
    solvable: false,
    moves: [],
    minMoves: -1,
    statesExplored,
    durationMs: performance.now() - startTime,
    hitLimit: statesExplored >= maxStates,
  };
}

/**
 * Estimates level difficulty by running Monte Carlo random playouts.
 * Returns win rate in [0, 1] (lower = harder, requires real planning).
 */
export function estimateRandomWinRate(initialState: GameState, trials = 200): number {
  let wins = 0;
  // Deterministic PRNG (Mulberry32) so reports are reproducible
  let seed = 1337;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < trials; i++) {
    let state = initialState;
    while (state.status === 'playing') {
      const movable = Array.from(getMovableCarIds(state));
      if (movable.length === 0) break;
      const pick = movable[Math.floor(rand() * movable.length)];
      const res = applyMove(state, pick);
      if (!res.success) break;
      state = res.nextState;
    }
    if (state.status === 'won') wins++;
  }

  return wins / trials;
}
