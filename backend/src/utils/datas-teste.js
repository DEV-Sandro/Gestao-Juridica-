// Datas do teste gratis. Sempre no fuso de Sao Paulo, que e o que o cliente enxerga.
const UM_DIA_MS = 24 * 60 * 60 * 1000;

function dataISOSaoPaulo(data = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(data);
}

function somarDias(data, dias) {
  return new Date(data.getTime() + dias * UM_DIA_MS);
}

// Primeira cobranca: hoje + N dias (AAAA-MM-DD).
function dataPrimeiraCobranca(diasTeste, agora = new Date()) {
  return dataISOSaoPaulo(somarDias(agora, diasTeste));
}

// O acesso vai ate o fim do dia da primeira cobranca. Sobra tempo para o aviso do Asaas chegar
// antes de o sistema bloquear quem acabou de ser cobrado.
function fimDoTeste(dataCobrancaISO) {
  return new Date(`${dataCobrancaISO}T23:59:59-03:00`);
}

module.exports = { UM_DIA_MS, dataISOSaoPaulo, somarDias, dataPrimeiraCobranca, fimDoTeste };
