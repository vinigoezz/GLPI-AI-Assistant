// Streaming (texto aparecendo aos poucos), botão Parar no editor, pré-aquecimento e tamanho do pedido.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const script = fs.readFileSync(path.join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Resposta em streaming do Ollama: uma linha JSON por pedaço, com intervalo entre eles
function respostaStream(pedacos, intervalo, sinal) {
  const enc = new TextEncoder();
  let cancelado = false;
  const body = new ReadableStream({
    async start(c) {
      if (sinal) sinal.addEventListener('abort', () => { cancelado = true; c.error(new DOMException('aborted', 'AbortError')); });
      for (const p of pedacos) {
        await espera(intervalo);
        if (cancelado) return;
        c.enqueue(enc.encode(JSON.stringify({ message: { role: 'assistant', content: p }, done: false }) + '\n'));
      }
      if (!cancelado) { c.enqueue(enc.encode(JSON.stringify({ done: true }) + '\n')); c.close(); }
    },
  });
  return { ok: true, status: 200, body };
}

const dom = new JSDOM(`<div class="ITILContent"><div class="card-title">Preparar máquina</div><div class="rich_text_container"><p>${'Texto longo da descrição. '.repeat(80)}</p></div></div>
<form action="/front/itilfollowup.form.php"><textarea id="fu"></textarea><div id="c-fu"></div></form>`,
{ runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/ticket.form.php?id=1' });
const w = dom.window;
w.TextDecoder = TextDecoder;
const ed = { id: 'fu', initialized: true, html: '<p>rascunho original</p>', hist: [],
  getElement: () => w.document.getElementById('fu'), getContainer: () => w.document.getElementById('c-fu'),
  getContent: (o) => (o && o.format === 'text' ? ed.html.replace(/<[^>]+>/g, '') : ed.html), setContent(h) { ed.html = h; ed.vistos.push(h); }, vistos: [],
  focus() {}, on() {}, undoManager: { transact(f) { ed.hist.push(ed.html); f(); }, undo() { ed.html = ed.hist.pop(); } } };
w.tinymce = { get: () => [ed], on() {} };

const pedidos = [];
w.fetch = async (url, opt) => {
  if (String(url).endsWith('/api/tags')) return { ok: true, status: 200, json: async () => ({ models: [{ name: 'gemma3:4b' }] }) };
  const corpo = JSON.parse(opt.body); pedidos.push(corpo);
  if (corpo.options.num_predict === 1) return { ok: true, status: 200, json: async () => ({ message: { content: 'o' } }) }; // pré-aquecimento
  return respostaStream(['Solicitação: troca ', 'de fonte.\n\n', 'Andamento/Pendências: ', 'aguardando teste.'], 60, opt.signal);
};

w.eval(script);

(async () => {
  // ---- pré-aquecimento ao abrir a página ----
  await espera(1700);
  const aquec = pedidos.find((p) => p.options.num_predict === 1);
  assert.ok(aquec, 'pré-aquecimento enviado ao abrir o GLPI');
  assert.strictEqual(aquec.options.num_ctx, 4096); assert.strictEqual(aquec.keep_alive, '60m');
  assert.ok(w.localStorage.getItem('glpi-melhorar:aquecido'), 'pré-aquecimento registrado (não repete a cada página)');

  // ---- streaming no editor ----
  const barra = w.document.querySelector('[data-glpi-ia]');
  const botao = barra.querySelector('button'); const status = barra.querySelector('span');
  botao.click(); await espera(10);
  assert.strictEqual(botao.textContent, '⏹ Parar', 'botão vira Parar enquanto a IA escreve');
  await espera(170);
  console.log('prévia no meio:', JSON.stringify(ed.html));
  assert.ok(ed.html.includes('Solicitação') && !ed.html.includes('aguardando teste'), 'texto aparece aos poucos');
  await espera(250);
  console.log('final:', ed.html, '| status:', status.textContent);
  assert.strictEqual(ed.html, '<p><strong>Solicitação:</strong> troca de fonte.</p><p><strong>Andamento/Pendências:</strong> aguardando teste.</p>');
  assert.ok(status.textContent.startsWith('Pronto em'), 'mostra o tempo total');
  assert.strictEqual(botao.textContent, '✨ Melhorar texto');
  ed.undoManager.undo(); assert.strictEqual(ed.html, '<p>rascunho original</p>', 'Ctrl+Z volta ao rascunho');

  // pedido enxuto
  const real = pedidos.find((p) => p.options.num_predict === 450);
  const chars = real.messages.reduce((a, m) => a + m.content.length, 0);
  console.log('tamanho do pedido:', chars, 'caracteres | stream:', real.stream);
  assert.ok(real.stream, 'streaming ligado'); assert.ok(chars < 4000, 'pedido enxuto');
  assert.ok(real.messages.at(-1).content.length < 1000, 'descrição limitada');
  assert.deepStrictEqual(real.messages.slice(0, -1).map((m) => m.content), aquec.messages.slice(0, -1).map((m) => m.content), 'mesmo prefixo do pré-aquecimento (aproveita o cache)');

  // ---- parar no meio ----
  botao.click(); await espera(150);
  assert.ok(ed.html.includes('Solicitação'), 'já estava escrevendo');
  botao.click(); await espera(30);
  console.log('após parar:', ed.html, '| status:', status.textContent);
  assert.strictEqual(ed.html, '<p>rascunho original</p>', 'parar devolve o rascunho');
  assert.ok(status.textContent.startsWith('Interrompido'));
  assert.strictEqual(botao.textContent, '✨ Melhorar texto');

  console.log('OK — velocidade (streaming, parar, pré-aquecimento, pedido enxuto) passou');
  process.exit(0);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
