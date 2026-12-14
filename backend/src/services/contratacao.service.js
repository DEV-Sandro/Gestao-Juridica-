const { z } = require('zod');
const conviteService = require('./convite.service');
const asaas = require('./asaas.client');
const { PLANOS, CICLOS, DIAS_TESTE_GRATIS, planosPublicos, planoContratavel, valorDoPlano } = require('../config/planos');
const { somenteDigitos, documentoValido, luhnValido, validadeCartao } = require('../utils/documento-br');
const { dataPrimeiraCobranca } = require('../utils/datas-teste');

const VERSAO_TERMOS = process.env.TERMOS_VERSAO || '2026-12';
// Com cartao, o link do e-mail vale menos que o teste: se a pessoa nunca ativar a conta, a assinatura e cancelada antes da 1a cobranca.
const EXPIRACAO_CONVITE_COM_CARTAO_MS = 5 * 24 * 60 * 60 * 1000;

// O cartao e exigido quando o Asaas esta configurado (ou em producao). TESTE_EXIGE_CARTAO=0 desliga de proposito.
function exigeCartao() {
  if (process.env.TESTE_EXIGE_CARTAO === '0') return false;
  return asaas.configurado() || process.env.NODE_ENV === 'production';
}

const schemaCartao = z.object({
  titular: z.string().trim().min(3, 'Informe o nome impresso no cartão.').max(80),
  numero: z.string().refine(luhnValido, 'O número do cartão parece incorreto. Confira os dígitos.'),
  mes: z.union([z.string(), z.number()]),
  ano: z.union([z.string(), z.number()]),
  cvv: z.string().regex(/^\d{3,4}$/, 'Informe o código de segurança (CVV) do cartão.')
});

const schemaBase = z.object({
  nomeResponsavel: z.string().trim().min(3, 'Informe o nome do responsável.').max(120),
  nomeEscritorio: z.string().trim().min(2, 'Informe o nome do escritório.').max(120),
  email: z.string().trim().email('Informe um e-mail válido.').max(200),
  plano: z.string().trim().optional(),
  ciclo: z.string().trim().optional(),
  aceiteTermos: z.literal(true, { message: 'É preciso aceitar os Termos de Serviço e a Política de Privacidade.' }),
  aceiteCobranca: z.boolean().optional(),
  cpfCnpj: z.string().optional(),
  telefone: z.string().optional(),
  cep: z.string().optional(),
  numeroEndereco: z.string().trim().max(10).optional(),
  cartao: schemaCartao.optional(),
  // Campo-isca: pessoas nao veem; robos preenchem.
  site: z.string().optional()
});

const RESPOSTA_PADRAO = {
  mensagem: 'Pronto! Enviamos um e-mail para você criar sua senha e começar o teste grátis.'
};

function falhaValidacao(mensagens) {
  const erro = new Error('VALIDACAO_CONTRATACAO');
  erro.details = Array.isArray(mensagens) ? mensagens : [mensagens];
  return erro;
}

function bandeiraDe(resposta) {
  return resposta?.creditCard?.creditCardBrand || null;
}

function finalDe(resposta) {
  const final = somenteDigitos(resposta?.creditCard?.creditCardNumber || '');
  return final ? final.slice(-4) : null;
}

// Erros do Asaas viram mensagens amigaveis. O cartao nunca aparece na mensagem.
function traduzirErroAsaas(erro) {
  if (erro.message === 'ASAAS_FALHA') return erro;
  if (erro.message === 'ASAAS_ERRO' && erro.status >= 400 && erro.status < 500) {
    const detalhe = (erro.details || [])[0] || '';
    if (/cart[ãa]o|cr[ée]dito|autoriz|transa[çc][ãa]o|ccv|validade|bandeira/i.test(detalhe)) {
      return falhaValidacao(
        'Não conseguimos validar este cartão. Confira número, validade e código de segurança, ou tente outro cartão. Nada foi cobrado.'
      );
    }
    if (/cpf|cnpj/i.test(detalhe)) return falhaValidacao('O CPF ou CNPJ informado não foi aceito. Confira os números.');
    if (/postal|cep|endere/i.test(detalhe)) return falhaValidacao('O CEP ou o número do endereço não foi aceito. Confira os dados.');
    if (/phone|telefone|celular/i.test(detalhe)) return falhaValidacao('O telefone informado não foi aceito. Use DDD + número.');
    return falhaValidacao('Não foi possível validar os dados de pagamento. Confira as informações e tente novamente. Nada foi cobrado.');
  }
  return erro;
}

async function assinaturaJaCriada(customerId, deps) {
  // Apos um timeout nao sabemos se o Asaas chegou a criar a assinatura. Perguntamos antes de repetir (evita cobranca dobrada).
  try {
    const lista = await deps.asaas.listarAssinaturasDoCliente(customerId);
    return lista?.data?.find((item) => item && !item.deleted) || null;
  } catch {
    return null;
  }
}

async function iniciarContratacao(payload, contexto = {}, deps = {}) {
  const d = {
    asaas: deps.asaas || asaas,
    convites: deps.convites || conviteService,
    exigeCartao: deps.exigeCartao || exigeCartao,
    agora: deps.agora || (() => new Date())
  };

  const parse = schemaBase.safeParse(payload || {});
  if (!parse.success) throw falhaValidacao(parse.error.issues.map((issue) => issue.message));
  const dados = parse.data;

  // Robo: finge sucesso e nao faz nada.
  if (dados.site) return RESPOSTA_PADRAO;

  const plano = planoContratavel(dados.plano) || PLANOS.ESCRITORIO;
  const comCartao = d.exigeCartao();

  const extras = { aceiteTermos: { versao: VERSAO_TERMOS, em: d.agora().toISOString() } };
  let assinaturaCriada = null;
  let customerId = null;

  if (comCartao) {
    const ciclo = CICLOS.includes(String(dados.ciclo || '').toUpperCase()) ? String(dados.ciclo).toUpperCase() : 'MENSAL';
    const erros = [];
    const documento = somenteDigitos(dados.cpfCnpj);
    const telefone = somenteDigitos(dados.telefone);
    const cep = somenteDigitos(dados.cep);
    if (!documentoValido(documento)) erros.push('Informe um CPF ou CNPJ válido do titular do cartão.');
    if (![10, 11].includes(telefone.length)) erros.push('Informe um telefone com DDD.');
    if (cep.length !== 8) erros.push('Informe o CEP do titular do cartão (8 números).');
    if (!dados.numeroEndereco) erros.push('Informe o número do endereço do titular do cartão.');
    if (!dados.cartao) erros.push('Informe os dados do cartão para validar o teste grátis.');
    if (dados.aceiteCobranca !== true) erros.push('Confirme que está ciente da cobrança automática após o teste.');
    if (erros.length) throw falhaValidacao(erros);

    const validade = validadeCartao(dados.cartao.mes, dados.cartao.ano, d.agora());
    if (!validade) throw falhaValidacao('A validade do cartão está incorreta ou vencida.');

    // Quem ja tem conta nao e cobrado nem validado: mesma resposta, nenhuma chamada ao Asaas.
    if (!(await d.convites.emailDisponivel(dados.email))) return RESPOSTA_PADRAO;

    const primeiraCobranca = dataPrimeiraCobranca(DIAS_TESTE_GRATIS, d.agora());
    const valor = valorDoPlano(plano.id, ciclo);

    try {
      const cliente = await d.asaas.criarCliente({
        name: dados.nomeResponsavel,
        email: dados.email.toLowerCase(),
        cpfCnpj: documento,
        mobilePhone: telefone,
        postalCode: cep,
        addressNumber: dados.numeroEndereco
      });
      customerId = cliente.id;

      try {
        assinaturaCriada = await d.asaas.criarAssinaturaComCartao({
          customer: customerId,
          value: valor,
          nextDueDate: primeiraCobranca,
          cycle: ciclo === 'ANUAL' ? 'YEARLY' : 'MONTHLY',
          description: `JustaPro ${plano.nome} (${ciclo === 'ANUAL' ? 'anual' : 'mensal'}) - após ${DIAS_TESTE_GRATIS} dias de teste`,
          cartao: { ...dados.cartao, numero: somenteDigitos(dados.cartao.numero), mes: validade.mes, ano: validade.ano },
          titular: {
            nome: dados.cartao.titular,
            email: dados.email.toLowerCase(),
            cpfCnpj: documento,
            cep,
            numero: dados.numeroEndereco,
            telefone
          },
          remoteIp: contexto.ip
        });
      } catch (erro) {
        if (erro.message === 'ASAAS_FALHA') {
          // Timeout/rede: confere se a assinatura foi criada mesmo assim antes de desistir.
          assinaturaCriada = await assinaturaJaCriada(customerId, d);
          if (!assinaturaCriada) throw erro;
        } else {
          throw erro;
        }
      }
    } catch (erro) {
      if (customerId && !assinaturaCriada) {
        d.asaas.removerCliente(customerId).catch(() => undefined);
      }
      throw traduzirErroAsaas(erro);
    }

    extras.assinaturaTeste = {
      customerId,
      subscriptionId: assinaturaCriada.id,
      ciclo,
      valor,
      primeiraCobranca,
      cartaoBandeira: bandeiraDe(assinaturaCriada),
      cartaoFinal: finalDe(assinaturaCriada)
    };
  }

  try {
    await d.convites.convidarNovoEscritorio({
      email: dados.email,
      nomeResponsavel: dados.nomeResponsavel,
      nomeEscritorio: dados.nomeEscritorio,
      planoInteresse: plano.id,
      extras,
      ...(comCartao ? { expiracaoMs: EXPIRACAO_CONVITE_COM_CARTAO_MS } : {})
    });
  } catch (erro) {
    // Convite nao saiu: desfaz a assinatura para ninguem ser cobrado por uma conta que nao existe.
    if (assinaturaCriada) {
      await d.asaas.cancelarAssinatura(assinaturaCriada.id).catch(() => undefined);
      if (customerId) d.asaas.removerCliente(customerId).catch(() => undefined);
    }
    // E-mail ja cadastrado: resposta identica, para nao revelar quem ja e cliente.
    if (erro.message !== 'EMAIL_JA_EXISTE') throw erro;
  }
  return RESPOSTA_PADRAO;
}

function catalogoPublico() {
  return { diasTeste: DIAS_TESTE_GRATIS, planos: planosPublicos(), exigeCartao: exigeCartao() };
}

module.exports = { iniciarContratacao, catalogoPublico, exigeCartao, VERSAO_TERMOS };
