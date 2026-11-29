import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { SeletorTema } from "../componentes/SeletorTema";
import { definirPinInicial, erroSetup, pinConfirma, pinNovo, salvandoPin, setup } from "../estado/onboarding";
import { Marca } from "./Ilustracao";
import { LateralMarca } from "./Login";

const soNumeros = (e: Event) => (e.target as HTMLInputElement).value.replace(/\D+/g, "").slice(0, 6);

/** Primeira vez que o programa abre: a pessoa escolhe o PIN do administrador. */
export function PrimeiroAcesso() {
  const local = setup.value.local;
  return (
    <div class="login">
      <LateralMarca />
      <main class="login-lado">
        <SeletorTema class="login-tema" />
        <div class="login-caixa">
          <div class="login-marca-celular">
            <Marca tamanho={30} />
            <span>Painel Mesa AXIOS 24S</span>
          </div>
          <h1>Bem-vindo!</h1>
          {local ? (
            <form
              class="login-campos"
              onSubmit={(e) => {
                e.preventDefault();
                void definirPinInicial();
              }}
            >
              <p class="suave">Vamos começar. Crie o PIN do administrador: são 6 números que só você vai saber. É com ele que você entra no painel.</p>
              <CampoTexto
                rotulo="Crie um PIN de 6 números"
                icone="cadeado"
                name="pin-novo"
                type="password"
                inputMode="numeric"
                autocomplete="new-password"
                maxLength={6}
                revelavel
                value={pinNovo.value}
                onInput={(e) => (pinNovo.value = soNumeros(e))}
                required
              />
              <CampoTexto
                rotulo="Repita o PIN"
                icone="cadeado"
                name="pin-confirma"
                type="password"
                inputMode="numeric"
                autocomplete="new-password"
                maxLength={6}
                value={pinConfirma.value}
                onInput={(e) => (pinConfirma.value = soNumeros(e))}
                required
              />
              {erroSetup.value && (
                <p class="login-erro" role="alert">
                  {erroSetup.value}
                </p>
              )}
              <Botao variante="primario" type="submit" class="login-entrar" ocupado={salvandoPin.value} disabled={pinNovo.value.length !== 6 || pinConfirma.value.length !== 6}>
                Criar PIN e entrar
              </Botao>
              <p class="login-dica">Depois você cria os outros usuários (operador, músico…) na tela Sistema.</p>
            </form>
          ) : (
            <p class="suave" role="status">
              Este painel ainda não foi configurado. A configuração inicial só pode ser feita no computador onde o programa está instalado. Abra a Mesa Digital lá e crie o PIN; depois volte aqui.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
