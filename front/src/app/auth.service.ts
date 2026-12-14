import type { TextoLei } from './shared/legislacao-catalogo';
import { Injectable, inject } from '@angular/core';
import {
  Auth,
  GoogleAuthProvider,
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  confirmPasswordReset,
  verifyPasswordResetCode
} from '@angular/fire/auth';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, filter, firstValueFrom, take } from 'rxjs';

import { environment } from '../environments/environment';
import { AppUser, ConviteMembroPayload, UserRole } from './models/app-user.model';
import { ClientePayload, ClienteRecord } from './models/client.model';
import { ApontamentoHoras, LancamentoFinanceiro, LancamentoTipo, ResumoFinanceiro } from './models/financeiro.model';
import { CentralAssistente, Rentabilidade } from './models/assistente.model';
import {
  CatalogoPlanos,
  ContratacaoPayload,
  EscritorioInfo,
  IniciarAssinaturaPayload,
  PagamentoClienteConfig,
  PlataformaEscritorioDetalhe,
  PlataformaEscritorioLinha,
  PlataformaResumo,
  PortalResumo
} from './models/conta.model';
import { ContaResumo } from './models/app-user.model';
import {
  InviteAcceptancePayload,
  InviteAcceptanceResult,
  InviteCreateResponse,
  InviteSummary
} from './models/invite.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private auth = inject(Auth);
  private router = inject(Router);
  private http = inject(HttpClient);

  private apiUrl = environment.apiUrl;

  private currentUserSubject = new BehaviorSubject<AppUser | null>(null);
  readonly currentUser$: Observable<AppUser | null> = this.currentUserSubject.asObservable();

  // "Pronto" = o Firebase já respondeu e, se há usuário, o perfil (papel, escritório) já veio da API.
  private readySubject = new BehaviorSubject<boolean>(false);

  constructor() {
    onAuthStateChanged(this.auth, async (fbUser) => {
      this.readySubject.next(false);
      if (!fbUser) {
        this.currentUserSubject.next(null);
        this.readySubject.next(true);
        return;
      }

      this.currentUserSubject.next(this.fromFirebaseUser(fbUser));

      try {
        await this.carregarPerfilDoBackend();
      } catch (err) {
        console.error('[AuthService] Falha ao carregar perfil do backend', err);
      } finally {
        this.readySubject.next(true);
      }
    });
  }

  /** Espera a sessão ser resolvida (usado pelos guards de rota). */
  async whenReady(): Promise<AppUser | null> {
    await firstValueFrom(this.readySubject.pipe(filter(Boolean), take(1)));
    return this.currentUserSubject.value;
  }

  get currentUser(): AppUser | null {
    return this.currentUserSubject.value;
  }

  private fromFirebaseUser(fb: FirebaseUser): AppUser {
    return {
      uid: fb.uid,
      email: fb.email,
      displayName: fb.displayName,
      photoURL: fb.photoURL,
      role: 'CLIENT'
    };
  }

  async loginEmail(email: string, pass: string) {
    await signInWithEmailAndPassword(this.auth, email, pass);
  }

  async loginGoogle() {
    await signInWithPopup(this.auth, new GoogleAuthProvider());
  }

  async getAuthToken(): Promise<string | null> {
    const user = this.auth.currentUser;
    return user ? await user.getIdToken() : null;
  }

  enviarTokenParaBackend(token: string) {
    return this.http.post<{ role: UserRole; uid: string; usuario: string }>(
      `${this.apiUrl}/api/login-seguro`,
      { token }
    );
  }

  async logout() {
    await signOut(this.auth);
    this.currentUserSubject.next(null);
    this.router.navigate(['/login']);
  }

  async carregarPerfilDoBackend(): Promise<AppUser | null> {
    const dados = await firstValueFrom(this.http.get<AppUser>(`${this.apiUrl}/api/me`));
    return this.aplicarPerfilRecebido(dados);
  }

  async atualizarMeuPerfil(dados: Partial<AppUser>): Promise<AppUser> {
    const atualizado = await firstValueFrom(this.http.put<AppUser>(`${this.apiUrl}/api/me`, dados));
    return this.aplicarPerfilRecebido(atualizado);
  }

  async aplicarPerfilRecebido(dados: AppUser): Promise<AppUser> {
    if (
      this.auth.currentUser &&
      (dados.displayName !== undefined || dados.photoURL !== undefined)
    ) {
      await updateProfile(this.auth.currentUser, {
        displayName:
          dados.displayName === undefined ? this.auth.currentUser.displayName : dados.displayName,
        photoURL:
          dados.photoURL === undefined ? this.auth.currentUser.photoURL : dados.photoURL
      });
    }

    const merged: AppUser = {
      ...(this.currentUserSubject.value ?? ({} as AppUser)),
      ...dados
    };
    this.currentUserSubject.next(merged);
    return merged;
  }

  listarEquipe() {
    return this.http.get<AppUser[]>(`${this.apiUrl}/api/equipe`);
  }

  convidarMembro(payload: ConviteMembroPayload) {
    return this.http.post<InviteCreateResponse>(
      `${this.apiUrl}/api/equipe/convidar`,
      payload
    );
  }

  atualizarRoleMembro(uid: string, role: UserRole) {
    return this.http.put<AppUser>(`${this.apiUrl}/api/equipe/${uid}/role`, { role });
  }

  removerMembro(uid: string) {
    return this.http.delete(`${this.apiUrl}/api/equipe/${uid}`);
  }

  listarProcessos() {
    return this.http.get(`${this.apiUrl}/api/processos`);
  }

  pegarProcessoPeloId(id: string) {
    return this.http.get(`${this.apiUrl}/api/processos/${id}`);
  }

  salvarProcesso(dados: any) {
    return this.http.post(`${this.apiUrl}/api/processos`, dados);
  }

  atualizarProcesso(id: string, dados: any) {
    return this.http.put(`${this.apiUrl}/api/processos/${id}`, dados);
  }

  excluirProcesso(id: string) {
    return this.http.delete(`${this.apiUrl}/api/processos/${id}`);
  }

  listarEtapas(procId: string) {
    return this.http.get(`${this.apiUrl}/api/processos/${procId}/etapas`);
  }

  criarEtapa(procId: string, dados: any) {
    return this.http.post(`${this.apiUrl}/api/processos/${procId}/etapas`, dados);
  }

  atualizarEtapa(procId: string, etapaId: string, dados: any) {
    return this.http.put(`${this.apiUrl}/api/processos/${procId}/etapas/${etapaId}`, dados);
  }

  atualizarStatusEtapa(procId: string, etapaId: string, status: string) {
    return this.atualizarEtapa(procId, etapaId, { status });
  }

  excluirEtapa(procId: string, etapaId: string) {
    return this.http.delete(`${this.apiUrl}/api/processos/${procId}/etapas/${etapaId}`);
  }

  listarHistoricoProcesso(procId: string) {
    return this.http.get(`${this.apiUrl}/api/processos/${procId}/historico`);
  }

  pegarTabelasOAB() {
    return this.http.get<Record<string, string>>(`${this.apiUrl}/api/honorarios`);
  }

  pegarTextoLei(id: string) {
    return this.http.get<TextoLei>(`${this.apiUrl}/api/legislacao/${encodeURIComponent(id)}`);
  }

  listarLancamentos() {
    return this.http.get<LancamentoFinanceiro[]>(`${this.apiUrl}/api/lancamentos`);
  }

  obterResumoFinanceiro() {
    return this.http.get<ResumoFinanceiro>(`${this.apiUrl}/api/financeiro/resumo`);
  }

  criarLancamento(payload: { descricao: string; tipo: LancamentoTipo; valor: number; vencimento: string; parcelas: number; processoId: string | null; formaPagamento: string | null }) {
    return this.http.post<LancamentoFinanceiro[]>(`${this.apiUrl}/api/lancamentos`, payload);
  }

  atualizarLancamento(id: string, payload: Record<string, unknown>) {
    return this.http.put<LancamentoFinanceiro>(`${this.apiUrl}/api/lancamentos/${id}`, payload);
  }

  excluirLancamento(id: string) {
    return this.http.delete(`${this.apiUrl}/api/lancamentos/${id}`);
  }

  obterAssistente() {
    return this.http.get<CentralAssistente>(`${this.apiUrl}/api/assistente`);
  }

  confirmarPrazo(processoId: string) {
    return this.http.post<{ mensagem: string; prazo: string; prazoConfirmadoEm: string; prazoConfirmadoPorNome: string }>(
      `${this.apiUrl}/api/processos/${processoId}/confirmar-prazo`,
      {}
    );
  }

  obterRentabilidade(filtro: { de?: string | null; ate?: string | null; metaHora?: number | null }) {
    const params: Record<string, string> = {};
    if (filtro.de) params['de'] = filtro.de;
    if (filtro.ate) params['ate'] = filtro.ate;
    if (filtro.metaHora && filtro.metaHora > 0) params['metaHora'] = String(filtro.metaHora);
    return this.http.get<Rentabilidade>(`${this.apiUrl}/api/financeiro/rentabilidade`, { params });
  }

  listarApontamentos() {
    return this.http.get<ApontamentoHoras[]>(`${this.apiUrl}/api/apontamentos`);
  }

  criarApontamento(payload: { processoId: string; descricao: string; data: string; minutos: number; valorHora: number; custoHora: number }) {
    return this.http.post<ApontamentoHoras>(`${this.apiUrl}/api/apontamentos`, payload);
  }

  excluirApontamento(id: string) {
    return this.http.delete(`${this.apiUrl}/api/apontamentos/${id}`);
  }

  listarClientes() {
    return this.http.get<ClienteRecord[]>(`${this.apiUrl}/api/clientes`);
  }

  criarCliente(payload: ClientePayload) {
    return this.http.post<ClienteRecord>(`${this.apiUrl}/api/clientes`, payload);
  }

  atualizarCliente(id: string, payload: ClientePayload) {
    return this.http.put<ClienteRecord>(`${this.apiUrl}/api/clientes/${id}`, payload);
  }

  excluirCliente(id: string) {
    return this.http.delete<{
      mensagem: string;
      possuiProcessosVinculados: boolean;
      totalProcessosVinculados: number;
    }>(`${this.apiUrl}/api/clientes/${id}`);
  }

  salvarOrcamentoProcesso(id: string, dados: any) {
    return this.http.put(`${this.apiUrl}/api/processos/${id}/orcamento`, dados);
  }

  converterOrcamentoEmContrato(id: string, dados: any) {
    return this.http.post(`${this.apiUrl}/api/processos/${id}/orcamento/converter-contrato`, dados);
  }

  registrarDocumentoGerado(id: string, dados: any) {
    return this.http.post(`${this.apiUrl}/api/processos/${id}/documentos/registrar`, dados);
  }

  verificarConvite(token: string) {
    return this.http.get<InviteSummary>(`${this.apiUrl}/api/convites/${token}`);
  }

  aceitarConvite(payload: InviteAcceptancePayload) {
    return this.http.post<InviteAcceptanceResult>(`${this.apiUrl}/api/convites/aceitar`, payload);
  }

  // ---- Senha

  solicitarRedefinicaoSenha(email: string) {
    return this.http.post<{ mensagem: string }>(`${this.apiUrl}/api/auth/esqueci-senha`, { email });
  }

  /** Confere o código do link do e-mail e devolve o e-mail da conta. */
  verificarCodigoRedefinicao(codigo: string): Promise<string> {
    return verifyPasswordResetCode(this.auth, codigo);
  }

  confirmarNovaSenha(codigo: string, novaSenha: string): Promise<void> {
    return confirmPasswordReset(this.auth, codigo, novaSenha);
  }

  // ---- Compra e assinatura

  obterPlanos() {
    return this.http.get<CatalogoPlanos>(`${this.apiUrl}/api/planos`);
  }

  contratar(payload: ContratacaoPayload) {
    return this.http.post<{ mensagem: string }>(`${this.apiUrl}/api/contratacao`, payload);
  }

  obterAssinatura() {
    return this.http.get<{ conta: ContaResumo; planos: CatalogoPlanos['planos'] }>(`${this.apiUrl}/api/assinatura`);
  }

  iniciarAssinatura(payload: IniciarAssinaturaPayload) {
    return this.http.post<{ invoiceUrl: string | null; plano: string; ciclo: string }>(
      `${this.apiUrl}/api/assinatura/iniciar`,
      payload
    );
  }

  cancelarCobrancaAutomatica() {
    return this.http.post<{ cancelada: boolean; trialAte: string | null }>(
      `${this.apiUrl}/api/assinatura/cancelar-cobranca-automatica`,
      {}
    );
  }

  obterEscritorio() {
    return this.http.get<EscritorioInfo>(`${this.apiUrl}/api/escritorio`);
  }

  atualizarEscritorio(payload: { nome?: string; pagamentoCliente?: PagamentoClienteConfig }) {
    return this.http.put<EscritorioInfo>(`${this.apiUrl}/api/escritorio`, payload);
  }

  // ---- Portal do cliente

  convidarClienteParaPortal(clienteId: string) {
    return this.http.post<InviteCreateResponse>(`${this.apiUrl}/api/clientes/${clienteId}/convidar-portal`, {});
  }

  obterResumoPortal() {
    return this.http.get<PortalResumo>(`${this.apiUrl}/api/portal/resumo`);
  }

  informarPagamentoPortal(lancamentoId: string) {
    return this.http.post<{ mensagem: string }>(
      `${this.apiUrl}/api/portal/parcelas/${lancamentoId}/informar-pagamento`,
      {}
    );
  }

  // ---- Painel da plataforma

  plataformaResumo() {
    return this.http.get<PlataformaResumo>(`${this.apiUrl}/api/plataforma/resumo`);
  }

  plataformaEscritorios() {
    return this.http.get<PlataformaEscritorioLinha[]>(`${this.apiUrl}/api/plataforma/escritorios`);
  }

  plataformaEscritorio(id: string) {
    return this.http.get<PlataformaEscritorioDetalhe>(`${this.apiUrl}/api/plataforma/escritorios/${id}`);
  }

  plataformaAtualizarEscritorio(id: string, dados: Record<string, unknown>) {
    return this.http.put<PlataformaEscritorioDetalhe>(`${this.apiUrl}/api/plataforma/escritorios/${id}`, dados);
  }

  plataformaCriarEscritorio(dados: { nomeResponsavel: string; nomeEscritorio: string; email: string; plano: string }) {
    return this.http.post<{ mensagem: string; emailEnviado: boolean; acceptUrl?: string }>(
      `${this.apiUrl}/api/plataforma/escritorios`,
      dados
    );
  }

  plataformaAlterarUsuario(escritorioId: string, uid: string, ativo: boolean) {
    return this.http.put(`${this.apiUrl}/api/plataforma/escritorios/${escritorioId}/usuarios/${uid}`, { ativo });
  }

  plataformaReenviarConvite(escritorioId: string, conviteId: string) {
    return this.http.post<InviteCreateResponse>(
      `${this.apiUrl}/api/plataforma/escritorios/${escritorioId}/convites/${conviteId}/reenviar`,
      {}
    );
  }
}
