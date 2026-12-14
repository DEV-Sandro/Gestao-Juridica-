const crypto = require('crypto');
const express = require('express');
const { db } = require('../config/firebase');
const assinatura = require('../services/assinatura.service');

const router = express.Router();

function tokenValido(recebido) {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN || '';
  if (!esperado || !recebido) return false;
  const a = Buffer.from(String(recebido));
  const b = Buffer.from(esperado);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Cada evento do Asaas tem um id: gravamos com create() para aplicar uma unica vez.
async function registrarEventoProcessado(eventoId) {
  try {
    await db.collection('webhookEventos').doc(String(eventoId)).create({ recebidoEm: new Date().toISOString() });
    return true;
  } catch (erro) {
    if (erro.code === 6 || /already exists/i.test(erro.message || '')) return false;
    throw erro;
  }
}

router.post('/webhooks/asaas', async (req, res) => {
  if (!process.env.ASAAS_WEBHOOK_TOKEN) {
    return res.status(503).json({ mensagem: 'Webhook não configurado.' });
  }
  if (!tokenValido(req.headers['asaas-access-token'])) {
    return res.status(401).json({ mensagem: 'Não autorizado.' });
  }
  try {
    const resultado = await assinatura.processarWebhookAsaas(req.body, registrarEventoProcessado);
    return res.status(200).json({ ok: true, ...resultado });
  } catch (erro) {
    console.error('[webhook asaas] falha:', erro.message);
    // 500 faz o Asaas tentar de novo mais tarde.
    return res.status(500).json({ mensagem: 'Falha ao processar evento.' });
  }
});

module.exports = router;
