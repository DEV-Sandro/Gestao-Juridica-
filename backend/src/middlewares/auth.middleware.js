const { admin, db } = require('../config/firebase');
const { escritorioDoUsuario } = require('../services/escritorio.service');
const { obterEscritorio, calcularAcesso } = require('../services/assinatura.service');

// Rotas que continuam acessiveis mesmo com a assinatura vencida, para o
// administrador conseguir regularizar e qualquer usuario conseguir falar com o suporte.
const ROTAS_LIBERADAS_SEM_ASSINATURA = [
  /^\/api\/me(\/|$)/,
  /^\/api\/assinatura(\/|$)/,
  /^\/api\/suporte(\/|$)/
];

function uidsDaPlataforma() {
  return (process.env.PLATFORM_ADMIN_UIDS || process.env.PLATFORM_SUPPORT_UIDS || '')
    .split(',')
    .map((uid) => uid.trim())
    .filter(Boolean);
}

function ehAdminDaPlataforma(uid) {
  return uidsDaPlataforma().includes(uid);
}

async function authMiddleware(req, res, next) {
  // Varios routers aplicam este middleware em sequencia; autentica so uma vez por requisicao.
  if (req.user) return next();
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        mensagem: 'Não autorizado'
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = await admin.auth().verifyIdToken(token);

    const userDoc = await db.collection('usuarios').doc(decoded.uid).get();
    const userData = userDoc.exists ? userDoc.data() : {};
    if (userData.ativo === false) return res.status(403).json({ mensagem: 'Usuario desativado.' });
    const escritorioId = await escritorioDoUsuario(decoded.uid);
    const platformAdmin = ehAdminDaPlataforma(decoded.uid);

    req.user = {
      uid: decoded.uid,
      email: decoded.email || null,
      displayName: userData.displayName || decoded.name || null,
      photoURL: userData.photoURL || decoded.picture || null,
      role: userData.role || 'CLIENT',
      escritorioId,
      clienteId: userData.clienteId || null,
      platformAdmin
    };

    // Bloqueio por assinatura. O dono da plataforma nunca fica preso do lado de fora.
    if (!platformAdmin) {
      const rotaLiberada = ROTAS_LIBERADAS_SEM_ASSINATURA.some((padrao) => padrao.test(req.originalUrl.split('?')[0]));
      if (!rotaLiberada) {
        const escritorio = await obterEscritorio(escritorioId);
        const acesso = calcularAcesso(escritorio);
        if (!acesso.permitido) {
          return res.status(402).json({
            codigo: 'ASSINATURA_INATIVA',
            status: acesso.status,
            mensagem: acesso.motivo,
            podeRegularizar: req.user.role === 'ADMIN'
          });
        }
      }
    }

    next();
  } catch (error) {
    return res.status(401).json({
      mensagem: 'Token inválido ou expirado'
    });
  }
}

function platformAdminMiddleware(req, res, next) {
  if (!req.user?.platformAdmin) {
    return res.status(403).json({ mensagem: 'Acesso negado' });
  }
  next();
}

module.exports = {
  authMiddleware,
  platformAdminMiddleware,
  ehAdminDaPlataforma
};
