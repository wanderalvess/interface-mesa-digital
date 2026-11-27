import { useState } from "preact/hooks";
import { IconeCadeado, IconeOlho, IconeOlhoRiscado, IconeUsuario } from "./Icones";

interface Props {
  /** Texto do campo (fica sempre visível acima da caixa e é lido por leitor de tela). */
  rotulo: string;
  value: string;
  onInput: (e: Event) => void;
  icone?: "usuario" | "cadeado";
  /** Para senhas: mostra o botão de olho que revela o texto. */
  revelavel?: boolean;
  id?: string;
  name?: string;
  type?: "text" | "password" | "email" | "number" | "tel";
  placeholder?: string;
  autocomplete?: string;
  inputMode?: "text" | "numeric" | "decimal" | "tel" | "email";
  maxLength?: number;
  required?: boolean;
  disabled?: boolean;
  class?: string;
}

export function CampoTexto({ rotulo, icone, revelavel = false, id, type = "text", class: classe, ...resto }: Props) {
  const [revelado, setRevelado] = useState(false);
  const idCampo = id ?? `campo-${rotulo.replace(/\W+/g, "-").toLowerCase()}`;
  const tipoReal = revelavel && revelado ? "text" : type;
  return (
    <div class={`campo ${classe ?? ""}`}>
      <label class="campo-rotulo" for={idCampo}>
        {rotulo}
      </label>
      <div class="campo-caixa">
        {icone === "usuario" && <IconeUsuario class="campo-icone" />}
        {icone === "cadeado" && <IconeCadeado class="campo-icone" />}
        {/* O tipo do <input> no Preact 11 é uma união por `type`; o cast só acalma o compilador. */}
        <input {...resto} id={idCampo} type={tipoReal as "text"} class="campo-entrada" />
        {revelavel && (
          <button
            type="button"
            class="campo-olho"
            aria-label={revelado ? "Esconder a senha" : "Mostrar a senha"}
            aria-pressed={revelado}
            onClick={() => setRevelado(!revelado)}
          >
            {revelado ? <IconeOlhoRiscado /> : <IconeOlho />}
          </button>
        )}
      </div>
    </div>
  );
}
