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
const principais = () => $$('#gia-painel tbody tr:not(.gia-sec-removidos):not(.gia-removido)').filter(t => t.querySelector('a')).map(t => t.querySelector('a').textContent);
const removidosIds = () => $$('#gia-painel tbody tr.gia-removido').map(t => t.querySelector('a').textContent);
const secao = () => $('#gia-painel tr.gia-sec-removidos');
const remover = (id) => $$('#gia-painel tbody tr').find(t => t.querySelector('a') && t.querySelector('a').textContent === '#' + id && !t.classList.contains('gia-removido')).querySelectorAll('button')[[...$$('#gia-painel tbody tr').find(t => t.querySelector('a') && t.querySelector('a').textContent === '#' + id && !t.classList.contains('gia-removido')).querySelectorAll('button')].findIndex(b => b.textContent === 'Remover')].click();
const atualizar = async () => { $$('#gia-painel button').find(b => b.textContent.includes('Atualizar fila')).click(); await espera(60); };
(async () => {
  await espera(20);
  $('#gia-fab').click(); await espera(60);
  assert.deepStrictEqual(principais(), ['#101', '#102']); assert.ok(!secao(), 'sem seção quando não há removidos');
  const ta = $$('#gia-painel tbody textarea')[2]; ta.value = 'rascunho do 102'; ta.dispatchEvent(new w.Event('input'));
  remover(102); await espera(10);
  console.log('após remover #102:', principais(), '| removidos:', removidosIds(), '|', secao().textContent.slice(0, 40));
  assert.deepStrictEqual(principais(), ['#101']); assert.deepStrictEqual(removidosIds(), ['#102']);
  assert.ok(secao().textContent.includes('Chamados que você removeu (1)')); assert.ok(secao().textContent.includes('ignorados ao gerar e ao publicar'));
  assert.ok($('#gia-painel tr.gia-removido').textContent.includes('rascunho guardado'));
  await atualizar();
  console.log('refresh com #102 ainda na fila:', principais(), '|', removidosIds(), '|', $('#gia-msg').textContent);
  assert.deepStrictEqual(principais(), ['#101'], 'removido não volta no refresh'); assert.deepStrictEqual(removidosIds(), ['#102']);
  // recolher / mostrar
  secao().click(); await espera(10); assert.deepStrictEqual(removidosIds(), []); assert.ok(secao().textContent.startsWith('▸'));
  secao().click(); await espera(10); assert.deepStrictEqual(removidosIds(), ['#102']);
  // gerar todos ignora removidos
  assert.strictEqual($$('#gia-painel button').find(b => b.textContent.includes('Gerar todos')).textContent, '✨ Gerar todos (0)');
  // restaurar
  $$('#gia-painel tr.gia-removido button')[0].click(); await espera(10);
  console.log('após restaurar:', principais(), '|', removidosIds());
  assert.deepStrictEqual(principais(), ['#102', '#101']); assert.ok(!secao());
  assert.strictEqual($$('#gia-painel tbody textarea')[0].value, 'rascunho do 102', 'rascunho volta junto');
  // removido que é resolvido some da seção
  remover(101); await espera(10); assert.deepStrictEqual(removidosIds(), ['#101']);
  fila = [['102', 'Teclado']]; await atualizar();
  console.log('#101 resolvido:', principais(), '|', removidosIds(), '| seção:', !!secao());
  assert.deepStrictEqual(removidosIds(), []); assert.ok(!secao());
  // adicionar pelo número um removido = restaurar
  remover(102); await espera(10);
  $('#gia-painel input[type=text]').value = '102'; $$('#gia-painel button').find(b => b.textContent.includes('Adicionar')).click(); await espera(20);
  assert.deepStrictEqual(principais(), ['#102']); assert.deepStrictEqual(removidosIds(), []);
  assert.ok(JSON.parse(w.localStorage.getItem('glpi-melhorar:removidos')).length === 0);
  console.log('OK — "Chamados que você removeu" passou em todos os testes'); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
