import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escreverJsonExato, lerJsonExato } from './jsonExato.js';

test('preserva dígitos, escala e expoentes em valores e em texto', () => {
  const entrada = '{"valor":12345678901234567890.0100,"pequeno":-0.000000000012300,"expoente":1e+50,"texto":"123.00 e \\"9\\"","itens":[1,2.00]}';
  const resultado = escreverJsonExato(lerJsonExato(entrada));
  assert.match(resultado, /12345678901234567890\.0100/);
  assert.match(resultado, /-0\.000000000012300/);
  assert.match(resultado, /1e\+50/);
  assert.match(resultado, /2\.00/);
  assert.equal(lerJsonExato(resultado).texto, '123.00 e "9"');
});

test('rejeita JSON malformado', () => {
  assert.throws(() => lerJsonExato('{"valor":12.}'));
  assert.throws(() => lerJsonExato('{"valor":01}'));
});
