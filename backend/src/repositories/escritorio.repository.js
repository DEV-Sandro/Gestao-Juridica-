const { db } = require('../config/firebase');

const COLLECTION = 'escritorios';

async function buscarPorId(id) {
  if (!id) return null;
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function criar(id, dados) {
  await db.collection(COLLECTION).doc(id).set(dados);
}

async function atualizar(id, dados) {
  await db.collection(COLLECTION).doc(id).set(dados, { merge: true });
}

async function listar() {
  const snapshot = await db.collection(COLLECTION).get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

async function buscarPorAssinaturaAsaas(subscriptionId) {
  if (!subscriptionId) return null;
  const snapshot = await db
    .collection(COLLECTION)
    .where('asaas.subscriptionId', '==', subscriptionId)
    .limit(1)
    .get();
  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return { id: doc.id, ...doc.data() };
}

module.exports = { buscarPorId, criar, atualizar, listar, buscarPorAssinaturaAsaas };
