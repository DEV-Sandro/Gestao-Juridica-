#!/usr/bin/env node
/**
 * Dados de TESTE para clientes, financeiro, horas e documentos (complementa o seed de processos).
 *
 *   node scripts/seed-teste-completo.js seu@email.com            -> simulacao (mostra o que criaria)
 *   node scripts/seed-teste-completo.js seu@email.com --aplicar  -> grava (apaga antes os dados de teste anteriores deste script)
 *   node scripts/seed-teste-completo.js seu@email.com --limpar   -> apaga so o que foi criado por este script
 *
 * Rode ANTES o seed de processos (seed-processos-teste.js): os lancamentos e as horas ficam
 * vinculados aos processos de teste, e os processos de teste passam a ter cliente cadastrado.
 * Use o MESMO ambiente em que a API roda (projeto justapro-teste). Tudo recebe seedTeste: true.
 * CPFs/CNPJs sao gerados aleatoriamente (validos so no digito verificador) e e-mails usam @exemplo.com.br.
 */
const { db, admin } = require('../src/config/firebase');
const { escritorioDoUsuario } = require('../src/services/escritorio.service');
const { limparHtml, textoPuro } = require('../src/services/documento-html.sanitizer');

const email = process.argv.slice(2).find((a) => !a.startsWith('--'));
const APLICAR = process.argv.includes('--aplicar');
const LIMPAR = process.argv.includes('--limpar');

// ---------- datas (sempre no calendario local, sem deslocamento de fuso) ----------
const base = new Date(); base.setHours(12, 0, 0, 0);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dataEm = (dias) => { const d = new Date(base); d.setDate(d.getDate() + dias); return iso(d); };
const dataNoMes = (mesesAtras, dia) => { // dia 1..28 do mes (hoje - mesesAtras); no mes atual nunca passa de hoje
  const d = new Date(base.getFullYear(), base.getMonth() - mesesAtras, 1, 12);
  const limite = mesesAtras === 0 ? base.getDate() : 28;
  d.setDate(Math.min(dia, limite));
  return iso(d);
};
const somarMeses = (dataISO, n) => {
  const [a, m, di] = dataISO.split('-').map(Number);
  const ultimo = new Date(a, m - 1 + n + 1, 0).getDate();
  return iso(new Date(a, m - 1 + n, Math.min(di, ultimo), 12));
};

// ---------- documentos ficticios ----------
function digitoCpf(n, base9) { let s = 0; for (let i = 0; i < n; i += 1) s += base9[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; }
function gerarCpf() {
  const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  d.push(digitoCpf(9, d)); d.push(digitoCpf(10, d));
  return d.join('');
}
function gerarCnpj() {
  const d = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).concat([0, 0, 0, 1]);
  const dig = (b) => { const p = b === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; let s = 0; for (let i = 0; i < b; i += 1) s += d[i] * p[i]; const r = s % 11; return r < 2 ? 0 : 11 - r; };
  d.push(dig(12)); d.push(dig(13));
  return d.join('');
}

// nomes iguais aos usados no seed de processos (para o vinculo funcionar) + alguns extras
const CLIENTES = [
  { nome: 'Maria Souza', pj: false, cidade: 'Londrina', estado: 'PR', bairro: 'Centro', endereco: 'Rua Sergipe', numero: '1200', cep: '86010-000', tel: '(43) 99111-2201' },
  { nome: 'João Pereira', pj: false, cidade: 'Cambé', estado: 'PR', bairro: 'Jardim Ana Rosa', endereco: 'Av. Brasil', numero: '455', cep: '86181-010', tel: '(43) 99222-3302' },
  { nome: 'Padaria Pão Quente Ltda', pj: true, cidade: 'Londrina', estado: 'PR', bairro: 'Gleba Palhano', endereco: 'Rua Pernambuco', numero: '88', cep: '86050-000', tel: '(43) 3333-4403' },
  { nome: 'Ana Beatriz Lima', pj: false, cidade: 'Ibiporã', estado: 'PR', bairro: 'Centro', endereco: 'Rua das Flores', numero: '31', cep: '86200-000', tel: '(43) 99333-5504' },
  { nome: 'Carlos Eduardo Rocha', pj: false, cidade: 'Rolândia', estado: 'PR', bairro: 'Vila Nova', endereco: 'Rua Ipê', numero: '902', cep: '86600-000', tel: '(43) 99444-6605' },
  { nome: 'Transportes Horizonte', pj: true, cidade: 'Maringá', estado: 'PR', bairro: 'Zona 7', endereco: 'Av. Colombo', numero: '5500', cep: '87020-000', tel: '(44) 3030-7706' },
  { nome: 'Fernanda Alves', pj: false, cidade: 'Londrina', estado: 'PR', bairro: 'Higienópolis', endereco: 'Rua Piauí', numero: '640', cep: '86010-420', tel: '(43) 99555-8807' },
  { nome: 'Roberto Nakamura', pj: false, cidade: 'Londrina', estado: 'PR', bairro: 'Aurora', endereco: 'Rua Maranhão', numero: '77', cep: '86039-000', tel: '(43) 99666-9908', obs: 'Cliente novo, sem processo ainda.' },
  { nome: 'Clínica Vida Plena S/S', pj: true, cidade: 'Londrina', estado: 'PR', bairro: 'Centro', endereco: 'Av. Higienópolis', numero: '1500', cep: '86020-080', tel: '(43) 3344-1109', obs: 'Contrato de assessoria mensal.' }
];

const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

// ---------- documentos de texto (editor do sistema) ----------
const DOCUMENTOS = [
  ['Procuração ad judicia - Maria Souza', 'Maria Souza', '<h2 style="text-align:center">PROCURAÇÃO AD JUDICIA</h2><p><strong>OUTORGANTE:</strong> Maria Souza, brasileira, residente em Londrina/PR.</p><p><strong>OUTORGADO:</strong> advogado(a) do escritório, com poderes da cláusula ad judicia et extra para o foro em geral, podendo propor ações, contestar, recorrer, transigir, desistir e receber valores.</p><p style="text-align:right">Londrina, ____ de __________ de 20__.</p><p style="text-align:center">__________________________<br>Maria Souza</p>'],
  ['Contrato de honorários advocatícios', 'João Pereira', '<h2 style="text-align:center">CONTRATO DE HONORÁRIOS ADVOCATÍCIOS</h2><p><strong>Cláusula 1ª.</strong> O contratado prestará serviços jurídicos ao contratante no processo indicado, comprometendo-se a atuar com diligência.</p><p><strong>Cláusula 2ª.</strong> Os honorários são de R$ 6.000,00, pagos em 6 parcelas mensais de R$ 1.000,00.</p><p><strong>Cláusula 3ª.</strong> Em caso de êxito, serão devidos honorários de 20% sobre o proveito econômico.</p><p><strong>Cláusula 4ª.</strong> Custas e despesas judiciais correm por conta do contratante.</p>'],
  ['Notificação extrajudicial - cobrança de aluguéis', 'Padaria Pão Quente Ltda', '<h2 style="text-align:center">NOTIFICAÇÃO EXTRAJUDICIAL</h2><p>Pela presente, fica o(a) notificado(a) <strong>cientificado(a)</strong> de que se encontram em aberto os aluguéis dos meses indicados, devendo regularizar o débito no prazo de <strong>10 (dez) dias</strong>, sob pena de adoção das medidas judiciais cabíveis.</p><ul><li>Valor atualizado: R$ 8.400,00</li><li>Vencimento: ver planilha anexa</li></ul>'],
  ['Petição inicial - Ação trabalhista (rascunho)', 'Ana Beatriz Lima', '<h2 style="text-align:center">EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DO TRABALHO</h2><p style="text-indent:40px"><strong>ANA BEATRIZ LIMA</strong>, já qualificada, vem, por seu advogado, propor <strong>RECLAMAÇÃO TRABALHISTA</strong> em face de <strong>EMPRESA RECLAMADA</strong>, pelos fatos e fundamentos a seguir.</p><h3>I - DOS FATOS</h3><p style="text-indent:40px">A reclamante foi admitida em 01/03/2020 e dispensada sem justa causa, sem o pagamento integral das verbas rescisórias.</p><h3>II - DOS PEDIDOS</h3><ol><li>Pagamento das verbas rescisórias;</li><li>Multa do art. 477, §8º, da CLT;</li><li>Honorários de sucumbência.</li></ol>'],
  ['Parecer jurídico - Revisão de benefício INSS', 'Carlos Eduardo Rocha', '<h2>PARECER</h2><p><strong>Consulta:</strong> possibilidade de revisão do benefício previdenciário concedido em 2019.</p><p><strong>Análise:</strong> verificado o cálculo da renda mensal inicial, há indícios de desconsideração de contribuições. Recomenda-se o ajuizamento de ação revisional, observado o prazo decadencial.</p><p><strong>Conclusão:</strong> viabilidade <em>moderada</em>; juntar CNIS e carta de concessão.</p>'],
  ['Declaração de hipossuficiência', 'Fernanda Alves', '<h2 style="text-align:center">DECLARAÇÃO DE HIPOSSUFICIÊNCIA</h2><p style="text-indent:40px">Eu, Fernanda Alves, declaro, para fins de concessão da gratuidade de justiça, que não possuo condições de arcar com as custas e despesas do processo sem prejuízo do meu sustento e de minha família.</p><p style="text-align:right">Londrina, ____ de __________ de 20__.</p>'],
  ['Checklist de documentos - Inventário', '', '<h2>Checklist - Inventário</h2><ul><li>Certidão de óbito</li><li>Documentos pessoais dos herdeiros</li><li>Certidão de casamento / nascimento</li><li>Matrícula atualizada dos imóveis</li><li>Declaração de bens e dívidas</li></ul><p><em>Modelo interno do escritório.</em></p>']
];

// ---------- lancamentos ----------
// [descricao, tipo, valor, vencimento, status, extras]
function montarLancamentos(procs) {
  const L = [];
  const p = (i) => (procs.length ? procs[i % procs.length] : null);
  const novo = (descricao, tipo, valor, vencimento, status, i, extra = {}) => L.push({ descricao, tipo, valor, vencimento, status, proc: p(i), ...extra });

  // Recebidos neste mes
  novo('Honorários iniciais - Ação trabalhista', 'HONORARIO', 3500, dataNoMes(0, 3), 'PAGO', 0, { pagoEm: dataNoMes(0, 3), formaPagamento: 'PIX' });
  novo('Honorários - Divórcio consensual', 'HONORARIO', 2800, dataNoMes(0, 5), 'PAGO', 1, { pagoEm: dataNoMes(0, 5), formaPagamento: 'Transferência' });
  novo('Honorários mensais - Assessoria Clínica Vida Plena', 'HONORARIO', 1900, dataNoMes(0, 8), 'PAGO', 2, { pagoEm: dataNoMes(0, 8), formaPagamento: 'Boleto', cliente: 'Clínica Vida Plena S/S' });
  novo('Honorários - Revisão INSS (entrada)', 'HONORARIO', 1500, dataNoMes(0, 10), 'PAGO', 3, { pagoEm: dataNoMes(0, 10), formaPagamento: 'Cartão de crédito' });
  // Recebidos em meses anteriores
  for (let m = 1; m <= 3; m += 1) {
    novo(`Honorários mensais - Assessoria Clínica Vida Plena (${m} mês(es) atrás)`, 'HONORARIO', 1900, dataNoMes(m, 8), 'PAGO', 2, { pagoEm: dataNoMes(m, 8), formaPagamento: 'Boleto', cliente: 'Clínica Vida Plena S/S' });
    novo(`Honorários de êxito - Indenização (${m} mês(es) atrás)`, 'HONORARIO', 2200 + m * 400, dataNoMes(m, 15), 'PAGO', 4 + m, { pagoEm: dataNoMes(m, 16), formaPagamento: 'PIX' });
  }
  // Parcelamento 6x (2 pagas, 1 vence perto, 3 futuras)
  const inicio = dataNoMes(2, 12);
  for (let i = 0; i < 6; i += 1) {
    const venc = somarMeses(inicio, i);
    const paga = venc < dataNoMes(0, 1) && i < 2;
    novo(`Honorários - Inventário (${i + 1}/6)`, 'HONORARIO', 1000, venc, paga ? 'PAGO' : 'PENDENTE', 5, { parcela: i + 1, totalParcelas: 6, grupo: 'inventario6x', ...(paga ? { pagoEm: venc, formaPagamento: 'PIX' } : {}) });
  }
  // A vencer
  [[2, 'Honorários - Usucapião (1ª parcela)', 1200], [5, 'Honorários - Execução de título', 2500], [9, 'Honorários - Defesa consumidor', 1800], [15, 'Honorários - Recuperação de crédito', 3200], [28, 'Honorários - Cobrança de aluguéis', 2000]]
    .forEach(([d, desc, v], i) => novo(desc, 'HONORARIO', v, dataEm(d), 'PENDENTE', 6 + i));
  novo('Honorários - vence hoje', 'HONORARIO', 900, dataEm(0), 'PENDENTE', 7);
  // Atrasados
  [[-3, 'Honorários - Ação trabalhista (parcela 2)', 1750], [-8, 'Honorários - Divórcio (saldo)', 1400], [-15, 'Honorários - Revisão INSS (parcela 2)', 1500], [-27, 'Honorários - Indenização (parcela 1)', 2100], [-45, 'Honorários - Cobrança de aluguéis (entrada)', 2400]]
    .forEach(([d, desc, v], i) => novo(desc, 'HONORARIO', v, dataEm(d), 'PENDENTE', 8 + i, { observacao: 'Cliente avisado por e-mail.' }));
  // Despesas
  novo('Custas iniciais - Ação trabalhista', 'DESPESA', 320, dataNoMes(0, 4), 'PAGO', 0, { pagoEm: dataNoMes(0, 4), formaPagamento: 'Boleto' });
  novo('Perícia contábil', 'DESPESA', 1800, dataNoMes(0, 9), 'PAGO', 4, { pagoEm: dataNoMes(0, 9), formaPagamento: 'Transferência' });
  novo('Deslocamento - audiência em Maringá', 'DESPESA', 210, dataNoMes(0, 11), 'PAGO', 5, { pagoEm: dataNoMes(0, 11), formaPagamento: 'Cartão de crédito' });
  novo('Diligência de oficial de justiça', 'DESPESA', 96, dataEm(4), 'PENDENTE', 6);
  novo('Anuidade OAB', 'DESPESA', 1150, dataEm(18), 'PENDENTE', 7, { semProcesso: true });
  novo('Cópias e autenticações', 'DESPESA', 74, dataEm(-6), 'PENDENTE', 8);
  // Reembolsos
  novo('Reembolso de custas - Usucapião', 'REEMBOLSO', 450, dataEm(6), 'PENDENTE', 9);
  novo('Reembolso de perícia - Indenização', 'REEMBOLSO', 900, dataEm(-10), 'PENDENTE', 4);
  novo('Reembolso de deslocamento', 'REEMBOLSO', 210, dataNoMes(0, 12), 'PAGO', 5, { pagoEm: dataNoMes(0, 12), formaPagamento: 'PIX' });
  // Cancelados
  novo('Honorários - acordo desfeito', 'HONORARIO', 1300, dataEm(-20), 'CANCELADO', 3, { observacao: 'Cliente desistiu da contratação.' });
  novo('Honorários - proposta recusada', 'HONORARIO', 2700, dataEm(12), 'CANCELADO', 6);
  return L;
}

async function apagarSeed(colecao, escritorioId) {
  const snap = await db.collection(colecao).where('escritorioId', '==', escritorioId).where('seedTeste', '==', true).get();
  for (let i = 0; i < snap.docs.length; i += 400) {
    const lote = db.batch();
    snap.docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
    await lote.commit();
  }
  return snap.size;
}

async function main() {
  if (!email) { console.error('Informe o e-mail: node scripts/seed-teste-completo.js seu@email.com [--aplicar | --limpar]'); process.exit(1); }
  const achados = await db.collection('usuarios').where('email', '==', email).limit(1).get();
  if (achados.empty) { console.error(`Usuario com e-mail ${email} nao encontrado em "usuarios".`); process.exit(1); }
  const uid = achados.docs[0].id;
  const escritorioId = achados.docs[0].data().escritorioId || (await escritorioDoUsuario(uid));
  const nomeAdvogado = achados.docs[0].data().displayName || email;
  console.log(`Usuario: ${email} (uid ${uid}) | escritorio: ${escritorioId}`);

  const COLECOES = ['clientes', 'lancamentos', 'apontamentos_horas', 'documentosEscritorio'];

  if (LIMPAR || APLICAR) {
    if (LIMPAR || APLICAR) {
      for (const c of COLECOES) console.log(`${APLICAR && !LIMPAR ? 'Limpando seed anterior' : 'Removendo'} ${c}: ${await apagarSeed(c, escritorioId)}`);
      // desfaz o vinculo com cliente nos processos de teste
      const procsSeed = await db.collection('processos').where('escritorioId', '==', escritorioId).where('seedTeste', '==', true).get();
      for (const d of procsSeed.docs) if (d.data().clienteId) await d.ref.update({ clienteId: admin.firestore.FieldValue.delete() });
    }
    if (LIMPAR) return;
  }

  console.log(APLICAR ? '\n*** Gravando ***' : '\n--- Simulacao (use --aplicar para gravar) ---');
  const agora = new Date().toISOString();
  const comum = { escritorioId, criadoPor: uid, criadoEm: agora, atualizadoEm: agora, atualizadoPor: uid, seedTeste: true };

  // 1) Clientes
  const ids = new Map();
  console.log('\nClientes');
  for (const c of CLIENTES) {
    const doc = {
      nome: c.nome, nomeBusca: normalizar(c.nome),
      cpf: c.pj ? null : gerarCpf(), cnpj: c.pj ? gerarCnpj() : null,
      email: `${normalizar(c.nome).replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')}@exemplo.com.br`,
      telefone: c.tel, documentoSecundario: null,
      endereco: c.endereco, numero: c.numero, complemento: null, bairro: c.bairro, cidade: c.cidade, estado: c.estado, cep: c.cep,
      observacoes: c.obs || null, ativo: true, ...comum
    };
    console.log(`  - ${c.nome} (${c.pj ? 'PJ' : 'PF'}) - ${c.cidade}/${c.estado}`);
    ids.set(c.nome, APLICAR ? (await db.collection('clientes').add(doc)).id : `sim-${c.nome}`);
  }

  // 2) Processos de teste: vincula ao cliente cadastrado
  const procsSnap = await db.collection('processos').where('escritorioId', '==', escritorioId).where('seedTeste', '==', true).get();
  const processos = procsSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => !p.deletado)
    .sort((a, b) => String(a.titulo).localeCompare(String(b.titulo)));
  if (!processos.length) console.log('\n[aviso] Nenhum processo de teste encontrado - rode primeiro seed-processos-teste.js. Os lancamentos ficarao sem processo.');
  else console.log(`\nVinculando ${processos.length} processos de teste aos clientes...`);
  if (APLICAR) for (const p of processos) if (ids.has(p.clienteNome)) await db.collection('processos').doc(p.id).update({ clienteId: ids.get(p.clienteNome) });
  const procsAtivos = processos.filter((p) => !['Cancelado', 'Indeferido'].includes(p.status));

  // 3) Lancamentos
  const lancs = montarLancamentos(procsAtivos);
  console.log(`\nLancamentos (${lancs.length})`);
  const grupos = new Map();
  let nTipo = { HONORARIO: 0, DESPESA: 0, REEMBOLSO: 0 };
  for (const l of lancs) {
    nTipo[l.tipo] += 1;
    const proc = l.semProcesso ? null : l.proc;
    const clienteNome = l.cliente || proc?.clienteNome || null;
    if (l.grupo && !grupos.has(l.grupo)) grupos.set(l.grupo, `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`);
    const doc = {
      descricao: l.descricao, tipo: l.tipo, valor: l.valor, vencimento: l.vencimento, status: l.status,
      observacao: l.observacao || null, formaPagamento: l.formaPagamento || null,
      processoId: proc?.id || null, processoTitulo: proc?.titulo || null,
      clienteId: clienteNome ? ids.get(clienteNome) || null : null, clienteNome,
      advogadoId: uid, deletado: false,
      parcela: l.parcela || 1, totalParcelas: l.totalParcelas || 1,
      ...(l.grupo ? { grupoId: grupos.get(l.grupo), descricaoBase: l.descricao.replace(/ \(\d+\/\d+\)$/, '') } : {}),
      ...(l.status === 'PAGO' ? { pagoEm: l.pagoEm, valorPago: l.valor } : {}),
      ...comum
    };
    console.log(`  - [${l.tipo}] ${l.descricao} | R$ ${l.valor} | ${l.vencimento} | ${l.status}`);
    if (APLICAR) await db.collection('lancamentos').add(doc);
  }

  // 4) Horas
  const horas = [];
  const tarefas = ['Análise de documentos', 'Elaboração de petição', 'Reunião com cliente', 'Audiência', 'Pesquisa de jurisprudência', 'Contato com a parte contrária', 'Revisão de contrato'];
  for (let i = 0; i < 18; i += 1) {
    const proc = procsAtivos.length ? procsAtivos[(i * 3) % procsAtivos.length] : null;
    if (!proc) break;
    horas.push({ processoId: proc.id, processoTitulo: proc.titulo, clienteNome: proc.clienteNome || null, descricao: tarefas[i % tarefas.length], data: dataEm(-Math.floor(i * 1.6)), minutos: [30, 45, 60, 90, 120, 150, 180][i % 7], valorHora: 250, custoHora: 90, advogadoId: uid, advogadoNome: nomeAdvogado, deletado: false });
  }
  console.log(`\nApontamentos de horas (${horas.length})`);
  for (const h of horas) { console.log(`  - ${h.data} | ${h.minutos} min | ${h.descricao} | ${h.processoTitulo}`); if (APLICAR) await db.collection('apontamentos_horas').add({ ...h, ...comum }); }

  // 5) Documentos
  console.log(`\nDocumentos de texto (${DOCUMENTOS.length})`);
  for (const [titulo, cliente, html] of DOCUMENTOS) {
    const limpo = limparHtml(html);
    console.log(`  - ${titulo}${cliente ? ` (${cliente})` : ''}`);
    if (APLICAR) await db.collection('documentosEscritorio').add({ titulo, clienteNome: cliente, html: limpo, trecho: textoPuro(limpo).slice(0, 160), ...comum });
  }

  console.log(`\n${APLICAR ? 'Pronto!' : 'Simulacao concluida.'} Clientes: ${CLIENTES.length} | Lancamentos: ${lancs.length} (${nTipo.HONORARIO} honorarios, ${nTipo.DESPESA} despesas, ${nTipo.REEMBOLSO} reembolsos) | Horas: ${horas.length} | Documentos: ${DOCUMENTOS.length}`);
  console.log('Para apagar depois: --limpar');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
