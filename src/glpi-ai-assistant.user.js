// ==UserScript==
// @name         GLPI AI Assistant – acompanhamentos com IA local (Ollama)
// @namespace    https://github.com/vinigoezz/GLPI-AI-Assistant
// @version      3.14.0
// @license      MIT
// @description  Botão "✨ Melhorar texto" em cada chamado + painel "📋 Lote IA" para atualizar vários chamados de uma vez. IA roda no seu PC (Ollama). Não usa a API do GLPI.
// @author       vinigoezz
// @homepageURL  https://github.com/vinigoezz/GLPI-AI-Assistant
// @supportURL   https://github.com/vinigoezz/GLPI-AI-Assistant/issues
// @match        https://glpi.suaempresa.com.br/*
// @updateURL    https://raw.githubusercontent.com/vinigoezz/GLPI-AI-Assistant/main/src/glpi-ai-assistant.user.js
// @downloadURL  https://raw.githubusercontent.com/vinigoezz/GLPI-AI-Assistant/main/src/glpi-ai-assistant.user.js
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ====== CONFIGURAÇÃO — ajuste antes de usar ======
  const CONFIG = {
    ollamaUrl: 'http://localhost:11434',
    modelo: 'auto',            // 'auto' = usa o melhor modelo instalado no PC (veja MODELOS_PREFERIDOS) ou fixe um nome, ex.: 'gemma3:4b'
    tomPadrao: 'tecnico',      // 'tecnico' ou 'usuario'
    tamanhoPadrao: 'detalhado', // 'detalhado' (6 a 12 linhas, com seções) ou 'curto' (2 a 5 frases)
    usarDescricao: true,       // envia título + descrição do chamado como contexto para a IA
    somenteTimeline: true,     // true = botão só em acompanhamento/tarefa/solução; false = qualquer editor
    timeoutMs: 90000,          // tempo máximo esperando a IA COMEÇAR a responder (carregar + ler o pedido)
    inatividadeMs: 45000,      // depois que começou: desiste só se a IA ficar este tempo sem escrever nada
    manterCarregado: '60m',    // tempo que o modelo fica na memória depois do último uso
    preaquecer: true,          // ao abrir o GLPI, já carrega a IA na memória em segundo plano
    painelLote: true,          // mostra o botão flutuante "📋 Lote IA"
    privadoPadraoLote: false,  // acompanhamentos do lote nascem privados?
  };
  // ==================================================

  // Prompt enxuto: cada palavra aqui é lida pela IA em TODO pedido (impacta direto a velocidade).
  const SYSTEM_PROMPT = `Você redige atualizações de chamados de TI no GLPI, em português do Brasil, a partir do rascunho rápido do técnico. Devolva só o texto final.
Regras:
1. Ações, resultados e pendências vêm SOMENTE do rascunho (e do acompanhamento anterior, se houver). Nunca invente fatos, testes, prazos ou resultados.
2. Título e descrição só dão contexto (equipamento, sistema, local). Não cite nomes, telefones, e-mails nem assinaturas.
3. Mantenha termos técnicos, modelos, códigos de erro, IPs e patrimônios. Corrija o português e expanda abreviações (usu = usuário, note = notebook, vc = você).
4. Omita a seção que não tiver informação. Sem título, comentários, aspas ou markdown.
5. Com "Acompanhamento anterior", escreva a CONTINUIDADE com foco nas novidades; sem novidades, reescreva o anterior de forma completa.
6. Acompanhamento registra o ANDAMENTO: nunca diga resolvido, solucionado ou concluído se o rascunho não disser. Não use a seção "Resultado".`;

  const TONS = {
    tecnico: 'Público: equipe técnica (registro interno). Linguagem técnica, objetiva e impessoal.',
    usuario: 'Público: o usuário que abriu o chamado. Linguagem cordial, simples e sem jargão.',
  };

  const TAMANHOS = {
    detalhado: {
      tecnico: `Formato (6 a 12 linhas, nesta ordem):
Solicitação: o que foi pedido.
Ações realizadas: (linha sozinha) e uma lista "- " com cada ação do rascunho.
Andamento/Pendências: situação atual e o que falta.
Próximos passos: o que será feito a seguir.`,
      usuario: 'Formato: mensagem cordial ao usuário, 5 a 10 linhas em parágrafos curtos: cumprimento; o que foi pedido; o que foi feito; o que está pendente; o que ele precisa fazer (se houver); "Permanecemos à disposição." Sem jargão, falando com "você".',
    },
    curto: {
      tecnico: 'Formato: 2 a 5 frases objetivas, voz impessoal ("Realizado...", "Verificado..."): o que foi feito, pendências, próximos passos.',
      usuario: 'Formato: 2 a 5 frases cordiais e simples, falando com o usuário. Deixe claro o que se espera dele, se houver.',
    },
  };

  const TIPOS = {
    acompanhamento: 'Tipo de registro: acompanhamento (andamento do chamado).',
    tarefa: 'Tipo de registro: tarefa (atividade técnica executada).',
    solucao: 'Tipo de registro: solução. Inclua a causa (somente se informada no rascunho) e o que resolveu o problema. Neste tipo de registro, pode dizer que o problema foi resolvido, se o rascunho indicar.',
  };

  // Exemplos (few-shot): modelos pequenos copiam o tamanho e o formato destes textos. Troque pelos seus!
  // Formato de cada exemplo: [título, descrição, rascunho, texto final]
  const EXEMPLOS = {
    detalhado: {
      tecnico: [
        ['Desconexão frequente do e-mail', 'Meu e-mail desconecta toda hora e estou perdendo ligações e compromissos da agenda.',
          'recebi os adaptadores de rede, falta instalar no note da usuaria, vou agendar com ela',
          'Solicitação: desconexões frequentes do e-mail, com impacto em ligações e compromissos da agenda.\n\nAções realizadas:\n- Recebidos os adaptadores de rede para o equipamento da usuária.\n\nAndamento/Pendências: pendente a instalação dos adaptadores de rede no notebook da usuária.\n\nPróximos passos: agendar com a usuária a instalação dos adaptadores.'],
        ['Notebook provisório', 'Solicito notebook provisório para colaboradora em trabalho remoto durante dezembro.',
          'Anterior: Equipamento repassado. Pendente assinatura do termo.\nNovo: termo assinado hoje, pode encerrar',
          'Solicitação: notebook provisório para trabalho remoto durante dezembro.\n\nAções realizadas:\n- Equipamento repassado à colaboradora, conforme registrado no acompanhamento anterior.\n- Recebido o termo de uso assinado.\n\nAndamento/Pendências: entrega concluída e termo de responsabilidade assinado; não há pendências.\n\nPróximos passos: chamado apto para encerramento.'],
      ],
      usuario: [
        ['Problema ao conectar com a VPN', 'Não consigo conectar na VPN desde ontem, aparece erro de certificado.',
          'resetei certificado da vpn, conectou, pedi pra testar amanha cedo',
          'Olá!\n\nRecebemos o seu chamado sobre a dificuldade de conexão com a VPN e já realizamos o atendimento.\n\nRedefinimos o certificado de acesso vinculado ao seu usuário e, após o procedimento, a conexão com a VPN voltou a funcionar normalmente.\n\nPedimos, por gentileza, que você teste o acesso amanhã no início do expediente. Caso encontre qualquer dificuldade, é só responder a este chamado.\n\nPermanecemos à disposição.'],
        ['Notebook provisório', 'Solicito notebook provisório para colaboradora em trabalho remoto durante dezembro.',
          'Anterior: Equipamento repassado. Pendente assinatura do termo.\nNovo: termo assinado hoje, pode encerrar',
          'Olá!\n\nDando continuidade ao seu chamado sobre o notebook provisório: o equipamento já havia sido entregue e agora recebemos o termo de uso assinado.\n\nCom isso, a entrega está concluída e o chamado será encerrado.\n\nSe precisar de algo durante o uso do notebook, é só abrir um novo chamado.\n\nPermanecemos à disposição.'],
      ],
    },
    curto: {
      tecnico: [
        ['', '', 'usuario sem acesso vpn, resetei certificado, funcionou, pedi pra testar amanha cedo',
          'Identificada falha de conexão com a VPN. O certificado do usuário foi redefinido e a conexão foi restabelecida. Solicitado ao usuário que valide o acesso no início do expediente de amanhã.'],
        ['', '', 'impressora 2 andar nao imprime, fila travada, limpei spooler, voltou',
          'Verificado que a fila de impressão da impressora do 2º andar estava travada. Realizada a limpeza do spooler de impressão e a impressora voltou a funcionar normalmente.'],
      ],
      usuario: [
        ['', '', 'usuario sem acesso vpn, resetei certificado, funcionou, pedi pra testar amanha cedo',
          'Olá! Identificamos o problema no seu acesso à VPN e redefinimos o seu certificado, e a conexão já voltou a funcionar. Pedimos, por gentileza, que você teste o acesso amanhã no início do expediente e nos avise caso o problema volte.'],
        ['', '', 'aguardando usu enviar print do erro',
          'Olá! Para darmos continuidade ao atendimento, precisamos que você nos envie um print da mensagem de erro que aparece na tela. Assim que recebermos, seguiremos com a análise.'],
      ],
    },
  };

  const LOG = (...a) => console.log('%c[GLPI IA]', 'color:#7d3cff;font-weight:bold', ...a);
  LOG('script v3 carregado em', location.href);

  const CHAVE_TOM = 'glpi-melhorar:tom';
  const CHAVE_TAM = 'glpi-melhorar:tamanho';
  const CHAVE_LOTE = 'glpi-melhorar:lote';
  const CHAVE_ATU = 'glpi-melhorar:atualizados';   // { idDoChamado: data/hora da última publicação }
  const CHAVE_OCULTAR = 'glpi-melhorar:ocultar-atualizados';
  const CHAVE_REMOVIDOS = 'glpi-melhorar:removidos';
  const CHAVE_RECOLHER = 'glpi-melhorar:recolher-removidos';
  const lerLS = (k, padrao) => { try { const v = localStorage.getItem(k); return v === null ? padrao : v; } catch { return padrao; } };
  const gravarLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignora */ } };

  // ================= controle de "Já atualizado" =================
  function lerAtualizados() {
    try { return JSON.parse(lerLS(CHAVE_ATU, '{}')) || {}; } catch { return {}; }
  }
  function marcarAtualizado(id) {
    const mapa = lerAtualizados();
    mapa[String(id)] = Date.now();
    const limite = Date.now() - 30 * 24 * 3600 * 1000; // guarda só os últimos 30 dias
    Object.keys(mapa).forEach((k) => { if (mapa[k] < limite) delete mapa[k]; });
    gravarLS(CHAVE_ATU, JSON.stringify(mapa));
  }
  function ehHoje(ts) { return new Date(ts).toDateString() === new Date().toDateString(); }
  function rotuloAtualizado(ts) {
    const d = new Date(ts);
    const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return ehHoje(ts) ? '✔ Já atualizado hoje às ' + hora : '✔ Atualizado em ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + hora;
  }

  // Acompanhamento salvo pela tela normal do GLPI também conta como "atualizado"
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (!f || !f.getAttribute) return;
    const action = (f.getAttribute('action') || '').toLowerCase();
    const itemsId = f.querySelector && f.querySelector('input[name="items_id"]');
    const itemtype = f.querySelector && f.querySelector('input[name="itemtype"]');
    if (action.includes('itilfollowup.form.php') && f.querySelector('[name="add"]') && itemsId && (!itemtype || itemtype.value === 'Ticket')) {
      marcarAtualizado(itemsId.value);
      LOG('chamado', itemsId.value, 'marcado como atualizado');
    }
  }, true);

  // ================= IA (Ollama) =================

  // Separa "Anterior: ... / Novo: ..." (colado pelo botão ↪) do resto do rascunho.
  function separarRascunho(rascunho) {
    const m = rascunho.match(/^\s*Anterior:\s*([\s\S]*?)(?:\n\s*Novo:\s*([\s\S]*))?$/i);
    if (!m) return { anterior: '', novo: rascunho.trim() };
    return { anterior: m[1].replace(/\s+/g, ' ').trim(), novo: (m[2] || '').trim() };
  }

  function mensagemUsuario(titulo, descricao, rascunho) {
    const { anterior, novo } = separarRascunho(rascunho);
    const partes = [];
    if (titulo) partes.push('Título do chamado: ' + titulo);
    if (descricao) partes.push('Descrição aberta pelo usuário: ' + descricao);
    if (anterior) partes.push('Acompanhamento anterior (histórico): ' + anterior);
    if (anterior && !novo) partes.push('Rascunho do técnico: (sem novidades: reescreva o acompanhamento anterior de forma completa)');
    else partes.push('Rascunho do técnico: ' + novo);
    return partes.join('\n');
  }

  // ctx = { titulo, descricao }
  function montarMensagens(rascunho, tom, tipo, ctx, tamanho) {
    const t = TONS[tom] ? tom : 'tecnico';
    const tam = TAMANHOS[tamanho] ? tamanho : 'detalhado';
    const sistema = [SYSTEM_PROMPT, TONS[t], TAMANHOS[tam][t], TIPOS[tipo] || TIPOS.acompanhamento].join('\n\n');
    const msgs = [{ role: 'system', content: sistema }];
    for (const [tit, desc, r, resp] of EXEMPLOS[tam][t]) {
      msgs.push({ role: 'user', content: mensagemUsuario(tit, desc, r) });
      msgs.push({ role: 'assistant', content: resp });
    }
    const c = ctx || {};
    msgs.push({ role: 'user', content: mensagemUsuario(c.titulo || '', CONFIG.usarDescricao ? (c.descricao || '') : '', rascunho) });
    return msgs;
  }

  // Texto de um bloco HTML, com espaço entre parágrafos.
  function textoDe(el) {
    if (!el) return '';
    const copia = el.cloneNode(true);
    copia.querySelectorAll('p,div,li,br,tr,h1,h2,h3,h4').forEach((n) => n.after(' '));
    return copia.textContent.replace(/\s+/g, ' ').trim();
  }

  // Lê título e descrição do chamado de uma página (ou aba) do GLPI.
  function extrairContexto(doc) {
    const bloco = doc.querySelector('.ITILContent');
    return {
      titulo: textoDe(bloco && bloco.querySelector('.card-title')).slice(0, 200),
      descricao: textoDe(bloco && bloco.querySelector('.rich_text_container')).slice(0, 600),  // limite = velocidade
    };
  }

  // Último acompanhamento da timeline = o de maior número (vale para timeline normal ou invertida).
  function ultimoAcompanhamento(doc) {
    let melhor = null;
    doc.querySelectorAll('.timeline-item.ITILFollowup[data-items-id]').forEach((item) => {
      const n = parseInt(item.getAttribute('data-items-id'), 10);
      if (!isNaN(n) && (!melhor || n > melhor.n)) melhor = { n, item };
    });
    if (!melhor) return '';
    const conteudo = melhor.item.querySelector('.read-only-content') || melhor.item.querySelector('.timeline-content');
    return textoDe(conteudo).slice(0, 800);
  }

  // Igual ao ultimoAcompanhamento, mas mantém parágrafos e listas (para repetir o texto sem IA).
  function ultimoAcompanhamentoFormatado(doc) {
    let melhor = null;
    doc.querySelectorAll('.timeline-item.ITILFollowup[data-items-id]').forEach((item) => {
      const n = parseInt(item.getAttribute('data-items-id'), 10);
      if (!isNaN(n) && (!melhor || n > melhor.n)) melhor = { n, item };
    });
    if (!melhor) return '';
    const conteudo = melhor.item.querySelector('.read-only-content') || melhor.item.querySelector('.timeline-content');
    if (!conteudo) return '';
    const copia = conteudo.cloneNode(true);
    copia.querySelectorAll('li').forEach((n) => n.prepend('- '));
    copia.querySelectorAll('li,br').forEach((n) => n.after('\n'));                  // itens de lista: linha a linha
    copia.querySelectorAll('p,div,tr,h1,h2,h3,h4,ul,ol').forEach((n) => n.after('\n\n')); // parágrafos: linha em branco
    return copia.textContent.split('\n').map((l) => l.replace(/\s+/g, ' ').trim())
      .join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function rascunhoComAnterior(anterior, atual) {
    const novo = (atual || '').trim();
    return 'Anterior: ' + anterior + '\nNovo: ' + (separarRascunho(novo).anterior ? separarRascunho(novo).novo : novo);
  }

  // Remove "pensamentos", rótulos, aspas e markdown que modelos pequenos às vezes devolvem.
  function limparResposta(txt) {
    return txt
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^\s*(texto final|resposta|acompanhamento|registro)\s*:\s*/i, '')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .trim()
      .replace(/^["“”']+|["“”']+$/g, '')
      .trim();
  }

  // Ordem de preferência quando modelo = 'auto' (o primeiro que estiver instalado no PC é usado)
  const MODELOS_PREFERIDOS = ['gemma3:4b', 'gemma3:12b', 'gemma3:1b']; // gemma3:4b = padrão do time
  let modeloEscolhido = null;

  // Modelos que falharam ao carregar neste PC (ex.: falta de memória) são pulados por 7 dias.
  const CHAVE_FALHOS = 'glpi-melhorar:modelos-falhos';
  function lerFalhos() {
    let mapa = {};
    try { mapa = JSON.parse(lerLS(CHAVE_FALHOS, '{}')) || {}; } catch { mapa = {}; }
    const limite = Date.now() - 7 * 24 * 3600 * 1000;
    Object.keys(mapa).forEach((k) => { if (mapa[k] < limite) delete mapa[k]; });
    return mapa;
  }
  function marcarFalho(modelo) {
    const mapa = lerFalhos();
    mapa[modelo] = Date.now();
    gravarLS(CHAVE_FALHOS, JSON.stringify(mapa));
  }

  async function modeloAtivo() {
    if (CONFIG.modelo !== 'auto') return CONFIG.modelo;
    if (modeloEscolhido) return modeloEscolhido;
    let nomes = [];
    try {
      const r = await fetch(CONFIG.ollamaUrl.replace(/\/$/, '') + '/api/tags');
      if (r.status === 403) throw new Error('O Ollama recusou o GLPI: configure OLLAMA_ORIGINS e reinicie o Ollama.');
      const dados = await r.json();
      nomes = (dados.models || []).map((m) => m.name);
    } catch (e) {
      if (e.message.startsWith('O Ollama')) throw e;
      throw new Error(ERRO_CONEXAO);
    }
    const falhos = lerFalhos();
    const usaveis = nomes.filter((n) => !falhos[n]);
    const achado = MODELOS_PREFERIDOS.find((m) => usaveis.includes(m)) || usaveis.find((n) => !/embed/i.test(n));
    if (!achado) {
      if (nomes.length) throw new Error('Nenhum modelo instalado conseguiu carregar neste PC (provável falta de memória). Feche programas pesados ou rode: ollama pull gemma3:4b');
      throw new Error('Nenhum modelo instalado no Ollama. Rode o instalador ou: ollama pull gemma3:4b');
    }
    modeloEscolhido = achado;
    LOG('modelo escolhido automaticamente:', achado, '(instalados:', nomes.join(', ') + ')');
    return achado;
  }

  const ERRO_CONEXAO = 'Não consegui falar com o Ollama. Ele está aberto? O OLLAMA_ORIGINS está configurado? (veja o guia)';

  const ERRO_INTERROMPIDO = 'Geração interrompida.';

  const NUM_CTX = 4096; // precisa ser igual em todos os pedidos, senão o Ollama recarrega o modelo

  // Pede o texto à IA com streaming: onParcial(texto) é chamado enquanto ela escreve.
  async function chamarOllama(rascunho, tom, tipo, ctx, tamanho, tentativa, sinal, onParcial) {
    tentativa = tentativa || 0;
    if (sinal && sinal.aborted) throw new Error(ERRO_INTERROMPIDO);
    // monta o pedido fora do try: um erro aqui não pode ser confundido com falha de conexão
    const modelo = await modeloAtivo();
    const corpo = JSON.stringify({
      model: modelo,
      messages: montarMensagens(rascunho, tom, tipo, ctx, tamanho),
      stream: true,
      keep_alive: CONFIG.manterCarregado,
      options: { temperature: 0.3, num_predict: tamanho === 'curto' ? 200 : 450, num_ctx: NUM_CTX },
    });
    const ctrl = new AbortController();
    let motivo = '';
    let timer = setTimeout(() => { motivo = 'inicio'; ctrl.abort(); }, CONFIG.timeoutMs);
    const vigiar = () => { clearTimeout(timer); timer = setTimeout(() => { motivo = 'parou'; ctrl.abort(); }, CONFIG.inatividadeMs); };
    const aoParar = () => { motivo = 'usuario'; ctrl.abort(); };
    if (sinal) sinal.addEventListener('abort', aoParar);
    const encerrar = () => { clearTimeout(timer); if (sinal) sinal.removeEventListener('abort', aoParar); };
    const erroDeAbort = () => {
      if (sinal && sinal.aborted) return new Error(ERRO_INTERROMPIDO);
      if (motivo === 'parou') return new Error('A IA parou de responder no meio do texto. Tente de novo.');
      return new Error('A IA demorou mais de ' + Math.round(CONFIG.timeoutMs / 1000) + ' s para começar a responder. Feche programas pesados e tente de novo.');
    };

    let resp;
    try {
      resp = await fetch(CONFIG.ollamaUrl.replace(/\/$/, '') + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: corpo,
        signal: ctrl.signal,
      });
    } catch (e) {
      encerrar();
      if (e.name === 'AbortError') throw erroDeAbort();
      throw new Error(ERRO_CONEXAO);
    }

    if (!resp.ok) {
      encerrar();
      let dados;
      try { dados = await resp.json(); } catch { dados = {}; }
      if (sinal && sinal.aborted) throw new Error(ERRO_INTERROMPIDO);
      if (resp.status === 403) throw new Error('O Ollama recusou o GLPI: configure OLLAMA_ORIGINS e reinicie o Ollama.');
      if (resp.status === 404) { modeloEscolhido = null; throw new Error('Modelo "' + modelo + '" não instalado. Rode: ollama pull ' + modelo); }
      if (resp.status === 500 && CONFIG.modelo === 'auto' && tentativa < 3) {
        // o modelo não carregou (quase sempre falta de memória): marca e tenta o próximo menor
        LOG('modelo', modelo, 'falhou ao carregar:', dados.error || 'HTTP 500', '→ tentando um modelo menor');
        marcarFalho(modelo);
        modeloEscolhido = null;
        return chamarOllama(rascunho, tom, tipo, ctx, tamanho, tentativa + 1, sinal, onParcial);
      }
      if (resp.status === 500) throw new Error('O modelo "' + modelo + '" não conseguiu responder (provável falta de memória). Feche programas pesados ou use um modelo menor. Detalhe: ' + (dados.error || 'HTTP 500'));
      throw new Error(dados.error || 'HTTP ' + resp.status);
    }

    let bruto = '';
    try {
      if (resp.body && typeof resp.body.getReader === 'function') {
        // streaming: uma linha JSON por pedaço de texto
        const leitor = resp.body.getReader();
        const decod = new TextDecoder();
        let buffer = '';
        const processar = (linha) => {
          linha = linha.trim();
          if (!linha) return;
          let j;
          try { j = JSON.parse(linha); } catch { return; }
          if (j.error) throw new Error(j.error);
          if (j.message && j.message.content) {
            bruto += j.message.content;
            if (onParcial) { try { onParcial(limparResposta(bruto)); } catch (e) { LOG('prévia falhou', e); } }
          }
        };
        for (;;) {
          const { value, done } = await leitor.read();
          if (done) break;
          vigiar();
          buffer += decod.decode(value, { stream: true });
          let i;
          while ((i = buffer.indexOf('\n')) >= 0) { processar(buffer.slice(0, i)); buffer = buffer.slice(i + 1); }
        }
        processar(buffer);
      } else {
        // sem streaming (compatibilidade)
        const dados = await resp.json();
        bruto = (dados.message && dados.message.content) || '';
      }
    } catch (e) {
      encerrar();
      if (e.name === 'AbortError') throw erroDeAbort();
      throw e;
    }
    encerrar();
    if (sinal && sinal.aborted) throw new Error(ERRO_INTERROMPIDO);
    const texto = limparResposta(bruto);
    if (!texto) throw new Error('A IA devolveu uma resposta vazia.');
    return texto;
  }

  // Pré-carrega o modelo e já deixa as regras/exemplos lidos (cache), para o 1º clique ser rápido.
  const CHAVE_AQUEC = 'glpi-melhorar:aquecido';
  async function preaquecer() {
    if (!CONFIG.preaquecer) return;
    const ultimo = parseInt(lerLS(CHAVE_AQUEC, '0'), 10) || 0;
    if (Date.now() - ultimo < 10 * 60 * 1000) return; // no máximo a cada 10 min
    gravarLS(CHAVE_AQUEC, String(Date.now()));
    try {
      const modelo = await modeloAtivo();
      const tom = lerLS(CHAVE_TOM, CONFIG.tomPadrao);
      const tam = lerLS(CHAVE_TAM, CONFIG.tamanhoPadrao);
      await fetch(CONFIG.ollamaUrl.replace(/\/$/, '') + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelo,
          messages: montarMensagens('ok', tom, 'acompanhamento', {}, tam),
          stream: false,
          keep_alive: CONFIG.manterCarregado,
          options: { temperature: 0.3, num_predict: 1, num_ctx: NUM_CTX },
        }),
      });
      LOG('IA pré-carregada em segundo plano:', modelo);
    } catch (e) {
      LOG('pré-carregamento ignorado:', e.message);
    }
  }

  function escapar(s) {
    return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  // Converte o texto (parágrafos e linhas "- item") em HTML para o GLPI.
  function textoParaHtml(texto) {
    const out = [];
    let par = [];
    let lista = [];
    const fecharPar = () => {
      if (par.length) { out.push('<p>' + par.map(escapar).join('<br>') + '</p>'); par = []; }
    };
    const fecharLista = () => {
      if (lista.length) { out.push('<ul>' + lista.map((i) => '<li>' + escapar(i) + '</li>').join('') + '</ul>'); lista = []; }
    };
    for (const bruta of texto.split('\n')) {
      const l = bruta.trim();
      if (!l) { fecharPar(); fecharLista(); continue; }
      const m = l.match(/^[-•*]\s+(.*)$/);
      if (m) { fecharPar(); lista.push(m[1]); } else { fecharLista(); par.push(l); }
    }
    fecharPar();
    fecharLista();
    // Deixa em negrito os rótulos das seções ("Solicitação:", "Ações realizadas:"...)
    return out.join('').replace(/<p>(Solicitação|Ações realizadas|Andamento\/Pendências|Andamento|Pendências|Resultado|Próximos passos|Causa|Solução|Observação|Observações):/g, '<p><strong>$1:</strong>');
  }

  function setStatus(el, msg, tipo) {
    el.textContent = msg || '';
    el.style.color = { erro: '#c0392b', ok: '#1e8449', aviso: '#b9770e' }[tipo] || '#555';
  }

  function seletorTom() {
    const tom = document.createElement('select');
    tom.className = 'form-select form-select-sm';
    tom.style.width = 'auto';
    tom.innerHTML = '<option value="tecnico">Tom técnico</option><option value="usuario">Para o usuário</option>';
    tom.value = lerLS(CHAVE_TOM, CONFIG.tomPadrao);
    tom.addEventListener('change', () => gravarLS(CHAVE_TOM, tom.value));
    return tom;
  }

  function seletorTamanho() {
    const tam = document.createElement('select');
    tam.className = 'form-select form-select-sm';
    tam.style.width = 'auto';
    tam.innerHTML = '<option value="detalhado">Detalhado</option><option value="curto">Curto</option>';
    tam.value = lerLS(CHAVE_TAM, CONFIG.tamanhoPadrao);
    tam.addEventListener('change', () => gravarLS(CHAVE_TAM, tam.value));
    return tam;
  }

  // ================= MODO 1: botão dentro do editor =================

  const processados = new Set();

  function detectarTipo(editor) {
    const el = editor.getElement && editor.getElement();
    const form = el && el.closest('form');
    const action = ((form && form.getAttribute('action')) || '').toLowerCase();
    if (action.includes('itilsolution')) return 'solucao';
    if (action.includes('task')) return 'tarefa';
    if (action.includes('followup')) return 'acompanhamento';
    return CONFIG.somenteTimeline ? null : 'acompanhamento';
  }

  async function melhorar(editor, ui) {
    if (ui.ocupado) { if (ui.ctrl) ui.ctrl.abort(); return; } // 2º clique = parar
    const rascunho = editor.getContent({ format: 'text' }).trim();
    if (!rascunho) { setStatus(ui.status, 'Escreva um rascunho rápido primeiro.', 'aviso'); return; }

    const original = editor.getContent();
    ui.ocupado = true;
    ui.ctrl = new AbortController();
    ui.botao.textContent = '⏹ Parar';
    ui.botao.title = 'Interromper a IA e manter o seu rascunho';
    const inicio = Date.now();
    let escrevendo = false;
    const segundos = () => Math.round((Date.now() - inicio) / 1000) + ' s';
    const relogio = setInterval(() => {
      setStatus(ui.status, (escrevendo ? '✍ Escrevendo… ' : '⏳ IA lendo o chamado… ') + segundos());
    }, 1000);
    setStatus(ui.status, '⏳ IA lendo o chamado… 0 s');
    try {
      const texto = await chamarOllama(rascunho, ui.tom.value, ui.tipo, extrairContexto(document), ui.tam.value, 0, ui.ctrl.signal,
        (parcial) => { escrevendo = true; editor.setContent(textoParaHtml(parcial)); });
      editor.setContent(original);
      editor.undoManager.transact(() => editor.setContent(textoParaHtml(texto))); // Ctrl+Z volta ao rascunho
      editor.focus();
      ui.desfazer.style.display = '';
      setStatus(ui.status, 'Pronto em ' + segundos() + '! Revise antes de salvar.', 'ok');
    } catch (e) {
      editor.setContent(original); // nunca deixa texto pela metade
      if (e.message === ERRO_INTERROMPIDO) setStatus(ui.status, 'Interrompido. Seu rascunho foi mantido.', 'aviso');
      else setStatus(ui.status, 'Erro: ' + e.message, 'erro');
    } finally {
      clearInterval(relogio);
      ui.ocupado = false;
      ui.ctrl = null;
      ui.botao.disabled = false;
      ui.botao.textContent = '✨ Melhorar texto';
      ui.botao.title = 'Reescreve o rascunho com IA local (Ctrl+Shift+M)';
    }
  }

  function criarBarra(editor, tipo) {
    const barra = document.createElement('div');
    barra.setAttribute('data-glpi-ia', '1');
    barra.style.cssText = 'display:flex;gap:8px;align-items:center;margin:0 0 6px;flex-wrap:wrap;font-size:13px;';

    const botao = document.createElement('button');
    botao.type = 'button';
    botao.textContent = '✨ Melhorar texto';
    botao.title = 'Reescreve o rascunho com IA local (Ctrl+Shift+M)';
    botao.className = 'btn btn-sm btn-outline-primary';

    const tom = seletorTom();
    const tam = seletorTamanho();

    const puxar = document.createElement('button');
    puxar.type = 'button';
    puxar.textContent = '↪ Puxar último acompanhamento';
    puxar.title = 'Cola o último acompanhamento do chamado no rascunho, para a IA dar continuidade';
    puxar.className = 'btn btn-sm btn-outline-secondary';

    const desfazer = document.createElement('button');
    desfazer.type = 'button';
    desfazer.textContent = '↩ Desfazer';
    desfazer.className = 'btn btn-sm btn-outline-secondary';
    desfazer.style.display = 'none';

    const status = document.createElement('span');

    const ui = { botao, tom, tam, desfazer, status, tipo, ocupado: false };
    botao.addEventListener('click', () => melhorar(editor, ui));
    puxar.addEventListener('click', () => {
      const anterior = ultimoAcompanhamento(document);
      if (!anterior) { setStatus(status, 'Nenhum acompanhamento anterior neste chamado.', 'aviso'); return; }
      const texto = rascunhoComAnterior(anterior, editor.getContent({ format: 'text' }));
      editor.undoManager.transact(() => editor.setContent(texto.split('\n').map((l) => '<p>' + escapar(l) + '</p>').join('')));
      editor.focus();
      try { editor.selection.select(editor.getBody(), true); editor.selection.collapse(false); } catch { /* cursor no fim é opcional */ }
      setStatus(status, 'Último acompanhamento colado. Escreva a novidade depois de "Novo:".', 'ok');
    });
    desfazer.addEventListener('click', () => {
      editor.undoManager.undo();
      desfazer.style.display = 'none';
      setStatus(status, 'Rascunho restaurado.');
    });

    try {
      if (editor.shortcuts && editor.shortcuts.add) {
        editor.shortcuts.add('ctrl+shift+m', 'Melhorar texto', () => melhorar(editor, ui));
      }
    } catch { /* atalho é opcional */ }

    barra.append(botao, puxar, tom, tam, desfazer, status);
    return barra;
  }

  function anexar(editor) {
    if (!editor || processados.has(editor.id)) return;
    const tipo = detectarTipo(editor);
    const el = editor.getElement && editor.getElement();
    const form = el && el.closest('form');
    LOG('editor encontrado:', editor.id, '| form action:', form ? form.getAttribute('action') : '(sem form)', '| tipo:', tipo || 'ignorado');
    if (!tipo) return;

    const instalar = () => {
      const container = editor.getContainer();
      if (!container || processados.has(editor.id)) return;
      processados.add(editor.id);
      container.parentNode.insertBefore(criarBarra(editor, tipo), container);
      LOG('botão instalado no editor', editor.id);
    };
    if (editor.initialized) instalar(); else editor.on('init', instalar);
  }

  function iniciarEditores(tm) {
    const existentes = (typeof tm.get === 'function' && tm.get()) || tm.editors || [];
    Array.from(existentes).forEach(anexar);
    tm.on('AddEditor', (e) => anexar(e.editor));
  }

  // ================= MODO 2: painel em lote =================
  // Usa a sua sessão logada no GLPI e o mesmo formulário da tela (não precisa da API).

  const raiz = () => (window.CFG_GLPI && window.CFG_GLPI.root_doc) || '';
  const urlGlpi = (caminho) => location.origin + raiz() + caminho;

  let linhas = carregarLote();
  let ocupadoLote = false;
  let ultimaSincronizacao = 0;
  let removidos = carregarRemovidos();

  function carregarRemovidos() {
    try { return JSON.parse(lerLS(CHAVE_REMOVIDOS, '[]')) || []; } catch { return []; }
  }
  function salvarRemovidos() {
    gravarLS(CHAVE_REMOVIDOS, JSON.stringify(removidos.map(({ id, titulo, rascunho, resultado, manual, removidoEm }) => ({ id, titulo, rascunho, resultado, manual, removidoEm }))));
  }

  function removerLinha(l) {
    linhas = linhas.filter((x) => x !== l);
    removidos.unshift({ id: l.id, titulo: l.titulo, rascunho: l.rascunho || '', resultado: l.resultado || '', manual: !!l.manual, removidoEm: Date.now() });
    salvarLote(); salvarRemovidos(); renderizar();
    msg('#' + l.id + ' foi para "Chamados que você removeu". Use ↩ Restaurar para trazer de volta.', 'aviso');
  }

  function restaurarLinha(r) {
    removidos = removidos.filter((x) => x !== r);
    linhas.unshift({ id: r.id, titulo: r.titulo, rascunho: r.rascunho, resultado: r.resultado, manual: r.manual });
    salvarLote(); salvarRemovidos(); renderizar();
    msg('#' + r.id + ' voltou para a fila.', 'ok');
  }

  function carregarLote() {
    try { return JSON.parse(lerLS(CHAVE_LOTE, '[]')) || []; } catch { return []; }
  }
  function salvarLote() {
    gravarLS(CHAVE_LOTE, JSON.stringify(linhas.map(({ id, titulo, rascunho, resultado, manual, novo, foraDaFila, publicar, rascunhoGerado }) => ({ id, titulo, rascunho, resultado, manual, novo, foraDaFila, publicar, rascunhoGerado }))));
  }

  async function baixarDoc(u, ajax) {
    const r = await fetch(u, {
      credentials: 'same-origin',
      headers: ajax ? { 'X-Requested-With': 'XMLHttpRequest' } : {},
    });
    if (!r.ok) throw new Error('GLPI respondeu HTTP ' + r.status);
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    if (doc.querySelector('input[name="login_name"], form[action*="login.php"]')) {
      throw new Error('Sua sessão do GLPI expirou. Faça login de novo e tente outra vez.');
    }
    return doc;
  }

  async function buscarMeusChamados() {
    const p = new URLSearchParams({
      'criteria[0][field]': '5', 'criteria[0][searchtype]': 'equals', 'criteria[0][value]': 'myself',
      'criteria[1][link]': 'AND', 'criteria[1][field]': '12', 'criteria[1][searchtype]': 'equals', 'criteria[1][value]': 'notold',
      'itemtype': 'Ticket', 'start': '0',
    });
    const doc = await baixarDoc(urlGlpi('/front/ticket.php?' + p.toString()));
    const achados = new Map();
    doc.querySelectorAll('table a[href*="ticket.form.php"]').forEach((a) => {
      const m = (a.getAttribute('href') || '').match(/[?&]id=(\d+)/);
      if (!m) return;
      const texto = a.textContent.replace(/\s+/g, ' ').trim();
      const atual = achados.get(m[1]);
      // prefere o texto do título ao texto da coluna ID
      if (atual === undefined || (/^\d*$/.test(atual) && !/^\d*$/.test(texto))) achados.set(m[1], texto);
    });
    return [...achados].map(([id, titulo]) => ({ id, titulo: /^\d*$/.test(titulo) ? '' : titulo }));
  }

  function acharFormNovoAcompanhamento(doc, id) {
    return [...doc.querySelectorAll('form[action*="itilfollowup.form.php"]')].find((f) => {
      const itemsId = f.querySelector('input[name="items_id"]');
      return f.querySelector('[name="add"]') && itemsId && String(itemsId.value) === String(id);
    }) || null;
  }

  // Abre o chamado "por trás" e devolve o formulário de novo acompanhamento (com token CSRF novo).
  async function abrirChamado(id) {
    const pagina = await baixarDoc(urlGlpi('/front/ticket.form.php?id=' + encodeURIComponent(id)));
    const titulo = (pagina.title || '').replace(/\s*-\s*GLPI\s*$/i, '').trim();
    let form = acharFormNovoAcompanhamento(pagina, id);
    let aba = pagina;
    if (!form) {
      // GLPI 10+: o conteúdo do chamado vem pela aba principal, carregada via AJAX
      const links = [...pagina.querySelectorAll('a[href*="common.tabs.php"]')];
      const principal = links.find((a) => decodeURIComponent(a.getAttribute('href')).includes('Ticket$main')) || links[0];
      if (!principal) throw new Error('Não encontrei as abas do chamado #' + id);
      aba = await baixarDoc(new URL(principal.getAttribute('href'), location.href).href, true);
      form = acharFormNovoAcompanhamento(aba, id);
    }
    return { form, titulo, aba, ctx: extrairContexto(aba) };
  }

  // Compara só letras e números (o GLPI junta parágrafos e listas sem espaço no texto da página)
  const chave = (s) => (s || '').toLowerCase().replace(/[^a-z0-9à-ÿ]/g, '');

  async function publicarAcompanhamento(linha, privado) {
    const { form } = await abrirChamado(linha.id);
    if (!form) throw new Error('Formulário de acompanhamento não encontrado (sem permissão ou chamado fechado?)');
    const fd = new FormData(form);
    fd.set('content', textoParaHtml(linha.resultado));
    fd.set('is_private', privado ? '1' : '0');
    fd.delete('add');
    fd.append('add', form.querySelector('[name="add"]').getAttribute('value') || '');
    const destino = new URL(form.getAttribute('action'), location.href).href;
    const r = await fetch(destino, { method: 'POST', body: fd, credentials: 'same-origin' });
    if (!r.ok) throw new Error('GLPI respondeu HTTP ' + r.status + ' ao salvar');

    // Confere se o texto apareceu na timeline do chamado
    const trecho = chave(linha.resultado).slice(0, 40);
    const depois = await abrirChamado(linha.id);
    return chave(depois.aba.body ? depois.aba.body.textContent : '').includes(trecho);
  }

  // ---------- interface do painel ----------
  let painel = null;
  const refs = {};

  function injetarEstilo() {
    const css = `
    #gia-fab{position:fixed;right:18px;bottom:18px;z-index:10000;background:#5b2be0;color:#fff;border:0;border-radius:24px;padding:10px 16px;font:600 14px system-ui;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}
    #gia-fab:hover{background:#4a20c2}
    #gia-fundo{position:fixed;inset:0;z-index:10001;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding:3vh 2vw;font:14px system-ui;color:#222}
    #gia-painel{background:#fff;border-radius:10px;width:min(1200px,100%);max-height:94vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.3)}
    #gia-painel header,#gia-painel footer{padding:12px 16px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #eee}
    #gia-painel footer{border-top:1px solid #eee;border-bottom:0}
    #gia-painel h3{margin:0 auto 0 0;font-size:17px}
    #gia-corpo{overflow:auto;padding:0 16px}
    #gia-painel table{width:100%;border-collapse:collapse}
    #gia-painel th{position:sticky;top:0;background:#fafafa;text-align:left;font-size:12px;color:#666;padding:8px 6px;border-bottom:1px solid #eee}
    #gia-painel td{vertical-align:top;padding:8px 6px;border-bottom:1px solid #f0f0f0}
    #gia-painel textarea{width:100%;min-height:74px;font:13px system-ui;padding:6px;border:1px solid #ccc;border-radius:6px;resize:vertical;box-sizing:border-box}
    #gia-painel .gia-tit{font-size:12px;color:#555;max-width:220px}
    #gia-painel button{border:1px solid #bbb;background:#fff;border-radius:6px;padding:6px 10px;cursor:pointer;font:13px system-ui}
    #gia-painel button.gia-prim{background:#5b2be0;color:#fff;border-color:#5b2be0}
    #gia-painel button.gia-perigo{background:#c0392b;color:#fff;border-color:#c0392b}
    #gia-painel button:disabled{opacity:.5;cursor:default}
    #gia-painel input[type=text],#gia-painel select{padding:5px 8px;border:1px solid #ccc;border-radius:6px;font:13px system-ui}
    #gia-painel .gia-vazio{padding:30px;text-align:center;color:#777}
    #gia-msg{margin-right:auto;font-size:13px}
    #gia-painel tr.gia-feito td{background:#eefaf0 !important}
    #gia-painel .gia-selo{display:inline-block;margin-top:4px;padding:2px 6px;border-radius:10px;font-size:11px;font-weight:600;background:#d4f3dc !important;color:#1e7a3a !important}
    #gia-painel .gia-selo.antigo{background:#ececec !important;color:#555 !important}
    #gia-painel .gia-resumo{font-size:12px;color:#555 !important}
    #gia-painel .gia-pub{display:flex;gap:4px;align-items:center;font-size:12px;font-weight:600;margin-bottom:4px;cursor:pointer}
    #gia-painel .gia-pub input,#gia-painel th input{width:15px;height:15px;cursor:pointer}
    #gia-painel .gia-selo.gerado{background:#ece4ff !important;color:#4b23b8 !important}
    #gia-painel .gia-selo.mudou{background:#fff1d6 !important;color:#8a5a00 !important}
    #gia-painel button.gia-parar{background:#c0392b !important;color:#fff !important;border-color:#c0392b !important;font-weight:600}
    #gia-painel button.gia-linha{font-size:12px;padding:3px 8px;margin:4px 0 0}
    #gia-painel tr.gia-sec-removidos td{background:#f4f4f6 !important;font-size:13px;font-weight:600;color:#444 !important;cursor:pointer;border-top:2px solid #ddd}
    #gia-painel tr.gia-sec-removidos .gia-aviso{display:block;font-weight:400;font-size:12px;color:#777 !important;margin-top:2px}
    #gia-painel tr.gia-removido td{background:#fafafa !important;color:#888 !important;font-size:12px}
    #gia-painel tr.gia-removido a{color:#888 !important}
    #gia-painel .gia-selo.novo{background:#dbe7ff !important;color:#2443a8 !important}
    #gia-painel .gia-selo.fora{background:#fff1d6 !important;color:#8a5a00 !important}
    /* Força cores legíveis mesmo com o tema escuro do GLPI */
    #gia-painel,#gia-painel td,#gia-painel h3,#gia-painel label,#gia-painel .gia-vazio{color:#222 !important}
    #gia-painel th{color:#555 !important;background:#f4f4f6 !important}
    #gia-painel .gia-tit{color:#444 !important}
    #gia-painel a{color:#3b4fd8 !important;text-decoration:none}
    #gia-painel textarea,#gia-painel input[type=text],#gia-painel select{background:#fff !important;color:#1a1a1a !important;border:1px solid #b5b5b5 !important;font-weight:400 !important}
    #gia-painel textarea:focus,#gia-painel input[type=text]:focus,#gia-painel select:focus{outline:2px solid #5b2be0 !important;border-color:#5b2be0 !important}
    #gia-painel textarea::placeholder,#gia-painel input::placeholder{color:#8a8a8a !important;opacity:1 !important}
    #gia-painel select option{background:#fff !important;color:#1a1a1a !important}
    #gia-painel button{background:#fff !important;color:#222 !important;border-color:#b5b5b5 !important}
    #gia-painel button.gia-prim{background:#5b2be0 !important;color:#fff !important;border-color:#5b2be0 !important}
    #gia-painel button.gia-perigo{background:#c0392b !important;color:#fff !important;border-color:#c0392b !important}`;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }

  function criarBotaoFlutuante() {
    const fab = document.createElement('button');
    fab.id = 'gia-fab';
    fab.type = 'button';
    fab.textContent = '📋 Lote IA';
    fab.title = 'Atualizar vários chamados de uma vez';
    fab.addEventListener('click', abrirPainel);
    document.body.appendChild(fab);
  }

  function el(tag, props, ...filhos) {
    const e = document.createElement(tag);
    Object.assign(e, props || {});
    filhos.forEach((f) => e.append(f));
    return e;
  }

  function abrirPainel() {
    if (painel) {
      painel.style.display = 'flex';
      renderizar();
      if (!ocupadoLote && Date.now() - ultimaSincronizacao > 60000) sincronizarFila(true);
      return;
    }

    refs.tom = seletorTom();
    refs.tam = seletorTamanho();
    refs.privado = el('input', { type: 'checkbox', checked: CONFIG.privadoPadraoLote });
    refs.novoId = el('input', { type: 'text', placeholder: 'nº do chamado', size: 12 });
    refs.btnCarregar = el('button', { type: 'button', textContent: '🔄 Atualizar fila', title: 'Sincroniza com os chamados abertos atribuídos a você no GLPI' });
    refs.btnAdd = el('button', { type: 'button', textContent: '+ Adicionar' });
    refs.btnGerar = el('button', { type: 'button', className: 'gia-prim', textContent: '✨ Gerar todos (0)', title: 'Gera os textos de todos os chamados com rascunho que ainda não foram gerados' });
    refs.btnLimparTodos = el('button', { type: 'button', textContent: '🧹 Limpar todos', title: 'Apaga os rascunhos e textos finais de todos os chamados da fila' });
    refs.btnParar = el('button', { type: 'button', className: 'gia-parar', textContent: '⏹ Parar geração', title: 'Interrompe a geração dos textos' });
    refs.btnParar.style.display = 'none';
    refs.btnPuxarTodos = el('button', { type: 'button', textContent: '↪ Puxar último em todos', title: 'Preenche os rascunhos vazios com o último acompanhamento de cada chamado' });
    refs.btnPublicar = el('button', { type: 'button', textContent: '📤 Publicar selecionados (0)' });
    refs.btnFechar = el('button', { type: 'button', textContent: '✕' });
    refs.ocultar = el('input', { type: 'checkbox', checked: lerLS(CHAVE_OCULTAR, '0') === '1' });
    refs.resumo = el('span', { className: 'gia-resumo' });
    refs.msg = el('span', { id: 'gia-msg' });
    refs.tbody = el('tbody');
    refs.todos = el('input', { type: 'checkbox', title: 'Marcar / desmarcar todos os chamados com texto final' });
    refs.todosLabel = el('label', {}, refs.todos, ' Publicar (todos)');
    refs.todosLabel.style.cssText = 'display:flex;gap:4px;align-items:center;cursor:pointer';
    refs.todos.addEventListener('change', () => {
      linhas.forEach((l) => {
        if (!(l.resultado || '').trim()) return;
        l.publicar = refs.todos.checked;
        if (l._ui && l._ui.chk) l._ui.chk.checked = l.publicar;
      });
      salvarLote();
      desarmarPublicar();
    });

    const tabela = el('table', {},
      el('thead', {}, el('tr', {},
        el('th', { textContent: 'Chamado' }),
        el('th', { textContent: 'Seu rascunho rápido' }),
        el('th', { textContent: 'Texto final (revise / edite)' }),
        el('th', {}, refs.todosLabel))),
      refs.tbody);

    const rotuloOcultar = el('label', {}, refs.ocultar, ' Ocultar já atualizados hoje');
    rotuloOcultar.style.cssText = 'display:flex;gap:4px;align-items:center;font-size:13px';
    const rotuloPrivado = el('label', {}, refs.privado, ' Privado');
    rotuloPrivado.style.cssText = 'display:flex;gap:4px;align-items:center';

    painel = el('div', { id: 'gia-fundo' },
      el('div', { id: 'gia-painel' },
        el('header', {},
          el('h3', { textContent: '📋 Atualizar chamados em lote' }),
          refs.resumo, rotuloOcultar,
          refs.btnCarregar, refs.novoId, refs.btnAdd, refs.btnFechar),
        el('div', { id: 'gia-corpo' }, tabela),
        el('footer', {}, refs.msg, refs.btnLimparTodos, refs.btnPuxarTodos, refs.tom, refs.tam, rotuloPrivado, refs.btnGerar, refs.btnParar, refs.btnPublicar)));

    painel.addEventListener('click', (e) => { if (e.target === painel && !ocupadoLote) fecharPainel(); });
    refs.btnFechar.addEventListener('click', () => { if (!ocupadoLote) fecharPainel(); });
    refs.ocultar.addEventListener('change', () => { gravarLS(CHAVE_OCULTAR, refs.ocultar.checked ? '1' : '0'); renderizar(); });
    refs.btnCarregar.addEventListener('click', () => sincronizarFila(false));
    refs.btnAdd.addEventListener('click', adicionarManual);
    refs.novoId.addEventListener('keydown', (e) => { if (e.key === 'Enter') adicionarManual(); });
    refs.btnGerar.addEventListener('click', gerarTodos);
    refs.btnPuxarTodos.addEventListener('click', puxarTodos);
    refs.btnParar.addEventListener('click', pararGeracao);
    refs.btnLimparTodos.addEventListener('click', limparTodos);
    refs.btnPublicar.addEventListener('click', publicarTodos);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && painel.style.display !== 'none' && !ocupadoLote) fecharPainel(); });

    document.body.appendChild(painel);
    renderizar();
    sincronizarFila(true);
    preaquecer();
  }

  function fecharPainel() { if (painel) painel.style.display = 'none'; desarmarPublicar(); desarmarLimpar(); }

  function msg(texto, tipo) { setStatus(refs.msg, texto, tipo); }

  function renderizar() {
    refs.tbody.innerHTML = '';
    const atualizados = lerAtualizados();
    setTimeout(atualizarContadores, 0);
    setTimeout(renderizarRemovidos, 0);
    if (!linhas.length) {
      const td = el('td', { colSpan: 4, className: 'gia-vazio', textContent: 'Nenhum chamado na fila. Clique em "🔄 Atualizar fila" ou adicione pelo número.' });
      refs.tbody.append(el('tr', {}, td));
      return;
    }
    const visiveis = linhas.filter((l) => !(refs.ocultar.checked && atualizados[l.id] && ehHoje(atualizados[l.id]) && !(l.rascunho || '').trim()));
    if (!visiveis.length) {
      refs.tbody.append(el('tr', {}, el('td', { colSpan: 4, className: 'gia-vazio', textContent: 'Todos os chamados da lista já foram atualizados hoje. 🎉' })));
      return;
    }
    setTimeout(desarmarPublicar, 0);
    visiveis.forEach((l) => {
      const link = el('a', { href: urlGlpi('/front/ticket.form.php?id=' + l.id), target: '_blank', textContent: '#' + l.id });
      link.style.fontWeight = '600';
      const rascunho = el('textarea', { value: l.rascunho || '', placeholder: 'ex.: troquei cabo de rede, voltou, aguardando usu confirmar' });
      const resultado = el('textarea', { value: l.resultado || '', placeholder: 'O texto gerado aparece aqui' });
      const status = el('span');
      status.style.fontSize = '12px';
      const remover = el('button', { type: 'button', textContent: 'Remover' });
      remover.style.cssText = 'margin-top:6px;font-size:12px;padding:3px 8px';
      const puxar = el('a', { href: '#', textContent: '↪ último', title: 'Colar o último acompanhamento no rascunho' });
      puxar.style.cssText = 'display:inline-block;margin-top:4px;font-size:12px';
      puxar.addEventListener('click', async (e) => {
        e.preventDefault();
        if (ocupadoLote) return;
        await puxarUltimo(l, true);
      });
      const repetir = el('a', { href: '#', textContent: '⧉ repetir último', title: 'Copia o último acompanhamento para o Texto final, sem IA, pronto para publicar' });
      repetir.style.cssText = 'display:inline-block;margin-top:4px;font-size:12px';
      repetir.addEventListener('click', async (e) => {
        e.preventDefault();
        if (ocupadoLote) return;
        await repetirUltimo(l);
      });

      rascunho.addEventListener('input', () => { l.rascunho = rascunho.value; salvarLote(); atualizarSeloGerado(l); atualizarContadores(); });
      resultado.addEventListener('input', () => {
        const tinha = !!(l.resultado || '').trim();
        l.resultado = resultado.value;
        const tem = !!l.resultado.trim();
        if (tem && !tinha) l.publicar = true;   // texto novo: já marca para publicar
        if (!tem) l.publicar = false;
        chk.disabled = !tem; chk.checked = !!l.publicar;
        if (!tem) l.rascunhoGerado = '';
        salvarLote(); desarmarPublicar(); atualizarSeloGerado(l); atualizarContadores();
      });
      remover.addEventListener('click', () => { if (!ocupadoLote) removerLinha(l); });

      const chk = el('input', { type: 'checkbox', checked: !!l.publicar && !!(l.resultado || '').trim(), disabled: !(l.resultado || '').trim() });
      const rotuloPub = el('label', { className: 'gia-pub', title: 'Marque para publicar este chamado' }, chk, ' Publicar');
      chk.addEventListener('change', () => { l.publicar = chk.checked; salvarLote(); desarmarPublicar(); });
      const btnLimpar = el('button', { type: 'button', className: 'gia-linha', textContent: '🧹 Limpar', title: 'Apaga o rascunho e o texto final deste chamado' });
      btnLimpar.addEventListener('click', () => { if (!ocupadoLote) limparLinha(l, true); });
      const btnGerar = el('button', { type: 'button', className: 'gia-linha', title: 'Gerar o texto só deste chamado' });
      btnGerar.addEventListener('click', () => gerarUma(l));
      const seloGerado = el('span', { className: 'gia-selo' });
      l._ui = { rascunho, resultado, status, chk, btnGerar, seloGerado, btnLimpar };
      const c2 = el('td', {}, rascunho); c2.style.width = '34%';
      const c3 = el('td', {}, resultado); c3.style.width = '40%';
      const c4 = el('td', {}, rotuloPub, el('div', {}, seloGerado), status, el('div', {}, btnGerar), el('div', {}, btnLimpar), el('div', {}, remover)); c4.style.width = '150px';
      const celula1 = el('td', {}, link, el('div', { className: 'gia-tit', textContent: l.titulo || '' }));
      const tr = el('tr', {});
      if (l.novo) celula1.append(el('div', {}, el('span', { className: 'gia-selo novo', textContent: '🆕 Novo na fila' })));
      if (l.foraDaFila) celula1.append(el('div', {}, el('span', { className: 'gia-selo fora', textContent: '⚠ Saiu da sua fila', title: 'Resolvido, fechado ou reatribuído. Ficou aqui porque tem texto seu.' })));
      if (atualizados[l.id]) {
        const selo = el('div', {}, el('span', { className: 'gia-selo' + (ehHoje(atualizados[l.id]) ? '' : ' antigo'), textContent: rotuloAtualizado(atualizados[l.id]) }));
        celula1.append(selo);
        if (ehHoje(atualizados[l.id])) tr.className = 'gia-feito';
      }
      celula1.append(el('div', {}, puxar), el('div', {}, repetir));
      tr.append(celula1, c2, c3, c4);
      refs.tbody.append(tr);
      atualizarSeloGerado(l);
    });
  }

  // Seção "Chamados que você removeu", sempre no fim da tabela
  function renderizarRemovidos() {
    refs.tbody.querySelectorAll('tr.gia-sec-removidos, tr.gia-removido').forEach((tr) => tr.remove());
    if (!removidos.length) return;
    const recolhido = lerLS(CHAVE_RECOLHER, '0') === '1';
    const titulo = el('td', { colSpan: 4 });
    titulo.append((recolhido ? '▸ ' : '▾ ') + `🗑 Chamados que você removeu (${removidos.length})`,
      el('span', { className: 'gia-aviso', textContent: 'Ficam fora da fila principal e são ignorados ao gerar e ao publicar. Saem daqui sozinhos quando forem resolvidos ou saírem da sua fila.' }));
    const sec = el('tr', { className: 'gia-sec-removidos', title: 'Clique para mostrar ou recolher' }, titulo);
    sec.addEventListener('click', () => { gravarLS(CHAVE_RECOLHER, recolhido ? '0' : '1'); renderizarRemovidos(); });
    refs.tbody.append(sec);
    if (recolhido) return;
    removidos.forEach((r) => {
      const quando = new Date(r.removidoEm || Date.now());
      const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const dia = ehHoje(quando.getTime()) ? 'hoje às ' + hora : quando.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + hora;
      const link = el('a', { href: urlGlpi('/front/ticket.form.php?id=' + r.id), target: '_blank', textContent: '#' + r.id });
      const restaurar = el('button', { type: 'button', className: 'gia-linha', textContent: '↩ Restaurar', disabled: ocupadoLote });
      restaurar.addEventListener('click', () => { if (!ocupadoLote) restaurarLinha(r); });
      const guardado = (r.rascunho || '').trim() || (r.resultado || '').trim() ? ' · rascunho guardado' : '';
      const c1 = el('td', {}, link, el('div', { className: 'gia-tit', textContent: r.titulo || '' }));
      const c2 = el('td', { colSpan: 2, textContent: 'Removido ' + dia + guardado });
      const c4 = el('td', {}, restaurar);
      refs.tbody.append(el('tr', { className: 'gia-removido' }, c1, c2, c4));
    });
  }

  function travar(sim) {
    ocupadoLote = sim;
    [refs.btnCarregar, refs.btnAdd, refs.btnGerar, refs.btnPublicar, refs.btnPuxarTodos, refs.btnLimparTodos].forEach((b) => { b.disabled = sim; });
    linhas.forEach((l) => { if (l._ui && l._ui.btnLimpar) l._ui.btnLimpar.disabled = sim; });
    linhas.forEach(atualizarSeloGerado);
    refs.tbody.querySelectorAll('tr.gia-removido button').forEach((b) => { b.disabled = sim; });
  }

  function adicionarLinhas(novas) {
    let n = 0;
    for (const c of novas) {
      if (!linhas.some((l) => String(l.id) === String(c.id))) { linhas.push({ id: String(c.id), titulo: c.titulo || '', rascunho: '', resultado: '' }); n++; }
    }
    salvarLote();
    renderizar();
    return n;
  }

  // Sincroniza o painel com a fila do GLPI (chamados abertos atribuídos a você), sem perder rascunhos.
  async function sincronizarFila(silencioso) {
    if (ocupadoLote) return;
    travar(true);
    refs.btnCarregar.textContent = '⏳ Atualizando…';
    if (!silencioso) msg('Atualizando a fila…');
    try {
      const lista = await buscarMeusChamados();
      const naFila = new Map(lista.map((c) => [String(c.id), c.titulo]));
      const primeiraCarga = linhas.length === 0;
      let novos = 0, sairam = 0;
      linhas.forEach((l) => { l.novo = false; });
      // quem saiu da fila: some, a não ser que tenha texto seu ou tenha sido adicionado à mão
      linhas = linhas.filter((l) => {
        if (naFila.has(l.id)) {
          l.foraDaFila = false;
          if (naFila.get(l.id)) l.titulo = naFila.get(l.id);
          return true;
        }
        if (l.manual) return true;
        if (!l.foraDaFila) sairam++;
        if ((l.rascunho || '').trim() || (l.resultado || '').trim()) { l.foraDaFila = true; return true; }
        return false;
      });
      // removidos: atualiza título; quem saiu da fila (e não foi adicionado à mão) sai da seção
      removidos = removidos.filter((r) => {
        if (naFila.has(r.id)) { if (naFila.get(r.id)) r.titulo = naFila.get(r.id); return true; }
        return !!r.manual;
      });
      salvarRemovidos();
      // quem chegou: entra no topo (menos os que você removeu)
      const chegaram = lista.filter((c) => !linhas.some((l) => l.id === String(c.id)) && !removidos.some((r) => r.id === String(c.id)))
        .map((c) => ({ id: String(c.id), titulo: c.titulo || '', rascunho: '', resultado: '', novo: !primeiraCarga }));
      novos = chegaram.length;
      linhas = chegaram.concat(linhas);
      salvarLote();
      ultimaSincronizacao = Date.now();
      renderizar();
      const partes = [`${lista.length - removidos.filter((r) => naFila.has(r.id)).length} na sua fila`];
      if (removidos.length) partes.push(`${removidos.length} removido(s) por você`);
      if (!primeiraCarga && novos) partes.push(`${novos} novo(s)`);
      if (sairam) partes.push(`${sairam} saiu(íram)`);
      msg('Fila atualizada: ' + partes.join(', ') + '.', 'ok');
      LOG('fila sincronizada', { naFila: lista.length, novos, sairam });
    } catch (e) {
      msg('Erro ao atualizar a fila: ' + e.message, 'erro');
    } finally {
      refs.btnCarregar.textContent = '🔄 Atualizar fila';
      travar(false);
    }
  }

  async function adicionarManual() {
    const id = refs.novoId.value.trim().replace(/^#/, '');
    if (!/^\d+$/.test(id)) { msg('Digite só o número do chamado.', 'aviso'); return; }
    refs.novoId.value = '';
    const jaRemovido = removidos.find((r) => r.id === id);
    if (jaRemovido) { restaurarLinha(jaRemovido); return; }
    adicionarLinhas([{ id }]);
    const nova = linhas.find((x) => x.id === id);
    if (nova) { nova.manual = true; salvarLote(); }
    try {
      const { titulo, form } = await abrirChamado(id);
      const l = linhas.find((x) => x.id === id);
      if (l && titulo) { l.titulo = titulo; salvarLote(); renderizar(); }
      if (!form) msg('Atenção: não achei o formulário de acompanhamento do #' + id + ' (sem permissão ou fechado?)', 'aviso');
    } catch (e) { msg('Chamado #' + id + ': ' + e.message, 'erro'); }
  }

  // Controle do botão "⏹ Parar geração"
  let ctrlGeracao = null;
  function iniciarGeracao() {
    ctrlGeracao = new AbortController();
    refs.btnParar.style.display = '';
    refs.btnParar.disabled = false;
    refs.btnParar.textContent = '⏹ Parar geração';
    return ctrlGeracao.signal;
  }
  function terminarGeracao() {
    refs.btnParar.style.display = 'none';
    refs.btnParar.disabled = false;
    refs.btnParar.textContent = '⏹ Parar geração';
    ctrlGeracao = null;
  }
  function pararGeracao() {
    if (!ctrlGeracao) return;
    ctrlGeracao.abort();
    refs.btnParar.disabled = true;
    refs.btnParar.textContent = '⏹ Parando…';
  }

  // Gera o texto de uma linha. Devolve 'ok', 'erro', 'sem-conexao' ou 'parado'.
  async function gerarLinha(l, sinal) {
    setStatus(l._ui.status, '⏳ gerando…');
    try {
      let ctx = { titulo: l.titulo, descricao: '' };
      if (CONFIG.usarDescricao) {
        setStatus(l._ui.status, '⏳ lendo chamado…');
        try { const info = await abrirChamado(l.id); ctx = { titulo: info.ctx.titulo || l.titulo, descricao: info.ctx.descricao }; }
        catch (e) { LOG('sem contexto para #' + l.id, e); }
        setStatus(l._ui.status, '⏳ gerando…');
      }
      if (sinal && sinal.aborted) throw new Error(ERRO_INTERROMPIDO);
      const usado = l.rascunho.trim();
      const inicio = Date.now();
      let escrevendo = false;
      const relogio = setInterval(() => setStatus(l._ui.status, (escrevendo ? '✍ escrevendo… ' : '⏳ lendo… ') + Math.round((Date.now() - inicio) / 1000) + ' s'), 1000);
      try {
        l.resultado = await chamarOllama(usado, refs.tom.value, 'acompanhamento', ctx, refs.tam.value, 0, sinal,
          (parcial) => { escrevendo = true; l._ui.resultado.value = parcial; });
      } catch (e) {
        l._ui.resultado.value = l.resultado || ''; // volta ao texto anterior
        throw e;
      } finally {
        clearInterval(relogio);
      }
      l.rascunhoGerado = usado;
      l._ui.resultado.value = l.resultado;
      l.publicar = true;
      l._ui.chk.disabled = false; l._ui.chk.checked = true;
      setStatus(l._ui.status, '✏ revise', 'aviso');
      return 'ok';
    } catch (e) {
      if (e.message === ERRO_INTERROMPIDO) { setStatus(l._ui.status, '⏹ interrompido', 'aviso'); return 'parado'; }
      setStatus(l._ui.status, '✖ ' + e.message, 'erro');
      if (e.message === ERRO_CONEXAO) { msg(e.message, 'erro'); return 'sem-conexao'; }
      return 'erro';
    } finally {
      salvarLote();
      atualizarSeloGerado(l);
    }
  }

  async function gerarUma(l) {
    if (ocupadoLote || !temRascunho(l)) return;
    travar(true);
    desarmarPublicar();
    msg('Gerando o texto do #' + l.id + '…');
    const r = await gerarLinha(l, iniciarGeracao());
    terminarGeracao();
    travar(false);
    if (r === 'ok') msg('Texto do #' + l.id + ' gerado e marcado para publicar. Revise antes de publicar.', 'ok');
    if (r === 'parado') msg('Geração do #' + l.id + ' interrompida. O texto anterior foi mantido.', 'aviso');
    desarmarPublicar();
    atualizarContadores();
  }

  async function gerarTodos() {
    const alvo = linhas.filter(pendenteGerar);
    const jaGerados = linhas.filter((l) => temRascunho(l) && foiGerado(l) && !rascunhoMudou(l)).length;
    if (!alvo.length) {
      msg(jaGerados ? 'Todos os rascunhos já têm texto gerado. Para refazer um, use "↻ Gerar de novo" na linha.' : 'Escreva o rascunho em pelo menos um chamado.', 'aviso');
      return;
    }
    travar(true);
    desarmarPublicar();
    let ok = 0;
    let parado = false;
    const sinal = iniciarGeracao();
    for (let i = 0; i < alvo.length; i++) {
      if (sinal.aborted) { parado = true; break; }
      msg(`Gerando ${i + 1} de ${alvo.length}… (⏹ Parar geração interrompe)`);
      const r = await gerarLinha(alvo[i], sinal);
      if (r === 'ok') ok++;
      if (r === 'parado') { parado = true; break; }
      if (r === 'sem-conexao') break;
    }
    terminarGeracao();
    travar(false);
    if (parado) {
      const faltam = linhas.filter(pendenteGerar).length;
      msg(`Geração interrompida: ${ok} texto(s) gerado(s); ${faltam} continua(m) pendente(s) para gerar depois.`, 'aviso');
    } else if (ok) {
      msg(`${ok} texto(s) gerado(s) e marcado(s) para publicar` + (jaGerados ? ` (${jaGerados} já estavam gerados e foram mantidos)` : '') + '. Revise e clique em "Publicar selecionados".', 'ok');
    }
    desarmarPublicar();
    atualizarContadores();
  }

  async function puxarUltimo(l, focar) {
    setStatus(l._ui.status, '⏳ lendo chamado…');
    try {
      const { aba } = await abrirChamado(l.id);
      const anterior = ultimoAcompanhamento(aba);
      if (!anterior) { setStatus(l._ui.status, 'Sem acompanhamento anterior', 'aviso'); return false; }
      l.rascunho = rascunhoComAnterior(anterior, l.rascunho);
      l._ui.rascunho.value = l.rascunho;
      salvarLote();
      atualizarSeloGerado(l); atualizarContadores();
      setStatus(l._ui.status, '↪ colado', 'ok');
      if (focar) { l._ui.rascunho.focus(); l._ui.rascunho.setSelectionRange(l.rascunho.length, l.rascunho.length); }
      return true;
    } catch (e) {
      setStatus(l._ui.status, '✖ ' + e.message, 'erro');
      return false;
    }
  }

  // ---------- Limpar caixas de texto ----------
  const temTexto = (l) => !!((l.rascunho || '').trim() || (l.resultado || '').trim());

  function limparLinha(l, avisar) {
    l.rascunho = ''; l.resultado = ''; l.rascunhoGerado = ''; l.publicar = false;
    if (l._ui) {
      l._ui.rascunho.value = ''; l._ui.resultado.value = '';
      l._ui.chk.checked = false; l._ui.chk.disabled = true;
      setStatus(l._ui.status, avisar ? '🧹 limpo' : '');
      atualizarSeloGerado(l);
    }
    salvarLote(); atualizarContadores(); desarmarPublicar(); desarmarLimpar();
    if (avisar) msg('#' + l.id + ': rascunho e texto final apagados.', 'ok');
  }

  let limparArmado = false;
  function desarmarLimpar() {
    limparArmado = false;
    if (refs.btnLimparTodos) { refs.btnLimparTodos.textContent = '🧹 Limpar todos'; refs.btnLimparTodos.className = ''; }
  }

  function limparTodos() {
    if (ocupadoLote) return;
    const alvo = linhas.filter(temTexto);
    if (!alvo.length) { msg('Não há textos para limpar.', 'aviso'); return; }
    if (!limparArmado) {
      limparArmado = true;
      refs.btnLimparTodos.textContent = `Confirmar: apagar textos de ${alvo.length} chamado(s)`;
      refs.btnLimparTodos.className = 'gia-perigo';
      msg('Isso apaga os rascunhos e textos finais da fila (os chamados continuam na lista). Clique de novo para confirmar.', 'aviso');
      return;
    }
    alvo.forEach((l) => limparLinha(l, false));
    desarmarLimpar();
    msg(`🧹 Textos de ${alvo.length} chamado(s) apagados.`, 'ok');
  }

  // Publica de novo o último acompanhamento, sem IA (chamados repetitivos)
  async function repetirUltimo(l) {
    setStatus(l._ui.status, '⏳ lendo chamado…');
    try {
      const { aba } = await abrirChamado(l.id);
      const texto = ultimoAcompanhamentoFormatado(aba);
      if (!texto) { setStatus(l._ui.status, 'Sem acompanhamento anterior', 'aviso'); return; }
      l.resultado = texto;
      l.rascunhoGerado = '';
      l.publicar = true;
      l._ui.resultado.value = texto;
      l._ui.chk.disabled = false; l._ui.chk.checked = true;
      salvarLote();
      atualizarSeloGerado(l); atualizarContadores(); desarmarPublicar();
      setStatus(l._ui.status, '⧉ último repetido (sem IA)', 'ok');
      msg('#' + l.id + ': último acompanhamento copiado para o Texto final e marcado para publicar. Edite se precisar.', 'ok');
    } catch (e) {
      setStatus(l._ui.status, '✖ ' + e.message, 'erro');
    }
  }

  async function puxarTodos() {
    const alvo = linhas.filter((l) => !(l.rascunho || '').trim());
    if (!alvo.length) { msg('Todos os chamados já têm rascunho. Use "↪ último" em cada um, se quiser.', 'aviso'); return; }
    travar(true);
    let ok = 0;
    for (let i = 0; i < alvo.length; i++) {
      msg(`Lendo chamado ${i + 1} de ${alvo.length}…`);
      if (await puxarUltimo(alvo[i], false)) ok++;
    }
    travar(false);
    msg(`${ok} rascunho(s) preenchido(s) com o último acompanhamento. Complete depois de "Novo:" e gere os textos.`, 'ok');
  }

  let publicarArmado = false;
  // Situação da geração de cada linha
  const temRascunho = (l) => !!(l.rascunho || '').trim();
  const foiGerado = (l) => !!l.rascunhoGerado && !!(l.resultado || '').trim();
  const rascunhoMudou = (l) => foiGerado(l) && (l.rascunho || '').trim() !== l.rascunhoGerado;
  const pendenteGerar = (l) => temRascunho(l) && (!foiGerado(l) || rascunhoMudou(l));

  function atualizarSeloGerado(l) {
    if (!l._ui) return;
    const { seloGerado, btnGerar } = l._ui;
    if (rascunhoMudou(l)) { seloGerado.className = 'gia-selo mudou'; seloGerado.textContent = '⚠ Rascunho mudou, gere de novo'; seloGerado.style.display = ''; }
    else if (foiGerado(l)) { seloGerado.className = 'gia-selo gerado'; seloGerado.textContent = '✨ Texto gerado'; seloGerado.style.display = ''; }
    else seloGerado.style.display = 'none';
    btnGerar.textContent = foiGerado(l) ? '↻ Gerar de novo' : '✨ Gerar';
    btnGerar.disabled = ocupadoLote || !temRascunho(l);
  }

  function atualizarContadores() {
    if (!refs.btnGerar) return;
    const pend = linhas.filter(pendenteGerar).length;
    refs.btnGerar.textContent = `✨ Gerar todos (${pend})`;
    const atualizados = lerAtualizados();
    const hojeN = linhas.filter((l) => atualizados[l.id] && ehHoje(atualizados[l.id])).length;
    const aguardando = linhas.filter((l) => foiGerado(l)).length;
    refs.resumo.textContent = linhas.length ? `${hojeN} de ${linhas.length} atualizados hoje · ${aguardando} texto(s) gerado(s) aguardando publicação` : '';
  }

  const selecionados = () => linhas.filter((l) => l.publicar && (l.resultado || '').trim());

  function desarmarPublicar() {
    publicarArmado = false;
    if (!refs.btnPublicar) return;
    const n = selecionados().length;
    refs.btnPublicar.textContent = `📤 Publicar selecionados (${n})`;
    refs.btnPublicar.className = '';
    const comTexto = linhas.filter((l) => (l.resultado || '').trim());
    if (refs.todos) {
      refs.todos.checked = comTexto.length > 0 && n === comTexto.length;
      refs.todos.indeterminate = n > 0 && n < comTexto.length;
    }
  }

  async function publicarTodos() {
    const alvo = selecionados();
    if (!alvo.length) { msg('Marque "Publicar" nos chamados que quer enviar (ou use "Publicar (todos)").', 'aviso'); return; }
    if (!publicarArmado) {
      publicarArmado = true;
      refs.btnPublicar.textContent = `Confirmar: publicar ${alvo.length} acompanhamento(s)${refs.privado.checked ? ' privado(s)' : ''}`;
      refs.btnPublicar.className = 'gia-perigo';
      msg('Revisou os textos? Clique de novo para confirmar.', 'aviso');
      return;
    }
    desarmarPublicar();
    travar(true);
    let ok = 0, falhas = 0;
    const publicados = new Set();
    for (let i = 0; i < alvo.length; i++) {
      const l = alvo[i];
      msg(`Publicando ${i + 1} de ${alvo.length}…`);
      setStatus(l._ui.status, '⏳ publicando…');
      try {
        const confirmado = await publicarAcompanhamento(l, refs.privado.checked);
        if (confirmado) { marcarAtualizado(l.id); setStatus(l._ui.status, '✔ publicado', 'ok'); publicados.add(l); ok++; }
        else { setStatus(l._ui.status, '⚠ enviado, mas não confirmei. Abra o chamado e confira antes de publicar de novo.', 'aviso'); falhas++; }
      } catch (e) {
        setStatus(l._ui.status, '✖ ' + e.message, 'erro');
        falhas++;
      }
    }
    // Publicados continuam na lista, marcados como "Já atualizado" e com os textos limpos
    publicados.forEach((l) => { l.rascunho = ''; l.resultado = ''; l.publicar = false; l.rascunhoGerado = ''; });
    salvarLote();
    travar(false);
    if (publicados.size) setTimeout(() => { if (!ocupadoLote) renderizar(); }, 1500);
    msg(`${ok} publicado(s)` + (falhas ? `, ${falhas} com problema (ficaram na lista).` : '. 🎉'), falhas ? 'aviso' : 'ok');
  }

  // ================= início =================

  setTimeout(preaquecer, 1500);

  if (CONFIG.painelLote && document.body) {
    injetarEstilo();
    criarBotaoFlutuante();
  }

  // O TinyMCE do GLPI pode carregar depois do script: espera até 60s.
  const espera = setInterval(() => {
    if (window.tinymce) {
      clearInterval(espera);
      LOG('TinyMCE encontrado, versão', window.tinymce.majorVersion + '.' + window.tinymce.minorVersion);
      iniciarEditores(window.tinymce);
    }
  }, 500);
  setTimeout(() => clearInterval(espera), 60000);
})();
