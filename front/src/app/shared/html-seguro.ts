/** Limpeza do HTML no navegador (o servidor também limpa ao salvar). Só passa o que o editor sabe produzir. */
const TAGS = new Set(['p', 'div', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'hr', 'span', 'table', 'tbody', 'thead', 'tr', 'td', 'th']);

function copiar(origem: Node, destino: Node, doc: Document): void {
  origem.childNodes.forEach(no => {
    if (no.nodeType === Node.TEXT_NODE) { destino.appendChild(doc.createTextNode(no.textContent ?? '')); return; }
    if (no.nodeType !== Node.ELEMENT_NODE) return;
    const el = no as Element;
    const nome = el.tagName.toLowerCase();
    if (!TAGS.has(nome)) {
      // Descarta a tag mas aproveita o texto dentro dela (exceto scripts e estilos, que somem inteiros).
      if (!['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template'].includes(nome)) copiar(el, destino, doc);
      return;
    }
    const novo = doc.createElement(nome);
    const alinhamento = /text-align\s*:\s*(left|right|center|justify)/i.exec(el.getAttribute('style') ?? '');
    if (alinhamento) novo.setAttribute('style', `text-align:${alinhamento[1].toLowerCase()}`);
    copiar(el, novo, doc);
    destino.appendChild(novo);
  });
}

export function limparHtmlNavegador(html: string): string {
  const entrada = new DOMParser().parseFromString(`<body>${html ?? ''}</body>`, 'text/html');
  const saida = document.implementation.createHTMLDocument('');
  copiar(entrada.body, saida.body, saida);
  return saida.body.innerHTML;
}
