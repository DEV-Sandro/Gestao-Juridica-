/**
 * Rentabilidade por processo e por cliente.
 *
 * Princípio: NÃO afirmar "lucrativo" só porque dividiu honorários por horas. Cada medida é
 * entregue separada, para o advogado interpretar:
 *  - valorRealizadoHora: honorários efetivamente recebidos ÷ horas registradas
 *  - valorContratadoHora: (recebido + a receber) ÷ horas  → rentabilidade contratual
 *  - custoMedioHora: custo das horas ÷ horas
 *  - margem: honorários + reembolsos recebidos − despesas pagas − custo das horas
 * Sem horas registradas não há como avaliar: o item vira SEM_HORAS em vez de "lucro infinito".
 */
const lancamentoService = require('./lancamento.service');
const apontamentoService = require('./apontamento.service');

const LIMITE_REGISTRO_SUSPEITO_MIN = 600; // 10 h em um único registro
const LIMITE_DIA_SUSPEITO_MIN = 840; // 14 h somadas no mesmo dia pela mesma pessoa

const arredondar = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function normalizarChave(texto) {
  return String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

function dentro(data, de, ate) {
  if (!data) return !de && !ate; // sem data só entra quando não há filtro de período
  const d = String(data).slice(0, 10);
  if (de && d < de) return false;
  if (ate && d > ate) return false;
  return true;
}

function novoAcumulador(base) {
  return {
    ...base,
    honorariosRecebidos: 0, honorariosAReceber: 0, reembolsosRecebidos: 0, despesasPagas: 0,
    minutos: 0, custoHoras: 0, valorHorasInformado: 0
  };
}

function fechar(acc, metaHora) {
  const horas = acc.minutos / 60;
  const entradas = acc.honorariosRecebidos + acc.reembolsosRecebidos;
  const margem = entradas - acc.despesasPagas - acc.custoHoras;
  const previsto = acc.honorariosRecebidos + acc.honorariosAReceber;

  const valorRealizadoHora = horas > 0 ? acc.honorariosRecebidos / horas : null;
  const valorContratadoHora = horas > 0 ? previsto / horas : null;
  const custoMedioHora = horas > 0 ? acc.custoHoras / horas : null;
  const margemPercentual = entradas > 0 ? (margem / entradas) * 100 : null;

  let situacao = 'OK';
  let motivo = 'Resultado positivo com o que foi registrado.';
  if (horas === 0 && previsto > 0) {
    situacao = 'SEM_HORAS';
    motivo = 'Há honorários, mas nenhuma hora registrada: não dá para avaliar a rentabilidade.';
  } else if (horas > 0 && previsto === 0) {
    situacao = 'SEM_RECEITA';
    motivo = 'Há horas registradas, mas nenhum honorário lançado.';
  } else if (margem < 0 && (horas > 0 || acc.despesasPagas > 0)) {
    situacao = 'PREJUIZO';
    motivo = 'Custos e despesas superam o que foi recebido.';
  } else if (metaHora > 0 && valorRealizadoHora !== null && entradas > 0 && valorRealizadoHora < metaHora) {
    situacao = 'BAIXA';
    motivo = `Valor realizado por hora abaixo da meta de R$ ${metaHora.toFixed(2).replace('.', ',')}.`;
  } else if (horas === 0 && previsto === 0 && acc.despesasPagas === 0) {
    situacao = 'OK';
    motivo = 'Sem movimentação no período.';
  }

  return {
    ...acc,
    honorariosRecebidos: arredondar(acc.honorariosRecebidos),
    honorariosAReceber: arredondar(acc.honorariosAReceber),
    reembolsosRecebidos: arredondar(acc.reembolsosRecebidos),
    despesasPagas: arredondar(acc.despesasPagas),
    custoHoras: arredondar(acc.custoHoras),
    valorHorasInformado: arredondar(acc.valorHorasInformado),
    horas: arredondar(horas),
    margem: arredondar(margem),
    margemPercentual: margemPercentual === null ? null : arredondar(margemPercentual),
    valorRealizadoHora: valorRealizadoHora === null ? null : arredondar(valorRealizadoHora),
    valorContratadoHora: valorContratadoHora === null ? null : arredondar(valorContratadoHora),
    custoMedioHora: custoMedioHora === null ? null : arredondar(custoMedioHora),
    situacao,
    motivo
  };
}

/** Registros de horas fora da realidade: um único lançamento muito longo ou um dia impossível. */
function detectarHorasSuspeitas(apontamentos) {
  const suspeitos = new Map();
  const porDia = new Map();
  for (const a of apontamentos) {
    const minutos = numero(a.minutos);
    if (minutos >= LIMITE_REGISTRO_SUSPEITO_MIN) {
      suspeitos.set(a.id, { id: a.id, data: a.data, minutos, descricao: a.descricao, processoTitulo: a.processoTitulo, motivo: 'Registro único muito longo' });
    }
    const chave = `${a.advogadoId || a.advogadoNome}|${a.data}`;
    const lista = porDia.get(chave) || [];
    lista.push({ ...a, minutos });
    porDia.set(chave, lista);
  }
  for (const lista of porDia.values()) {
    const total = lista.reduce((s, a) => s + a.minutos, 0);
    if (total > LIMITE_DIA_SUSPEITO_MIN) {
      for (const a of lista) {
        if (!suspeitos.has(a.id)) suspeitos.set(a.id, { id: a.id, data: a.data, minutos: a.minutos, descricao: a.descricao, processoTitulo: a.processoTitulo, motivo: 'Mais de 14 h somadas no mesmo dia' });
      }
    }
  }
  return [...suspeitos.values()].sort((a, b) => String(b.data).localeCompare(String(a.data)));
}

/** Função pura: recebe listas já carregadas e devolve a análise. */
function calcularRentabilidade({ lancamentos = [], apontamentos = [], de = null, ate = null, metaHora = 0 }) {
  const meta = Math.max(0, numero(metaHora));
  const porProcesso = new Map();
  const porCliente = new Map();
  const total = novoAcumulador({});
  const semVinculo = novoAcumulador({});

  const processo = (id, titulo, clienteNome) => {
    if (!porProcesso.has(id)) porProcesso.set(id, novoAcumulador({ processoId: id, titulo: titulo || 'Processo', clienteNome: clienteNome || null }));
    return porProcesso.get(id);
  };
  const cliente = (chave, nome, clienteId) => {
    if (!porCliente.has(chave)) porCliente.set(chave, novoAcumulador({ clienteId: clienteId || null, nome: nome || 'Cliente' }));
    return porCliente.get(chave);
  };
  const chaveCliente = (item) => (item.clienteId ? `id:${item.clienteId}` : item.clienteNome ? `nome:${normalizarChave(item.clienteNome)}` : null);

  const aplicarValor = (acc, campo, valor) => { acc[campo] += valor; };
  const alvos = (item) => {
    const lista = [total];
    const chave = chaveCliente(item);
    if (item.processoId) lista.push(processo(item.processoId, item.processoTitulo, item.clienteNome));
    if (chave) lista.push(cliente(chave, item.clienteNome, item.clienteId));
    if (!item.processoId && !chave) lista.push(semVinculo);
    return lista;
  };

  for (const l of lancamentos) {
    if (l.deletado) continue;
    const valor = numero(l.valor);
    const efetivo = l.statusEfetivo || l.status;
    if (efetivo === 'CANCELADO') continue;
    const tipo = l.tipo;

    if (efetivo === 'PAGO') {
      if (!dentro(l.pagoEm, de, ate)) continue;
      const pago = numero(l.valorPago) || valor;
      const campo = tipo === 'DESPESA' ? 'despesasPagas' : tipo === 'REEMBOLSO' ? 'reembolsosRecebidos' : 'honorariosRecebidos';
      for (const acc of alvos(l)) aplicarValor(acc, campo, pago);
    } else if (tipo === 'HONORARIO') {
      if (!dentro(l.vencimento, de, ate)) continue;
      for (const acc of alvos(l)) aplicarValor(acc, 'honorariosAReceber', valor);
    }
  }

  const apontamentosNoPeriodo = apontamentos.filter((a) => !a.deletado && dentro(a.data, de, ate));
  for (const a of apontamentosNoPeriodo) {
    const minutos = numero(a.minutos);
    const horas = minutos / 60;
    for (const acc of alvos(a)) {
      acc.minutos += minutos;
      acc.custoHoras += horas * numero(a.custoHora);
      acc.valorHorasInformado += horas * numero(a.valorHora);
    }
  }

  const ordenar = (lista) => lista.sort((a, b) => b.margem - a.margem || String(a.titulo || a.nome).localeCompare(String(b.titulo || b.nome)));
  const processos = ordenar([...porProcesso.values()].map((acc) => fechar(acc, meta)));
  const clientes = ordenar([...porCliente.values()].map((acc) => fechar(acc, meta)));
  const totais = fechar(total, meta);
  const semVinculoFechado = fechar(semVinculo, meta);
  const atencao = (lista) => lista.filter((i) => ['PREJUIZO', 'BAIXA', 'SEM_RECEITA'].includes(i.situacao)).length;

  return {
    periodo: { de, ate },
    metaHora: meta,
    totais,
    semVinculo: semVinculoFechado,
    clientes,
    processos,
    atencao: { clientes: atencao(clientes), processos: atencao(processos) },
    semHoras: { clientes: clientes.filter((i) => i.situacao === 'SEM_HORAS').length, processos: processos.filter((i) => i.situacao === 'SEM_HORAS').length },
    horasSuspeitas: detectarHorasSuspeitas(apontamentosNoPeriodo).slice(0, 10)
  };
}

function dataValida(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

async function obterRentabilidade(query, user) {
  const [lancamentos, apontamentos] = await Promise.all([
    lancamentoService.listarLancamentos({}, user),
    apontamentoService.listar({}, user)
  ]);
  return calcularRentabilidade({
    lancamentos,
    apontamentos,
    de: dataValida(query.de),
    ate: dataValida(query.ate),
    metaHora: query.metaHora
  });
}

module.exports = { calcularRentabilidade, detectarHorasSuspeitas, obterRentabilidade };
