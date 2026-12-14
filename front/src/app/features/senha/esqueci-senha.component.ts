import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { AuthService } from '../../auth.service';

@Component({
  selector: 'app-esqueci-senha',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatButtonModule, MatIconModule],
  styleUrls: ['../../shared/auth-pagina.scss'],
  template: `
    <div class="auth-wrap">
      <section class="auth-card card-glass">
        <div class="auth-topo"><a routerLink="/login" class="voltar"><mat-icon aria-hidden="true">arrow_back</mat-icon> Voltar ao login</a></div>

        @if (enviado) {
          <div class="sucesso" role="status">
            <mat-icon aria-hidden="true">mark_email_read</mat-icon>
            <h2>Confira seu e-mail</h2>
            <p>Se <strong>{{ email }}</strong> estiver cadastrado, enviamos um link para criar uma nova senha. Ele vale por 1 hora. Veja também a caixa de spam.</p>
            <a routerLink="/login" class="btn-premium" mat-flat-button>Voltar ao login</a>
          </div>
        } @else {
          <div class="marca">
            <div class="logo"><img src="assets/justapro-mark.svg" alt="" /></div>
            <h1 class="font-heading">Esqueceu a senha?</h1>
            <p>Informe o e-mail da sua conta e enviaremos um link para você criar uma nova senha.</p>
          </div>
          <form (ngSubmit)="enviar()">
            <label class="campo"><span>E-mail</span>
              <input type="email" [(ngModel)]="email" name="email" autocomplete="username" placeholder="voce@escritorio.com" required />
            </label>
            @if (erro) { <p class="erro" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erro }}</p> }
            <button mat-flat-button class="btn-premium" type="submit" [disabled]="enviando">{{ enviando ? 'Enviando…' : 'Enviar link de redefinição' }}</button>
          </form>
        }
      </section>
    </div>
  `
})
export class EsqueciSenhaComponent implements OnInit {
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);

  email = '';
  enviando = false;
  enviado = false;
  erro = '';

  ngOnInit(): void {
    this.email = this.route.snapshot.queryParamMap.get('email') || '';
  }

  async enviar(): Promise<void> {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.erro = 'Informe um e-mail válido.';
      return;
    }
    this.enviando = true;
    this.erro = '';
    try {
      await firstValueFrom(this.auth.solicitarRedefinicaoSenha(this.email.trim()));
      this.enviado = true;
    } catch (e: any) {
      this.erro = e?.status === 429 ? 'Muitas tentativas. Tente novamente mais tarde.' : 'Não foi possível enviar agora. Tente novamente.';
    } finally {
      this.enviando = false;
    }
  }
}
