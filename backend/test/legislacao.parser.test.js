const test = require('node:test');
const assert = require('node:assert/strict');
const { htmlParaBlocos, decodificarBytes, decodificarEntidades } = require('../src/services/legislacao.parser');
const { urlPermitida } = require('../src/services/legislacao.service');
const { buscarLeiPorId, LEGISLACAO } = require('../src/data/legislacao-catalogo');

test('decodifica entidades nomeadas e numéricas', () => {
  assert.equal(decodificarEntidades('Art.&nbsp;1&ordm; &sect; 2&#186; &#x41;'), 'Art. 1º § 2º A');
});

test('decodifica windows-1252 por padrão e utf-8 quando declarado', () => {
  const win = Buffer.from([0x43, 0xf3, 0x64, 0x69, 0x67, 0x6f]); // "Código" truncado: C ó d i g o
  assert.equal(decodificarBytes(win, 'text/html'), 'Código');
  const utf = Buffer.from('Código', 'utf8');
  assert.equal(decodificarBytes(utf, 'text/html; charset=utf-8'), 'Código');
});

test('limpa HTML, remove texto riscado e classifica blocos', () => {
  const html = `<html><head><style>p{}</style></head><body>
    <script>alert(1)</script>
    <p>TÍTULO I</p>
    <p>Art. 1º Esta lei <strike>revogado</strike> vale.</p>
    <p>Art. 121-A. Novo artigo.</p>
    <p>Art. 1.045. Com ponto.</p>
    <p>Parágrafo único. Texto <a href="x">com link</a>.</p>
  </body></html>`;
  const blocos = htmlParaBlocos(html);
  assert.deepEqual(blocos.map((b) => b.tipo), ['titulo', 'artigo', 'artigo', 'artigo', 'texto']);
  assert.equal(blocos[1].chave, '1');
  assert.equal(blocos[2].chave, '121-A');
  assert.equal(blocos[3].chave, '1045');
  assert.ok(!blocos[1].texto.includes('revogado'));
  assert.ok(!blocos.some((b) => b.texto.includes('alert')));
  assert.ok(blocos[4].texto.includes('com link'));
});

test('só aceita https no host oficial', () => {
  assert.equal(urlPermitida('https://www.planalto.gov.br/ccivil_03/x.htm'), true);
  assert.equal(urlPermitida('http://www.planalto.gov.br/x'), false);
  assert.equal(urlPermitida('https://evil.com/www.planalto.gov.br'), false);
  assert.equal(urlPermitida('https://www.planalto.gov.br.evil.com/'), false);
  assert.equal(urlPermitida('lixo'), false);
});

test('catálogo: ids únicos e busca por id', () => {
  const ids = LEGISLACAO.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(buscarLeiPorId(ids[0]));
  assert.equal(buscarLeiPorId('../../etc/passwd'), null);
});
