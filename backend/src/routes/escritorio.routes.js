const express = require('express');
const { authMiddleware } = require('../middlewares/auth.middleware');
const { roleMiddleware } = require('../middlewares/role.middleware');
const conta = require('../services/conta.service');

// Montado em /api/escritorio
const router = express.Router();
router.use(authMiddleware);

router.get('/', roleMiddleware('ADMIN', 'ADVOGADO'), async (req, res, next) => {
  try {
    res.json(await conta.obter(req.user));
  } catch (erro) {
    next(erro);
  }
});

router.put('/', roleMiddleware('ADMIN'), async (req, res, next) => {
  try {
    res.json(await conta.atualizar(req.user, req.body));
  } catch (erro) {
    next(erro);
  }
});

module.exports = router;
