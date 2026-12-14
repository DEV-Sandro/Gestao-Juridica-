const express = require('express');
const legislacaoService = require('../services/legislacao.service');
const { authMiddleware } = require('../middlewares/auth.middleware');
const { roleMiddleware } = require('../middlewares/role.middleware');

const router = express.Router();

router.use(authMiddleware);
router.use(roleMiddleware('ADMIN', 'ADVOGADO'));

// GET /api/legislacao/:id  → texto limpo de uma norma do catálogo (lista fechada).
router.get('/:id', async (req, res, next) => {
  try {
    const dados = await legislacaoService.obterLei(req.params.id);
    res.set('Cache-Control', 'private, max-age=3600');
    res.json(dados);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ mensagem: err.message });
    }
    next(err);
  }
});

module.exports = router;
