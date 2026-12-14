const test = require('node:test');
const assert = require('node:assert/strict');

const firebasePath = require.resolve('../src/config/firebase');
require.cache[firebasePath] = {
  id: firebasePath, filename: firebasePath, loaded: true,
  exports: { db: { collection() { throw new Error('Firestore nao deve ser usado neste teste'); } }, admin: {} }
};

const { agruparParcelas } = require('../src/services/portal.service');

function parcela(n, total, extra = {}) {
  return {
    id: `p${n}`, descricao: `Honorários (${n}/${total})`, descricaoBase: 'Honorários', grupoId: 'g1',
    parcela: n, totalParcelas: total, valor: 100, vencimento: `2026-${String(n).padStart(2, '0')}-10`,
    statusEfetivo: 'PENDENTE', tipo: 'HONORARIO', ...extra
  };
}

test('agrupa as 24 parcelas de um acordo e calcula o que falta', () => {
  const lista = Array.from({ length: 24 }, (_, i) => parcela(i + 1, 24, i < 10 ? { statusEfetivo: 'PAGO', valorPago: 100 } : {}));
  lista[10].statusEfetivo = 'ATRASADO';
  const [acordo] = agruparParcelas(lista.map((l, i) => ({ ...l, vencimento: `2026-${String((i % 12) + 1).padStart(2, '0')}-10` })));
  assert.equal(acordo.totalParcelas, 24);
  assert.equal(acordo.parcelasPagas, 10);
  assert.equal(acordo.parcelasRestantes, 14);
  assert.equal(acordo.parcelasAtrasadas, 1);
  assert.equal(acordo.valorPago, 1000);
  assert.equal(acordo.valorRestante, 1400);
  assert.equal(acordo.quitado, false);
  assert.equal(acordo.descricao, 'Honorários');
});

test('parcelas canceladas nao contam e acordo quitado vai para o fim', () => {
  const quitado = [parcela(1, 2, { statusEfetivo: 'PAGO', grupoId: 'q' }), parcela(2, 2, { statusEfetivo: 'PAGO', grupoId: 'q' })];
  const aberto = [parcela(1, 2, { grupoId: 'a' }), parcela(2, 2, { grupoId: 'a', statusEfetivo: 'CANCELADO' })];
  const acordos = agruparParcelas([...quitado, ...aberto]);
  assert.equal(acordos[0].id, 'g:a');
  assert.equal(acordos[0].totalParcelas, 1);
  assert.equal(acordos[1].quitado, true);
});

test('lancamentos antigos sem grupoId sao agrupados pela descricao e processo', () => {
  const antigos = [1, 2, 3].map((n) => ({
    id: `x${n}`, descricao: `Entrada (${n}/3)`, parcela: n, totalParcelas: 3, valor: 50, vencimento: `2026-0${n}-05`,
    statusEfetivo: 'PENDENTE', processoId: 'proc1', tipo: 'HONORARIO'
  }));
  const acordos = agruparParcelas(antigos);
  assert.equal(acordos.length, 1);
  assert.equal(acordos[0].totalParcelas, 3);
  assert.equal(acordos[0].descricao, 'Entrada');
});

test('lancamento avulso vira um acordo de uma parcela', () => {
  const [acordo] = agruparParcelas([{ id: 'u1', descricao: 'Consulta', valor: 300, vencimento: '2026-12-20', statusEfetivo: 'PENDENTE', tipo: 'HONORARIO' }]);
  assert.equal(acordo.totalParcelas, 1);
  assert.equal(acordo.valorRestante, 300);
  assert.equal(acordo.proximoVencimento, '2026-12-20');
});
