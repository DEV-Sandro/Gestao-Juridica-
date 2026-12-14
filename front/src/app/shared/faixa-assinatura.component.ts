import { CommonModule } from '@angular/common';
import { Component, OnDestroy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Subscription } from 'rxjs';

import { AuthService } from '../auth.service';
import { AppUser } from '../models/app-user.model';

/** Faixa discreta no topo do sistema: dias restantes do teste ou aviso de pagamento em atraso. */
@Component({
  selector: 'app-faixa-assinatura',
  standalone: true,
  imports: [CommonModule, RouterLink, MatIconModule],
  template: `
    @if (mensagem) {
      <div class="faixa" [class.faixa-alerta]="alerta" role="status">
        <mat-icon aria-hidden="true">{{ alerta ? 'warning_amber' : 'hourglass_top' }}</mat-icon>
        <span>{{ mensagem }}</span>
        @if (user?.role === 'ADMIN') {
          <a routerLink="/assinatura">{{ alerta ? 'Regularizar agora' : 'Escolher plano' }}</a>
        }
      </div>
    }
  `,
  styles: [`
    .faixa { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 16px; margin-bottom: 14px;
      border: 1px solid var(--border-strong); border-radius: 10px; background: var(--surface-soft); color: var(--text-main); font-size: 14px; }
    .faixa mat-icon { color: var(--brand-primary); }
    .faixa a { margin-left: auto; font-weight: 700; color: var(--brand-primary); text-decoration: none; }
    .faixa-alerta { border-color: var(--status-urgent); }
    .faixa-alerta mat-icon { color: var(--status-urgent); }
  `]
})
export class FaixaAssinaturaComponent implements OnDestroy {
  private auth = inject(AuthService);
  user: AppUser | null = null;
  mensagem = '';
  alerta = false;
  private sub: Subscription;

  constructor() {
    this.sub = this.auth.currentUser$.subscribe((user) => {
      this.user = user;
      const conta = user?.conta;
      this.mensagem = '';
      this.alerta = false;
      if (!conta) return;
      if (conta.status === 'TRIAL' && conta.diasRestantesTeste != null) {
        const dias = conta.diasRestantesTeste;
        this.mensagem = dias <= 1 ? 'Seu teste grátis termina hoje.' : `Seu teste grátis termina em ${dias} dias.`;
      } else if (conta.avisoPagamento) {
        this.alerta = true;
        this.mensagem = 'Há uma cobrança em atraso. O acesso será bloqueado se não for regularizada.';
      }
    });
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }
}
