const test = require('node:test');
const assert = require('node:assert/strict');

const firebasePath = require.resolve('../src/config/firebase');
require.cache[firebasePath] = {
  id: firebasePath, filename: firebasePath, loaded: true,
  exports: { db: { collection() { throw new Error('Firestore nao deve ser usado neste teste'); } }, admin: {} }
};

const { calcularRentabilidade, detectarHorasSuspeitas } = require('../src/services/rentabilidade.service');
const { montarCentral } = require('../src/services/assistente.service');
const processoRepository = require('../src/repositories/processo.repository');
const auditoriaRepository = require('../src/repositories/auditoria.repository');
const processoService = require('../src/services/processo.service');

// ---------- helpers ----------
const pago = (extra) => ({ status: 'PAGO', statusEfetivo: 'PAGO', tipo: 'HONORARIO', ...extra });
const hora = (extra) => ({ id: `h${Math.random()}`, data: '2026-11-10', minutos: 60, valorHora: 250, custoHora: 90, advogadoId: 'u1', ...extra });
const find = (lista, campo, valor) => lista.find((i) => i[campo] === valor);

// ---------- rentabilidade ----------
test('valor realizado por hora = honorários recebidos ÷ horas, e a margem desconta despesas e custo das horas', () => {
  const r = calcularRentabilidade({
    lancamentos: [
      pago({ id: 'l1', valor: 3000, valorPago: 3000, pagoEm: '2026-11-05', processoId: 'p1', processoTitulo: 'Trabalhista', clienteId: 'c1', clienteNome: 'Maria' }),
      pago({ id: 'l2', tipo: 'DESPESA', valor: 200, pagoEm: '2026-11-06', processoId: 'p1', processoTitulo: 'Trabalhista', clienteId: 'c1', clienteNome: 'Maria' }),
      pago({ id: 'l3', tipo: 'REEMBOLSO', valor: 100, pagoEm: '2026-11-07', processoId: 'p1', processoTitulo: 'Trabalhista', clienteId: 'c1', clienteNome: 'Maria' })
    ],
    apontamentos: [
      hora({ processoId: 'p1', processoTitulo: 'Trabalhista', clienteId: 'c1', clienteNome: 'Maria', minutos: 600, custoHora: 100 })
    ]
  });
  const p = find(r.processos, 'processoId', 'p1');
  assert.equal(p.horas, 10);
  assert.equal(p.valorRealizadoHora, 300); // 3000 / 10 h
  assert.equal(p.custoHoras, 1000);
  assert.equal(p.custoMedioHora, 100);
  assert.equal(p.margem, 1900); // 3000 + 100 - 200 - 1000
  assert.equal(p.margemPercentual, 61.29);
  assert.equal(p.situacao, 'OK');
  assert.equal(find(r.clientes, 'clienteId', 'c1').margem, 1900);
});

test('honorário sem horas registradas vira SEM_HORAS (não vira "lucro infinito")', () => {
  const r = calcularRentabilidade({
    lancamentos: [pago({ id: 'l1', valor: 5000, pagoEm: '2026-11-05', processoId: 'p1', processoTitulo: 'Divórcio' })]
  });
  const p = r.processos[0];
  assert.equal(p.situacao, 'SEM_HORAS');
  assert.equal(p.valorRealizadoHora, null);
  assert.equal(p.margemPercentual, 100);
  assert.equal(r.semHoras.processos, 1);
  assert.equal(r.atencao.processos, 0);
});

test('horas sem honorário viram SEM_RECEITA e custo maior que a receita vira PREJUIZO', () => {
  const r = calcularRentabilidade({
    lancamentos: [pago({ id: 'l1', valor: 500, pagoEm: '2026-11-05', processoId: 'p2', processoTitulo: 'Cível' })],
    apontamentos: [
      hora({ processoId: 'p1', processoTitulo: 'Sem honorário', minutos: 120 }),
      hora({ processoId: 'p2', processoTitulo: 'Cível', minutos: 600, custoHora: 100 })
    ]
  });
  assert.equal(find(r.processos, 'processoId', 'p1').situacao, 'SEM_RECEITA');
  const p2 = find(r.processos, 'processoId', 'p2');
  assert.equal(p2.situacao, 'PREJUIZO');
  assert.equal(p2.margem, -500);
  assert.equal(r.atencao.processos, 2);
});

test('com meta por hora, processo positivo mas abaixo da meta fica BAIXA', () => {
  const dados = {
    lancamentos: [pago({ id: 'l1', valor: 1500, pagoEm: '2026-11-05', processoId: 'p1', processoTitulo: 'Cobrança' })],
    apontamentos: [hora({ processoId: 'p1', processoTitulo: 'Cobrança', minutos: 600, custoHora: 20 })]
  };
  assert.equal(calcularRentabilidade(dados).processos[0].situacao, 'OK'); // 150/h, sem meta
  const comMeta = calcularRentabilidade({ ...dados, metaHora: 200 }).processos[0];
  assert.equal(comMeta.situacao, 'BAIXA');
  assert.equal(comMeta.valorRealizadoHora, 150);
  assert.equal(calcularRentabilidade({ ...dados, metaHora: 100 }).processos[0].situacao, 'OK');
});

test('rentabilidade contratual considera o que ainda falta receber', () => {
  const r = calcularRentabilidade({
    lancamentos: [
      pago({ id: 'l1', valor: 1000, pagoEm: '2026-11-05', processoId: 'p1', processoTitulo: 'X' }),
      { id: 'l2', tipo: 'HONORARIO', status: 'PENDENTE', statusEfetivo: 'PENDENTE', valor: 3000, vencimento: '2026-12-10', processoId: 'p1', processoTitulo: 'X' }
    ],
    apontamentos: [hora({ processoId: 'p1', processoTitulo: 'X', minutos: 600 })]
  });
  const p = r.processos[0];
  assert.equal(p.valorRealizadoHora, 100);
  assert.equal(p.valorContratadoHora, 400);
  assert.equal(p.honorariosAReceber, 3000);
});

test('período filtra recebimentos pela data da baixa e horas pela data do trabalho; cancelados e excluídos ficam de fora', () => {
  const r = calcularRentabilidade({
    de: '2026-11-01', ate: '2026-11-30',
    lancamentos: [
      pago({ id: 'a', valor: 1000, pagoEm: '2026-11-15', processoId: 'p1', processoTitulo: 'X' }),
      pago({ id: 'b', valor: 7000, pagoEm: '2026-10-15', processoId: 'p1', processoTitulo: 'X' }),
      { id: 'c', tipo: 'HONORARIO', status: 'CANCELADO', statusEfetivo: 'CANCELADO', valor: 900, vencimento: '2026-11-20', processoId: 'p1' },
      pago({ id: 'd', valor: 800, pagoEm: '2026-11-16', processoId: 'p1', deletado: true })
    ],
    apontamentos: [
      hora({ processoId: 'p1', processoTitulo: 'X', data: '2026-11-10', minutos: 60 }),
      hora({ processoId: 'p1', processoTitulo: 'X', data: '2026-09-10', minutos: 600 })
    ]
  });
  assert.equal(r.totais.honorariosRecebidos, 1000);
  assert.equal(r.totais.horas, 1);
});

test('despesa geral sem processo nem cliente entra nos totais e em "semVinculo", mas não nas listas', () => {
  const r = calcularRentabilidade({
    lancamentos: [
      pago({ id: 'a', valor: 1000, pagoEm: '2026-11-15', processoId: 'p1', processoTitulo: 'X', clienteNome: 'Maria' }),
      pago({ id: 'b', tipo: 'DESPESA', valor: 1150, pagoEm: '2026-11-16' })
    ]
  });
  assert.equal(r.semVinculo.despesasPagas, 1150);
  assert.equal(r.totais.despesasPagas, 1150);
  assert.equal(r.totais.margem, -150);
  assert.equal(r.processos.length, 1);
  assert.equal(r.processos[0].despesasPagas, 0);
});

test('cliente é agrupado por id e, sem id, pelo nome sem acento/caixa', () => {
  const r = calcularRentabilidade({
    lancamentos: [
      pago({ id: 'a', valor: 100, pagoEm: '2026-11-15', clienteNome: 'João Pereira' }),
      pago({ id: 'b', valor: 200, pagoEm: '2026-11-16', clienteNome: 'JOAO PEREIRA' }),
      pago({ id: 'c', valor: 400, pagoEm: '2026-11-16', clienteId: 'c9', clienteNome: 'Outro' })
    ]
  });
  assert.equal(r.clientes.length, 2);
  assert.equal(find(r.clientes, 'clienteId', null).honorariosRecebidos, 300);
  // ordenado por margem, maior primeiro
  assert.equal(r.clientes[0].honorariosRecebidos, 400);
});

test('horas fora da realidade: registro único de 10 h ou mais de 14 h no mesmo dia', () => {
  const suspeitos = detectarHorasSuspeitas([
    hora({ id: 'ok', data: '2026-11-01', minutos: 480 }),
    hora({ id: 'longo', data: '2026-11-02', minutos: 720 }),
    hora({ id: 'd1', data: '2026-11-03', minutos: 480, advogadoId: 'u2' }),
    hora({ id: 'd2', data: '2026-11-03', minutos: 480, advogadoId: 'u2' }),
    hora({ id: 'outroDia', data: '2026-11-03', minutos: 480, advogadoId: 'u3' })
  ]);
  assert.deepEqual(suspeitos.map((s) => s.id).sort(), ['d1', 'd2', 'longo']);
});

// ---------- Central do Assistente ----------
const HOJE = '2026-12-01';
const proc = (id, extra = {}) => ({ id, titulo: `Processo ${id}`, clienteNome: 'Maria', status: 'Em Andamento', statusCalculado: 'Em Andamento', categoriaCompromisso: 'PRAZO', criadoEm: '2026-11-20T10:00:00Z', atualizadoEm: '2026-11-20T10:00:00Z', ...extra });
const grupo = (central, chave) => central.grupos.find((g) => g.chave === chave);
const acoes = (item) => item.acoes.map((a) => a.tipo);

test('prazo vencido e prazo em 2 dias aparecem em Urgente; o que está perto exige confirmação da data fatal', () => {
  const c = montarCentral({ hoje: HOJE, processos: [proc('a', { prazo: '2026-11-28' }), proc('b', { prazo: '2026-12-03' })] });
  const urgente = grupo(c, 'urgente');
  assert.equal(urgente.total, 2);
  const vencido = urgente.itens.find((i) => i.id === 'prazo-vencido-a');
  assert.match(vencido.titulo, /vencido há 3 dias/);
  const proximo = urgente.itens.find((i) => i.id === 'prazo-proximo-b');
  assert.match(proximo.titulo, /vence em 2 dias/);
  assert.deepEqual(acoes(proximo), ['CONFIRMAR_PRAZO', 'ABRIR_PROCESSO']);
  assert.equal(proximo.agenda.data, '2026-12-03');
  assert.equal(c.urgentes, 2);
});

test('data fatal confirmada não pede nova confirmação; se o prazo mudar, a confirmação perde a validade', () => {
  const confirmado = proc('a', { prazo: '2026-12-02', prazoConfirmadoEm: '2026-11-30T10:00:00Z', prazoConfirmadoPrazo: '2026-12-02' });
  const alterado = proc('b', { prazo: '2026-12-05', prazoConfirmadoEm: '2026-11-30T10:00:00Z', prazoConfirmadoPrazo: '2026-12-02' });
  const c = montarCentral({ hoje: HOJE, processos: [confirmado, alterado] });
  const itens = grupo(c, 'urgente').itens;
  const a = itens.find((i) => i.id === 'prazo-proximo-a');
  assert.equal(a.confirmado, true);
  assert.deepEqual(acoes(a), ['ABRIR_PROCESSO']);
  assert.match(a.titulo, /vence amanhã/);
  const aviso = grupo(c, 'atencao').itens.find((i) => i.id === 'prazo-sem-confirmacao-b');
  assert.ok(aviso, 'prazo alterado depois da confirmação volta a pedir confirmação (4 dias cai em Atenção)');
  assert.equal(aviso.confirmado, false);
  assert.deepEqual(acoes(aviso), ['CONFIRMAR_PRAZO', 'ABRIR_PROCESSO']);
});

test('prazo entre 4 e 15 dias sem confirmação vai para Atenção; acima de 15 dias não aparece', () => {
  const c = montarCentral({ hoje: HOJE, processos: [proc('a', { prazo: '2026-12-10' }), proc('b', { prazo: '2026-12-30' })] });
  const atencao = grupo(c, 'atencao');
  assert.ok(atencao.itens.some((i) => i.id === 'prazo-sem-confirmacao-a'));
  assert.ok(!atencao.itens.some((i) => i.id === 'prazo-sem-confirmacao-b'));
});

test('processos concluídos/arquivados são ignorados', () => {
  const c = montarCentral({ hoje: HOJE, processos: [
    proc('a', { prazo: '2026-11-20', status: 'Concluído', statusCalculado: 'Concluído' }),
    proc('b', { prazo: '2026-11-20', status: 'Cancelado', statusCalculado: 'Cancelado' })
  ] });
  assert.equal(c.total, 0);
  assert.equal(c.tudoEmDia, true);
});

test('processo sem movimentação há 30+ dias e processos sem prazo são sinalizados', () => {
  const c = montarCentral({ hoje: HOJE, processos: [
    proc('velho', { prazo: '2027-03-01', atualizadoEm: '2026-10-01T00:00:00Z', criadoEm: '2026-09-01T00:00:00Z' }),
    proc('semprazo', { atualizadoEm: '2026-11-30T00:00:00Z' })
  ] });
  const itens = grupo(c, 'atencao').itens;
  assert.match(itens.find((i) => i.id === 'parado-velho').titulo, /Sem movimentação há 61 dias/);
  assert.match(itens.find((i) => i.id === 'sem-prazo').titulo, /1 processo sem prazo/);
});

test('financeiro: cobranças vencidas somadas, cliente que avisou pagamento e vencimentos dos próximos 3 dias', () => {
  const l = (id, extra) => ({ id, tipo: 'HONORARIO', status: 'PENDENTE', valor: 1000, descricao: `Honorários ${id}`, clienteNome: 'Maria', ...extra });
  const c = montarCentral({ hoje: HOJE, lancamentos: [
    l('a', { statusEfetivo: 'ATRASADO', vencimento: '2026-11-20', valor: 1750 }),
    l('b', { statusEfetivo: 'ATRASADO', vencimento: '2026-11-28', valor: 250 }),
    l('c', { statusEfetivo: 'ATRASADO', vencimento: '2026-11-25', pagamentoInformadoEm: '2026-11-30T10:00:00Z' }),
    l('d', { statusEfetivo: 'PENDENTE', vencimento: '2026-12-03', valor: 600 }),
    l('e', { statusEfetivo: 'PENDENTE', vencimento: '2026-12-20' }),
    l('f', { statusEfetivo: 'PAGO', status: 'PAGO', vencimento: '2026-11-01' }),
    { id: 'g', tipo: 'DESPESA', status: 'PENDENTE', statusEfetivo: 'ATRASADO', vencimento: '2026-11-01', valor: 999 }
  ] });
  const fin = grupo(c, 'financeiro').itens;
  const vencidas = fin.find((i) => i.id === 'honorarios-vencidos');
  assert.match(vencidas.titulo, /3\.000,00/); // 1750 + 250 + 1000, despesa fora
  assert.match(vencidas.detalhe, /3 lançamentos em atraso/);
  assert.match(vencidas.detalhe, /11 dias/);
  assert.ok(fin.some((i) => i.id === 'pagamento-informado-c'));
  assert.match(fin.find((i) => i.id === 'cobrancas-a-vencer').titulo, /600,00/);
  assert.equal(fin[0].severidade >= fin[fin.length - 1].severidade, true);
});

test('tempo: horas suspeitas, falta de horas recentes e processo com margem negativa', () => {
  const processos = [proc('p1', { prazo: '2027-06-01' })];
  const c = montarCentral({ hoje: HOJE, processos,
    lancamentos: [pago({ id: 'l1', valor: 300, valorPago: 300, pagoEm: '2026-11-01', processoId: 'p1', processoTitulo: 'Processo p1' })],
    apontamentos: [hora({ id: 'h1', processoId: 'p1', processoTitulo: 'Processo p1', data: '2026-11-10', minutos: 720, custoHora: 100 })]
  });
  const tempo = grupo(c, 'tempo').itens.map((i) => i.id);
  assert.ok(tempo.includes('horas-suspeitas'));
  assert.ok(tempo.includes('sem-horas-recentes')); // última hora há 21 dias
  assert.ok(tempo.includes('processos-margem-negativa'));
});

test('sem nenhuma hora registrada o assistente não cobra horas nem rentabilidade', () => {
  const c = montarCentral({ hoje: HOJE, processos: [proc('p1', { prazo: '2027-06-01' })] });
  assert.equal(grupo(c, 'tempo').total, 0);
});

test('cada grupo mostra no máximo 8 itens e informa quantos ficaram de fora', () => {
  const processos = Array.from({ length: 12 }, (_, i) => proc(`v${i}`, { prazo: '2026-11-20' }));
  const urgente = grupo(montarCentral({ hoje: HOJE, processos }), 'urgente');
  assert.equal(urgente.total, 12);
  assert.equal(urgente.itens.length, 8);
  assert.equal(urgente.ocultos, 4);
});

// ---------- confirmar data fatal (serviço) ----------
test('confirmarPrazo grava quem confirmou e qual data foi confirmada, e audita', async () => {
  const gravados = [];
  const eventos = [];
  const origBuscar = processoRepository.buscarPorId;
  const origAtualizar = processoRepository.atualizar;
  const origRegistrar = auditoriaRepository.registrar;
  processoRepository.buscarPorId = async () => ({ id: 'p1', escritorioId: 'E1', prazo: '2026-12-03', clienteNome: 'Maria' });
  processoRepository.atualizar = async (id, dados) => { gravados.push({ id, dados }); };
  auditoriaRepository.registrar = async (e) => { eventos.push(e); };
  try {
    const user = { uid: 'u1', escritorioId: 'E1', role: 'ADVOGADO', displayName: 'Dra. Ana' };
    const r = await processoService.confirmarPrazo('p1', user);
    assert.equal(r.prazo, '2026-12-03');
    assert.equal(gravados[0].dados.prazoConfirmadoPrazo, '2026-12-03');
    assert.equal(gravados[0].dados.prazoConfirmadoPor, 'u1');
    assert.equal(gravados[0].dados.prazoConfirmadoPorNome, 'Dra. Ana');
    assert.equal(eventos[0].acao, 'CONFIRMAR_PRAZO');

    processoRepository.buscarPorId = async () => ({ id: 'p1', escritorioId: 'E1', prazo: null });
    await assert.rejects(() => processoService.confirmarPrazo('p1', user), /PRAZO_NAO_CADASTRADO/);

    processoRepository.buscarPorId = async () => ({ id: 'p1', escritorioId: 'OUTRO', prazo: '2026-12-03' });
    await assert.rejects(() => processoService.confirmarPrazo('p1', user), /ACESSO_NEGADO/);
  } finally {
    processoRepository.buscarPorId = origBuscar;
    processoRepository.atualizar = origAtualizar;
    auditoriaRepository.registrar = origRegistrar;
  }
});
