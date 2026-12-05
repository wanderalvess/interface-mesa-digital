import { render } from "preact";
import { App } from "./App";
import { ouvirInstalacao } from "./estado/pwa";
import { iniciarTema } from "./estado/tema";
import "./estilos/tokens.css";
import "./estilos/base.css";
import "./estilos/login.css";
import "./estilos/telas.css";
import "./estilos/mixer.css";

iniciarTema();
ouvirInstalacao();
render(<App />, document.getElementById("app")!);

if ("serviceWorker" in navigator && import.meta.env.PROD && import.meta.env.VITE_MODO_DIRETO !== "1") {
  const base = import.meta.env.BASE_URL;
  navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch((erro) => {
    console.warn("[PWA] service worker não registrado:", erro);
  });
}
