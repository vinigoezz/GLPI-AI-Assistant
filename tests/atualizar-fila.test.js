const { JSDOM } = require('jsdom'); const fs = require('fs'); const assert = require('assert');
const script = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');
const dom = new JSDOM(`<html><body></body></html>`, { runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/central.php' });
const w = dom.window; w.localStorage.setItem('glpi-melhorar:aquecido', String(Date.now())); w.CFG_GLPI = { root_doc: '' };
let fila = [['101', 'Mouse'], ['102', 'Teclado']];
w.fetch = async (url) => {
  const u = new URL(url, 'https://glpi.suaempresa.com.br');
  if (u.pathname === '/front/ticket.php') return { ok: true, status: 200, text: async () => '<table>' + fila.map(([id, t]) => `<tr><td><a href="/front/ticket.form.php?id=${id}">${id}</a></td><td><a href="/front/ticket.form.php?id=${id}">${t}</a></td></tr>`).join('') + '</table>' };
  if (u.pathname === '/front/ticket.form.php') return { ok: true, status: 200, text: async () => `<html><head><title>Chamado manual - GLPI</title></head><body><a href="/ajax/common.tabs.php?_glpi_tab=Ticket%24main&amp;id=${u.searchParams.get('id')}">t</a></body></html>` };
  if (u.pathname === '/ajax/common.tabs.php') return { ok: true, status: 200, text: async () => '<div></div>' };
  throw new Error('URL inesperada ' + url);
};
w.eval(script);
const $ = (s) => w.document.querySelector(s); const $$ = (s) => [...w.document.querySelectorAll(s)];
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const ids = () => $$('#gia-painel tbody tr').map(tr => (tr.querySelector('a') || {}).textContent);
const selos = (id) => { const tr = $$('#gia-painel tbody tr').find(t => t.querySelector('a').textContent === '#' + id); return [...tr.querySelectorAll('.gia-selo')].filter(e => e.style.display !== 'none' && e.textContent).map(e => e.textContent); };
(async () => {
  await espera(20);
  $('#gia-fab').click(); await espera(60);           // abre e sincroniza sozinho
  console.log('1ª carga:', ids(), '|', $('#gia-msg').textContent);
  assert.deepStrictEqual(ids(), ['#101', '#102']); assert.deepStrictEqual(selos(101), [], 'sem selo "novo" na 1ª carga');
  // rascunho no 102 e um chamado manual
  const ta = $$('#gia-painel tbody textarea')[2]; ta.value = 'troquei teclado'; ta.dispatchEvent(new w.Event('input'));
  $('#gia-painel input[type=text]').value = '500'; $$('#gia-painel button').find(b => b.textContent.includes('Adicionar')).click(); await espera(50);
  // GLPI muda: 102 resolvido, 103 chegou
  fila = [['103', 'Monitor novo'], ['101', 'Mouse (editado)']];
  $$('#gia-painel button').find(b => b.textContent.includes('Atualizar fila')).click(); await espera(60);
  console.log('após refresh:', ids(), '|', $('#gia-msg').textContent);
  assert.deepStrictEqual(ids(), ['#103', '#101', '#102', '#500']);
  assert.deepStrictEqual(selos(103), ['🆕 Novo na fila']);
  assert.deepStrictEqual(selos(102), ['⚠ Saiu da sua fila']);
  assert.ok($$('#gia-painel .gia-tit').some(e => e.textContent === 'Mouse (editado)'), 'título atualizado');
  assert.strictEqual($$('#gia-painel tbody textarea')[4].value, 'troquei teclado', 'rascunho preservado');
  // limpa o texto do 102 e atualiza de novo: 102 some, 500 (manual) fica, selo "novo" do 103 sai
  const ta2 = $$('#gia-painel tbody textarea')[4]; ta2.value = ''; ta2.dispatchEvent(new w.Event('input'));
  $$('#gia-painel button').find(b => b.textContent.includes('Atualizar fila')).click(); await espera(60);
  console.log('2º refresh:', ids(), '|', $('#gia-msg').textContent);
  assert.strictEqual($('#gia-msg').textContent, 'Fila atualizada: 2 na sua fila.');
  assert.deepStrictEqual(ids(), ['#103', '#101', '#500']); assert.deepStrictEqual(selos(103), []);
  // persistência
  const lote = JSON.parse(w.localStorage.getItem('glpi-melhorar:lote')); assert.ok(lote.find(l => l.id === '500').manual);
  console.log('OK — atualização da fila passou em todos os testes'); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
