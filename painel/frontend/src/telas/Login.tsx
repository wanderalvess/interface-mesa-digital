import { useEffect } from "preact/hooks";
import { Botao } from "../componentes/Botao";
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
} from "../estado/login";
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

export function Login() {
  useEffect(() => {
    reiniciarLogin();
    return iniciarConsultaPublica();
  }, []);

  const pin = modoLogin.value === "pin";
  return (
    <div class="login">
      <aside class="login-marca">
        <div class="login-marca-topo">
          <Marca />
          <span class="login-marca-nome">Painel Mesa AXIOS 24S</span>
        </div>
        <div class="login-marca-meio">
          <h2>Controle a mesa do culto de qualquer aparelho.</h2>
          <ul>
            <li>Mixer, retornos, cenas e grupos</li>
            <li>Celular, tablet ou notebook, na mesma rede</li>
            <li>Cada pessoa vê só o que pode mexer</li>
          </ul>
          <IlustracaoMesa />
        </div>
        <small class="login-marca-rodape">Duonn AXIOS 24S{versaoPainel.value ? ` · painel ${versaoPainel.value}` : ""}</small>
      </aside>

      <main class="login-lado">
        <SeletorTema class="login-tema" />
        <div class="login-caixa">
          <div class="login-marca-celular">
            <Marca tamanho={30} />
            <span>Painel Mesa AXIOS 24S</span>
          </div>
          <SeloStatus estado={conexaoPublica.value} />
          <h1>Entrar</h1>
          <p class="suave">{pin ? "Digite o seu PIN." : "Use o seu usuário e senha, ou o PIN rápido."}</p>
          {pin ? <FormPin /> : <FormSenha />}
        </div>
      </main>
    </div>
  );
}
