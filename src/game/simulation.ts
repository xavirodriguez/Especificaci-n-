export const WORLD_WIDTH = 1800;
export const WORLD_HEIGHT = 1200;
export const FIXED_DELTA = 1 / 60;
export const VIEW_WIDTH = 1040;
export const VIEW_HEIGHT = 680;

const COLLISION_OBSTACLES = [
  { x: 210, y: 180, width: 150, height: 42 }, { x: 620, y: 170, width: 70, height: 160 },
  { x: 1040, y: 180, width: 210, height: 44 }, { x: 1460, y: 260, width: 90, height: 180 },
  { x: 250, y: 850, width: 190, height: 52 }, { x: 760, y: 900, width: 72, height: 160 },
  { x: 1120, y: 760, width: 190, height: 50 }, { x: 1450, y: 920, width: 130, height: 44 },
] as const;

export type ChassisId = "interceptor" | "siege" | "harpoon";
export type WeaponId = "rotary" | "arc" | "mortar";
export type EnemyKind = "drone" | "turret" | "rammer" | "gunner";
export type EnemyState = "approach" | "telegraph" | "attack" | "recover";

export interface ChassisDefinition {
  id: ChassisId; name: string; description: string; maxSpeed: number;
  acceleration: number; handling: number; armor: number; boostCapacity: number;
}
export interface WeaponDefinition {
  id: WeaponId; name: string; description: string; damage: number;
  cooldown: number; projectileSpeed: number; radius: number;
}
export const CHASSIS: readonly ChassisDefinition[] = [
  { id: "interceptor", name: "Interceptor K-4", description: "Ágil, rápido y con buena respuesta al derrape.", maxSpeed: 480, acceleration: 470, handling: 2.8, armor: 100, boostCapacity: 100 },
  { id: "siege", name: "Asedio B-9", description: "Blindaje pesado y aceleración sostenida.", maxSpeed: 360, acceleration: 350, handling: 2.0, armor: 145, boostCapacity: 85 },
  { id: "harpoon", name: "Arponero V-2", description: "Equilibrio entre velocidad, tracción y autonomía.", maxSpeed: 420, acceleration: 410, handling: 2.45, armor: 120, boostCapacity: 115 },
];
export const WEAPONS: readonly WeaponDefinition[] = [
  { id: "rotary", name: "Cañón rotativo de chatarra", description: "Cadencia alta y daño constante a corta y media distancia.", damage: 11, cooldown: 0.13, projectileSpeed: 760, radius: 4 },
  { id: "arc", name: "Lanza de arco", description: "Disparo eléctrico lento, preciso y de alto impacto.", damage: 38, cooldown: 0.58, projectileSpeed: 920, radius: 7 },
  { id: "mortar", name: "Mortero de fragmentación", description: "Proyectil pesado con daño de área al detonar.", damage: 28, cooldown: 0.86, projectileSpeed: 540, radius: 9 },
];

export interface InputFrame {
  throttle: number; steering: number; drift: boolean; turbo: boolean;
  aimX: number; aimY: number; fire: boolean;
}
export const EMPTY_INPUT: InputFrame = { throttle: 0, steering: 0, drift: false, turbo: false, aimX: 0, aimY: 0, fire: false };

export interface PlayerSnapshot {
  x: number; y: number; vx: number; vy: number; angle: number; turretAngle: number;
  hp: number; maxHp: number; boost: number; maxBoost: number; speed: number;
  slipAngle: number; isDrifting: boolean; chassis: ChassisId; weapon: WeaponId;
  scrap: number; score: number; combo: number;
}
export interface EnemySnapshot {
  id: number; kind: EnemyKind; state: EnemyState; x: number; y: number; angle: number;
  hp: number; maxHp: number; telegraph: number;
}
export interface ProjectileSnapshot {
  x: number; y: number; angle: number; owner: "player" | "enemy";
  weapon: WeaponId | "hostile"; radius: number;
}
export interface BarrelSnapshot { x: number; y: number; exploded: boolean; }
export interface ScrapSnapshot { x: number; y: number; value: number; }
export interface GameSnapshot {
  tick: number; wave: number; elapsedSeconds: number; player: PlayerSnapshot;
  enemies: readonly EnemySnapshot[]; projectiles: readonly ProjectileSnapshot[];
  barrels: readonly BarrelSnapshot[]; scrapPickups: readonly ScrapSnapshot[];
  enemiesDestroyed: number; chainExplosions: number; score: number; gameOver: boolean;
}
interface PlayerState {
  x: number; y: number; vx: number; vy: number; angle: number; turretAngle: number;
  hp: number; maxHp: number; boost: number; maxBoost: number; slipAngle: number;
  isDrifting: boolean; chassis: ChassisDefinition; weapon: WeaponDefinition;
  fireCooldown: number; invulnerability: number; scrap: number; score: number;
  combo: number; comboTimer: number;
}
interface EnemyData {
  id: number; kind: EnemyKind; state: EnemyState; x: number; y: number; vx: number;
  vy: number; angle: number; hp: number; maxHp: number; timer: number; cooldown: number;
}
interface ProjectileData {
  x: number; y: number; vx: number; vy: number; life: number; damage: number;
  owner: "player" | "enemy"; weapon: WeaponId | "hostile"; radius: number;
}
interface BarrelData { x: number; y: number; exploded: boolean; }
interface ScrapData { x: number; y: number; value: number; }

function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }
function distanceSquared(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx; const dy = ay - by; return dx * dx + dy * dy;
}
function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) { hash ^= value.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

/** Standalone prototype simulation; it does not import or imitate @tiny-aster APIs. */
export class FractureSimulation {
  private rngState: number;
  private tickValue = 0;
  private nextEntityId = 1;
  private waveValue = 1;
  private enemiesDestroyedValue = 0;
  private chainExplosionsValue = 0;
  private enemies: EnemyData[] = [];
  private projectiles: ProjectileData[] = [];
  private barrels: BarrelData[] = [];
  private scrapPickups: ScrapData[] = [];
  private readonly player: PlayerState;

  constructor(seed: string, chassisId: ChassisId = "interceptor", weaponId: WeaponId = "rotary") {
    this.rngState = hashSeed(seed.trim() || "FRACTURE");
    const chassis = CHASSIS.find((item) => item.id === chassisId) ?? CHASSIS[0];
    const weapon = WEAPONS.find((item) => item.id === weaponId) ?? WEAPONS[0];
    this.player = {
      x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, vx: 0, vy: 0, angle: -Math.PI / 2, turretAngle: -Math.PI / 2,
      hp: chassis.armor, maxHp: chassis.armor, boost: chassis.boostCapacity, maxBoost: chassis.boostCapacity,
      slipAngle: 0, isDrifting: false, chassis, weapon, fireCooldown: 0, invulnerability: 0,
      scrap: 0, score: 0, combo: 0, comboTimer: 0,
    };
    this.seedWorld();
    this.spawnEnemy("drone"); this.spawnEnemy("turret"); this.spawnEnemy("rammer");
  }

  private random(): number {
    let value = (this.rngState += 0x6d2b79f5);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    this.rngState = value >>> 0;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  private seedWorld(): void {
    const positions = [[330,290],[510,760],[760,360],[1110,270],[1410,760],[1280,990],[420,1010],[980,850],[1540,400],[700,1020],[1520,1040]] as const;
    for (const [x, y] of positions) this.barrels.push({ x, y, exploded: false });
    for (let index = 0; index < 14; index += 1) {
      this.scrapPickups.push({
        x: 180 + this.random() * (WORLD_WIDTH - 360),
        y: 140 + this.random() * (WORLD_HEIGHT - 280),
        value: 5 + Math.floor(this.random() * 6),
      });
    }
  }

  private spawnEnemy(kind?: EnemyKind): void {
    const kinds: readonly EnemyKind[] = ["drone", "turret", "rammer", "gunner"];
    const selected = kind ?? kinds[Math.floor(this.random() * kinds.length)];
    const edge = Math.floor(this.random() * 4);
    const x = edge === 0 ? 80 : edge === 1 ? WORLD_WIDTH - 80 : 160 + this.random() * (WORLD_WIDTH - 320);
    const y = edge === 2 ? 80 : edge === 3 ? WORLD_HEIGHT - 80 : 160 + this.random() * (WORLD_HEIGHT - 320);
    const maxHp = selected === "rammer" ? 78 : selected === "turret" ? 62 : selected === "gunner" ? 54 : 32;
    this.enemies.push({
      id: this.nextEntityId++, kind: selected, state: "approach", x, y, vx: 0, vy: 0,
      angle: 0, hp: maxHp, maxHp, timer: 0.6 + this.random() * 1.2, cooldown: 0.8 + this.random(),
    });
  }

  step(input: InputFrame = EMPTY_INPUT): void {
    if (this.player.hp <= 0) return;
    this.tickValue += 1;
    this.updatePlayer(input, FIXED_DELTA);
    if (this.tickValue % (60 * 8) === 0) {
      this.waveValue += 1;
      const count = Math.min(2 + Math.floor(this.waveValue / 2), 5);
      for (let index = 0; index < count; index += 1) this.spawnEnemy();
    }
    this.updateEnemies(FIXED_DELTA);
    this.updateProjectiles(FIXED_DELTA);
    this.resolveVehicleContacts();
    this.collectScrap();
    if (this.player.comboTimer > 0) this.player.comboTimer -= FIXED_DELTA;
    else this.player.combo = 0;
  }

  private updatePlayer(input: InputFrame, dt: number): void {
    const player = this.player;
    const forwardX = Math.cos(player.angle); const forwardY = Math.sin(player.angle);
    const sideX = -forwardY; const sideY = forwardX;
    const throttle = clamp(input.throttle, -1, 1); const steering = clamp(input.steering, -1, 1);
    const speedBefore = Math.hypot(player.vx, player.vy);
    const speedAlong = player.vx * forwardX + player.vy * forwardY;
    const turboActive = input.turbo && player.boost > 0 && throttle > 0;
    const acceleration = player.chassis.acceleration * (throttle < 0 ? 0.64 : 1) * (turboActive ? 1.48 : 1);
    player.vx += forwardX * throttle * acceleration * dt;
    player.vy += forwardY * throttle * acceleration * dt;
    if (turboActive) player.boost = Math.max(0, player.boost - 32 * dt);
    else player.boost = Math.min(player.maxBoost, player.boost + 11 * dt);

    const maxSpeed = player.chassis.maxSpeed * (turboActive ? 1.48 : 1);
    const currentSpeed = Math.hypot(player.vx, player.vy);
    if (currentSpeed > maxSpeed) { player.vx *= maxSpeed / currentSpeed; player.vy *= maxSpeed / currentSpeed; }
    const speedRatio = clamp(Math.abs(speedAlong) / player.chassis.maxSpeed, 0, 1);
    const reverseFactor = speedAlong < -8 ? -0.66 : 1;
    const steeringRate = player.chassis.handling * (0.22 + speedRatio * 0.9) * (input.drift ? 1.38 : 1);
    player.angle += steering * steeringRate * reverseFactor * dt;

    const lateralSpeed = player.vx * sideX + player.vy * sideY;
    player.slipAngle = Math.atan2(lateralSpeed, Math.max(24, Math.abs(speedAlong)));
    player.isDrifting = input.drift && speedBefore > 80 && Math.abs(player.slipAngle) > 0.12;
    const lateralGrip = input.drift ? 0.62 : 4.8;
    player.vx -= sideX * lateralSpeed * lateralGrip * dt;
    player.vy -= sideY * lateralSpeed * lateralGrip * dt;
    const drag = Math.pow(0.984, dt * 60) * (Math.abs(throttle) < 0.01 ? 0.94 : 1);
    player.vx *= drag; player.vy *= drag;

    player.turretAngle = Math.atan2(input.aimY - player.y, input.aimX - player.x);
    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    player.invulnerability = Math.max(0, player.invulnerability - dt);
    if (input.fire && player.fireCooldown <= 0) this.firePlayerWeapon();

    player.x += player.vx * dt; player.y += player.vy * dt;
    this.resolveObstacleContacts();
    const edge = 36;
    if (player.x < edge || player.x > WORLD_WIDTH - edge) {
      player.x = clamp(player.x, edge, WORLD_WIDTH - edge); player.vx *= -0.42; this.damagePlayer(4);
    }
    if (player.y < edge || player.y > WORLD_HEIGHT - edge) {
      player.y = clamp(player.y, edge, WORLD_HEIGHT - edge); player.vy *= -0.42; this.damagePlayer(4);
    }
    if (player.isDrifting) player.score += Math.max(0, Math.abs(player.slipAngle) * speedBefore * 0.002);
  }

  private firePlayerWeapon(): void {
    const player = this.player; const weapon = player.weapon; const angle = player.turretAngle;
    this.projectiles.push({
      x: player.x + Math.cos(angle) * 34, y: player.y + Math.sin(angle) * 34,
      vx: Math.cos(angle) * weapon.projectileSpeed + player.vx * 0.25,
      vy: Math.sin(angle) * weapon.projectileSpeed + player.vy * 0.25,
      life: weapon.id === "mortar" ? 1.8 : 1.25, damage: weapon.damage,
      owner: "player", weapon: weapon.id, radius: weapon.radius,
    });
    player.fireCooldown = weapon.cooldown;
  }

  private updateEnemies(dt: number): void {
    const player = this.player;
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index];
      const dx = player.x - enemy.x; const dy = player.y - enemy.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      enemy.angle = Math.atan2(dy, dx); enemy.timer -= dt; enemy.cooldown -= dt;

      if (enemy.kind === "drone") {
        const speed = 94 + this.waveValue * 3;
        enemy.vx += (dx / distance * speed - enemy.vx) * Math.min(1, dt * 2.8);
        enemy.vy += (dy / distance * speed - enemy.vy) * Math.min(1, dt * 2.8);
      } else if (enemy.kind === "rammer") {
        if (enemy.state === "approach" && distance < 440) { enemy.state = "telegraph"; enemy.timer = 0.9; }
        else if (enemy.state === "telegraph" && enemy.timer <= 0) {
          enemy.state = "attack"; enemy.timer = 0.48;
          enemy.vx = Math.cos(enemy.angle) * 570; enemy.vy = Math.sin(enemy.angle) * 570;
        } else if (enemy.state === "attack" && enemy.timer <= 0) {
          enemy.state = "recover"; enemy.timer = 1.1; enemy.vx *= 0.12; enemy.vy *= 0.12;
        } else if (enemy.state === "recover" && enemy.timer <= 0) { enemy.state = "approach"; enemy.timer = 0; }
        else if (enemy.state !== "attack") {
          enemy.vx += (dx / distance * 48 - enemy.vx) * Math.min(1, dt * 1.4);
          enemy.vy += (dy / distance * 48 - enemy.vy) * Math.min(1, dt * 1.4);
        }
      } else {
        const preferred = enemy.kind === "turret" ? 420 : 530;
        if (distance < preferred - 50) { enemy.vx -= dx / distance * 70 * dt; enemy.vy -= dy / distance * 70 * dt; }
        else if (distance > preferred + 80) { enemy.vx += dx / distance * 48 * dt; enemy.vy += dy / distance * 48 * dt; }
        if (enemy.cooldown <= 0 && distance < 760) {
          enemy.state = "telegraph"; enemy.timer = enemy.kind === "turret" ? 0.7 : 0.95;
          enemy.cooldown = enemy.kind === "turret" ? 1.9 : 2.3;
        }
        if (enemy.state === "telegraph" && enemy.timer <= 0) {
          enemy.state = "attack"; enemy.timer = 0.22; this.fireEnemyProjectile(enemy);
        } else if (enemy.state === "attack" && enemy.timer <= 0) { enemy.state = "recover"; enemy.timer = 0.6; }
        else if (enemy.state === "recover" && enemy.timer <= 0) enemy.state = "approach";
      }

      enemy.x = clamp(enemy.x + enemy.vx * dt, 70, WORLD_WIDTH - 70);
      enemy.y = clamp(enemy.y + enemy.vy * dt, 70, WORLD_HEIGHT - 70);
      enemy.vx *= 0.992; enemy.vy *= 0.992;
      if (enemy.hp <= 0) {
        this.enemies.splice(index, 1); this.enemiesDestroyedValue += 1;
        player.combo += 1; player.comboTimer = 4;
        player.score += 100 * Math.max(1, player.combo);
        this.scrapPickups.push({ x: enemy.x, y: enemy.y, value: 8 + Math.floor(this.random() * 8) });
      }
    }
  }

  private fireEnemyProjectile(enemy: EnemyData): void {
    const angle = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
    const speed = enemy.kind === "turret" ? 360 : 310;
    this.projectiles.push({
      x: enemy.x + Math.cos(angle) * 24, y: enemy.y + Math.sin(angle) * 24,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 3.2,
      damage: enemy.kind === "turret" ? 10 : 8, owner: "enemy", weapon: "hostile", radius: 5,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let index = this.projectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.projectiles[index];
      projectile.x += projectile.vx * dt; projectile.y += projectile.vy * dt; projectile.life -= dt;
      let remove = projectile.life <= 0 || projectile.x < 0 || projectile.y < 0
        || projectile.x > WORLD_WIDTH || projectile.y > WORLD_HEIGHT;

      if (!remove && projectile.owner === "player") {
        for (const enemy of this.enemies) {
          if (distanceSquared(projectile.x, projectile.y, enemy.x, enemy.y) < (projectile.radius + 22) ** 2) {
            enemy.hp -= projectile.damage;
            if (projectile.weapon === "mortar") this.damageArea(projectile.x, projectile.y, 118, projectile.damage * 0.55);
            remove = true; break;
          }
        }
        if (!remove) {
          for (const barrel of this.barrels) {
            if (!barrel.exploded && distanceSquared(projectile.x, projectile.y, barrel.x, barrel.y) < 28 ** 2) {
              this.explodeBarrel(barrel); remove = true; break;
            }
          }
        }
      } else if (!remove && projectile.owner === "enemy"
        && distanceSquared(projectile.x, projectile.y, this.player.x, this.player.y) < 29 ** 2) {
        this.damagePlayer(projectile.damage); remove = true;
      }
      if (remove) this.projectiles.splice(index, 1);
    }
  }

  private damageArea(x: number, y: number, radius: number, damage: number): void {
    const radiusSquared = radius * radius;
    for (const enemy of this.enemies) if (distanceSquared(x, y, enemy.x, enemy.y) <= radiusSquared) enemy.hp -= damage;
    for (const barrel of this.barrels) {
      if (!barrel.exploded && distanceSquared(x, y, barrel.x, barrel.y) <= radiusSquared) this.explodeBarrel(barrel);
    }
  }

  private explodeBarrel(barrel: BarrelData): void {
    if (barrel.exploded) return;
    barrel.exploded = true; this.chainExplosionsValue += 1; this.player.score += 50;
    this.damageArea(barrel.x, barrel.y, 142, 64);
    if (distanceSquared(this.player.x, this.player.y, barrel.x, barrel.y) < 104 ** 2) this.damagePlayer(18);
    this.scrapPickups.push({ x: barrel.x + 18, y: barrel.y - 12, value: 12 });
    this.scrapPickups.push({ x: barrel.x - 20, y: barrel.y + 16, value: 12 });
  }

  private resolveObstacleContacts(): void {
    const player = this.player;
    const radius = 23;
    for (const obstacle of COLLISION_OBSTACLES) {
      const closestX = clamp(player.x, obstacle.x, obstacle.x + obstacle.width);
      const closestY = clamp(player.y, obstacle.y, obstacle.y + obstacle.height);
      let dx = player.x - closestX;
      let dy = player.y - closestY;
      let distance = Math.hypot(dx, dy);
      if (distance >= radius) continue;

      if (distance < 0.0001) {
        const edges = [
          { distance: player.x - obstacle.x, nx: -1, ny: 0, x: obstacle.x - radius, y: player.y },
          { distance: obstacle.x + obstacle.width - player.x, nx: 1, ny: 0, x: obstacle.x + obstacle.width + radius, y: player.y },
          { distance: player.y - obstacle.y, nx: 0, ny: -1, x: player.x, y: obstacle.y - radius },
          { distance: obstacle.y + obstacle.height - player.y, nx: 0, ny: 1, x: player.x, y: obstacle.y + obstacle.height + radius },
        ];
        edges.sort((left, right) => left.distance - right.distance);
        const edge = edges[0];
        player.x = edge.x; player.y = edge.y; dx = edge.nx; dy = edge.ny;
      } else {
        dx /= distance; dy /= distance;
        player.x = closestX + dx * radius; player.y = closestY + dy * radius;
      }
      const normalVelocity = player.vx * dx + player.vy * dy;
      if (normalVelocity < 0) {
        player.vx -= normalVelocity * 1.35 * dx;
        player.vy -= normalVelocity * 1.35 * dy;
      }
      this.damagePlayer(2);
    }
  }

  private resolveVehicleContacts(): void {
    for (const enemy of this.enemies) {
      if (distanceSquared(this.player.x, this.player.y, enemy.x, enemy.y) < 38 ** 2) {
        this.damagePlayer(enemy.kind === "rammer" && enemy.state === "attack" ? 24 : 9);
        const dx = this.player.x - enemy.x; const dy = this.player.y - enemy.y;
        const length = Math.max(1, Math.hypot(dx, dy));
        this.player.vx += dx / length * 110; this.player.vy += dy / length * 110;
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.player.invulnerability > 0 || this.player.hp <= 0) return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invulnerability = 0.48;
  }

  private collectScrap(): void {
    for (let index = this.scrapPickups.length - 1; index >= 0; index -= 1) {
      const pickup = this.scrapPickups[index];
      if (distanceSquared(this.player.x, this.player.y, pickup.x, pickup.y) < 34 ** 2) {
        this.player.scrap += pickup.value; this.player.score += pickup.value * 4;
        this.scrapPickups.splice(index, 1);
      }
    }
  }

  snapshot(): GameSnapshot {
    const player = this.player;
    return {
      tick: this.tickValue, wave: this.waveValue, elapsedSeconds: this.tickValue / 60,
      player: {
        x: player.x, y: player.y, vx: player.vx, vy: player.vy, angle: player.angle,
        turretAngle: player.turretAngle, hp: player.hp, maxHp: player.maxHp,
        boost: player.boost, maxBoost: player.maxBoost, speed: Math.hypot(player.vx, player.vy),
        slipAngle: player.slipAngle, isDrifting: player.isDrifting, chassis: player.chassis.id,
        weapon: player.weapon.id, scrap: player.scrap, score: Math.floor(player.score), combo: player.combo,
      },
      enemies: this.enemies.map((enemy) => ({
        id: enemy.id, kind: enemy.kind, state: enemy.state, x: enemy.x, y: enemy.y,
        angle: enemy.angle, hp: enemy.hp, maxHp: enemy.maxHp,
        telegraph: enemy.state === "telegraph" ? clamp(1 - enemy.timer, 0, 1) : 0,
      })),
      projectiles: this.projectiles.map((projectile) => ({
        x: projectile.x, y: projectile.y, angle: Math.atan2(projectile.vy, projectile.vx),
        owner: projectile.owner, weapon: projectile.weapon, radius: projectile.radius,
      })),
      barrels: this.barrels.map((barrel) => ({ x: barrel.x, y: barrel.y, exploded: barrel.exploded })),
      scrapPickups: this.scrapPickups.map((pickup) => ({ x: pickup.x, y: pickup.y, value: pickup.value })),
      enemiesDestroyed: this.enemiesDestroyedValue, chainExplosions: this.chainExplosionsValue,
      score: Math.floor(player.score), gameOver: player.hp <= 0,
    };
  }
}

export function toWorldPoint(
  clientX: number, clientY: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  snapshot: GameSnapshot,
): { x: number; y: number } {
  const scale = Math.max(0.25, Math.min(rect.width / VIEW_WIDTH, rect.height / VIEW_HEIGHT));
  const cameraX = snapshot.player.x + snapshot.player.vx * 0.16;
  const cameraY = snapshot.player.y + snapshot.player.vy * 0.16;
  return { x: cameraX + (clientX - rect.left - rect.width / 2) / scale, y: cameraY + (clientY - rect.top - rect.height / 2) / scale };
}
