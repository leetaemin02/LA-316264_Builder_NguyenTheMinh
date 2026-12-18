import { CarColor, Direction } from '../core/types.ts';

export interface Point {
  x: number;
  y: number;
}

export interface MovingCarAnim {
  carId: string;
  color: CarColor;
  waypoints: Point[];
  segmentLengths: number[];
  totalLength: number;
  elapsed: number;
  duration: number;
  angle: number;
  onComplete?: () => void;
}

export interface ShakeAnim {
  carId: string;
  elapsed: number;
  duration: number;
}

export interface SpawnAnim {
  carId: string;
  from: Point;
  to: Point;
  dir: Direction;
  elapsed: number;
  duration: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export class AnimationManager {
  public movingCars: MovingCarAnim[] = [];
  public shakes: ShakeAnim[] = [];
  public spawns: SpawnAnim[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];

  public clear(): void {
    this.movingCars = [];
    this.shakes = [];
    this.spawns = [];
    this.particles = [];
    this.floatingTexts = [];
  }

  public addMovingCar(
    carId: string,
    color: CarColor,
    waypoints: Point[],
    duration = 0.42,
    onComplete?: () => void,
  ): void {
    const segmentLengths: number[] = [];
    let totalLength = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const dx = waypoints[i + 1].x - waypoints[i].x;
      const dy = waypoints[i + 1].y - waypoints[i].y;
      const len = Math.hypot(dx, dy);
      segmentLengths.push(len);
      totalLength += len;
    }

    const initialAngle =
      waypoints.length >= 2
        ? Math.atan2(waypoints[1].y - waypoints[0].y, waypoints[1].x - waypoints[0].x)
        : 0;

    this.movingCars.push({
      carId,
      color,
      waypoints,
      segmentLengths,
      totalLength: Math.max(totalLength, 1),
      elapsed: 0,
      duration,
      angle: initialAngle,
      onComplete,
    });
  }

  public addShake(carId: string): void {
    this.shakes = this.shakes.filter((s) => s.carId !== carId);
    this.shakes.push({ carId, elapsed: 0, duration: 0.32 });
  }

  public addSpawn(carId: string, from: Point, to: Point, dir: Direction): void {
    this.spawns.push({ carId, from, to, dir, elapsed: 0, duration: 0.24 });
  }

  public burstParticles(x: number, y: number, color: string, count = 18): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 70 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: 3 + Math.random() * 4.5,
        color,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  public addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 0.75,
    });
  }

  public update(dt: number): void {
    // Moving cars
    const stillMoving: MovingCarAnim[] = [];
    for (const anim of this.movingCars) {
      anim.elapsed += dt;
      if (anim.elapsed >= anim.duration) {
        anim.onComplete?.();
      } else {
        stillMoving.push(anim);
      }
    }
    this.movingCars = stillMoving;

    // Shakes
    this.shakes = this.shakes.filter((s) => {
      s.elapsed += dt;
      return s.elapsed < s.duration;
    });

    // Spawns
    this.spawns = this.spawns.filter((s) => {
      s.elapsed += dt;
      return s.elapsed < s.duration;
    });

    // Particles
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      return p.life < p.maxLife;
    });

    // Floating texts
    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life += dt;
      ft.y -= 42 * dt;
      return ft.life < ft.maxLife;
    });
  }

  public sampleMovingCar(anim: MovingCarAnim): { x: number; y: number; angle: number; scale: number } {
    const rawT = Math.min(1, anim.elapsed / anim.duration);
    // Ease out cubic for snappy, smooth arrival
    const t = 1 - Math.pow(1 - rawT, 3);
    const targetDist = t * anim.totalLength;

    let acc = 0;
    for (let i = 0; i < anim.segmentLengths.length; i++) {
      const segLen = anim.segmentLengths[i];
      if (acc + segLen >= targetDist || i === anim.segmentLengths.length - 1) {
        const localT = segLen > 0 ? Math.min(1, (targetDist - acc) / segLen) : 1;
        const p0 = anim.waypoints[i];
        const p1 = anim.waypoints[i + 1];
        const x = p0.x + (p1.x - p0.x) * localT;
        const y = p0.y + (p1.y - p0.y) * localT;
        const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        const scale = 1 - 0.14 * rawT;
        return { x, y, angle, scale };
      }
      acc += segLen;
    }

    const last = anim.waypoints[anim.waypoints.length - 1];
    return { x: last.x, y: last.y, angle: anim.angle, scale: 0.86 };
  }

  public getShakeOffset(carId: string): number {
    const s = this.shakes.find((item) => item.carId === carId);
    if (!s) return 0;
    const progress = s.elapsed / s.duration;
    return Math.sin(progress * Math.PI * 6) * (1 - progress) * 7;
  }

  public getSpawnPos(carId: string): Point | null {
    const s = this.spawns.find((item) => item.carId === carId);
    if (!s) return null;
    const rawT = Math.min(1, s.elapsed / s.duration);
    const t = 1 - Math.pow(1 - rawT, 3);
    return {
      x: s.from.x + (s.to.x - s.from.x) * t,
      y: s.from.y + (s.to.y - s.from.y) * t,
    };
  }
}
