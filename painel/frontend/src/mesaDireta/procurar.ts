// Procurar a mesa no app direto: o app não consegue varrer a rede (isso é do servidor do PC), mas consegue
// tentar os endereços em que a mesa costuma estar. Tenta abrir a conexão e fecha em seguida.
// Atenção: a mesa aceita um controle por vez, então a tentativa pode derrubar quem estiver conectado.

export const PORTA_MESA = 8088;
/** Wi-Fi da própria mesa (AXIOS24S) e cabo de rede, nessa ordem. */
export const ENDERECOS_CONHECIDOS: ReadonlyArray<{ ip: string; onde: string }> = [
  { ip: "172.14.45.1", onde: "Wi-Fi da própria mesa" },
  { ip: "192.168.1.1", onde: "cabo de rede" },
];

type Abrir = (url: string) => Pick<WebSocket, "close"> & { onopen: unknown; onerror: unknown; onclose: unknown };

/** Tenta um endereço. Resolve true se a conexão abriu dentro do prazo. */
export function responde(ip: string, prazoMs = 1500, abrir: Abrir = (u) => new WebSocket(u)): Promise<boolean> {
  return new Promise((resolver) => {
    let fim = false;
    let ws: ReturnType<Abrir> | null = null;
    const acabar = (ok: boolean) => {
      if (fim) return;
      fim = true;
      clearTimeout(relogio);
      try {
        ws?.close();
      } catch {
        /* já fechado */
      }
      resolver(ok);
    };
    const relogio = setTimeout(() => acabar(false), prazoMs);
    try {
      ws = abrir(`ws://${ip}:${PORTA_MESA}/`);
      ws.onopen = () => acabar(true);
      ws.onerror = () => acabar(false);
      ws.onclose = () => acabar(false);
    } catch {
      acabar(false);
    }
  });
}

/** Tenta o endereço digitado (se houver) e os conhecidos, todos ao mesmo tempo. Devolve os que responderam, na ordem da lista. */
export async function procurarMesa(digitado: string | null, prazoMs = 1500, abrir?: Abrir): Promise<Array<{ ip: string; onde: string }>> {
  const lista = [...ENDERECOS_CONHECIDOS];
  if (digitado && !lista.some((e) => e.ip === digitado)) lista.unshift({ ip: digitado, onde: "endereço digitado" });
  const respostas = await Promise.all(lista.map((e) => responde(e.ip, prazoMs, abrir)));
  return lista.filter((_, i) => respostas[i]);
}
