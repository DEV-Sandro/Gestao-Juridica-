import { CommonModule, Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

import { AuthService } from '../auth.service';
import { rotaDeRetornoAoEscritorio } from './voltar-navegacao';

/**
 * Cabeçalho único das páginas fora do painel (Ajuda, Suporte, Privacidade, Termos...).
 * Tem a mesma cara da página inicial e muda só o conteúdo do menu:
 * visitante vê "Entrar / Testar grátis"; quem já entrou vê "Voltar ao sistema".
 */
@Component({
  selector: 'app-cabecalho-site',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, MatIconModule],
  templateUrl: './cabecalho-site.component.html',
  styleUrl: './cabecalho-site.component.scss'
})
export class CabecalhoSiteComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private location = inject(Location);

  menuAberto = false;
  readonly user$ = this.auth.currentUser$;

  fecharMenu(): void {
    this.menuAberto = false;
  }

  /** Volta para onde a pessoa estava no sistema; cliente do portal volta ao portal. */
  voltarAoSistema(role: string | undefined): void {
    this.fecharMenu();
    if (role === 'CLIENT') {
      void this.router.navigateByUrl('/cliente');
      return;
    }
    void this.router.navigateByUrl(rotaDeRetornoAoEscritorio());
  }
}
