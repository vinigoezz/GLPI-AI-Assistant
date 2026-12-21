const { JSDOM } = require('jsdom'); const fs = require('fs'); const assert = require('assert');
const script = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'glpi-ai-assistant.user.js'), 'utf8');
const dom = new JSDOM(`<form action="/front/itilfollowup.form.php"><textarea id="fu"></textarea><div id="c-fu"></div></form>`, { runScripts: 'outside-only', url: 'https://glpi.suaempresa.com.br/front/ticket.form.php?id=1' });
const w = dom.window; w.localStorage.setItem('glpi-melhorar:aquecido', String(Date.now())); let corpo;
const ed = { id: 'fu', initialized: true, html: '', getElement: () => w.document.getElementById('fu'), getContainer: () => w.document.getElementById('c-fu'),
  getContent: () => 'recebi adaptadores, falta instalar', setContent(h) { ed.html = h; }, focus() {}, on() {}, undoManager: { transact(f) { f(); } } };
w.tinymce = { get: () => [ed], on() {} };
w.fetch = async (u, o) => {
  if (String(u).endsWith('/api/tags')) return { ok: true, status: 200, json: async () => ({ models: [{ name: 'gemma3:4b' }] }) };
  corpo = JSON.parse(o.body);
  return { ok: true, status: 200, json: async () => ({ message: { content: 'Solicitação: e-mail desconecta.\n\nAções realizadas:\n- Recebidos os adaptadores.\n\nAndamento/Pendências: pendente a instalação.\n\nPróximos passos: agendar instalação.' } }) };
};
w.eval(script);
setTimeout(async () => {
  w.localStorage.setItem('glpi-melhorar:tamanho', 'detalhado');
  w.document.querySelector('[data-glpi-ia] button').click(); await new Promise(r => setTimeout(r, 40));
  const sist = corpo.messages[0].content;
  assert.ok(sist.includes('Andamento/Pendências:') && !/^Resultado:/m.test(sist), 'formato sem Resultado');
  assert.ok(sist.includes('nunca diga resolvido, solucionado ou concluído'));
  const exemplos = corpo.messages.filter(m => m.role === 'assistant').map(m => m.content).join('\n');
  assert.ok(!/Resultado:/.test(exemplos), 'nenhum exemplo usa Resultado'); assert.ok(exemplos.includes('Andamento/Pendências:'));
  console.log('HTML:', ed.html);
  assert.ok(ed.html.includes('<p><strong>Andamento/Pendências:</strong> pendente a instalação.</p>'));
  console.log('OK — formato Andamento/Pendências passou'); process.exit(0);
}, 700);
