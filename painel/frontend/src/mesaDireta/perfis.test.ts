import { beforeEach, describe, expect, it } from "vitest";
import { ehAdmin, perfilPodeVer, telaInicialDoPerfil } from "../dominio/permissoes";
import {
  adicionarPerfil,
  definirPinDoPerfil,
  escolherPerfil,
  perfilAtivo,
  perfis,
  PERFIL_INICIAL,
  pinValido,
  reiniciarPerfis,
  removerPerfil,
  sha256Hex,
  usuarioDoPerfil,
  verificarPin,
} from "./perfis";

beforeEach(() => reiniciarPerfis());

describe("SHA-256 próprio", () => {
  it("bate com os vetores conhecidos", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  });
});

describe("perfis do app", () => {
  it("começa com um administrador sem PIN (quem já usava o app continua entrando igual)", () => {
    expect(perfis.value).toEqual([PERFIL_INICIAL]);
    expect(perfilAtivo.value.papel).toBe("admin");
    expect(usuarioDoPerfil(PERFIL_INICIAL).permissoes.admin).toBe(true);
  });

  it("cria perfis com as permissões do tipo (voluntário não é administrador)", () => {
    const v = adicionarPerfil("Maria", "basico", "1234");
    const u = usuarioDoPerfil(v);
    expect(u.papel).toBe("basico");
    expect(u.permissoes.admin).toBe(false);
    expect(u.permissoes.master).toBe(false);
    expect(perfis.value.map((p) => p.nome)).toEqual(["Operador", "Maria"]);
  });

  it("guarda só o resumo do PIN e confere certo e errado", () => {
    const p = adicionarPerfil("João", "operador", "4321");
    expect(JSON.stringify(p)).not.toContain("4321");
    expect(verificarPin(p, "4321")).toBe(true);
    expect(verificarPin(p, "1234")).toBe(false);
    expect(verificarPin(PERFIL_INICIAL, "")).toBe(true); // sem PIN, entra
  });

  it("PIN precisa ter de 4 a 8 números", () => {
    expect(pinValido("123")).toBe(false);
    expect(pinValido("12345678")).toBe(true);
    expect(pinValido("123456789")).toBe(false);
    expect(pinValido("12a4")).toBe(false);
    expect(() => adicionarPerfil("X", "leitura", "12")).toThrow(/PIN/);
  });

  it("recusa nome vazio, repetido ou grande demais", () => {
    expect(() => adicionarPerfil("  ", "basico")).toThrow();
    adicionarPerfil("Ana", "basico");
    expect(() => adicionarPerfil("ana", "leitura")).toThrow(/já existe/i);
    expect(() => adicionarPerfil("x".repeat(25), "basico")).toThrow();
  });

  it("define, troca e tira o PIN", () => {
    const p = adicionarPerfil("Lia", "basico");
    definirPinDoPerfil(p.id, "5555");
    expect(verificarPin(perfis.value.find((x) => x.id === p.id)!, "5555")).toBe(true);
    definirPinDoPerfil(p.id, null);
    expect(perfis.value.find((x) => x.id === p.id)!.pin).toBeUndefined();
    expect(() => definirPinDoPerfil(p.id, "1")).toThrow();
  });

  it("não deixa remover o último administrador, e remover o perfil em uso volta ao administrador", () => {
    expect(() => removerPerfil(PERFIL_INICIAL.id)).toThrow(/administrador/i);
    const v = adicionarPerfil("Zé", "basico");
    escolherPerfil(v);
    removerPerfil(v.id);
    expect(perfilAtivo.value.papel).toBe("admin");
  });

  it("os perfis sobrevivem a fechar o app (ficam guardados)", () => {
    adicionarPerfil("Rita", "leitura", "9999");
    const bruto = localStorage.getItem("perfis_app_direto")!;
    expect(bruto).toContain("Rita");
    expect(bruto).not.toContain("9999");
  });
});

describe("perfis do app e as telas que cada um vê", () => {
  const de = (papel: "admin" | "operador" | "basico" | "leitura") => {
    const u = usuarioDoPerfil({ id: "x", nome: "x", papel });
    return { perms: u.permissoes, admin: ehAdmin(u.papel, u.permissoes) };
  };

  it("voluntário abre direto no Modo Simples e não vê Configurações nem Mídia", () => {
    const { perms, admin } = de("basico");
    expect(telaInicialDoPerfil(perms, admin)).toBe("simples");
    expect(perfilPodeVer("config", perms, admin)).toBe(false);
    expect(perfilPodeVer("media", perms, admin)).toBe(false);
    expect(perfilPodeVer("pads", perms, admin)).toBe(false);
  });

  it("administrador vê Configurações; operador não", () => {
    const a = de("admin");
    const o = de("operador");
    expect(perfilPodeVer("config", a.perms, a.admin)).toBe(true);
    expect(perfilPodeVer("config", o.perms, o.admin)).toBe(false);
    expect(perfilPodeVer("pads", o.perms, o.admin)).toBe(true);
  });

  it("só olhar não cai no Modo Simples (não pode mexer em nada)", () => {
    const { perms, admin } = de("leitura");
    expect(telaInicialDoPerfil(perms, admin)).not.toBe("simples");
  });
});

import { vi } from "vitest";
import { esquecerSessao, lembrarSessao, mudarPoliticaPin, perfilDaSessao, politicaPin, precisaCriarPin } from "./perfis";

describe("administrador com PIN obrigatório", () => {
  it("o administrador de antes do PIN precisa criar o PIN; outros perfis não", () => {
    expect(precisaCriarPin(PERFIL_INICIAL)).toBe(true);
    expect(precisaCriarPin(adicionarPerfil("Ana", "basico"))).toBe(false);
  });

  it("não cria administrador sem PIN e não deixa tirar o PIN do administrador", () => {
    expect(() => adicionarPerfil("Chefe", "admin")).toThrow(/PIN/);
    const novo = adicionarPerfil("Chefe", "admin", "5555");
    expect(novo.pin).toBeDefined();
    expect(() => definirPinDoPerfil(novo.id, null)).toThrow(/administrador/i);
    expect(() => definirPinDoPerfil(PERFIL_INICIAL.id, null)).toThrow();
  });
});

describe("sessão lembrada", () => {
  const admin = () => {
    definirPinDoPerfil(PERFIL_INICIAL.id, "1234");
    return perfis.value.find((p) => p.id === PERFIL_INICIAL.id)!;
  };

  it("por padrão a sessão fica até tocar em Sair (mesmo dias depois)", () => {
    expect(politicaPin.value).toBe("nunca");
    lembrarSessao(admin());
    expect(perfilDaSessao()?.id).toBe(PERFIL_INICIAL.id);
    expect(perfilDaSessao(Date.now() + 30 * 24 * 3600 * 1000)?.id).toBe(PERFIL_INICIAL.id);
    esquecerSessao();
    expect(perfilDaSessao()).toBeNull();
  });

  it("com 'depois de 12 horas', passou o prazo pede o PIN de novo", () => {
    mudarPoliticaPin("12h");
    lembrarSessao(admin());
    expect(perfilDaSessao(Date.now() + 11 * 3600 * 1000)).not.toBeNull();
    expect(perfilDaSessao(Date.now() + 13 * 3600 * 1000)).toBeNull();
  });

  it("com 'ao abrir o app', nada fica guardado no aparelho", () => {
    mudarPoliticaPin("abrir");
    lembrarSessao(admin());
    expect(perfilDaSessao()).not.toBeNull(); // enquanto o app está aberto
    expect(localStorage.getItem("sessao_perfil_app_direto")).toBeNull(); // mas não sobrevive ao fechar
  });

  it("a sessão do administrador sem PIN não vale (tem que criar o PIN primeiro)", () => {
    lembrarSessao(PERFIL_INICIAL);
    expect(perfilDaSessao()).toBeNull();
  });

  it("perfil removido não continua com sessão", () => {
    const p = adicionarPerfil("Zé", "basico");
    lembrarSessao(p);
    removerPerfil(p.id);
    expect(perfilDaSessao()).toBeNull();
  });

  void vi;
});

import { registros as registrosDaAuditoria, reiniciarAuditoria as zerarAuditoria } from "./auditoria";

describe("o que fica no registro de alterações", () => {
  it("criar e remover perfil, trocar PIN e mudar a sessão ficam registrados, sem nunca guardar o PIN", () => {
    zerarAuditoria();
    const p = adicionarPerfil("Lia", "basico", "7777");
    definirPinDoPerfil(p.id, "8888");
    mudarPoliticaPin("12h");
    removerPerfil(p.id);
    const textos = registrosDaAuditoria.value.map((r) => r.acao).join(" | ");
    expect(textos).toContain('Perfil "Lia" criado');
    expect(textos).toContain('PIN de "Lia"');
    expect(textos).toContain("Depois de 12 horas");
    expect(textos).toContain('Perfil "Lia" removido');
    expect(textos).not.toContain("7777");
    expect(textos).not.toContain("8888");
  });
});
