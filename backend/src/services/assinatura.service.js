const escritorioRepository = require('../repositories/escritorio.repository');
const usuarioRepository = require('../repositories/usuario.repository');
const conviteRepository = require('../repositories/convite.repository');
const asaas = require('./asaas.client');
const auditoriaService = require('./auditoria.service');
const {
  PLANOS,
  CICLOS,
  DIAS_TOLERANCIA_INADIMPLENCIA,
  planoContratavel,
  valorDoPlano
} = require('../config/planos');

const STATUS = {
  TRIAL: 'TRIAL',
  ATIVO: 'ATIVO',
  INADIMPLENTE: 'INADIMPLENTE',
  SUSPENSO: 'SUSPENSO',
  CANCELADO: 'CANCELADO'
};

const CACHE_TTL_MS = 30 * 1000;
const cache = new Map();

function dataISOSaoPaulo(data = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(data);
}

function somarDias(data, dias) {
  return new Date(data.getTime() + dias * 24 * 60 * 60 * 1000);
}

async function obterEscritorio(escritorioId) {
  if (!escritorioId) return null;
  const agora = Date.now();
  const emCache = cache.get(escritorioId);
  if (emCache && emCache.expira > agora) return emCache.valor;
  const valor = await escritorioRepository.buscarPorId(escritorioId);
  cache.set(escritorioId, { valor, expira: agora + CACHE_TTL_MS });
  return valor;
}

function invalidarCache(escritorioId) {
  if (escritorioId) cache.delete(escritorioId);
  else cache.clear();
}

// Decide se o escritorio pode usar o sistema agora. Funcao pura (facil de testar).
function calcularAcesso(escritorio, agora = new Date()) {
  // Escritorios criados antes do modelo de assinatura seguem liberados ate a migracao.
  if (!escritorio) {
    return { permitido: true, status: 'LEGADO', legado: true, motivo: null };
  }

  const momento = agora.getTime();
  const trialAte = escritorio.trialAte ? new Date(escritorio.trialAte).getTime() : null;
  const toleranciaAte = escritorio.toleranciaAte ? new Date(escritorio.toleranciaAte).getTime() : null;

  switch (escritorio.status) {
    case STATUS.ATIVO:
      return { permitido: true, status: STATUS.ATIVO, motivo: null };
    case STATUS.TRIAL:
      if (trialAte && trialAte >= momento) {
        const diasRestantes = Math.max(0, Math.ceil((trialAte - momento) / (24 * 60 * 60 * 1000)));
        return { permitido: true, status: STATUS.TRIAL, diasRestantes, motivo: null };
      }
      return { permitido: false, status: 'TRIAL_EXPIRADO', motivo: 'O teste grátis terminou. Escolha um plano para continuar.' };
    case STATUS.INADIMPLENTE:
      if (toleranciaAte && toleranciaAte >= momento) {
        return { permitido: true, status: STATUS.INADIMPLENTE, avisoPagamento: true, motivo: null };
      }
      return { permitido: false, status: STATUS.INADIMPLENTE, motivo: 'Há uma cobrança em atraso. Regularize para voltar a usar o sistema.' };
    case STATUS.SUSPENSO:
      return { permitido: false, status: STATUS.SUSPENSO, motivo: 'O acesso deste escritório está suspenso. Entre em contato com o suporte.' };
    case STATUS.CANCELADO:
      return { permitido: false, status: STATUS.CANCELADO, motivo: 'A assinatura deste escritório foi cancelada.' };
    default:
      return { permitido: false, status: escritorio.status || 'DESCONHECIDO', motivo: 'O acesso deste escritório não está liberado.' };
  }
}

function limiteDoEscritorio(escritorio) {
  if (!escritorio) return null; // legado: sem limite
  if (Number.isInteger(escritorio.limiteUsuarios) && escritorio.limiteUsuarios > 0) return escritorio.limiteUsuarios;
  return PLANOS[escritorio.plano]?.limiteUsuarios ?? 1;
}

// Vagas ocupadas = usuarios ativos que nao sao cliente final + convites pendentes de equipe.
async function contarVagasUsadas(escritorioId) {
  const usuarios = await usuarioRepository.listarPorEscritorio(escritorioId);
  const ativos = usuarios.filter((usuario) => usuario.ativo !== false && usuario.role !== 'CLIENT').length;
  const convites = await conviteRepository.listarPendentesPorEscritorio(escritorioId);
  const agora = Date.now();
  const pendentes = convites.filter(
    (convite) => convite.role !== 'CLIENT' && new Date(convite.expiresAt).getTime() >= agora
  ).length;
  return { ativos, pendentes, total: ativos + pendentes };
}

async function exigirVagaParaEquipe(escritorioId) {
  const escritorio = await escritorioRepository.buscarPorId(escritorioId);
  const limite = limiteDoEscritorio(escritorio);
  if (limite == null) return;
  const { total } = await contarVagasUsadas(escritorioId);
  if (total >= limite) {
    const erro = new Error('LIMITE_USUARIOS');
    erro.limite = limite;
    throw erro;
  }
}

// So o que a tela precisa mostrar: nunca ids do Asaas nem dados do cartao alem da bandeira e dos 4 ultimos digitos.
function resumirCobrancaAutomatica(escritorio) {
  const c = escritorio?.cobrancaAutomatica;
  if (!c) return null;
  return {
    ativa: c.ativa === true,
    plano: c.plano || null,
    planoNome: PLANOS[c.plano]?.nome || null,
    ciclo: c.ciclo || null,
    valor: c.valor ?? null,
    primeiraCobranca: c.primeiraCobranca || null,
    cartaoBandeira: c.cartaoBandeira || null,
    cartaoFinal: c.cartaoFinal || null,
    ultimaFalha: c.ultimaFalhaEm ? { em: c.ultimaFalhaEm } : null
  };
}

async function resumoDaConta(escritorioId) {
  const escritorio = await obterEscritorio(escritorioId);
  const acesso = calcularAcesso(escritorio);
  const vagas = await contarVagasUsadas(escritorioId);
  const plano = escritorio?.plano ? PLANOS[escritorio.plano] : null;
  return {
    id: escritorioId,
    nome: escritorio?.nome || null,
    status: acesso.status,
    permitido: acesso.permitido,
    motivo: acesso.motivo,
    diasRestantesTeste: acesso.diasRestantes ?? null,
    avisoPagamento: Boolean(acesso.avisoPagamento),
    trialAte: escritorio?.trialAte || null,
    plano: escritorio?.plano || null,
    planoNome: plano?.nome || null,
    ciclo: escritorio?.ciclo || null,
    limiteUsuarios: limiteDoEscritorio(escritorio),
    vagasUsadas: vagas.total,
    cobrancaConfigurada: asaas.configurado(),
    assinaturaPendente: escritorio?.assinaturaPendente || null,
    cobrancaAutomatica: resumirCobrancaAutomatica(escritorio)
  };
}

function somenteDigitos(valor) {
  return String(valor || '').replace(/\D/g, '');
}

const FORMAS = new Set(['UNDEFINED', 'PIX', 'BOLETO', 'CREDIT_CARD']);

async function iniciarAssinatura(adminUser, dados) {
  const plano = planoContratavel(dados.plano);
  const ciclo = String(dados.ciclo || '').toUpperCase();
  const forma = String(dados.formaPagamento || 'UNDEFINED').toUpperCase();
  const documento = somenteDigitos(dados.cpfCnpj);

  if (!plano || !CICLOS.includes(ciclo) || !FORMAS.has(forma) || ![11, 14].includes(documento.length)) {
    const erro = new Error('VALIDACAO_ASSINATURA');
    erro.details = ['Escolha o plano, o ciclo e informe um CPF ou CNPJ válido.'];
    throw erro;
  }

  if (!asaas.configurado()) throw new Error('ASAAS_NAO_CONFIGURADO');

  const escritorio = await escritorioRepository.buscarPorId(adminUser.escritorioId);
  if (!escritorio) throw new Error('ESCRITORIO_NAO_ENCONTRADO');
  if (escritorio.status === STATUS.ATIVO && escritorio.asaas?.subscriptionId) {
    throw new Error('ASSINATURA_JA_ATIVA');
  }
  // Teste com cartao ja agendou a cobranca: criar outra assinatura cobraria duas vezes.
  const acessoAtual = calcularAcesso(escritorio);
  if (escritorio.cobrancaAutomatica?.ativa === true && acessoAtual.status === STATUS.TRIAL) {
    throw new Error('ASSINATURA_JA_AGENDADA');
  }

  const vagas = await contarVagasUsadas(adminUser.escritorioId);
  if (vagas.ativos > plano.limiteUsuarios) {
    const erro = new Error('VALIDACAO_ASSINATURA');
    erro.details = [`O plano ${plano.nome} permite ${plano.limiteUsuarios} usuário(s) e o escritório já tem ${vagas.ativos}.`];
    throw erro;
  }

  let customerId = escritorio.asaas?.customerId || null;
  if (!customerId) {
    const cliente = await asaas.criarCliente({
      name: dados.nome || escritorio.nome,
      email: escritorio.emailResponsavel || adminUser.email,
      cpfCnpj: documento,
      externalReference: adminUser.escritorioId
    });
    customerId = cliente.id;
  }

  // Assinatura anterior sem uso (teste que acabou, cartao recusado): cancela para nao cobrar em duplicidade.
  const assinaturaAnterior = escritorio.asaas?.subscriptionId;
  if (assinaturaAnterior) {
    await asaas.cancelarAssinatura(assinaturaAnterior).catch(() => undefined);
  }

  const assinatura = await asaas.criarAssinatura({
    customer: customerId,
    billingType: forma,
    value: valorDoPlano(plano.id, ciclo),
    nextDueDate: dataISOSaoPaulo(),
    cycle: ciclo === 'ANUAL' ? 'YEARLY' : 'MONTHLY',
    description: `JustaPro ${plano.nome} (${ciclo === 'ANUAL' ? 'anual' : 'mensal'})`,
    externalReference: adminUser.escritorioId
  });

  let invoiceUrl = null;
  try {
    const cobrancas = await asaas.listarCobrancasDaAssinatura(assinatura.id);
    invoiceUrl = cobrancas?.data?.[0]?.invoiceUrl || null;
  } catch {
    invoiceUrl = null; // a cobranca tambem chega por e-mail do Asaas
  }

  await escritorioRepository.atualizar(adminUser.escritorioId, {
    asaas: { customerId, subscriptionId: assinatura.id },
    assinaturaPendente: { plano: plano.id, ciclo, criadoEm: new Date().toISOString(), invoiceUrl },
    cobrancaAutomatica: null,
    documento,
    atualizadoEm: new Date().toISOString()
  });
  invalidarCache(adminUser.escritorioId);

  await auditoriaService.registrarEvento({
    acao: 'INICIAR_ASSINATURA',
    entidade: 'ESCRITORIO',
    entidadeId: adminUser.escritorioId,
    usuario: adminUser,
    detalhes: { plano: plano.id, ciclo }
  });

  return { invoiceUrl, plano: plano.id, ciclo };
}

// O cliente desiste antes da primeira cobranca: cancela a assinatura no Asaas e mantem o teste ate o fim.
async function cancelarCobrancaAutomatica(adminUser) {
  const escritorio = await escritorioRepository.buscarPorId(adminUser.escritorioId);
  if (!escritorio) throw new Error('ESCRITORIO_NAO_ENCONTRADO');
  const subscriptionId = escritorio.asaas?.subscriptionId;
  if (!escritorio.cobrancaAutomatica?.ativa || !subscriptionId) {
    throw new Error('COBRANCA_AUTOMATICA_INEXISTENTE');
  }

  try {
    await asaas.cancelarAssinatura(subscriptionId);
  } catch (erro) {
    // 404: ja nao existe no Asaas, o resultado desejado esta alcancado.
    if (!(erro.message === 'ASAAS_ERRO' && erro.status === 404)) throw erro;
  }

  await escritorioRepository.atualizar(adminUser.escritorioId, {
    cobrancaAutomatica: { ...escritorio.cobrancaAutomatica, ativa: false, canceladaEm: new Date().toISOString() },
    assinaturaPendente: null,
    atualizadoEm: new Date().toISOString()
  });
  invalidarCache(adminUser.escritorioId);

  await auditoriaService.registrarEvento({
    acao: 'CANCELAR_COBRANCA_AUTOMATICA',
    entidade: 'ESCRITORIO',
    entidadeId: adminUser.escritorioId,
    usuario: adminUser,
    detalhes: { status: escritorio.status }
  });

  return { cancelada: true, trialAte: escritorio.trialAte || null };
}

// Webhook do Asaas. Idempotente: cada evento (id) so e aplicado uma vez.
async function processarWebhookAsaas(evento, registrarEventoProcessado) {
  const tipo = evento?.event;
  const pagamento = evento?.payment || null;
  const assinaturaId = pagamento?.subscription || evento?.subscription?.id || null;
  const referencia = pagamento?.externalReference || evento?.subscription?.externalReference || null;

  let escritorio = await escritorioRepository.buscarPorAssinaturaAsaas(assinaturaId);
  if (!escritorio && referencia) escritorio = await escritorioRepository.buscarPorId(referencia);
  if (!escritorio) return { aplicado: false, motivo: 'ESCRITORIO_NAO_ENCONTRADO' };

  if (registrarEventoProcessado && evento.id) {
    const novo = await registrarEventoProcessado(evento.id);
    if (!novo) return { aplicado: false, motivo: 'DUPLICADO' };
  }

  const agora = new Date();
  const atualizacao = { atualizadoEm: agora.toISOString() };

  switch (tipo) {
    case 'PAYMENT_CONFIRMED':
    case 'PAYMENT_RECEIVED': {
      const pendente = escritorio.assinaturaPendente;
      atualizacao.status = STATUS.ATIVO;
      atualizacao.toleranciaAte = null;
      atualizacao.ultimoPagamentoEm = agora.toISOString();
      if (pendente?.plano) {
        atualizacao.plano = pendente.plano;
        atualizacao.ciclo = pendente.ciclo;
        atualizacao.limiteUsuarios = PLANOS[pendente.plano]?.limiteUsuarios || escritorio.limiteUsuarios;
        atualizacao.assinaturaPendente = null;
      }
      break;
    }
    case 'PAYMENT_OVERDUE':
      if (escritorio.status === STATUS.ATIVO) {
        atualizacao.status = STATUS.INADIMPLENTE;
        atualizacao.toleranciaAte = somarDias(agora, DIAS_TOLERANCIA_INADIMPLENCIA).toISOString();
      }
      break;
    case 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED':
      // Cartao recusado na cobranca: ativo vira inadimplente (com tolerancia); no fim do teste o acesso simplesmente nao e liberado.
      if (escritorio.status === STATUS.ATIVO) {
        atualizacao.status = STATUS.INADIMPLENTE;
        atualizacao.toleranciaAte = somarDias(agora, DIAS_TOLERANCIA_INADIMPLENCIA).toISOString();
      }
      if (escritorio.cobrancaAutomatica) {
        atualizacao.cobrancaAutomatica = { ...escritorio.cobrancaAutomatica, ultimaFalhaEm: agora.toISOString() };
      }
      break;
    case 'SUBSCRIPTION_DELETED':
    case 'SUBSCRIPTION_INACTIVATED':
      // Cancelamento feito pelo proprio cliente durante o teste nao tira o acesso ate o fim dele.
      if (escritorio.status === STATUS.TRIAL && escritorio.cobrancaAutomatica?.ativa === false) break;
      atualizacao.status = STATUS.CANCELADO;
      break;
    case 'PAYMENT_CHARGEBACK_REQUESTED':
      atualizacao.status = STATUS.SUSPENSO;
      break;
    default:
      return { aplicado: false, motivo: 'EVENTO_IGNORADO' };
  }

  await escritorioRepository.atualizar(escritorio.id, atualizacao);
  invalidarCache(escritorio.id);
  await auditoriaService.registrarEvento({
    acao: `ASAAS_${tipo}`,
    entidade: 'ESCRITORIO',
    entidadeId: escritorio.id,
    usuario: null,
    detalhes: { pagamentoId: pagamento?.id || null, novoStatus: atualizacao.status || null }
  });

  return { aplicado: true, escritorioId: escritorio.id };
}

module.exports = {
  STATUS,
  calcularAcesso,
  limiteDoEscritorio,
  obterEscritorio,
  invalidarCache,
  contarVagasUsadas,
  exigirVagaParaEquipe,
  resumoDaConta,
  iniciarAssinatura,
  cancelarCobrancaAutomatica,
  resumirCobrancaAutomatica,
  processarWebhookAsaas,
  dataISOSaoPaulo,
  somarDias
};
