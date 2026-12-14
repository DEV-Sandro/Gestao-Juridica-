import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../../auth.service';
import { ApontamentoHoras, LancamentoFinanceiro, LancamentoTipo, ResumoFinanceiro } from '../../../models/financeiro.model';
import { LinhaRentabilidade, Rentabilidade, SituacaoRentabilidade } from '../../../models/assistente.model';
import { ProcessoApiModel } from '../../../shared/processo-ui';
import { hojeLocalIso } from '../../../shared/data-local';

const CRONOMETRO_CHAVE = 'justapro.cronometro.v1';
const META_HORA_CHAVE = 'justapro.rentabilidade.metaHora';

interface EstadoCronometro {
  processoId: string;
  acumuladoMs: number;
  retomadoEm: number | null;
}

@Component({
  selector: 'app-financeiro-workspace',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatSnackBarModule
  ],
  templateUrl: './financeiro-workspace.component.html',
  styleUrls: ['../../../shared/workspace-comum.scss', './financeiro-workspace.component.scss']
})
export class FinanceiroWorkspaceComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private snack = inject(MatSnackBar);
  private route = inject(ActivatedRoute);
  private host = inject(ElementRef<HTMLElement>);

  carregando = false;
  salvando = false;
  lancamentos: LancamentoFinanceiro[] = [];
  resumo: ResumoFinanceiro | null = null;
  processos: ProcessoApiModel[] = [];
  apontamentos: ApontamentoHoras[] = [];

  filtroStatus = 'Todos';
  mostrarFormulario = false;
  lancamentoEmBaixa: LancamentoFinanceiro | null = null;
  dataBaixa = hojeLocalIso();
  formaPagamentoBaixa = '';
  salvandoBaixa = false;

  novoDescricao = '';
  novoTipo: LancamentoTipo = 'HONORARIO';
  novoValor: number | null = null;
  novoVencimento = '';
  novoParcelas = 1;
  novoProcessoId = '';
  novoFormaPagamento = '';
  horaProcessoId = '';
  horaDescricao = '';
  horaData = hojeLocalIso();
  horaQuantidade: number | null = null;
  horaValor: number | null = null;
  horaCusto: number | null = null;
  salvandoHoras = false;
  periodo = hojeLocalIso().slice(0, 7);

  // Rentabilidade
  rentabilidade: Rentabilidade | null = null;
  carregandoRentabilidade = false;
  erroRentabilidade = false;
  janelaRentabilidade: 'MES' | '90D' | 'TUDO' = 'MES';
  visaoRentabilidade: 'PROCESSOS' | 'CLIENTES' = 'PROCESSOS';
  metaHora: number | null = null;

  // Cronômetro
  cronometro: EstadoCronometro | null = null;
  cronometroProcessoId = '';
  cronometroMs = 0;
  private cronometroTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.carregar();
    this.carregarProcessos();
    this.carregarHoras();
    this.metaHora = this.lerNumeroSalvo(META_HORA_CHAVE);
    this.restaurarCronometro();
    this.route.queryParamMap.subscribe((params) => this.aplicarFoco(params.get('foco')));
  }

  ngOnDestroy(): void {
    this.pararRelogio();
  }

  private aplicarFoco(foco: string | null): void {
    if (!foco) return;
    if (foco === 'ATRASADO' || foco === 'PENDENTE') this.filtroStatus = foco;
    else if (foco === 'TODOS') this.filtroStatus = 'Todos';
    const alvo = foco === 'RENTABILIDADE' ? 'rentabilidade' : foco === 'HORAS' ? 'controle-horas' : 'lancamentos';
    setTimeout(() => this.host.nativeElement.querySelector(`[data-ancora="${alvo}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
  }

  // ---------- Rentabilidade ----------
  private lerNumeroSalvo(chave: string): number | null {
    try {
      const valor = Number(localStorage.getItem(chave));
      return Number.isFinite(valor) && valor > 0 ? valor : null;
    } catch {
      return null;
    }
  }

  private intervaloRentabilidade(): { de: string | null; ate: string | null } {
    if (this.janelaRentabilidade === 'TUDO') return { de: null, ate: null };
    const hoje = hojeLocalIso();
    if (this.janelaRentabilidade === '90D') {
      const inicio = new Date(`${hoje}T12:00:00`);
      inicio.setDate(inicio.getDate() - 90);
      return { de: inicio.toISOString().slice(0, 10), ate: hoje };
    }
    const [ano, mes] = this.periodo.split('-').map(Number);
    if (!ano || !mes) return { de: null, ate: null };
    const ultimo = new Date(ano, mes, 0).getDate();
    return { de: `${this.periodo}-01`, ate: `${this.periodo}-${String(ultimo).padStart(2, '0')}` };
  }

  carregarRentabilidade(): void {
    this.carregandoRentabilidade = true;
    this.erroRentabilidade = false;
    this.authService.obterRentabilidade({ ...this.intervaloRentabilidade(), metaHora: this.metaHora }).subscribe({
      next: (dados) => {
        this.rentabilidade = dados;
        this.carregandoRentabilidade = false;
      },
      error: () => {
        this.carregandoRentabilidade = false;
        this.erroRentabilidade = true;
      }
    });
  }

  aoMudarPeriodo(): void {
    if (this.janelaRentabilidade === 'MES') this.carregarRentabilidade();
  }

  alterarMetaHora(): void {
    try {
      if (this.metaHora && this.metaHora > 0) localStorage.setItem(META_HORA_CHAVE, String(this.metaHora));
      else localStorage.removeItem(META_HORA_CHAVE);
    } catch {
      /* preferência local opcional */
    }
    this.carregarRentabilidade();
  }

  get linhasRentabilidade(): LinhaRentabilidade[] {
    if (!this.rentabilidade) return [];
    return this.visaoRentabilidade === 'PROCESSOS' ? this.rentabilidade.processos : this.rentabilidade.clientes;
  }

  nomeLinha(linha: LinhaRentabilidade): string {
    return linha.titulo || linha.nome || linha.clienteNome || 'Sem identificação';
  }

  rotuloSituacao(situacao: SituacaoRentabilidade): string {
    const rotulos: Record<SituacaoRentabilidade, string> = {
      OK: 'Dentro da meta',
      BAIXA: 'Abaixo da meta',
      PREJUIZO: 'Margem negativa',
      SEM_RECEITA: 'Sem receita',
      SEM_HORAS: 'Sem horas'
    };
    return rotulos[situacao] || situacao;
  }

  classeSituacao(situacao: SituacaoRentabilidade): string {
    if (situacao === 'OK') return 'ok';
    if (situacao === 'BAIXA' || situacao === 'SEM_RECEITA') return 'aviso';
    if (situacao === 'PREJUIZO') return 'perigo';
    return 'neutro';
  }

  moedaOuTraco(valor: number | null | undefined): string {
    return valor === null || valor === undefined ? '—' : this.formatarMoeda(valor);
  }

  // ---------- Cronômetro ----------
  private restaurarCronometro(): void {
    try {
      const salvo = JSON.parse(localStorage.getItem(CRONOMETRO_CHAVE) || 'null') as EstadoCronometro | null;
      if (salvo && typeof salvo.processoId === 'string' && Number.isFinite(salvo.acumuladoMs)) {
        this.cronometro = { processoId: salvo.processoId, acumuladoMs: Math.max(0, salvo.acumuladoMs), retomadoEm: salvo.retomadoEm || null };
        this.cronometroProcessoId = salvo.processoId;
        this.atualizarRelogio();
        if (this.cronometro.retomadoEm) this.iniciarRelogio();
      }
    } catch {
      this.cronometro = null;
    }
  }

  private salvarCronometro(): void {
    try {
      if (this.cronometro) localStorage.setItem(CRONOMETRO_CHAVE, JSON.stringify(this.cronometro));
      else localStorage.removeItem(CRONOMETRO_CHAVE);
    } catch {
      /* sem armazenamento local, o cronômetro funciona só nesta aba */
    }
  }

  private iniciarRelogio(): void {
    this.pararRelogio();
    this.cronometroTimer = setInterval(() => this.atualizarRelogio(), 1000);
  }

  private pararRelogio(): void {
    if (this.cronometroTimer) clearInterval(this.cronometroTimer);
    this.cronometroTimer = null;
  }

  private atualizarRelogio(): void {
    if (!this.cronometro) {
      this.cronometroMs = 0;
      return;
    }
    this.cronometroMs = this.cronometro.acumuladoMs + (this.cronometro.retomadoEm ? Date.now() - this.cronometro.retomadoEm : 0);
  }

  get cronometroRodando(): boolean {
    return !!this.cronometro?.retomadoEm;
  }

  get cronometroTexto(): string {
    const total = Math.floor(this.cronometroMs / 1000);
    const dois = (n: number) => String(n).padStart(2, '0');
    return `${dois(Math.floor(total / 3600))}:${dois(Math.floor((total % 3600) / 60))}:${dois(total % 60)}`;
  }

  get cronometroProcessoTitulo(): string {
    const id = this.cronometro?.processoId;
    return this.processos.find((processo) => processo.id === id)?.titulo || 'Processo selecionado';
  }

  iniciarCronometro(): void {
    if (!this.cronometro && !this.cronometroProcessoId) {
      this.snack.open('Escolha o processo antes de iniciar o cronômetro.', 'OK', { duration: 3500 });
      return;
    }
    if (!this.cronometro) this.cronometro = { processoId: this.cronometroProcessoId, acumuladoMs: 0, retomadoEm: null };
    this.cronometro.retomadoEm = Date.now();
    this.salvarCronometro();
    this.atualizarRelogio();
    this.iniciarRelogio();
  }

  pausarCronometro(): void {
    if (!this.cronometro?.retomadoEm) return;
    this.cronometro.acumuladoMs += Date.now() - this.cronometro.retomadoEm;
    this.cronometro.retomadoEm = null;
    this.salvarCronometro();
    this.pararRelogio();
    this.atualizarRelogio();
  }

  /** Encerra o cronômetro e entrega o tempo ao formulário para conferência: nada é gravado sem a revisão do usuário. */
  finalizarCronometro(): void {
    if (!this.cronometro) return;
    this.pausarCronometro();
    const horas = Math.max(0.1, Math.round((this.cronometro.acumuladoMs / 3600000) * 10) / 10);
    this.horaProcessoId = this.cronometro.processoId;
    this.horaQuantidade = Math.min(24, horas);
    this.horaData = hojeLocalIso();
    this.descartarCronometro();
    this.snack.open('Tempo levado ao formulário. Confira a atividade e registre.', 'OK', { duration: 4500 });
    setTimeout(() => this.host.nativeElement.querySelector('[data-ancora="controle-horas"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
  }

  descartarCronometro(): void {
    this.pararRelogio();
    this.cronometro = null;
    this.cronometroMs = 0;
    this.salvarCronometro();
  }

  carregar(): void {
    this.carregando = true;
    this.authService.listarLancamentos().subscribe({
      next: (lancamentos) => {
        this.lancamentos = lancamentos;
        this.carregando = false;
        this.carregarRentabilidade();
      },
      error: (error) => {
        this.carregando = false;
        this.snack.open(error?.error?.mensagem || 'Nao foi possivel carregar o financeiro.', 'Fechar', {
          duration: 4000,
          panelClass: ['snack-error']
        });
      }
    });

    this.authService.obterResumoFinanceiro().subscribe({
      next: (resumo) => (this.resumo = resumo),
      error: () => (this.resumo = null)
    });
  }

  private carregarProcessos(): void {
    this.authService.listarProcessos().subscribe({
      next: (processos) => (this.processos = (processos as ProcessoApiModel[]) || []),
      error: () => (this.processos = [])
    });
  }

  carregarHoras(): void {
    this.authService.listarApontamentos().subscribe({
      next: (itens) => (this.apontamentos = itens),
      error: () => this.snack.open('Não foi possível carregar as horas registradas.', 'Fechar', { duration: 4000 })
    });
  }

  get lancamentosPeriodo(): LancamentoFinanceiro[] {
    return this.lancamentos.filter((item) => (item.statusEfetivo === 'PAGO' ? item.pagoEm : item.vencimento)?.slice(0, 7) === this.periodo);
  }

  get horasPeriodo(): ApontamentoHoras[] {
    return this.apontamentos.filter((item) => item.data.slice(0, 7) === this.periodo);
  }

  get recebidoPeriodo(): number {
    return this.lancamentosPeriodo.filter((item) => item.statusEfetivo === 'PAGO' && item.tipo !== 'DESPESA').reduce((total, item) => total + Number(item.valorPago ?? item.valor), 0);
  }

  get despesasPeriodo(): number {
    return this.lancamentosPeriodo.filter((item) => item.statusEfetivo === 'PAGO' && item.tipo === 'DESPESA').reduce((total, item) => total + Number(item.valorPago ?? item.valor), 0);
  }

  get horasTotaisPeriodo(): number {
    return this.horasPeriodo.reduce((total, item) => total + item.minutos, 0) / 60;
  }

  get custoHorasPeriodo(): number {
    return this.horasPeriodo.reduce((total, item) => total + item.minutos / 60 * item.custoHora, 0);
  }

  get valorHorasPeriodo(): number {
    return this.horasPeriodo.reduce((total, item) => total + item.minutos / 60 * item.valorHora, 0);
  }

  get resultadoPeriodo(): number {
    return this.recebidoPeriodo - this.despesasPeriodo - this.custoHorasPeriodo;
  }

  get analiseProcessos(): { id: string; nome: string; cliente: string; horas: number; recebido: number; despesas: number; custoHoras: number; resultado: number }[] {
    const ids = new Set([...this.horasPeriodo.map((item) => item.processoId), ...this.lancamentosPeriodo.map((item) => item.processoId).filter((id): id is string => !!id)]);
    return [...ids].map((id) => {
      const horas = this.horasPeriodo.filter((item) => item.processoId === id);
      const lancamentos = this.lancamentosPeriodo.filter((item) => item.processoId === id && item.statusEfetivo === 'PAGO');
      const recebido = lancamentos.filter((item) => item.tipo !== 'DESPESA').reduce((soma, item) => soma + Number(item.valorPago ?? item.valor), 0);
      const despesas = lancamentos.filter((item) => item.tipo === 'DESPESA').reduce((soma, item) => soma + Number(item.valorPago ?? item.valor), 0);
      const custoHoras = horas.reduce((soma, item) => soma + item.minutos / 60 * item.custoHora, 0);
      const processo = this.processos.find((item) => item.id === id);
      return { id, nome: processo?.titulo || horas[0]?.processoTitulo || lancamentos[0]?.processoTitulo || 'Processo', cliente: processo?.clienteNome || horas[0]?.clienteNome || lancamentos[0]?.clienteNome || '', horas: horas.reduce((soma, item) => soma + item.minutos, 0) / 60, recebido, despesas, custoHoras, resultado: recebido - despesas - custoHoras };
    }).sort((a, b) => b.horas - a.horas).slice(0, 8);
  }

  get serieMensal(): { mes: string; recebido: number; despesas: number; escala: number }[] {
    const [ano, mes] = this.periodo.split('-').map(Number);
    const meses = Array.from({ length: 6 }, (_, indice) => {
      const data = new Date(ano, mes - 1 - (5 - indice), 1);
      const chave = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
      const pagos = this.lancamentos.filter((item) => item.statusEfetivo === 'PAGO' && item.pagoEm?.slice(0, 7) === chave);
      const recebido = pagos.filter((item) => item.tipo !== 'DESPESA').reduce((total, item) => total + Number(item.valorPago ?? item.valor), 0);
      const despesas = pagos.filter((item) => item.tipo === 'DESPESA').reduce((total, item) => total + Number(item.valorPago ?? item.valor), 0);
      return { mes: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(data), recebido, despesas, escala: 0 };
    });
    const maximo = Math.max(1, ...meses.map((item) => Math.max(item.recebido, item.despesas)));
    return meses.map((item) => ({ ...item, escala: maximo }));
  }

  salvarHoras(): void {
    const quantidade = Number(this.horaQuantidade);
    if (!this.horaProcessoId || !this.horaDescricao.trim() || !this.horaData || !Number.isFinite(quantidade) || quantidade <= 0 || quantidade > 24) {
      this.snack.open('Informe processo, atividade, data e horas (até 24).', 'OK', { duration: 3800 });
      return;
    }
    this.salvandoHoras = true;
    this.authService.criarApontamento({ processoId: this.horaProcessoId, descricao: this.horaDescricao.trim(), data: this.horaData, minutos: Math.round(quantidade * 60), valorHora: Number(this.horaValor) || 0, custoHora: Number(this.horaCusto) || 0 }).subscribe({
      next: () => {
        this.salvandoHoras = false;
        this.horaDescricao = '';
        this.horaQuantidade = null;
        this.snack.open('Horas registradas.', 'OK', { duration: 3000 });
        this.carregarHoras();
        this.carregarRentabilidade();
      },
      error: (error) => {
        this.salvandoHoras = false;
        this.snack.open(error?.error?.mensagem || 'Não foi possível registrar as horas.', 'Fechar', { duration: 4000 });
      }
    });
  }

  excluirHoras(item: ApontamentoHoras): void {
    if (!confirm(`Remover ${this.formatarHoras(item.minutos / 60)} de ${item.processoTitulo}?`)) return;
    this.authService.excluirApontamento(item.id).subscribe({ next: () => { this.carregarHoras(); this.carregarRentabilidade(); }, error: () => this.snack.open('Não foi possível remover as horas.', 'Fechar', { duration: 4000 }) });
  }

  formatarHoras(valor: number): string { return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`; }

  get lancamentosFiltrados(): LancamentoFinanceiro[] {
    if (this.filtroStatus === 'Todos') return this.lancamentos;
    return this.lancamentos.filter((lancamento) => lancamento.statusEfetivo === this.filtroStatus);
  }

  alternarFormulario(): void {
    this.mostrarFormulario = !this.mostrarFormulario;
  }

  salvarLancamento(): void {
    if (!this.novoDescricao.trim() || !Number.isFinite(this.novoValor) || Number(this.novoValor) <= 0 || !this.novoVencimento) {
      this.snack.open('Preencha descricao, valor e vencimento.', 'OK', {
        duration: 3200,
        panelClass: ['snack-error']
      });
      return;
    }

    this.salvando = true;
    this.authService
      .criarLancamento({
        descricao: this.novoDescricao.trim(),
        tipo: this.novoTipo,
        valor: Number(this.novoValor),
        vencimento: this.novoVencimento,
        parcelas: Number(this.novoParcelas) || 1,
        processoId: this.novoProcessoId || null,
        formaPagamento: this.novoFormaPagamento.trim() || null
      })
      .subscribe({
        next: (criados) => {
          this.salvando = false;
          this.snack.open(
            criados.length > 1 ? `${criados.length} parcelas lancadas.` : 'Lancamento registrado.',
            'OK',
            { duration: 3200, panelClass: ['snack-success'] }
          );
          this.limparFormulario();
          this.mostrarFormulario = false;
          this.carregar();
        },
        error: (error) => {
          this.salvando = false;
          this.snack.open(error?.error?.mensagem || 'Nao foi possivel salvar o lancamento.', 'Fechar', {
            duration: 4200,
            panelClass: ['snack-error']
          });
        }
      });
  }

  darBaixa(lancamento: LancamentoFinanceiro): void {
    this.lancamentoEmBaixa = lancamento;
    this.dataBaixa = hojeLocalIso();
    this.formaPagamentoBaixa = lancamento.formaPagamento || '';
  }

  confirmarBaixa(): void {
    const lancamento = this.lancamentoEmBaixa;
    if (!lancamento || !/^\d{4}-\d{2}-\d{2}$/.test(this.dataBaixa)) return;
    this.salvandoBaixa = true;
    this.authService.atualizarLancamento(lancamento.id, { pago: true, pagoEm: this.dataBaixa, valorPago: lancamento.valor, formaPagamento: this.formaPagamentoBaixa.trim() || null }).subscribe({
      next: () => {
        this.salvandoBaixa = false;
        this.lancamentoEmBaixa = null;
        this.snack.open('Pagamento registrado.', 'OK', { duration: 2800, panelClass: ['snack-success'] });
        this.carregar();
      },
      error: (error) => {
        this.salvandoBaixa = false;
        this.snack.open(error?.error?.mensagem || 'Erro ao registrar pagamento.', 'Fechar', {
          duration: 4000,
          panelClass: ['snack-error']
        });
      }
    });
  }

  reabrir(lancamento: LancamentoFinanceiro): void {
    this.authService.atualizarLancamento(lancamento.id, { pago: false }).subscribe({
      next: () => {
        this.snack.open('Pagamento estornado.', 'OK', { duration: 2800 });
        this.carregar();
      },
      error: (error) =>
        this.snack.open(error?.error?.mensagem || 'Erro ao estornar.', 'Fechar', {
          duration: 4000,
          panelClass: ['snack-error']
        })
    });
  }

  excluir(lancamento: LancamentoFinanceiro): void {
    if (!confirm(`Remover o lancamento "${lancamento.descricao}"?`)) return;

    this.authService.excluirLancamento(lancamento.id).subscribe({
      next: () => {
        this.snack.open('Lancamento removido.', 'OK', { duration: 2800 });
        this.carregar();
      },
      error: (error) =>
        this.snack.open(error?.error?.mensagem || 'Erro ao remover.', 'Fechar', {
          duration: 4000,
          panelClass: ['snack-error']
        })
    });
  }

  formatarMoeda(valor?: number | null): string {
    if (typeof valor !== 'number' || Number.isNaN(valor)) return 'R$ 0,00';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
  }

  statusClasse(status: string): string {
    switch (status) {
      case 'PAGO':
        return 'is-pago';
      case 'ATRASADO':
        return 'is-atrasado';
      case 'CANCELADO':
        return 'is-cancelado';
      default:
        return 'is-pendente';
    }
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'PAGO':
        return 'Pago';
      case 'ATRASADO':
        return 'Atrasado';
      case 'CANCELADO':
        return 'Cancelado';
      default:
        return 'Pendente';
    }
  }

  tipoLabel(tipo: string): string {
    switch (tipo) {
      case 'DESPESA':
        return 'Despesa';
      case 'REEMBOLSO':
        return 'Reembolso';
      default:
        return 'Honorário';
    }
  }

  private limparFormulario(): void {
    this.novoDescricao = '';
    this.novoTipo = 'HONORARIO';
    this.novoValor = null;
    this.novoVencimento = '';
    this.novoParcelas = 1;
    this.novoProcessoId = '';
    this.novoFormaPagamento = '';
  }
}
