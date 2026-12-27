import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_INPUT, FractureSimulation } from "../simulation";

function runSession(seed: string): string {
  const simulation = new FractureSimulation(seed, "interceptor", "rotary");
  for (let tick = 0; tick < 900; tick += 1) {
    simulation.step({
      ...EMPTY_INPUT, throttle: tick < 500 ? 1 : 0.25,
      steering: tick % 180 < 90 ? 0.45 : -0.45, drift: tick % 120 > 76,
      turbo: tick % 240 < 50, aimX: 900 + Math.sin(tick / 25) * 240,
      aimY: 600 + Math.cos(tick / 25) * 180, fire: tick % 3 === 0,
    });
  }
  return JSON.stringify(simulation.snapshot());
}

test("same seed and same input stream produce identical snapshots", () => {
  assert.equal(runSession("seed-2048"), runSession("seed-2048"));
});
test("different seeds produce different initial scrap layouts", () => {
  const first = new FractureSimulation("seed-alpha").snapshot();
  const second = new FractureSimulation("seed-beta").snapshot();
  assert.notDeepEqual(first.scrapPickups, second.scrapPickups);
});
test("simulation keeps all numeric state finite during a long input sequence", () => {
  const simulation = new FractureSimulation("stress-seed", "siege", "mortar");
  for (let tick = 0; tick < 2400; tick += 1) {
    simulation.step({
      ...EMPTY_INPUT, throttle: tick % 300 < 220 ? 1 : -0.4,
      steering: tick % 90 < 45 ? 1 : -1, drift: tick % 100 < 52,
      turbo: tick % 180 < 35, aimX: 500 + tick % 700,
      aimY: 280 + tick % 450, fire: tick % 4 === 0,
    });
  }
  const snapshot = simulation.snapshot();
  assert.ok(snapshot.tick > 0 && snapshot.tick <= 2400);
  if (!snapshot.gameOver) assert.equal(snapshot.tick, 2400);
  assert.ok(Number.isFinite(snapshot.player.x));
  assert.ok(Number.isFinite(snapshot.player.y));
  assert.ok(Number.isFinite(snapshot.player.speed));
  assert.ok(snapshot.player.hp >= 0);
  assert.ok(snapshot.player.hp <= snapshot.player.maxHp);
});
