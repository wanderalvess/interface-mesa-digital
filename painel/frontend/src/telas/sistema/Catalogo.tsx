import { Botao } from "../../componentes/Botao";
import { CurvaCompressor } from "../../componentes/CurvaCompressor";
import { Modal } from "../../componentes/Modal";
import { MENOS } from "../../dominio/db";
import { posDoDb, zonaDoNivel } from "../../dominio/medidores";
import { TEMAS, aplicarTema, tema } from "../../estado/tema";

/** Catálogo visual: tudo o que o painel usa de cor e de símbolo, para conferir tema por tema. Só leitura. */
const NOME_ZONA = { normal: "normal", atencao: "atenção", perigo: "perigo" } as const;
const NIVEIS = [-30, -18, -9, -3, 3, 10];

export function ModalCatalogo({ aoFechar }: { aoFechar: () => void }) {
  return (
    <Modal aberto titulo="Catálogo visual" aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <section aria-labelledby="cat-temas">
        <h3 id="cat-temas">Temas</h3>
        <p class="suave">Toque num tema para ver o catálogo inteiro com as cores dele.</p>
        <div class="linha">
          {TEMAS.map((t) => (
            <Botao key={t.id} variante={t.id === tema.value ? "primario" : undefined} onClick={() => aplicarTema(t.id)}>
              {t.rotulo}
            </Botao>
          ))}
        </div>
      </section>

      <section aria-labelledby="cat-padrao">
        <h3 id="cat-padrao">Padrão: espaços, cantos e letras</h3>
        <div class="catalogo-escala" aria-label="Escala de espaços">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <span key={n} class="catalogo-espaco" style={{ width: `var(--esp-${n})`, height: `var(--esp-${n})` }} title={`--esp-${n}`} />
          ))}
        </div>
        <div class="catalogo-escala" aria-label="Escala de cantos">
          {["sm", "md", "lg", "pill"].map((n) => (
            <span key={n} class="catalogo-canto" style={{ borderRadius: `var(--raio-${n})` }}>{n}</span>
          ))}
        </div>
        <p style={{ fontSize: "var(--txt-xs)" }}>Letra xs (menor tamanho padrão)</p>
        <p style={{ fontSize: "var(--txt-sm)" }}>Letra sm</p>
        <p style={{ fontSize: "var(--txt-md)" }}>Letra md (texto corrido)</p>
        <p style={{ fontSize: "var(--txt-lg)" }}>Letra lg</p>
      </section>

      <section aria-labelledby="cat-botoes">
        <h3 id="cat-botoes">Botões e avisos</h3>
        <div class="linha">
          <Botao variante="primario">Principal</Botao>
          <Botao>Comum</Botao>
          <Botao variante="fantasma">Discreto</Botao>
          <Botao variante="perigo">Perigo</Botao>
          <Botao disabled>Desativado</Botao>
        </div>
        <p class="msg-erro">Mensagem de erro</p>
      </section>

      <section aria-labelledby="cat-medidor">
        <h3 id="cat-medidor">Medidor: zonas</h3>
        <ul class="catalogo-niveis">
          {NIVEIS.map((db) => (
            <li key={db}>
              <span class="medidor-amostra" data-zona={zonaDoNivel(posDoDb(db))} style={{ width: `${(posDoDb(db) * 100).toFixed(0)}%` }} />
              <span class="med-num">{`${db > 0 ? "+" : db < 0 ? MENOS : ""}${Math.abs(db)} dB · ${NOME_ZONA[zonaDoNivel(posDoDb(db))]}`}</span>
            </li>
          ))}
        </ul>
        <p class="suave">Normal até {MENOS}12 dB, atenção até 0 dB, perigo acima. O texto acompanha a cor.</p>
      </section>

      <section aria-labelledby="cat-comp">
        <h3 id="cat-comp">Gráfico do compressor</h3>
        <CurvaCompressor limiarDb={-18} ratio={3} ganhoDb={0} ligado />
      </section>
    </Modal>
  );
}
