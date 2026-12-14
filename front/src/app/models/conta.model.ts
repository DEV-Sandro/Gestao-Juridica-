export interface PlanoPublico {
  id: 'SOLO' | 'ESCRITORIO' | 'BANCA' | 'GRANDE';
  nome: string;
  descricao: string;
  limiteUsuarios: number;
  mensal: number | null;
  anual: number | null;
}

export interface CatalogoPlanos {
  diasTeste: number;
  planos: PlanoPublico[];
  /** Quando true, o cadastro do teste pede cartão (validado, sem cobrança nos primeiros dias). */
  exigeCartao?: boolean;
}

export interface ContratacaoPayload {
  nomeResponsavel: string;
  nomeEscritorio: string;
  email: string;
  plano: string;
  aceiteTermos: boolean;
  site?: string;
  ciclo?: 'MENSAL' | 'ANUAL';
  aceiteCobranca?: boolean;
  cpfCnpj?: string;
  telefone?: string;
  cep?: string;
  numeroEndereco?: string;
  cartao?: { titular: string; numero: string; mes: string; ano: string; cvv: string };
}

export interface PagamentoClienteConfig {
  beneficiario?: string | null;
  pixTipo?: 'CPF' | 'CNPJ' | 'EMAIL' | 'TELEFONE' | 'ALEATORIA' | null;
  pixChave?: string | null;
  linkPagamento?: string | null;
  instrucoes?: string | null;
}

export interface EscritorioInfo {
  id: string;
  nome: string | null;
  pagamentoCliente: PagamentoClienteConfig | null;
}

export interface IniciarAssinaturaPayload {
  plano: string;
  ciclo: 'MENSAL' | 'ANUAL';
  cpfCnpj: string;
  formaPagamento?: 'UNDEFINED' | 'PIX' | 'BOLETO' | 'CREDIT_CARD';
  nome?: string;
}

// ---- Painel da plataforma

export interface PlataformaResumo {
  totalEscritorios: number;
  contagemPorStatus: Record<string, number>;
  totalUsuariosEquipe: number;
  comAcessoBloqueado: number;
}

export interface PlataformaEscritorioLinha {
  id: string;
  nome: string;
  legado: boolean;
  status: string;
  permitido: boolean;
  plano: string | null;
  ciclo: string | null;
  limiteUsuarios: number | null;
  trialAte: string | null;
  diasRestantesTeste: number | null;
  equipeAtiva: number;
  clientesPortal: number;
  responsavelEmail: string | null;
  criadoEm: string | null;
}

export interface PlataformaUsuario {
  uid: string;
  nome: string | null;
  email: string | null;
  role: string;
  ativo: boolean;
  criadoEm: string | null;
}

export interface PlataformaEscritorioDetalhe extends PlataformaEscritorioLinha {
  documento: string | null;
  ultimoPagamentoEm: string | null;
  aceiteTermos: { versao: string; em: string } | null;
  notaInterna: string | null;
  usuarios: PlataformaUsuario[];
  convitesPendentes: { id: string; email: string; nome: string; role: string; tipo: string; expiresAt: string }[];
}

// ---- Portal do cliente

export interface PortalParcela {
  id: string;
  numero: number;
  valor: number;
  vencimento: string | null;
  status: 'PENDENTE' | 'ATRASADO' | 'PAGO' | 'CANCELADO';
  pagoEm: string | null;
  pagamentoInformadoEm: string | null;
}

export interface PortalAcordo {
  id: string;
  descricao: string;
  tipo: string;
  processoTitulo: string | null;
  totalParcelas: number;
  parcelasPagas: number;
  parcelasRestantes: number;
  parcelasAtrasadas: number;
  valorTotal: number;
  valorPago: number;
  valorRestante: number;
  proximoVencimento: string | null;
  quitado: boolean;
  parcelas: PortalParcela[];
}

export interface PortalResumo {
  vinculado: boolean;
  escritorioNome?: string | null;
  acordos: PortalAcordo[];
  totais: { emAberto: number; atrasado: number; pago: number };
  proximaParcela: { id: string; valor: number; vencimento: string; status: string; descricao: string } | null;
  pagamento: PagamentoClienteConfig;
}
