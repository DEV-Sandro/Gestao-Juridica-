#!/usr/bin/env node
/**
 * Diagnostico: mostra em qual projeto do Firebase este terminal esta conectado,
 * quais usuarios existem, o escritorio de cada um e quantos processos cada escritorio tem.
 *
 *   node scripts/diagnosticar-processos.js
 */
const { db } = require('../src/config/firebase');
const { escritorioDoUsuario } = require('../src/services/escritorio.service');

async function main() {
  console.log('Projeto (FIREBASE_PROJECT_ID):', process.env.FIREBASE_PROJECT_ID || '(nao definido)');
  console.log('Credencial:', process.env.GOOGLE_APPLICATION_CREDENTIALS || '(nao definida)');

  const usuarios = await db.collection('usuarios').get();
  console.log(`\nUsuarios encontrados: ${usuarios.size}`);
  for (const doc of usuarios.docs) {
    const u = doc.data();
    const esc = await escritorioDoUsuario(doc.id);
    console.log(`- ${u.email || '(sem email)'} | role ${u.role} | uid ${doc.id} | escritorio ${esc}`);
  }

  const processos = await db.collection('processos').get();
  const porEscritorio = new Map();
  let deletados = 0;
  for (const doc of processos.docs) {
    const p = doc.data();
    if (p.deletado) { deletados += 1; continue; }
    const chave = p.escritorioId || '(sem escritorioId)';
    porEscritorio.set(chave, (porEscritorio.get(chave) || 0) + 1);
  }
  console.log(`\nProcessos na colecao: ${processos.size} (deletados: ${deletados})`);
  for (const [esc, qtd] of porEscritorio) console.log(`- escritorio ${esc}: ${qtd} processos`);

  // Demais modulos: quantos registros (nao apagados) cada escritorio tem.
  for (const colecao of ['clientes', 'lancamentos', 'apontamentos_horas', 'documentosEscritorio']) {
    const snap = await db.collection(colecao).get();
    const contagem = new Map();
    for (const doc of snap.docs) {
      const d = doc.data();
      if (d.deletado || d.ativo === false) continue;
      const chave = d.escritorioId || '(sem escritorioId)';
      contagem.set(chave, (contagem.get(chave) || 0) + 1);
    }
    console.log(`\n${colecao}: ${snap.size} na colecao`);
    if (!contagem.size) console.log('- nenhum registro');
    for (const [esc, qtd] of contagem) console.log(`- escritorio ${esc}: ${qtd}`);
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
