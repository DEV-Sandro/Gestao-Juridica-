import { CommonModule, Location } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { AuthService } from '../../auth.service';
import {
  PlataformaEscritorioDetalhe,
  PlataformaEscritorioLinha,
  PlataformaResumo
} from '../../models/conta.model';
import { voltarOuIrParaInicio } from '../../shared/voltar-navegacao';

type FiltroStatus = 'TODOS' | 'LIBERADOS' | 'BLOQUEADOS' | 'TRIAL';

@Component({
  selector: 'app-plataforma',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, MatSnackBarModule],
  templateUrl: './plataforma.component.html',
  styleUrls: ['../../shared/pagina-comum.scss', './plataforma.component.scss']
})
export class PlataformaComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private location = inject(Location);
  private snack = inject(MatSnackBar);

  resumo: PlataformaResumo | null = null;
  escritorios: PlataformaEscritorioLinha[] = [];
  carregando = true;
  erro = '';

  busca = '';
  filtro: FiltroStatus = 'TODOS';

  detalhe: PlataformaEscritorioDetalhe | null = null;
  carregandoDetalhe = false;
  edicao = { status: '', plano: '', limiteUsuarios: null as number | null, estenderTesteDias: null as number | null, notaInterna: '' };
  salvando = false;

  novoAberto = false;
  novo = { nomeResponsavel: '', nomeEscritorio: '', email: '', plano: 'ESCRITORIO' };
  criando = false;
  linkManual = '';

  readonly statusOpcoes = [
    { valor: 'TRIAL', rotulo: 'Teste grátis' },
    { valor: 'ATIVO', rotulo: 'Ativo (liberado)' },
    { valor: 'INADIMPLENTE', rotulo: 'Inadimplente' },
    { valor: 'SUSPENSO', rotulo: 'Suspenso (bloqueado)' },
    { valor: 'CANCELADO', rotulo: 'Cancelado (bloqueado)' }
  ];
  readonly planosOpcoes = ['SOLO', 'ESCRITORIO', 'BANCA', 'GRANDE'];

  async ngOnInit(): Promise<void> {
    await this.carregar();
  }

  async carregar(): Promise<void> {
    this.carregando = true;
    this.erro = '';
    try {
      const [resumo, escritorios] = await Promise.all([
        firstValueFrom(this.auth.plataformaResumo()),
        firstValueFrom(this.auth.plataformaEscritorios())
      ]);
      this.resumo = resumo;
      this.escritorios = escritorios;
    } catch (e: any) {
      this.erro = e?.status === 403 ? 'Este painel é exclusivo de quem administra a plataforma.' : e?.error?.mensagem || 'Não foi possível carregar o painel.';
    } finally {
      this.carregando = false;
    }
  }

  get filtrados(): PlataformaEscritorioLinha[] {
    const termo = this.busca.trim().toLowerCase();
    return this.escritorios.filter((e) => {
      if (this.filtro === 'LIBERADOS' && !e.permitido) return false;
      if (this.filtro === 'BLOQUEADOS' && e.permitido) return false;
      if (this.filtro === 'TRIAL' && e.status !== 'TRIAL') return false;
      if (!termo) return true;
      return `${e.nome} ${e.responsavelEmail || ''}`.toLowerCase().includes(termo);
    });
  }

  voltar(): void {
    voltarOuIrParaInicio(this.location, this.router);
  }

  rotuloStatus(status: string): string {
    const mapa: Record<string, string> = {
      TRIAL: 'Teste grátis', ATIVO: 'Ativo', INADIMPLENTE: 'Inadimplente', SUSPENSO: 'Suspenso',
      CANCELADO: 'Cancelado', TRIAL_EXPIRADO: 'Teste encerrado', LEGADO: 'Conta antiga'
    };
    return mapa[status] || status;
  }

  classeStatus(linha: { status: string; permitido: boolean }): string {
    if (!linha.permitido) return 'selo-erro';
    if (linha.status === 'INADIMPLENTE') return 'selo-aviso';
    if (linha.status === 'TRIAL') return 'selo-info';
    return 'selo-ok';
  }

  async abrir(linha: PlataformaEscritorioLinha): Promise<void> {
    this.carregandoDetalhe = true;
    this.detalhe = null;
    try {
      this.detalhe = await firstValueFrom(this.auth.plataformaEscritorio(linha.id));
      this.edicao = {
        status: this.detalhe.legado ? '' : this.statusEditavel(this.detalhe.status),
        plano: this.detalhe.plano || '',
        limiteUsuarios: this.detalhe.limiteUsuarios,
        estenderTesteDias: null,
        notaInterna: this.detalhe.notaInterna || ''
      };
      setTimeout(() => document.getElementById('detalhe-escritorio')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível abrir o escritório.', true);
    } finally {
      this.carregandoDetalhe = false;
    }
  }

  private statusEditavel(status: string): string {
    return status === 'TRIAL_EXPIRADO' ? 'TRIAL' : status;
  }

  fechar(): void {
    this.detalhe = null;
  }

  async salvar(): Promise<void> {
    if (!this.detalhe) return;
    const dados: Record<string, unknown> = { notaInterna: this.edicao.notaInterna };
    if (this.edicao.status) dados['status'] = this.edicao.status;
    if (this.edicao.plano) dados['plano'] = this.edicao.plano;
    if (this.edicao.limiteUsuarios) dados['limiteUsuarios'] = Number(this.edicao.limiteUsuarios);
    if (this.edicao.estenderTesteDias) dados['estenderTesteDias'] = Number(this.edicao.estenderTesteDias);

    this.salvando = true;
    try {
      this.detalhe = await firstValueFrom(this.auth.plataformaAtualizarEscritorio(this.detalhe.id, dados));
      this.edicao.estenderTesteDias = null;
      this.avisar('Alterações salvas.');
      await this.carregar();
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível salvar.', true);
    } finally {
      this.salvando = false;
    }
  }

  async alterarAcesso(uid: string, ativo: boolean): Promise<void> {
    if (!this.detalhe) return;
    try {
      await firstValueFrom(this.auth.plataformaAlterarUsuario(this.detalhe.id, uid, ativo));
      this.avisar(ativo ? 'Usuário reativado.' : 'Usuário bloqueado.');
      this.detalhe = await firstValueFrom(this.auth.plataformaEscritorio(this.detalhe.id));
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível alterar o acesso.', true);
    }
  }

  async reenviar(conviteId: string): Promise<void> {
    if (!this.detalhe) return;
    try {
      const r = await firstValueFrom(this.auth.plataformaReenviarConvite(this.detalhe.id, conviteId));
      this.linkManual = r.acceptUrl || '';
      this.avisar(r.emailEnviado ? 'Convite reenviado por e-mail.' : 'E-mail não saiu. Copie o link abaixo.', !r.emailEnviado);
      this.detalhe = await firstValueFrom(this.auth.plataformaEscritorio(this.detalhe.id));
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível reenviar.', true);
    }
  }

  async criarEscritorio(): Promise<void> {
    const n = this.novo;
    if (!n.nomeResponsavel.trim() || !n.nomeEscritorio.trim() || !n.email.trim()) {
      this.avisar('Preencha responsável, escritório e e-mail.', true);
      return;
    }
    this.criando = true;
    this.linkManual = '';
    try {
      const r = await firstValueFrom(this.auth.plataformaCriarEscritorio({ ...n }));
      this.linkManual = r.acceptUrl || '';
      this.avisar(r.mensagem, !r.emailEnviado);
      this.novo = { nomeResponsavel: '', nomeEscritorio: '', email: '', plano: 'ESCRITORIO' };
      if (r.emailEnviado) this.novoAberto = false;
    } catch (e: any) {
      this.avisar(e?.error?.mensagem || 'Não foi possível criar o escritório.', true);
    } finally {
      this.criando = false;
    }
  }

  async copiarLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.linkManual);
      this.avisar('Link copiado.');
    } catch {
      this.avisar('Não foi possível copiar. Selecione e copie manualmente.', true);
    }
  }

  private avisar(mensagem: string, erro = false): void {
    this.snack.open(mensagem, 'Fechar', { duration: 4200, panelClass: [erro ? 'snack-error' : 'snack-success'] });
  }
}
