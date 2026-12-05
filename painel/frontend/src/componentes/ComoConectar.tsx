import { useEffect, useState } from "preact/hooks";
import { api } from "../api/rest";
import type { RespostaAutostart } from "../api/tipos";
import { mostrarAviso } from "../estado/avisos";
import { Botao } from "./Botao";
import { QrCode } from "./QrCode";

/** Copia o texto. Em http (endereço da rede) a API moderna não existe; cai para o método antigo. */
async function copiar(texto: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const t = document.createElement("textarea");
    t.value = texto;
    document.body.appendChild(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  mostrarAviso("Endereço copiado.", "sucesso", 2000);
}

function Endereco({ url }: { url: string }) {
  return (
    <span class="como-endereco">
      <code>{url}</code>
      <Botao variante="fantasma" aria-label={`Copiar ${url}`} onClick={() => void copiar(url)}>
        Copiar
      </Botao>
    </span>
  );
}

/**
 * Mostra, em linguagem simples, como abrir o painel em cada tipo de aparelho.
 * Usado no passo a passo inicial e na tela Sistema.
 */
export function ComoConectar() {
  const [d, setD] = useState<RespostaAutostart | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    api.autostart().then(setD, () => setFalhou(true));
  }, []);

  // a porta real é a de quem está abrindo esta página (o programa pode ter sido aberto com --port)
  const porta = Number(window.location.port) || d?.porta || 8000;
  const local = `http://localhost:${porta}`;
  const rede = (d?.ips_locais ?? []).map((ip) => `http://${ip}:${porta}`);

  return (
    <div class="como-conectar">
      <section class="como-cartao">
        <h3>🖥️ Neste computador</h3>
        <p class="suave">Abra o programa Mesa Digital pelo atalho (Menu Iniciar ou Área de Trabalho) e escolha “Abrir no computador”. Ou, em qualquer navegador (Chrome, Edge…), digite:</p>
        <Endereco url={local} />
      </section>

      <section class="como-cartao">
        <h3>📱 Celular ou tablet</h3>
        <ol class="passos-reconectar">
          <li>Conecte o aparelho no mesmo Wi-Fi do computador (o da mesa ou o do roteador).</li>
          <li>Abra o navegador do celular (Chrome ou Safari) e digite um destes endereços:</li>
        </ol>
        {rede.length > 0 ? (
          <div class="como-lista">
            {rede.map((u) => (
              <Endereco key={u} url={u} />
            ))}
            {rede.length > 1 && <p class="suave">O primeiro costuma ser o certo. Os outros são redes virtuais do computador (VPN, WSL…); se o primeiro não abrir, tente os demais.</p>}
          </div>
        ) : (
          <p class="msg-erro">{falhou ? "Não foi possível descobrir o endereço agora." : "Nenhuma rede encontrada neste computador. Conecte o computador ao Wi-Fi ou ao cabo de rede."}</p>
        )}
        {rede[0] && (
          <div class="como-qr">
            <QrCode texto={rede[0]} rotulo={`QR Code do endereço ${rede[0]}`} />
            <p class="suave">Ou aponte a câmera do celular para este QR Code: ele abre o painel sem digitar nada ({rede[0]}).</p>
          </div>
        )}
        <p class="suave">Dica: no menu do navegador, use “Adicionar à tela inicial” para abrir como um aplicativo. Músicos entram pela opção “Pedir acesso ao meu retorno”.</p>
      </section>

      <section class="como-cartao">
        <h3>💻 Outro computador ou notebook</h3>
        <p class="suave">Também precisa estar na mesma rede. Abra o navegador e digite o mesmo endereço do celular{rede[0] ? ":" : "."}</p>
        {rede[0] && <Endereco url={rede[0]} />}
      </section>

      <section class="como-cartao">
        <h3>📡 Deixar só o servidor aberto</h3>
        <p class="suave">
          Se ninguém vai usar este computador, abra a Mesa Digital em “Só deixar o servidor aberto”. O programa fica junto do relógio do Windows e os celulares continuam funcionando. Para trocar o modo depois, clique com o botão direito no ícone dele e escolha “Trocar modo de abertura”.
        </p>
      </section>
    </div>
  );
}
