import { useEffect } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { ativarModoDireto, ipDireto } from "../estado/modoDireto";
import { CampoTexto } from "../componentes/CampoTexto";
import { SeletorTema } from "../componentes/SeletorTema";
import { SeloStatus } from "../componentes/SeloStatus";
import { PIN_MAX } from "../dominio/pin";
import {
  ajudaSenhaAberta,
  apagarDigitoPin,
  colarPin,
  digitarPin,
  entrando,
  entrarComPin,
  entrarComSenha,
  entrarSemPin,
  erroLogin,
  limparPin,
  manterConectado,
  modoLogin,
  pinDigitado,
  podeEnviarPin,
  podeEnviarSenha,
  reiniciarLogin,
  senhaDigitada,
  trocarModo,
  usuarioDigitado,
  cancelarPedido,
  codigoMusico,
  nomeMusico,
  pedidoMusico,
  pedirAcessoMusico,
  podePedirAcesso,
} from "../estado/login";
import { setup } from "../estado/onboarding";
import { conexaoPublica, iniciarConsultaPublica, versaoPainel } from "../estado/statusPublico";
import { IlustracaoMesa, Marca } from "./Ilustracao";

const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

const valorDe = (e: Event) => (e.target as HTMLInputElement).value;

function Mantido() {
  return (
    <label class="login-marcar">
      <input type="checkbox" checked={manterConectado.value} onChange={(e) => (manterConectado.value = (e.target as HTMLInputElement).checked)} />
      <span>Manter conectado neste aparelho (30 dias)</span>
    </label>
  );
}

function Erro() {
  return erroLogin.value ? (
    <p class="login-erro" role="alert">
      {erroLogin.value}
    </p>
  ) : null;
}

function FormSenha() {
  return (
    <form
      class="login-campos"
      onSubmit={(e) => {
        e.preventDefault();
        void entrarComSenha();
      }}
    >
      <CampoTexto
        rotulo="Usuário"
        icone="usuario"
        name="username"
        autocomplete="username"
        placeholder="ex.: admin ou operador"
        value={usuarioDigitado.value}
        onInput={(e) => (usuarioDigitado.value = valorDe(e))}
        required
      />
      <CampoTexto
        rotulo="Senha"
        icone="cadeado"
        name="password"
        type="password"
        revelavel
        autocomplete="current-password"
        value={senhaDigitada.value}
        onInput={(e) => (senhaDigitada.value = valorDe(e))}
        required
      />
      <Erro />
      <Mantido />
      <Botao variante="primario" type="submit" class="login-entrar" ocupado={entrando.value} disabled={!podeEnviarSenha() && !entrando.value}>
        Entrar
      </Botao>
      <div class="login-links">
        <button type="button" class="link" aria-expanded={ajudaSenhaAberta.value} onClick={() => (ajudaSenhaAberta.value = !ajudaSenhaAberta.value)}>
          Esqueci a senha
        </button>
        <button type="button" class="link" onClick={() => trocarModo("pin")}>
          Entrar com PIN
        </button>
      </div>
      {ajudaSenhaAberta.value && (
        <p class="login-ajuda" role="note">
          Peça a um administrador do painel para redefinir a sua senha (tela Sistema, em Usuários). Por aqui não dá para trocar, para que ninguém de fora consiga entrar.
        </p>
      )}
    </form>
  );
}

function FormPin() {
  // Teclado do aparelho: dígitos, Backspace, Enter e Esc.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) digitarPin(e.key);
      else if (e.key === "Backspace") apagarDigitoPin();
      else if (e.key === "Escape") limparPin();
      else if (e.key === "Enter") void entrarComPin();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, []);

  const n = pinDigitado.value.length;
  return (
    <div class="login-pin">
      <div class="pin-pontos" role="img" aria-label={`${n} ${n === 1 ? "dígito digitado" : "dígitos digitados"}`}>
        {Array.from({ length: PIN_MAX }, (_, i) => (
          <span key={i} class={i < n ? "pin-ponto pin-ponto-cheio" : "pin-ponto"} />
        ))}
      </div>
      <p class="login-dica">De 4 a 6 dígitos</p>
      <div class="pin-teclado" role="group" aria-label="Teclado numérico">
        {TECLAS.map((d) => (
          <button key={d} type="button" class="pin-tecla" onClick={() => digitarPin(d)} aria-label={d}>
            {d}
          </button>
        ))}
        <button type="button" class="pin-tecla pin-tecla-acao" onClick={limparPin} aria-label="Limpar tudo">
          C
        </button>
        <button type="button" class="pin-tecla" onClick={() => digitarPin("0")} aria-label="0">
          0
        </button>
        <button type="button" class="pin-tecla pin-tecla-acao" onClick={apagarDigitoPin} aria-label="Apagar o último dígito">
          ⌫
        </button>
      </div>
      <input
        class="so-leitor"
        aria-label="Colar o PIN"
        inputMode="numeric"
        tabIndex={-1}
        value=""
        onPaste={(e) => {
          e.preventDefault();
          colarPin(e.clipboardData?.getData("text") ?? "");
        }}
      />
      <Erro />
      <Mantido />
      <Botao variante="primario" class="login-entrar" ocupado={entrando.value} disabled={!podeEnviarPin() && !entrando.value} onClick={() => void entrarComPin()}>
        Entrar com PIN
      </Botao>
      <div class="login-links">
        <button type="button" class="link" onClick={() => trocarModo("senha")}>
          Usar usuário e senha
        </button>
      </div>
    </div>
  );
}

function FormMusico() {
  const p = pedidoMusico.value;
  if (p) {
    return (
      <div class="login-campos" role="status">
        <p class="login-esperando">
          <strong>Pedido enviado.</strong> Peça para o operador aprovar no painel dele (tela Retornos). Esta tela entra sozinha assim que ele aprovar.
        </p>
        <Botao onClick={cancelarPedido}>Cancelar o pedido</Botao>
      </div>
    );
  }
  return (
    <form
      class="login-campos"
      onSubmit={(e) => {
        e.preventDefault();
        void pedirAcessoMusico();
      }}
    >
      <CampoTexto rotulo="Seu nome" icone="usuario" name="nome" autocomplete="name" maxLength={30} placeholder="ex.: Ana (baixo)" value={nomeMusico.value} onInput={(e) => (nomeMusico.value = valorDe(e))} required />
      <CampoTexto
        rotulo="Código do monitor (4 números)"
        icone="cadeado"
        name="codigo"
        inputMode="numeric"
        autocomplete="off"
        maxLength={4}
        value={codigoMusico.value}
        onInput={(e) => (codigoMusico.value = valorDe(e).replace(/\D+/g, "").slice(0, 4))}
        required
      />
      <p class="login-dica">O código aparece na tela do operador, em Retornos.</p>
      <Erro />
      <Botao variante="primario" type="submit" class="login-entrar" ocupado={entrando.value} disabled={!podePedirAcesso() && !entrando.value}>
        Pedir acesso
      </Botao>
      <div class="login-links">
        <button type="button" class="link" onClick={() => trocarModo("senha")}>
          Entrar com usuário e senha
        </button>
      </div>
    </form>
  );
}

/** Coluna da marca (some no celular), compartilhada com a tela de primeiro acesso. */
export function LateralMarca({ direto = false }: { direto?: boolean } = {}) {
  return (
    <aside class="login-marca">
      <div class="login-marca-topo">
        <Marca />
        <span class="login-marca-nome">Painel Mesa AXIOS 24S</span>
      </div>
      <div class="login-marca-meio">
        <h2>{direto ? "Controle a mesa do culto direto do celular." : "Controle a mesa do culto de qualquer aparelho."}</h2>
        <ul>
          <li>Mixer, retornos, EQ e grupos</li>
          {direto ? (
            <>
              <li>Sem precisar do PC do painel</li>
              <li>Celular na mesma rede da mesa</li>
            </>
          ) : (
            <>
              <li>Celular, tablet ou notebook, na mesma rede</li>
              <li>Cada pessoa vê só o que pode mexer</li>
            </>
          )}
        </ul>
        <IlustracaoMesa animada />
      </div>
      <small class="login-marca-rodape">Duonn AXIOS 24S{versaoPainel.value ? ` · painel ${versaoPainel.value}` : ""}</small>
    </aside>
  );
}

export function Login() {
  useEffect(() => {
    reiniciarLogin();
    return iniciarConsultaPublica();
  }, []);

  const modo = modoLogin.value;
  const pin = modo === "pin";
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
          <SeloStatus estado={conexaoPublica.value} />
          <h1>Entrar</h1>
          <p class="suave">
            {modo === "musico" ? "Peça acesso ao seu retorno: você só mexe na sua mix." : pin ? "Digite o seu PIN." : "Use o seu usuário e senha, ou o PIN rápido."}
          </p>
          {setup.value.semPin && modo !== "musico" && (
            <Botao variante="primario" class="login-entrar" ocupado={entrando.value} onClick={() => void entrarSemPin()}>
              Entrar sem PIN
            </Botao>
          )}
          {modo === "musico" ? <FormMusico /> : pin ? <FormPin /> : <FormSenha />}
          <div class="login-alternativas">
            {modo !== "musico" && (
              <button type="button" class="login-alt" onClick={() => trocarModo("musico")}>
                Sou músico: pedir acesso ao meu retorno
              </button>
            )}
            <button type="button" class="login-alt" onClick={() => ativarModoDireto(ipDireto.peek())}>
              Operador: conectar direto à mesa, sem o PC
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
