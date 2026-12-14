import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';

import { AuthService } from '../../auth.service';
import { AcaoAssistente, CentralAssistente, ItemAssistente } from '../../models/assistente.model';
import { linkGoogleAgenda } from '../../shared/google-agenda';

/** Fila de pendências do escritório: prazos, cobranças, horas e rentabilidade, cada uma com a ação para resolver. */
@Component({
  selector: 'app-assistente-central',
  standalone: true,
  imports: [CommonModule, MatIconModule, MatSnackBarModule],
  templateUrl: './assistente-central.component.html',
  styleUrls: ['../../shared/workspace-comum.scss', './assistente-central.component.scss']
})
export class AssistenteCentralComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private snack = inject(MatSnackBar);

  @Input() nome: string | null = null;

  central: CentralAssistente | null = null;
  carregando = true;
  erro = false;
  confirmando = new Set<string>();

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.carregando = true;
    this.erro = false;
    this.authService.obterAssistente().subscribe({
      next: (central) => {
        this.central = central;
        this.carregando = false;
      },
      error: () => {
        this.carregando = false;
        this.erro = true;
      }
    });
  }

  get saudacao(): string {
    const hora = new Date().getHours();
    const momento = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    const primeiroNome = (this.nome || '').trim().split(/\s+/)[0];
    return primeiroNome ? `${momento}, ${primeiroNome}.` : `${momento}.`;
  }

  get resumo(): string {
    if (!this.central) return '';
    if (this.central.tudoEmDia) return 'Nada pendente agora. Os alertas aparecem aqui assim que surgirem.';
    const { total, urgentes } = this.central;
    const pendencias = `${total} ${total === 1 ? 'pendência precisa' : 'pendências precisam'} da sua atenção`;
    return urgentes > 0 ? `${pendencias}, ${urgentes} ${urgentes === 1 ? 'urgente' : 'urgentes'}.` : `${pendencias}.`;
  }

  get gruposComItens() {
    return (this.central?.grupos || []).filter((grupo) => grupo.total > 0);
  }

  linkAgenda(item: ItemAssistente): string | null {
    return item.agenda ? linkGoogleAgenda(item.agenda) : null;
  }

  rotuloAcao(item: ItemAssistente, acao: AcaoAssistente, indice: number): string {
    return indice === 0 || acao.tipo === 'CONFIRMAR_PRAZO' ? acao.rotulo : acao.rotulo;
  }

  executar(item: ItemAssistente, acao: AcaoAssistente): void {
    switch (acao.tipo) {
      case 'CONFIRMAR_PRAZO':
        this.confirmar(item, acao);
        return;
      case 'ABRIR_PROCESSO':
        if (acao.processoId) void this.router.navigate(['/processo', acao.processoId]);
        return;
      case 'IR_FINANCEIRO':
        void this.router.navigate(['/advogado/financeiro'], { queryParams: { foco: acao.parametro || 'TODOS' } });
        return;
      case 'IR_RENTABILIDADE':
        void this.router.navigate(['/advogado/financeiro'], { queryParams: { foco: 'RENTABILIDADE' } });
        return;
      case 'IR_PROCESSOS':
        void this.router.navigate(['/advogado/processos']);
        return;
    }
  }

  private confirmar(item: ItemAssistente, acao: AcaoAssistente): void {
    if (!acao.processoId || this.confirmando.has(item.id)) return;
    this.confirmando.add(item.id);
    this.authService.confirmarPrazo(acao.processoId).subscribe({
      next: () => {
        this.confirmando.delete(item.id);
        item.confirmado = true;
        item.acoes = item.acoes.filter((a) => a.tipo !== 'CONFIRMAR_PRAZO');
        item.detalhe = item.detalhe.replace('A data fatal ainda não foi confirmada por um responsável.', 'Data fatal confirmada agora.');
        this.snack.open('Data fatal confirmada e registrada no histórico do processo.', 'OK', { duration: 3500 });
      },
      error: (error) => {
        this.confirmando.delete(item.id);
        this.snack.open(error?.error?.mensagem || 'Não foi possível confirmar a data fatal.', 'Fechar', { duration: 4500, panelClass: ['snack-error'] });
      }
    });
  }

  trackItem = (_: number, item: ItemAssistente) => item.id;
}
