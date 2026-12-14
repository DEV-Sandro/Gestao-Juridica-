// Validacoes puras de documentos e cartao (sem dependencias externas).

function somenteDigitos(valor) {
  return String(valor || '').replace(/\D/g, '');
}

function cpfValido(valor) {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (base) => {
    let soma = 0;
    for (let i = 0; i < base; i += 1) soma += Number(cpf[i]) * (base + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

function cnpjValido(valor) {
  const cnpj = somenteDigitos(valor);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digito = (base) => {
    const pesos = base === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < base; i += 1) soma += Number(cnpj[i]) * pesos[i];
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(12) === Number(cnpj[12]) && digito(13) === Number(cnpj[13]);
}

function documentoValido(valor) {
  return cpfValido(valor) || cnpjValido(valor);
}

// Algoritmo de Luhn: detecta erro de digitacao no numero do cartao antes de gastar uma chamada ao Asaas.
function luhnValido(valor) {
  const numero = somenteDigitos(valor);
  if (numero.length < 13 || numero.length > 19) return false;
  let soma = 0;
  let dobrar = false;
  for (let i = numero.length - 1; i >= 0; i -= 1) {
    let d = Number(numero[i]);
    if (dobrar) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    soma += d;
    dobrar = !dobrar;
  }
  return soma % 10 === 0;
}

// Aceita ano com 2 ou 4 digitos. Devolve { mes: 'MM', ano: 'AAAA' } ou null.
function validadeCartao(mes, ano, agora = new Date()) {
  const m = Number(somenteDigitos(mes));
  let a = Number(somenteDigitos(ano));
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(a)) return null;
  if (a < 100) a += 2000;
  if (a < 2000 || a > 2100) return null;
  const anoAtual = agora.getFullYear();
  const mesAtual = agora.getMonth() + 1;
  if (a < anoAtual || (a === anoAtual && m < mesAtual)) return null;
  return { mes: String(m).padStart(2, '0'), ano: String(a) };
}

module.exports = { somenteDigitos, cpfValido, cnpjValido, documentoValido, luhnValido, validadeCartao };
