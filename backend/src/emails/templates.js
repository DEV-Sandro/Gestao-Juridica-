// Modelos de e-mail transacional do JustaPro.
// HTML com tabelas e CSS inline para funcionar em Gmail, Outlook e celulares.
const COR_PRIMARIA = '#1458bd';
const COR_ESCURA = '#0a2c60';
const COR_TEXTO = '#142b49';
const COR_SUAVE = '#526782';
const COR_FUNDO = '#f5f8fc';

function escapar(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function urlSegura(url) {
  return /^https?:\/\//i.test(String(url || '')) ? String(url) : '#';
}

function layout({ baseUrl, preheader, titulo, corpoHtml, botao, rodapeExtra }) {
  const logo = `${baseUrl}/assets/email-logo-branco.png`;
  const botaoHtml = botao
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:28px 0 8px;">
         <tr><td style="border-radius:10px;background:${COR_PRIMARIA};">
           <a href="${escapar(urlSegura(botao.url))}" target="_blank" rel="noopener noreferrer"
              style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">
             ${escapar(botao.texto)}
           </a>
         </td></tr>
       </table>
       <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:${COR_SUAVE};">
         Se o botão não funcionar, copie e cole este endereço no navegador:<br />
         <a href="${escapar(urlSegura(botao.url))}" style="color:${COR_PRIMARIA};word-break:break-all;">${escapar(botao.url)}</a>
       </p>`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light only" />
<title>${escapar(titulo)}</title>
</head>
<body style="margin:0;padding:0;background:${COR_FUNDO};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COR_FUNDO};">${escapar(preheader || '')}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${COR_FUNDO};padding:24px 12px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe5f1;">
      <tr><td style="background:${COR_ESCURA};background-image:linear-gradient(135deg,#1463d4,${COR_ESCURA});padding:28px 32px;" align="left">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
          <td style="padding-right:14px;"><img src="${escapar(logo)}" width="38" height="42" alt="" style="display:block;border:0;" /></td>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">JustaPro</td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:36px 32px 28px;font-family:Arial,Helvetica,sans-serif;color:${COR_TEXTO};">
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:${COR_TEXTO};">${escapar(titulo)}</h1>
        ${corpoHtml}
        ${botaoHtml}
      </td></tr>
      <tr><td style="padding:20px 32px 28px;border-top:1px solid #e7eef7;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:${COR_SUAVE};">
        ${rodapeExtra ? `<p style="margin:0 0 8px;">${rodapeExtra}</p>` : ''}
        <p style="margin:0;">Você recebeu este e-mail porque seu endereço foi usado no JustaPro. Se não reconhece esta ação, ignore esta mensagem; nada será alterado.</p>
        <p style="margin:8px 0 0;"><a href="${escapar(baseUrl)}/politica-de-privacidade" style="color:${COR_SUAVE};">Privacidade</a> &nbsp;·&nbsp; <a href="${escapar(baseUrl)}/termos-de-servico" style="color:${COR_SUAVE};">Termos</a> &nbsp;·&nbsp; <a href="${escapar(baseUrl)}/ajuda" style="color:${COR_SUAVE};">Ajuda</a></p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function p(texto) {
  return `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${COR_TEXTO};">${texto}</p>`;
}

function textoSimples(linhas) {
  return linhas.filter((linha) => linha !== null && linha !== undefined).join('\n\n');
}

function conviteEquipe({ baseUrl, nomeConvidado, nomeEscritorio, convidadoPor, link, papel, validadeDias = 7 }) {
  const papelTexto = papel === 'ADMIN' ? 'administrador' : papel === 'CLIENT' ? 'cliente' : 'advogado';
  const titulo = `Você foi convidado para ${nomeEscritorio || 'um escritório'} no JustaPro`;
  const corpoHtml =
    p(`Olá, <strong>${escapar(nomeConvidado)}</strong>.`) +
    p(`${escapar(convidadoPor || 'A equipe')} convidou você para acessar o <strong>${escapar(nomeEscritorio || 'escritório')}</strong> como ${escapar(papelTexto)}. Crie sua senha para ativar o acesso.`) +
    p(`Este convite vale por ${validadeDias} dias e só pode ser usado uma vez.`);
  return {
    assunto: titulo,
    html: layout({ baseUrl, preheader: 'Crie sua senha e ative seu acesso.', titulo, corpoHtml, botao: { texto: 'Ativar meu acesso', url: link } }),
    texto: textoSimples([`Olá, ${nomeConvidado}.`, `${convidadoPor || 'A equipe'} convidou você para o ${nomeEscritorio || 'escritório'} no JustaPro, como ${papelTexto}.`, `Ative seu acesso (vale por ${validadeDias} dias): ${link}`])
  };
}

function conviteClientePortal({ baseUrl, nomeCliente, nomeEscritorio, link, validadeDias = 7 }) {
  const titulo = `${nomeEscritorio || 'Seu escritório'} liberou seu acesso ao portal do cliente`;
  const corpoHtml =
    p(`Olá, <strong>${escapar(nomeCliente)}</strong>.`) +
    p(`O <strong>${escapar(nomeEscritorio || 'escritório')}</strong> criou um acesso para você acompanhar seus pagamentos e o andamento do seu caso de forma simples e segura.`) +
    p(`Crie sua senha para entrar. O convite vale por ${validadeDias} dias.`);
  return {
    assunto: titulo,
    html: layout({ baseUrl, preheader: 'Acompanhe pagamentos e andamento do seu caso.', titulo, corpoHtml, botao: { texto: 'Criar minha senha', url: link } }),
    texto: textoSimples([`Olá, ${nomeCliente}.`, `${nomeEscritorio || 'Seu escritório'} liberou seu acesso ao portal do cliente do JustaPro.`, `Crie sua senha (vale por ${validadeDias} dias): ${link}`])
  };
}

function boasVindasNovoEscritorio({ baseUrl, nomeResponsavel, nomeEscritorio, link, diasTeste, comCartao = false }) {
  const titulo = 'Bem-vindo ao JustaPro! Vamos ativar o seu escritório';
  const corpoHtml =
    p(`Olá, <strong>${escapar(nomeResponsavel)}</strong>.`) +
    p(`O espaço do <strong>${escapar(nomeEscritorio)}</strong> está reservado. Crie sua senha para entrar como administrador e comece o seu teste grátis de <strong>${diasTeste} dias</strong>.${comCartao ? ' O cartão que você cadastrou foi apenas validado: nada foi cobrado, e você pode cancelar a cobrança automática a qualquer momento na tela Assinatura.' : ''}`) +
    p('Depois de entrar, você cadastra clientes e processos e convida sua equipe. Só você, como administrador, convida novos usuários.');
  return {
    assunto: titulo,
    html: layout({ baseUrl, preheader: `Seu teste grátis de ${diasTeste} dias começa ao criar a senha.`, titulo, corpoHtml, botao: { texto: 'Criar senha e entrar', url: link } }),
    texto: textoSimples([`Olá, ${nomeResponsavel}.`, `O espaço do ${nomeEscritorio} no JustaPro está pronto. Crie sua senha para começar o teste grátis de ${diasTeste} dias: ${link}`])
  };
}

function redefinirSenha({ baseUrl, link, validadeHoras = 1 }) {
  const titulo = 'Redefinir sua senha do JustaPro';
  const corpoHtml =
    p('Recebemos um pedido para redefinir a senha da sua conta.') +
    p(`Clique no botão abaixo para escolher uma nova senha. O link vale por ${validadeHoras} hora e só pode ser usado uma vez.`) +
    p('Se você não pediu isso, pode ignorar este e-mail com tranquilidade: sua senha atual continua valendo.');
  return {
    assunto: titulo,
    html: layout({ baseUrl, preheader: 'Escolha uma nova senha.', titulo, corpoHtml, botao: { texto: 'Escolher nova senha', url: link } }),
    texto: textoSimples(['Recebemos um pedido para redefinir a senha da sua conta do JustaPro.', `Escolha uma nova senha (o link vale por ${validadeHoras} hora): ${link}`, 'Se você não pediu isso, ignore este e-mail.'])
  };
}

function senhaAlterada({ baseUrl }) {
  const titulo = 'Sua senha do JustaPro foi alterada';
  const corpoHtml =
    p('A senha da sua conta acabou de ser alterada.') +
    p('Se foi você, não precisa fazer nada. Se não reconhece essa alteração, redefina a senha agora e fale com o suporte.');
  return {
    assunto: titulo,
    html: layout({ baseUrl, preheader: 'Confirmação de segurança.', titulo, corpoHtml, botao: { texto: 'Redefinir senha', url: `${baseUrl}/esqueci-senha` } }),
    texto: textoSimples(['A senha da sua conta do JustaPro foi alterada.', `Se não foi você, redefina agora: ${baseUrl}/esqueci-senha`])
  };
}

function assinaturaConfirmada({ baseUrl, nomeEscritorio, planoNome }) {
  const titulo = 'Pagamento confirmado. Obrigado!';
  const corpoHtml =
    p(`A assinatura do <strong>${escapar(nomeEscritorio)}</strong> no plano <strong>${escapar(planoNome)}</strong> está ativa.`) +
    p('Você pode acompanhar plano, vagas de equipe e cobranças na página Assinatura, dentro do sistema.');
  return {
    assunto: titulo,
    html: layout({ baseUrl, preheader: 'Sua assinatura está ativa.', titulo, corpoHtml, botao: { texto: 'Abrir o JustaPro', url: `${baseUrl}/login` } }),
    texto: textoSimples([`A assinatura do ${nomeEscritorio} (${planoNome}) está ativa.`, `Acesse: ${baseUrl}/login`])
  };
}

module.exports = {
  escapar,
  conviteEquipe,
  conviteClientePortal,
  boasVindasNovoEscritorio,
  redefinirSenha,
  senhaAlterada,
  assinaturaConfirmada
};
