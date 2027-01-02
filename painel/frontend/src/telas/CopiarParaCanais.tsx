import { NumeroDoCanal } from "../componentes/NumeroDoCanal";
import { signal } from "@preact/signals";
import { useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { Modal } from "../componentes/Modal";
import { PARTES_COPIA, planejarCopia, type Escrita, type ParteCopia } from "../dominio/copiaCanal";
import { canaisVisiveis, podeNoCanalTela } from "../dominio/mixer";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { lerValor, nomeDoCanal, rotuloDoCanal } from "../estado/mesa";
import { admin, permissoes } from "../estado/sessao";

/** Última cópia feita, para o Desfazer. Um nível, como nos presets. */
export const ultimaCopia = signal<{ de: number; escritas: Escrita[] } | null>(null);

export function desfazerUltimaCopia(): void {
  const u = ultimaCopia.value;
  if (!u) return;
  for (const e of u.escritas) if (e.anterior !== undefined) definir(e.id, e.anterior);
  mostrarAviso(`Cópia do CH ${u.de} desfeita.`, "sucesso", 2500);
  ultimaCopia.value = null;
}

/** Copia EQ, gate e compressor (e, se marcar, ganho e pan) do canal `origem` para vários canais de uma vez. */
export function CopiarParaCanais({ origem, aoFechar }: { origem: number; aoFechar: () => void }) {
  const eAdmin = admin.value;
  const perms = permissoes.value;
  const destinosPossiveis = canaisVisiveis(perms, eAdmin).filter((c) => c !== origem && podeNoCanalTela(perms, eAdmin, c).ver);
  const [partes, setPartes] = useState<ParteCopia[]>(PARTES_COPIA.filter((p) => p.padrao).map((p) => p.id));
  const [destinos, setDestinos] = useState<number[]>([]);

  const alternar = <T,>(lista: T[], x: T): T[] => (lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x]);
  const plano = planejarCopia(origem, destinos, partes, lerValor, (c) => podeNoCanalTela(perms, eAdmin, c));

  const copiar = () => {
    if (plano.length === 0) return;
    for (const e of plano) definir(e.id, e.valor);
    ultimaCopia.value = { de: origem, escritas: plano };
    mostrarAviso(`Copiado do ${rotuloDoCanal(origem)} para ${destinos.length} ${destinos.length === 1 ? "canal" : "canais"}. Dá para desfazer.`, "sucesso", 4000);
    aoFechar();
  };

  return (
    <Modal
      aberto
      larga
      titulo={`Copiar do ${rotuloDoCanal(origem)} para outros canais`}
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" disabled={plano.length === 0} onClick={copiar}>
            Copiar
          </Botao>
        </>
      }
    >
      <fieldset class="copia-grupo">
        <legend>O que copiar</legend>
        {PARTES_COPIA.map((p) => {
          const pode = eAdmin || (p.permissao === "eq" ? perms.equalizador : p.permissao === "dinamica" ? perms.dinamica : p.permissao === "preamp" ? perms.preamp : perms.ajustes_canal) === true;
          return (
            <label key={p.id} class="copia-opcao">
              <input type="checkbox" checked={partes.includes(p.id)} disabled={!pode} onChange={() => setPartes(alternar(partes, p.id))} />
              <span>
                <strong>{p.rotulo}</strong> <span class="suave">{p.dica}</span>
              </span>
            </label>
          );
        })}
        <p class="suave">O 48 V e o corta-graves nunca são copiados.</p>
      </fieldset>
      <fieldset class="copia-grupo">
        <legend>Para quais canais</legend>
        <div class="linha">
          <Botao variante="fantasma" onClick={() => setDestinos(destinosPossiveis)}>
            Todos
          </Botao>
          <Botao variante="fantasma" onClick={() => setDestinos([])}>
            Nenhum
          </Botao>
        </div>
        <div class="protecao-grade">
          {destinosPossiveis.map((c) => (
            <button key={c} type="button" class="botao botao-alternar protecao-canal" aria-pressed={destinos.includes(c)} aria-label={`Canal ${c} ${nomeDoCanal(c)}`} onClick={() => setDestinos(alternar(destinos, c))}>
              <NumeroDoCanal c={c} />
            </button>
          ))}
        </div>
      </fieldset>
      <p role="status">{plano.length === 0 ? "Marque o que copiar e os canais de destino." : `Isto escreve ${plano.length} valores em ${destinos.length} ${destinos.length === 1 ? "canal" : "canais"}.`}</p>
    </Modal>
  );
}
