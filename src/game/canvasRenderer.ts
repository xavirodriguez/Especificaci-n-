import type { GameSnapshot, EnemySnapshot } from "./simulation";
import { WORLD_HEIGHT, WORLD_WIDTH, VIEW_HEIGHT, VIEW_WIDTH } from "./simulation";

const OBSTACLES = [
  { x: 210, y: 180, width: 150, height: 42 }, { x: 620, y: 170, width: 70, height: 160 },
  { x: 1040, y: 180, width: 210, height: 44 }, { x: 1460, y: 260, width: 90, height: 180 },
  { x: 250, y: 850, width: 190, height: 52 }, { x: 760, y: 900, width: 72, height: 160 },
  { x: 1120, y: 760, width: 190, height: 50 }, { x: 1450, y: 920, width: 130, height: 44 },
];

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath(); ctx.roundRect(x, y, width, height, radius);
}

function drawEnemy(ctx: CanvasRenderingContext2D, enemy: EnemySnapshot): void {
  ctx.save(); ctx.translate(enemy.x, enemy.y); ctx.rotate(enemy.angle);
  if (enemy.state === "telegraph") {
    ctx.strokeStyle = "rgba(245,158,11," + (0.35 + enemy.telegraph * 0.65) + ")";
    ctx.lineWidth = 3 + enemy.telegraph * 2;
    ctx.beginPath(); ctx.arc(0, 0, 45 + enemy.telegraph * 12, -0.8, 0.8); ctx.stroke();
    ctx.fillStyle = "rgba(245,158,11,0.12)";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 260, -0.22, 0.22); ctx.closePath(); ctx.fill();
  }
  if (enemy.kind === "drone") {
    ctx.fillStyle = "#EA580C"; ctx.beginPath(); ctx.moveTo(25, 0); ctx.lineTo(-14, -15); ctx.lineTo(-8, 0); ctx.lineTo(-14, 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#F59E0B"; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  } else if (enemy.kind === "turret") {
    ctx.fillStyle = "#4B5563"; roundedRect(ctx, -21, -21, 42, 42, 7); ctx.fill();
    ctx.fillStyle = "#EA580C"; ctx.fillRect(0, -5, 30, 10);
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 3; ctx.strokeRect(-18, -18, 36, 36);
  } else if (enemy.kind === "rammer") {
    ctx.fillStyle = "#B45309"; ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(-20, -20); ctx.lineTo(-12, 0); ctx.lineTo(-20, 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#FDE68A"; ctx.fillRect(8, -4, 18, 8);
  } else {
    ctx.fillStyle = "#7C2D12"; roundedRect(ctx, -20, -17, 40, 34, 5); ctx.fill();
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 0); ctx.stroke();
    ctx.fillStyle = "#FCD34D"; ctx.beginPath(); ctx.arc(-5, 0, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "rgba(20,22,25,.8)"; ctx.fillRect(enemy.x - 21, enemy.y - 35, 42, 5);
  ctx.fillStyle = "#EA580C"; ctx.fillRect(enemy.x - 21, enemy.y - 35, 42 * Math.max(0, enemy.hp / enemy.maxHp), 5);
}

export function drawFracture(
  ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, width: number, height: number,
  pixelRatio: number, reducedMotion: boolean,
): void {
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.clearRect(0, 0, width, height); ctx.fillStyle = "#78664E"; ctx.fillRect(0, 0, width, height);
  const scale = Math.min(width / VIEW_WIDTH, height / VIEW_HEIGHT);
  const player = snapshot.player;
  const cameraX = player.x + player.vx * 0.16; const cameraY = player.y + player.vy * 0.16;
  ctx.save(); ctx.translate(width / 2, height / 2); ctx.scale(scale, scale); ctx.translate(-cameraX, -cameraY);
  ctx.fillStyle = "#8A775D"; ctx.fillRect(-200, -200, WORLD_WIDTH + 400, WORLD_HEIGHT + 400);
  ctx.strokeStyle = "rgba(20,22,25,0.13)"; ctx.lineWidth = 1;
  for (let x = 0; x <= WORLD_WIDTH; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); ctx.stroke(); }
  for (let y = 0; y <= WORLD_HEIGHT; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_WIDTH, y); ctx.stroke(); }
  ctx.strokeStyle = "rgba(30,31,34,0.25)"; ctx.lineWidth = 3;
  const cracks = [[90,400,180,465,250,430],[510,510,570,560,650,540],[880,480,930,520,1020,490],[1240,600,1310,650,1390,625],[420,1120,500,1085,560,1110],[1120,100,1180,140,1240,115]];
  for (const crack of cracks) { ctx.beginPath(); ctx.moveTo(crack[0], crack[1]); ctx.lineTo(crack[2], crack[3]); ctx.lineTo(crack[4], crack[5]); ctx.stroke(); }
  for (const obstacle of OBSTACLES) {
    ctx.fillStyle = "#3C4148"; roundedRect(ctx, obstacle.x, obstacle.y, obstacle.width, obstacle.height, 6); ctx.fill();
    ctx.strokeStyle = "#626A73"; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = "rgba(245,158,11,.5)"; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(obstacle.x + 10, obstacle.y + 8); ctx.lineTo(obstacle.x + obstacle.width - 10, obstacle.y + 8); ctx.stroke();
  }
  ctx.strokeStyle = "#282B30"; ctx.lineWidth = 34; ctx.strokeRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.strokeStyle = "#C2A77D"; ctx.lineWidth = 3; ctx.strokeRect(18, 18, WORLD_WIDTH - 36, WORLD_HEIGHT - 36);
  for (const pickup of snapshot.scrapPickups) {
    ctx.save(); ctx.translate(pickup.x, pickup.y); ctx.rotate(Math.PI / 4); ctx.fillStyle = "#22D3EE"; ctx.fillRect(-6, -6, 12, 12); ctx.restore();
  }
  for (const barrel of snapshot.barrels) {
    if (barrel.exploded) {
      ctx.fillStyle = "rgba(234,88,12,.18)"; ctx.beginPath(); ctx.arc(barrel.x, barrel.y, 34, 0, Math.PI * 2); ctx.fill(); continue;
    }
    ctx.fillStyle = "#713F12"; ctx.beginPath(); ctx.arc(barrel.x, barrel.y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = "#FCD34D"; ctx.fillRect(barrel.x - 6, barrel.y - 3, 12, 6);
  }
  for (const projectile of snapshot.projectiles) {
    ctx.save(); ctx.translate(projectile.x, projectile.y); ctx.rotate(projectile.angle);
    ctx.fillStyle = projectile.owner === "player" ? "#22D3EE" : "#F97316";
    ctx.beginPath(); ctx.ellipse(0, 0, projectile.radius * 1.8, projectile.radius, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  for (const enemy of snapshot.enemies) drawEnemy(ctx, enemy);
  ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.angle);
  if (player.isDrifting && !reducedMotion) {
    ctx.strokeStyle = "rgba(234,88,12,.6)"; ctx.lineWidth = 8; ctx.beginPath();
    ctx.moveTo(-26, -15); ctx.lineTo(-58, -22); ctx.moveTo(-26, 15); ctx.lineTo(-58, 22); ctx.stroke();
  }
  if (player.speed > 260 && player.boost > 0) {
    ctx.strokeStyle = "rgba(34,211,238,.75)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(-56, 0); ctx.stroke();
  }
  ctx.fillStyle = "#20252B"; roundedRect(ctx, -31, -20, 66, 40, 9); ctx.fill();
  ctx.fillStyle = "#C5B89F"; roundedRect(ctx, -20, -15, 44, 30, 7); ctx.fill();
  ctx.fillStyle = "#22D3EE"; roundedRect(ctx, -10, -12, 19, 24, 5); ctx.fill();
  ctx.fillStyle = "#15191E"; ctx.fillRect(-24, -23, 16, 8); ctx.fillRect(14, -23, 16, 8); ctx.fillRect(-24, 15, 16, 8); ctx.fillRect(14, 15, 16, 8);
  ctx.restore();
  ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.turretAngle);
  ctx.fillStyle = "#1C1F24"; roundedRect(ctx, -2, -8, 39, 16, 5); ctx.fill();
  ctx.fillStyle = "#22D3EE"; ctx.fillRect(22, -4, 23, 8); ctx.restore();
  ctx.restore();
  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.2, width / 2, height / 2, Math.max(width, height) * 0.75);
  vignette.addColorStop(0, "rgba(20,22,25,0)"); vignette.addColorStop(1, "rgba(20,22,25,.28)");
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
}
