import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../auth.service';
import { forkJoin, Subscription } from 'rxjs';
import { calcularHonorarios, calcularPrazoUtil } from './calculos-juridicos';
import { hojeLocalIso } from '../../../shared/data-local';
import { buscarLegislacao, chaveDeArtigo, idDaLei, linkBuscaLexml, LEGISLACAO_CATALOGO, LeiCatalogo, TextoLei } from '../../../shared/legislacao-catalogo';
import { SECCIONAIS_OAB } from '../../../shared/oab-seccionais';

interface Feriado { date: string; name: string }

@Component({
  selector: 'app-calculadoras-workspace', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './calculadoras-workspace.component.html',
  styleUrls: ['../../../shared/workspace-comum.scss', './calculadoras-workspace.component.scss']
})
export class CalculadorasWorkspaceComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  aba: 'prazo' | 'honorarios' | 'oab' | 'legislacao' = 'prazo';
  pesquisaLei = '';
  dataInicial = hojeLocalIso();
  dias = 15;
  feriadosExtras = '';
  feriadosNacionais = new Map<string, string>();
  feriadosIgnorados = new Set<string>();
  estadoFeriados: 'carregando' | 'ok' | 'erro' = 'carregando';
  base = 10000;
  percentual = 10;
  entrada = 0;
  parcelas = 1;
  linksOab: Record<string, string> = {};
  uf = 'PR';
  private feriadosSub?: Subscription;
  private leiSub?: Subscription;

  // Leitor de legislação
  leiAberta: LeiCatalogo | null = null;
  textoLei: TextoLei | null = null;
  carregandoLei = false;
  erroLei = '';
  buscaNoTexto = '';
  irParaArt = '';
  avisoArtigo = '';
  inicioJanela = 0;
  readonly tamanhoJanela = 250;
  resultadoAtual = 0;
  private resultadosCache: number[] = [];
  private resultadosChave = '';

  ngOnInit(): void {
    this.carregarFeriados();
    this.auth.pegarTabelasOAB().subscribe({
      next: links => { this.linksOab = links ?? {}; },
      error: () => { /* A lista padrão embutida continua disponível. */ }
    });
  }

  ngOnDestroy(): void { this.feriadosSub?.unsubscribe(); this.leiSub?.unsubscribe(); }

  /** Sempre as 27 seccionais; o servidor pode trocar o link de qualquer uma. */
  get seccionais() {
    return SECCIONAIS_OAB.map(s => {
      const personalizado = this.linksOab[s.uf];
      return { ...s, url: personalizado?.startsWith('https://') ? personalizado : s.url };
    });
  }
  get seccionalAtual() { return this.seccionais.find(s => s.uf === this.uf) ?? null; }
  get linkOab(): string | null { return this.seccionalAtual?.url ?? null; }

  // ---- Leitor de legislação ----
  abrirLei(lei: LeiCatalogo): void {
    this.leiSub?.unsubscribe();
    this.leiAberta = lei;
    this.textoLei = null;
    this.erroLei = '';
    this.buscaNoTexto = '';
    this.irParaArt = '';
    this.avisoArtigo = '';
    this.inicioJanela = 0;
    this.resultadoAtual = 0;
    this.resultadosCache = [];
    this.carregandoLei = true;
    this.leiSub = this.auth.pegarTextoLei(idDaLei(lei.url)).subscribe({
      next: texto => { this.textoLei = texto; this.carregandoLei = false; },
      error: (e) => {
        this.carregandoLei = false;
        this.erroLei = e?.error?.mensagem || 'Não foi possível carregar o texto agora. Use o link para a fonte oficial.';
      }
    });
  }

  fecharLei(): void {
    this.leiSub?.unsubscribe();
    this.leiAberta = null; this.textoLei = null; this.erroLei = ''; this.carregandoLei = false;
  }

  get blocosVisiveis() {
    if (!this.textoLei) return [];
    return this.textoLei.blocos.slice(this.inicioJanela, this.inicioJanela + this.tamanhoJanela).map((bloco, i) => ({ bloco, indice: this.inicioJanela + i }));
  }
  get temAnterior(): boolean { return this.inicioJanela > 0; }
  get temProximo(): boolean { return !!this.textoLei && this.inicioJanela + this.tamanhoJanela < this.textoLei.blocos.length; }
  mudarJanela(passo: number): void {
    if (!this.textoLei) return;
    const max = Math.max(0, this.textoLei.blocos.length - 1);
    this.inicioJanela = Math.min(max, Math.max(0, this.inicioJanela + passo * this.tamanhoJanela));
    this.rolarParaTopoDoTexto();
  }

  private semAcento(texto: string): string {
    return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  get resultadosBusca(): number[] {
    const termo = this.semAcento(this.buscaNoTexto.trim());
    if (!this.textoLei || termo.length < 3) { this.resultadosCache = []; this.resultadosChave = ''; return this.resultadosCache; }
    const chave = `${this.textoLei.id}|${termo}`;
    if (chave !== this.resultadosChave) {
      this.resultadosChave = chave;
      this.resultadosCache = this.textoLei.blocos.reduce<number[]>((acc, b, i) => { if (this.semAcento(b.texto).includes(termo)) acc.push(i); return acc; }, []);
      this.resultadoAtual = 0;
    }
    return this.resultadosCache;
  }

  buscarNoTexto(): void {
    const r = this.resultadosBusca;
    if (r.length) this.focarBloco(r[0]);
  }
  proximoResultado(passo: number): void {
    const r = this.resultadosBusca;
    if (!r.length) return;
    this.resultadoAtual = (this.resultadoAtual + passo + r.length) % r.length;
    this.focarBloco(r[this.resultadoAtual]);
  }
  indiceAtual(): number { return this.resultadosCache[this.resultadoAtual] ?? -1; }

  irParaArtigo(): void {
    this.avisoArtigo = '';
    const chave = chaveDeArtigo(this.irParaArt);
    if (!chave || !this.textoLei) { this.avisoArtigo = 'Digite um número, por exemplo: 5, 121-A ou 1.045.'; return; }
    const indice = this.textoLei.blocos.findIndex(b => b.tipo === 'artigo' && b.chave === chave);
    if (indice < 0) { this.avisoArtigo = `Art. ${this.irParaArt.trim()} não encontrado nesta norma.`; return; }
    this.focarBloco(indice);
  }

  private focarBloco(indice: number): void {
    if (indice < this.inicioJanela || indice >= this.inicioJanela + this.tamanhoJanela) {
      this.inicioJanela = Math.max(0, indice - 10);
    }
    this.marcado = indice;
    setTimeout(() => document.getElementById(`bloco-${indice}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);
  }
  marcado = -1;

  private rolarParaTopoDoTexto(): void {
    setTimeout(() => document.querySelector('.reader')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30);
  }

  dataObtida(iso: string): string { return new Date(iso).toLocaleDateString('pt-BR'); }
  get leisEncontradas() { return buscarLegislacao(this.pesquisaLei); }
  get totalLeis(): number { return LEGISLACAO_CATALOGO.length; }
  get linkLexml(): string { return linkBuscaLexml(this.pesquisaLei); }
  get resultadoHonorarios() { return calcularHonorarios(Number(this.base), Number(this.percentual), Number(this.entrada), Number(this.parcelas)); }
  get feriadosManuais(): string[] { return this.feriadosExtras.split(/[\s,;]+/).filter(valor => /^\d{4}-\d{2}-\d{2}$/.test(valor)); }
  get dataFinal(): string | null { return calcularPrazoUtil(this.dataInicial, Number(this.dias), [...this.feriadosNacionais.keys()].filter(data => !this.feriadosIgnorados.has(data)).concat(this.feriadosManuais)); }
  get feriadosNoIntervalo(): Feriado[] {
    if (!this.dataFinal) return [];
    return [...this.feriadosNacionais].filter(([date]) => date > this.dataInicial && date <= this.dataFinal!).map(([date, name]) => ({ date, name }));
  }
  moeda(valor: number): string { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor); }
  formatarData(valor: string | null): string { return valor ? valor.split('-').reverse().join('/') : '—'; }
  alternarFeriado(data: string, considerar: boolean): void {
    if (considerar) this.feriadosIgnorados.delete(data);
    else this.feriadosIgnorados.add(data);
  }

  carregarFeriados(): void {
    this.feriadosSub?.unsubscribe();
    const anoInicial = Number(this.dataInicial.slice(0, 4));
    if (!Number.isInteger(anoInicial) || anoInicial < 1900 || anoInicial > 2197) { this.estadoFeriados = 'erro'; return; }
    this.estadoFeriados = 'carregando';
    this.feriadosNacionais.clear();
    this.feriadosIgnorados.clear();
    const consultas = [anoInicial, anoInicial + 1, anoInicial + 2].map(ano => this.http.get<Feriado[]>(`https://brasilapi.com.br/api/feriados/v1/${ano}`));
    this.feriadosSub = forkJoin(consultas).subscribe({
      next: listas => {
        for (const feriados of listas) for (const item of feriados) if (/^\d{4}-\d{2}-\d{2}$/.test(item.date)) this.feriadosNacionais.set(item.date, item.name);
        this.estadoFeriados = 'ok';
      },
      error: () => { this.feriadosNacionais.clear(); this.estadoFeriados = 'erro'; }
    });
  }
}
