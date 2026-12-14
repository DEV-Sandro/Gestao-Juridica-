import PizZip from 'pizzip';

/**
 * Converte o conteúdo do editor (HTML já limpo) em um arquivo .docx real, abrível no Word/LibreOffice.
 * Funciona sobre a interface padrão de nós do DOM; por isso também pode ser testado fora do navegador.
 */
export interface NoDom {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<NoDom>;
  getAttribute?(nome: string): string | null;
}

const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const TEXTO = 3;
const ELEMENTO = 1;

interface Estilo { b?: boolean; i?: boolean; u?: boolean; s?: boolean }
interface Contexto { nivelLista: number; contadores: number[]; ordenada: boolean[] }

export function escaparXml(texto: string): string {
  return texto
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function alinhamento(no: NoDom): string | null {
  const estilo = no.getAttribute?.('style') ?? '';
  const m = /text-align\s*:\s*(left|right|center|justify)/i.exec(estilo);
  if (!m) return null;
  const valor = m[1].toLowerCase();
  return valor === 'justify' ? 'both' : valor;
}

function xmlRun(texto: string, estilo: Estilo, tamanho?: number): string {
  if (!texto) return '';
  const props =
    (estilo.b ? '<w:b/>' : '') + (estilo.i ? '<w:i/>' : '') + (estilo.s ? '<w:strike/>' : '') +
    (estilo.u ? '<w:u w:val="single"/>' : '') + (tamanho ? `<w:sz w:val="${tamanho}"/><w:szCs w:val="${tamanho}"/>` : '');
  const partes = texto.split('\t');
  return partes.map((parte, i) =>
    `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${i > 0 ? '<w:tab/>' : ''}${parte ? `<w:t xml:space="preserve">${escaparXml(parte)}</w:t>` : ''}</w:r>`
  ).join('');
}

function inline(no: NoDom, estilo: Estilo, tamanho?: number): string {
  if (no.nodeType === TEXTO) return xmlRun((no.textContent ?? '').replace(/[\r\n]+/g, ' '), estilo, tamanho);
  if (no.nodeType !== ELEMENTO) return '';
  const nome = no.nodeName.toLowerCase();
  if (nome === 'br') return '<w:r><w:br/></w:r>';
  const novo: Estilo = { ...estilo };
  if (nome === 'strong' || nome === 'b') novo.b = true;
  if (nome === 'em' || nome === 'i') novo.i = true;
  if (nome === 'u') novo.u = true;
  if (nome === 's' || nome === 'strike' || nome === 'del') novo.s = true;
  return Array.from(no.childNodes).map(filho => inline(filho, novo, tamanho)).join('');
}

function paragrafo(runs: string, opcoes: { jc?: string | null; recuo?: number; pendurado?: number; depois?: number; antes?: number } = {}): string {
  const props =
    (opcoes.antes != null || opcoes.depois != null ? `<w:spacing w:before="${opcoes.antes ?? 0}" w:after="${opcoes.depois ?? 120}" w:line="300" w:lineRule="auto"/>` : '<w:spacing w:after="120" w:line="300" w:lineRule="auto"/>') +
    (opcoes.recuo ? `<w:ind w:left="${opcoes.recuo}"${opcoes.pendurado ? ` w:hanging="${opcoes.pendurado}"` : ''}/>` : '') +
    (opcoes.jc ? `<w:jc w:val="${opcoes.jc}"/>` : '');
  return `<w:p><w:pPr>${props}</w:pPr>${runs}</w:p>`;
}

const ehBloco = (nome: string) => ['p', 'div', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'table', 'hr', 'tr'].includes(nome);

function blocos(filhos: NoDom[], ctx: Contexto, jcHerdado: string | null): string {
  let saida = '';
  let solto: NoDom[] = [];
  const descarregar = () => {
    const runs = solto.map(n => inline(n, {})).join('');
    if (runs.replace(/<w:r>|<\/w:r>/g, '').trim() || solto.some(n => n.nodeName.toLowerCase() === 'br')) saida += paragrafo(runs, { jc: jcHerdado });
    solto = [];
  };
  for (const no of filhos) {
    const nome = no.nodeName.toLowerCase();
    if (no.nodeType === ELEMENTO && ehBloco(nome)) { descarregar(); saida += bloco(no, ctx, jcHerdado); }
    else if (no.nodeType === TEXTO || no.nodeType === ELEMENTO) solto.push(no);
  }
  descarregar();
  return saida;
}

function bloco(no: NoDom, ctx: Contexto, jcPai: string | null): string {
  const nome = no.nodeName.toLowerCase();
  const filhos = Array.from(no.childNodes);
  const jc = alinhamento(no) ?? jcPai;
  if (nome === 'h1' || nome === 'h2' || nome === 'h3') {
    const tamanho = nome === 'h1' ? 32 : nome === 'h2' ? 28 : 24;
    return paragrafo(filhos.map(f => inline(f, { b: true }, tamanho)).join(''), { jc, antes: 200, depois: 160 });
  }
  if (nome === 'ul' || nome === 'ol') {
    const novo: Contexto = { nivelLista: ctx.nivelLista + 1, contadores: [...ctx.contadores, 0], ordenada: [...ctx.ordenada, nome === 'ol'] };
    return filhos.map(f => (f.nodeType === ELEMENTO ? bloco(f, novo, jc) : '')).join('');
  }
  if (nome === 'li') {
    const nivel = Math.max(1, ctx.nivelLista);
    const idx = ctx.contadores.length - 1;
    if (idx >= 0) ctx.contadores[idx] = (ctx.contadores[idx] ?? 0) + 1;
    const marcador = ctx.ordenada[idx] ? `${ctx.contadores[idx]}.` : '•';
    const aninhadas = filhos.filter(f => f.nodeType === ELEMENTO && ['ul', 'ol'].includes(f.nodeName.toLowerCase()));
    const proprios = filhos.filter(f => !aninhadas.includes(f));
    const texto = proprios.map(f => inline(f, {})).join('');
    return paragrafo(xmlRun(`${marcador}\t`, {}) + texto, { jc, recuo: 360 + nivel * 360, pendurado: 360 }) +
      aninhadas.map(f => bloco(f, ctx, jc)).join('');
  }
  if (nome === 'blockquote') return filhos.length ? blocos(filhos, ctx, jc).replace(/<w:pPr>/g, '<w:pPr><w:ind w:left="1134"/>') : '';
  if (nome === 'hr') return paragrafo('', { depois: 60 });
  if (nome === 'table') {
    const linhas: NoDom[] = [];
    const coletar = (n: NoDom) => Array.from(n.childNodes).forEach(f => {
      const nm = f.nodeName.toLowerCase();
      if (nm === 'tr') linhas.push(f); else if (f.nodeType === ELEMENTO) coletar(f);
    });
    coletar(no);
    return linhas.map(tr => bloco(tr, ctx, jc)).join('');
  }
  if (nome === 'tr') {
    const celulas = Array.from(no.childNodes).filter(c => c.nodeType === ELEMENTO);
    return paragrafo(celulas.map((c, i) => (i > 0 ? xmlRun('\t', {}) : '') + inline(c, { b: c.nodeName.toLowerCase() === 'th' })).join(''), { jc });
  }
  // p, div
  const temBlocoDentro = filhos.some(f => f.nodeType === ELEMENTO && ehBloco(f.nodeName.toLowerCase()));
  if (temBlocoDentro) return blocos(filhos, ctx, jc);
  return paragrafo(filhos.map(f => inline(f, {})).join(''), { jc });
}

export function corpoDocumentoXml(raiz: NoDom): string {
  return blocos(Array.from(raiz.childNodes), { nivelLista: 0, contadores: [], ordenada: [] }, null);
}

const ESPACO_NOMES = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

export function montarPacoteDocx(corpo: string): PizZip {
  const zip = new PizZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${ESPACO_NOMES}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${ESPACO_NOMES}><w:body>${corpo || '<w:p/>'}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1134" w:bottom="1418" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip;
}

export function htmlParaDocxBlob(raiz: NoDom): Blob {
  return montarPacoteDocx(corpoDocumentoXml(raiz)).generate({ type: 'blob', mimeType: MIME_DOCX, compression: 'DEFLATE' });
}
