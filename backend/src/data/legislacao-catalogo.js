// Gerado a partir de front/src/app/shared/legislacao-catalogo.ts.
// Lista fechada (allowlist): o servidor só busca textos destas normas, nunca uma URL enviada pelo usuário.
const BASE = 'https://www.planalto.gov.br/ccivil_03';

const LEGISLACAO = [
  { id: 'constituicao-constituicao', nome: 'Constituição Federal', numero: 'CF/1988', caminho: '/constituicao/constituicao.htm' },
  { id: 'leis-2002-l10406compilada', nome: 'Código Civil', numero: 'Lei 10.406/2002', caminho: '/leis/2002/l10406compilada.htm' },
  { id: 'ato2015-2018-2015-lei-l13105', nome: 'Código de Processo Civil', numero: 'Lei 13.105/2015', caminho: '/_ato2015-2018/2015/lei/l13105.htm' },
  { id: 'leis-l8078compilado', nome: 'Código de Defesa do Consumidor', numero: 'Lei 8.078/1990', caminho: '/leis/l8078compilado.htm' },
  { id: 'ato2015-2018-2018-lei-l13709', nome: 'Lei Geral de Proteção de Dados', numero: 'Lei 13.709/2018', caminho: '/_ato2015-2018/2018/lei/l13709.htm' },
  { id: 'decreto-lei-del2848compilado', nome: 'Código Penal', numero: 'Decreto-Lei 2.848/1940', caminho: '/decreto-lei/del2848compilado.htm' },
  { id: 'decreto-lei-del3689compilado', nome: 'Código de Processo Penal', numero: 'Decreto-Lei 3.689/1941', caminho: '/decreto-lei/del3689compilado.htm' },
  { id: 'decreto-lei-del5452', nome: 'Consolidação das Leis do Trabalho', numero: 'Decreto-Lei 5.452/1943', caminho: '/decreto-lei/del5452.htm' },
  { id: 'leis-l5172compilado', nome: 'Código Tributário Nacional', numero: 'Lei 5.172/1966', caminho: '/leis/l5172compilado.htm' },
  { id: 'decreto-lei-del4657compilado', nome: 'Lei de Introdução às Normas do Direito Brasileiro', numero: 'Decreto-Lei 4.657/1942', caminho: '/decreto-lei/del4657compilado.htm' },
  { id: 'leis-l8906', nome: 'Estatuto da Advocacia e da OAB', numero: 'Lei 8.906/1994', caminho: '/leis/l8906.htm' },
  { id: 'leis-l9099', nome: 'Juizados Especiais Cíveis e Criminais', numero: 'Lei 9.099/1995', caminho: '/leis/l9099.htm' },
  { id: 'leis-l8069', nome: 'Estatuto da Criança e do Adolescente', numero: 'Lei 8.069/1990', caminho: '/leis/l8069.htm' },
  { id: 'leis-2003-l10-741', nome: 'Estatuto da Pessoa Idosa', numero: 'Lei 10.741/2003', caminho: '/leis/2003/l10.741.htm' },
  { id: 'ato2015-2018-2015-lei-l13146', nome: 'Estatuto da Pessoa com Deficiência', numero: 'Lei 13.146/2015', caminho: '/_ato2015-2018/2015/lei/l13146.htm' },
  { id: 'ato2004-2006-2006-lei-l11340', nome: 'Lei Maria da Penha', numero: 'Lei 11.340/2006', caminho: '/_ato2004-2006/2006/lei/l11340.htm' },
  { id: 'ato2004-2006-2006-lei-l11343', nome: 'Lei de Drogas', numero: 'Lei 11.343/2006', caminho: '/_ato2004-2006/2006/lei/l11343.htm' },
  { id: 'leis-l7210', nome: 'Lei de Execução Penal', numero: 'Lei 7.210/1984', caminho: '/leis/l7210.htm' },
  { id: 'leis-l9503compilado', nome: 'Código de Trânsito Brasileiro', numero: 'Lei 9.503/1997', caminho: '/leis/l9503compilado.htm' },
  { id: 'ato2011-2014-2014-lei-l12965', nome: 'Marco Civil da Internet', numero: 'Lei 12.965/2014', caminho: '/_ato2011-2014/2014/lei/l12965.htm' },
  { id: 'leis-l8245', nome: 'Lei do Inquilinato', numero: 'Lei 8.245/1991', caminho: '/leis/l8245.htm' },
  { id: 'leis-l6015compilada', nome: 'Lei de Registros Públicos', numero: 'Lei 6.015/1973', caminho: '/leis/l6015compilada.htm' },
  { id: 'ato2004-2006-2005-lei-l11101', nome: 'Lei de Recuperação Judicial e Falências', numero: 'Lei 11.101/2005', caminho: '/_ato2004-2006/2005/lei/l11101.htm' },
  { id: 'leis-l6404consol', nome: 'Lei das Sociedades por Ações', numero: 'Lei 6.404/1976', caminho: '/leis/l6404consol.htm' },
  { id: 'leis-l9307', nome: 'Lei de Arbitragem', numero: 'Lei 9.307/1996', caminho: '/leis/l9307.htm' },
  { id: 'leis-l6830', nome: 'Lei de Execução Fiscal', numero: 'Lei 6.830/1980', caminho: '/leis/l6830.htm' },
  { id: 'ato2007-2010-2009-lei-l12016', nome: 'Lei do Mandado de Segurança', numero: 'Lei 12.016/2009', caminho: '/_ato2007-2010/2009/lei/l12016.htm' },
  { id: 'leis-l5478', nome: 'Lei de Alimentos', numero: 'Lei 5.478/1968', caminho: '/leis/l5478.htm' },
  { id: 'leis-l8213cons', nome: 'Benefícios da Previdência Social', numero: 'Lei 8.213/1991', caminho: '/leis/l8213cons.htm' },
  { id: 'leis-l8742', nome: 'Lei Orgânica da Assistência Social', numero: 'Lei 8.742/1993', caminho: '/leis/l8742.htm' },
  { id: 'leis-l8112cons', nome: 'Regime Jurídico dos Servidores Públicos Federais', numero: 'Lei 8.112/1990', caminho: '/leis/l8112cons.htm' },
  { id: 'leis-l8429', nome: 'Lei de Improbidade Administrativa', numero: 'Lei 8.429/1992', caminho: '/leis/l8429.htm' },
  { id: 'leis-l9784', nome: 'Lei do Processo Administrativo Federal', numero: 'Lei 9.784/1999', caminho: '/leis/l9784.htm' },
  { id: 'ato2019-2022-2021-lei-l14133', nome: 'Lei de Licitações e Contratos Administrativos', numero: 'Lei 14.133/2021', caminho: '/_ato2019-2022/2021/lei/l14133.htm' },
];

const POR_ID = new Map(LEGISLACAO.map((lei) => [lei.id, { ...lei, url: BASE + lei.caminho }]));

function buscarLeiPorId(id) {
  return POR_ID.get(String(id || '').toLowerCase()) || null;
}

module.exports = { LEGISLACAO, buscarLeiPorId };
