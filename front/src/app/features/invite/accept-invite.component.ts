import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { AuthService } from '../../auth.service';
import { InviteSummary } from '../../models/invite.model';
import { regrasDaSenha, senhaValida } from '../../shared/senha-regras';

@Component({
  selector: 'app-accept-invite',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSnackBarModule
  ],
  templateUrl: './accept-invite.component.html',
  styleUrls: ['./accept-invite.component.scss']
})
export class AcceptInviteComponent implements OnInit {
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private snack = inject(MatSnackBar);

  carregando = true;
  salvando = false;
  summary: InviteSummary | null = null;
  token = '';
  linkConvite = '';

  displayName = '';
  telefone = '';
  cargo = '';
  oab = '';
  password = '';
  confirmPassword = '';

  ngOnInit(): void {
    document.body.setAttribute('data-theme', localStorage.getItem('justapro-theme') === 'dark' ? 'dark' : 'light');

    this.route.queryParamMap.subscribe(async (params) => {
      this.token = params.get('token')?.trim() || '';
      await this.recarregarEstado();
    });
  }

  async validarLinkColado(): Promise<void> {
    const token = this.extrairToken(this.linkConvite);
    if (!token) {
      this.snack.open('Cole o link completo recebido ou o token do convite.', 'Fechar', {
        duration: 3500,
        panelClass: ['snack-error']
      });
      return;
    }

    this.token = token;
    await this.recarregarEstado();
  }

  async aceitarConvite(): Promise<void> {
    if (!this.summary?.canAccept || !this.token) {
      return;
    }

    if (!this.displayName.trim()) {
      this.notificarErro('Informe seu nome para concluir o cadastro.');
      return;
    }

    if (!senhaValida(this.password)) {
      this.notificarErro('A senha ainda não cumpre todas as regras.');
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.notificarErro('A confirmacao da senha nao confere.');
      return;
    }

    this.salvando = true;

    try {
      await firstValueFrom(
        this.authService.aceitarConvite({
          token: this.token,
          password: this.password,
          displayName: this.displayName.trim(),
          telefone: this.telefone.trim() || null,
          cargo: this.cargo.trim() || null,
          oab: this.oab.trim() || null
        })
      );

      await this.authService.loginEmail(this.summary.email || '', this.password);
      const authToken = await this.authService.getAuthToken();

      if (authToken) {
        const resposta = await firstValueFrom(this.authService.enviarTokenParaBackend(authToken));
        this.snack.open('Conta ativada com sucesso. Bem-vindo ao JustaPro!', 'OK', {
          duration: 3500,
          panelClass: ['snack-success']
        });
        await this.router.navigate([resposta.role === 'CLIENT' ? '/cliente' : '/advogado/dashboard']);
        return;
      }

      await this.router.navigate(['/login']);
    } catch (error: any) {
      this.notificarErro(
        error?.error?.mensagem || error?.message || 'Nao foi possivel concluir o convite.'
      );
    } finally {
      this.salvando = false;
    }
  }

  private async recarregarEstado(): Promise<void> {
    this.carregando = true;

    try {
      if (this.token) {
        this.summary = await firstValueFrom(this.authService.verificarConvite(this.token));
        this.preencherCampos();
        return;
      }

      this.summary = null;
    } catch (error: any) {
      this.summary = {
        status: error?.status === 410 ? 'EXPIRED' : 'INVALID',
        hasInvite: false
      };
    } finally {
      this.carregando = false;
    }
  }

  get regras() {
    return regrasDaSenha(this.password);
  }

  get titulo(): string {
    switch (this.summary?.tipo) {
      case 'NOVO_ESCRITORIO': return 'Ative o seu escritório no JustaPro';
      case 'PORTAL_CLIENTE': return 'Crie sua senha de acesso';
      default: return 'Finalize sua conta no JustaPro';
    }
  }

  get subtitulo(): string {
    const escritorio = this.summary?.nomeEscritorio;
    switch (this.summary?.tipo) {
      case 'NOVO_ESCRITORIO':
        return `Crie sua senha para entrar como administrador${escritorio ? ' de ' + escritorio : ''} e começar o teste grátis.`;
      case 'PORTAL_CLIENTE':
        return `${escritorio || 'Seu escritório'} liberou o acesso para você acompanhar seus pagamentos. Crie uma senha para entrar.`;
      default:
        return `Conclua a criação da senha e confirme seus dados para entrar${escritorio ? ' no ' + escritorio : ' no escritório'}.`;
    }
  }

  get ehCliente(): boolean {
    return this.summary?.tipo === 'PORTAL_CLIENTE';
  }

  private preencherCampos(): void {
    this.displayName = this.summary?.displayName || '';
    this.cargo = this.summary?.cargo || '';
    this.oab = this.summary?.oab || '';
  }

  private extrairToken(valor: string): string {
    const trimmed = valor.trim();
    if (!trimmed) {
      return '';
    }

    if (!trimmed.includes('http')) {
      return trimmed;
    }

    try {
      const url = new URL(trimmed);
      return url.searchParams.get('token')?.trim() || '';
    } catch {
      return '';
    }
  }

  private notificarErro(mensagem: string): void {
    this.snack.open(mensagem, 'Fechar', {
      duration: 4200,
      panelClass: ['snack-error']
    });
  }
}
