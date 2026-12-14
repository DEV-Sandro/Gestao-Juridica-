#!/usr/bin/env node
/**
 * Migracao unica: grava `escritorioId` nos registros antigos e cria o documento
 * `escritorios/{id}` dos escritorios que ja existiam (status ATIVO, sem cobranca).
 *
 * POR PADRAO NAO ALTERA NADA (simulacao). Para gravar de verdade:
 *   node scripts/migrar-escritorio-id.js --aplicar
 *
 * Rode ANTES de publicar a nova versao da API. Antes de aplicar, faca um backup do Firestore.
 * Requer credenciais (gcloud auth application-default login) e GOOGLE_CLOUD_PROJECT.
 */
const { db } = require('../src/config/firebase');
const { escritorioDoUsuario } = require('../src/services/escritorio.service');

const APLICAR = process.argv.includes('--aplicar');
const COLECOES = ['clientes', 'processos', 'lancamentos', 'apontamentos_horas', 'modelosDocumento'];

async function main() {
  console.log(APLICAR ? '*** MODO APLICAR: gravando alteracoes ***' : '--- Simulacao (nada sera gravado). Use --aplicar para gravar. ---');

  // 1) Usuarios sem escritorioId
  const usuarios = await db.collection('usuarios').get();
  const escritorios = new Map(); // id -> { nome, email }
  let usuariosAtualizados = 0;

  for (const doc of usuarios.docs) {
    const dados = doc.data();
    const escritorioId = dados.escritorioId || (await escritorioDoUsuario(doc.id));
    if (!dados.escritorioId) {
      usuariosAtualizados += 1;
      if (APLICAR) await doc.ref.set({ escritorioId }, { merge: true });
    }
    if (dados.role !== 'CLIENT' && !escritorios.has(escritorioId)) {
      escritorios.set(escritorioId, { nome: null, email: null });
    }
    if (dados.role === 'ADMIN' && doc.id === escritorioId) {
      escritorios.set(escritorioId, { nome: dados.displayName ? `Escritório de ${dados.displayName}` : null, email: dados.email || null });
    }
  }
  console.log(`Usuarios sem escritorioId: ${usuariosAtualizados}`);

  // 2) Documentos de escritorio que ainda nao existem
  let escritoriosCriados = 0;
  for (const [id, info] of escritorios.entries()) {
    const ref = db.collection('escritorios').doc(id);
    if ((await ref.get()).exists) continue;
    escritoriosCriados += 1;
    const agora = new Date().toISOString();
    if (APLICAR) {
      await ref.set({
        nome: info.nome || 'Meu escritório',
        emailResponsavel: info.email,
        responsavelUid: id,
        status: 'ATIVO', // clientes antigos seguem liberados; a plataforma pode ajustar depois
        plano: 'ESCRITORIO',
        limiteUsuarios: 5,
        legadoMigrado: true,
        criadoEm: agora,
        atualizadoEm: agora
      });
    }
  }
  console.log(`Documentos de escritorio a criar: ${escritoriosCriados}`);

  // 3) Registros de cada colecao
  for (const nome of COLECOES) {
    const snapshot = await db.collection(nome).get();
    let atualizar = 0;
    let semAutor = 0;
    for (const doc of snapshot.docs) {
      const dados = doc.data();
      if (dados.escritorioId) continue;
      const autor = dados.criadoPor || dados.advogadoId;
      const escritorioId = autor ? await escritorioDoUsuario(autor) : null;
      if (!escritorioId) {
        semAutor += 1;
        continue;
      }
      atualizar += 1;
      if (APLICAR) await doc.ref.set({ escritorioId }, { merge: true });
    }
    console.log(`${nome}: ${atualizar} a atualizar, ${semAutor} sem autor identificavel (ficam indisponiveis)`);
  }

  console.log(APLICAR ? 'Concluido.' : 'Simulacao concluida.');
}

main().then(() => process.exit(0)).catch((erro) => {
  console.error('Falhou:', erro);
  process.exit(1);
});
