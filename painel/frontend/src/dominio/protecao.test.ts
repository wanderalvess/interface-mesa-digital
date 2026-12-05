import { describe, expect, it } from "vitest";
import { alternarProtegido } from "./protecao";

describe("alternarProtegido", () => {
  it("protege em ordem e sem repetir", () => {
    expect(alternarProtegido([3], 1)).toEqual([1, 3]);
    expect(alternarProtegido([1, 3], 3)).toEqual([1]);
    expect(alternarProtegido([], 24)).toEqual([24]);
  });
});
