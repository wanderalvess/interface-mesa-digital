/**
 * Lógica da Seção de Ajuda — Mesa Duonn AXIOS 24S
 * Suporta execução via servidor HTTP e abertura direta via file://
 */

async function carregarDados(pagina) {
  try {
    const resposta = await fetch(`conteudo/${pagina}.json`);
    if (resposta.ok) {
      return await resposta.json();
    }
  } catch (e) {
    // Falha silenciosa para fallback (ex.: bloqueio de CORS ao abrir via file:// no Chrome)
  }

  // Fallback para window.DADOS_AJUDA
  if (window.DADOS_AJUDA && window.DADOS_AJUDA[pagina]) {
    return window.DADOS_AJUDA[pagina];
  }

  throw new Error(`Não foi possível carregar os dados de '${pagina}'.`);
}

// ---------------------------------------------------------------------------
// Página Inicial (index.html) — Busca e Tópicos
// ---------------------------------------------------------------------------

async function inicializarInicio() {
  const containerTopicos = document.getElementById("lista-topicos");
  const inputBusca = document.getElementById("busca");
  const calloutPrimeiraVez = document.getElementById("callout-primeira-vez");

  let dadosInicio = null;
  let dadosProblemas = null;
  let dadosMesa = null;

  try {
    dadosInicio = await carregarDados("inicio");
  } catch (e) {
    console.error(e);
    return;
  }

  // Tenta pré-carregar problemas e mesa para ampliar o alcance da busca local
  carregarDados("problemas").then(d => { dadosProblemas = d; }).catch(() => {});
  carregarDados("mesa").then(d => { dadosMesa = d; }).catch(() => {});

  function renderizarTopicos(topicos) {
    if (!containerTopicos) return;
    containerTopicos.innerHTML = "";

    if (topicos.length === 0) {
      containerTopicos.innerHTML = `
        <div class="busca-vazio">
          Nenhum resultado encontrado. Tente outras palavras como <em>microfonia</em>, <em>Wi-Fi</em>, <em>48 V</em> ou <em>fader</em>.
        </div>
      `;
      return;
    }

    topicos.forEach(t => {
      const link = document.createElement("a");
      link.href = t.href;
      link.className = "item-topico";
      link.innerHTML = `
        <span class="numero-topico">${t.n || "•"}</span>
        <div class="conteudo-topico">
          <span class="titulo-topico">${t.titulo}</span>
          <span class="subtitulo-topico">${t.subtitulo}</span>
        </div>
        <svg class="seta-icone" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
      `;
      containerTopicos.appendChild(link);
    });
  }

  // Render inicial com todos os tópicos
  renderizarTopicos(dadosInicio.topicos);

  // Busca em tempo real no cliente
  if (inputBusca) {
    inputBusca.addEventListener("input", (e) => {
      const termo = e.target.value.trim().toLowerCase();

      if (!termo) {
        if (calloutPrimeiraVez) calloutPrimeiraVez.style.display = "flex";
        renderizarTopicos(dadosInicio.topicos);
        return;
      }

      if (calloutPrimeiraVez) calloutPrimeiraVez.style.display = "none";

      const resultados = [];

      // 1. Filtra tópicos principais
      dadosInicio.topicos.forEach(t => {
        if (t.titulo.toLowerCase().includes(termo) || t.subtitulo.toLowerCase().includes(termo)) {
          resultados.push(t);
        }
      });

      // 2. Busca nas perguntas de problemas comuns
      if (dadosProblemas && dadosProblemas.perguntas) {
        dadosProblemas.perguntas.forEach(p => {
          const matchTitulo = p.titulo.toLowerCase().includes(termo);
          const matchPassos = p.passos.some(s => s.toLowerCase().includes(termo));
          if (matchTitulo || matchPassos) {
            resultados.push({
              n: "?",
              titulo: p.titulo,
              subtitulo: "Problemas comuns · Toque para ver a solução",
              href: `problemas.html#${p.id || ""}`
            });
          }
        });
      }

      // 3. Busca nas conexões e vocabulário da mesa
      if (dadosMesa) {
        if (dadosMesa.conexoes) {
          dadosMesa.conexoes.forEach(c => {
            if (c.nome.toLowerCase().includes(termo) || c.texto.toLowerCase().includes(termo)) {
              resultados.push({
                n: "M",
                titulo: c.nome,
                subtitulo: `Conexão (${c.tag}) · A mesa por dentro`,
                href: "mesa.html"
              });
            }
          });
        }
        if (dadosMesa.palavras) {
          dadosMesa.palavras.forEach(w => {
            if (w.nome.toLowerCase().includes(termo) || w.texto.toLowerCase().includes(termo)) {
              resultados.push({
                n: "V",
                titulo: w.nome,
                subtitulo: `${w.texto.slice(0, 70)}...`,
                href: "mesa.html"
              });
            }
          });
        }
      }

      renderizarTopicos(resultados);
    });
  }
}

// ---------------------------------------------------------------------------
// Informações do Painel para Diagnóstico (/api/info) — Task 6
// ---------------------------------------------------------------------------

async function carregarInfoPainel() {
  try {
    const resp = await fetch("/api/info");
    if (resp.ok) {
      const dados = await resp.json();
      const atraso = dados.atraso_leitura_ms !== null && dados.atraso_leitura_ms !== undefined
        ? `${dados.atraso_leitura_ms} ms`
        : "--";
      window.INFO_PAINEL = {
        versaoPainel: dados.versao_painel || "1.0.0",
        modeloMesa: "AXIOS 24S",
        firmware: "não informado",
        tipoConexao: dados.conectado ? (dados.ip_mesa ? `cabo de rede (${dados.ip_mesa}:${dados.porta_mesa})` : "cabo de rede") : "desconectado",
        ultimoContato: dados.conectado ? "conectado agora" : "sem conexão com a mesa",
        atrasoMs: atraso,
        ipMesa: dados.ip_mesa || "(visível depois de entrar com o PIN)",
        portaMesa: dados.porta_mesa || "",
        statusConexao: dados.conectado ? "Conectado" : "Desconectado",
        estadoLido: dados.estado_lido,
      };
    }
  } catch (e) {
    // Falha silenciosa para manter fallback caso abra via file:// ou sem backend
  }
}

// ---------------------------------------------------------------------------
// Página de Problemas Comuns (problemas.html) — Acordeão e Copiar Info
// ---------------------------------------------------------------------------

async function inicializarProblemas() {
  const listaFaqEl = document.getElementById("lista-faq");
  const caixaDiagnosticoEl = document.getElementById("caixa-diagnostico");
  const btnCopiarEl = document.getElementById("btn-copiar-info");

  // Atualiza informações diagnósticas a partir de /api/info
  await carregarInfoPainel();

  let dados = null;
  try {
    dados = await carregarDados("problemas");
  } catch (e) {
    console.error(e);
    return;
  }

  // Preenche a caixa de diagnóstico com informações do painel
  const info = window.INFO_PAINEL || {
    versaoPainel: "não informada",
    modeloMesa: "AXIOS 24S",
    firmware: "não informado",
    tipoConexao: "não informado",
    ultimoContato: "não informado",
    atrasoMs: "--"
  };

  const textoDiagnostico =
    `Painel ${info.versaoPainel} · mesa ${info.modeloMesa}\n` +
    `Firmware ${info.firmware} · ${info.tipoConexao}\n` +
    `Último contato: ${info.ultimoContato} · atraso ${String(info.atrasoMs).replace(/ ms$/, "")} ms`;

  if (caixaDiagnosticoEl) {
    caixaDiagnosticoEl.textContent = textoDiagnostico;
  }

  // Ação de copiar informações
  if (btnCopiarEl) {
    btnCopiarEl.addEventListener("click", async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(textoDiagnostico);
        } else {
          // Fallback para navegadores sem API Clipboard
          const area = document.createElement("textarea");
          area.value = textoDiagnostico;
          document.body.appendChild(area);
          area.select();
          document.execCommand("copy");
          document.body.removeChild(area);
        }

        const textoOriginal = btnCopiarEl.textContent;
        btnCopiarEl.textContent = "✓ Informações copiadas!";
        btnCopiarEl.classList.add("copiado");

        setTimeout(() => {
          btnCopiarEl.textContent = textoOriginal;
          btnCopiarEl.classList.remove("copiado");
        }, 2500);
      } catch (err) {
        console.error("Erro ao copiar informações:", err);
      }
    });
  }

  // Render do acordeão de perguntas
  if (listaFaqEl && dados.perguntas) {
    listaFaqEl.innerHTML = "";

    const hashAtual = location.hash ? location.hash.replace("#", "") : "";

    dados.perguntas.forEach((p, index) => {
      const card = document.createElement("div");
      card.className = "card-faq";
      card.id = p.id || `faq-${index}`;

      const aberto = (hashAtual && p.id === hashAtual) || (!hashAtual && p.aberto_padrao);
      if (aberto) card.classList.add("aberto");

      const btn = document.createElement("button");
      btn.className = "btn-faq-pergunta";
      btn.setAttribute("aria-expanded", aberto ? "true" : "false");
      btn.setAttribute("aria-controls", `resp-${index}`);
      btn.id = `btn-faq-${index}`;

      btn.innerHTML = `
        <span>${p.titulo}</span>
        <svg class="icone-seta-faq" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      `;

      const respDiv = document.createElement("div");
      respDiv.id = `resp-${index}`;
      respDiv.className = "faq-resposta";
      respDiv.setAttribute("role", "region");
      respDiv.setAttribute("aria-labelledby", `btn-faq-${index}`);
      if (!aberto) respDiv.style.display = "none";

      p.passos.forEach((passo, pIndex) => {
        const linha = document.createElement("div");
        linha.className = "faq-linha";
        linha.innerHTML = `
          <span class="faq-numero">${pIndex + 1}.</span>
          <span>${passo}</span>
        `;
        respDiv.appendChild(linha);
      });

      // Alternância acessível do acordeão
      btn.addEventListener("click", () => {
        const estaAberto = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", estaAberto ? "false" : "true");
        respDiv.style.display = estaAberto ? "none" : "flex";
        card.classList.toggle("aberto", !estaAberto);
      });

      card.appendChild(btn);
      card.appendChild(respDiv);
      listaFaqEl.appendChild(card);
    });

    // Se houver hash na URL, rola suavemente até o item
    if (hashAtual) {
      const alvo = document.getElementById(hashAtual);
      if (alvo) {
        setTimeout(() => alvo.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Página A Mesa por Dentro (mesa.html)
// ---------------------------------------------------------------------------

async function inicializarMesa() {
  const containerConexoes = document.getElementById("grid-conexoes");
  const containerTelas = document.getElementById("lista-telas");
  const containerPalavras = document.getElementById("lista-palavras");

  let dados = null;
  try {
    dados = await carregarDados("mesa");
  } catch (e) {
    console.error(e);
    return;
  }

  // 1. Conexões
  if (containerConexoes && dados.conexoes) {
    containerConexoes.innerHTML = "";
    dados.conexoes.forEach(c => {
      const card = document.createElement("div");
      card.className = "card-conexao";
      card.innerHTML = `
        <div class="header-conexao">
          <span class="nome-conexao">${c.nome}</span>
          <span class="tag-conexao tag-${c.tag}">${c.tag}</span>
        </div>
        <p class="texto-conexao">${c.texto}</p>
      `;
      containerConexoes.appendChild(card);
    });
  }

  // 2. Telas
  if (containerTelas && dados.telas) {
    containerTelas.innerHTML = "";
    dados.telas.forEach(t => {
      const item = document.createElement("div");
      item.className = "item-linha";
      item.innerHTML = `
        <span class="item-nome-destaque">${t.nome}</span>
        <span class="item-descricao">${t.texto}</span>
      `;
      containerTelas.appendChild(item);
    });
  }

  // 3. Vocabulário
  if (containerPalavras && dados.palavras) {
    containerPalavras.innerHTML = "";
    dados.palavras.forEach(w => {
      const item = document.createElement("div");
      item.className = "item-linha";
      item.innerHTML = `
        <span class="item-nome-padrao">${w.nome}</span>
        <span class="item-descricao">${w.texto}</span>
      `;
      containerPalavras.appendChild(item);
    });
  }
}

// ---------------------------------------------------------------------------
// Página de Rede e Wi-Fi (rede.html)
// ---------------------------------------------------------------------------

async function inicializarRede() {
  const containerPassos = document.getElementById("lista-passos");
  const containerDicas = document.getElementById("lista-dicas");

  let dados = null;
  try {
    dados = await carregarDados("rede");
  } catch (e) {
    console.error(e);
    return;
  }

  // Passos de montagem
  if (containerPassos && dados.passos) {
    containerPassos.innerHTML = "";
    dados.passos.forEach(p => {
      const item = document.createElement("div");
      item.className = "item-passo";
      item.innerHTML = `
        <span class="numero-passo">${p.n}</span>
        <div class="conteudo-passo">
          <span class="titulo-passo">${p.titulo}</span>
          <span class="texto-passo">${p.texto}</span>
        </div>
      `;
      containerPassos.appendChild(item);
    });
  }

  // Dicas
  if (containerDicas && dados.dicas) {
    containerDicas.innerHTML = "";
    dados.dicas.forEach(d => {
      const item = document.createElement("div");
      item.className = "item-linha";
      item.innerHTML = `
        <span class="item-nome-padrao">${d.titulo}</span>
        <span class="item-descricao">${d.texto}</span>
      `;
      containerDicas.appendChild(item);
    });
  }
}
