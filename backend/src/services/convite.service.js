const crypto = require('crypto');
const { z } = require('zod');
const { admin } = require('../config/firebase');
const conviteRepository = require('../repositories/convite.repository');
const usuarioRepository = require('../repositories/usuario.repository');
const clienteRepository = require('../repositories/cliente.repository');
const escritorioRepository = require('../repositories/escritorio.repository');
const { escritorioDoUsuario, exigirMesmoEscritorio } = require('./escritorio.service');
const { exigirVagaParaEquipe, obterEscritorio, somarDias } = require('./assinatura.service');
const emailService = require('./email.service');
const templates = require('../emails/templates');
const { PLANOS, DIAS_TESTE_GRATIS } = require('../config/planos');
const { fimDoTeste } = require('../utils/datas-teste');

const ROLES_VALIDOS = ['ADMIN', 'ADVOGADO', 'CLIENT'];
const TIPO_CONVITE = {
  EQUIPE: 'EQUIPE',
  PORTAL_CLIENTE: 'PORTAL_CLIENTE',
  NOVO_ESCRITORIO: 'NOVO_ESCRITORIO'
};
const STATUS_CONVITE = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REVOKED: 'REVOKED',
  EXPIRED: 'EXPIRED'
};
const EXPIRACAO_PADRAO_MS = 7 * 24 * 60 * 60 * 1000;

const schemaConvite = z.object({
  email: z.string().trim().email('Informe um e-mail valido.'),
  displayName: z.string().trim().min(2, 'Informe o nome do membro.').max(120),
  role: z.string().trim().optional(),
  cargo: z.string().trim().max(80).optional().nullable(),
  oab: z.string().trim().max(40).optional().nullable()
});

const schemaAceite = z.object({
  token: z.string().trim().min(20, 'Convite invalido.'),
  password: z
    .string()
    .min(8, 'A senha deve ter pelo menos 8 caracteres.')
    .regex(/[A-Z]/, 'A senha deve ter uma letra maiuscula.')
    .regex(/[a-z]/, 'A senha deve ter uma letra minuscula.')
    .regex(/\d/, 'A senha deve ter um numero.')
    .regex(/[^A-Za-z0-9]/, 'A senha deve ter um caractere especial.'),
  displayName: z.string().trim().min(2, 'Informe seu nome.').max(120),
  telefone: z.string().trim().max(32).optional().nullable(),
  cargo: z.string().trim().max(80).optional().nullable(),
  oab: z.string().trim().max(40).optional().nullable()
});

function normalizarEmail(email) {
  return email.trim().toLowerCase();
}

function gerarTokenSeguro() {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, tokenHash };
}

function calcularStatusConvite(convite) {
  if (!convite) {
    return 'INVALID';
  }

  if (convite.status === STATUS_CONVITE.ACCEPTED) {
    return STATUS_CONVITE.ACCEPTED;
  }

  if (convite.status === STATUS_CONVITE.REVOKED) {
    return STATUS_CONVITE.REVOKED;
  }

  if (new Date(convite.expiresAt).getTime() < Date.now()) {
    return STATUS_CONVITE.EXPIRED;
  }

  return STATUS_CONVITE.PENDING;
}

function montarResumoConvite(convite, nomeEscritorio = null) {
  const status = calcularStatusConvite(convite);
  return {
    status,
    tipo: convite.tipo || TIPO_CONVITE.EQUIPE,
    nomeEscritorio: convite.nomeEscritorio || nomeEscritorio || null,
    email: convite.email,
    displayName: convite.displayName,
    role: convite.role,
    cargo: convite.cargo || null,
    oab: convite.oab || null,
    expiresAt: convite.expiresAt,
    canAccept: status === STATUS_CONVITE.PENDING
  };
}

async function marcarConvitesAntigosComoRevogados(email) {
  const existentes = await conviteRepository.listarPorEmail(email);
  const atualizacoes = existentes
    .filter((convite) => calcularStatusConvite(convite) === STATUS_CONVITE.PENDING)
    .map((convite) =>
      conviteRepository.atualizar(convite.id, {
        status: STATUS_CONVITE.REVOKED,
        atualizadoEm: new Date().toISOString()
      })
    );

  if (atualizacoes.length > 0) {
    await Promise.all(atualizacoes);
  }
}

async function garantirEmailLivre(email, escritorioId) {
  try {
    const usuarioExistente = await admin.auth().getUserByEmail(email);
    if (usuarioExistente && !usuarioExistente.disabled) {
      throw new Error('EMAIL_JA_EXISTE');
    }
    if (usuarioExistente && escritorioId &&
        (await escritorioDoUsuario(usuarioExistente.uid)) !== escritorioId) {
      throw new Error('EMAIL_JA_EXISTE');
    }
  } catch (err) {
    if (err.message === 'EMAIL_JA_EXISTE') {
      throw err;
    }

    if (err.code !== 'auth/user-not-found') {
      throw err;
    }
  }
}

// Verificacao antecipada: a compra com cartao nao deve cobrar/validar nada de quem ja tem conta.
async function emailDisponivel(email) {
  try {
    await garantirEmailLivre(normalizarEmail(email), null);
    return true;
  } catch (erro) {
    if (erro.message === 'EMAIL_JA_EXISTE') return false;
    throw erro;
  }
}

// Cria o convite, grava so o hash do token e dispara o e-mail com a identidade do JustaPro.
async function criarConviteEEnviar({
  email,
  displayName,
  role,
  cargo = null,
  oab = null,
  escritorioId = null,
  convidadoPor = null,
  convidadoPorNome = null,
  tipo = TIPO_CONVITE.EQUIPE,
  nomeEscritorio = null,
  clienteId = null,
  planoInteresse = null,
  extras = {},
  expiracaoMs = EXPIRACAO_PADRAO_MS
}) {
  await marcarConvitesAntigosComoRevogados(email);

  const { token, tokenHash } = gerarTokenSeguro();
  const agora = new Date();
  const expiresAt = new Date(agora.getTime() + expiracaoMs).toISOString();
  const baseUrl = emailService.urlBase();
  const link = `${baseUrl}/convite/aceitar?token=${token}`;

  const documento = {
    ...extras,
    email,
    displayName,
    role,
    tipo,
    cargo,
    oab,
    status: STATUS_CONVITE.PENDING,
    criadoEm: agora.toISOString(),
    atualizadoEm: agora.toISOString(),
    expiresAt,
    convidadoPor
  };
  if (escritorioId) documento.escritorioId = escritorioId;
  if (nomeEscritorio) documento.nomeEscritorio = nomeEscritorio;
  if (clienteId) documento.clienteId = clienteId;
  if (planoInteresse) documento.planoInteresse = planoInteresse;

  await conviteRepository.criar(tokenHash, documento);

  let modelo;
  if (tipo === TIPO_CONVITE.NOVO_ESCRITORIO) {
    modelo = templates.boasVindasNovoEscritorio({
      baseUrl,
      nomeResponsavel: displayName,
      nomeEscritorio: nomeEscritorio || 'seu escritório',
      link,
      diasTeste: DIAS_TESTE_GRATIS,
      comCartao: Boolean(extras?.assinaturaTeste)
    });
  } else if (tipo === TIPO_CONVITE.PORTAL_CLIENTE) {
    modelo = templates.conviteClientePortal({ baseUrl, nomeCliente: displayName, nomeEscritorio, link });
  } else {
    modelo = templates.conviteEquipe({
      baseUrl,
      nomeConvidado: displayName,
      nomeEscritorio,
      convidadoPor: convidadoPorNome,
      link,
      papel: role
    });
  }

  const envio = await emailService.enviar({ para: email, assunto: modelo.assunto, html: modelo.html, texto: modelo.texto });

  // Somente para teste local (LOG_LINK_CONVITE=1): sem provedor de e-mail, mostra o link no terminal.
  if (!envio.enviado && process.env.LOG_LINK_CONVITE === '1') {
    console.warn(`[convite] Link para ${email}: ${link}`);
  }

  return { email, expiresAt, emailEnviado: envio.enviado, link };
}

async function nomeDoEscritorio(escritorioId) {
  const escritorio = await obterEscritorio(escritorioId);
  return escritorio?.nome || null;
}

function montarRespostaConvite(resultado) {
  const resposta = {
    mensagem: resultado.emailEnviado
      ? 'Convite enviado por e-mail.'
      : 'Convite criado, mas o e-mail não pôde ser enviado. Copie o link abaixo e envie manualmente.',
    email: resultado.email,
    emailEnviado: resultado.emailEnviado,
    expiresAt: resultado.expiresAt
  };
  // O link so volta para o administrador quando o e-mail nao saiu.
  if (!resultado.emailEnviado) resposta.acceptUrl = resultado.link;
  return resposta;
}

async function convidarMembro(adminUser, payload) {
  const validado = schemaConvite.safeParse(payload);
  if (!validado.success) {
    const erro = new Error('VALIDACAO_CONVITE');
    erro.details = validado.error.issues.map((issue) => issue.message);
    throw erro;
  }

  const email = normalizarEmail(validado.data.email);
  // Cliente final entra pelo portal (convidarClientePortal), nao por aqui.
  const role = ['ADMIN', 'ADVOGADO'].includes(validado.data.role || '') ? validado.data.role : 'ADVOGADO';

  await garantirEmailLivre(email, adminUser.escritorioId);
  await exigirVagaParaEquipe(adminUser.escritorioId);

  const resultado = await criarConviteEEnviar({
    email,
    displayName: validado.data.displayName.trim(),
    role,
    cargo: validado.data.cargo?.trim() || null,
    oab: validado.data.oab?.trim() || null,
    escritorioId: adminUser.escritorioId,
    convidadoPor: adminUser.uid,
    convidadoPorNome: adminUser.displayName,
    tipo: TIPO_CONVITE.EQUIPE,
    nomeEscritorio: await nomeDoEscritorio(adminUser.escritorioId)
  });

  return montarRespostaConvite(resultado);
}

async function convidarClientePortal(adminUser, clienteId) {
  const cliente = await clienteRepository.buscarPorId(clienteId);
  if (!cliente || cliente.ativo === false) throw new Error('CLIENTE_NAO_ENCONTRADO');
  await exigirMesmoEscritorio(cliente, adminUser);

  const email = cliente.email ? normalizarEmail(cliente.email) : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const erro = new Error('VALIDACAO_CONVITE');
    erro.details = ['Cadastre um e-mail válido para o cliente antes de liberar o portal.'];
    throw erro;
  }

  if (cliente.usuarioUid) {
    const jaTem = await usuarioRepository.buscarPorId(cliente.usuarioUid);
    if (jaTem && jaTem.ativo !== false) throw new Error('CLIENTE_JA_TEM_ACESSO');
  }

  await garantirEmailLivre(email, adminUser.escritorioId);

  const resultado = await criarConviteEEnviar({
    email,
    displayName: cliente.nome || 'Cliente',
    role: 'CLIENT',
    escritorioId: adminUser.escritorioId,
    convidadoPor: adminUser.uid,
    convidadoPorNome: adminUser.displayName,
    tipo: TIPO_CONVITE.PORTAL_CLIENTE,
    nomeEscritorio: await nomeDoEscritorio(adminUser.escritorioId),
    clienteId
  });

  return montarRespostaConvite(resultado);
}

// Usado pela compra publica e pelo painel da plataforma: convite do primeiro administrador.
async function convidarNovoEscritorio({ email, nomeResponsavel, nomeEscritorio, planoInteresse, convidadoPor = null, extras = {}, expiracaoMs }) {
  const emailNormalizado = normalizarEmail(email);
  await garantirEmailLivre(emailNormalizado, null);

  const plano = PLANOS[planoInteresse] && planoInteresse !== 'GRANDE' ? planoInteresse : 'ESCRITORIO';
  return criarConviteEEnviar({
    email: emailNormalizado,
    displayName: nomeResponsavel.trim(),
    role: 'ADMIN',
    convidadoPor,
    tipo: TIPO_CONVITE.NOVO_ESCRITORIO,
    nomeEscritorio: nomeEscritorio.trim(),
    planoInteresse: plano,
    extras,
    ...(expiracaoMs ? { expiracaoMs } : {})
  });
}

// Reenvio feito por quem administra a plataforma (ou o ADMIN do escritorio) com um novo token.
async function reenviarConvitePendente(conviteExistente, quemReenvia) {
  const resultado = await criarConviteEEnviar({
    email: conviteExistente.email,
    displayName: conviteExistente.displayName,
    role: conviteExistente.role,
    cargo: conviteExistente.cargo || null,
    oab: conviteExistente.oab || null,
    escritorioId: conviteExistente.escritorioId || null,
    convidadoPor: quemReenvia?.uid || conviteExistente.convidadoPor || null,
    convidadoPorNome: quemReenvia?.displayName || null,
    tipo: conviteExistente.tipo || TIPO_CONVITE.EQUIPE,
    nomeEscritorio: conviteExistente.nomeEscritorio || (await nomeDoEscritorio(conviteExistente.escritorioId)),
    clienteId: conviteExistente.clienteId || null,
    planoInteresse: conviteExistente.planoInteresse || null,
    // Preserva o vinculo com o cartao/assinatura do teste e o aceite dos termos.
    extras: {
      ...(conviteExistente.assinaturaTeste ? { assinaturaTeste: conviteExistente.assinaturaTeste } : {}),
      ...(conviteExistente.aceiteTermos ? { aceiteTermos: conviteExistente.aceiteTermos } : {})
    }
  });
  return montarRespostaConvite(resultado);
}

async function verificarConvitePorToken(token) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const convite = await conviteRepository.buscarPorTokenHash(tokenHash);

  if (!convite) {
    throw new Error('CONVITE_INVALIDO');
  }

  const status = calcularStatusConvite(convite);

  if (status === STATUS_CONVITE.EXPIRED && convite.status !== STATUS_CONVITE.EXPIRED) {
    await conviteRepository.atualizar(tokenHash, {
      status: STATUS_CONVITE.EXPIRED,
      atualizadoEm: new Date().toISOString()
    });
  }

  const nome = convite.nomeEscritorio ? null : await nomeDoEscritorio(convite.escritorioId);
  return montarResumoConvite({ ...convite, status }, nome);
}

async function aceitarConvite(payload) {
  const validado = schemaAceite.safeParse(payload);
  if (!validado.success) {
    const erro = new Error('VALIDACAO_CONVITE');
    erro.details = validado.error.issues.map((issue) => issue.message);
    throw erro;
  }

  const tokenHash = crypto.createHash('sha256').update(validado.data.token).digest('hex');
  const convite = await conviteRepository.buscarPorTokenHash(tokenHash);

  if (!convite) {
    throw new Error('CONVITE_INVALIDO');
  }

  const status = calcularStatusConvite(convite);
  if (status === STATUS_CONVITE.EXPIRED) {
    await conviteRepository.atualizar(tokenHash, {
      status: STATUS_CONVITE.EXPIRED,
      atualizadoEm: new Date().toISOString()
    });
    throw new Error('CONVITE_EXPIRADO');
  }

  if (status === STATUS_CONVITE.ACCEPTED) {
    throw new Error('CONVITE_JA_UTILIZADO');
  }

  if (status === STATUS_CONVITE.REVOKED) {
    throw new Error('CONVITE_INVALIDO');
  }

  const email = convite.email;
  const tipo = convite.tipo || TIPO_CONVITE.EQUIPE;
  const novoEscritorio = tipo === TIPO_CONVITE.NOVO_ESCRITORIO;
  let escritorioId = convite.escritorioId || null;
  if (!novoEscritorio && !escritorioId && convite.convidadoPor) {
    escritorioId = await escritorioDoUsuario(convite.convidadoPor);
  }
  if (!novoEscritorio && !escritorioId) throw new Error('CONVITE_INVALIDO');
  const displayName = validado.data.displayName.trim();
  const telefone = validado.data.telefone?.trim() || null;
  const cargo = validado.data.cargo?.trim() || convite.cargo || null;
  const oab = validado.data.oab?.trim() || convite.oab || null;

  let authUser = null;

  try {
    authUser = await admin.auth().getUserByEmail(email);
    // Novo escritorio so nasce para um e-mail que ainda nao existe.
    if (novoEscritorio) throw new Error('CONVITE_INVALIDO');
    const escritorioAnterior = await escritorioDoUsuario(authUser.uid);
    if (escritorioAnterior !== escritorioId) throw new Error('CONVITE_INVALIDO');
    await admin.auth().updateUser(authUser.uid, {
      password: validado.data.password,
      displayName,
      disabled: false
    });
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      authUser = await admin.auth().createUser({
        email,
        password: validado.data.password,
        displayName,
        emailVerified: true,
        disabled: false
      });
    } else {
      throw err;
    }
  }

  const agora = new Date().toISOString();

  // O primeiro administrador vira o "dono" do escritorio (id = uid, como nos escritorios antigos).
  if (novoEscritorio) {
    escritorioId = authUser.uid;
    const planoId = PLANOS[convite.planoInteresse] ? convite.planoInteresse : 'ESCRITORIO';
    const teste = convite.assinaturaTeste || null;
    await escritorioRepository.criar(escritorioId, {
      nome: convite.nomeEscritorio || 'Meu escritório',
      emailResponsavel: email,
      responsavelUid: authUser.uid,
      status: 'TRIAL',
      plano: planoId,
      limiteUsuarios: PLANOS[planoId].limiteUsuarios,
      // Com cartao cadastrado, o teste termina junto com a primeira cobranca (contada do cadastro).
      trialAte: teste
        ? fimDoTeste(teste.primeiraCobranca).toISOString()
        : somarDias(new Date(), DIAS_TESTE_GRATIS).toISOString(),
      ...(teste
        ? {
            asaas: { customerId: teste.customerId, subscriptionId: teste.subscriptionId },
            ciclo: teste.ciclo,
            assinaturaPendente: { plano: planoId, ciclo: teste.ciclo, criadoEm: agora, origem: 'TESTE_CARTAO', invoiceUrl: null },
            cobrancaAutomatica: {
              ativa: true,
              plano: planoId,
              ciclo: teste.ciclo,
              valor: teste.valor,
              primeiraCobranca: teste.primeiraCobranca,
              cartaoBandeira: teste.cartaoBandeira || null,
              cartaoFinal: teste.cartaoFinal || null
            }
          }
        : {}),
      ...(convite.aceiteTermos ? { aceiteTermos: convite.aceiteTermos } : {}),
      criadoEm: agora,
      atualizadoEm: agora
    });
  }

  const perfilExistente = await usuarioRepository.buscarPorId(authUser.uid);

  const perfil = {
    email,
    displayName,
    role: convite.role || 'ADVOGADO',
    telefone,
    cargo,
    oab,
    ativo: true,
    criadoEm: perfilExistente?.criadoEm || agora,
    atualizadoEm: agora,
    conviteAceitoEm: agora,
    escritorioId
  };
  if (tipo === TIPO_CONVITE.PORTAL_CLIENTE && convite.clienteId) {
    perfil.role = 'CLIENT';
    perfil.clienteId = convite.clienteId;
  }

  await usuarioRepository.criarOuAtualizar(authUser.uid, perfil);

  if (tipo === TIPO_CONVITE.PORTAL_CLIENTE && convite.clienteId) {
    await clienteRepository.atualizar(convite.clienteId, {
      usuarioUid: authUser.uid,
      portalAtivadoEm: agora
    });
  }

  await conviteRepository.atualizar(tokenHash, {
    status: STATUS_CONVITE.ACCEPTED,
    atualizadoEm: agora,
    usedAt: agora,
    usedByUid: authUser.uid
  });

  return {
    mensagem: 'Convite aceito com sucesso.',
    email,
    displayName,
    tipo
  };
}

module.exports = {
  TIPO_CONVITE,
  convidarMembro,
  convidarClientePortal,
  convidarNovoEscritorio,
  emailDisponivel,
  reenviarConvitePendente,
  verificarConvitePorToken,
  aceitarConvite,
  calcularStatusConvite
};
