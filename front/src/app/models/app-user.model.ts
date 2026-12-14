export type UserRole = 'ADMIN' | 'ADVOGADO' | 'CLIENT';

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  role: UserRole;
  telefone?: string | null;
  cargo?: string | null;
  oab?: string | null;
  criadoEm?: string | null;
  ativo?: boolean;
  escritorioId?: string | null;
  clienteId?: string | null;
  platformAdmin?: boolean;
  conta?: ContaResumo | null;
}

export type StatusConta =
  | 'TRIAL'
  | 'ATIVO'
  | 'INADIMPLENTE'
  | 'SUSPENSO'
  | 'CANCELADO'
  | 'TRIAL_EXPIRADO'
  | 'LEGADO';

/** Situação da assinatura do escritório, vinda de /api/me e /api/assinatura. */
export interface ContaResumo {
  id?: string;
  nome: string | null;
  status?: StatusConta;
  permitido?: boolean;
  motivo?: string | null;
  diasRestantesTeste?: number | null;
  avisoPagamento?: boolean;
  trialAte?: string | null;
  plano?: string | null;
  planoNome?: string | null;
  ciclo?: 'MENSAL' | 'ANUAL' | null;
  limiteUsuarios?: number | null;
  vagasUsadas?: number;
  cobrancaConfigurada?: boolean;
  assinaturaPendente?: { plano: string; ciclo: string; invoiceUrl?: string | null } | null;
  cobrancaAutomatica?: CobrancaAutomatica | null;
}

/** Cobrança automática do teste: só mostra bandeira e 4 últimos dígitos do cartão. */
export interface CobrancaAutomatica {
  ativa: boolean;
  plano: string | null;
  planoNome: string | null;
  ciclo: 'MENSAL' | 'ANUAL' | null;
  valor: number | null;
  primeiraCobranca: string | null;
  cartaoBandeira: string | null;
  cartaoFinal: string | null;
  ultimaFalha: { em: string } | null;
}

export interface ConviteMembroPayload {
  email: string;
  displayName: string;
  role: UserRole;
  cargo?: string;
  oab?: string;
}
