const { JSDOM } = require('jsdom'); const fs = require('fs'); const assert = require('assert');
const script = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');
const dom = new JSDOM(`<html><head><title>Chamados - GLPI</title></head><body><p>home</p></body></html>`,
  { runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/central.php' });
const w = dom.window; w.localStorage.setItem('glpi-melhorar:aquecido', String(Date.now()));
w.CFG_GLPI = { root_doc: '' };
let ultimoPrompt = ''; const tokens = new Set(); let tk = 0; const timeline = { 101: [], 102: [] }; const posts = [];
const novoToken = () => { const t = 'tok' + (++tk); tokens.add(t); return t; };
const resp = (html, status = 200) => ({ ok: status < 400, status, text: async () => html, json: async () => JSON.parse(html) });
w.fetch = async (url, opt = {}) => {
  const u = new URL(url, 'https://glpi.suaempresa.com.br');
  if (u.host === 'localhost:11434' && u.pathname === '/api/tags') return { ok: true, status: 200, json: async () => ({ models: [{ name: 'gemma3:12b' }] }) };
  if (u.host === 'localhost:11434') {
    assert.strictEqual(JSON.parse(opt.body).model, 'gemma3:12b');
    const b = JSON.parse(opt.body); const r = b.messages.at(-1).content; ultimoPrompt = r;
    const rasc = r.split('Rascunho do técnico: ')[1];
    const txt = rasc.includes('spooler') ? 'Solicitação: impressora travada.\n\nAções realizadas:\n- Limpeza do spooler.\n\nResultado: voltou a funcionar.' : 'Realizado atendimento: ' + rasc + '.';
    return { ok: true, status: 200, json: async () => ({ message: { content: 'Texto final: ' + txt } }) };
  }
  if (u.pathname === '/front/ticket.php') {
    assert.strictEqual(u.searchParams.get('criteria[0][value]'), 'myself');
    return resp(`<table class="search-results"><tr><td><a href="/front/ticket.form.php?id=101">101</a></td><td><a href="/front/ticket.form.php?id=101">Impressora travada</a></td></tr>
      <tr><td><a href="/front/ticket.form.php?id=102">102</a></td><td><a href="/front/ticket.form.php?id=102">Sem VPN</a></td></tr></table>`);
  }
  if (u.pathname === '/front/ticket.form.php') {
    const id = u.searchParams.get('id');
    return resp(`<html><head><title>Chamado (#${id}) - teste - GLPI</title></head><body>
      <ul role="tablist"><li><a href="/ajax/common.tabs.php?_target=/front/ticket.form.php&amp;_itemtype=Ticket&amp;_glpi_tab=Ticket%24main&amp;id=${id}" data-bs-target="#tab">Chamado</a></li>
      <li><a href="/ajax/common.tabs.php?_glpi_tab=Log%241&amp;id=${id}">Histórico</a></li></ul></body></html>`);
  }
  if (u.pathname === '/ajax/common.tabs.php') {
    assert.strictEqual(opt.headers['X-Requested-With'], 'XMLHttpRequest');
    assert.ok(u.searchParams.get('_glpi_tab') === 'Ticket$main', 'aba principal');
    const id = u.searchParams.get('id'); const t = novoToken();
    const itens = timeline[id].map(c => `<div class="timeline-item ITILFollowup">${c}</div>`).join('');
    return resp(`<div><div class="timeline-item mb-3 ITILContent"><div class="card-title card-header">Impressora travada ${id}</div>
      <div class="rich_text_container"><p>Bom dia, a impressora   do RH não imprime.</p><p>Att, Fulana (55) 9999</p></div></div>${itens}
      <form name="asset_form" method="post" action="/front/itilfollowup.form.php" enctype="multipart/form-data">
        <input type="hidden" name="itemtype" value="Ticket"><input type="hidden" name="items_id" value="${id}">
        <input type="hidden" name="id" value="55"><textarea name="content">antigo</textarea>
        <button type="submit" name="update">Salvar</button><input type="hidden" name="_glpi_csrf_token" value="${t}"></form>
      <div id="new-ITILFollowup-block" class="collapse"><form name="asset_form" method="post" action="/front/itilfollowup.form.php" enctype="multipart/form-data">
        <input type="hidden" name="itemtype" value="Ticket"><input type="hidden" name="items_id" value="${id}">
        <textarea name="content"></textarea><select name="requesttypes_id"><option value="1" selected>Helpdesk</option></select>
        <input type="hidden" name="is_private" value="0"><input type="checkbox" name="is_private" value="1">
        <input type="checkbox" name="pending" value="1"><button class="btn btn-primary" type="submit" name="add">Adicionar</button>
        <input type="hidden" name="_glpi_csrf_token" value="${t}"></form></div></div>`);
  }
  if (u.pathname === '/front/itilfollowup.form.php' && opt.method === 'POST') {
    const fd = opt.body; const o = {}; for (const [k, v] of fd.entries()) o[k] = v; posts.push(o);
    assert.ok(tokens.has(o._glpi_csrf_token), 'token CSRF válido'); tokens.delete(o._glpi_csrf_token);
    assert.ok('add' in o && !('update' in o) && !('id' in o));
    timeline[o.items_id].push(o.content.replace(/<[^>]+>/g, ''));
    return resp('<html>ok</html>');
  }
  throw new Error('URL inesperada ' + url);
};
w.eval(script);
const $ = (s) => w.document.querySelector(s);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const botao = (txt) => [...w.document.querySelectorAll('#gia-painel button')].find(b => b.textContent.includes(txt));
(async () => {
  await espera(50);
  $('#gia-fab').click(); await espera(60);
  const linhaDe = (id) => [...w.document.querySelectorAll('#gia-painel tbody tr')].find(t => t.querySelector('a').textContent === '#' + id);
  const selo = (id) => { const e = linhaDe(id).querySelector('.gia-selo.gerado, .gia-selo.mudou'); return e && e.style.display !== 'none' ? e.textContent : ''; };
  const bLinha = (id) => [...linhaDe(id).querySelectorAll('button')].find(b => /Gerar/.test(b.textContent));
  const ta = (id, i) => linhaDe(id).querySelectorAll('textarea')[i];
  const gerarTodos = () => botao('Gerar todos');
  assert.strictEqual(gerarTodos().textContent, '✨ Gerar todos (0)');
  assert.ok(bLinha(101).disabled, 'sem rascunho, botão da linha desabilitado');
  ta(101,0).value = 'limpei spooler, voltou'; ta(101,0).dispatchEvent(new w.Event('input'));
  ta(102,0).value = 'resetei certificado'; ta(102,0).dispatchEvent(new w.Event('input'));
  console.log('contador:', gerarTodos().textContent);
  assert.strictEqual(gerarTodos().textContent, '✨ Gerar todos (2)');
  // gera só o #102 (um por um)
  bLinha(102).click(); await espera(80);
  console.log('após gerar #102:', selo(102), '|', bLinha(102).textContent, '|', gerarTodos().textContent, '|', $('.gia-resumo').textContent);
  assert.strictEqual(selo(102), '✨ Texto gerado'); assert.strictEqual(selo(101), '');
  assert.strictEqual(bLinha(102).textContent, '↻ Gerar de novo'); assert.strictEqual(gerarTodos().textContent, '✨ Gerar todos (1)');
  assert.ok(ta(102,1).value.length > 0 && ta(101,1).value === '');
  // gerar todos: só gera o #101 (pendente)
  const antes = ta(102,1).value; let chamadas = 0; const f0 = w.fetch; w.fetch = (u, o) => { if (String(u).includes('/api/chat')) chamadas++; return f0(u, o); };
  gerarTodos().click(); await espera(120);
  console.log('gerar todos ->', chamadas, 'chamada(s) à IA |', $('#gia-msg').textContent);
  assert.strictEqual(chamadas, 1); assert.strictEqual(selo(101), '✨ Texto gerado'); assert.strictEqual(ta(102,1).value, antes);
  assert.strictEqual(gerarTodos().textContent, '✨ Gerar todos (0)');
  // tudo gerado: botão avisa
  gerarTodos().click(); await espera(20); console.log('sem pendentes:', $('#gia-msg').textContent); assert.strictEqual(chamadas, 1);
  // muda o rascunho depois de gerar
  ta(101,0).value = 'limpei spooler e troquei toner'; ta(101,0).dispatchEvent(new w.Event('input'));
  console.log('após mudar rascunho:', selo(101), '|', gerarTodos().textContent);
  assert.strictEqual(selo(101), '⚠ Rascunho mudou, gere de novo'); assert.strictEqual(gerarTodos().textContent, '✨ Gerar todos (1)');
  bLinha(101).click(); await espera(80); assert.strictEqual(selo(101), '✨ Texto gerado');
  // publica: selo some
  botao('Publicar selecionados').click(); botao('Confirmar').click(); await espera(1800);
  console.log('após publicar:', selo(101), selo(102), '|', $('.gia-resumo').textContent);
  assert.strictEqual(selo(101), ''); assert.ok($('.gia-resumo').textContent.includes('0 texto(s) gerado(s)'));
  console.log('OK — gerar um a um / todos e selo de gerado passaram'); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
