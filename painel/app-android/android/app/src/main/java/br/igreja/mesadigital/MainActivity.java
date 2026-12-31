package br.igreja.mesadigital;

import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {
    private PonteSocket ponteSocket;
    private RedeDaMesa redeDaMesa;

    @Override
    public void onDestroy() {
        if (ponteSocket != null) ponteSocket.fecharTodos();
        if (redeDaMesa != null) redeDaMesa.encerrar();
        super.onDestroy();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Android 15+ desenha o app por baixo das barras do sistema: empurra o conteúdo para dentro delas.
        View raiz = findViewById(android.R.id.content);
        raiz.setBackgroundColor(Color.parseColor("#0C0E12"));
        ViewCompat.setOnApplyWindowInsetsListener(raiz, (v, insets) -> {
            Insets barras = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(barras.left, barras.top, barras.right, barras.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ajustarBarras();
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new PonteBarras(), "AndroidBarras");
            getBridge().getWebView().addJavascriptInterface(new PonteArquivos(), "AndroidArquivos");
            redeDaMesa = new RedeDaMesa(this, getBridge().getWebView());
            getBridge().getWebView().addJavascriptInterface(redeDaMesa, "AndroidRede");
            ponteSocket = new PonteSocket(getBridge().getWebView(), redeDaMesa);
            getBridge().getWebView().addJavascriptInterface(ponteSocket, "AndroidMesaSocket");
            getBridge().getWebView().addJavascriptInterface(new PonteAtualizacao(this, getBridge().getWebView()), "AndroidAtualizacao");
            tratarVoltar(getBridge().getWebView());
        }
    }

    /**
     * Voltar (botão ou gesto): quem decide é o front (fecha a janela, volta de tela ou avisa). Sem isto o Android fechava o
     * app em qualquer tela. Quando o front diz que pode sair, o app vai para trás dos outros, como no botão Início.
     */
    private void tratarVoltar(WebView web) {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                web.evaluateJavascript("!!(window.__voltarDoApp && window.__voltarDoApp())", tratado -> {
                    if (!"true".equals(tratado)) moveTaskToBack(true);
                });
            }
        });
    }

    /** O front chama isto ao trocar de tema: pinta o fundo atrás das barras e escolhe ícones claros ou escuros. */
    private class PonteBarras {
        @JavascriptInterface
        public void cor(String hex) {
            final int c;
            try {
                c = Color.parseColor(hex);
            } catch (IllegalArgumentException e) {
                return;
            }
            runOnUiThread(() -> {
                findViewById(android.R.id.content).setBackgroundColor(c);
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(c);
                boolean fundoClaro = androidx.core.graphics.ColorUtils.calculateLuminance(c) > 0.5;
                WindowInsetsControllerCompat ctl = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                ctl.setAppearanceLightStatusBars(fundoClaro);
                ctl.setAppearanceLightNavigationBars(fundoClaro);
            });
        }
    }

    /**
     * O WebView não baixa arquivos sozinho (o link de download do navegador não faz nada aqui). O front chama isto para
     * exportar backup, cenas, presets, macros e o registro: grava o texto num arquivo temporário do app e abre a tela de
     * compartilhar do Android, onde a pessoa escolhe salvar em Arquivos, no Drive, mandar por WhatsApp etc.
     */
    private class PonteArquivos {
        @JavascriptInterface
        public boolean compartilhar(String nome, String texto, String tipo) {
            try {
                String seguro = (nome == null ? "arquivo.txt" : nome).replaceAll("[^A-Za-z0-9._-]", "_");
                if (seguro.isEmpty() || seguro.startsWith(".")) seguro = "arquivo" + seguro;
                File pasta = new File(getCacheDir(), "exportados");
                if (!pasta.exists() && !pasta.mkdirs()) return false;
                File arquivo = new File(pasta, seguro);
                try (FileOutputStream saida = new FileOutputStream(arquivo)) {
                    saida.write((texto == null ? "" : texto).getBytes(StandardCharsets.UTF_8));
                }
                final Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", arquivo);
                final String mime = (tipo == null || tipo.isEmpty()) ? "application/octet-stream" : tipo;
                final String titulo = seguro;
                runOnUiThread(() -> {
                    Intent envio = new Intent(Intent.ACTION_SEND);
                    envio.setType(mime);
                    envio.putExtra(Intent.EXTRA_STREAM, uri);
                    envio.putExtra(Intent.EXTRA_SUBJECT, titulo);
                    envio.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    Intent escolha = Intent.createChooser(envio, titulo);
                    escolha.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(escolha);
                });
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    @Override
    public void onConfigurationChanged(Configuration novaConfig) {
        super.onConfigurationChanged(novaConfig);
        ajustarBarras();
    }

    /** Deitado, a altura é preciosa: esconde as barras do sistema (aparecem ao deslizar da borda). Em pé, mostra. */
    private void ajustarBarras() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE) {
            c.hide(WindowInsetsCompat.Type.systemBars());
        } else {
            c.show(WindowInsetsCompat.Type.systemBars());
        }
    }
}
