// Dados do proprio escritorio (nome e instrucoes de pagamento mostradas ao cliente).
const { z } = require('zod');
const escritorioRepository = require('../repositories/escritorio.repository');
const assinatura = require('./assinatura.service');
const auditoriaService = require('./auditoria.service');

const texto = (max) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));

const schemaPagamento = z.object({
  beneficiario: texto(120),
  pixTipo: z.enum(['CPF', 'CNPJ', 'EMAIL', 'TELEFONE', 'ALEATORIA']).nullish().transform((v) => v || null),
  pixChave: texto(140),
  linkPagamento: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .refine((v) => !v || /^https:\/\//i.test(v), { message: 'O link de pagamento deve começar com https://' })
    .transform((v) => v || null),
  instrucoes: texto(600)
});

const schemaConta = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do escritório.').max(120).optional(),
  pagamentoCliente: schemaPagamento.optional()
}).strict();

async function obter(user) {
  const escritorio = await assinatura.obterEscritorio(user.escritorioId);
  return {
    id: user.escritorioId,
    nome: escritorio?.nome || null,
    pagamentoCliente: escritorio?.pagamentoCliente || null
  };
}

async function atualizar(user, payload) {
  const parse = schemaConta.safeParse(payload || {});
  if (!parse.success) {
    const erro = new Error('VALIDACAO_CONTA');
    erro.details = parse.error.issues.map((i) => i.message);
    throw erro;
  }
  const atualizacao = { atualizadoEm: new Date().toISOString() };
  if (parse.data.nome) atualizacao.nome = parse.data.nome;
  if (parse.data.pagamentoCliente) atualizacao.pagamentoCliente = parse.data.pagamentoCliente;
  if (Object.keys(atualizacao).length === 1) {
    const erro = new Error('VALIDACAO_CONTA');
    erro.details = ['Nada para atualizar.'];
    throw erro;
  }

  await escritorioRepository.atualizar(user.escritorioId, atualizacao);
  assinatura.invalidarCache(user.escritorioId);
  await auditoriaService.registrarEvento({
    acao: 'ATUALIZAR_CONTA',
    entidade: 'ESCRITORIO',
    entidadeId: user.escritorioId,
    usuario: user,
    detalhes: { campos: Object.keys(atualizacao) }
  });
  return obter(user);
}

module.exports = { obter, atualizar };
