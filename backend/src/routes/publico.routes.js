const express = require('express');
const contratacaoService = require('../services/contratacao.service');
const senhaService = require('../services/senha.service');

const router = express.Router();

// Catalogo de planos para a pagina inicial (nao exige login).
router.get('/planos', (req, res) => {
  res.json(contratacaoService.catalogoPublico());
});

// IP de quem esta comprando (o Asaas exige o do cliente, nao o do servidor).
function ipDoCliente(req) {
  const ip = String(req.ip || '').replace(/^::ffff:/, '');
  return ip === '::1' || !ip ? process.env.ASAAS_IP_PADRAO || '127.0.0.1' : ip;
}

router.post('/contratacao', async (req, res, next) => {
  try {
    res.status(201).json(await contratacaoService.iniciarContratacao(req.body, { ip: ipDoCliente(req) }));
  } catch (erro) {
    next(erro);
  }
});

router.post('/auth/esqueci-senha', async (req, res, next) => {
  try {
    res.json(await senhaService.solicitarRedefinicao(req.body));
  } catch (erro) {
    next(erro);
  }
});

module.exports = router;
