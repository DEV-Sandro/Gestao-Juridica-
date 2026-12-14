const test = require('node:test');
const assert = require('node:assert/strict');

// Stubs: nenhum acesso real ao Firestore nem ao Asaas.
function stub(caminho, exports) {
  const resolvido = require.resolve(caminho);
  require.cache[resolvido] = { id: resolvido, filename: resolvido, loaded: true, exports };
}

const estado = { escritorio: null, atualizacoes: [], canceladas: [], asaasConfigurado: true };
stub('../src/config/firebase', { db: {}, admin: {} });
stub('../src/repositories/escritorio.repository', {
  buscarPorId: async () => estado.escritorio,
  buscarPorAssinaturaAsaas: async () => estado.escritorio,
  atualizar: async (id, dados) => { estado.atualizacoes.push(dados); }
});
stub('../src/repositories/usuario.repository', { listarPorEscritorio: async () => [] });
stub('../src/repositories/convite.repository', { listarPendentesPorEscritorio: async () => [] });
stub('../src/services/auditoria.service', { registrarEvento: async () => {} });
stub('../src/services/asaas.client', {
  configurado: () => estado.asaasConfigurado,
  cancelarAssinatura: async (id) => { estado.canceladas.push(id); },
  criarCliente: async () => ({ id: 'cus_x' }),
  criarAssinatura: async () => ({ id: 'sub_novo' }),
  listarCobrancasDaAssinatura: async () => ({ data: [] })
});

const svc = require('../src/services/assinatura.service');

const DIA = 24 * 60 * 60 * 1000;
function escritorioEmTeste(extra = {}) {
  return {
    id: 'esc1', nome: 'Souza', status: 'TRIAL', plano: 'SOLO',
    trialAte: new Date(Date.now() + 3 * DIA).toISOString(),
    asaas: { customerId: 'cus_1', subscriptionId: 'sub_1' },
    assinaturaPendente: { plano: 'SOLO', ciclo: 'MENSAL' },
    cobrancaAutomatica: { ativa: true, plano: 'SOLO', ciclo: 'MENSAL', valor: 99, primeiraCobranca: '2026-12-17', cartaoBandeira: 'VISA', cartaoFinal: '1111' },
    ...extra
  };
}
const reset = () => { estado.atualizacoes = []; estado.canceladas = []; };

test('primeira cobranca confirmada: teste vira assinatura ativa no plano escolhido', async () => {
  reset(); estado.escritorio = escritorioEmTeste();
  const r = await svc.processarWebhookAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1', subscription: 'sub_1' } });
  assert.equal(r.aplicado, true);
  assert.equal(estado.atualizacoes[0].status, 'ATIVO');
  assert.equal(estado.atualizacoes[0].plano, 'SOLO');
});

test('cartao recusado na renovacao: ativo vira inadimplente com tolerancia', async () => {
  reset(); estado.escritorio = escritorioEmTeste({ status: 'ATIVO', assinaturaPendente: null });
  await svc.processarWebhookAsaas({ event: 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', payment: { id: 'pay_2', subscription: 'sub_1' } });
  assert.equal(estado.atualizacoes[0].status, 'INADIMPLENTE');
  assert.ok(estado.atualizacoes[0].toleranciaAte);
});

test('cartao recusado na primeira cobranca: registra a falha e nao concede acesso extra', async () => {
  reset(); estado.escritorio = escritorioEmTeste();
  await svc.processarWebhookAsaas({ event: 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', payment: { id: 'pay_3', subscription: 'sub_1' } });
  assert.equal(estado.atualizacoes[0].status, undefined);
  assert.ok(estado.atualizacoes[0].cobrancaAutomatica.ultimaFalhaEm);
});

test('cancelar a cobranca automatica mantem o teste ate o fim e o webhook de exclusao nao bloqueia', async () => {
  reset(); estado.escritorio = escritorioEmTeste();
  const r = await svc.cancelarCobrancaAutomatica({ escritorioId: 'esc1', uid: 'u1' });
  assert.equal(r.cancelada, true);
  assert.deepEqual(estado.canceladas, ['sub_1']);
  assert.equal(estado.atualizacoes[0].cobrancaAutomatica.ativa, false);

  // O Asaas avisa a exclusao: o escritorio ja esta com ativa=false e continua em TRIAL.
  estado.escritorio = escritorioEmTeste({ cobrancaAutomatica: { ...escritorioEmTeste().cobrancaAutomatica, ativa: false } });
  reset();
  await svc.processarWebhookAsaas({ event: 'SUBSCRIPTION_DELETED', subscription: { id: 'sub_1' } });
  assert.equal(estado.atualizacoes[0].status, undefined);
});

test('sem cobranca automatica ativa nao ha o que cancelar', async () => {
  estado.escritorio = escritorioEmTeste({ cobrancaAutomatica: null });
  await assert.rejects(() => svc.cancelarCobrancaAutomatica({ escritorioId: 'esc1', uid: 'u1' }), /COBRANCA_AUTOMATICA_INEXISTENTE/);
});

test('no teste com cartao agendado, assinar de novo e barrado (evita cobranca dupla)', async () => {
  estado.escritorio = escritorioEmTeste();
  await assert.rejects(
    () => svc.iniciarAssinatura({ escritorioId: 'esc1', uid: 'u1', email: 'a@b.com' }, { plano: 'SOLO', ciclo: 'MENSAL', cpfCnpj: '52998224725' }),
    /ASSINATURA_JA_AGENDADA/
  );
});

test('teste acabado sem pagamento: nova assinatura cancela a anterior antes de criar outra', async () => {
  reset();
  estado.escritorio = escritorioEmTeste({ trialAte: new Date(Date.now() - DIA).toISOString() });
  const r = await svc.iniciarAssinatura({ escritorioId: 'esc1', uid: 'u1', email: 'a@b.com' }, { plano: 'SOLO', ciclo: 'MENSAL', cpfCnpj: '52998224725' });
  assert.deepEqual(estado.canceladas, ['sub_1']);
  assert.equal(r.plano, 'SOLO');
});

test('o resumo da conta mostra bandeira e final, nunca ids do Asaas', () => {
  const resumo = svc.resumirCobrancaAutomatica(escritorioEmTeste());
  assert.equal(resumo.cartaoFinal, '1111');
  assert.equal(JSON.stringify(resumo).includes('sub_1'), false);
  assert.equal(JSON.stringify(resumo).includes('cus_1'), false);
});
