function notFoundMiddleware(req, res, next) {
  return res.status(404).json({
    mensagem: 'Rota não encontrada'
  });
}

function errorMiddleware(error, req, res, next) {
  console.error('Erro interno:', error);

  if (error.message === 'TOKEN_OBRIGATORIO') {
    return res.status(401).json({
      mensagem: 'Token obrigatório'
    });
  }

  if (error.code === 'auth/id-token-expired') {
    return res.status(401).json({
      mensagem: 'Token expirado'
    });
  }

  if (error.code === 'auth/argument-error' || error.code === 'auth/invalid-id-token') {
    return res.status(403).json({
      mensagem: 'Token inválido'
    });
  }

  if (error.message === 'PROCESSO_NAO_ENCONTRADO') {
    return res.status(404).json({
      mensagem: 'Processo não encontrado'
    });
  }

  if (error.message === 'LANCAMENTO_NAO_ENCONTRADO' || error.message === 'APONTAMENTO_NAO_ENCONTRADO') {
    return res.status(404).json({ mensagem: 'Registro financeiro não encontrado.' });
  }

  if (error.message === 'VALIDACAO_LANCAMENTO' || error.message === 'VALIDACAO_APONTAMENTO') {
    return res.status(400).json({ mensagem: 'Confira os dados financeiros e tente novamente.' });
  }

  if (error.message === 'PRAZO_NAO_CADASTRADO') {
    return res.status(400).json({ mensagem: 'Cadastre a data do prazo antes de confirmá-la.' });
  }

  if (error.message === 'ACESSO_NEGADO') {
    return res.status(403).json({
      mensagem: 'Acesso negado'
    });
  }

  if (error.message === 'VALIDACAO_FALHOU') {
    return res.status(400).json({
      mensagem: 'Dados inválidos'
    });
  }

  if (error.message === 'EMAIL_JA_EXISTE') {
    return res.status(409).json({
      mensagem: 'Já existe um usuário com esse e-mail'
    });
  }

  if (error.message === 'NAO_PODE_REMOVER_A_SI_MESMO') {
    return res.status(400).json({
      mensagem: 'Você não pode remover seu próprio usuário'
    });
  }

  if (error.message === 'VALIDACAO_PERFIL') {
    return res.status(400).json({
      mensagem:
        Array.isArray(error.details) && error.details.length > 0
          ? error.details[0]
          : 'Dados de perfil invalidos'
    });
  }

  if (error.message === 'VALIDACAO_CLIENTE') {
    return res.status(400).json({
      mensagem:
        Array.isArray(error.details) && error.details.length > 0
          ? error.details[0]
          : 'Dados do cliente invalidos.'
    });
  }

  if (error.message === 'CLIENTE_NAO_ENCONTRADO') {
    return res.status(404).json({
      mensagem: 'Cliente nao encontrado.'
    });
  }

  if (error.message === 'ORCAMENTO_NAO_ENCONTRADO') {
    return res.status(404).json({
      mensagem: 'Nenhum orcamento foi encontrado para este processo.'
    });
  }

  if (error.message === 'ORCAMENTO_NAO_ACEITO') {
    return res.status(409).json({
      mensagem: 'O orcamento precisa estar aceito antes da conversao em contrato.'
    });
  }

  if (error.message === 'VALIDACAO_CONVITE') {
    return res.status(400).json({
      mensagem:
        Array.isArray(error.details) && error.details.length > 0
          ? error.details[0]
          : 'Dados do convite invalidos.'
    });
  }

  if (error.message === 'CONVITE_INVALIDO') {
    return res.status(404).json({
      mensagem: 'Este convite nao e valido.'
    });
  }

  if (error.message === 'CONVITE_EXPIRADO') {
    return res.status(410).json({
      mensagem: 'Este convite expirou. Solicite um novo link ao administrador.'
    });
  }

  if (error.message === 'CONVITE_JA_UTILIZADO') {
    return res.status(409).json({
      mensagem: 'Este convite ja foi utilizado.'
    });
  }

  if (error.message === 'LIMITE_USUARIOS') {
    return res.status(409).json({
      codigo: 'LIMITE_USUARIOS',
      mensagem: `O plano do escritório permite até ${error.limite} usuário(s). Faça upgrade para convidar mais pessoas.`
    });
  }

  if (error.message === 'ASSINATURA_INATIVA') {
    return res.status(402).json({ codigo: 'ASSINATURA_INATIVA', mensagem: 'A assinatura do escritório não está ativa.' });
  }

  if (error.message === 'ASAAS_NAO_CONFIGURADO') {
    return res.status(503).json({ mensagem: 'O pagamento online ainda não está disponível. Fale com o suporte.' });
  }

  if (error.message === 'ASAAS_FALHA') {
    return res.status(502).json({ mensagem: 'Não foi possível falar com o provedor de pagamento agora. Tente novamente em instantes.' });
  }

  if (error.message === 'ASAAS_ERRO') {
    const detalhe = Array.isArray(error.details) && error.details[0] ? error.details[0] : null;
    return res.status(error.status >= 400 && error.status < 500 ? 400 : 502).json({
      mensagem: detalhe || 'O provedor de pagamento não aceitou a solicitação. Confira os dados e tente novamente.'
    });
  }

  if (error.message === 'ASSINATURA_JA_AGENDADA') {
    return res.status(409).json({
      mensagem: 'Seu teste já tem cobrança automática agendada no cartão. Não é preciso assinar de novo; se preferir não continuar, cancele a cobrança automática.'
    });
  }

  if (error.message === 'COBRANCA_AUTOMATICA_INEXISTENTE') {
    return res.status(404).json({ mensagem: 'Este escritório não tem cobrança automática para cancelar.' });
  }

  if (error.message === 'ASSINATURA_JA_ATIVA') {
    return res.status(409).json({ mensagem: 'Este escritório já possui uma assinatura ativa.' });
  }

  if (error.message === 'ESCRITORIO_NAO_ENCONTRADO') {
    return res.status(404).json({ mensagem: 'Escritório não encontrado.' });
  }

  if (error.message === 'CLIENTE_JA_TEM_ACESSO') {
    return res.status(409).json({ mensagem: 'Este cliente já tem acesso ao portal.' });
  }

  if (
    ['VALIDACAO_ASSINATURA', 'VALIDACAO_CONTRATACAO', 'VALIDACAO_PLATAFORMA', 'VALIDACAO_CONTA'].includes(error.message)
  ) {
    return res.status(400).json({
      mensagem: Array.isArray(error.details) && error.details.length > 0 ? error.details[0] : 'Dados inválidos.'
    });
  }

  if (error.message === 'AVATAR_VAZIO') {
    return res.status(400).json({
      mensagem: 'Nenhuma imagem foi recebida. Selecione um arquivo JPG, PNG ou WEBP.'
    });
  }

  if (error.message === 'AVATAR_MUITO_GRANDE') {
    return res.status(413).json({
      mensagem: 'A imagem excede o limite de 5MB.'
    });
  }

  if (error.message === 'AVATAR_FORMATO_INVALIDO') {
    return res.status(415).json({
      mensagem: 'Formato invalido. Use JPG, PNG ou WEBP.'
    });
  }

  if (error.message === 'FIREBASE_STORAGE_BUCKET_INVALIDO') {
    return res.status(502).json({
      mensagem:
        'O bucket do Firebase Storage configurado para o backend nao existe. Confirme no console se o bucket padrao do projeto usa o formato PROJECT_ID.firebasestorage.app ou PROJECT_ID.appspot.com e replique esse valor em FIREBASE_STORAGE_BUCKET.'
    });
  }

  return res.status(500).json({
    mensagem: 'Erro interno do servidor'
  });
}

module.exports = {
  notFoundMiddleware,
  errorMiddleware
};
