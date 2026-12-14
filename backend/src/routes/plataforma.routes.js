const express = require('express');
const { authMiddleware, platformAdminMiddleware } = require('../middlewares/auth.middleware');
const plataforma = require('../services/plataforma.service');

const router = express.Router();
router.use(authMiddleware, platformAdminMiddleware);

const rota = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (erro) {
    next(erro);
  }
};

router.get('/resumo', rota(() => plataforma.resumo()));
router.get('/escritorios', rota(() => plataforma.listarEscritorios()));
router.get('/escritorios/:id', rota((req) => plataforma.detalharEscritorio(req.params.id)));
router.put('/escritorios/:id', rota((req) => plataforma.atualizarEscritorio(req.params.id, req.body || {}, req.user)));
router.post('/escritorios', rota((req) => plataforma.criarEscritorioManual(req.body || {}, req.user)));
router.put('/escritorios/:id/usuarios/:uid', rota((req) =>
  plataforma.alterarAcessoUsuario(req.params.id, req.params.uid, req.body?.ativo === true, req.user)));
router.post('/escritorios/:id/convites/:conviteId/reenviar', rota((req) =>
  plataforma.reenviarConvite(req.params.id, req.params.conviteId, req.user)));

module.exports = router;
