const test = require('node:test');
const assert = require('node:assert/strict');
const templates = require('../src/emails/templates');

const baseUrl = 'https://app.justapro.com.br';

test('convite de equipe traz nome, escritorio, link e texto alternativo', () => {
  const email = templates.conviteEquipe({ baseUrl, nomeConvidado: 'Ana', nomeEscritorio: 'Silva & Sá', convidadoPor: 'Carlos', link: `${baseUrl}/convite/aceitar?token=abc`, papel: 'ADVOGADO' });
  assert.match(email.assunto, /Silva & Sá/);
  assert.match(email.html, /Ativar meu acesso/);
  assert.match(email.html, /convite\/aceitar\?token=abc/);
  assert.match(email.texto, /token=abc/);
  assert.match(email.html, /Silva &amp; Sá/);
});

test('dados do usuario sao escapados no HTML', () => {
  const email = templates.conviteEquipe({ baseUrl, nomeConvidado: '<script>alert(1)</script>', nomeEscritorio: 'X', convidadoPor: 'Y', link: `${baseUrl}/x`, papel: 'ADVOGADO' });
  assert.ok(!email.html.includes('<script>'));
  assert.match(email.html, /&lt;script&gt;/);
});

test('link com protocolo perigoso nao vira href', () => {
  const email = templates.redefinirSenha({ baseUrl, link: 'javascript:alert(1)' });
  assert.ok(!/href="javascript:/i.test(email.html));
});

test('todos os modelos geram assunto, html e texto', () => {
  const modelos = [
    templates.conviteClientePortal({ baseUrl, nomeCliente: 'Maria', nomeEscritorio: 'Silva', link: `${baseUrl}/c` }),
    templates.boasVindasNovoEscritorio({ baseUrl, nomeResponsavel: 'Ana', nomeEscritorio: 'Silva', link: `${baseUrl}/c`, diasTeste: 7 }),
    templates.redefinirSenha({ baseUrl, link: `${baseUrl}/r` }),
    templates.senhaAlterada({ baseUrl }),
    templates.assinaturaConfirmada({ baseUrl, nomeEscritorio: 'Silva', planoNome: 'Escritório' })
  ];
  for (const modelo of modelos) {
    assert.ok(modelo.assunto && modelo.html.includes('<html') && modelo.texto);
  }
});
