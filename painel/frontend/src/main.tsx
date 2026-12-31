import "./estado/envioFora"; // vigia os envios tirados dos retornos em qualquer tela
import { restaurarTelaAcesa } from "./estado/telaAcesa";
import { render } from "preact";
import { App } from "./App";
import { ouvirInstalacao } from "./estado/pwa";
import { iniciarInterface } from "./estado/interface";
import { ligarSeguir } from "./estado/seguir";
import { iniciarTema } from "./estado/tema";
import "./estilos/tokens.css";
import "./estilos/base.css";
import "./estilos/login.css";
import "./estilos/telas.css";
import "./estilos/medidor.css";
import "./estilos/mixer.css";
import "./estilos/retornos.css";
import "./estilos/grupos.css";
import "./estilos/digifx.css";
import "./estilos/canal.css";
import "./estilos/eq.css";
import "./estilos/medicao.css";
import "./estilos/sistema.css";
import "./estilos/simples.css";
import "./estilos/configuracoes.css";
import "./estilos/estabilidade.css";
import "./estilos/aparelhos.css";
import "./estilos/acabamento.css";
import "./estilos/midia.css";
import "./estilos/assistente.css";
import "./estilos/celular-deitado.css";
import "./estilos/iphone.css";

iniciarTema();
iniciarInterface();
ligarSeguir();
ouvirInstalacao();
render(<App />, document.getElementById("app")!);
restaurarTelaAcesa();

// Tela de carregamento (em index.html): no app fica um instante a mais para a animação aparecer; no painel fica menos (700 ms).
const splash = document.getElementById("splash");
if (splash) {
  const espera = import.meta.env.VITE_MODO_DIRETO === "1" ? 1400 : 700;
  setTimeout(() => {
    splash.classList.add("some");
    setTimeout(() => splash.remove(), 400);
  }, espera);
}

if ("serviceWorker" in navigator && import.meta.env.PROD && import.meta.env.VITE_MODO_DIRETO !== "1") {
  const base = import.meta.env.BASE_URL;
  navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch((erro) => {
    console.warn("[PWA] service worker não registrado:", erro);
  });
}
