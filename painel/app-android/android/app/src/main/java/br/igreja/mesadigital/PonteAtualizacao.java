package br.igreja.mesadigital;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

/**
 * Atualização do próprio app. O front descobre a versão nova no GitHub e pede o download por aqui: o app baixa o .apk
 * para a pasta temporária e abre o instalador do Android (que pede a confirmação da pessoa). Só aceita endereços de
 * download das releases deste projeto e só instala um pacote com o mesmo nome do app; o Android ainda confere que a
 * assinatura é a mesma. Eventos voltam por window.__atualizacaoEvento(tipo, dado): progresso, permissao, instalando, erro.
 */
class PonteAtualizacao {
    private static final String PREFIXO = "https://github.com/wanderalvess/interface-mesa-digital/releases/download/";

    private final Activity atividade;
    private final WebView webView;
    private volatile boolean baixando;
    private final OkHttpClient cliente = new OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .build();

    PonteAtualizacao(Activity atividade, WebView webView) {
        this.atividade = atividade;
        this.webView = webView;
    }

    @JavascriptInterface
    public String versao() {
        try {
            PackageInfo info = atividade.getPackageManager().getPackageInfo(atividade.getPackageName(), 0);
            return info.versionName == null ? "" : info.versionName;
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public void instalar(final String url) {
        if (url == null || !url.startsWith(PREFIXO) || !url.endsWith(".apk")) {
            evento("erro", "Endereço de atualização não reconhecido.");
            return;
        }
        if (baixando) return;
        // Sem a permissão "instalar apps desta fonte", o Android recusa o instalador: pede antes de baixar.
        if (!atividade.getPackageManager().canRequestPackageInstalls()) {
            atividade.runOnUiThread(() -> {
                Intent tela = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + atividade.getPackageName()));
                atividade.startActivity(tela);
            });
            evento("permissao", "");
            return;
        }
        baixando = true;
        new Thread(() -> {
            try {
                File pasta = new File(atividade.getCacheDir(), "atualizacao");
                if (!pasta.exists() && !pasta.mkdirs()) throw new IllegalStateException("sem pasta");
                File[] velhos = pasta.listFiles();
                if (velhos != null) for (File f : velhos) f.delete();
                File apk = new File(pasta, "app.apk");
                Request pedido = new Request.Builder().url(url).build();
                try (Response r = cliente.newCall(pedido).execute()) {
                    if (!r.isSuccessful() || r.body() == null) throw new IllegalStateException("HTTP " + r.code());
                    long total = r.body().contentLength();
                    long lidos = 0;
                    int ultimo = -1;
                    try (InputStream entrada = r.body().byteStream(); FileOutputStream saida = new FileOutputStream(apk)) {
                        byte[] buf = new byte[32 * 1024];
                        int n;
                        while ((n = entrada.read(buf)) > 0) {
                            saida.write(buf, 0, n);
                            lidos += n;
                            if (total > 0) {
                                int pct = (int) (lidos * 100 / total);
                                if (pct != ultimo) {
                                    ultimo = pct;
                                    evento("progresso", String.valueOf(pct));
                                }
                            }
                        }
                    }
                }
                PackageInfo pacote = atividade.getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
                if (apk.length() < 1_000_000 || pacote == null || !atividade.getPackageName().equals(pacote.packageName)) {
                    apk.delete();
                    throw new IllegalStateException("arquivo inválido");
                }
                final Uri uri = FileProvider.getUriForFile(atividade, atividade.getPackageName() + ".fileprovider", apk);
                evento("instalando", "");
                atividade.runOnUiThread(() -> {
                    Intent abrir = new Intent(Intent.ACTION_VIEW);
                    abrir.setDataAndType(uri, "application/vnd.android.package-archive");
                    abrir.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    atividade.startActivity(abrir);
                });
            } catch (Exception e) {
                evento("erro", "Não foi possível baixar a atualização. Confira a internet do celular e tente de novo.");
            } finally {
                baixando = false;
            }
        }, "atualizacao-app").start();
    }

    private void evento(final String tipo, final String dado) {
        final String js = "window.__atualizacaoEvento&&window.__atualizacaoEvento(" + aspas(tipo) + "," + aspas(dado) + ")";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private static String aspas(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }
}
