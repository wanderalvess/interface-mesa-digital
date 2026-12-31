package br.igreja.mesadigital;

import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/**
 * WebSocket da mesa aberto pelo Android. O WebView não deixa o JavaScript escolher o header Origin, e a mesa com
 * firmware 1.0.3+ recusa (fecha com 1008) qualquer Origin que não seja o endereço dela. Os quadros passam para o
 * JavaScript em base64, por window.__mesaSocketEvento(id, tipo, dado).
 *
 * Regra dos eventos: só chegam ao JavaScript os de um socket que ele ainda considera aberto. Quando o JavaScript fecha
 * (ou abre outro, ou a página recarrega e reinicia a contagem de ids), nenhum evento atrasado do socket antigo pode
 * cair no socket novo que reaproveitou o mesmo id.
 */
class PonteSocket {
    /** Um socket em andamento. `ws` só existe depois de newWebSocket; `cancelado` cobre o fechar() nessa janela. */
    private static final class Entrada {
        volatile WebSocket ws;
        volatile boolean aberto;
        volatile boolean cancelado;
    }

    private final WebView webView;
    private final RedeDaMesa rede;
    private final ConcurrentHashMap<Integer, Entrada> ativos = new ConcurrentHashMap<>();
    private final OkHttpClient cliente = new OkHttpClient.Builder()
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .pingInterval(0, TimeUnit.MILLISECONDS)
            .build();

    PonteSocket(WebView webView, RedeDaMesa rede) {
        this.webView = webView;
        this.rede = rede;
    }

    @JavascriptInterface
    public void abrir(final int id, String url, String origem) {
        fecharTodos();
        if (url == null || origem == null || !url.startsWith("ws://")) {
            // Só ws:// (a mesa não tem TLS): qualquer outra coisa é erro do chamador, não motivo para derrubar o app.
            evento(id, "close", "1006");
            return;
        }
        final Entrada entrada = new Entrada();
        ativos.put(id, entrada);
        try {
            Request pedido = new Request.Builder().url("http://" + url.substring("ws://".length())).header("Origin", origem).build();
            // Pelo Wi-Fi da mesa: na rede padrão, um Wi-Fi sem internet perde para os dados móveis e a mesa não responde.
            WebSocket ws = rede.clientePara(cliente, pedido.url().host()).newWebSocket(pedido, new WebSocketListener() {
                @Override
                public void onOpen(WebSocket w, Response r) {
                    if (ativos.get(id) != entrada) return;
                    entrada.aberto = true;
                    evento(id, "open", "");
                }

                @Override
                public void onMessage(WebSocket w, ByteString bytes) {
                    if (ativos.get(id) != entrada) return;
                    evento(id, "msg", bytes.base64());
                }

                @Override
                public void onMessage(WebSocket w, String texto) {
                    if (ativos.get(id) != entrada) return;
                    evento(id, "msg", ByteString.encodeUtf8(texto).base64());
                }

                @Override
                public void onClosing(WebSocket w, int codigo, String motivo) {
                    w.close(codigo, null);
                }

                @Override
                public void onClosed(WebSocket w, int codigo, String motivo) {
                    if (ativos.remove(id, entrada)) evento(id, "close", String.valueOf(codigo));
                }

                @Override
                public void onFailure(WebSocket w, Throwable t, Response r) {
                    // Falha de rede = 1006, como no navegador. (Não usar o código HTTP: 403 etc. não são códigos de fechamento.)
                    if (ativos.remove(id, entrada)) evento(id, "close", "1006");
                }
            });
            entrada.ws = ws;
            if (entrada.cancelado) ws.cancel();
        } catch (RuntimeException e) {
            if (ativos.remove(id, entrada)) evento(id, "close", "1006");
        }
    }

    @JavascriptInterface
    public boolean enviar(int id, String base64) {
        Entrada e = ativos.get(id);
        if (e == null || e.ws == null || !e.aberto || base64 == null) return false;
        ByteString dados = ByteString.decodeBase64(base64);
        return dados != null && e.ws.send(dados);
    }

    @JavascriptInterface
    public void fechar(int id) {
        Entrada e = ativos.remove(id);
        if (e == null) return;
        e.cancelado = true;
        WebSocket ws = e.ws;
        if (ws == null) return;
        // Ainda conectando: não há conversa para encerrar, só cancelar. Aberto: fechamento educado (a mesa agradece).
        if (e.aberto) ws.close(1000, null);
        else ws.cancel();
    }

    void fecharTodos() {
        for (Integer id : ativos.keySet()) fechar(id);
    }

    private void evento(int id, String tipo, String dado) {
        final String js = "window.__mesaSocketEvento&&window.__mesaSocketEvento(" + id + ",'" + tipo + "','" + dado + "')";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }
}
