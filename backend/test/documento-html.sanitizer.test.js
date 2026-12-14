const test = require('node:test');
const assert = require('node:assert/strict');
const { limparHtml, textoPuro } = require('../src/services/documento-html.sanitizer');

test('remove scripts, handlers e estilos perigosos', () => {
  const sujo = '<p onclick="x()" style="text-align:center;background:url(javascript:alert(1))">Olá <script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">link</a></p><iframe src="//e.com"></iframe>';
  const limpo = limparHtml(sujo);
  assert.ok(!/script|onclick|onerror|iframe|javascript|<img|<a /i.test(limpo), limpo);
  assert.ok(limpo.includes('text-align:center'));
  assert.ok(limpo.includes('Olá'));
});

test('mantém formatação jurídica comum', () => {
  const html = '<h1>PROCURAÇÃO</h1><p style="text-align: justify">Texto <strong>forte</strong> <em>ênfase</em> <u>sub</u></p><ol><li>um</li></ol>';
  assert.equal(limparHtml(html), html.replace('text-align: justify', 'text-align:justify'));
});

test('texto puro resume o trecho', () => {
  assert.equal(textoPuro('<h1>A</h1><p>b  <strong>c</strong></p>'), 'Ab c');
});
