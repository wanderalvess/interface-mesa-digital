import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ids from "../api/gerado/ids-protocolo.json";
import type { MensagemCliente, MensagemServidor } from "../api/tipos";
import { idCanal, idEnvioAux, IDS_GEQ_INSERT_CANAL } from "../dominio/ids";
import { perfilAtivo, reiniciarPerfis, usuarioDoPerfil, type PapelLocal } from "./perfis";
import { recusaDoPerfil } from "./permissoesComando";
import { ID_CANAL_SELECIONADO } from "./quadros";
import { TransporteDireto } from "./transporte";

const de = (papel: PapelLocal) => usuarioDoPerfil({ id: papel, nome: papel, papel });
const definir = (id: number, valor = 0): MensagemCliente => ({ tipo: "definir", id, valor });
const tipos = Object.keys(ids.canal);

describe("recusaDoPerfil: as mesmas regras do servidor", () => {
  it("voluntário só mexe em volume, mute e solo dos canais", () => {
    const livres = tipos.filter((t) => recusaDoPerfil(definir(idCanal(3, t)), de("basico")) === null);
    expect(livres.sort()).toEqual(["fader", "mute", "solo", "solo2"]);
    expect(recusaDoPerfil(definir(IDS_GEQ_INSERT_CANAL[0]!), de("basico"))).not.toBeNull();
    expect(recusaDoPerfil(definir(ID_CANAL_SELECIONADO, 3), de("basico"))).not.toBeNull();
    for (const m of [{ tipo: "eq_canal_zerar_ganhos", canal: 3 }, { tipo: "rta_mesa", canal: 3 }, { tipo: "gr_mesa", canal: 3 }] as MensagemCliente[]) {
      expect(recusaDoPerfil(m, de("basico"))).not.toBeNull();
      expect(recusaDoPerfil(m, de("operador"))).toBeNull();
    }
  });

  it("operador e administrador continuam mexendo em tudo do canal; quem só olha, em nada", () => {
    for (const t of tipos) {
      expect(recusaDoPerfil(definir(idCanal(3, t)), de("operador"))).toBeNull();
      expect(recusaDoPerfil(definir(idCanal(3, t)), de("admin"))).toBeNull();
      expect(recusaDoPerfil(definir(idCanal(3, t)), de("leitura"))).not.toBeNull();
    }
    expect(recusaDoPerfil(definir(idEnvioAux(3, 2)), de("operador"))).toBeNull();
  });
});

describe("no transporte direto, ver não libera escrita", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    reiniciarPerfis();
  });

  it("voluntário: EQ, gate, compressor e medições não chegam à mesa; a tela volta ao valor real; o volume passa", async () => {
    const msgs: MensagemServidor[] = [];
    const t = new TransporteDireto({ ip: "1.1.1.1", demo: true, aoMensagem: (m) => msgs.push(m), aoEstado: () => {} });
    t.iniciar();
    await vi.advanceTimersByTimeAsync(8000);
    perfilAtivo.value = { id: "v", nome: "Ana", papel: "basico" };
    const alvos = [idCanal(2, "gate"), idCanal(2, "compressor"), idCanal(2, "eq_ganho_1"), idCanal(2, "hp_freq")];
    const antes = alvos.map((id) => t.mesa.obter(id));
    msgs.length = 0;
    alvos.forEach((id, i) => t.enviar(definir(id, (antes[i] ?? 0) ^ 1)));
    expect(msgs.filter((m) => m.tipo === "erro_permissao")).toHaveLength(alvos.length);
    alvos.forEach((id, i) => expect(msgs).toContainEqual({ tipo: "mudanca", id, valor: antes[i] }));
    t.enviar({ tipo: "eq_canal_zerar_ganhos", canal: 2 });
    t.enviar({ tipo: "gr_mesa", canal: 2 });
    t.enviar({ tipo: "rta_mesa", canal: 2 });
    await vi.advanceTimersByTimeAsync(500);
    expect(alvos.map((id) => t.mesa.obter(id))).toEqual(antes);
    expect(t.mesa.obter(ID_CANAL_SELECIONADO)).toBe(0);
    t.enviar(definir(idCanal(2, "fader"), 700));
    await vi.advanceTimersByTimeAsync(300);
    expect(t.mesa.obter(idCanal(2, "fader"))).toBe(700);
    t.parar();
  });
});
