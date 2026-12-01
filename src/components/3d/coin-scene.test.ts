import { describe, expect, it } from "vitest";
import { FLOATING_COIN_COUNT, createFloatingCoins } from "./coin-scene";

describe("createFloatingCoins", () => {
  it("creates the requested number of coins by default", () => {
    expect(createFloatingCoins()).toHaveLength(FLOATING_COIN_COUNT);
    expect(createFloatingCoins(6)).toHaveLength(6);
  });

  it("keeps every coin inside the decorative field", () => {
    for (const coin of createFloatingCoins(60)) {
      expect(coin.x).toBeGreaterThanOrEqual(-1.7);
      expect(coin.x).toBeLessThanOrEqual(1.7);
      expect(coin.y).toBeGreaterThanOrEqual(-1.1);
      expect(coin.y).toBeLessThanOrEqual(1.1);
      expect(coin.scale).toBeGreaterThanOrEqual(0.28);
      expect(coin.scale).toBeLessThanOrEqual(0.52);
      expect(coin.phase).toBeGreaterThanOrEqual(0);
      expect(coin.phase).toBeLessThanOrEqual(Math.PI * 2);
    }
  });

  it("is deterministic for a given random source", () => {
    const random = () => 0.5;
    expect(createFloatingCoins(5, random)).toEqual(
      createFloatingCoins(5, random),
    );
  });
});
