const test = require('node:test');
const assert = require('node:assert/strict');

const firebasePath = require.resolve('../src/config/firebase');
require.cache[firebasePath] = {
  id: firebasePath, filename: firebasePath, loaded: true,
  exports: { db: { collection() { throw new Error('Firestore nao deve ser usado neste teste'); } }, admin: {} }
};

const { calcularAcesso, limiteDoEscritorio } = require('../src/services/assinatura.service');
const { PLANOS, valorDoPlano, planoContratavel } = require('../src/config/planos');

const DIA = 24 * 60 * 60 * 1000;
const agora = new Date('2026-12-10T12:00:00Z');
const iso = (offsetDias) => new Date(agora.getTime() + offsetDias * DIA).toISOString();

test('escritorio antigo sem documento segue liberado (legado)', () => {
  const acesso = calcularAcesso(null, agora);
  assert.equal(acesso.permitido, true);
  assert.equal(acesso.legado, true);
});

test('teste gratis libera ate o fim e depois bloqueia', () => {
  const dentro = calcularAcesso({ status: 'TRIAL', trialAte: iso(3) }, agora);
  assert.equal(dentro.permitido, true);
  assert.equal(dentro.diasRestantes, 3);
  const fora = calcularAcesso({ status: 'TRIAL', trialAte: iso(-1) }, agora);
  assert.equal(fora.permitido, false);
  assert.equal(fora.status, 'TRIAL_EXPIRADO');
});

test('assinatura ativa libera; suspenso e cancelado bloqueiam', () => {
  assert.equal(calcularAcesso({ status: 'ATIVO' }, agora).permitido, true);
  assert.equal(calcularAcesso({ status: 'SUSPENSO' }, agora).permitido, false);
  assert.equal(calcularAcesso({ status: 'CANCELADO' }, agora).permitido, false);
  assert.equal(calcularAcesso({ status: 'QUALQUER_COISA' }, agora).permitido, false);
});

test('inadimplente tem tolerancia e depois bloqueia', () => {
  const comTolerancia = calcularAcesso({ status: 'INADIMPLENTE', toleranciaAte: iso(2) }, agora);
  assert.equal(comTolerancia.permitido, true);
  assert.equal(comTolerancia.avisoPagamento, true);
  assert.equal(calcularAcesso({ status: 'INADIMPLENTE', toleranciaAte: iso(-1) }, agora).permitido, false);
  assert.equal(calcularAcesso({ status: 'INADIMPLENTE' }, agora).permitido, false);
});

test('limite de usuarios vem do documento ou do plano; legado nao tem limite', () => {
  assert.equal(limiteDoEscritorio(null), null);
  assert.equal(limiteDoEscritorio({ plano: 'SOLO' }), 1);
  assert.equal(limiteDoEscritorio({ plano: 'BANCA' }), 15);
  assert.equal(limiteDoEscritorio({ plano: 'SOLO', limiteUsuarios: 3 }), 3);
});

test('precos dos planos conferem com a tabela comercial', () => {
  assert.equal(valorDoPlano('SOLO', 'MENSAL'), 99);
  assert.equal(valorDoPlano('SOLO', 'ANUAL'), 990);
  assert.equal(valorDoPlano('ESCRITORIO', 'MENSAL'), 189.99);
  assert.equal(valorDoPlano('ESCRITORIO', 'ANUAL'), 1823.88);
  assert.equal(valorDoPlano('BANCA', 'MENSAL'), 389);
  assert.equal(valorDoPlano('BANCA', 'ANUAL'), 3736);
  assert.equal(valorDoPlano('GRANDE', 'MENSAL'), null);
  assert.equal(planoContratavel('GRANDE'), null);
  assert.equal(PLANOS.ESCRITORIO.limiteUsuarios, 5);
});
