export type CarColor =
  | 'red'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'purple'
  | 'orange'
  | 'cyan'
  | 'pink';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface GridPos {
  row: number;
  col: number;
}

export interface CarDef {
  row: number;
  col: number;
  color: CarColor;
  facing?: Direction;
}

export interface TunnelDef {
  row: number;
  col: number;
  dir: Direction;
  queue: CarColor[];
}

export interface CrateCarDef {
  color: CarColor;
  facing?: Direction;
}

export interface CrateDef {
  row: number;
  col: number;
  hp: number;
  car: CrateCarDef;
}

export interface LevelDefinition {
  id: string;
  name: string;
  subtitle: string;
  mechanicHint: string;
  rows: number;
  cols: number;
  trayCapacity: number;
  walls: GridPos[];
  crates?: CrateDef[];
  tunnels?: TunnelDef[];
  cars: CarDef[];
}

export interface LevelManifestEntry {
  id: string;
  file: string;
  name: string;
}

export interface CarEntity {
  id: string;
  row: number;
  col: number;
  color: CarColor;
  facing: Direction;
}

export interface TunnelEntity {
  id: string;
  row: number;
  col: number;
  dir: Direction;
  queue: CarColor[];
}

export interface CrateEntity {
  id: string;
  row: number;
  col: number;
  hp: number;
  maxHp: number;
  car: {
    color: CarColor;
    facing: Direction;
  };
}

export interface TrayItem {
  id: string;
  color: CarColor;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface GameState {
  levelId: string;
  rows: number;
  cols: number;
  trayCapacity: number;
  walls: GridPos[];
  cars: CarEntity[];
  tunnels: TunnelEntity[];
  crates: CrateEntity[];
  tray: TrayItem[];
  moves: number;
  status: GameStatus;
  lossReason?: 'tray_full' | 'no_moves';
  nextCarSeq: number;
}

export interface SpawnedCarEvent {
  tunnelId: string;
  car: CarEntity;
}

export interface CrateDamageEvent {
  crateId: string;
  row: number;
  col: number;
  newHp: number;
  destroyed: boolean;
  spawnedCar?: CarEntity;
}

export interface MoveResult {
  success: boolean;
  reason?: 'not_found' | 'blocked' | 'game_over';
  car?: CarEntity;
  path?: GridPos[];
  exitDir?: Direction;
  trayInsertIndex?: number;
  matchedColor?: CarColor;
  matchedIndices?: number[];
  crateEvents: CrateDamageEvent[];
  spawnedCars: SpawnedCarEvent[];
  nextState: GameState;
}
