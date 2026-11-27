import { rotuloConexao, type EstadoConexao } from "../dominio/conexao";

const CLASSE: Record<EstadoConexao, string> = {
  conectado: "selo-ok",
  demonstracao: "selo-info",
  mesa_fora: "selo-aviso",
  painel_fora: "selo-erro",
  reconectando: "selo-aviso",
};

/** Selo de estado ("Mesa conectada", "Modo demonstração"…). O ponto colorido nunca está sozinho: sempre tem texto. */
export function SeloStatus({ estado, detalhe }: { estado: EstadoConexao; detalhe?: string }) {
  return (
    <span class={`selo ${CLASSE[estado]}`} role="status">
      <span class="selo-ponto" aria-hidden="true" />
      {rotuloConexao(estado)}
      {detalhe ? <span class="selo-detalhe"> · {detalhe}</span> : null}
    </span>
  );
}
