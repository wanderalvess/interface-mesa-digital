import { signal } from "@preact/signals";
import { Botao } from "../componentes/Botao";
import { escolherPerfil, PAPEIS_LOCAIS, perfis, verificarPin, type PerfilLocal } from "../mesaDireta/perfis";

const selecionado = signal<PerfilLocal | null>(null);
const pin = signal("");
const erro = signal("");
const erros = signal(0);
const bloqueadoAte = signal(0);

const LIMITE_ERROS = 5;
const BLOQUEIO_MS = 30_000;

function rotuloDoPapel(papel: string): string {
  return PAPEIS_LOCAIS.find((p) => p.id === papel)?.rotulo ?? papel;
}

function limpar(): void {
  selecionado.value = null;
  pin.value = "";
  erro.value = "";
}

function tentar(p: PerfilLocal, aoPronto: () => void): void {
  if (Date.now() < bloqueadoAte.value) {
    erro.value = "Muitas tentativas. Espere um pouco e tente de novo.";
    return;
  }
  if (verificarPin(p, pin.value)) {
    erros.value = 0;
    escolherPerfil(p);
    limpar();
    aoPronto();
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

/** "Quem está usando?": escolhe o perfil e, se tiver PIN, pede o PIN antes de conectar. */
export function EscolherPerfil({ aoPronto, aoVoltar }: { aoPronto: () => void; aoVoltar: () => void }) {
  const p = selecionado.value;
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
        <div class="campo">
          <label class="campo-rotulo" for="campo-pin-perfil">
            PIN
          </label>
          <div class="campo-caixa">
            <input
              id="campo-pin-perfil"
              class="campo-entrada"
              type="password"
              inputMode="numeric"
              autocomplete="off"
              maxLength={8}
              value={pin.value}
              aria-label={`PIN de ${p.nome}`}
              ref={(el) => el?.focus()}
              onInput={(e) => (pin.value = (e.target as HTMLInputElement).value.replace(/\D/g, ""))}
            />
          </div>
        </div>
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
                if (!perfil.pin) {
                  escolherPerfil(perfil);
                  aoPronto();
                } else {
                  selecionado.value = perfil;
                }
              }}
            >
              <strong>{perfil.nome}</strong>
              <span class="suave">{rotuloDoPapel(perfil.papel)}{perfil.pin ? " · PIN" : ""}</span>
            </button>
          </li>
        ))}
      </ul>
      <Botao onClick={aoVoltar}>Voltar</Botao>
    </div>
  );
}
