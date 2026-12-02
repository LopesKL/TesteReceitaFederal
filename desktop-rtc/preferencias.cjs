const fs = require('node:fs');
const path = require('node:path');

function lerTema(diretorio) {
  try {
    const tema = JSON.parse(fs.readFileSync(path.join(diretorio, 'preferencias-rtc.json'), 'utf8')).tema;
    return ['claro', 'escuro'].includes(tema) ? tema : null;
  } catch { return null; }
}

function salvarTema(diretorio, tema) {
  if (!['claro', 'escuro'].includes(tema)) return false;
  try {
    fs.mkdirSync(diretorio, { recursive: true });
    fs.writeFileSync(path.join(diretorio, 'preferencias-rtc.json'), JSON.stringify({ tema }));
    return true;
  } catch { return false; }
}
module.exports = { lerTema, salvarTema };
