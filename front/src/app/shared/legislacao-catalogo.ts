/**
 * Catálogo curado de legislação federal.
 * Todos os links apontam para o texto oficial no Planalto (planalto.gov.br).
 * O leitor interno busca o texto direto da fonte oficial (via servidor do JustaPro, lista fechada de normas);
 * a pesquisa neste catálogo é local, sem enviar nada para terceiros.
 */
export interface LeiCatalogo {
  nome: string;
  sigla?: string;
  numero: string;
  tema: string;
  palavras: string[];
  url: string;
}

const P = 'https://www.planalto.gov.br/ccivil_03';

export const LEGISLACAO_CATALOGO: LeiCatalogo[] = [
  { nome: 'Constituição Federal', sigla: 'CF', numero: 'CF/1988', tema: 'Constitucional', palavras: ['constituição', 'direitos fundamentais', 'garantias', 'cf88'], url: `${P}/constituicao/constituicao.htm` },
  { nome: 'Código Civil', sigla: 'CC', numero: 'Lei 10.406/2002', tema: 'Civil', palavras: ['contratos', 'obrigações', 'família', 'sucessões', 'propriedade', 'responsabilidade civil'], url: `${P}/leis/2002/l10406compilada.htm` },
  { nome: 'Código de Processo Civil', sigla: 'CPC', numero: 'Lei 13.105/2015', tema: 'Processo civil', palavras: ['processo', 'prazos', 'recursos', 'tutela', 'execução', 'cumprimento de sentença'], url: `${P}/_ato2015-2018/2015/lei/l13105.htm` },
  { nome: 'Código de Defesa do Consumidor', sigla: 'CDC', numero: 'Lei 8.078/1990', tema: 'Consumidor', palavras: ['consumidor', 'fornecedor', 'vício', 'produto', 'serviço'], url: `${P}/leis/l8078compilado.htm` },
  { nome: 'Lei Geral de Proteção de Dados', sigla: 'LGPD', numero: 'Lei 13.709/2018', tema: 'Proteção de dados', palavras: ['dados pessoais', 'privacidade', 'titular', 'controlador', 'operador'], url: `${P}/_ato2015-2018/2018/lei/l13709.htm` },
  { nome: 'Código Penal', sigla: 'CP', numero: 'Decreto-Lei 2.848/1940', tema: 'Penal', palavras: ['crimes', 'penas', 'prescrição', 'homicídio', 'furto', 'estelionato'], url: `${P}/decreto-lei/del2848compilado.htm` },
  { nome: 'Código de Processo Penal', sigla: 'CPP', numero: 'Decreto-Lei 3.689/1941', tema: 'Processo penal', palavras: ['inquérito', 'prisão', 'habeas corpus', 'denúncia', 'júri', 'audiência'], url: `${P}/decreto-lei/del3689compilado.htm` },
  { nome: 'Consolidação das Leis do Trabalho', sigla: 'CLT', numero: 'Decreto-Lei 5.452/1943', tema: 'Trabalhista', palavras: ['trabalho', 'empregado', 'rescisão', 'horas extras', 'férias', 'fgts', 'reclamatória'], url: `${P}/decreto-lei/del5452.htm` },
  { nome: 'Código Tributário Nacional', sigla: 'CTN', numero: 'Lei 5.172/1966', tema: 'Tributário', palavras: ['tributos', 'impostos', 'crédito tributário', 'decadência', 'prescrição tributária'], url: `${P}/leis/l5172compilado.htm` },
  { nome: 'Lei de Introdução às Normas do Direito Brasileiro', sigla: 'LINDB', numero: 'Decreto-Lei 4.657/1942', tema: 'Geral', palavras: ['vigência', 'aplicação das normas', 'conflito de leis', 'direito adquirido'], url: `${P}/decreto-lei/del4657compilado.htm` },
  { nome: 'Estatuto da Advocacia e da OAB', sigla: 'EAOAB', numero: 'Lei 8.906/1994', tema: 'Advocacia', palavras: ['oab', 'advogado', 'honorários', 'prerrogativas', 'inscrição', 'ética'], url: `${P}/leis/l8906.htm` },
  { nome: 'Juizados Especiais Cíveis e Criminais', sigla: 'LJE', numero: 'Lei 9.099/1995', tema: 'Processo civil', palavras: ['juizado', 'pequenas causas', 'conciliação', 'jec'], url: `${P}/leis/l9099.htm` },
  { nome: 'Estatuto da Criança e do Adolescente', sigla: 'ECA', numero: 'Lei 8.069/1990', tema: 'Infância e juventude', palavras: ['criança', 'adolescente', 'adoção', 'guarda', 'ato infracional'], url: `${P}/leis/l8069.htm` },
  { nome: 'Estatuto da Pessoa Idosa', sigla: 'EPI', numero: 'Lei 10.741/2003', tema: 'Idosos', palavras: ['idoso', 'pessoa idosa', 'prioridade', 'alimentos'], url: `${P}/leis/2003/l10.741.htm` },
  { nome: 'Estatuto da Pessoa com Deficiência', sigla: 'LBI', numero: 'Lei 13.146/2015', tema: 'Direitos da pessoa com deficiência', palavras: ['deficiência', 'acessibilidade', 'capacidade civil', 'curatela'], url: `${P}/_ato2015-2018/2015/lei/l13146.htm` },
  { nome: 'Lei Maria da Penha', numero: 'Lei 11.340/2006', tema: 'Violência doméstica', palavras: ['violência doméstica', 'medida protetiva', 'mulher', 'familiar'], url: `${P}/_ato2004-2006/2006/lei/l11340.htm` },
  { nome: 'Lei de Drogas', numero: 'Lei 11.343/2006', tema: 'Penal', palavras: ['tráfico', 'entorpecentes', 'usuário', 'sisnad'], url: `${P}/_ato2004-2006/2006/lei/l11343.htm` },
  { nome: 'Lei de Execução Penal', sigla: 'LEP', numero: 'Lei 7.210/1984', tema: 'Execução penal', palavras: ['regime', 'progressão', 'remição', 'livramento condicional', 'detento'], url: `${P}/leis/l7210.htm` },
  { nome: 'Código de Trânsito Brasileiro', sigla: 'CTB', numero: 'Lei 9.503/1997', tema: 'Trânsito', palavras: ['trânsito', 'multa', 'cnh', 'infração', 'acidente'], url: `${P}/leis/l9503compilado.htm` },
  { nome: 'Marco Civil da Internet', numero: 'Lei 12.965/2014', tema: 'Internet', palavras: ['internet', 'provedor', 'remoção de conteúdo', 'marco civil'], url: `${P}/_ato2011-2014/2014/lei/l12965.htm` },
  { nome: 'Lei do Inquilinato', numero: 'Lei 8.245/1991', tema: 'Imobiliário', palavras: ['locação', 'aluguel', 'despejo', 'inquilino', 'fiador', 'renovatória'], url: `${P}/leis/l8245.htm` },
  { nome: 'Lei de Registros Públicos', sigla: 'LRP', numero: 'Lei 6.015/1973', tema: 'Registros', palavras: ['cartório', 'registro civil', 'matrícula', 'imóvel', 'retificação'], url: `${P}/leis/l6015compilada.htm` },
  { nome: 'Lei de Recuperação Judicial e Falências', sigla: 'LRF', numero: 'Lei 11.101/2005', tema: 'Empresarial', palavras: ['falência', 'recuperação judicial', 'recuperação extrajudicial', 'empresa'], url: `${P}/_ato2004-2006/2005/lei/l11101.htm` },
  { nome: 'Lei das Sociedades por Ações', sigla: 'LSA', numero: 'Lei 6.404/1976', tema: 'Empresarial', palavras: ['sociedade anônima', 'acionistas', 'debêntures', 'companhia'], url: `${P}/leis/l6404consol.htm` },
  { nome: 'Lei de Arbitragem', numero: 'Lei 9.307/1996', tema: 'Resolução de conflitos', palavras: ['arbitragem', 'árbitro', 'cláusula compromissória'], url: `${P}/leis/l9307.htm` },
  { nome: 'Lei de Execução Fiscal', sigla: 'LEF', numero: 'Lei 6.830/1980', tema: 'Tributário', palavras: ['dívida ativa', 'cda', 'execução fiscal', 'fazenda pública'], url: `${P}/leis/l6830.htm` },
  { nome: 'Lei do Mandado de Segurança', numero: 'Lei 12.016/2009', tema: 'Constitucional', palavras: ['mandado de segurança', 'direito líquido e certo', 'writ'], url: `${P}/_ato2007-2010/2009/lei/l12016.htm` },
  { nome: 'Lei de Alimentos', numero: 'Lei 5.478/1968', tema: 'Família', palavras: ['alimentos', 'pensão alimentícia', 'revisão de alimentos'], url: `${P}/leis/l5478.htm` },
  { nome: 'Benefícios da Previdência Social', numero: 'Lei 8.213/1991', tema: 'Previdenciário', palavras: ['inss', 'aposentadoria', 'auxílio-doença', 'pensão por morte', 'benefício', 'previdência'], url: `${P}/leis/l8213cons.htm` },
  { nome: 'Lei Orgânica da Assistência Social', sigla: 'LOAS', numero: 'Lei 8.742/1993', tema: 'Assistência social', palavras: ['bpc', 'benefício assistencial', 'loas', 'assistência'], url: `${P}/leis/l8742.htm` },
  { nome: 'Regime Jurídico dos Servidores Públicos Federais', numero: 'Lei 8.112/1990', tema: 'Administrativo', palavras: ['servidor público', 'estatuto do servidor', 'pad', 'concurso', 'vencimentos'], url: `${P}/leis/l8112cons.htm` },
  { nome: 'Lei de Improbidade Administrativa', numero: 'Lei 8.429/1992', tema: 'Administrativo', palavras: ['improbidade', 'enriquecimento ilícito', 'agente público'], url: `${P}/leis/l8429.htm` },
  { nome: 'Lei do Processo Administrativo Federal', numero: 'Lei 9.784/1999', tema: 'Administrativo', palavras: ['processo administrativo', 'administração pública', 'recurso administrativo'], url: `${P}/leis/l9784.htm` },
  { nome: 'Lei de Licitações e Contratos Administrativos', numero: 'Lei 14.133/2021', tema: 'Administrativo', palavras: ['licitação', 'pregão', 'contrato administrativo', 'dispensa', 'inexigibilidade'], url: `${P}/_ato2019-2022/2021/lei/l14133.htm` }
];

const normalizar = (texto: string): string =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[.\s/_-]+/g, ' ').trim();

/** Busca local por nome, sigla, número (com ou sem pontos), tema e palavras-chave. */
export function buscarLegislacao(termo: string, catalogo: LeiCatalogo[] = LEGISLACAO_CATALOGO): LeiCatalogo[] {
  const consulta = normalizar(termo.slice(0, 100));
  if (!consulta) return catalogo;
  const tokens = consulta.split(' ').filter(Boolean);
  const digitos = termo.replace(/\D/g, '');
  return catalogo.filter(lei => {
    const alvo = normalizar([lei.nome, lei.sigla ?? '', lei.numero, lei.tema, ...lei.palavras].join(' '));
    const alvoDigitos = lei.numero.replace(/\D/g, '');
    if (digitos.length >= 3 && alvoDigitos.includes(digitos)) return true;
    return tokens.every(token => alvo.includes(token));
  });
}

/** Busca oficial por texto/ementa em outras normas (LexML, rede do Senado/Câmara). */
export function linkBuscaLexml(termo: string): string {
  const consulta = termo.trim().slice(0, 100);
  return consulta
    ? `https://www.lexml.gov.br/busca/search?keyword=${encodeURIComponent(consulta)}`
    : 'https://www.lexml.gov.br/';
}

/** Identificador estável da norma (mesma regra do servidor: só normas desta lista são servidas). */
export function idDaLei(url: string): string {
  return url.replace(`${P}/`, '').replace(/\.htm$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
}

export interface BlocoLei { tipo: 'titulo' | 'artigo' | 'texto'; texto: string; chave?: string }
export interface TextoLei { id: string; nome: string; numero: string; fonteUrl: string; obtidoEm: string; blocos: BlocoLei[] }

/** Normaliza o que o advogado digita ("art. 121-a", "5º", "1.045") para a chave usada nos blocos ("121-A", "5", "1045"). */
export function chaveDeArtigo(entrada: string): string | null {
  const m = /(\d+(?:\.\d+)*)\s*(?:[º°o])?\s*(?:[-–]?\s*([a-z]{1,2}))?\s*$/i.exec(entrada.replace(/art(igo)?\.?/i, '').trim());
  if (!m) return null;
  return m[1].replace(/\./g, '') + (m[2] ? `-${m[2].toUpperCase()}` : '');
}
