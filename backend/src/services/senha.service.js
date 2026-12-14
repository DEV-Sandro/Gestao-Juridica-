const { z } = require('zod');
const { admin } = require('../config/firebase');
const emailService = require('./email.service');
const templates = require('../emails/templates');

const schema = z.object({ email: z.string().trim().email().max(200) });

// Resposta sempre igual, exista ou nao a conta (evita descobrir quem e cliente).
const RESPOSTA_PADRAO = {
  mensagem: 'Se este e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.'
};

function extrairCodigo(link) {
  try {
    return new URL(link).searchParams.get('oobCode');
  } catch {
    return null;
  }
}

async function solicitarRedefinicao(payload) {
  const parse = schema.safeParse(payload || {});
  if (!parse.success) return RESPOSTA_PADRAO;

  const email = parse.data.email.toLowerCase();
  try {
    const usuario = await admin.auth().getUserByEmail(email);
    if (usuario.disabled) return RESPOSTA_PADRAO;

    const linkFirebase = await admin.auth().generatePasswordResetLink(email);
    const codigo = extrairCodigo(linkFirebase);
    if (!codigo) return RESPOSTA_PADRAO;

    const baseUrl = emailService.urlBase();
    const link = `${baseUrl}/redefinir-senha?oobCode=${encodeURIComponent(codigo)}`;
    const modelo = templates.redefinirSenha({ baseUrl, link });
    await emailService.enviar({ para: email, assunto: modelo.assunto, html: modelo.html, texto: modelo.texto });
  } catch (erro) {
    if (erro.code !== 'auth/user-not-found') {
      console.error('[senha.service] falha ao solicitar redefinicao:', erro.code || erro.message);
    }
  }
  return RESPOSTA_PADRAO;
}

module.exports = { solicitarRedefinicao, RESPOSTA_PADRAO };
