const sanitizeHtml = require('sanitize-html');

// Só o necessário para um texto jurídico: parágrafos, títulos, ênfase, listas, tabelas simples e alinhamento.
const OPCOES = {
  allowedTags: ['p', 'div', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'hr', 'span', 'table', 'tbody', 'thead', 'tr', 'td', 'th'],
  allowedAttributes: { '*': ['style'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] },
  allowedStyles: {
    '*': {
      'text-align': [/^(left|right|center|justify)$/],
      'padding-left': [/^\d{1,3}(px|pt|em)$/],
      'margin-left': [/^\d{1,3}(px|pt|em)$/],
      'text-indent': [/^\d{1,3}(px|pt|em)$/]
    }
  },
  disallowedTagsMode: 'discard',
  allowProtocolRelative: false
};

const MAX_HTML = 300 * 1024; // ~300 KB de texto: bem mais que uma petição longa

function limparHtml(html) {
  return sanitizeHtml(String(html || ''), OPCOES);
}

function textoPuro(html) {
  return sanitizeHtml(String(html || ''), { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();
}

module.exports = { limparHtml, textoPuro, MAX_HTML };
