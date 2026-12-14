#!/usr/bin/env node
/**
 * Cria processos de TESTE (cerca de 5 por situacao) para conferir os alertas do sistema.
 *
 *   node scripts/seed-processos-teste.js seu@email.com            -> simulacao (mostra o que criaria)
 *   node scripts/seed-processos-teste.js seu@email.com --aplicar  -> grava no Firestore
 *   node scripts/seed-processos-teste.js seu@email.com --limpar   -> apaga so os criados por este script
 *
 * Use o MESMO ambiente em que a API roda (GOOGLE_APPLICATION_CREDENTIALS + FIREBASE_PROJECT_ID = justapro-teste).
 * Todo registro criado tem o titulo iniciado por "[TESTE]" e o campo seedTeste: true.
 */
const { db } = require('../src/config/firebase');
const { escritorioDoUsuario } = require('../src/services/escritorio.service');

const email = process.argv.slice(2).find((a) => !a.startsWith('--'));
const APLICAR = process.argv.includes('--aplicar');
const LIMPAR = process.argv.includes('--limpar');

const hoje = new Date(); hoje.setHours(12, 0, 0, 0);
const dataEm = (dias) => { const d = new Date(hoje); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); };

const CLIENTES = ['Maria Souza', 'João Pereira', 'Padaria Pão Quente Ltda', 'Ana Beatriz Lima', 'Carlos Eduardo Rocha', 'Transportes Horizonte', 'Fernanda Alves'];
const ASSUNTOS = ['Ação trabalhista', 'Divórcio consensual', 'Cobrança de aluguéis', 'Indenização por danos morais', 'Revisão de benefício INSS', 'Inventário', 'Execução de título', 'Defesa em ação de consumo', 'Usucapião', 'Recuperação de crédito'];

// [rotulo, quantidade, funcao(i) -> campos]
const CENARIOS = [
  ['Atrasado (prazo venceu)', 5, (i) => ({ status: 'Em Andamento', prazo: dataEm(-(i + 1) * 2), categoriaCompromisso: 'PRAZO' })],
  ['Vence hoje / amanhã / esta semana', 5, (i) => ({ status: 'Em Andamento', prazo: dataEm([0, 1, 3, 5, 7][i]), categoriaCompromisso: ['PRAZO', 'AUDIENCIA', 'PRAZO', 'DOCUMENTO', 'EVENTO'][i] })],
  ['Urgente marcado manualmente (prazo distante)', 5, (i) => ({ status: 'Urgente', urgenteManual: true, prazo: dataEm(20 + i * 10), categoriaCompromisso: 'PRAZO' })],
  ['Em andamento com folga (15 a 60 dias)', 5, (i) => ({ status: 'Em Andamento', prazo: dataEm([15, 22, 30, 45, 60][i]), categoriaCompromisso: ['PRAZO', 'AUDIENCIA', 'PRAZO', 'EVENTO', 'DOCUMENTO'][i] })],
  ['Aguardando análise (sem prazo)', 5, () => ({ status: 'Aguardando Análise', prazo: null, categoriaCompromisso: 'PRAZO' })],
  ['Concluído recente', 5, (i) => ({ status: 'Concluído', prazo: dataEm(-(i + 1) * 3), categoriaCompromisso: 'PRAZO' })],
  ['Concluído antigo (deve aparecer como arquivado)', 5, (i) => ({ status: 'Concluído', prazo: dataEm(-(45 + i * 10)), categoriaCompromisso: 'PRAZO' })],
  ['Cancelado ou indeferido', 5, (i) => ({ status: i % 2 ? 'Indeferido' : 'Cancelado', prazo: dataEm(-5 - i), categoriaCompromisso: 'PRAZO' })]
];

async function main() {
  if (!email) { console.error('Informe o e-mail do advogado/admin: node scripts/seed-processos-teste.js seu@email.com [--aplicar | --limpar]'); process.exit(1); }

  const achados = await db.collection('usuarios').where('email', '==', email).limit(1).get();
  if (achados.empty) { console.error(`Usuario com e-mail ${email} nao encontrado em "usuarios".`); process.exit(1); }
  const uid = achados.docs[0].id;
  const escritorioId = achados.docs[0].data().escritorioId || (await escritorioDoUsuario(uid));
  console.log(`Usuario: ${email} (uid ${uid}) | escritorio: ${escritorioId}`);

  if (LIMPAR) {
    const antigos = await db.collection('processos').where('escritorioId', '==', escritorioId).where('seedTeste', '==', true).get();
    for (const doc of antigos.docs) {
      const etapas = await doc.ref.collection('etapas').get();
      for (const e of etapas.docs) await e.ref.delete();
      await doc.ref.delete();
    }
    console.log(`Removidos ${antigos.size} processos de teste.`);
    return;
  }

  console.log(APLICAR ? '*** Gravando ***' : '--- Simulacao (use --aplicar para gravar) ---');
  let total = 0; let n = 0;
  const agora = new Date().toISOString();

  for (const [rotulo, qtd, montar] of CENARIOS) {
    console.log(`\n${rotulo}`);
    for (let i = 0; i < qtd; i++) {
      n += 1;
      const base = montar(i);
      const assunto = ASSUNTOS[(n - 1) % ASSUNTOS.length];
      const cliente = CLIENTES[(n - 1) % CLIENTES.length];
      const titulo = `[TESTE] ${assunto} - ${cliente}`;
      const normalizar = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const doc = {
        titulo, tituloBusca: normalizar(titulo),
        descricao: `Processo de teste (${rotulo}).`,
        clienteNome: cliente, clienteNomeBusca: normalizar(cliente),
        urgenteManual: false, localCompromisso: base.categoriaCompromisso === 'AUDIENCIA' ? 'Fórum Central, sala 3' : '',
        ...base,
        advogadoId: uid, escritorioId, arquivado: false, deletado: false,
        criadoEm: agora, criadoPor: uid, atualizadoEm: agora, atualizadoPor: uid, seedTeste: true
      };
      console.log(`  - ${titulo} | ${doc.status} | prazo ${doc.prazo ?? 'sem prazo'} | ${doc.categoriaCompromisso}`);
      total += 1;
      if (APLICAR) {
        const ref = await db.collection('processos').add(doc);
        // Algumas etapas para testar alertas de etapa (uma vencida e uma proxima) nos processos em andamento.
        if (doc.status === 'Em Andamento' && i % 2 === 0) {
          await ref.collection('etapas').add({ titulo: 'Protocolar manifestação', dataLimite: dataEm(i === 0 ? -1 : 2), tipo: 'PRAZO', local: null, observacao: 'Etapa de teste', urgenteManual: false, status: 'PENDENTE', criadoEm: agora, criadoPor: uid });
        }
      }
    }
  }
  console.log(`\n${APLICAR ? 'Criados' : 'Seriam criados'} ${total} processos de teste. Para apagar depois: --limpar`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
