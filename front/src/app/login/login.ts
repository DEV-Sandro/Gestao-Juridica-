import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { AuthService } from '../auth.service';
import { aplicarTema, AppTheme } from '../shared/theme';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatIconModule,
    MatButtonModule,
    MatSnackBarModule
  ],
  templateUrl: './login.html',
  styleUrls: ['./login.scss']
})
export class LoginComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private snack = inject(MatSnackBar);

  email = '';
  senha = '';
  mostrarSenha = false;
  carregando = false;
  erroLogin = '';
  temaAtual: AppTheme = 'light';

  ngOnInit() {
    this.temaAtual = aplicarTema(localStorage.getItem('justapro-theme'));
  }

  alternarTema(): void {
    this.temaAtual = aplicarTema(this.temaAtual === 'light' ? 'dark' : 'light');
  }

  async acessar() {
    if (!this.email.trim() || !this.senha) {
      this.notificar('Preencha e-mail e senha para continuar.');
      return;
    }

    this.carregando = true;
    this.erroLogin = '';

    try {
      await this.authService.loginEmail(this.email.trim(), this.senha);
      const token = await this.authService.getAuthToken();

      if (token) {
        const resposta = await firstValueFrom(this.authService.enviarTokenParaBackend(token));
        await this.router.navigate([resposta.role === 'CLIENT' ? '/cliente' : '/advogado/dashboard']);
      }
    } catch (error: any) {
      const codigo = String(error?.code || '');
      if (codigo.includes('too-many-requests')) {
        this.erroLogin = 'Muitas tentativas. Aguarde alguns minutos ou redefina sua senha.';
      } else if (codigo.includes('user-disabled')) {
        this.erroLogin = 'Este acesso está desativado. Fale com o administrador do escritório.';
      } else if (codigo.includes('network')) {
        this.erroLogin = 'Sem conexão. Verifique sua internet e tente de novo.';
      } else {
        this.erroLogin = 'E-mail ou senha inválidos.';
      }
    } finally {
      this.carregando = false;
    }
  }

  private notificar(mensagem: string): void {
    this.snack.open(mensagem, 'Fechar', {
      duration: 3600,
      panelClass: ['snack-error']
    });
  }
}
