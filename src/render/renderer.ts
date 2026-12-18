import { CarColor, Direction, GameState, GridPos } from '../core/types.ts';
import { getMovableCarIds } from '../core/pathfinding.ts';
import { AnimationManager, Point } from './animations.ts';
import { CAR_PALETTE } from './palette.ts';

export interface BoardLayout {
  width: number;
  height: number;
  cellSize: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  wallPad: number;
  roadPad: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  slotSize: number;
  slotGap: number;
}

function dirToAngle(dir: Direction): number {
  switch (dir) {
    case 'right':
      return 0;
    case 'down':
      return Math.PI / 2;
    case 'left':
      return Math.PI;
    case 'up':
      return -Math.PI / 2;
  }
}

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  public layout: BoardLayout;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    this.ctx = ctx;
    this.layout = this.computeLayout(400, 560, 5, 5, 7);
  }

  public computeLayout(
    cssWidth: number,
    cssHeight: number,
    rows: number,
    cols: number,
    trayCapacity: number,
  ): BoardLayout {
    const padX = 18;
    const padTop = 16;
    const padBottom = 14;
    const trayReserveH = Math.min(86, Math.max(66, cssHeight * 0.16));
    const gapBetween = 18;

    const availW = Math.max(200, cssWidth - padX * 2);
    const availBoardH = Math.max(200, cssHeight - padTop - padBottom - trayReserveH - gapBetween);

    // Reserve room for walls on top/left/right and the single exit road at the bottom
    const cellSize = Math.floor(Math.min(availW / (cols + 0.65), availBoardH / (rows + 0.95), 74));
    const wallPad = Math.max(12, Math.floor(cellSize * 0.24));
    const roadPad = Math.max(24, Math.floor(cellSize * 0.48));
    const gridW = cellSize * cols;
    const gridH = cellSize * rows;

    const totalBoardH = wallPad + gridH + roadPad;
    const totalContentH = totalBoardH + gapBetween + trayReserveH;
    const startY = Math.max(padTop, Math.floor((cssHeight - totalContentH) / 2));

    const gridX = Math.floor((cssWidth - gridW) / 2);
    const gridY = startY + wallPad;

    const slotGap = 6;
    const maxTrayW = Math.min(cssWidth - 20, Math.max(gridW + wallPad * 2, 340));
    const slotSize = Math.min(
      52,
      Math.floor((maxTrayW - 20 - slotGap * (trayCapacity - 1)) / trayCapacity),
    );
    const trayW = slotSize * trayCapacity + slotGap * (trayCapacity - 1) + 20;
    const trayH = slotSize + 20;
    const trayX = Math.floor((cssWidth - trayW) / 2);
    const trayY = gridY + gridH + roadPad + gapBetween;

    return {
      width: cssWidth,
      height: cssHeight,
      cellSize,
      gridX,
      gridY,
      gridW,
      gridH,
      wallPad,
      roadPad,
      trayX,
      trayY,
      trayW,
      trayH,
      slotSize,
      slotGap,
    };
  }

  public resize(rows: number, cols: number, trayCapacity: number): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const cssWidth = Math.max(300, Math.floor(rect?.width ?? 420));
    const cssHeight = Math.max(400, Math.floor(rect?.height ?? 560));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(cssWidth * dpr);
    this.canvas.height = Math.floor(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layout = this.computeLayout(cssWidth, cssHeight, rows, cols, trayCapacity);
  }

  public cellCenter(row: number, col: number): Point {
    return {
      x: this.layout.gridX + (col + 0.5) * this.layout.cellSize,
      y: this.layout.gridY + (row + 0.5) * this.layout.cellSize,
    };
  }

  public traySlotCenter(index: number): Point {
    const { trayX, trayY, slotSize, slotGap } = this.layout;
    return {
      x: trayX + 10 + index * (slotSize + slotGap) + slotSize / 2,
      y: trayY + 10 + slotSize / 2,
    };
  }

  public hitTestCell(x: number, y: number, rows: number, cols: number): GridPos | null {
    const { gridX, gridY, cellSize } = this.layout;
    const col = Math.floor((x - gridX) / cellSize);
    const row = Math.floor((y - gridY) / cellSize);
    if (row >= 0 && row < rows && col >= 0 && col < cols) {
      return { row, col };
    }
    return null;
  }

  public render(
    state: GameState,
    anims: AnimationManager,
    hoveredCarId: string | null,
    hintCarId: string | null,
    timeSec: number,
  ): void {
    const ctx = this.ctx;
    const { width, height } = this.layout;

    ctx.clearRect(0, 0, width, height);

    this.drawBoard(state);
    this.drawWalls(state);
    this.drawCrates(state);
    this.drawTunnels(state);

    const movableIds = getMovableCarIds(state);
    for (const car of state.cars) {
      const spawnPos = anims.getSpawnPos(car.id);
      const center = spawnPos ?? this.cellCenter(car.row, car.col);
      const shakeX = anims.getShakeOffset(car.id);
      const isMovable = movableIds.has(car.id);
      const isHovered = hoveredCarId === car.id && isMovable;
      const isHint = hintCarId === car.id;

      this.drawCar(
        center.x + shakeX,
        center.y - (isHovered ? 3 : 0),
        this.layout.cellSize * 0.82,
        car.color,
        dirToAngle(car.facing),
        isMovable,
        isHovered,
        isHint,
        timeSec,
      );
    }

    // Reserve tray
    this.drawTray(state, anims, timeSec);

    // Flying cars on top of everything
    for (const moving of anims.movingCars) {
      const sample = anims.sampleMovingCar(moving);
      this.drawCar(
        sample.x,
        sample.y,
        this.layout.cellSize * 0.82 * sample.scale,
        moving.color,
        sample.angle,
        true,
        false,
        false,
        timeSec,
      );
    }

    // Particles
    for (const p of anims.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating texts
    for (const ft of anims.floatingTexts) {
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawBoard(state: GameState): void {
    const ctx = this.ctx;
    const { gridX, gridY, gridW, gridH, wallPad, roadPad, cellSize } = this.layout;

    ctx.save();

    // Bottom exit road (the ONLY exit from the parking grid)
    const roadX = gridX - wallPad;
    const roadY = gridY + gridH - 4;
    const roadW = gridW + wallPad * 2;
    const roadH = roadPad + 4;
    this.roundRect(roadX, roadY, roadW, roadH, 14);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Dashed lane line on the bottom exit road
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gridX + 6, gridY + gridH + roadPad * 0.54);
    ctx.lineTo(gridX + gridW - 6, gridY + gridH + roadPad * 0.54);
    ctx.stroke();
    ctx.setLineDash([]);

    // Exit chevrons along bottom open edge so players immediately see the only exit
    ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.font = `bold ${Math.max(10, Math.floor(roadPad * 0.42))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const arrowY = gridY + gridH + roadPad * 0.52;
    for (let c = 0; c < state.cols; c++) {
      const isBlockedByWall = state.walls.some((w) => w.row === state.rows - 1 && w.col === c);
      if (!isBlockedByWall) {
        const ax = gridX + (c + 0.5) * cellSize;
        ctx.fillText('▼', ax, arrowY);
      }
    }

    // Outer solid enclosing wall on TOP, LEFT, and RIGHT (U-shaped barrier)
    this.roundRect(
      gridX - wallPad,
      gridY - wallPad,
      gridW + wallPad * 2,
      gridH + wallPad + 2,
      14,
    );
    ctx.fillStyle = '#475569';
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle yellow/dark hazard trim along top wall to reinforce "no exit here"
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gridX - wallPad + 10, gridY - wallPad / 2);
    ctx.lineTo(gridX + gridW + wallPad - 10, gridY - wallPad / 2);
    ctx.stroke();

    // Inner parking lot surface (open at the bottom edge)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(gridX - 2, gridY - 2, gridW + 4, gridH + 5);

    // Individual parking bays
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cx = gridX + c * cellSize;
        const cy = gridY + r * cellSize;
        this.roundRect(cx + 3, cy + 3, cellSize - 6, cellSize - 6, 7);
        ctx.fillStyle = (r + c) % 2 === 0 ? '#273449' : '#233044';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawWalls(state: GameState): void {
    const ctx = this.ctx;
    const { gridX, gridY, cellSize } = this.layout;

    for (const w of state.walls) {
      const x = gridX + w.col * cellSize + 4;
      const y = gridY + w.row * cellSize + 4;
      const size = cellSize - 8;

      ctx.save();
      this.roundRect(x, y, size, size, 8);
      ctx.fillStyle = '#475569';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Diagonal hazard stripes
      ctx.beginPath();
      ctx.moveTo(x + 8, y + size - 8);
      ctx.lineTo(x + size - 8, y + 8);
      ctx.moveTo(x + 8, y + size * 0.5);
      ctx.lineTo(x + size * 0.5, y + 8);
      ctx.moveTo(x + size * 0.5, y + size - 8);
      ctx.lineTo(x + size - 8, y + size * 0.5);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawCrates(state: GameState): void {
    const ctx = this.ctx;
    const { gridX, gridY, cellSize } = this.layout;

    for (const cr of state.crates) {
      if (cr.hp <= 0) continue;
      const x = gridX + cr.col * cellSize + 4;
      const y = gridY + cr.row * cellSize + 4;
      const size = cellSize - 8;

      ctx.save();
      // Wooden crate body
      this.roundRect(x, y, size, size, 8);
      ctx.fillStyle = '#b45309';
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner plank cross
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 6, y + 6, size - 12, size - 12);
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 6);
      ctx.lineTo(x + size - 6, y + size - 6);
      ctx.stroke();

      // HP badge
      const cx = x + size / 2;
      const cy = y + size / 2;
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(10, size * 0.24), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#78350f';
      ctx.font = `bold ${Math.max(12, Math.floor(size * 0.34))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(cr.hp), cx, cy + 0.5);
      ctx.restore();
    }
  }

  private drawTunnels(state: GameState): void {
    const ctx = this.ctx;
    const { gridX, gridY, cellSize } = this.layout;

    for (const t of state.tunnels) {
      const cx = gridX + (t.col + 0.5) * cellSize;
      const cy = gridY + (t.row + 0.5) * cellSize;
      const size = cellSize - 8;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dirToAngle(t.dir));

      // Tunnel housing
      this.roundRect(-size / 2, -size / 2, size, size, 9);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Open front archway on the right (+X in local rotated coords)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(size * 0.12, -size * 0.34, size * 0.38, size * 0.68);

      // Exit chevron arrow
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(size * 0.18, -size * 0.18);
      ctx.lineTo(size * 0.36, 0);
      ctx.lineTo(size * 0.18, size * 0.18);
      ctx.stroke();

      ctx.restore();

      // Remaining count badge (unrotated text so it's always upright)
      ctx.save();
      ctx.fillStyle = t.queue.length > 0 ? '#f8fafc' : '#64748b';
      ctx.font = `bold ${Math.max(11, Math.floor(size * 0.32))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(t.queue.length), cx, cy);
      ctx.restore();
    }
  }

  private drawCar(
    cx: number,
    cy: number,
    size: number,
    color: CarColor,
    angleRad: number,
    isMovable: boolean,
    isHovered: boolean,
    isHint: boolean,
    timeSec: number,
  ): void {
    const ctx = this.ctx;
    const style = CAR_PALETTE[color];
    const carLen = size * 0.92;
    const carWid = size * 0.72;

    ctx.save();
    ctx.translate(cx, cy);

    // Hint pulsing ring
    if (isHint) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3 + pulse * 2;
      ctx.beginPath();
      ctx.arc(0, 0, size * (0.56 + pulse * 0.08), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(angleRad);

    // Dim blocked cars slightly for instant visual readability
    if (!isMovable) {
      ctx.globalAlpha = 0.72;
    }

    // Drop shadow
    ctx.fillStyle = isMovable ? 'rgba(0, 0, 0, 0.38)' : 'rgba(0, 0, 0, 0.2)';
    this.roundRect(-carLen / 2 + 2, -carWid / 2 + 4, carLen, carWid, 9);
    ctx.fill();

    // Wheels
    ctx.fillStyle = '#0f172a';
    const wheelW = carLen * 0.22;
    const wheelH = 4;
    ctx.fillRect(-carLen * 0.34, -carWid / 2 - 2, wheelW, wheelH);
    ctx.fillRect(carLen * 0.14, -carWid / 2 - 2, wheelW, wheelH);
    ctx.fillRect(-carLen * 0.34, carWid / 2 - 2, wheelW, wheelH);
    ctx.fillRect(carLen * 0.14, carWid / 2 - 2, wheelW, wheelH);

    // Car body
    this.roundRect(-carLen / 2, -carWid / 2, carLen, carWid, 9);
    ctx.fillStyle = style.body;
    ctx.fill();
    ctx.strokeStyle = isHovered ? '#ffffff' : isMovable ? style.light : style.dark;
    ctx.lineWidth = isHovered ? 2.5 : 1.5;
    ctx.stroke();

    // Windshield (front = +X)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    this.roundRect(carLen * 0.06, -carWid * 0.36, carLen * 0.22, carWid * 0.72, 4);
    ctx.fill();

    // Roof
    this.roundRect(-carLen * 0.26, -carWid * 0.34, carLen * 0.34, carWid * 0.68, 5);
    ctx.fillStyle = style.roof;
    ctx.fill();

    // Headlights (front = +X)
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(carLen / 2 - 4, -carWid * 0.32, 3.5, carWid * 0.18);
    ctx.fillRect(carLen / 2 - 4, carWid * 0.14, 3.5, carWid * 0.18);

    ctx.restore();

    // Colorblind-friendly roof symbol (always upright)
    ctx.save();
    if (!isMovable) ctx.globalAlpha = 0.72;
    ctx.fillStyle = style.dark;
    ctx.font = `bold ${Math.max(10, Math.floor(size * 0.25))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(style.symbol, cx, cy + 0.5);
    ctx.restore();
  }

  private drawTray(state: GameState, anims: AnimationManager, timeSec: number): void {
    const ctx = this.ctx;
    const { trayX, trayY, trayW, trayH, slotSize, slotGap } = this.layout;
    const danger = state.tray.length >= state.trayCapacity - 1;

    ctx.save();
    this.roundRect(trayX, trayY, trayW, trayH, 14);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    if (danger) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
    }
    ctx.stroke();

    // Draw slots
    const flyingIds = new Set(anims.movingCars.map((m) => m.carId));
    for (let i = 0; i < state.trayCapacity; i++) {
      const sx = trayX + 10 + i * (slotSize + slotGap);
      const sy = trayY + 10;
      this.roundRect(sx, sy, slotSize, slotSize, 9);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const item = state.tray[i];
      if (item && !flyingIds.has(item.id)) {
        this.drawCar(
          sx + slotSize / 2,
          sy + slotSize / 2,
          slotSize * 0.84,
          item.color,
          -Math.PI / 2,
          true,
          false,
          false,
          timeSec,
        );
      }
    }
    ctx.restore();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
