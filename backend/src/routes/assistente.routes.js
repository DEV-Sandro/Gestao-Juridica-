const express = require('express');
const { authMiddleware } = require('../middlewares/auth.middleware');
const { roleMiddleware } = require('../middlewares/role.middleware');
const assistenteService = require('../services/assistente.service');

const router = express.Router();
router.use(authMiddleware);
router.use(roleMiddleware('ADMIN', 'ADVOGADO'));

// Central do Assistente: pendências do escritório já organizadas, com a ação para resolver cada uma.
router.get('/', async (req, res, next) => {
  try {
    res.json(await assistenteService.obterCentral(req.user));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
