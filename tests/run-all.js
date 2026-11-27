// Roda todos os testes (*.test.js) em sequência e falha se algum falhar.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const arquivos = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
let falhas = 0;
for (const f of arquivos) {
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', timeout: 60000 });
  const ok = r.status === 0;
  if (!ok) falhas++;
  console.log(`${ok ? '✔' : '✖'} ${f}`);
  if (!ok) console.log((r.stdout || '') + (r.stderr || ''));
}
console.log(`\n${arquivos.length - falhas}/${arquivos.length} suítes passaram.`);
process.exit(falhas ? 1 : 0);
