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
  let dadosGuia = null;
  let dadosGlossario = null;
  carregarDados("guia").then(d => { dadosGuia = d; }).catch(() => {});
  carregarDados("glossario").then(d => { dadosGlossario = d; }).catch(() => {});
  const listaGuia = document.getElementById("lista-guia");

  function renderizarTopicos(topicos) {
    if (!containerTopicos) return;
    containerTopicos.textContent = "";

    if (topicos.length === 0) {
      containerTopicos.appendChild(criarEl("div", "busca-vazio", "Nenhum resultado encontrado. Tente outras palavras como microfonia, Wi-Fi, 48 V ou fader."));
      return;
    }

    topicos.forEach(t => {
      const link = document.createElement("a");
      link.href = t.href;
      link.className = "item-topico";
      link.appendChild(criarEl("span", "numero-topico", String(t.n || "•")));
      const cont = criarEl("div", "conteudo-topico");
      cont.appendChild(criarEl("span", "titulo-topico", t.titulo));
      cont.appendChild(criarEl("span", "subtitulo-topico", t.subtitulo));
      link.appendChild(cont);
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
        if (listaGuia) listaGuia.style.display = "";
        renderizarTopicos(dadosInicio.topicos);
        return;
      }

      if (calloutPrimeiraVez) calloutPrimeiraVez.style.display = "none";
      if (listaGuia) listaGuia.style.display = "none";

      const resultados = [];
      const termoN = normalizarTexto(termo);

      // 0. Guia de referência e glossário
      if (dadosGuia) {
        dadosGuia.entradas.forEach(g => {
          const alvo = normalizarTexto([g.nome, g.o_que_e, g.serve, g.faixa, g.cuidado, g.busca].join(" "));
          if (alvo.includes(termoN)) {
            resultados.push({ n: "G", titulo: g.nome, subtitulo: "Guia de referência · " + g.painel, href: "guia.html#" + g.id });
          }
        });
      }
      if (dadosGlossario) {
        dadosGlossario.termos.forEach(w => {
          if (normalizarTexto(w.nome + " " + w.texto).includes(termoN)) {
            resultados.push({ n: "A", titulo: w.nome, subtitulo: "Glossário · " + w.texto.slice(0, 60), href: "glossario.html" });
          }
        });
      }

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

  // Sem internet e sem roteador (textContent, sem innerHTML)
  const containerSemRoteador = document.getElementById("lista-sem-roteador");
  if (containerSemRoteador && dados.sem_roteador) {
    containerSemRoteador.textContent = "";
    dados.sem_roteador.forEach(d => {
      const item = criarEl("div", "item-linha");
      item.appendChild(criarEl("span", "item-nome-padrao", d.titulo));
      item.appendChild(criarEl("span", "item-descricao", d.texto));
      containerSemRoteador.appendChild(item);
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

// ---------------------------------------------------------------------------
// Guia de referência, Glossário e Passo a passo (só textContent, sem innerHTML)
// ---------------------------------------------------------------------------

function criarEl(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined && texto !== null) el.textContent = texto;
  return el;
}

function normalizarTexto(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function classePainel(p) {
  if (p.indexOf("Só no app") === 0) return "painel-app";
  if (p.indexOf("só mostra") !== -1) return "painel-leitura";
  if (p.indexOf("em parte") !== -1) return "painel-parte";
  return "painel-sim";
}

async function inicializarGuia() {
  const raiz = document.getElementById("guia-lista");
  const indice = document.getElementById("guia-indice");
  const inputBusca = document.getElementById("busca-guia");
  const contagem = document.getElementById("guia-contagem");
  if (!raiz) return;
  let dados;
  try {
    dados = await carregarDados("guia");
  } catch (e) {
    console.error(e);
    raiz.textContent = "Não foi possível carregar o guia.";
    return;
  }

  const blocos = [];
  const secoes = {};

  dados.categorias.forEach(cat => {
    const secao = criarEl("section", "guia-secao");
    secao.id = "cat-" + cat.id;
    secao.appendChild(criarEl("h2", "secao-titulo", cat.nome.toUpperCase()));
    secao.appendChild(criarEl("p", "guia-secao-texto", cat.texto));
    const corpo = criarEl("div", "guia-corpo");
    secao.appendChild(corpo);
    secoes[cat.id] = { secao, corpo };
    raiz.appendChild(secao);

    if (indice) {
      const a = criarEl("a", "chip-indice", cat.nome);
      a.href = "#cat-" + cat.id;
      indice.appendChild(a);
    }
  });

  const campos = [
    ["o_que_e", "O que é"],
    ["serve", "Para que serve na igreja"],
    ["faixa", "Faixa e unidade"],
    ["cuidado", "Cuidado / o que não mexer"],
    ["painel", "No painel ou só no app original?"],
    ["tela", "Onde fica"],
  ];

  dados.entradas.forEach(e => {
    const det = criarEl("details", "guia-card");
    det.id = e.id;
    const sum = criarEl("summary", "guia-resumo");
    sum.appendChild(criarEl("span", "guia-nome", e.nome));
    sum.appendChild(criarEl("span", "guia-selo " + classePainel(e.painel), e.painel));
    det.appendChild(sum);
    const dl = criarEl("dl", "guia-campos");
    campos.forEach(([chave, rotulo]) => {
      if (!e[chave]) return;
      const bloco = criarEl("div", "guia-campo" + (chave === "cuidado" ? " guia-campo-cuidado" : ""));
      bloco.appendChild(criarEl("dt", null, rotulo));
      bloco.appendChild(criarEl("dd", null, e[chave]));
      dl.appendChild(bloco);
    });
    det.appendChild(dl);
    secoes[e.cat].corpo.appendChild(det);
    const texto = normalizarTexto([e.nome, e.o_que_e, e.serve, e.faixa, e.cuidado, e.painel, e.tela, e.busca].join(" "));
    blocos.push({ e, det, texto });
  });

  function filtrar() {
    const termos = normalizarTexto(inputBusca ? inputBusca.value : "").split(/\s+/).filter(Boolean);
    let achados = 0;
    blocos.forEach(b => {
      const ok = termos.every(t => b.texto.indexOf(t) !== -1);
      b.det.hidden = !ok;
      if (ok) achados++;
    });
    blocos.forEach(b => { if (termos.length) b.det.open = achados <= 6 && !b.det.hidden; });
    Object.keys(secoes).forEach(k => {
      const visiveis = secoes[k].corpo.querySelectorAll("details:not([hidden])").length;
      secoes[k].secao.hidden = visiveis === 0;
    });
    if (contagem) {
      contagem.textContent = termos.length
        ? (achados === 0 ? "Nenhum resultado. Tente: microfonia, 48 V, ganho, atraso, DCA." : achados + " resultado(s)")
        : blocos.length + " itens no guia";
    }
  }

  function irParaHash() {
    const id = decodeURIComponent((location.hash || "").replace("#", ""));
    if (!id) return;
    const alvo = document.getElementById(id);
    if (!alvo) return;
    if (alvo.tagName === "DETAILS") {
      if (inputBusca && inputBusca.value) { inputBusca.value = ""; filtrar(); }
      alvo.open = true;
      alvo.classList.add("destacado");
    }
    alvo.scrollIntoView({ block: "start" });
  }

  if (inputBusca) {
    inputBusca.addEventListener("input", filtrar);
    const q = new URLSearchParams(location.search).get("q");
    if (q) inputBusca.value = q;
  }
  filtrar();
  window.addEventListener("hashchange", irParaHash);
  irParaHash();
}

async function inicializarGlossario() {
  const lista = document.getElementById("lista-glossario");
  const inputBusca = document.getElementById("busca-glossario");
  const contagem = document.getElementById("glossario-contagem");
  if (!lista) return;
  let dados;
  try { dados = await carregarDados("glossario"); } catch (e) { console.error(e); return; }
  const itens = dados.termos.slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const linhas = itens.map(t => {
    const li = criarEl("div", "item-linha");
    li.appendChild(criarEl("span", "item-nome-padrao", t.nome));
    li.appendChild(criarEl("span", "item-descricao", t.texto));
    lista.appendChild(li);
    return { li, texto: normalizarTexto(t.nome + " " + t.texto) };
  });
  function filtrar() {
    const termos = normalizarTexto(inputBusca ? inputBusca.value : "").split(/\s+/).filter(Boolean);
    let n = 0;
    linhas.forEach(l => {
      const ok = termos.every(t => l.texto.indexOf(t) !== -1);
      l.li.hidden = !ok;
      if (ok) n++;
    });
    if (contagem) contagem.textContent = n === 0 ? "Nenhum termo encontrado." : n + " termo(s)";
  }
  if (inputBusca) inputBusca.addEventListener("input", filtrar);
  filtrar();
}

async function inicializarPassos() {
  const raiz = document.getElementById("lista-tarefas");
  if (!raiz) return;
  let dados;
  try { dados = await carregarDados("passos"); } catch (e) { console.error(e); return; }
  dados.tarefas.forEach((t, i) => {
    const card = criarEl("section", "tarefa-card");
    card.id = t.id;
    const cab = criarEl("div", "tarefa-cabecalho");
    cab.appendChild(criarEl("span", "numero-passo", String(i + 1)));
    const tit = criarEl("div", "tarefa-titulos");
    tit.appendChild(criarEl("h2", "tarefa-titulo", t.titulo));
    tit.appendChild(criarEl("p", "tarefa-intro", t.intro));
    cab.appendChild(tit);
    card.appendChild(cab);
    const ol = criarEl("ol", "tarefa-passos");
    t.passos.forEach(p => ol.appendChild(criarEl("li", null, p)));
    card.appendChild(ol);
    if (t.aviso) card.appendChild(criarEl("p", "tarefa-aviso", "Atenção: " + t.aviso));
    raiz.appendChild(card);
  });
  if (location.hash) {
    const alvo = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (alvo) alvo.scrollIntoView({ block: "start" });
  }
}
