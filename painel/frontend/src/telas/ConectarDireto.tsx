import { signal } from "@preact/signals";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { IlustracaoMesa, Marca } from "./Ilustracao";
import { EscolherPerfil } from "./EscolherPerfil";
import { LateralMarca } from "./Login";
import { registrar } from "../mesaDireta/auditoria";
import { procurarMesa, type MesaAchada } from "../mesaDireta/procurar";
import { problemaDeRede } from "../mesaDireta/rede";
import { escolherPerfil, perfilDaSessao } from "../mesaDireta/perfis";
import { SeletorTema } from "../componentes/SeletorTema";
import { estadoWs, iniciarSessao, pararTempoReal, tentativaWs } from "../estado/controlador";
import { cenasLocal, esquecerCenaDaDemo } from "../estado/cenasLocal";
import { demoDireto, desativarModoDireto, ipDireto, ipValido, SO_DIRETO, ativarModoDireto } from "../estado/modoDireto";

const texto = signal(ipDireto.peek());
/** Conexão que espera a pessoa escolher o perfil (e digitar o PIN, se tiver). */
const acaoPendente = signal<(() => void) | null>(null);

/** Se a sessão do perfil ainda vale, entra direto; senão pergunta quem está usando (e pede o PIN). */
function comPerfil(acao: () => void): void {
  const lembrado = perfilDaSessao();
  if (lembrado) {
    escolherPerfil(lembrado);
    registrar("Entrou no app (sessão lembrada)", lembrado.nome);
    acao();
    return;
  }
  acaoPendente.value = acao;
}

function conectar(e: Event): void {
  e.preventDefault();
  if (!ipValido(texto.value)) return;
  comPerfil(() => {
    demoDireto.value = false;
    void cenasLocal.cenas(); // a cena em uso é a da mesa real, não a da demonstração
    ativarModoDireto(texto.value);
    iniciarSessao(true);
  });
}

/** Abre o app com uma mesa simulada: dá para ver todas as telas sem a mesa e sem derrubar o painel do PC. */
function verDemonstracao(): void {
  comPerfil(() => {
    esquecerCenaDaDemo();
    demoDireto.value = true;
    void cenasLocal.cenas(); // sem isto, o Início mostraria a cena em uso da mesa real
    ativarModoDireto(texto.value && ipValido(texto.value) ? texto.value : ipDireto.value);
    iniciarSessao(true);
  });
}

const procurando = signal(false);
const achado = signal("");

const descrever = (m: MesaAchada): string => `${m.modelo ? `${m.modelo} em ` : ""}${m.ip}`;

/** Procura na rede em que o celular está; se achar, preenche o campo. */
async function procurar(): Promise<void> {
  procurando.value = true;
  achado.value = "";
  try {
    const r = await procurarMesa(ipValido(texto.value) ? texto.value : null);
    if (r.length === 0) {
      achado.value =
        problemaDeRede() ??
        "Não achei a mesa. Confira se ela está ligada e se este aparelho está no Wi-Fi dela (o nome começa com AXIOS) ou no do roteador ligado a ela. Se souber o endereço, digite-o acima.";
    } else {
      texto.value = r[0]!.ip;
      const outras = r.slice(1).map(descrever).join(", ");
      achado.value = `Achei a mesa: ${descrever(r[0]!)} (${r[0]!.onde}). Toque em Conectar.${outras ? ` Também respondeu: ${outras}.` : ""}`;
    }
  } finally {
    procurando.value = false;
  }
}

/** Tela inicial do modo direto: endereço da mesa e o aviso de que o painel do PC vai desconectar. */
export function ConectarDireto() {
  const tentando = estadoWs.value === "conectando" || estadoWs.value === "reconectando";
  const valido = ipValido(texto.value);
  const escolhendo = acaoPendente.value !== null;
  const semWifi = tentando ? problemaDeRede() : null;
  return (
    <div class="login">
      <LateralMarca direto />
      <main class="login-lado">
        <SeletorTema class="login-tema" />
        <div class="login-caixa">
          <div class="login-ilustracao-celular">
            <IlustracaoMesa animada />
          </div>
          <div class="login-marca-celular">
            <Marca tamanho={30} />
            <span>Painel Mesa AXIOS 24S</span>
          </div>
          <h1>Conectar à mesa</h1>
          <p class="suave">Modo direto: este aparelho fala com a mesa sem precisar do PC do painel.</p>
          {escolhendo ? (
            <EscolherPerfil
              aoPronto={() => {
                const acao = acaoPendente.peek();
                acaoPendente.value = null;
                acao?.();
              }}
              aoVoltar={() => (acaoPendente.value = null)}
            />
          ) : (
          <form class="login-campos" onSubmit={conectar}>
            <CampoTexto
              rotulo="Endereço da mesa"
              value={texto.value}
              onInput={(e) => (texto.value = (e.target as HTMLInputElement).value)}
              inputMode="decimal"
              placeholder="172.14.45.1"
              autocomplete="off"
              disabled={tentando}
            />
            {!valido && texto.value !== "" && <p class="suave">Use quatro números de 0 a 255 separados por ponto.</p>}
            {tentando ? (
              <>
                <p class="login-esperando" role="status">
                  <span class="login-pulsa" aria-hidden="true" />
                  <span>
                    Procurando a mesa em {ipDireto.value}…
                    {semWifi ? (
                      <small>{semWifi}</small>
                    ) : (
                      tentativaWs.value > 1 && <small>Tentativa {tentativaWs.value}. Se demorar, toque em Cancelar e em Procurar a mesa: o endereço pode ser outro.</small>
                    )}
                  </span>
                </p>
                {/* key: sem ela o Preact reaproveita este botão como o "Conectar" (type=submit) e o clique que cancela acaba enviando o formulário e reconecta. */}
                <Botao key="cancelar" onClick={() => pararTempoReal()}>Cancelar</Botao>
              </>
            ) : (
              <>
                <Botao key="conectar" variante="primario" type="submit" class="login-entrar" disabled={!valido}>
                  Conectar
                </Botao>
                <Botao key="procurar" ocupado={procurando.value} onClick={() => void procurar()}>
                  Procurar a mesa
                </Botao>
                {achado.value && <p class="suave" role="status">{achado.value}</p>}
              </>
            )}
          </form>
          )}
          <div class="nota-controle" role="note">
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
              <circle cx="10" cy="10" r="8" />
              <path d="M10 9v5M10 6.2v.1" />
            </svg>
            <p>
              <strong>Até dois aparelhos juntos.</strong> Com a mesa no firmware 1.0.3, este app e o painel do PC (ou o app original) ficam conectados ao mesmo tempo. Mais de dois ainda não foi testado. Com firmware anterior, quem conecta derruba o outro.
            </p>
          </div>
          {!tentando && !escolhendo && (
            <button type="button" class="link" onClick={verDemonstracao}>
              Ver o app sem a mesa (demonstração)
            </button>
          )}
          {!SO_DIRETO && !tentando && !escolhendo && (
            <button type="button" class="link" onClick={() => desativarModoDireto()}>
              Voltar ao login do painel do PC
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
