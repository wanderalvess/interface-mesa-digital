import { describe, expect, it } from "vitest";
import { erroDoPin } from "./onboarding";

describe("erroDoPin", () => {
  it("aceita 6 números iguais nos dois campos", () => {
    expect(erroDoPin("483920", "483920")).toBe("");
  });
  it("recusa tamanho errado e letras", () => {
    expect(erroDoPin("12345", "12345")).toMatch(/6 números/);
    expect(erroDoPin("12345a", "12345a")).toMatch(/6 números/);
  });
  it("recusa PIN fácil", () => {
    expect(erroDoPin("111111", "111111")).toMatch(/fácil/);
    expect(erroDoPin("123456", "123456")).toMatch(/fácil/);
  });
  it("recusa quando os dois campos diferem", () => {
    expect(erroDoPin("483920", "483921")).toMatch(/não são iguais/);
  });
});
