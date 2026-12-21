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
  assert.ok($('#gia-fab'), 'botão flutuante'); $('#gia-fab').click();
  assert.ok($('.gia-vazio'));
  await espera(60);
  console.log('msg:', $('#gia-msg').textContent);
  const linhas = w.document.querySelectorAll('#gia-painel tbody tr'); assert.strictEqual(linhas.length, 2);
  assert.ok(linhas[0].textContent.includes('Impressora travada'));
  // adicionar manual
  w.document.querySelector('#gia-painel input[type=text]').value = '#102'; botao('Adicionar').click(); await espera(50);
  assert.strictEqual(w.document.querySelectorAll('#gia-painel tbody tr').length, 2, 'não duplica');
  const tas = w.document.querySelectorAll('#gia-painel tbody textarea');
  tas[0].value = 'limpei spooler, voltou'; tas[0].dispatchEvent(new w.Event('input'));
  tas[2].value = 'resetei certificado'; tas[2].dispatchEvent(new w.Event('input'));
  botao('Gerar todos').click(); await espera(80);
  console.log('gerado:', JSON.stringify(tas[1].value), '|', tas[3].value);
  console.log('prompt final:', ultimoPrompt);
  assert.ok(ultimoPrompt.includes('Descrição aberta pelo usuário: Bom dia, a impressora do RH não imprime. Att, Fulana'));
  assert.ok(ultimoPrompt.startsWith('Título do chamado: Impressora travada 102'));
  botao('Publicar').click(); await espera(10);
  assert.strictEqual(posts.length, 0, '1º clique só arma');
  console.log('confirmar:', botao('Confirmar').textContent);
  botao('Confirmar').click(); await espera(150);
  console.log('msg:', $('#gia-msg').textContent);
  assert.strictEqual(posts.length, 2);
  console.log('POST 1:', posts[0]);
  console.log('HTML publicado:', posts[0].content);
  assert.strictEqual(posts[0].content, '<p><strong>Solicitação:</strong> impressora travada.</p><p><strong>Ações realizadas:</strong></p><ul><li>Limpeza do spooler.</li></ul><p><strong>Resultado:</strong> voltou a funcionar.</p>');
  assert.strictEqual(posts[0].is_private, '0'); assert.strictEqual(posts[0].requesttypes_id, '1'); assert.ok(!('pending' in posts[0]));
  assert.ok($('#gia-msg').textContent.includes('2 publicado'));
  const lote = JSON.parse(w.localStorage.getItem('glpi-melhorar:lote'));
  assert.strictEqual(lote.length, 2, 'publicados continuam na lista'); assert.ok(lote.every(l => !l.rascunho && !l.resultado));
  await espera(1600);
  const selos = [...w.document.querySelectorAll('#gia-painel .gia-selo')].filter(e => e.style.display !== 'none' && e.textContent).map(e => e.textContent);
  console.log('selos:', selos, '| resumo:', $('.gia-resumo').textContent);
  assert.strictEqual(selos.length, 2); assert.ok(selos[0].startsWith('✔ Já atualizado hoje às'));
  assert.strictEqual(w.document.querySelectorAll('#gia-painel tr.gia-feito').length, 2);
  assert.ok($('.gia-resumo').textContent.startsWith('2 de 2 atualizados hoje'));
  // ocultar já atualizados
  const ocultar = [...w.document.querySelectorAll('#gia-painel header input[type=checkbox]')][0];
  ocultar.checked = true; ocultar.dispatchEvent(new w.Event('change'));
  console.log('com ocultar:', $('.gia-vazio').textContent);
  assert.ok($('.gia-vazio').textContent.includes('já foram atualizados'));
  // um atualizado ontem aparece como "Atualizado em"
  const mapa = JSON.parse(w.localStorage.getItem('glpi-melhorar:atualizados')); mapa['101'] = Date.now() - 86400000; w.localStorage.setItem('glpi-melhorar:atualizados', JSON.stringify(mapa));
  ocultar.checked = false; ocultar.dispatchEvent(new w.Event('change'));
  const s2 = [...w.document.querySelectorAll('#gia-painel .gia-selo')].filter(e => e.style.display !== 'none' && e.textContent).map(e => e.textContent); console.log('selos depois:', s2);
  assert.ok(s2[0].startsWith('✔ Atualizado em'));
  console.log('OK — painel em lote passou em todos os testes');
  process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
