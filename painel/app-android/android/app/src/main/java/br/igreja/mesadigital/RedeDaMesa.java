package br.igreja.mesadigital;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.RouteInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.net.Inet4Address;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * A rede em que a mesa está. O Wi-Fi da mesa não tem internet, então o Android manda o tráfego dos apps pelos dados
 * móveis e a mesa "some". Aqui o app pede o Wi-Fi de propósito e abre por ele tudo o que é da mesa (o resto do app, como a
 * atualização, continua na rede normal). Também responde ao front (AndroidRede) em que rede o celular está, quais
 * endereços têm a porta da mesa aberta e o título da página da mesa. Respostas: window.__mesaRedeEvento(id, dado).
 */
class RedeDaMesa {
    private static final int TENTATIVAS_JUNTAS = 64;
    private static final int TEMPO_PORTA_MS = 700;
    private static final int MAX_ENDERECOS = 1100;
    private static final Pattern IPV4 = Pattern.compile("\\d{1,3}(\\.\\d{1,3}){3}");
    private static final Pattern TITULO = Pattern.compile("<title>\\s*([A-Za-z0-9 _-]{1,40}?)\\s*</title>", Pattern.CASE_INSENSITIVE);

    private final ConnectivityManager gerente;
    private final WebView webView;
    private volatile Network wifi;
    private boolean pedido;
    private final OkHttpClient paginas = new OkHttpClient.Builder()
            .connectTimeout(1500, TimeUnit.MILLISECONDS)
            .callTimeout(2500, TimeUnit.MILLISECONDS)
            .followRedirects(false)
            .build();

    /** Mantém o Wi-Fi de pé enquanto o app está aberto, mesmo sem internet nele. */
    private final ConnectivityManager.NetworkCallback aoMudar = new ConnectivityManager.NetworkCallback() {
        @Override
        public void onAvailable(Network rede) {
            wifi = rede;
        }

        @Override
        public void onLost(Network rede) {
            if (rede.equals(wifi)) wifi = null;
        }
    };

    RedeDaMesa(Context contexto, WebView webView) {
        this.gerente = (ConnectivityManager) contexto.getApplicationContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        this.webView = webView;
        try {
            // Sem exigir internet: é justamente o caso do Wi-Fi da mesa.
            gerente.requestNetwork(new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), aoMudar);
            pedido = true;
        } catch (RuntimeException e) {
            // Sem o pedido, para() ainda procura o Wi-Fi na lista de redes.
        }
    }

    void encerrar() {
        if (!pedido) return;
        pedido = false;
        try {
            gerente.unregisterNetworkCallback(aoMudar);
        } catch (RuntimeException e) {
            // já solto
        }
    }

    /** O cliente dado, mas saindo pela rede em que `ip` está. Sem Wi-Fi nem cabo, devolve o próprio (rede padrão). */
    OkHttpClient clientePara(OkHttpClient cliente, String ip) {
        Network rede = para(ip);
        return rede == null ? cliente : cliente.newBuilder().socketFactory(rede.getSocketFactory()).build();
    }

    /** A rede do celular que alcança `ip`: primeiro a que tem o endereço na própria faixa, depois o Wi-Fi. Nunca os dados móveis. */
    private Network para(String ip) {
        byte[] alvo = bytes(ip);
        Network reserva = wifi;
        for (Network rede : redesLocais()) {
            LinkProperties elos = gerente.getLinkProperties(rede);
            if (elos == null) continue;
            if (reserva == null) reserva = rede;
            for (LinkAddress a : elos.getLinkAddresses()) {
                if (a.getAddress() instanceof Inet4Address && mesmaFaixa(a.getAddress().getAddress(), alvo, a.getPrefixLength())) return rede;
            }
        }
        return reserva;
    }

    /** Wi-Fi e cabo (adaptador USB). */
    @SuppressWarnings("deprecation") // getAllNetworks: única forma de ver as redes que não são a padrão sem guardar um registro à parte
    private List<Network> redesLocais() {
        List<Network> locais = new java.util.ArrayList<>();
        for (Network rede : gerente.getAllNetworks()) {
            NetworkCapabilities c = gerente.getNetworkCapabilities(rede);
            if (c == null || c.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue;
            if (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) locais.add(rede);
        }
        return locais;
    }

    static byte[] bytes(String ip) {
        String[] partes = ip.split("\\.");
        byte[] b = new byte[4];
        for (int i = 0; i < 4 && i < partes.length; i++) b[i] = (byte) Integer.parseInt(partes[i]);
        return b;
    }

    static boolean mesmaFaixa(byte[] a, byte[] b, int prefixo) {
        for (int bit = 0; bit < prefixo; bit++) {
            int mascara = 0x80 >> (bit % 8);
            if ((a[bit / 8] & mascara) != (b[bit / 8] & mascara)) return false;
        }
        return true;
    }

    /** O título da página, só com letras, números, espaço, _ e - (vai para dentro de um texto JavaScript). "" se não há. */
    static String tituloDe(String pagina) {
        Matcher m = TITULO.matcher(pagina);
        return m.find() ? m.group(1) : "";
    }

    static boolean ipValido(String ip) {
        if (ip == null || !IPV4.matcher(ip).matches()) return false;
        for (String p : ip.split("\\.")) if (Integer.parseInt(p) > 255) return false;
        return true;
    }

    @JavascriptInterface
    public String situacao() {
        try {
            JSONArray redes = new JSONArray();
            boolean temWifi = false;
            for (Network rede : redesLocais()) {
                NetworkCapabilities c = gerente.getNetworkCapabilities(rede);
                if (c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) temWifi = true;
                LinkProperties elos = gerente.getLinkProperties(rede);
                if (elos == null) continue;
                String dono = null;
                for (RouteInfo rota : elos.getRoutes()) {
                    if (rota.isDefaultRoute() && rota.getGateway() instanceof Inet4Address && !rota.getGateway().isAnyLocalAddress()) {
                        dono = rota.getGateway().getHostAddress();
                    }
                }
                // Um Wi-Fi sem internet pode não anunciar saída: quem deu o endereço ao celular (DHCP) é o dono da rede.
                if (dono == null && android.os.Build.VERSION.SDK_INT >= 30 && elos.getDhcpServerAddress() != null) {
                    dono = elos.getDhcpServerAddress().getHostAddress();
                }
                for (LinkAddress a : elos.getLinkAddresses()) {
                    if (!(a.getAddress() instanceof Inet4Address)) continue;
                    redes.put(new JSONObject()
                            .put("ip", a.getAddress().getHostAddress())
                            .put("prefixo", a.getPrefixLength())
                            .put("gateway", dono == null ? JSONObject.NULL : dono));
                }
            }
            Network padrao = gerente.getActiveNetwork();
            NetworkCapabilities c = padrao == null ? null : gerente.getNetworkCapabilities(padrao);
            boolean moveis = c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR);
            return new JSONObject().put("wifi", temWifi).put("moveis", moveis).put("redes", redes).toString();
        } catch (JSONException | RuntimeException e) {
            return "null";
        }
    }

    /** Bate na porta de cada endereço e fecha na hora. Não abre controle, então não derruba quem está usando a mesa. */
    @JavascriptInterface
    public void sondar(final int id, String ips, final int porta) {
        final String[] lista = ips == null ? new String[0] : ips.split(",");
        new Thread(() -> {
            ConcurrentLinkedQueue<String> abertos = new ConcurrentLinkedQueue<>();
            ExecutorService grupo = Executors.newFixedThreadPool(TENTATIVAS_JUNTAS);
            for (int i = 0; i < lista.length && i < MAX_ENDERECOS; i++) {
                final String ip = lista[i];
                if (!ipValido(ip)) continue;
                grupo.execute(() -> {
                    if (portaAberta(ip, porta)) abertos.add(ip);
                });
            }
            grupo.shutdown();
            try {
                if (!grupo.awaitTermination(5, TimeUnit.SECONDS)) grupo.shutdownNow();
            } catch (InterruptedException e) {
                grupo.shutdownNow();
            }
            StringBuilder dado = new StringBuilder();
            for (String ip : abertos) dado.append(dado.length() == 0 ? "" : ",").append(ip);
            evento(id, dado.toString());
        }).start();
    }

    private boolean portaAberta(String ip, int porta) {
        try {
            Network rede = para(ip);
            try (Socket s = rede == null ? new Socket() : rede.getSocketFactory().createSocket()) {
                s.connect(new InetSocketAddress(ip, porta), TEMPO_PORTA_MS);
                return true;
            }
        } catch (Exception e) {
            return false;
        }
    }

    /** Título da página que o aparelho serve na porta 80: na mesa, é o modelo ("AXIOS24E"). */
    @JavascriptInterface
    public void pagina(final int id, final String ip) {
        new Thread(() -> {
            String titulo = "";
            if (ipValido(ip)) {
                try (Response r = clientePara(paginas, ip).newCall(new Request.Builder().url("http://" + ip + "/").build()).execute()) {
                    if (r.isSuccessful()) titulo = tituloDe(r.peekBody(8192).string());
                } catch (Exception e) {
                    // sem página: o front decide sem o modelo
                }
            }
            evento(id, titulo);
        }).start();
    }

    private void evento(int id, String dado) {
        final String js = "window.__mesaRedeEvento&&window.__mesaRedeEvento(" + id + ",'" + dado + "')";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }
}
