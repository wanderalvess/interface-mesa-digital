package br.igreja.mesadigital;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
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
        }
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
