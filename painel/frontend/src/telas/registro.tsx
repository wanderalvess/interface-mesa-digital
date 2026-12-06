import type { JSX } from "preact";
import type { Tela } from "../dominio/permissoes";
import { Ajuda } from "./Ajuda";
import { Canal } from "./Canal";
import { Cenas } from "./Cenas";
import { Configuracoes } from "./Configuracoes";
import { DigiFx } from "./DigiFx";
import { EqCanal } from "./EqCanal";
import { EqSaida } from "./EqSaida";
import { Grupos } from "./Grupos";
import { Inicio } from "./Inicio";
import { MeuRetorno } from "./MeuRetorno";
import { Medicao } from "./Medicao";
import { Midia } from "./Midia";
import { Mixer } from "./Mixer";
import { Pads } from "./Pads";
import { Retornos } from "./Retornos";
import { Simples } from "./Simples";
import { Sistema } from "./Sistema";

/** Todas as telas do painel, já no front novo (Fases 4 e 5). */
const MIGRADAS: Partial<Record<Tela, () => JSX.Element>> = {
  inicio: Inicio,
  sistema: Sistema,
  cenas: Cenas,
  grupos: Grupos,
  retornos: Retornos,
  meu_retorno: MeuRetorno,
  digifx: DigiFx,
  media: Midia,
  pads: Pads,
  config: Configuracoes,
  mixer: Mixer,
  simples: Simples,
  canal: Canal,
  eq_canal: EqCanal,
  eq_saida: EqSaida,
  medicao: Medicao,
  ajuda: Ajuda,
};

export function telaMigrada(tela: Tela): boolean {
  return tela in MIGRADAS;
}

export function TelaAtual({ tela, rotulo }: { tela: Tela; rotulo: string }) {
  const Componente = MIGRADAS[tela];
  if (Componente) return <Componente />;
  return (
    <section class="cartao">
      <h2>{rotulo}</h2>
      <p class="suave">
        Esta tela ainda não foi migrada para o front novo. Use o painel antigo em <a href="/">/</a> enquanto isso.
      </p>
    </section>
  );
}
