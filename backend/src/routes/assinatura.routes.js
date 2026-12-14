const express = require('express');
const { authMiddleware } = require('../middlewares/auth.middleware');
const { roleMiddleware } = require('../middlewares/role.middleware');
const assinatura = require('../services/assinatura.service');
const { planosPublicos } = require('../config/planos');

// Montado em /api/assinatura
const router = express.Router();
router.use(authMiddleware);

router.get('/', roleMiddleware('ADMIN', 'ADVOGADO'), async (req, res, next) => {
  try {
    res.json({ conta: await assinatura.resumoDaConta(req.user.escritorioId), planos: planosPublicos() });
  } catch (erro) {
    next(erro);
  }
});

router.post('/iniciar', roleMiddleware('ADMIN'), async (req, res, next) => {
  try {
    res.status(201).json(await assinatura.iniciarAssinatura(req.user, req.body || {}));
  } catch (erro) {
    next(erro);
  }
});

router.post('/cancelar-cobranca-automatica', roleMiddleware('ADMIN'), async (req, res, next) => {
  try {
    res.json(await assinatura.cancelarCobrancaAutomatica(req.user));
  } catch (erro) {
    next(erro);
  }
});

module.exports = router;
