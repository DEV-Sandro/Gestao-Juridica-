// Converte o HTML do Planalto em blocos de texto limpos (sem scripts, estilos ou links externos).
// Funções puras: não acessam rede, o que permite testar com HTML de exemplo.

const ENTIDADES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ordm: 'º', ordf: 'ª', sect: '§',
  deg: '°', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', copy: '©', middot: '·', bull: '•', times: '×',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', agrave: 'à', egrave: 'è',
  acirc: 'â', ecirc: 'ê', ocirc: 'ô', atilde: 'ã', otilde: 'õ', ccedil: 'ç', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Agrave: 'À',
  Acirc: 'Â', Ecirc: 'Ê', Ocirc: 'Ô', Atilde: 'Ã', Otilde: 'Õ', Ccedil: 'Ç'
};

function decodificarEntidades(texto) {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (inteiro, codigo) => {
    if (codigo[0] === '#') {
      const numero = codigo[1].toLowerCase() === 'x' ? parseInt(codigo.slice(2), 16) : parseInt(codigo.slice(1), 10);
      if (!Number.isInteger(numero) || numero < 1 || numero > 0x10ffff) return '';
      try { return String.fromCodePoint(numero); } catch { return ''; }
    }
    return Object.prototype.hasOwnProperty.call(ENTIDADES, codigo) ? ENTIDADES[codigo] : inteiro;
  });
}

// O Planalto serve a maioria das páginas em windows-1252; algumas já em UTF-8.
function decodificarBytes(buffer, contentType = '') {
  const doCabecalho = /charset=([\w-]+)/i.exec(contentType);
  const inicio = Buffer.from(buffer.subarray(0, 3000)).toString('latin1');
  const daMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(inicio);
  const declarado = String((doCabecalho && doCabecalho[1]) || (daMeta && daMeta[1]) || '').toLowerCase();
  const rotulo = declarado.includes('utf') ? 'utf-8' : 'windows-1252';
  return new TextDecoder(rotulo).decode(buffer);
}

const RE_TITULO = /^(T[ÍI]TULO|CAP[ÍI]TULO|LIVRO|PARTE|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O|DISPOSI[ÇC][ÕO]ES|ANEXO|PRE[ÂA]MBULO)\b/i;
const RE_ARTIGO = /^Art\.?\s*(\d+(?:\.\d+)*)\s*(?:[º°o]|º)?\s*(?:[-–]\s*([A-Z]{1,2})\b)?/;

function classificar(linha) {
  const artigo = RE_ARTIGO.exec(linha);
  if (artigo) {
    const numero = artigo[1].replace(/\./g, '');
    const letra = artigo[2] ? `-${artigo[2]}` : '';
    return { tipo: 'artigo', chave: `${numero}${letra}` };
  }
  if (RE_TITULO.test(linha) && linha.length <= 120) {
    return { tipo: 'titulo' };
  }
  return { tipo: 'texto' };
}

function htmlParaBlocos(html) {
  let texto = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|head|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    // Texto riscado no Planalto = redação revogada; não faz parte do texto em vigor.
    .replace(/<(strike|s|del)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|tr|li|h[1-6]|table|blockquote|center)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' ')
    .replace(/<[^>]+>/g, '');

  texto = decodificarEntidades(texto);

  const blocos = [];
  for (const bruta of texto.split(/\n+/)) {
    const linha = bruta.replace(/[\s ]+/g, ' ').trim();
    if (!linha) continue;
    blocos.push({ texto: linha, ...classificar(linha) });
  }
  return blocos;
}

module.exports = { htmlParaBlocos, decodificarBytes, decodificarEntidades };
