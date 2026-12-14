// Envio de e-mails transacionais via Resend (API REST, sem dependencia extra).
// Variaveis:
//   RESEND_API_KEY  chave da API (sem ela, o link e apenas registrado no log)
//   MAIL_FROM       remetente verificado, ex.: "JustaPro <nao-responda@seudominio.com.br>"
//   MAIL_REPLY_TO   (opcional) endereco para respostas
const TIMEOUT_MS = 12000;

function configurado() {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

async function enviar({ para, assunto, html, texto }) {
  if (!para || !assunto || !html) throw new Error('EMAIL_INVALIDO');

  if (!configurado()) {
    // Sem provedor configurado (ambiente local): nao envia, nao quebra o fluxo.
    console.warn(`[email] RESEND_API_KEY/MAIL_FROM ausentes. E-mail "${assunto}" para ${para} nao enviado.`);
    return { enviado: false, motivo: 'NAO_CONFIGURADO' };
  }

  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  try {
    const resposta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [para],
        subject: assunto,
        html,
        text: texto,
        reply_to: process.env.MAIL_REPLY_TO || undefined
      }),
      signal: controle.signal
    });

    if (!resposta.ok) {
      const detalhe = await resposta.text().catch(() => '');
      console.error(`[email] Resend respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`);
      return { enviado: false, motivo: `HTTP_${resposta.status}` };
    }
    return { enviado: true };
  } catch (erro) {
    console.error('[email] Falha ao enviar:', erro.message);
    return { enviado: false, motivo: 'ERRO_REDE' };
  } finally {
    clearTimeout(timer);
  }
}

function urlBase() {
  return (process.env.FRONTEND_URL || 'http://localhost:4200').replace(/\/+$/, '');
}

module.exports = { configurado, enviar, urlBase };
