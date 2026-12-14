// Painel do dono da plataforma: quem pode (ou nao) usar o JustaPro.
const { admin } = require('../config/firebase');
const escritorioRepository = require('../repositories/escritorio.repository');
const usuarioRepository = require('../repositories/usuario.repository');
const conviteRepository = require('../repositories/convite.repository');
const auditoriaService = require('./auditoria.service');
const conviteService = require('./convite.service');
const assinatura = require('./assinatura.service');
const { PLANOS } = require('../config/planos');

const STATUS_EDITAVEIS = ['TRIAL', 'ATIVO', 'INADIMPLENTE', 'SUSPENSO', 'CANCELADO'];

function erroValidacao(mensagem) {
  const erro = new Error('VALIDACAO_PLATAFORMA');
  erro.details = [mensagem];
  return erro;
}

function resumirUsuario(u) {
  return {
    uid: u.uid,
    nome: u.displayName || null,
    email: u.email || null,
    role: u.role || 'CLIENT',
    ativo: u.ativo !== false,
    criadoEm: u.criadoEm || null
  };
}

function montarLinhaEscritorio(id, escritorio, usuarios) {
  const equipe = usuarios.filter((u) => u.role !== 'CLIENT');
  const acesso = assinatura.calcularAcesso(escritorio);
  const admins = equipe.filter((u) => u.role === 'ADMIN' && u.ativo !== false);
  return {
    id,
    nome: escritorio?.nome || admins[0]?.displayName || '(escritório sem cadastro)',
    legado: !escritorio,
    status: acesso.status,
    permitido: acesso.permitido,
    plano: escritorio?.plano || null,
    ciclo: escritorio?.ciclo || null,
    limiteUsuarios: assinatura.limiteDoEscritorio(escritorio),
    trialAte: escritorio?.trialAte || null,
    diasRestantesTeste: acesso.diasRestantes ?? null,
    equipeAtiva: equipe.filter((u) => u.ativo !== false).length,
    clientesPortal: usuarios.filter((u) => u.role === 'CLIENT' && u.ativo !== false).length,
    responsavelEmail: escritorio?.emailResponsavel || admins[0]?.email || null,
    criadoEm: escritorio?.criadoEm || null
  };
}

async function listarEscritorios() {
  const [escritorios, usuarios] = await Promise.all([
    escritorioRepository.listar(),
    usuarioRepository.listarTodosIncluindoInativos()
  ]);

  const porEscritorio = new Map();
  for (const usuario of usuarios) {
    const chave = usuario.escritorioId || usuario.uid;
    if (!porEscritorio.has(chave)) porEscritorio.set(chave, []);
    porEscritorio.get(chave).push(usuario);
  }

  const linhas = escritorios.map((e) => montarLinhaEscritorio(e.id, e, porEscritorio.get(e.id) || []));
  const conhecidos = new Set(escritorios.map((e) => e.id));
  // Escritorios antigos (sem documento) aparecem como LEGADO ate a migracao.
  for (const [id, lista] of porEscritorio.entries()) {
    if (!conhecidos.has(id) && lista.some((u) => u.role !== 'CLIENT')) {
      linhas.push(montarLinhaEscritorio(id, null, lista));
    }
  }

  return linhas.sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')));
}

async function resumo() {
  const escritorios = await listarEscritorios();
  const contagem = { TRIAL: 0, ATIVO: 0, INADIMPLENTE: 0, SUSPENSO: 0, CANCELADO: 0, TRIAL_EXPIRADO: 0, LEGADO: 0 };
  for (const e of escritorios) contagem[e.status] = (contagem[e.status] || 0) + 1;
  return {
    totalEscritorios: escritorios.length,
    contagemPorStatus: contagem,
    totalUsuariosEquipe: escritorios.reduce((soma, e) => soma + e.equipeAtiva, 0),
    comAcessoBloqueado: escritorios.filter((e) => !e.permitido).length
  };
}

async function detalharEscritorio(id) {
  const escritorio = await escritorioRepository.buscarPorId(id);
  const usuarios = (await usuarioRepository.listarPorEscritorio(id));
  // Dono de escritorio legado: o proprio usuario cujo uid e o id.
  if (!escritorio && !usuarios.length) {
    const dono = await usuarioRepository.buscarPorId(id);
    if (!dono) throw new Error('ESCRITORIO_NAO_ENCONTRADO');
    usuarios.push(dono);
  }
  const convites = (await conviteRepository.listarPendentesPorEscritorio(id))
    .filter((c) => conviteService.calcularStatusConvite(c) === 'PENDING')
    .map((c) => ({ id: c.id, email: c.email, nome: c.displayName, role: c.role, tipo: c.tipo || 'EQUIPE', expiresAt: c.expiresAt }));

  return {
    ...montarLinhaEscritorio(id, escritorio, usuarios),
    documento: escritorio?.documento || null,
    ultimoPagamentoEm: escritorio?.ultimoPagamentoEm || null,
    aceiteTermos: escritorio?.aceiteTermos || null,
    notaInterna: escritorio?.notaInterna || null,
    usuarios: usuarios.map(resumirUsuario).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')),
    convitesPendentes: convites
  };
}

async function atualizarEscritorio(id, dados, quem) {
  const existente = await escritorioRepository.buscarPorId(id);
  const atualizacao = { atualizadoEm: new Date().toISOString() };

  if (dados.status !== undefined) {
    if (!STATUS_EDITAVEIS.includes(dados.status)) throw erroValidacao('Status inválido.');
    atualizacao.status = dados.status;
    if (dados.status === 'ATIVO' || dados.status === 'TRIAL') atualizacao.toleranciaAte = null;
  }
  if (dados.plano !== undefined) {
    if (!PLANOS[dados.plano]) throw erroValidacao('Plano inválido.');
    atualizacao.plano = dados.plano;
    if (dados.limiteUsuarios === undefined) atualizacao.limiteUsuarios = PLANOS[dados.plano].limiteUsuarios;
  }
  if (dados.limiteUsuarios !== undefined) {
    const limite = Number(dados.limiteUsuarios);
    if (!Number.isInteger(limite) || limite < 1 || limite > 1000) throw erroValidacao('Limite de usuários inválido.');
    atualizacao.limiteUsuarios = limite;
  }
  if (dados.estenderTesteDias !== undefined) {
    const dias = Number(dados.estenderTesteDias);
    if (!Number.isInteger(dias) || dias < 1 || dias > 90) throw erroValidacao('Informe entre 1 e 90 dias.');
    const base = existente?.trialAte && new Date(existente.trialAte) > new Date() ? new Date(existente.trialAte) : new Date();
    atualizacao.trialAte = assinatura.somarDias(base, dias).toISOString();
    atualizacao.status = 'TRIAL';
  }
  if (dados.notaInterna !== undefined) {
    atualizacao.notaInterna = String(dados.notaInterna || '').trim().slice(0, 1000) || null;
  }
  if (dados.nome !== undefined) {
    const nome = String(dados.nome || '').trim();
    if (nome.length < 2 || nome.length > 120) throw erroValidacao('Nome do escritório inválido.');
    atualizacao.nome = nome;
  }

  if (Object.keys(atualizacao).length === 1) throw erroValidacao('Nada para atualizar.');
  if (!existente) atualizacao.criadoEm = atualizacao.atualizadoEm;

  await escritorioRepository.atualizar(id, atualizacao);
  assinatura.invalidarCache(id);
  await auditoriaService.registrarEvento({
    acao: 'PLATAFORMA_ATUALIZAR_ESCRITORIO',
    entidade: 'ESCRITORIO',
    entidadeId: id,
    usuario: quem,
    detalhes: { campos: Object.keys(atualizacao) }
  });
  return detalharEscritorio(id);
}

async function alterarAcessoUsuario(escritorioId, uid, ativo, quem) {
  const usuario = await usuarioRepository.buscarPorId(uid);
  if (!usuario || (usuario.escritorioId || usuario.uid) !== escritorioId) throw new Error('ACESSO_NEGADO');
  if (uid === quem.uid) throw new Error('NAO_PODE_REMOVER_A_SI_MESMO');

  await usuarioRepository.atualizar(uid, { ativo: Boolean(ativo), atualizadoEm: new Date().toISOString() });
  try {
    await admin.auth().updateUser(uid, { disabled: !ativo });
  } catch (erro) {
    console.error('[plataforma.service] updateUser falhou', erro.message);
  }
  await auditoriaService.registrarEvento({
    acao: ativo ? 'PLATAFORMA_ATIVAR_USUARIO' : 'PLATAFORMA_DESATIVAR_USUARIO',
    entidade: 'USUARIO',
    entidadeId: uid,
    usuario: quem,
    detalhes: { escritorioId }
  });
  return resumirUsuario(await usuarioRepository.buscarPorId(uid));
}

async function reenviarConvite(escritorioId, conviteId, quem) {
  const convite = await conviteRepository.buscarPorTokenHash(conviteId);
  if (!convite || convite.escritorioId !== escritorioId) throw new Error('CONVITE_INVALIDO');
  if (conviteService.calcularStatusConvite(convite) !== 'PENDING') throw new Error('CONVITE_INVALIDO');
  const resposta = await conviteService.reenviarConvitePendente(convite, quem);
  await auditoriaService.registrarEvento({
    acao: 'PLATAFORMA_REENVIAR_CONVITE',
    entidade: 'ESCRITORIO',
    entidadeId: escritorioId,
    usuario: quem,
    detalhes: { email: convite.email }
  });
  return resposta;
}

async function criarEscritorioManual(dados, quem) {
  const nomeResponsavel = String(dados.nomeResponsavel || '').trim();
  const nomeEscritorio = String(dados.nomeEscritorio || '').trim();
  const email = String(dados.email || '').trim();
  if (nomeResponsavel.length < 3 || nomeEscritorio.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw erroValidacao('Informe responsável, escritório e um e-mail válido.');
  }
  const resultado = await conviteService.convidarNovoEscritorio({
    email,
    nomeResponsavel,
    nomeEscritorio,
    planoInteresse: dados.plano,
    convidadoPor: quem.uid
  });
  await auditoriaService.registrarEvento({
    acao: 'PLATAFORMA_CRIAR_ESCRITORIO',
    entidade: 'ESCRITORIO',
    entidadeId: null,
    usuario: quem,
    detalhes: { email, nomeEscritorio }
  });
  return {
    mensagem: resultado.emailEnviado
      ? 'Convite enviado por e-mail.'
      : 'Convite criado, mas o e-mail não saiu. Copie o link e envie manualmente.',
    emailEnviado: resultado.emailEnviado,
    acceptUrl: resultado.emailEnviado ? undefined : resultado.link
  };
}

module.exports = {
  listarEscritorios,
  resumo,
  detalharEscritorio,
  atualizarEscritorio,
  alterarAcessoUsuario,
  reenviarConvite,
  criarEscritorioManual
};
