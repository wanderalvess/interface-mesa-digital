import { describe, expect, it } from "vitest";
import { modeloPeloEndereco, motivoOutroModelo } from "./modelo";

describe("modelo da mesa", () => {
  it("a 24 S pode escrever, escrita com ou sem espaço", () => {
    for (const m of ["AXIOS24S", "axios 24 s", "AXIOS-24S", null]) expect(motivoOutroModelo(m)).toBeNull();
  });
  it("24 E, 24 sem letra e 32 só olham, e o texto diz qual respondeu", () => {
    for (const m of ["AXIOS24E", "AXIOS24", "AXIOS32"]) expect(motivoOutroModelo(m)).toContain(m);
  });
  it("na 24 E avisa que os números parecem os mesmos, mas falta testar", () => {
    expect(motivoOutroModelo("AXIOS24E")).toMatch(/parecem ser os mesmos/);
    expect(motivoOutroModelo("AXIOS32")).not.toMatch(/parecem ser os mesmos/);
  });
  it("sem o nome, o endereço de fábrica do Wi-Fi diz o modelo", () => {
    expect(modeloPeloEndereco("172.14.51.1")).toBe("AXIOS24E");
    expect(modeloPeloEndereco("172.14.45.1")).toBe("AXIOS24S");
    expect(modeloPeloEndereco("192.168.1.1")).toBeNull();
  });
});
