import { GameState, LevelDefinition, LevelManifestEntry } from '../core/types.ts';
import { applyMove, cloneState, countRemainingCars, createInitialState } from '../core/engine.ts';
import { dirToDelta, getMovableCarIds } from '../core/pathfinding.ts';
import { solveLevel } from '../core/solver.ts';
import { sound } from '../audio/sound.ts';
import { AnimationManager, Point } from '../render/animations.ts';
import { CAR_PALETTE } from '../render/palette.ts';
import { GameRenderer } from '../render/renderer.ts';

export class GameController {
  private canvas: HTMLCanvasElement;
  private renderer: GameRenderer;
  private anims = new AnimationManager();

  private manifest: LevelManifestEntry[] = [];
  private currentLevelIdx = 0;
  private currentLevelDef: LevelDefinition | null = null;
  private state: GameState | null = null;
  private history: GameState[] = [];

  private hoveredCarId: string | null = null;
  private hintCarId: string | null = null;
  private lastTime = 0;
  private elapsedSec = 0;
  private overlayShownForMove = -1;

  // DOM Elements
  private elTitle = document.getElementById('level-title')!;
  private elSubtitle = document.getElementById('level-subtitle')!;
  private elBanner = document.getElementById('mechanic-banner')!;
  private elStatCars = document.getElementById('stat-cars')!;
  private elStatMoves = document.getElementById('stat-moves')!;
  private elBtnPrev = document.getElementById('btn-prev') as HTMLButtonElement;
  private elBtnNext = document.getElementById('btn-next') as HTMLButtonElement;
  private elBtnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
  private elBtnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
  private elBtnHint = document.getElementById('btn-hint') as HTMLButtonElement;
  private elBtnSound = document.getElementById('btn-sound') as HTMLButtonElement;
  private elSoundIcon = document.getElementById('sound-icon')!;

  private elOverlay = document.getElementById('overlay')!;
  private elOverlayIcon = document.getElementById('overlay-icon')!;
  private elOverlayTitle = document.getElementById('overlay-title')!;
  private elOverlayDesc = document.getElementById('overlay-desc')!;
  private elOverlayPrimary = document.getElementById('overlay-primary') as HTMLButtonElement;
  private elOverlaySecondary = document.getElementById('overlay-secondary') as HTMLButtonElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new GameRenderer(canvas);
    this.bindEvents();
  }

  public async init(): Promise<void> {
    const res = await fetch('./levels/index.json');
    if (!res.ok) throw new Error('Không thể tải danh sách màn chơi (levels/index.json)');
    this.manifest = (await res.json()) as LevelManifestEntry[];

    await this.loadLevel(0);
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      if (this.state) {
        this.renderer.resize(this.state.rows, this.state.cols, this.state.trayCapacity);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    this.canvas.addEventListener('pointerleave', () => {
      this.hoveredCarId = null;
      this.canvas.style.cursor = 'default';
    });
    this.canvas.addEventListener('pointerdown', (e) => this.handlePointerDown(e));

    this.elBtnPrev.addEventListener('click', () => {
      if (this.currentLevelIdx > 0) this.loadLevel(this.currentLevelIdx - 1);
    });
    this.elBtnNext.addEventListener('click', () => {
      if (this.currentLevelIdx < this.manifest.length - 1) this.loadLevel(this.currentLevelIdx + 1);
    });
    this.elBtnUndo.addEventListener('click', () => this.undo());
    this.elBtnRestart.addEventListener('click', () => this.restart());
    this.elBtnHint.addEventListener('click', () => this.requestHint());
    this.elBtnSound.addEventListener('click', () => {
      const enabled = sound.toggle();
      this.elSoundIcon.textContent = enabled ? '🔊' : '🔇';
    });

    this.elOverlaySecondary.addEventListener('click', () => this.restart());
    this.elOverlayPrimary.addEventListener('click', () => {
      if (this.state?.status === 'won' && this.currentLevelIdx < this.manifest.length - 1) {
        this.loadLevel(this.currentLevelIdx + 1);
      } else {
        this.restart();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'z' || e.key === 'Z') this.undo();
      if (e.key === 'r' || e.key === 'R') this.restart();
      if (e.key === 'h' || e.key === 'H') this.requestHint();
    });
  }

  public async loadLevel(index: number): Promise<void> {
    this.currentLevelIdx = Math.max(0, Math.min(index, this.manifest.length - 1));
    const entry = this.manifest[this.currentLevelIdx];
    const res = await fetch(`./levels/${entry.file}`);
    if (!res.ok) throw new Error(`Không thể tải màn chơi ${entry.file}`);
    this.currentLevelDef = (await res.json()) as LevelDefinition;
    this.restart();
  }

  public restart(): void {
    if (!this.currentLevelDef) return;
    this.state = createInitialState(this.currentLevelDef);
    this.history = [];
    this.anims.clear();
    this.hintCarId = null;
    this.hoveredCarId = null;
    this.overlayShownForMove = -1;
    this.hideOverlay();

    this.renderer.resize(this.state.rows, this.state.cols, this.state.trayCapacity);
    this.elTitle.textContent = this.currentLevelDef.name;
    this.elSubtitle.textContent = this.currentLevelDef.subtitle;
    this.elBanner.textContent = this.currentLevelDef.mechanicHint;
    this.elBanner.classList.remove('warning');
    this.updateHud();
  }

  public undo(): void {
    if (this.history.length === 0) return;
    this.state = this.history.pop()!;
    this.anims.clear();
    this.hintCarId = null;
    this.overlayShownForMove = -1;
    this.hideOverlay();
    if (this.currentLevelDef) {
      this.elBanner.textContent = this.currentLevelDef.mechanicHint;
      this.elBanner.classList.remove('warning');
    }
    this.updateHud();
  }

  public requestHint(): void {
    if (!this.state || this.state.status !== 'playing') return;
    const res = solveLevel(this.state, 35000);
    if (res.solvable && res.moves.length > 0) {
      this.hintCarId = res.moves[0];
      this.elBanner.textContent = `💡 Gợi ý: Chạm vào chiếc xe đang phát sáng (còn tối thiểu ${res.minMoves} bước để thắng).`;
      this.elBanner.classList.remove('warning');
      sound.playTap();
    } else {
      this.hintCarId = null;
      this.elBanner.textContent = '⚠️ Trạng thái hiện tại không thể giải tiếp — hãy bấm Hoàn tác (Z) hoặc Chơi lại!';
      this.elBanner.classList.add('warning');
      sound.playBlocked();
    }
  }

  private getCanvasPoint(e: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.state || this.state.status !== 'playing') {
      this.hoveredCarId = null;
      this.canvas.style.cursor = 'default';
      return;
    }
    const pt = this.getCanvasPoint(e);
    const cell = this.renderer.hitTestCell(pt.x, pt.y, this.state.rows, this.state.cols);
    if (!cell) {
      this.hoveredCarId = null;
      this.canvas.style.cursor = 'default';
      return;
    }
    const car = this.state.cars.find((c) => c.row === cell.row && c.col === cell.col);
    this.hoveredCarId = car ? car.id : null;
    if (car && getMovableCarIds(this.state).has(car.id)) {
      this.canvas.style.cursor = 'pointer';
    } else {
      this.canvas.style.cursor = 'default';
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.state || this.state.status !== 'playing') return;
    const pt = this.getCanvasPoint(e);
    const cell = this.renderer.hitTestCell(pt.x, pt.y, this.state.rows, this.state.cols);
    if (!cell) return;

    const car = this.state.cars.find((c) => c.row === cell.row && c.col === cell.col);
    if (!car) return;

    const prevState = cloneState(this.state);
    const result = applyMove(this.state, car.id);

    if (!result.success) {
      if (result.reason === 'blocked') {
        this.anims.addShake(car.id);
        sound.playBlocked();
      }
      return;
    }

    // Commit move
    this.history.push(prevState);
    this.state = result.nextState;
    this.hintCarId = null;
    sound.playTap();

    // Build smooth waypoints: grid BFS path -> outer road -> target tray slot
    const waypoints: Point[] = [];
    if (result.path && result.exitDir) {
      for (const step of result.path) {
        waypoints.push(this.renderer.cellCenter(step.row, step.col));
      }
      const lastStep = result.path[result.path.length - 1];
      const lastCenter = this.renderer.cellCenter(lastStep.row, lastStep.col);
      const { dr, dc } = dirToDelta(result.exitDir);
      const roadOffset = this.renderer.layout.cellSize * 0.5 + this.renderer.layout.roadPad * 0.55;
      waypoints.push({
        x: lastCenter.x + dc * roadOffset,
        y: lastCenter.y + dr * roadOffset,
      });
    }

    const targetSlotIdx = Math.min(
      Math.max(0, result.trayInsertIndex ?? 0),
      this.state.trayCapacity - 1,
    );
    const slotCenter = this.renderer.traySlotCenter(targetSlotIdx);
    waypoints.push(slotCenter);

    // Trigger crate damage particles & revealed car effect
    for (const crEv of result.crateEvents) {
      const pos = this.renderer.cellCenter(crEv.row, crEv.col);
      this.anims.burstParticles(pos.x, pos.y, '#fbbf24', crEv.destroyed ? 18 : 8);
      if (crEv.destroyed && crEv.spawnedCar) {
        const revealedStyle = CAR_PALETTE[crEv.spawnedCar.color];
        this.anims.burstParticles(pos.x, pos.y, revealedStyle.body, 12);
        this.anims.addFloatingText(pos.x, pos.y - 10, `Mở thùng!`, revealedStyle.light);
      } else if (crEv.destroyed) {
        this.anims.addFloatingText(pos.x, pos.y - 8, 'Vỡ thùng!', '#fde047');
      }
      sound.playCrateHit();
    }

    // Trigger tunnel spawn slide-in animation
    for (const sp of result.spawnedCars) {
      const tunnel = this.state.tunnels.find((t) => t.id === sp.tunnelId);
      if (tunnel) {
        const from = this.renderer.cellCenter(tunnel.row, tunnel.col);
        const to = this.renderer.cellCenter(sp.car.row, sp.car.col);
        this.anims.addSpawn(sp.car.id, from, to, tunnel.dir);
      }
    }

    const matchedColor = result.matchedColor;
    const duration = Math.min(0.46, 0.24 + waypoints.length * 0.032);
    this.anims.addMovingCar(car.id, car.color, waypoints, duration, () => {
      if (matchedColor) {
        const style = CAR_PALETTE[matchedColor];
        this.anims.burstParticles(slotCenter.x, slotCenter.y, style.body, 22);
        this.anims.addFloatingText(slotCenter.x, slotCenter.y - 18, 'MATCH ×3!', style.light);
        sound.playMatch();
      }
      this.checkAndShowEndOverlay();
    });

    this.updateHud();
  }

  private checkAndShowEndOverlay(): void {
    if (!this.state) return;
    if (this.state.status === 'playing') return;
    if (this.anims.movingCars.length > 0) return;
    if (this.overlayShownForMove === this.state.moves) return;

    this.overlayShownForMove = this.state.moves;

    if (this.state.status === 'won') {
      sound.playWin();
      const isLast = this.currentLevelIdx >= this.manifest.length - 1;
      this.elOverlayIcon.textContent = isLast ? '🎉' : '🏆';
      this.elOverlayTitle.textContent = isLast ? 'Chinh phục cả 5 màn!' : 'Hoàn thành màn chơi!';
      this.elOverlayDesc.textContent = `Bạn đã dọn sạch bãi đỗ trong ${this.state.moves} bước.`;
      this.elOverlayPrimary.textContent = isLast ? 'Chơi lại từ Màn 1' : 'Màn tiếp theo ▶';
      if (isLast) {
        this.elOverlayPrimary.onclick = () => this.loadLevel(0);
      } else {
        this.elOverlayPrimary.onclick = () => this.loadLevel(this.currentLevelIdx + 1);
      }
      this.elOverlaySecondary.textContent = 'Chơi lại màn này';
      this.elOverlay.classList.remove('hidden');
    } else if (this.state.status === 'lost') {
      sound.playLose();
      this.elOverlayIcon.textContent = '🚧';
      this.elOverlayTitle.textContent = 'Kẹt xe rồi!';
      this.elOverlayDesc.textContent =
        this.state.lossReason === 'tray_full'
          ? 'Khay chờ 7 ô đã đầy mà không có bộ 3 nào khớp màu.'
          : 'Không còn chiếc xe nào có đường thoát ra ngoài.';
      this.elOverlayPrimary.textContent = 'Chơi lại ngay';
      this.elOverlayPrimary.onclick = () => this.restart();
      this.elOverlaySecondary.textContent = '↩ Hoàn tác 1 bước';
      this.elOverlaySecondary.onclick = () => this.undo();
      this.elOverlay.classList.remove('hidden');
    }
  }

  private hideOverlay(): void {
    this.elOverlay.classList.add('hidden');
  }

  private updateHud(): void {
    if (!this.state) return;
    const remaining = countRemainingCars(this.state);
    this.elStatCars.textContent = `Xe còn: ${remaining}`;
    this.elStatMoves.textContent = `Bước: ${this.state.moves}`;
    this.elBtnPrev.disabled = this.currentLevelIdx <= 0;
    this.elBtnNext.disabled = this.currentLevelIdx >= this.manifest.length - 1;
    this.elBtnUndo.disabled = this.history.length === 0;
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsedSec += dt;

    this.anims.update(dt);
    if (this.state) {
      this.renderer.render(
        this.state,
        this.anims,
        this.hoveredCarId,
        this.hintCarId,
        this.elapsedSec,
      );
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}
