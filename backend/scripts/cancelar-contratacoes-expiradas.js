#!/usr/bin/env node
/**
 * Cancela no Asaas as assinaturas de teste (com cartao) cujo convite expirou sem a pessoa ativar a conta.
 * Sem isso, um cartao validado no cadastro seria cobrado no 8o dia por uma conta que nunca foi usada.
 *
 *   node scripts/cancelar-contratacoes-expiradas.js            -> simulacao (so lista)
 *   node scripts/cancelar-contratacoes-expiradas.js --aplicar  -> cancela de verdade
 *
 * Em producao: rodar todo dia (Cloud Scheduler + Cloud Run Job, ou o agendador que preferir).
 * Requer o mesmo ambiente da API (credenciais Firebase + ASAAS_API_KEY / ASAAS_BASE_URL).
 */
const { db } = require('../src/config/firebase');
const asaas = require('../src/services/asaas.client');

const APLICAR = process.argv.includes('--aplicar');

async function main() {
  if (APLICAR && !asaas.configurado()) {
    console.error('Defina ASAAS_API_KEY (e ASAAS_BASE_URL) para cancelar de verdade.');
    process.exit(1);
  }
  const agora = Date.now();
  const snap = await db.collection('convitesEquipe').where('tipo', '==', 'NOVO_ESCRITORIO').where('status', 'in', ['PENDING', 'EXPIRED']).get();
  const alvos = snap.docs.filter((doc) => {
    const c = doc.data();
    return c.assinaturaTeste?.subscriptionId && !c.assinaturaTeste.canceladaEm && new Date(c.expiresAt).getTime() < agora;
  });

  console.log(`${alvos.length} assinatura(s) de teste sem ativacao.`);
  for (const doc of alvos) {
    const c = doc.data();
    const id = c.assinaturaTeste.subscriptionId;
    console.log(`- ${c.email} · assinatura ${id} · convite expirou em ${c.expiresAt}`);
    if (!APLICAR) continue;
    try {
      await asaas.cancelarAssinatura(id);
    } catch (erro) {
      if (!(erro.message === 'ASAAS_ERRO' && erro.status === 404)) {
        console.error(`  falhou (${erro.message}); tentará de novo na próxima execução.`);
        continue;
      }
    }
    await doc.ref.set(
      { status: 'EXPIRED', assinaturaTeste: { ...c.assinaturaTeste, canceladaEm: new Date().toISOString() }, atualizadoEm: new Date().toISOString() },
      { merge: true }
    );
    console.log('  cancelada.');
  }
  if (!APLICAR && alvos.length) console.log('\nSimulação. Use --aplicar para cancelar.');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e.message); process.exit(1); });
