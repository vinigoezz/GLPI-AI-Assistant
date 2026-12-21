const { JSDOM } = require('jsdom'); const fs = require('fs'); const assert = require('assert');
const script = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');
const timeline = `
  <div class="timeline-item mb-3 ITILContent"><div class="card-title">Notebook provisório</div><div class="rich_text_container"><p>Solicito notebook provisório.</p></div></div>
  <div id="ITILFollowup_12" class="timeline-item ITILFollowup" data-itemtype="ITILFollowup" data-items-id="12"><div class="timeline-content"><div class="read-only-content"><p>Equipamento repassado.</p><p>Pendente assinatura do termo.</p></div></div></div>
  <div id="ITILFollowup_10" class="timeline-item ITILFollowup" data-items-id="10"><div class="read-only-content"><p>Primeiro contato.</p></div></div>
  <div id="TicketTask_99" class="timeline-item ITILTask" data-items-id="99"><div class="read-only-content"><p>Tarefa não deve entrar.</p></div></div>
  <div id="new-ITILFollowup-block" class="timeline-item mb-3 ITILFollowup collapse"><form action="/front/itilfollowup.form.php"><textarea id="fu"></textarea><div id="c-fu"></div></form></div>`;
const dom = new JSDOM(`<html><head><title>Chamado</title></head><body>${timeline}</body></html>`, { runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/ticket.form.php?id=7' });
const w = dom.window; w.localStorage.setItem('glpi-melhorar:aquecido', String(Date.now())); w.CFG_GLPI = { root_doc: '' };
const ed = { id: 'fu', initialized: true, html: '', hist: [],
  getElement: () => w.document.getElementById('fu'), getContainer: () => w.document.getElementById('c-fu'),
  getContent: (o) => ed.html.replace(/<\/p><p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'), setContent: (h) => { ed.html = h; },
  focus() {}, on() {}, getBody: () => w.document.body, selection: { select() {}, collapse() {} },
  undoManager: { transact(f) { ed.hist.push(ed.html); f(); }, undo() { ed.html = ed.hist.pop(); } } };
w.tinymce = { get: () => [ed], on() {} };
const prompts = [];
w.fetch = async (url, opt = {}) => {
  const u = new URL(url, 'https://glpi.suaempresa.com.br');
  if (u.pathname === '/api/tags') return { ok: true, status: 200, json: async () => ({ models: [{ name: 'gemma3:4b' }] }) };
  if (u.pathname === '/api/chat') { const b = JSON.parse(opt.body); prompts.push(b.messages); return { ok: true, status: 200, json: async () => ({ message: { content: 'Texto gerado.' } }) }; }
  if (u.pathname === '/front/ticket.form.php') { const id = u.searchParams.get('id');
    return { ok: true, status: 200, text: async () => `<html><head><title>Chamado (#${id}) - GLPI</title></head><body><a href="/ajax/common.tabs.php?_glpi_tab=Ticket%24main&amp;id=${id}">t</a></body></html>` }; }
  if (u.pathname === '/ajax/common.tabs.php') { const id = u.searchParams.get('id');
    const tl = id === '300' ? '' : `<div class="timeline-item ITILFollowup" data-items-id="5"><div class="read-only-content">Antigo ${id}</div></div><div class="timeline-item ITILFollowup" data-items-id="8"><div class="read-only-content">Aguardando peça ${id}</div></div>`;
    return { ok: true, status: 200, text: async () => `<div>${tl}</div>` }; }
  if (u.pathname === '/front/ticket.php') return { ok: true, status: 200, text: async () => `<table><tr><td><a href="/front/ticket.form.php?id=100">Mouse</a></td></tr><tr><td><a href="/front/ticket.form.php?id=200">Teclado</a></td></tr><tr><td><a href="/front/ticket.form.php?id=300">Sem histórico</a></td></tr></table>` };
  throw new Error('URL inesperada ' + url);
};
w.eval(script);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  await espera(700);
  // ---- modo 1: botão no chamado ----
  const barra = w.document.querySelector('[data-glpi-ia]');
  const btns = [...barra.querySelectorAll('button')]; const puxar = btns.find(b => b.textContent.includes('Puxar'));
  assert.ok(puxar, 'botão puxar existe');
  puxar.click();
  console.log('editor após puxar:', ed.html);
  assert.strictEqual(ed.html, '<p>Anterior: Equipamento repassado. Pendente assinatura do termo.</p><p>Novo: </p>');
  ed.html = ed.html.replace('Novo: ', 'Novo: termo assinado hoje, pode encerrar');
  btns[0].click(); await espera(30);
  const ultima = prompts.at(-1).at(-1).content; console.log('mensagem enviada à IA:\n' + ultima);
  assert.ok(ultima.includes('Acompanhamento anterior (histórico): Equipamento repassado. Pendente assinatura do termo.'));
  assert.ok(ultima.includes('Rascunho do técnico: termo assinado hoje, pode encerrar'));
  assert.ok(!ultima.includes('Tarefa'));
  assert.ok(prompts.at(-1)[0].content.includes('CONTINUIDADE'));
  // sem novidade
  ed.html = '<p>Anterior: Equipamento repassado.</p><p>Novo: </p>'; btns[0].click(); await espera(30);
  assert.ok(prompts.at(-1).at(-1).content.includes('(sem novidades'));
  // salvar pela tela normal marca como atualizado
  const form = w.document.querySelector('#new-ITILFollowup-block form');
  form.insertAdjacentHTML('beforeend', '<input type="hidden" name="itemtype" value="Ticket"><input type="hidden" name="items_id" value="7"><button type="submit" name="add">Adicionar</button>');
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  const mapa = JSON.parse(w.localStorage.getItem('glpi-melhorar:atualizados') || '{}'); console.log('mapa após salvar na tela:', Object.keys(mapa));
  assert.ok(mapa['7'], 'salvar pela tela marca o chamado');
  // ---- modo 2: lote ----
  w.document.querySelector('#gia-fab').click();
  await espera(60);
  const links = [...w.document.querySelectorAll('#gia-painel tbody a')].filter(a => a.textContent.includes('↪ último'));
  assert.strictEqual(links.length, 3);
  links[0].click(); await espera(50);
  let tas = w.document.querySelectorAll('#gia-painel tbody textarea');
  console.log('linha 100:', JSON.stringify(tas[0].value));
  assert.strictEqual(tas[0].value, 'Anterior: Aguardando peça 100\nNovo: ');
  [...w.document.querySelectorAll('#gia-painel button')].find(b => b.textContent.includes('Puxar último em todos')).click(); await espera(100);
  tas = w.document.querySelectorAll('#gia-painel tbody textarea');
  console.log('linha 200:', JSON.stringify(tas[2].value), '| linha 300:', JSON.stringify(tas[4].value));
  assert.strictEqual(tas[2].value, 'Anterior: Aguardando peça 200\nNovo: ');
  assert.strictEqual(tas[4].value, '');
  console.log('msg:', w.document.querySelector('#gia-msg').textContent);
  console.log('status 300:', w.document.querySelectorAll('#gia-painel tbody tr')[2].querySelector('span').textContent);
  console.log('OK — "puxar último acompanhamento" passou em todos os testes'); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
