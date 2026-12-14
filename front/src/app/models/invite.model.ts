export interface InviteSummary {
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED' | 'INVALID' | 'NOT_FOUND';
  hasInvite?: boolean;
  tipo?: 'EQUIPE' | 'PORTAL_CLIENTE' | 'NOVO_ESCRITORIO';
  nomeEscritorio?: string | null;
  email?: string;
  displayName?: string;
  role?: string;
  cargo?: string | null;
  oab?: string | null;
  expiresAt?: string;
  canAccept?: boolean;
}

export interface InviteAcceptancePayload {
  token: string;
  password: string;
  displayName: string;
  telefone?: string | null;
  cargo?: string | null;
  oab?: string | null;
}

export interface InviteAcceptanceResult {
  mensagem: string;
  email: string;
  displayName: string;
  tipo?: 'EQUIPE' | 'PORTAL_CLIENTE' | 'NOVO_ESCRITORIO';
}

export interface InviteCreateResponse {
  mensagem: string;
  email: string;
  emailEnviado: boolean;
  /** Só vem quando o e-mail não pôde ser enviado: o admin compartilha o link manualmente. */
  acceptUrl?: string;
  expiresAt: string;
}
