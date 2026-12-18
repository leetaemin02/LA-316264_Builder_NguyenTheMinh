import {
  CarColor,
  CarEntity,
  CrateDamageEvent,
  CrateEntity,
  GameState,
  LevelDefinition,
  MoveResult,
  SpawnedCarEvent,
  TrayItem,
  TunnelEntity,
} from './types.ts';
import { buildBlockedGrid, dirToDelta, findExitPath, getMovableCarIds } from './pathfinding.ts';

export function createInitialState(level: LevelDefinition): GameState {
  let seq = 1;
  const cars: CarEntity[] = level.cars.map((c) => ({
    id: `car_${seq++}`,
    row: c.row,
    col: c.col,
    color: c.color,
    facing: c.facing ?? 'down',
  }));

  const tunnels: TunnelEntity[] = (level.tunnels ?? []).map((t, idx) => ({
    id: `tunnel_${idx + 1}`,
    row: t.row,
    col: t.col,
    dir: t.dir,
    queue: [...t.queue],
  }));

  const crates: CrateEntity[] = (level.crates ?? []).map((cr, idx) => ({
    id: `crate_${idx + 1}`,
    row: cr.row,
    col: cr.col,
    hp: cr.hp,
    maxHp: cr.hp,
    car: {
      color: cr.car.color,
      facing: cr.car.facing ?? 'down',
    },
  }));

  const state: GameState = {
    levelId: level.id,
    rows: level.rows,
    cols: level.cols,
    trayCapacity: level.trayCapacity,
    walls: level.walls.map((w) => ({ ...w })),
    cars,
    tunnels,
    crates,
    tray: [],
    moves: 0,
    status: 'playing',
    nextCarSeq: seq,
  };

  // Spawn any tunnel cars whose exit cell is initially empty
  spawnFromTunnels(state);
  return state;
}

export function cloneState(state: GameState): GameState {
  return {
    levelId: state.levelId,
    rows: state.rows,
    cols: state.cols,
    trayCapacity: state.trayCapacity,
    walls: state.walls.map((w) => ({ ...w })),
    cars: state.cars.map((c) => ({ ...c })),
    tunnels: state.tunnels.map((t) => ({ ...t, queue: [...t.queue] })),
    crates: state.crates.map((cr) => ({ ...cr, car: { ...cr.car } })),
    tray: state.tray.map((item) => ({ ...item })),
    moves: state.moves,
    status: state.status,
    lossReason: state.lossReason,
    nextCarSeq: state.nextCarSeq,
  };
}

function isCellOccupied(state: GameState, row: number, col: number): boolean {
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return true;
  if (state.walls.some((w) => w.row === row && w.col === col)) return true;
  if (state.crates.some((c) => c.hp > 0 && c.row === row && c.col === col)) return true;
  if (state.tunnels.some((t) => t.row === row && t.col === col)) return true;
  if (state.cars.some((c) => c.row === row && c.col === col)) return true;
  return false;
}

function spawnFromTunnels(state: GameState): SpawnedCarEvent[] {
  const events: SpawnedCarEvent[] = [];
  for (const tunnel of state.tunnels) {
    if (tunnel.queue.length === 0) continue;
    const { dr, dc } = dirToDelta(tunnel.dir);
    const outRow = tunnel.row + dr;
    const outCol = tunnel.col + dc;
    if (!isCellOccupied(state, outRow, outCol)) {
      const nextColor = tunnel.queue.shift()!;
      const newCar: CarEntity = {
        id: `car_${state.nextCarSeq++}`,
        row: outRow,
        col: outCol,
        color: nextColor,
        facing: tunnel.dir,
      };
      state.cars.push(newCar);
      events.push({ tunnelId: tunnel.id, car: { ...newCar } });
    }
  }
  return events;
}

/**
 * Insert a car into the reserve tray grouped next to existing cars of the same color.
 * Returns insertion index and any triggered Match-3 info.
 */
function insertIntoTray(
  tray: TrayItem[],
  item: TrayItem,
): {
  insertIndex: number;
  matchedColor?: CarColor;
  matchedIndices?: number[];
} {
  let lastSameColorIdx = -1;
  for (let i = 0; i < tray.length; i++) {
    if (tray[i].color === item.color) {
      lastSameColorIdx = i;
    }
  }

  const insertIndex = lastSameColorIdx >= 0 ? lastSameColorIdx + 1 : tray.length;
  tray.splice(insertIndex, 0, item);

  // Check if there are now 3 cars of this color
  const sameIndices: number[] = [];
  for (let i = 0; i < tray.length; i++) {
    if (tray[i].color === item.color) {
      sameIndices.push(i);
    }
  }

  if (sameIndices.length >= 3) {
    const matchedIndices = sameIndices.slice(0, 3);
    // Remove from back to front so indices stay valid
    for (let i = matchedIndices.length - 1; i >= 0; i--) {
      tray.splice(matchedIndices[i], 1);
    }
    return {
      insertIndex,
      matchedColor: item.color,
      matchedIndices,
    };
  }

  return { insertIndex };
}

export function countRemainingCars(state: GameState): number {
  let count = state.cars.length;
  for (const t of state.tunnels) {
    count += t.queue.length;
  }
  for (const cr of state.crates) {
    if (cr.hp > 0) count += 1;
  }
  return count;
}

export function applyMove(state: GameState, carId: string): MoveResult {
  if (state.status !== 'playing') {
    return { success: false, reason: 'game_over', crateEvents: [], spawnedCars: [], nextState: state };
  }

  const carIndex = state.cars.findIndex((c) => c.id === carId);
  if (carIndex === -1) {
    return { success: false, reason: 'not_found', crateEvents: [], spawnedCars: [], nextState: state };
  }

  const car = state.cars[carIndex];
  const blocked = buildBlockedGrid(state);
  const exitResult = findExitPath(state, car.row, car.col, blocked);
  if (!exitResult) {
    return {
      success: false,
      reason: 'blocked',
      car: { ...car },
      crateEvents: [],
      spawnedCars: [],
      nextState: state,
    };
  }

  const next = cloneState(state);
  next.cars.splice(carIndex, 1);
  next.moves += 1;

  // Damage orthogonally adjacent crates; when broken, reveal the hidden car inside
  const crateEvents: CrateDamageEvent[] = [];
  for (const crate of next.crates) {
    if (crate.hp <= 0) continue;
    const dist = Math.abs(crate.row - car.row) + Math.abs(crate.col - car.col);
    if (dist === 1) {
      crate.hp -= 1;
      const destroyed = crate.hp <= 0;
      let spawnedCar: CarEntity | undefined;
      if (destroyed) {
        spawnedCar = {
          id: `car_${next.nextCarSeq++}`,
          row: crate.row,
          col: crate.col,
          color: crate.car.color,
          facing: crate.car.facing,
        };
        next.cars.push(spawnedCar);
      }
      crateEvents.push({
        crateId: crate.id,
        row: crate.row,
        col: crate.col,
        newHp: crate.hp,
        destroyed,
        spawnedCar: spawnedCar ? { ...spawnedCar } : undefined,
      });
    }
  }
  next.crates = next.crates.filter((cr) => cr.hp > 0);

  // Spawn cars from tunnels if their exit cells became free
  const spawnedCars = spawnFromTunnels(next);

  // Insert car into tray and resolve Match-3
  const trayRes = insertIntoTray(next.tray, { id: car.id, color: car.color });

  // Evaluate win / lose conditions
  const remaining = countRemainingCars(next);
  if (remaining === 0 && next.tray.length === 0) {
    next.status = 'won';
  } else if (next.tray.length >= next.trayCapacity) {
    next.status = 'lost';
    next.lossReason = 'tray_full';
  } else if (remaining > 0 && getMovableCarIds(next).size === 0) {
    next.status = 'lost';
    next.lossReason = 'no_moves';
  }

  return {
    success: true,
    car: { ...car },
    path: exitResult.path,
    exitDir: exitResult.exitDir,
    trayInsertIndex: trayRes.insertIndex,
    matchedColor: trayRes.matchedColor,
    matchedIndices: trayRes.matchedIndices,
    crateEvents,
    spawnedCars,
    nextState: next,
  };
}

export interface LevelValidationResult {
  valid: boolean;
  errors: string[];
  totalCars: number;
  colorCounts: Record<string, number>;
}

/**
 * Validates static structural constraints of a LevelDefinition JSON.
 */
export function validateLevelDefinition(level: LevelDefinition): LevelValidationResult {
  const errors: string[] = [];
  const occupied = new Set<string>();
  const key = (r: number, c: number) => `${r},${c}`;
  const inBounds = (r: number, c: number) => r >= 0 && r < level.rows && c >= 0 && c < level.cols;

  if (level.rows < 3 || level.cols < 3) {
    errors.push(`Grid size ${level.rows}x${level.cols} is too small (minimum 3x3).`);
  }
  if (level.trayCapacity < 3) {
    errors.push(`trayCapacity (${level.trayCapacity}) must be at least 3.`);
  }

  for (const w of level.walls) {
    if (!inBounds(w.row, w.col)) errors.push(`Wall at (${w.row},${w.col}) is out of bounds.`);
    const k = key(w.row, w.col);
    if (occupied.has(k)) errors.push(`Duplicate object at (${w.row},${w.col}).`);
    occupied.add(k);
  }

  for (const cr of level.crates ?? []) {
    if (!inBounds(cr.row, cr.col)) errors.push(`Crate at (${cr.row},${cr.col}) is out of bounds.`);
    if (cr.hp < 1) errors.push(`Crate at (${cr.row},${cr.col}) must have hp >= 1.`);
    if (!cr.car || !cr.car.color) {
      errors.push(`Crate at (${cr.row},${cr.col}) is missing a hidden car definition.`);
    }
    const k = key(cr.row, cr.col);
    if (occupied.has(k)) errors.push(`Duplicate object at (${cr.row},${cr.col}).`);
    occupied.add(k);
  }

  for (const t of level.tunnels ?? []) {
    if (!inBounds(t.row, t.col)) errors.push(`Tunnel at (${t.row},${t.col}) is out of bounds.`);
    const { dr, dc } = dirToDelta(t.dir);
    if (!inBounds(t.row + dr, t.col + dc)) {
      errors.push(`Tunnel at (${t.row},${t.col}) points out of bounds (${t.dir}).`);
    }
    const k = key(t.row, t.col);
    if (occupied.has(k)) errors.push(`Duplicate object at (${t.row},${t.col}).`);
    occupied.add(k);
  }

  const colorCounts: Record<string, number> = {};
  for (const car of level.cars) {
    if (!inBounds(car.row, car.col)) errors.push(`Car at (${car.row},${car.col}) is out of bounds.`);
    const k = key(car.row, car.col);
    if (occupied.has(k)) errors.push(`Duplicate object at (${car.row},${car.col}).`);
    occupied.add(k);
    colorCounts[car.color] = (colorCounts[car.color] ?? 0) + 1;
  }

  for (const t of level.tunnels ?? []) {
    for (const color of t.queue) {
      colorCounts[color] = (colorCounts[color] ?? 0) + 1;
    }
  }

  for (const cr of level.crates ?? []) {
    if (cr.car?.color) {
      colorCounts[cr.car.color] = (colorCounts[cr.car.color] ?? 0) + 1;
    }
  }

  let totalCars = 0;
  for (const [color, count] of Object.entries(colorCounts)) {
    totalCars += count;
    if (count % 3 !== 0) {
      errors.push(`Color "${color}" has ${count} cars (must be a multiple of 3).`);
    }
  }

  if (totalCars === 0) {
    errors.push('Level has no cars.');
  }

  return {
    valid: errors.length === 0,
    errors,
    totalCars,
    colorCounts,
  };
}
