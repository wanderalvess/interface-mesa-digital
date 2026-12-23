import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
const aberta = vi.hoisted(() => ({ valor: true }));
vi.mock("./controlador", () => ({ enviar: (m: unknown) => enviarFalso(m), conexaoAberta: () => aberta.valor, AVISO_SEM_CONEXAO: "sem conexão" }));

import { IDS_GEQ_MASTER_ON, idGeqAux, idGeqAuxOn, idGeqMaster } from "../dominio/ids";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { reiniciarComandos } from "./comandos";
import { aplicarCorte, desfazerCorte, montarPlano, mudadosDepois, ultimoCorte } from "./cortesMicrofonia";
import { estadoLido, modoDemo, valorDe } from "./mesa";

const TOM = [{ freq: 2480, db: -20 }]; // banda 11 (2,5 kHz)
const enviados = () => enviarFalso.mock.calls.map((c) => c[0] as { id: number; valor: number }).map((m) => [m.id, m.valor]);
const limparEnvios = () => {
  enviarFalso.mockClear();
  reiniciarComandos(); // sem o intervalo de 40 ms entre escritas no mesmo ID
};

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("admin");
  aberta.valor = true;
  for (let b = 1; b <= 15; b++) {
    valorDe(idGeqAux(2, b)).value = 500;
    valorDe(idGeqMaster("l", b)).value = 500;
    valorDe(idGeqMaster("r", b)).value = 500;
  }
  valorDe(idGeqAuxOn(2)).value = 1;
  IDS_GEQ_MASTER_ON.forEach((id) => (valorDe(id).value = 1));
  limparEnvios();
});
afterEach(limparEstado);

describe("aplicar o corte", () => {
  it("montar a prévia não escreve nada", () => {
    montarPlano(2, TOM);
    montarPlano("principal", TOM);
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(ultimoCorte.value).toBeNull();
  });

  it("AUX: escreve só a banda do corte e desfaz no valor exato", () => {
    valorDe(idGeqAux(2, 11)).value = 513;
    expect(aplicarCorte(montarPlano(2, TOM), false)).toBe("ok");
    expect(enviados()).toEqual([[idGeqAux(2, 11), 483]]);
    limparEnvios();
    expect(desfazerCorte()).toBe("ok");
    expect(enviados()).toEqual([[idGeqAux(2, 11), 513]]);
    expect(desfazerCorte()).toBe("nada"); // um nível só
  });

  it("saída principal: L e R partem cada um do seu valor e voltam cada um ao seu", () => {
    valorDe(idGeqMaster("r", 11)).value = 540;
    expect(aplicarCorte(montarPlano("principal", TOM), false)).toBe("ok");
    expect(enviados()).toEqual([[idGeqMaster("l", 11), 470], [idGeqMaster("r", 11), 510]]);
    limparEnvios();
    expect(desfazerCorte()).toBe("ok");
    expect(enviados().sort()).toEqual([[idGeqMaster("l", 11), 500], [idGeqMaster("r", 11), 540]].sort());
  });

  it("se alguém mexeu entre a prévia e o toque, não escreve nada", () => {
    const plano = montarPlano(2, TOM);
    valorDe(idGeqAux(2, 3)).value = 560;
    expect(aplicarCorte(plano, false)).toBe("mudou");
    const outro = montarPlano(2, TOM);
    valorDe(idGeqAuxOn(2)).value = 0;
    expect(aplicarCorte(outro, true)).toBe("mudou");
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(ultimoCorte.value).toBeNull();
  });

  it("sem conexão, sem leitura ou sem corte possível não escreve", () => {
    const plano = montarPlano(2, TOM);
    aberta.valor = false;
    expect(aplicarCorte(plano, false)).toBe("sem_conexao");
    aberta.valor = true;
    estadoLido.value = false;
    expect(aplicarCorte(plano, false)).toBe("sem_conexao");
    estadoLido.value = true;
    expect(aplicarCorte(montarPlano(2, [{ freq: 18000, db: -10 }]), true)).toBe("sem_cortes");
    valorDe(idGeqAuxOn(2)).value = undefined;
    expect(aplicarCorte(montarPlano(2, TOM), true)).toBe("mudou");
    expect(enviarFalso).not.toHaveBeenCalled();
  });
});

describe("GEQ desligado", () => {
  beforeEach(() => (valorDe(idGeqAuxOn(2)).value = 0));

  it("só liga se a pessoa confirmou, depois do corte; desfazer desliga antes de devolver a banda", () => {
    expect(aplicarCorte(montarPlano(2, TOM), false)).toBe("geq_desligado");
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(aplicarCorte(montarPlano(2, TOM), true)).toBe("ok");
    expect(enviados()).toEqual([[idGeqAux(2, 11), 470], [idGeqAuxOn(2), 1]]);
    limparEnvios();
    expect(desfazerCorte()).toBe("ok");
    expect(enviados()).toEqual([[idGeqAuxOn(2), 0], [idGeqAux(2, 11), 500]]);
  });

  it("saída com um lado só desligado: liga só esse lado", () => {
    valorDe(IDS_GEQ_MASTER_ON[1]!).value = 0;
    expect(aplicarCorte(montarPlano("principal", TOM), true)).toBe("ok");
    expect(enviados()).toEqual([[idGeqMaster("l", 11), 470], [idGeqMaster("r", 11), 470], [IDS_GEQ_MASTER_ON[1]!, 1]]);
  });

  it("outra banda ajustada depois de ligar também conta: 'resto' deixa o GEQ ligado e 'tudo' não mexe na banda alheia", () => {
    aplicarCorte(montarPlano(2, TOM), true);
    valorDe(idGeqAux(2, 5)).value = 450;
    limparEnvios();
    expect(desfazerCorte()).toBe("mudou");
    expect(enviarFalso).not.toHaveBeenCalled();
    const guardado = ultimoCorte.value;
    expect(desfazerCorte("resto")).toBe("ok");
    expect(enviados()).toEqual([[idGeqAux(2, 11), 500]]);
    valorDe(idGeqAux(2, 11)).value = 470;
    ultimoCorte.value = guardado;
    limparEnvios();
    expect(desfazerCorte("tudo")).toBe("ok");
    expect(enviados()).toEqual([[idGeqAuxOn(2), 0], [idGeqAux(2, 11), 500]]);
  });
});

describe("desfazer com mudança de outra pessoa", () => {
  const DOIS = [{ freq: 2480, db: -20 }, { freq: 640, db: -25 }]; // bandas 11 e 8

  it("avisa, mostra a banda e não sobrescreve em silêncio", () => {
    aplicarCorte(montarPlano(2, DOIS), false);
    valorDe(idGeqAux(2, 11)).value = 520;
    limparEnvios();
    expect(mudadosDepois(ultimoCorte.value!).map((i) => i.banda)).toEqual([11]);
    expect(desfazerCorte()).toBe("mudou");
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(ultimoCorte.value).not.toBeNull();
    expect(desfazerCorte("resto")).toBe("ok");
    expect(enviados()).toEqual([[idGeqAux(2, 8), 500]]);
    expect(valorDe(idGeqAux(2, 11)).value).toBe(520);
  });

  it("sem conexão guarda o desfazer para depois", () => {
    aplicarCorte(montarPlano(2, TOM), false);
    aberta.valor = false;
    expect(desfazerCorte()).toBe("sem_conexao");
    expect(ultimoCorte.value).not.toBeNull();
  });

  it("um corte feito na demonstração nunca é desfeito na mesa de verdade", () => {
    modoDemo.value = true;
    aplicarCorte(montarPlano(2, TOM), false);
    expect(ultimoCorte.value).not.toBeNull();
    modoDemo.value = false;
    expect(ultimoCorte.value).toBeNull();
    expect(desfazerCorte("tudo")).toBe("nada");
  });
});
