import { signal } from "@preact/signals";
import { Fader } from "../componentes/Fader";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import { idAux, idEnvioAux } from "../dominio/ids";
import { CANAIS, auxPermitidos } from "../dominio/retornos";
import { estadoLido, nomeDoCanal } from "../estado/mesa";
import { irPara, podeAbrir } from "../estado/roteador";
import { admin, permissoes } from "../estado/sessao";

const meuAux = signal(1);

/** O músico mexe só no próprio retorno: uma lista com um fader por instrumento e o volume geral no rodapé. */
export function MeuRetorno() {
  const liberados = auxPermitidos(permissoes.value, admin.value);
  const k = liberados.includes(meuAux.value) ? meuAux.value : (liberados[0] ?? 1);
  const lido = estadoLido.value;
  const pode = liberados.includes(k);

  return (
    <section class="tela meu-retorno" aria-labelledby="titulo-meu-retorno">
      <header class="tela-cabecalho linha">
        <div>
          <span class="suave">Meu retorno</span>
          <h1 id="titulo-meu-retorno">AUX {k}</h1>
        </div>
        {liberados.length > 1 && (
          <label class="campo-rotulo">
            Retorno{" "}
            <select class="seletor" value={k} aria-label="Escolher retorno" onChange={(e) => (meuAux.value = Number((e.target as HTMLSelectElement).value))}>
              {liberados.map((n) => (
                <option key={n} value={n}>
                  AUX {n}
                </option>
              ))}
            </select>
          </label>
        )}
        {podeAbrir("retornos") && (
          <button type="button" class="botao" onClick={() => irPara("retornos")}>
            Retornos
          </button>
        )}
      </header>

      {!pode && <p class="vazio">Seu perfil não tem retornos liberados.</p>}
      <ul class="envios envios-deitados" aria-label="Volumes dos instrumentos no retorno">
        {Array.from({ length: CANAIS }, (_, i) => i + 1).map((c) => (
          <li key={`${k}-${c}`} class="envio">
            <span class="envio-nome">
              <small class="suave">CH {c}</small> {nomeDoCanal(c)}
            </span>
            <Fader id={idEnvioAux(c, k)} rotulo={`Envio do CH ${c} para o AUX ${k}`} max={1200} mascaraPre texto={envioParaDbTexto} desabilitado={!pode || !lido} />
          </li>
        ))}
      </ul>

      <footer class="meu-retorno-geral cartao">
        <span>Volume geral</span>
        <Fader id={idAux(k, "master_fader")} rotulo="Volume geral do retorno" max={1300} texto={faderParaDbTexto} desabilitado={!pode || !lido} />
      </footer>
    </section>
  );
}
