import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../auth.service';
import { PortalAcordo, PortalParcela, PortalResumo } from '../models/conta.model';
import { aplicarTema, AppTheme } from '../shared/theme';

interface ParcelaParaPagar extends PortalParcela {
  descricao: string;
}

/** Portal do cliente: somente a tela de pagamentos do próprio cliente. */
@Component({
  selector: 'app-modulo-cliente',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule, MatSnackBarModule],
  templateUrl: './modulo-cliente.html',
  styleUrls: ['./modulo-cliente.scss']
})
export class ModuloClienteComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private snack = inject(MatSnackBar);

  carregando = true;
  erro = '';
  resumo: PortalResumo | null = null;
  nome = '';
  temaAtual: AppTheme = 'light';

  expandidos = new Set<string>();
  pagando: ParcelaParaPagar | null = null;
  informando = false;

  async ngOnInit(): Promise<void> {
    this.temaAtual = aplicarTema(localStorage.getItem('justapro-theme'));
    this.auth.currentUser$.subscribe((u) => (this.nome = u?.displayName || u?.email || ''));
    await this.carregar();
  }

  async carregar(): Promise<void> {
    this.carregando = true;
    this.erro = '';
    try {
      this.resumo = await firstValueFrom(this.auth.obterResumoPortal());
      // Já abre o acordo que tem algo em aberto, para o cliente ver logo o que falta.
      const primeiro = this.resumo.acordos.find((a) => !a.quitado);
      if (primeiro && this.expandidos.size === 0) this.expandidos.add(primeiro.id);
    } catch (e: any) {
      this.erro =
        e?.status === 402
          ? 'O acesso a este portal está temporariamente indisponível. Fale com o seu escritório.'
          : e?.error?.mensagem || 'Não foi possível carregar seus pagamentos agora.';
    } finally {
      this.carregando = false;
    }
  }

  alternarTema(): void {
    this.temaAtual = aplicarTema(this.temaAtual === 'light' ? 'dark' : 'light');
  }

  alternar(acordo: PortalAcordo): void {
    if (this.expandidos.has(acordo.id)) this.expandidos.delete(acordo.id);
    else this.expandidos.add(acordo.id);
  }

  percentual(acordo: PortalAcordo): number {
    return acordo.totalParcelas ? Math.round((acordo.parcelasPagas / acordo.totalParcelas) * 100) : 0;
  }

  rotuloStatus(status: string): string {
    return ({ PAGO: 'Paga', PENDENTE: 'A vencer', ATRASADO: 'Em atraso', CANCELADO: 'Cancelada' } as Record<string, string>)[status] || status;
  }

  classeStatus(status: string): string {
    return ({ PAGO: 'ok', PENDENTE: 'info', ATRASADO: 'erro' } as Record<string, string>)[status] || '';
  }

  diasPara(vencimento: string | null): number | null {
    if (!vencimento) return null;
    const alvo = new Date(`${vencimento}T12:00:00`);
    const hoje = new Date();
    hoje.setHours(12, 0, 0, 0);
    return Math.round((alvo.getTime() - hoje.getTime()) / 86400000);
  }

  textoPrazo(vencimento: string | null): string {
    const dias = this.diasPara(vencimento);
    if (dias === null) return '';
    if (dias < 0) return `venceu há ${-dias} dia(s)`;
    if (dias === 0) return 'vence hoje';
    if (dias === 1) return 'vence amanhã';
    return `vence em ${dias} dias`;
  }

  abrirPagamento(acordo: PortalAcordo | null, parcela: PortalParcela): void {
    const descricao = acordo?.descricao || this.resumo?.proximaParcela?.descricao || 'Parcela';
    this.pagando = { ...parcela, descricao };
  }

  abrirProxima(): void {
    const proxima = this.resumo?.proximaParcela;
    if (!proxima) return;
    for (const acordo of this.resumo?.acordos || []) {
      const parcela = acordo.parcelas.find((p) => p.id === proxima.id);
      if (parcela) {
        this.abrirPagamento(acordo, parcela);
        return;
      }
    }
  }

  fecharPagamento(): void {
    this.pagando = null;
  }

  get chavePix(): string {
    return this.resumo?.pagamento?.pixChave || '';
  }

  get semFormaDePagar(): boolean {
    const p = this.resumo?.pagamento;
    return !p?.pixChave && !p?.linkPagamento && !p?.instrucoes;
  }

  async copiarPix(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.chavePix);
      this.avisar('Chave PIX copiada.');
    } catch {
      this.avisar('Não foi possível copiar. Selecione a chave e copie manualmente.', true);
    }
  }

  async jaPaguei(): Promise<void> {
    if (!this.pagando) return;
    this.informando = true;
    try {
      const r = await firstValueFrom(this.auth.informarPagamentoPortal(this.pagando.id));
      this.avisar(r.mensagem);
      this.pagando = null;
      await this.carregar();
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível enviar o aviso.', true);
    } finally {
      this.informando = false;
    }
  }

  async sair(): Promise<void> {
    await this.auth.logout();
  }

  irSuporte(): void {
    this.router.navigate(['/suporte']);
  }

  private avisar(mensagem: string, erro = false): void {
    this.snack.open(mensagem, 'Fechar', { duration: 4800, panelClass: [erro ? 'snack-error' : 'snack-success'] });
  }
}
