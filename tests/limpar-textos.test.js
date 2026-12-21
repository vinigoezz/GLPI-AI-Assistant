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
  const tas = () => w.document.querySelectorAll('#gia-painel tbody textarea');
  const linha = (i) => [...w.document.querySelectorAll('#gia-painel tbody tr')][i];
  const btnLinha = (i, txt) => [...linha(i).querySelectorAll('button')].find(b => b.textContent.includes(txt));
  tas()[0].value = 'rascunho 1'; tas()[0].dispatchEvent(new w.Event('input'));
  tas()[2].value = 'rascunho 2'; tas()[2].dispatchEvent(new w.Event('input'));
  botao('Gerar todos').click(); await espera(150);
  assert.ok(tas()[1].value && tas()[3].value, 'textos gerados');
  assert.strictEqual(botao('Publicar selecionados').textContent, '📤 Publicar selecionados (2)');
  // limpar uma linha
  btnLinha(0, 'Limpar').click(); await espera(10);
  console.log('após limpar #101:', JSON.stringify(tas()[0].value), JSON.stringify(tas()[1].value), '|', $('#gia-msg').textContent);
  assert.strictEqual(tas()[0].value, ''); assert.strictEqual(tas()[1].value, '');
  const chk0 = linha(0).querySelector('input[type=checkbox]'); assert.ok(!chk0.checked && chk0.disabled);
  assert.strictEqual(botao('Publicar selecionados').textContent, '📤 Publicar selecionados (1)');
  assert.ok(tas()[2].value && tas()[3].value, 'outra linha intacta');
  // limpar todos pede confirmação
  botao('Limpar todos').click(); await espera(10);
  console.log('1º clique:', botao('Confirmar: apagar').textContent);
  assert.ok(tas()[3].value, 'nada apagado no 1º clique');
  botao('Confirmar: apagar').click(); await espera(10);
  console.log('2º clique:', $('#gia-msg').textContent);
  assert.ok([...tas()].every(t => t.value === ''), 'tudo limpo');
  assert.strictEqual(botao('Publicar selecionados').textContent, '📤 Publicar selecionados (0)');
  assert.strictEqual(botao('Gerar todos').textContent, '✨ Gerar todos (0)');
  assert.strictEqual(w.document.querySelectorAll('#gia-painel tbody tr').length, 2, 'chamados continuam na lista');
  const lote = JSON.parse(w.localStorage.getItem('glpi-melhorar:lote'));
  assert.ok(lote.every(l => !l.rascunho && !l.resultado), 'limpeza salva');
  // sem texto
  botao('Limpar todos').click(); await espera(10);
  console.log('sem texto:', $('#gia-msg').textContent); assert.ok($('#gia-msg').textContent.includes('Não há textos'));
  console.log('OK — limpar caixas de texto passou'); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
