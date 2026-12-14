/** Converte um valor em reais ("6.000,00", "6000", "R$ 1.234,50") para texto: "seis mil reais". Retorna '' se o valor não for válido. */
const UNIDADES = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const partes: string[] = [];
  const c = Math.floor(n / 100);
  const resto = n % 100;
  if (c) partes.push(CENTENAS[c]);
  if (resto) {
    if (resto < 20) partes.push(UNIDADES[resto]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
    }
  }
  return partes.join(' e ');
}

function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero';
  const milhoes = Math.floor(n / 1_000_000);
  const milhares = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (milhoes) partes.push(milhoes === 1 ? 'um milhão' : `${ate999(milhoes)} milhões`);
  if (milhares) partes.push(milhares === 1 ? 'mil' : `${ate999(milhares)} mil`);
  if (resto) partes.push(ate999(resto));
  // "e" antes da última parcela quando ela é menor que 100 ou centena exata (dois mil e quinhentos / mil e cem)
  if (partes.length > 1) {
    const ultima = partes.pop() as string;
    const ligar = resto < 100 || resto % 100 === 0 ? ' e ' : ', ';
    return `${partes.join(', ')}${ligar}${ultima}`;
  }
  return partes[0];
}

export function valorPorExtenso(entrada: string | null | undefined): string {
  if (!entrada) return '';
  const limpo = String(entrada).replace(/R\$|\s/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+\.\d{1,2}$/.test(limpo)) return '';
  const normalizado = /^\d+\.\d{1,2}$/.test(limpo) ? limpo : limpo.replace(/\./g, '').replace(',', '.');
  const numero = Number(normalizado);
  if (!Number.isFinite(numero) || numero < 0 || numero >= 1_000_000_000) return '';
  const centavosTotal = Math.round(numero * 100);
  const reais = Math.floor(centavosTotal / 100);
  const centavos = centavosTotal % 100;
  if (reais === 0 && centavos === 0) return '';

  const partes: string[] = [];
  if (reais > 0) {
    const sufixo = reais === 1 ? 'real' : (reais % 1_000_000 === 0 ? 'de reais' : 'reais');
    partes.push(`${inteiroPorExtenso(reais)} ${sufixo}`);
  }
  if (centavos > 0) partes.push(`${inteiroPorExtenso(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`);
  return partes.join(' e ');
}
