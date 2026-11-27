import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroApi, chamar, registrarNaoAutorizado } from "./rest";
import { apagarToken, guardarToken } from "./token";

function resposta(status: number, corpo?: unknown): Response {
  return new Response(corpo === undefined ? "" : JSON.stringify(corpo), { status });
}

beforeEach(() => apagarToken());
afterEach(() => {
  vi.unstubAllGlobals();
  registrarNaoAutorizado(null);
});

describe("chamar", () => {
  it("envia o token e o corpo em JSON", async () => {
    guardarToken("abc", true);
    const fetchFalso = vi.fn().mockResolvedValue(resposta(200, { ok: 1 }));
    vi.stubGlobal("fetch", fetchFalso);
    const r = await chamar<{ ok: number }>("POST", "/api/x", { a: 1 });
    expect(r).toEqual({ ok: 1 });
    const [url, init] = fetchFalso.mock.calls[0]!;
    expect(url).toBe("/api/x");
    expect(init.headers.Authorization).toBe("Bearer abc");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ a: 1 }));
  });

  it("usa o detail do servidor como mensagem", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(400, { detail: "PIN incorreto." })));
    await expect(chamar("POST", "/api/login", {})).rejects.toMatchObject({ status: 400, message: "PIN incorreto." });
  });

  it("422 vira mensagem amigável", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(422, { detail: [{ loc: ["body"] }] })));
    await expect(chamar("POST", "/api/x", {})).rejects.toThrow(/inválido/);
  });

  it("401 com sessão apaga o token e avisa", async () => {
    guardarToken("abc", true);
    const aviso = vi.fn();
    registrarNaoAutorizado(aviso);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(401, { detail: "x" })));
    await expect(chamar("GET", "/api/estado")).rejects.toBeInstanceOf(ErroApi);
    expect(aviso).toHaveBeenCalledOnce();
    expect(localStorage.getItem("axios24s_token")).toBeNull();
  });

  it("401 sem sessão (senha errada) não dispara sessão expirada", async () => {
    const aviso = vi.fn();
    registrarNaoAutorizado(aviso);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(401, { detail: "Senha incorreta." })));
    await expect(chamar("POST", "/api/login", {})).rejects.toThrow("Senha incorreta.");
    expect(aviso).not.toHaveBeenCalled();
  });

  it("sem rede vira erro com status 0, em português", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(chamar("GET", "/api/estado")).rejects.toMatchObject({ status: 0 });
  });
});
