import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { AuthService } from '../../auth.service';
import { regrasDaSenha, senhaValida } from '../../shared/senha-regras';

@Component({
  selector: 'app-redefinir-senha',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatButtonModule, MatIconModule],
  styleUrls: ['../../shared/auth-pagina.scss'],
  template: `
    <div class="auth-wrap">
      <section class="auth-card card-glass">
        <div class="auth-topo"><a routerLink="/login" class="voltar"><mat-icon aria-hidden="true">arrow_back</mat-icon> Voltar ao login</a></div>

        @if (estado === 'verificando') {
          <div class="sucesso"><p>Verificando o link…</p></div>
        } @else if (estado === 'invalido') {
          <div class="sucesso" role="alert">
            <mat-icon aria-hidden="true" style="color: var(--status-overdue)">link_off</mat-icon>
            <h2>Link inválido ou vencido</h2>
            <p>Este link de redefinição já foi usado ou expirou. Peça um novo para continuar.</p>
            <a routerLink="/esqueci-senha" class="btn-premium" mat-flat-button>Pedir novo link</a>
          </div>
        } @else if (estado === 'concluido') {
          <div class="sucesso" role="status">
            <mat-icon aria-hidden="true">check_circle</mat-icon>
            <h2>Senha alterada</h2>
            <p>Pronto! Já pode entrar com a nova senha.</p>
            <a routerLink="/login" class="btn-premium" mat-flat-button>Ir para o login</a>
          </div>
        } @else {
          <div class="marca">
            <div class="logo"><img src="assets/justapro-mark.svg" alt="" /></div>
            <h1 class="font-heading">Criar nova senha</h1>
            <p>Conta: <strong>{{ emailConta }}</strong></p>
          </div>
          <form (ngSubmit)="salvar()">
            <label class="campo"><span>Nova senha</span>
              <input type="password" [(ngModel)]="senha" name="senha" autocomplete="new-password" required />
            </label>
            <ul class="regras" aria-label="Regras da senha">
              @for (r of regras; track r.texto) { <li [class.ok]="r.ok"><mat-icon aria-hidden="true">{{ r.ok ? 'check_circle' : 'radio_button_unchecked' }}</mat-icon>{{ r.texto }}</li> }
            </ul>
            <label class="campo"><span>Confirmar nova senha</span>
              <input type="password" [(ngModel)]="confirmacao" name="confirmacao" autocomplete="new-password" required />
            </label>
            @if (erro) { <p class="erro" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erro }}</p> }
            <button mat-flat-button class="btn-premium" type="submit" [disabled]="salvando">{{ salvando ? 'Salvando…' : 'Salvar nova senha' }}</button>
          </form>
        }
      </section>
    </div>
  `
})
export class RedefinirSenhaComponent implements OnInit {
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);

  estado: 'verificando' | 'formulario' | 'invalido' | 'concluido' = 'verificando';
  codigo = '';
  emailConta = '';
  senha = '';
  confirmacao = '';
  salvando = false;
  erro = '';

  get regras() {
    return regrasDaSenha(this.senha);
  }

  async ngOnInit(): Promise<void> {
    this.codigo = this.route.snapshot.queryParamMap.get('oobCode') || '';
    if (!this.codigo) {
      this.estado = 'invalido';
      return;
    }
    try {
      this.emailConta = await this.auth.verificarCodigoRedefinicao(this.codigo);
      this.estado = 'formulario';
    } catch {
      this.estado = 'invalido';
    }
  }

  async salvar(): Promise<void> {
    this.erro = '';
    if (!senhaValida(this.senha)) {
      this.erro = 'A senha ainda não cumpre todas as regras.';
      return;
    }
    if (this.senha !== this.confirmacao) {
      this.erro = 'A confirmação não confere com a nova senha.';
      return;
    }
    this.salvando = true;
    try {
      await this.auth.confirmarNovaSenha(this.codigo, this.senha);
      this.estado = 'concluido';
    } catch (e: any) {
      const codigo = String(e?.code || '');
      if (codigo.includes('expired') || codigo.includes('invalid-action-code')) this.estado = 'invalido';
      else this.erro = 'Não foi possível salvar a senha. Tente novamente.';
    } finally {
      this.salvando = false;
    }
  }
}
