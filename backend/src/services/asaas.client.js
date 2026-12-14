// Cliente minimo da API do Asaas (REST). Usa fetch nativo (Node 20).
// Variaveis: ASAAS_API_KEY (obrigatoria), ASAAS_BASE_URL (padrao: sandbox).
// Producao: https://api.asaas.com/v3  |  Sandbox: https://api-sandbox.asaas.com/v3
const TIMEOUT_MS = 15000;
// O Asaas recomenda no minimo 60s ao criar assinatura com cartao: abortar antes pode duplicar a cobranca.
const TIMEOUT_CARTAO_MS = 65000;

function configurado() {
  return Boolean(process.env.ASAAS_API_KEY);
}

function baseUrl() {
  return (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3').replace(/\/+$/, '');
}

async function requisitar(metodo, caminho, corpo, timeoutMs = TIMEOUT_MS) {
  if (!configurado()) throw new Error('ASAAS_NAO_CONFIGURADO');

  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), timeoutMs);
  try {
    let resposta;
    try {
      resposta = await fetch(`${baseUrl()}${caminho}`, {
        method: metodo,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'JustaPro',
          access_token: process.env.ASAAS_API_KEY
        },
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: controle.signal
      });
    } catch (falha) {
      // Rede fora do ar ou tempo esgotado: o resultado no Asaas e desconhecido.
      const erro = new Error('ASAAS_FALHA');
      erro.timeout = falha?.name === 'AbortError';
      throw erro;
    }

    const texto = await resposta.text();
    let json = null;
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      json = null;
    }

    if (!resposta.ok) {
      const erro = new Error('ASAAS_ERRO');
      erro.status = resposta.status;
      erro.details = json?.errors?.map((item) => item.description).filter(Boolean) || [];
      throw erro;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

async function criarCliente({ name, email, cpfCnpj, externalReference, mobilePhone, postalCode, addressNumber }) {
  const corpo = { name, email, cpfCnpj, externalReference, notificationDisabled: false };
  if (mobilePhone) corpo.mobilePhone = mobilePhone;
  if (postalCode) corpo.postalCode = postalCode;
  if (addressNumber) corpo.addressNumber = addressNumber;
  return requisitar('POST', '/customers', corpo);
}

async function removerCliente(customerId) {
  return requisitar('DELETE', `/customers/${encodeURIComponent(customerId)}`);
}

// Assinatura com cartao: o Asaas valida o cartao agora e so cobra em nextDueDate (teste gratis).
// Os dados do cartao passam por aqui apenas em memoria: nao sao gravados nem registrados em log.
async function criarAssinaturaComCartao({
  customer, value, nextDueDate, cycle, description, externalReference, cartao, titular, remoteIp
}) {
  return requisitar(
    'POST',
    '/subscriptions',
    {
      customer,
      billingType: 'CREDIT_CARD',
      value,
      nextDueDate,
      cycle,
      description,
      externalReference,
      creditCard: {
        holderName: cartao.titular,
        number: cartao.numero,
        expiryMonth: cartao.mes,
        expiryYear: cartao.ano,
        ccv: cartao.cvv
      },
      creditCardHolderInfo: {
        name: titular.nome,
        email: titular.email,
        cpfCnpj: titular.cpfCnpj,
        postalCode: titular.cep,
        addressNumber: titular.numero,
        phone: titular.telefone,
        mobilePhone: titular.telefone
      },
      remoteIp
    },
    TIMEOUT_CARTAO_MS
  );
}

async function listarAssinaturasDoCliente(customerId) {
  return requisitar('GET', `/subscriptions?customer=${encodeURIComponent(customerId)}`);
}

async function criarAssinatura({ customer, billingType, value, nextDueDate, cycle, description, externalReference }) {
  return requisitar('POST', '/subscriptions', {
    customer,
    billingType,
    value,
    nextDueDate,
    cycle,
    description,
    externalReference
  });
}

async function listarCobrancasDaAssinatura(subscriptionId) {
  return requisitar('GET', `/subscriptions/${encodeURIComponent(subscriptionId)}/payments`);
}

async function cancelarAssinatura(subscriptionId) {
  return requisitar('DELETE', `/subscriptions/${encodeURIComponent(subscriptionId)}`);
}

module.exports = {
  configurado,
  criarCliente,
  removerCliente,
  criarAssinatura,
  criarAssinaturaComCartao,
  listarAssinaturasDoCliente,
  listarCobrancasDaAssinatura,
  cancelarAssinatura
};
