const { JSDOM } = require('jsdom'); const fs = require('fs'); const assert = require('assert');
const script = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');
const dom = new JSDOM(`<form action="/front/itilfollowup.form.php"><textarea id="fu"></textarea><div id="c-fu"></div></form>`, { runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/ticket.form.php?id=1' });
const w = dom.window; w.localStorage.setItem('glpi-melhorar:aquecido', String(Date.now())); const usados = [];
const ed = { id: 'fu', initialized: true, html: '', getElement: () => w.document.getElementById('fu'), getContainer: () => w.document.getElementById('c-fu'),
  getContent: () => 'troquei fonte', setContent(h) { ed.html = h; }, focus() {}, on() {}, undoManager: { transact(f) { f(); } } };
w.tinymce = { get: () => [ed], on() {} };
let quatroFalha = false; let quatroFalhaInicial = true;
w.fetch = async (u, o) => {
  if (String(u).endsWith('/api/tags')) return { ok: true, status: 200, json: async () => ({ models: [{ name: 'gemma3:12b' }, { name: 'gemma3:4b' }] }) };
  const m = JSON.parse(o.body).model; usados.push(m);
  if ((m === 'gemma3:4b' && quatroFalhaInicial) || m === 'gemma3:12b' && false || quatroFalha) return { ok: false, status: 500, json: async () => ({ error: 'model requires more system memory (9.8 GiB) than is available (6.1 GiB)' }) };
  return { ok: true, status: 200, json: async () => ({ message: { content: 'Realizada a troca da fonte.' } }) };
};
w.eval(script);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
setTimeout(async () => {
  const btn = w.document.querySelector('[data-glpi-ia] button'); const st = w.document.querySelector('[data-glpi-ia] span');
  btn.click(); await espera(40);
  console.log('1ª geração usou:', usados, '| status:', st.textContent);
  assert.deepStrictEqual(usados, ['gemma3:4b', 'gemma3:12b']); assert.ok(ed.html.includes('troca da fonte'));
  assert.ok(JSON.parse(w.localStorage.getItem('glpi-melhorar:modelos-falhos'))['gemma3:4b']);
  usados.length = 0; btn.click(); await espera(40);
  console.log('2ª geração usou:', usados); assert.deepStrictEqual(usados, ['gemma3:12b'], 'não tenta o que falhou de novo');
  quatroFalha = true; usados.length = 0; btn.click(); await espera(40);
  console.log('sem modelo que caiba:', st.textContent);
  assert.ok(st.textContent.includes('falta de memória'));
  console.log('OK — troca automática para modelo menor passou'); process.exit(0);
}, 700);
