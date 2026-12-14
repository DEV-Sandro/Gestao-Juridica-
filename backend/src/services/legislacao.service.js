const { buscarLeiPorId } = require('../data/legislacao-catalogo');
const { htmlParaBlocos, decodificarBytes } = require('./legislacao.parser');

const HOST_PERMITIDO = 'www.planalto.gov.br';
const TTL_MS = 12 * 60 * 60 * 1000; // o texto das leis muda raramente
const TIMEOUT_MS = 20000;
const LIMITE_BYTES = 8 * 1024 * 1024;
const MAX_REDIRECIONAMENTOS = 3;

const cache = new Map(); // id -> { expira, dados }
const emAndamento = new Map(); // id -> Promise (evita baixar a mesma lei várias vezes ao mesmo tempo)

function erro(status, mensagem) {
  const e = new Error(mensagem);
  e.status = status;
  return e;
}

function urlPermitida(texto) {
  try {
    const url = new URL(texto);
    return url.protocol === 'https:' && url.hostname === HOST_PERMITIDO;
  } catch {
    return false;
  }
}

async function baixar(url, tentativa = 0) {
  if (!urlPermitida(url)) throw erro(502, 'Endereço de origem não permitido.');

  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  try {
    const resposta = await fetch(url, {
      redirect: 'manual',
      signal: controle.signal,
      headers: { 'User-Agent': 'JustaPro/1.0 (leitor de legislação)', Accept: 'text/html' }
    });

    if ([301, 302, 303, 307, 308].includes(resposta.status)) {
      const destino = resposta.headers.get('location');
      if (!destino || tentativa >= MAX_REDIRECIONAMENTOS) throw erro(502, 'Redirecionamentos demais na origem.');
      return baixar(new URL(destino, url).toString(), tentativa + 1);
    }
    if (!resposta.ok) throw erro(502, `A fonte oficial respondeu ${resposta.status}.`);

    const bytes = Buffer.from(await resposta.arrayBuffer());
    if (bytes.length > LIMITE_BYTES) throw erro(502, 'Documento maior que o permitido.');
    return decodificarBytes(bytes, resposta.headers.get('content-type') || '');
  } catch (e) {
    if (e.name === 'AbortError') throw erro(504, 'A fonte oficial demorou para responder.');
    if (e.status) throw e;
    throw erro(502, 'Não foi possível acessar a fonte oficial agora.');
  } finally {
    clearTimeout(timer);
  }
}

async function carregar(lei) {
  const html = await baixar(lei.url);
  const blocos = htmlParaBlocos(html);
  if (blocos.length < 5) throw erro(502, 'O texto retornado pela fonte oficial veio vazio.');
  return {
    id: lei.id,
    nome: lei.nome,
    numero: lei.numero,
    fonteUrl: lei.url,
    obtidoEm: new Date().toISOString(),
    blocos
  };
}

async function obterLei(id) {
  const lei = buscarLeiPorId(id);
  if (!lei) throw erro(404, 'Norma não encontrada no catálogo.');

  const guardado = cache.get(lei.id);
  if (guardado && guardado.expira > Date.now()) return guardado.dados;

  if (emAndamento.has(lei.id)) return emAndamento.get(lei.id);

  const tarefa = carregar(lei)
    .then((dados) => {
      cache.set(lei.id, { expira: Date.now() + TTL_MS, dados });
      return dados;
    })
    .catch((e) => {
      // Se a origem cair, melhor servir a última cópia (mesmo vencida) do que deixar o advogado sem acesso.
      if (guardado) return guardado.dados;
      throw e;
    })
    .finally(() => emAndamento.delete(lei.id));

  emAndamento.set(lei.id, tarefa);
  return tarefa;
}

module.exports = { obterLei, urlPermitida };
