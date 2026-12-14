import { CommonModule, Location } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { AuthService } from '../../auth.service';
import { AppUser, ContaResumo } from '../../models/app-user.model';
import { PagamentoClienteConfig, PlanoPublico } from '../../models/conta.model';
import { voltarOuIrParaInicio } from '../../shared/voltar-navegacao';

@Component({
  selector: 'app-assinatura',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, MatSnackBarModule],
  templateUrl: './assinatura.component.html',
  styleUrls: ['../../shared/pagina-comum.scss', './assinatura.component.scss']
})
export class AssinaturaComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private location = inject(Location);
  private snack = inject(MatSnackBar);

  user: AppUser | null = null;
  conta: ContaResumo | null = null;
  planos: PlanoPublico[] = [];
  carregando = true;
  erro = '';

  ciclo: 'MENSAL' | 'ANUAL' = 'ANUAL';
  planoEscolhido = 'ESCRITORIO';
  cpfCnpj = '';
  formaPagamento: 'UNDEFINED' | 'PIX' | 'BOLETO' | 'CREDIT_CARD' = 'UNDEFINED';
  processando = false;
  linkFatura = '';

  nomeEscritorio = '';
  pagamento: PagamentoClienteConfig = { pixTipo: null, pixChave: '', beneficiario: '', linkPagamento: '', instrucoes: '' };
  salvandoEscritorio = false;

  get ehAdmin(): boolean {
    return this.user?.role === 'ADMIN';
  }

  get bloqueado(): boolean {
    return this.conta?.permitido === false;
  }

  async ngOnInit(): Promise<void> {
    this.user = this.auth.currentUser;
    try {
      const [resposta] = await Promise.all([firstValueFrom(this.auth.obterAssinatura())]);
      this.conta = resposta.conta;
      this.planos = resposta.planos;
      if (resposta.conta.plano && this.planos.some((p) => p.id === resposta.conta.plano && p.mensal != null)) {
        this.planoEscolhido = resposta.conta.plano;
      }
      this.linkFatura = resposta.conta.assinaturaPendente?.invoiceUrl || '';
      this.nomeEscritorio = resposta.conta.nome || '';
      if (this.ehAdmin && !this.bloqueado) await this.carregarEscritorio();
      else if (this.ehAdmin) await this.carregarEscritorio().catch(() => undefined);
    } catch (e: any) {
      this.erro = e?.error?.mensagem || 'Não foi possível carregar os dados da assinatura.';
    } finally {
      this.carregando = false;
    }
  }

  private async carregarEscritorio(): Promise<void> {
    const info = await firstValueFrom(this.auth.obterEscritorio());
    this.nomeEscritorio = info.nome || this.nomeEscritorio;
    this.pagamento = { pixTipo: null, pixChave: '', beneficiario: '', linkPagamento: '', instrucoes: '', ...(info.pagamentoCliente || {}) };
  }

  voltar(): void {
    voltarOuIrParaInicio(this.location, this.router);
  }

  preco(plano: PlanoPublico): number | null {
    return this.ciclo === 'ANUAL' ? plano.anual : plano.mensal;
  }

  /** No anual, quanto custa por mês (valor / 12). */
  precoMensalEquivalente(plano: PlanoPublico): number | null {
    if (plano.anual == null) return null;
    return Math.round((plano.anual / 12) * 100) / 100;
  }

  economiaAnual(plano: PlanoPublico): number | null {
    if (plano.anual == null || plano.mensal == null) return null;
    return Math.round((plano.mensal * 12 - plano.anual) * 100) / 100;
  }

  get statusRotulo(): string {
    switch (this.conta?.status) {
      case 'TRIAL': return 'Teste grátis';
      case 'ATIVO': return 'Assinatura ativa';
      case 'INADIMPLENTE': return 'Pagamento em atraso';
      case 'SUSPENSO': return 'Acesso suspenso';
      case 'CANCELADO': return 'Assinatura cancelada';
      case 'TRIAL_EXPIRADO': return 'Teste grátis encerrado';
      case 'LEGADO': return 'Conta antiga (sem cobrança)';
      default: return '—';
    }
  }

  get statusClasse(): string {
    switch (this.conta?.status) {
      case 'ATIVO': case 'LEGADO': return 'selo-ok';
      case 'TRIAL': return 'selo-info';
      case 'INADIMPLENTE': return 'selo-aviso';
      default: return 'selo-erro';
    }
  }

  /** Teste com cartão validado: a cobrança entra sozinha no fim dos dias grátis. */
  get cobrancaAgendada(): boolean {
    return this.conta?.status === 'TRIAL' && this.conta?.cobrancaAutomatica?.ativa === true;
  }

  get cobrancaCancelada(): boolean {
    return this.conta?.status === 'TRIAL' && !!this.conta?.cobrancaAutomatica && this.conta.cobrancaAutomatica.ativa === false;
  }

  get cartaoTexto(): string {
    const c = this.conta?.cobrancaAutomatica;
    if (!c?.cartaoFinal) return 'cartão cadastrado';
    return `${c.cartaoBandeira ? c.cartaoBandeira.charAt(0) + c.cartaoBandeira.slice(1).toLowerCase() : 'Cartão'} final ${c.cartaoFinal}`;
  }

  get dataCobrancaTexto(): string {
    const data = this.conta?.cobrancaAutomatica?.primeiraCobranca;
    if (!data) return '';
    const [a, m, d] = data.split('-');
    return `${d}/${m}/${a}`;
  }

  confirmandoCancelamento = false;
  cancelando = false;

  async cancelarCobranca(): Promise<void> {
    this.cancelando = true;
    try {
      await firstValueFrom(this.auth.cancelarCobrancaAutomatica());
      this.avisar('Cobrança automática cancelada. Você continua com acesso até o fim do teste.');
      this.confirmandoCancelamento = false;
      const atualizado = await firstValueFrom(this.auth.obterAssinatura());
      this.conta = atualizado.conta;
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível cancelar agora. Tente novamente.', true);
    } finally {
      this.cancelando = false;
    }
  }

  get vagasTexto(): string {
    if (this.conta?.limiteUsuarios == null) return 'Sem limite';
    return `${this.conta.vagasUsadas ?? 0} de ${this.conta.limiteUsuarios}`;
  }

  async assinar(): Promise<void> {
    const documento = this.cpfCnpj.replace(/\D/g, '');
    if (![11, 14].includes(documento.length)) {
      this.avisar('Informe um CPF (11 dígitos) ou CNPJ (14) válido.', true);
      return;
    }
    this.processando = true;
    try {
      const resposta = await firstValueFrom(
        this.auth.iniciarAssinatura({
          plano: this.planoEscolhido,
          ciclo: this.ciclo,
          cpfCnpj: documento,
          formaPagamento: this.formaPagamento,
          nome: this.nomeEscritorio || undefined
        })
      );
      this.linkFatura = resposta.invoiceUrl || '';
      this.avisar(resposta.invoiceUrl ? 'Cobrança criada. Abra o link para pagar.' : 'Cobrança criada. Enviamos os dados de pagamento para o seu e-mail.');
      if (resposta.invoiceUrl) window.open(resposta.invoiceUrl, '_blank', 'noopener');
      const atualizado = await firstValueFrom(this.auth.obterAssinatura());
      this.conta = atualizado.conta;
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível iniciar a assinatura.', true);
    } finally {
      this.processando = false;
    }
  }

  async salvarEscritorio(): Promise<void> {
    this.salvandoEscritorio = true;
    try {
      const pc = this.pagamento;
      await firstValueFrom(
        this.auth.atualizarEscritorio({
          nome: this.nomeEscritorio.trim() || undefined,
          pagamentoCliente: {
            beneficiario: pc.beneficiario?.trim() || null,
            pixTipo: pc.pixChave?.trim() ? pc.pixTipo || 'ALEATORIA' : null,
            pixChave: pc.pixChave?.trim() || null,
            linkPagamento: pc.linkPagamento?.trim() || null,
            instrucoes: pc.instrucoes?.trim() || null
          }
        })
      );
      this.avisar('Dados do escritório salvos.');
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível salvar.', true);
    } finally {
      this.salvandoEscritorio = false;
    }
  }

  private avisar(mensagem: string, erro = false): void {
    this.snack.open(mensagem, 'Fechar', { duration: 4200, panelClass: [erro ? 'snack-error' : 'snack-success'] });
  }
}
