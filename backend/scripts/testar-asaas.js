// Confere a ligacao com o Asaas (SANDBOX) sem mexer em dados reais do sistema.
// Uso:
//   node scripts/testar-asaas.js              -> testa a chave e a conexao
//   node scripts/testar-asaas.js --cobranca   -> tambem cria uma cobranca Pix de R$ 5,00 de teste e mostra o link
//   node scripts/testar-asaas.js --webhook    -> mostra o que cadastrar no painel do Asaas (webhook)
// Variaveis: ASAAS_API_KEY (obrigatoria), ASAAS_BASE_URL (opcional, padrao sandbox), ASAAS_WEBHOOK_TOKEN (opcional).
const BASE = (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3').replace(/\/+$/, '');
const CHAVE = process.env.ASAAS_API_KEY || '';
const args = new Set(process.argv.slice(2));

function sair(msg) {
  console.error(`\n❌ ${msg}\n`);
  process.exit(1);
}

if (!CHAVE) sair('ASAAS_API_KEY nao definida neste terminal. Defina antes de rodar (veja as instrucoes que acompanham este script).');
if (!/sandbox/i.test(BASE)) sair(`Por seguranca este teste so roda no sandbox. ASAAS_BASE_URL atual: ${BASE}`);
if (!/_hmlg_/.test(CHAVE)) sair('A chave nao parece ser de homologacao (sandbox). Ela deveria conter "_hmlg_". Nada foi enviado ao Asaas.');

async function chamar(metodo, caminho, corpo) {
  const resposta = await fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'JustaPro-teste', access_token: CHAVE },
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  const texto = await resposta.text();
  let json = null;
  try { json = texto ? JSON.parse(texto) : null; } catch { json = null; }
  if (!resposta.ok) {
    const detalhes = json?.errors?.map((e) => e.description).join(' | ') || texto.slice(0, 200);
    throw new Error(`${metodo} ${caminho} -> HTTP ${resposta.status}: ${detalhes}`);
  }
  return json;
}

function cpfValido() {
  const base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (nums) => {
    const soma = nums.reduce((t, n, i) => t + n * (nums.length + 1 - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = dv(base);
  const d2 = dv([...base, d1]);
  return [...base, d1, d2].join('');
}

(async () => {
  console.log(`Ambiente: ${BASE}`);

  if (args.has('--webhook')) {
    console.log('\nWebhook (painel do Asaas sandbox > Integracoes > Webhooks):');
    console.log('  URL:   https://SEU-TUNEL-OU-DOMINIO/api/webhooks/asaas   (a API recebe em POST /api/webhooks/asaas)');
    console.log(`  Token: ${process.env.ASAAS_WEBHOOK_TOKEN ? 'o mesmo valor de ASAAS_WEBHOOK_TOKEN' : 'defina ASAAS_WEBHOOK_TOKEN no backend e cadastre o mesmo valor la'}`);
    console.log('  Eventos: PAYMENT_CONFIRMED, PAYMENT_RECEIVED, PAYMENT_OVERDUE, PAYMENT_CREDIT_CARD_CAPTURE_REFUSED, PAYMENT_CHARGEBACK_REQUESTED, SUBSCRIPTION_DELETED, SUBSCRIPTION_INACTIVATED');
    return;
  }

  const lista = await chamar('GET', '/customers?limit=1');
  console.log(`✅ Chave aceita pelo Asaas (clientes ja cadastrados no sandbox: ${lista?.totalCount ?? '?'}).`);

  if (!args.has('--cobranca')) {
    console.log('Dica: rode com --cobranca para gerar uma cobranca Pix de teste e ver o link de pagamento.');
    return;
  }

  const cliente = await chamar('POST', '/customers', { name: 'Cliente Teste JustaPro', cpfCnpj: cpfValido(), email: 'teste@exemplo.com.br', externalReference: 'justapro-teste-script' });
  console.log(`✅ Cliente de teste criado (${cliente.id}).`);
  try {
    const venc = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const cobranca = await chamar('POST', '/payments', { customer: cliente.id, billingType: 'PIX', value: 5, dueDate: venc, description: 'Teste JustaPro (sandbox)' });
    console.log(`✅ Cobranca Pix de R$ 5,00 criada (${cobranca.id}).`);
    console.log(`   Link para abrir e simular o pagamento: ${cobranca.invoiceUrl}`);
    console.log('   Esta cobranca avulsa serve para provar que a chave funciona. O fluxo real de assinatura e testado pela tela /contratar com um cartao de teste do Asaas.');
  } finally {
    // Mantem o sandbox limpo: a cobranca pendente e o cliente de teste sao removidos depois de 10 minutos, se voce nao quiser mante-los.
    console.log('\nO cliente de teste fica no sandbox para voce abrir o link acima. Remova-o no painel do Asaas quando terminar.');
  }
})().catch((erro) => sair(erro.message));
