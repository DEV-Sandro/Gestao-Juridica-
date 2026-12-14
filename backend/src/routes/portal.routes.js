const express = require('express');
const { authMiddleware } = require('../middlewares/auth.middleware');
const { roleMiddleware } = require('../middlewares/role.middleware');
const portal = require('../services/portal.service');

const router = express.Router();
router.use(authMiddleware, roleMiddleware('CLIENT'));

router.get('/resumo', async (req, res, next) => {
  try {
    res.json(await portal.resumo(req.user));
  } catch (erro) {
    next(erro);
  }
});

router.post('/parcelas/:id/informar-pagamento', async (req, res, next) => {
  try {
    res.json(await portal.informarPagamento(req.user, req.params.id));
  } catch (erro) {
    next(erro);
  }
});

module.exports = router;
