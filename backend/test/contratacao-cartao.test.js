const test = require('node:test');
const assert = require('node:assert/strict');

const firebasePath = require.resolve('../src/config/firebase');
require.cache[firebasePath] = {
  id: firebasePath, filename: firebasePath, loaded: true,
  exports: { db: { collection() { throw new Error('Firestore nao deve ser usado neste teste'); } }, admin: {} }
};

const { iniciarContratacao } = require('../src/services/contratacao.service');
const { cpfValido, cnpjValido, luhnValido, validadeCartao } = require('../src/utils/documento-br');
const { dataPrimeiraCobranca, fimDoTeste } = require('../src/utils/datas-teste');

const AGORA = new Date('2026-12-10T15:00:00Z');

function dadosValidos(extra = {}) {
  return {
    nomeResponsavel: 'Maria Souza',
    nomeEscritorio: 'Souza Advocacia',
    email: 'maria@souza.adv.br',
    plano: 'SOLO',
    ciclo: 'MENSAL',
    aceiteTermos: true,
    aceiteCobranca: true,
    cpfCnpj: '529.982.247-25',
    telefone: '(43) 99999-0000',
    cep: '86010-000',
    numeroEndereco: '100',
    cartao: { titular: 'MARIA SOUZA', numero: '4111 1111 1111 1111', mes: '12', ano: '2030', cvv: '123' },
    ...extra
  };
}

function fakes({ emailLivre = true, falhaAsaas = null, falhaConvite = null } = {}) {
  const chamadas = { cliente: [], assinatura: [], cancelada: [], removido: [], convite: [] };
  return {
    chamadas,
    deps: {
      agora: () => AGORA,
      exigeCartao: () => true,
      convites: {
        emailDisponivel: async () => emailLivre,
        convidarNovoEscritorio: async (arg) => {
          chamadas.convite.push(arg);
          if (falhaConvite) throw new Error(falhaConvite);
          return {};
        }
      },
      asaas: {
        criarCliente: async (arg) => { chamadas.cliente.push(arg); return { id: 'cus_1' }; },
        criarAssinaturaComCartao: async (arg) => {
          chamadas.assinatura.push(arg);
          if (falhaAsaas) throw falhaAsaas;
          return { id: 'sub_1', creditCard: { creditCardBrand: 'VISA', creditCardNumber: '1111' } };
        },
        listarAssinaturasDoCliente: async () => ({ data: [] }),
        cancelarAssinatura: async (id) => { chamadas.cancelada.push(id); },
        removerCliente: async (id) => { chamadas.removido.push(id); }
      }
    }
  };
}

test('validadores: CPF, CNPJ, Luhn e validade', () => {
  assert.equal(cpfValido('529.982.247-25'), true);
  assert.equal(cpfValido('111.111.111-11'), false);
  assert.equal(cpfValido('529.982.247-24'), false);
  assert.equal(cnpjValido('11.222.333/0001-81'), true);
  assert.equal(cnpjValido('11.222.333/0001-80'), false);
  assert.equal(luhnValido('4111 1111 1111 1111'), true);
  assert.equal(luhnValido('4111 1111 1111 1112'), false);
  assert.deepEqual(validadeCartao('3', '30', AGORA), { mes: '03', ano: '2030' });
  assert.equal(validadeCartao('11', '2026', AGORA), null); // venceu mes passado
  assert.deepEqual(validadeCartao('12', '2026', AGORA), { mes: '12', ano: '2026' });
});

test('primeira cobranca e daqui a 7 dias e o acesso vai ate o fim desse dia', () => {
  assert.equal(dataPrimeiraCobranca(7, AGORA), '2026-12-17');
  assert.equal(fimDoTeste('2026-12-17').toISOString(), '2026-12-18T02:59:59.000Z');
});

test('com cartao: valida no Asaas com 1a cobranca em 7 dias e guarda so ids + bandeira/final', async () => {
  const { deps, chamadas } = fakes();
  const r = await iniciarContratacao(dadosValidos(), { ip: '200.1.2.3' }, deps);
  assert.match(r.mensagem, /Enviamos um e-mail/);

  const a = chamadas.assinatura[0];
  assert.equal(a.nextDueDate, '2026-12-17');
  assert.equal(a.value, 99);
  assert.equal(a.cycle, 'MONTHLY');
  assert.equal(a.remoteIp, '200.1.2.3');
  assert.equal(a.cartao.numero, '4111111111111111');
  assert.equal(a.cartao.mes, '12');
  assert.equal(a.titular.cpfCnpj, '52998224725');

  const convite = chamadas.convite[0];
  assert.equal(convite.extras.assinaturaTeste.subscriptionId, 'sub_1');
  assert.equal(convite.extras.assinaturaTeste.cartaoFinal, '1111');
  assert.equal(convite.extras.assinaturaTeste.cartaoBandeira, 'VISA');
  // Nada do cartao pode ir para o convite.
  const serializado = JSON.stringify(convite);
  assert.equal(serializado.includes('4111111111111111'), false);
  assert.equal(serializado.includes('cvv'), false);
});

test('plano anual cobra o valor anual', async () => {
  const { deps, chamadas } = fakes();
  await iniciarContratacao(dadosValidos({ plano: 'ESCRITORIO', ciclo: 'ANUAL' }), { ip: '1.1.1.1' }, deps);
  assert.equal(chamadas.assinatura[0].value, 1823.88);
  assert.equal(chamadas.assinatura[0].cycle, 'YEARLY');
});

test('cartao recusado: mensagem clara, nada cobrado, cliente removido e nenhum convite criado', async () => {
  const recusa = Object.assign(new Error('ASAAS_ERRO'), { status: 400, details: ['Transação não autorizada. Verifique os dados do cartão de crédito informado.'] });
  const { deps, chamadas } = fakes({ falhaAsaas: recusa });
  await assert.rejects(
    () => iniciarContratacao(dadosValidos(), { ip: '1.1.1.1' }, deps),
    (erro) => erro.message === 'VALIDACAO_CONTRATACAO' && /Nada foi cobrado/.test(erro.details[0])
  );
  assert.equal(chamadas.convite.length, 0);
  assert.deepEqual(chamadas.removido, ['cus_1']);
});

test('numero de cartao com erro de digitacao nem chega ao Asaas', async () => {
  const { deps, chamadas } = fakes();
  const dados = dadosValidos();
  dados.cartao.numero = '4111 1111 1111 1112';
  await assert.rejects(() => iniciarContratacao(dados, { ip: '1.1.1.1' }, deps), /VALIDACAO_CONTRATACAO/);
  assert.equal(chamadas.cliente.length, 0);
});

test('exige ciencia da cobranca automatica, CPF valido, telefone, CEP e numero', async () => {
  const { deps } = fakes();
  for (const alteracao of [
    { aceiteCobranca: false },
    { cpfCnpj: '123' },
    { telefone: '123' },
    { cep: '123' },
    { numeroEndereco: '' }
  ]) {
    await assert.rejects(() => iniciarContratacao(dadosValidos(alteracao), { ip: '1.1.1.1' }, deps), /VALIDACAO_CONTRATACAO/);
  }
});

test('cartao vencido e rejeitado antes do Asaas', async () => {
  const { deps, chamadas } = fakes();
  const dados = dadosValidos();
  dados.cartao.ano = '2024';
  await assert.rejects(() => iniciarContratacao(dados, { ip: '1.1.1.1' }, deps), /VALIDACAO_CONTRATACAO/);
  assert.equal(chamadas.cliente.length, 0);
});

test('e-mail que ja tem conta: resposta igual, sem validar cartao nem criar assinatura', async () => {
  const { deps, chamadas } = fakes({ emailLivre: false });
  const r = await iniciarContratacao(dadosValidos(), { ip: '1.1.1.1' }, deps);
  assert.match(r.mensagem, /Enviamos um e-mail/);
  assert.equal(chamadas.cliente.length, 0);
  assert.equal(chamadas.assinatura.length, 0);
});

test('se o convite falhar depois do cartao validado, a assinatura e cancelada', async () => {
  const { deps, chamadas } = fakes({ falhaConvite: 'FALHA_QUALQUER' });
  await assert.rejects(() => iniciarContratacao(dadosValidos(), { ip: '1.1.1.1' }, deps), /FALHA_QUALQUER/);
  assert.deepEqual(chamadas.cancelada, ['sub_1']);
});

test('robo (campo-isca) nao chama ninguem', async () => {
  const { deps, chamadas } = fakes();
  await iniciarContratacao(dadosValidos({ site: 'http://spam' }), { ip: '1.1.1.1' }, deps);
  assert.equal(chamadas.cliente.length, 0);
  assert.equal(chamadas.convite.length, 0);
});

test('sem cartao exigido (ambiente sem Asaas) o cadastro segue como antes', async () => {
  const { deps, chamadas } = fakes();
  deps.exigeCartao = () => false;
  const dados = dadosValidos();
  delete dados.cartao;
  await iniciarContratacao(dados, { ip: '1.1.1.1' }, deps);
  assert.equal(chamadas.assinatura.length, 0);
  assert.equal(chamadas.convite[0].extras.assinaturaTeste, undefined);
});
