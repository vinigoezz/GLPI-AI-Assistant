const { JSDOM } = require('jsdom'); const fs = require('fs'); const assert = require('assert');
const script = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');
const dom = new JSDOM(`<html><head><title>Chamado (#1)</title></head><body>
<form action="/front/itilfollowup.form.php"><textarea id="fu"></textarea><div id="c-fu"></div></form>
<form action="/front/ticket.form.php"><textarea id="desc"></textarea><div id="c-desc"></div></form></body></html>`,
 { runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/ticket.form.php?id=1' });
const w = dom.window; w.localStorage.setItem('glpi-melhorar:aquecido', String(Date.now()));
const mk = (id) => { const ed = { id, initialized: true, html: '<p>troquei fonte pc, ligou</p>', hist: [],
  getElement: () => w.document.getElementById(id), getContainer: () => w.document.getElementById('c-' + id),
  getContent: () => ed.html.replace(/<[^>]+>/g, ''), setContent: (h) => { ed.html = h; }, focus() {}, on() {},
  undoManager: { transact(f) { ed.hist.push(ed.html); f(); }, undo() { ed.html = ed.hist.pop(); } } }; return ed; };
const eds = ['fu', 'desc'].map(mk);
w.tinymce = { get: () => eds, on() {} };
let req, modo = 'ok';
w.fetch = async (url, opt) => {
  if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: async () => ({ models: [{ name: 'nomic-embed-text:latest' }, { name: 'gemma3:4b' }] }) };
  req = { url, body: JSON.parse(opt.body) };
  if (modo === 'offline') throw new TypeError('Failed to fetch');
  if (modo === '404') return { ok: false, status: 404, json: async () => ({ error: 'model not found' }) };
  return { ok: true, status: 200, json: async () => ({ message: { content: '<think>hmm</think>\nTexto final: "Realizada a troca da **fonte** do computador, que voltou a ligar."' } }) };
};
w.eval(script);
setTimeout(async () => {
  const barra = w.document.querySelector('[data-glpi-ia]');
  assert.strictEqual(w.document.querySelectorAll('[data-glpi-ia]').length, 1);
  const bts = [...barra.querySelectorAll('button')]; const btn = bts[0]; const desf = bts.find(b => b.textContent.includes('Desfazer')); const st = barra.querySelector('span');
  btn.click(); await new Promise(r => setTimeout(r, 30));
  assert.strictEqual(req.url, 'http://localhost:11434/api/chat');
  assert.strictEqual(req.body.model, 'gemma3:4b'); assert.strictEqual(req.body.stream, true); assert.strictEqual(req.body.options.num_ctx, 4096); assert.strictEqual(req.body.keep_alive, '60m');
  assert.strictEqual(req.body.messages.length, 6); assert.ok(req.body.messages[0].content.includes('acompanhamento'));
  assert.strictEqual(req.body.messages[5].content, 'Rascunho do técnico: troquei fonte pc, ligou'); assert.ok(req.body.messages[0].content.includes('Ações realizadas'), 'detalhado é o padrão');
  console.log('html:', eds[0].html);
  assert.strictEqual(eds[0].html, '<p>Realizada a troca da fonte do computador, que voltou a ligar.</p>');
  desf.click(); assert.ok(eds[0].html.includes('troquei'));
  modo = 'offline'; btn.click(); await new Promise(r => setTimeout(r, 30)); console.log('offline ->', st.textContent);
  modo = '404'; btn.click(); await new Promise(r => setTimeout(r, 30)); console.log('404 ->', st.textContent);
  assert.ok(st.textContent.includes('ollama pull gemma3:4b'));
  barra.querySelector('select').value = 'usuario'; modo = 'ok'; btn.click(); await new Promise(r => setTimeout(r, 30));
  assert.ok(req.body.messages[2].content.startsWith('Olá!')); console.log('OK — todos os testes passaram'); process.exit(0);
}, 700);
