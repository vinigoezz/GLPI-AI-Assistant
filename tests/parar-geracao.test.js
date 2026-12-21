const { JSDOM } = require('jsdom'); const fs = require('fs'); const assert = require('assert');
const script = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');
const dom = new JSDOM(`<html><head><title>Chamados - GLPI</title></head><body><p>home</p></body></html>`,
  { runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/central.php' });
const w = dom.window; w.localStorage.setItem('glpi-melhorar:aquecido', String(Date.now()));
w.CFG_GLPI = { root_doc: '' };
let ultimoPrompt = ''; let lento = true; let chamadasIA = 0; let abortadas = 0; const tokens = new Set(); let tk = 0; const timeline = { 101: [], 102: [] }; const posts = [];
const novoToken = () => { const t = 'tok' + (++tk); tokens.add(t); return t; };
const resp = (html, status = 200) => ({ ok: status < 400, status, text: async () => html, json: async () => JSON.parse(html) });
w.fetch = async (url, opt = {}) => {
  const u = new URL(url, 'https://glpi.suaempresa.com.br');
  if (u.host === 'localhost:11434' && u.pathname === '/api/tags') return { ok: true, status: 200, json: async () => ({ models: [{ name: 'gemma3:12b' }] }) };
  if (u.host === 'localhost:11434' && lento) {
    chamadasIA++;
    return new Promise((res, rej) => {
      const t = setTimeout(() => res({ ok: true, status: 200, json: async () => ({ message: { content: 'Texto ' + chamadasIA } }) }), 150);
      if (opt.signal) opt.signal.addEventListener('abort', () => { clearTimeout(t); abortadas++; const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
    });
  }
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
  const parar = () => botao('Parar') ;
  const tas = () => w.document.querySelectorAll('#gia-painel tbody textarea');
  assert.strictEqual(parar().style.display, 'none', 'parar escondido fora da geração');
  tas()[0].value = 'rascunho 1'; tas()[0].dispatchEvent(new w.Event('input'));
  tas()[2].value = 'rascunho 2'; tas()[2].dispatchEvent(new w.Event('input'));
  botao('Gerar todos').click(); await espera(20);
  assert.strictEqual(parar().style.display, '', 'parar aparece durante a geração');
  await espera(200);                          // 1º terminou (~150ms + leitura), 2º em andamento
  console.log('antes de parar:', JSON.stringify(tas()[1].value), JSON.stringify(tas()[3].value));
  parar().click(); await espera(30);
  console.log('msg:', $('#gia-msg').textContent, '| abortadas:', abortadas, '| chamadas IA:', chamadasIA);
  assert.strictEqual(abortadas, 1, 'requisição em andamento foi cortada');
  assert.ok(tas()[1].value.startsWith('Texto'), '1º manteve o texto gerado');
  assert.strictEqual(tas()[3].value, '', '2º não recebeu texto');
  assert.ok($('#gia-msg').textContent.startsWith('Geração interrompida: 1 texto(s) gerado(s); 1 continua(m) pendente(s)'));
  assert.strictEqual(parar().style.display, 'none'); assert.strictEqual(botao('Gerar todos').textContent, '✨ Gerar todos (1)');
  assert.ok(!botao('Gerar todos').disabled, 'painel destravado');
  const status2 = [...w.document.querySelectorAll('#gia-painel tbody tr')][1].querySelectorAll('span');
  assert.ok([...status2].some(e => e.textContent === '⏹ interrompido'));
  // parar uma geração de linha
  const linha2 = [...w.document.querySelectorAll('#gia-painel tbody tr')][1];
  [...linha2.querySelectorAll('button')].find(b => b.textContent === '✨ Gerar').click(); await espera(60);
  parar().click(); await espera(30);
  console.log('linha:', $('#gia-msg').textContent);
  assert.ok($('#gia-msg').textContent.includes('interrompida. O texto anterior foi mantido'));
  // gerar de novo depois de parar funciona
  botao('Gerar todos').click(); await espera(300);
  console.log('depois:', JSON.stringify(tas()[3].value), '|', $('#gia-msg').textContent);
  assert.ok(tas()[3].value.startsWith('Texto'));
  console.log('OK — parar geração passou em todos os testes'); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
