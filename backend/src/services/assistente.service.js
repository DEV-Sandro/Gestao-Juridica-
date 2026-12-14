/**
 * Central do Assistente: transforma o que já está no sistema (processos, prazos, cobranças, horas)
 * em uma fila de pendências, cada uma com a ação para resolver. Não usa serviço externo nem custo extra:
 * é só leitura e cálculo sobre os dados do escritório.
 */
const processoService = require('./processo.service');
const lancamentoService = require('./lancamento.service');
const apontamentoService = require('./apontamento.service');
const { calcularRentabilidade, detectarHorasSuspeitas } = require('./rentabilidade.service');

const MAX_ITENS_POR_GRUPO = 8;
const FINALIZADOS = new Set(['Concluído', 'Arquivado', 'Cancelado', 'Indeferido']);
const ROTULO_COMPROMISSO = { PRAZO: 'Prazo', AUDIENCIA: 'Audiência', EVENTO: 'Evento', DOCUMENTO: 'Documento' };
const GRUPOS = [
  { chave: 'urgente', titulo: 'Urgente', icone: 'priority_high' },
  { chave: 'atencao', titulo: 'Atenção', icone: 'visibility' },
  { chave: 'financeiro', titulo: 'Financeiro', icone: 'payments' },
  { chave: 'tempo', titulo: 'Tempo e rentabilidade', icone: 'schedule' }
];

const moeda = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);
const plural = (n, singular, pluralTexto) => `${n} ${n === 1 ? singular : pluralTexto}`;

function hojeISO(agora = new Date()) {
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
}

function diasEntre(deISO, ateISO) {
  const [a1, m1, d1] = String(deISO).slice(0, 10).split('-').map(Number);
  const [a2, m2, d2] = String(ateISO).slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}

function somarDias(dataISO, dias) {
  const [a, m, d] = dataISO.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d + dias));
  return data.toISOString().slice(0, 10);
}

function quandoVence(dias) {
  if (dias === 0) return 'vence hoje';
  if (dias === 1) return 'vence amanhã';
  return `vence em ${dias} dias`;
}

function prazoConfirmado(processo) {
  return Boolean(processo.prazoConfirmadoEm) && processo.prazoConfirmadoPrazo === processo.prazo;
}

function tituloProcesso(p) {
  return p.titulo || p.tipo || 'Processo';
}

function ultimaMovimentacao(p) {
  return [p.atualizadoEm, p.ultimaObservacaoEm, p.criadoEm].filter(Boolean).map((v) => String(v).slice(0, 10)).sort().pop() || null;
}

/** Função pura: recebe os dados já carregados e monta a central. */
function montarCentral({ processos = [], lancamentos = [], apontamentos = [], hoje = hojeISO() }) {
  const itens = [];
  const adicionar = (item) => itens.push({ severidade: 2, acoes: [], ...item });
  const ativos = processos.filter((p) => !p.deletado && !FINALIZADOS.has(p.statusCalculado || p.status));

  // ---------- Prazos e compromissos ----------
  const comPrazo = ativos.filter((p) => p.prazo).map((p) => ({ p, dias: diasEntre(hoje, p.prazo) })).sort((a, b) => a.dias - b.dias);
  for (const { p, dias } of comPrazo) {
    const tipo = ROTULO_COMPROMISSO[p.categoriaCompromisso] || 'Prazo';
    const confirmado = prazoConfirmado(p);
    const agenda = { titulo: `${tipo}: ${tituloProcesso(p)}`, data: p.prazo, detalhes: `Cliente: ${p.clienteNome || 'não informado'}. Criado pelo JustaPro.` };
    const acoes = [];
    if (!confirmado) acoes.push({ tipo: 'CONFIRMAR_PRAZO', rotulo: 'Confirmar data fatal', processoId: p.id });
    acoes.push({ tipo: 'ABRIR_PROCESSO', rotulo: 'Abrir processo', processoId: p.id });

    if (dias < 0) {
      adicionar({
        id: `prazo-vencido-${p.id}`, grupo: 'urgente', severidade: 3, icone: 'error', processoId: p.id,
        titulo: `${tipo} vencido há ${plural(Math.abs(dias), 'dia', 'dias')}`,
        detalhe: `${tituloProcesso(p)} · ${p.clienteNome || 'Cliente não informado'}. Se já foi cumprido, atualize o status do processo.`,
        acoes: [{ tipo: 'ABRIR_PROCESSO', rotulo: 'Abrir processo', processoId: p.id }]
      });
    } else if (dias <= 3) {
      adicionar({
        id: `prazo-proximo-${p.id}`, grupo: 'urgente', severidade: dias <= 1 ? 3 : 2, icone: 'event_busy', processoId: p.id, agenda, confirmado,
        titulo: `${tipo} ${quandoVence(dias)}`,
        detalhe: `${tituloProcesso(p)} · ${p.clienteNome || 'Cliente não informado'}. ${confirmado ? 'Data fatal já confirmada.' : 'A data fatal ainda não foi confirmada por um responsável.'}`,
        acoes
      });
    } else if (dias <= 15 && !confirmado) {
      adicionar({
        id: `prazo-sem-confirmacao-${p.id}`, grupo: 'atencao', severidade: 2, icone: 'rule', processoId: p.id, agenda, confirmado,
        titulo: `${tipo} em ${dias} dias sem confirmação`,
        detalhe: `${tituloProcesso(p)} · ${p.clienteNome || 'Cliente não informado'}. Confira a data e confirme.`,
        acoes
      });
    }
  }

  // ---------- Processos parados e sem prazo ----------
  const parados = ativos
    .map((p) => ({ p, ultima: ultimaMovimentacao(p) }))
    .filter(({ p, ultima }) => ultima && diasEntre(ultima, hoje) >= 30 && !(p.prazo && diasEntre(hoje, p.prazo) <= 15))
    .sort((a, b) => a.ultima.localeCompare(b.ultima));
  for (const { p, ultima } of parados) {
    adicionar({
      id: `parado-${p.id}`, grupo: 'atencao', severidade: 1, icone: 'hourglass_empty', processoId: p.id,
      titulo: `Sem movimentação há ${diasEntre(ultima, hoje)} dias`,
      detalhe: `${tituloProcesso(p)} · ${p.clienteNome || 'Cliente não informado'}. Vale revisar o andamento ou registrar uma observação.`,
      acoes: [{ tipo: 'ABRIR_PROCESSO', rotulo: 'Abrir processo', processoId: p.id }]
    });
  }
  const semPrazo = ativos.filter((p) => !p.prazo);
  if (semPrazo.length) {
    adicionar({
      id: 'sem-prazo', grupo: 'atencao', severidade: 1, icone: 'event_note',
      titulo: `${plural(semPrazo.length, 'processo sem', 'processos sem')} prazo ou compromisso`,
      detalhe: 'Processos ativos sem data cadastrada não aparecem na agenda nem nos alertas.',
      acoes: [{ tipo: 'IR_PROCESSOS', rotulo: 'Ver processos' }]
    });
  }

  // ---------- Financeiro ----------
  const recebiveis = lancamentos.filter((l) => !l.deletado && l.tipo !== 'DESPESA');
  const atrasados = recebiveis.filter((l) => l.statusEfetivo === 'ATRASADO').sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)));
  if (atrasados.length) {
    const total = atrasados.reduce((s, l) => s + (Number(l.valor) || 0), 0);
    const maisAntigo = atrasados[0];
    adicionar({
      id: 'honorarios-vencidos', grupo: 'financeiro', severidade: 3, icone: 'request_quote',
      titulo: `${moeda(total)} em cobranças vencidas`,
      detalhe: `${plural(atrasados.length, 'lançamento em atraso', 'lançamentos em atraso')}. O mais antigo venceu há ${plural(diasEntre(maisAntigo.vencimento, hoje), 'dia', 'dias')}${maisAntigo.clienteNome ? ` (${maisAntigo.clienteNome})` : ''}.`,
      acoes: [{ tipo: 'IR_FINANCEIRO', rotulo: 'Ver cobranças', parametro: 'ATRASADO' }]
    });
  }
  for (const l of recebiveis.filter((x) => x.pagamentoInformadoEm && x.statusEfetivo !== 'PAGO' && x.statusEfetivo !== 'CANCELADO')) {
    adicionar({
      id: `pagamento-informado-${l.id}`, grupo: 'financeiro', severidade: 3, icone: 'notifications_active',
      titulo: `${l.clienteNome || 'Cliente'} avisou que pagou ${moeda(l.valor)}`,
      detalhe: `${l.descricao}. Confira o recebimento e dê baixa.`,
      acoes: [{ tipo: 'IR_FINANCEIRO', rotulo: 'Conferir e dar baixa', parametro: 'TODOS' }]
    });
  }
  const limite = somarDias(hoje, 3);
  const aVencer = recebiveis.filter((l) => l.statusEfetivo === 'PENDENTE' && l.vencimento >= hoje && l.vencimento <= limite);
  if (aVencer.length) {
    const total = aVencer.reduce((s, l) => s + (Number(l.valor) || 0), 0);
    adicionar({
      id: 'cobrancas-a-vencer', grupo: 'financeiro', severidade: 2, icone: 'schedule_send',
      titulo: `${moeda(total)} vencem nos próximos 3 dias`,
      detalhe: `${plural(aVencer.length, 'cobrança', 'cobranças')} para acompanhar antes do vencimento.`,
      acoes: [{ tipo: 'IR_FINANCEIRO', rotulo: 'Ver cobranças', parametro: 'PENDENTE' }]
    });
  }

  // ---------- Tempo e rentabilidade ----------
  const horas = apontamentos.filter((a) => !a.deletado);
  const suspeitas = detectarHorasSuspeitas(horas.filter((a) => diasEntre(a.data, hoje) <= 60));
  if (suspeitas.length) {
    adicionar({
      id: 'horas-suspeitas', grupo: 'tempo', severidade: 2, icone: 'manage_history',
      titulo: `${plural(suspeitas.length, 'registro de horas', 'registros de horas')} para revisar`,
      detalhe: 'Há registros muito longos (mais de 10 h) ou dias com mais de 14 h somadas. Corrija para a rentabilidade não ficar distorcida.',
      acoes: [{ tipo: 'IR_FINANCEIRO', rotulo: 'Revisar horas', parametro: 'HORAS' }]
    });
  }
  if (horas.length && ativos.length) {
    const ultimaData = horas.map((a) => a.data).sort().pop();
    const dias = diasEntre(ultimaData, hoje);
    if (dias >= 7) {
      adicionar({
        id: 'sem-horas-recentes', grupo: 'tempo', severidade: 1, icone: 'timer_off',
        titulo: `Nenhuma hora registrada há ${dias} dias`,
        detalhe: 'Sem registrar o tempo, o sistema não consegue dizer quanto cada processo realmente rende.',
        acoes: [{ tipo: 'IR_FINANCEIRO', rotulo: 'Registrar horas', parametro: 'HORAS' }]
      });
    }
  }
  if (horas.length) {
    const analise = calcularRentabilidade({ lancamentos, apontamentos: horas, de: somarDias(hoje, -180), ate: hoje });
    const negativos = analise.processos.filter((p) => p.situacao === 'PREJUIZO');
    if (negativos.length) {
      adicionar({
        id: 'processos-margem-negativa', grupo: 'tempo', severidade: 2, icone: 'trending_down',
        titulo: `${plural(negativos.length, 'processo com margem negativa', 'processos com margem negativa')}`,
        detalhe: `Nos últimos 6 meses, o pior é "${negativos[negativos.length - 1].titulo}" (${moeda(negativos[negativos.length - 1].margem)}).`,
        acoes: [{ tipo: 'IR_RENTABILIDADE', rotulo: 'Ver rentabilidade' }]
      });
    }
  }

  // ---------- Montagem ----------
  const grupos = GRUPOS.map((g) => {
    const todos = itens.filter((i) => i.grupo === g.chave).sort((a, b) => b.severidade - a.severidade);
    return { ...g, total: todos.length, itens: todos.slice(0, MAX_ITENS_POR_GRUPO), ocultos: Math.max(0, todos.length - MAX_ITENS_POR_GRUPO) };
  });
  const total = grupos.reduce((s, g) => s + g.total, 0);
  return {
    geradoEm: new Date().toISOString(),
    hoje,
    total,
    urgentes: grupos[0].total,
    tudoEmDia: total === 0,
    grupos
  };
}

async function obterCentral(user) {
  const [processos, lancamentos, apontamentos] = await Promise.all([
    processoService.listarProcessos({}, user),
    lancamentoService.listarLancamentos({}, user),
    apontamentoService.listar({}, user)
  ]);
  return montarCentral({ processos, lancamentos, apontamentos });
}

module.exports = { montarCentral, obterCentral, prazoConfirmado, diasEntre, somarDias };
