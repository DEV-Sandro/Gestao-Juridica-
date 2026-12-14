// Seccionais da OAB e link oficial padrão da tabela de honorários (mesma lista do backend).
// O servidor pode sobrescrever qualquer link (configuração do admin); este arquivo garante que as 27 UFs sempre apareçam.
export interface SeccionalOab { uf: string; nome: string; url: string }

export const SECCIONAIS_OAB: SeccionalOab[] = [
  { uf: 'AC', nome: 'Acre', url: 'https://www.oabac.org.br/tabela-de-honorarios' },
  { uf: 'AL', nome: 'Alagoas', url: 'https://oab-al.org.br/certidao/tabela-de-honorarios-custas' },
  { uf: 'AP', nome: 'Amapá', url: 'https://www.oabap.org.br/' },
  { uf: 'AM', nome: 'Amazonas', url: 'https://www.oabam.org.br/honorarios/' },
  { uf: 'BA', nome: 'Bahia', url: 'https://adm.oab-ba.org.br/index.php/advogado/tabela-de-honorarios' },
  { uf: 'CE', nome: 'Ceará', url: 'https://oabce.org.br/servicos/tabela-honorarios/' },
  { uf: 'DF', nome: 'Distrito Federal', url: 'https://oabdf.org.br/urh/' },
  { uf: 'ES', nome: 'Espírito Santo', url: 'https://www.oabes.org.br/tabela-urh/' },
  { uf: 'GO', nome: 'Goiás', url: 'https://www.oabgo.org.br/tabela-de-honorarios/' },
  { uf: 'MA', nome: 'Maranhão', url: 'https://www.oabma.org.br/servicos/tabela-de-honorarios' },
  { uf: 'MT', nome: 'Mato Grosso', url: 'https://www.oabmt.org.br/tabela-honorarios' },
  { uf: 'MS', nome: 'Mato Grosso do Sul', url: 'https://oabms.org.br/icones-home/tabela-de-honorarios/' },
  { uf: 'MG', nome: 'Minas Gerais', url: 'https://www.oabmg.org.br/docs/prerrogativas/Tabela_Honorarios_Advocaticios_2023_1.pdf' },
  { uf: 'PA', nome: 'Pará', url: 'https://www.oab-pa.org.br/' },
  { uf: 'PB', nome: 'Paraíba', url: 'https://www.oabpb.org.br/tabela-de-honorarios' },
  { uf: 'PR', nome: 'Paraná', url: 'https://tabela.oabpr.org.br/' },
  { uf: 'PE', nome: 'Pernambuco', url: 'https://www.oabpe.org.br/valores' },
  { uf: 'PI', nome: 'Piauí', url: 'https://www.oabpi.org.br/servicos/tabelas-de-honorarios/' },
  { uf: 'RJ', nome: 'Rio de Janeiro', url: 'https://www.oabrj.org.br/tabela-de-honorarios' },
  { uf: 'RN', nome: 'Rio Grande do Norte', url: 'https://www.oabrn.org.br/pagina/tabela-de-honorarios' },
  { uf: 'RS', nome: 'Rio Grande do Sul', url: 'https://www2.oabrs.org.br/honorarios/' },
  { uf: 'RO', nome: 'Rondônia', url: 'https://www.oab-ro.org.br/servicos/ao-advogado/tabelas-de-honorarios/' },
  { uf: 'RR', nome: 'Roraima', url: 'https://oabrr.org.br/' },
  { uf: 'SC', nome: 'Santa Catarina', url: 'https://oab-sc.org.br/honorarios' },
  { uf: 'SP', nome: 'São Paulo', url: 'https://www.oabsp.org.br/noticia/24-03-14-1212-tabela-de-honorarios' },
  { uf: 'SE', nome: 'Sergipe', url: 'https://oabsergipe.org.br/tabela-de-honorarios/' },
  { uf: 'TO', nome: 'Tocantins', url: 'https://www.oabto.org.br/tabela-de-honorarios' },
];
