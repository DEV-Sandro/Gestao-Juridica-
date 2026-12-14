import PizZip from 'pizzip';

/** Extrai o texto de um modelo .docx como HTML simples (parágrafos, negrito, itálico, sublinhado, alinhamento) já com os campos preenchidos. */
interface Pedaco { t: string; b: boolean; i: boolean; u: boolean }

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, c: string) => {
  if (c[0] === '#') { const n = c[1].toLowerCase() === 'x' ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10); return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : ''; }
  return ENTIDADES[c.toLowerCase()] ?? m;
});
const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ligado = (rpr: string, tag: string) => new RegExp(`<w:${tag}(?:\\s[^>]*)?/>`).test(rpr) && !new RegExp(`<w:${tag}\\s[^>]*w:val="(?:0|false|none)"`).test(rpr);

function pedacosDoParagrafo(p: string): Pedaco[] {
  const saida: Pedaco[] = [];
  for (const run of p.match(/<w:r[ >][\s\S]*?<\/w:r>/g) ?? []) {
    const rpr = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(run)?.[1] ?? '';
    const estilo = { b: ligado(rpr, 'b'), i: ligado(rpr, 'i'), u: ligado(rpr, 'u') || /<w:u\s[^>]*w:val="(?!none)/.test(rpr) };
    const corpo = run.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, '');
    const partes = corpo.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g) ?? [];
    for (const parte of partes) {
      if (parte.startsWith('<w:tab')) saida.push({ t: '    ', ...estilo });
      else if (parte.startsWith('<w:br')) saida.push({ t: '\n', ...estilo });
      else saida.push({ t: decodificar(parte.replace(/<[^>]+>/g, '')), ...estilo });
    }
  }
  return saida;
}

function preencher(pedacos: Pedaco[], valores: Record<string, string>): Pedaco[] {
  const texto = pedacos.map(p => p.t).join('');
  const estilos = pedacos.flatMap(p => Array.from(p.t).map(() => ({ b: p.b, i: p.i, u: p.u })));
  const chars = Array.from(texto);
  const resultado: Pedaco[] = [];
  const empurrar = (c: string, e: { b: boolean; i: boolean; u: boolean }) => {
    const ultimo = resultado[resultado.length - 1];
    if (ultimo && ultimo.b === e.b && ultimo.i === e.i && ultimo.u === e.u) ultimo.t += c; else resultado.push({ t: c, ...e });
  };
  for (let n = 0; n < chars.length;) {
    if (chars[n] === '{') {
      const fim = chars.indexOf('}', n);
      const chave = fim > n ? chars.slice(n + 1, fim).join('') : '';
      if (fim > n && /^\w{1,60}$/.test(chave)) {
        const valor = valores[chave] ?? '________________';
        for (const c of Array.from(valor)) empurrar(c, estilos[n]);
        n = fim + 1;
        continue;
      }
    }
    empurrar(chars[n], estilos[n]);
    n++;
  }
  return resultado;
}

export function docxParaHtml(buffer: ArrayBuffer, valores: Record<string, string>): string {
  const xml = new PizZip(buffer).file('word/document.xml')?.asText() ?? '';
  const corpo = /<w:body>([\s\S]*)<\/w:body>/.exec(xml)?.[1] ?? '';
  const linhas: string[] = [];
  for (const p of corpo.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\s*\/>/g) ?? []) {
    const jc = /<w:jc\s[^>]*w:val="(\w+)"/.exec(p)?.[1];
    const alinhamento = jc === 'both' ? 'justify' : jc === 'center' || jc === 'right' ? jc : '';
    const pedacos = preencher(pedacosDoParagrafo(p), valores);
    const html = pedacos.map(pd => {
      let t = escapar(pd.t).replace(/\n/g, '<br>');
      if (pd.u) t = `<u>${t}</u>`;
      if (pd.i) t = `<em>${t}</em>`;
      if (pd.b) t = `<strong>${t}</strong>`;
      return t;
    }).join('');
    linhas.push(`<p${alinhamento ? ` style="text-align:${alinhamento}"` : ''}>${html.trim() ? html : '<br>'}</p>`);
  }
  // Remove vazios no fim e evita sequências longas de linhas em branco.
  while (linhas.length && linhas[linhas.length - 1].endsWith('<br></p>')) linhas.pop();
  return linhas.join('').replace(/(<p><br><\/p>){3,}/g, '<p><br></p><p><br></p>');
}
