import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iniciarSessao, pararTempoReal } from "./controlador";
import { demoDireto, modoDireto } from "./modoDireto";
import { telaAtual } from "./roteador";
import { usuario } from "./sessao";
import { adicionarPerfil, escolherPerfil, reiniciarPerfis } from "../mesaDireta/perfis";

beforeEach(() => {
  vi.useFakeTimers();
  reiniciarPerfis();
  usuario.value = null;
  telaAtual.value = "mixer";
});
afterEach(() => {
  pararTempoReal();
  vi.useRealTimers();
  modoDireto.value = false;
  demoDireto.value = false;
  localStorage.clear();
});

describe("sessão do app direto com perfil", () => {
  it("demonstração com perfil voluntário: entra como voluntário e abre no Modo Simples", async () => {
    escolherPerfil(adicionarPerfil("Maria", "basico", "1234"));
    modoDireto.value = true;
    demoDireto.value = true;
    iniciarSessao(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(usuario.value?.nome).toBe("Maria");
    expect(usuario.value?.papel).toBe("basico");
    expect(telaAtual.value).toBe("simples");
  });

  it("demonstração como administrador: abre na tela inicial dele", async () => {
    modoDireto.value = true;
    demoDireto.value = true;
    iniciarSessao(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(usuario.value?.papel).toBe("admin");
    expect(telaAtual.value).not.toBe("simples");
  });
});
