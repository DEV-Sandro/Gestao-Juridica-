const { db } = require('../config/firebase');
const { HONORARIOS_OAB_PADRAO } = require('../data/honorarios-oab-padrao');

function normalizarLinksHonorarios(dados = {}) {
  return Object.keys(dados)
    .sort((primeiro, segundo) => primeiro.localeCompare(segundo, 'pt-BR'))
    .reduce((acc, chave) => {
      const estado = String(chave || '').trim().toUpperCase();
      const link = typeof dados[chave] === 'string' ? dados[chave].trim() : '';

      if (!estado || estado.length !== 2 || !/^https:\/\//i.test(link)) {
        return acc;
      }

      acc[estado] = link;
      return acc;
    }, {});
}

// Padrão embutido (27 UFs) + o que o admin da plataforma configurou no Firestore (tem prioridade).
async function listarLinksHonorarios() {
  let configurados = {};

  try {
    const doc = await db.collection('configuracoes').doc('honorarios').get();
    if (doc.exists) {
      const dados = doc.data() || {};
      const origemLinks =
        dados.linksOAB && typeof dados.linksOAB === 'object' && !Array.isArray(dados.linksOAB)
          ? dados.linksOAB
          : dados;
      configurados = normalizarLinksHonorarios(origemLinks);
    }
  } catch (erro) {
    console.warn('[honorarios] Falha ao ler configuração; usando links padrão:', erro.message);
  }

  return normalizarLinksHonorarios({ ...HONORARIOS_OAB_PADRAO, ...configurados });
}

module.exports = {
  listarLinksHonorarios,
  normalizarLinksHonorarios
};
