const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { lerTema, salvarTema } = require('../preferencias.cjs');

test('salva e recupera a preferência sem aceitar valores desconhecidos', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'rtc-tema-'));
  try {
    assert.equal(lerTema(pasta), null);
    assert.equal(salvarTema(pasta, 'escuro'), true);
    assert.equal(lerTema(pasta), 'escuro');
    assert.equal(salvarTema(pasta, 'inválido'), false);
    assert.equal(lerTema(pasta), 'escuro');
    assert.equal(salvarTema(pasta, 'claro'), true);
    assert.equal(lerTema(pasta), 'claro');
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
});
