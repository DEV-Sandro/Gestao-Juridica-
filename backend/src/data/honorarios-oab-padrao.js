// Links oficiais das tabelas de honorários das 27 seccionais da OAB.
// Conferidos em 30/11/2026 nos sites das próprias seccionais (ou nos links que elas publicam).
// Preferimos a PÁGINA oficial da tabela (não o PDF), porque o PDF muda a cada atualização.
// O admin da plataforma pode sobrescrever qualquer UF em Firestore: configuracoes/honorarios.
const HONORARIOS_OAB_PADRAO = {
  AC: 'https://www.oabac.org.br/tabela-de-honorarios',
  AL: 'https://oab-al.org.br/certidao/tabela-de-honorarios-custas',
  AM: 'https://www.oabam.org.br/honorarios/',
  AP: 'https://www.oabap.org.br/',
  BA: 'https://adm.oab-ba.org.br/index.php/advogado/tabela-de-honorarios',
  CE: 'https://oabce.org.br/servicos/tabela-honorarios/',
  DF: 'https://oabdf.org.br/urh/',
  ES: 'https://www.oabes.org.br/tabela-urh/',
  GO: 'https://www.oabgo.org.br/tabela-de-honorarios/',
  MA: 'https://www.oabma.org.br/servicos/tabela-de-honorarios',
  MG: 'https://www.oabmg.org.br/docs/prerrogativas/Tabela_Honorarios_Advocaticios_2023_1.pdf',
  MS: 'https://oabms.org.br/icones-home/tabela-de-honorarios/',
  MT: 'https://www.oabmt.org.br/tabela-honorarios',
  PA: 'https://www.oab-pa.org.br/',
  PB: 'https://www.oabpb.org.br/tabela-de-honorarios',
  PE: 'https://www.oabpe.org.br/valores',
  PI: 'https://www.oabpi.org.br/servicos/tabelas-de-honorarios/',
  PR: 'https://tabela.oabpr.org.br/',
  RJ: 'https://www.oabrj.org.br/tabela-de-honorarios',
  RN: 'https://www.oabrn.org.br/pagina/tabela-de-honorarios',
  RO: 'https://www.oab-ro.org.br/servicos/ao-advogado/tabelas-de-honorarios/',
  RR: 'https://oabrr.org.br/',
  RS: 'https://www2.oabrs.org.br/honorarios/',
  SC: 'https://oab-sc.org.br/honorarios',
  SE: 'https://oabsergipe.org.br/tabela-de-honorarios/',
  SP: 'https://www.oabsp.org.br/noticia/24-03-14-1212-tabela-de-honorarios',
  TO: 'https://www.oabto.org.br/tabela-de-honorarios'
};

module.exports = { HONORARIOS_OAB_PADRAO };
