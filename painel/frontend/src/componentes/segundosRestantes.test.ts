import { describe, expect, it } from "vitest";
import { segundosRestantes } from "./segundosRestantes";

describe("segundosRestantes", () => {
  it("arredonda para cima e nunca fica negativo", () => {
    expect(segundosRestantes(null, 0)).toBeNull();
    expect(segundosRestantes(10_000, 7_100)).toBe(3);
    expect(segundosRestantes(10_000, 10_000)).toBe(0);
    expect(segundosRestantes(10_000, 12_000)).toBe(0);
  });
});
