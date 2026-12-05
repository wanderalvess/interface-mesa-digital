import { signal } from "@preact/signals";
import { Botao } from "../componentes/Botao";
import { registrar } from "../mesaDireta/auditoria";
import {
  definirPinDoPerfil,
  escolherPerfil,
  lembrarSessao,
  PAPEIS_LOCAIS,
  perfis,
  pinValido,
  precisaCriarPin,
  verificarPin,
  type PerfilLocal,
} from "../mesaDireta/perfis";

const selecionado = signal<PerfilLocal | null>(null);
const pin = signal("");
const pin2 = signal("");
const erro = signal("");
const erros = signal(0);
const bloqueadoAte = signal(0);

const LIMITE_ERROS = 5;
const BLOQUEIO_MS = 30_000;

function rotuloDoPapel(papel: string): string {
  return PAPEIS_LOCAIS.find((p) => p.id === papel)?.rotulo ?? papel;
}

/** Só para teste: volta a tela de escolha ao começo (zera PIN digitado, erros e bloqueio). */
export function reiniciarEscolhaDePerfil(): void {
  limpar();
  erros.value = 0;
  bloqueadoAte.value = 0;
}

function limpar(): void {
  selecionado.value = null;
  pin.value = "";
  pin2.value = "";
  erro.value = "";
}

function entrar(p: PerfilLocal, aoPronto: () => void): void {
  escolherPerfil(p);
  lembrarSessao(p);
  registrar("Entrou no app", p.nome);
  limpar();
  aoPronto();
}

function tentar(p: PerfilLocal, aoPronto: () => void): void {
  if (Date.now() < bloqueadoAte.value) {
    erro.value = "Muitas tentativas. Espere um pouco e tente de novo.";
    return;
  }
  if (verificarPin(p, pin.value)) {
    erros.value = 0;
    entrar(p, aoPronto);
    return;
  }
  erros.value += 1;
  pin.value = "";
  if (erros.value >= LIMITE_ERROS) {
    bloqueadoAte.value = Date.now() + BLOQUEIO_MS;
    erros.value = 0;
    erro.value = "PIN incorreto várias vezes. Espere 30 segundos.";
  } else {
    erro.value = "PIN incorreto.";
  }
}

/** Administrador sem PIN: cria agora (obrigatório) e já entra. */
function criarPinDoAdmin(p: PerfilLocal, aoPronto: () => void): void {
  if (!pinValido(pin.value)) {
    erro.value = "O PIN precisa ter de 4 a 8 números.";
    return;
  }
  if (pin.value !== pin2.value) {
    erro.value = "Os dois PINs não são iguais.";
    return;
  }
  definirPinDoPerfil(p.id, pin.value);
  const atualizado = perfis.value.find((x) => x.id === p.id)!;
  entrar(atualizado, aoPronto);
}

/** Função fixa: o foco vai ao campo uma vez, quando ele aparece (e não a cada tecla, o que roubaria o foco do campo seguinte). */
function focarAoAparecer(el: HTMLInputElement | null): void {
  el?.focus();
}

function CampoPin({ id, rotulo, valor, aoDigitar, focar = false }: { id: string; rotulo: string; valor: string; aoDigitar: (v: string) => void; focar?: boolean }) {
  return (
    <div class="campo">
      <label class="campo-rotulo" for={id}>
        {rotulo}
      </label>
      <div class="campo-caixa">
        <input
          id={id}
          class="campo-entrada"
          type="password"
          inputMode="numeric"
          autocomplete="off"
          maxLength={8}
          value={valor}
          aria-label={rotulo}
          ref={focar ? focarAoAparecer : undefined}
          onInput={(e) => aoDigitar((e.target as HTMLInputElement).value.replace(/\D/g, ""))}
        />
      </div>
    </div>
  );
}

/** "Quem está usando?": escolhe o perfil e, se tiver PIN, pede o PIN antes de conectar. */
export function EscolherPerfil({ aoPronto, aoVoltar }: { aoPronto: () => void; aoVoltar: () => void }) {
  const p = selecionado.value;
  if (p && precisaCriarPin(p)) {
    return (
      <form
        class="login-campos"
        onSubmit={(e) => {
          e.preventDefault();
          criarPinDoAdmin(p, aoPronto);
        }}
      >
        <h2>Crie o PIN do administrador</h2>
        <p class="suave">O administrador precisa de um PIN (4 a 8 números) para abrir o app e mexer nas Configurações.</p>
        <CampoPin id="campo-pin-novo" rotulo="Novo PIN" valor={pin.value} aoDigitar={(v) => (pin.value = v)} focar />
        <CampoPin id="campo-pin-repetir" rotulo="Repita o PIN" valor={pin2.value} aoDigitar={(v) => (pin2.value = v)} />
        {erro.value && (
          <p class="suave" role="alert">
            {erro.value}
          </p>
        )}
        <Botao variante="primario" type="submit" class="login-entrar" disabled={pin.value.length < 4 || pin2.value.length < 4}>
          Salvar e entrar
        </Botao>
        <Botao onClick={limpar}>Voltar</Botao>
      </form>
    );
  }
  if (p) {
    return (
      <form
        class="login-campos"
        onSubmit={(e) => {
          e.preventDefault();
          tentar(p, aoPronto);
        }}
      >
        <h2>PIN de {p.nome}</h2>
        <CampoPin id="campo-pin-perfil" rotulo={`PIN de ${p.nome}`} valor={pin.value} aoDigitar={(v) => (pin.value = v)} focar />
        {erro.value && (
          <p class="suave" role="alert">
            {erro.value}
          </p>
        )}
        <Botao variante="primario" type="submit" class="login-entrar" disabled={pin.value.length < 4}>
          Entrar
        </Botao>
        <Botao onClick={limpar}>Outro perfil</Botao>
      </form>
    );
  }
  return (
    <div class="login-campos">
      <h2>Quem está usando?</h2>
      <ul class="perfis-lista" aria-label="Perfis">
        {perfis.value.map((perfil) => (
          <li key={perfil.id}>
            <button
              type="button"
              class="perfil-botao"
              onClick={() => {
                if (!perfil.pin && !precisaCriarPin(perfil)) entrar(perfil, aoPronto);
                else selecionado.value = perfil;
              }}
            >
              <strong>{perfil.nome}</strong>
              <span class="suave">
                {rotuloDoPapel(perfil.papel)}
                {perfil.pin ? " · PIN" : precisaCriarPin(perfil) ? " · criar PIN" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Botao onClick={aoVoltar}>Voltar</Botao>
    </div>
  );
}
