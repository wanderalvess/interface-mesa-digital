import { signal } from "@preact/signals";
import { Botao } from "./Botao";
import { Modal } from "./Modal";

// Pergunta "tem certeza?" sem usar window.confirm (que some em tela cheia e trava o painel).
//   if (await confirmar({ titulo: "Ligar 48 V no canal 3?", texto: "...", perigo: true })) { ... }

export interface PedidoConfirmacao {
  titulo: string;
  texto?: string;
  /** Texto do botão que confirma. Padrão: "Confirmar". */
  confirmar?: string;
  cancelar?: string;
  /** Ação que pode causar dano (48 V, silenciar tudo…): botão vermelho e clique fora não fecha. */
  perigo?: boolean;
}

interface Pendente {
  pedido: PedidoConfirmacao;
  resolver: (ok: boolean) => void;
}

export const pendente = signal<Pendente | null>(null);

export function confirmar(pedido: PedidoConfirmacao): Promise<boolean> {
  // Se já havia uma pergunta aberta, ela é respondida como "não" antes de abrir a nova.
  pendente.peek()?.resolver(false);
  return new Promise((resolver) => {
    pendente.value = { pedido, resolver };
  });
}

export function responderConfirmacao(ok: boolean): void {
  const p = pendente.peek();
  if (!p) return;
  pendente.value = null;
  p.resolver(ok);
}

/** Coloque uma vez na raiz do app. */
export function ConfirmacaoRaiz() {
  const p = pendente.value;
  const pedido = p?.pedido;
  return (
    <Modal
      aberto={Boolean(p)}
      titulo={pedido?.titulo ?? ""}
      aoFechar={() => responderConfirmacao(false)}
      fecharAoClicarFora={!pedido?.perigo}
      acoes={
        <>
          <Botao variante="fantasma" onClick={() => responderConfirmacao(false)}>
            {pedido?.cancelar ?? "Cancelar"}
          </Botao>
          <Botao variante={pedido?.perigo ? "perigo" : "primario"} onClick={() => responderConfirmacao(true)}>
            {pedido?.confirmar ?? "Confirmar"}
          </Botao>
        </>
      }
    >
      {pedido?.texto && <p>{pedido.texto}</p>}
    </Modal>
  );
}
