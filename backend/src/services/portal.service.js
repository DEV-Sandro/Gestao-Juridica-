// Portal do cliente final: somente pagamentos (parcelas) do proprio cliente.
const lancamentoRepository = require('../repositories/lancamento.repository');
const lancamentoService = require('./lancamento.service');
const escritorioRepository = require('../repositories/escritorio.repository');
const auditoriaService = require('./auditoria.service');

const TIPOS_VISIVEIS = new Set(['HONORARIO', 'REEMBOLSO']);

function arredondar(valor) {
  return Number((Number(valor) || 0).toFixed(2));
}

function chaveDoGrupo(l) {
  if (l.grupoId) return `g:${l.grupoId}`;
  if (Number(l.totalParcelas) > 1) {
    const base = l.descricaoBase || String(l.descricao || '').replace(/\s*\(\d+\/\d+\)\s*$/, '');
    return `l:${l.processoId || ''}|${base}|${l.totalParcelas}`;
  }
  return `u:${l.id}`;
}

// Funcao pura: agrupa parcelas de um mesmo acordo (ex.: 24x) e calcula o progresso.
function agruparParcelas(lancamentos) {
  const grupos = new Map();
  for (const l of lancamentos) {
    const chave = chaveDoGrupo(l);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(l);
  }

  const resultado = [];
  for (const [chave, itens] of grupos.entries()) {
    const ativos = itens.filter((l) => l.statusEfetivo !== 'CANCELADO');
    if (!ativos.length) continue;
    ativos.sort((a, b) => (a.parcela || 0) - (b.parcela || 0) || String(a.vencimento).localeCompare(String(b.vencimento)));

    const pagas = ativos.filter((l) => l.statusEfetivo === 'PAGO');
    const abertas = ativos.filter((l) => l.statusEfetivo !== 'PAGO');
    const atrasadas = abertas.filter((l) => l.statusEfetivo === 'ATRASADO');
    const primeira = ativos[0];
    const descricao = primeira.descricaoBase || String(primeira.descricao || '').replace(/\s*\(\d+\/\d+\)\s*$/, '');

    resultado.push({
      id: chave,
      descricao,
      tipo: primeira.tipo || 'HONORARIO',
      processoTitulo: primeira.processoTitulo || null,
      totalParcelas: ativos.length,
      parcelasPagas: pagas.length,
      parcelasRestantes: abertas.length,
      parcelasAtrasadas: atrasadas.length,
      valorTotal: arredondar(ativos.reduce((s, l) => s + (Number(l.valor) || 0), 0)),
      valorPago: arredondar(pagas.reduce((s, l) => s + (Number(l.valorPago) || Number(l.valor) || 0), 0)),
      valorRestante: arredondar(abertas.reduce((s, l) => s + (Number(l.valor) || 0), 0)),
      proximoVencimento: abertas[0]?.vencimento || null,
      quitado: abertas.length === 0,
      parcelas: ativos.map((l) => ({
        id: l.id,
        numero: l.parcela || 1,
        valor: arredondar(l.valor),
        vencimento: l.vencimento || null,
        status: l.statusEfetivo,
        pagoEm: l.pagoEm || null,
        pagamentoInformadoEm: l.pagamentoInformadoEm || null
      }))
    });
  }

  // Acordos com algo em aberto primeiro, pelo proximo vencimento.
  return resultado.sort((a, b) => {
    if (a.quitado !== b.quitado) return a.quitado ? 1 : -1;
    return String(a.proximoVencimento || '9999').localeCompare(String(b.proximoVencimento || '9999'));
  });
}

function instrucoesDePagamento(escritorio) {
  const p = escritorio?.pagamentoCliente || {};
  return {
    beneficiario: p.beneficiario || escritorio?.nome || null,
    pixTipo: p.pixTipo || null,
    pixChave: p.pixChave || null,
    linkPagamento: p.linkPagamento || null,
    instrucoes: p.instrucoes || null
  };
}

async function resumo(user) {
  if (user.role !== 'CLIENT' || !user.clienteId) {
    return { vinculado: false, acordos: [], totais: { emAberto: 0, atrasado: 0, pago: 0 }, proximaParcela: null, pagamento: instrucoesDePagamento(null) };
  }

  const todos = await lancamentoService.listarLancamentos({}, user);
  const visiveis = todos.filter((l) => TIPOS_VISIVEIS.has(l.tipo));
  const acordos = agruparParcelas(visiveis);
  const escritorio = await escritorioRepository.buscarPorId(user.escritorioId);

  const abertas = visiveis.filter((l) => l.statusEfetivo === 'PENDENTE' || l.statusEfetivo === 'ATRASADO');
  const proxima = [...abertas].sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)))[0] || null;

  return {
    vinculado: true,
    escritorioNome: escritorio?.nome || null,
    acordos,
    totais: {
      emAberto: arredondar(abertas.reduce((s, l) => s + (Number(l.valor) || 0), 0)),
      atrasado: arredondar(abertas.filter((l) => l.statusEfetivo === 'ATRASADO').reduce((s, l) => s + (Number(l.valor) || 0), 0)),
      pago: arredondar(visiveis.filter((l) => l.statusEfetivo === 'PAGO').reduce((s, l) => s + (Number(l.valorPago) || Number(l.valor) || 0), 0))
    },
    proximaParcela: proxima
      ? { id: proxima.id, valor: arredondar(proxima.valor), vencimento: proxima.vencimento, status: proxima.statusEfetivo, descricao: proxima.descricao }
      : null,
    pagamento: instrucoesDePagamento(escritorio)
  };
}

// O cliente avisa que pagou; quem da baixa e sempre o escritorio.
async function informarPagamento(user, lancamentoId) {
  if (user.role !== 'CLIENT' || !user.clienteId) throw new Error('ACESSO_NEGADO');
  const lancamento = await lancamentoRepository.buscarPorId(lancamentoId);
  if (!lancamento || lancamento.deletado) throw new Error('LANCAMENTO_NAO_ENCONTRADO');
  if (lancamento.clienteId !== user.clienteId || lancamento.escritorioId !== user.escritorioId) throw new Error('ACESSO_NEGADO');
  if (!TIPOS_VISIVEIS.has(lancamento.tipo)) throw new Error('ACESSO_NEGADO');
  if (lancamento.status === 'PAGO' || lancamento.status === 'CANCELADO') throw new Error('VALIDACAO_LANCAMENTO');

  const agora = new Date().toISOString();
  await lancamentoRepository.atualizar(lancamentoId, {
    pagamentoInformadoEm: agora,
    pagamentoInformadoPor: user.uid
  });
  await auditoriaService.registrarEvento({
    acao: 'CLIENTE_INFORMOU_PAGAMENTO',
    entidade: 'LANCAMENTO',
    entidadeId: lancamentoId,
    usuario: user,
    detalhes: { valor: lancamento.valor }
  });
  return { mensagem: 'Aviso enviado ao escritório. Assim que confirmarem, a parcela aparece como paga.', pagamentoInformadoEm: agora };
}

module.exports = { agruparParcelas, resumo, informarPagamento, instrucoesDePagamento };
