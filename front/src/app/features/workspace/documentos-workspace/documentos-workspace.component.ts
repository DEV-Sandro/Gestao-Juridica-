import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { saveAs } from 'file-saver';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../../../auth.service';
import { ClienteRecord } from '../../../models/client.model';
import { environment } from '../../../../environments/environment';
import { htmlParaDocxBlob } from '../../../shared/html-docx';
import { limparHtmlNavegador } from '../../../shared/html-seguro';
import { DocumentGeneratorService, DocumentTemplateDefinition, LEGAL_TEMPLATES } from './document-generator.service';

interface ModeloPersonalizado { id: string; titulo: string; descricao: string; criadoPor: string; criadoEm: string }
interface DocumentoResumo { id: string; titulo: string; clienteNome: string; trecho: string; criadoPor: string; criadoEm: string; atualizadoEm: string }
interface DocumentoCompleto extends DocumentoResumo { html: string }

type Vista = 'lista' | 'novo' | 'editor';
const CHAVE_DICA = 'justapro.documentos.dica-fechada';

@Component({
  selector: 'app-documentos-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatIconModule, MatSnackBarModule],
  templateUrl: './documentos-workspace.component.html',
  styleUrls: ['../../../shared/workspace-comum.scss', './documentos-workspace.component.scss']
})
export class DocumentosWorkspaceComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly generator = inject(DocumentGeneratorService);
  private readonly snack = inject(MatSnackBar);
  private readonly http = inject(HttpClient);
  private readonly documentosUrl = `${environment.apiUrl}/api/documentos`;
  private readonly modelosUrl = `${environment.apiUrl}/api/modelos`;

  vista: Vista = 'lista';
  dicaVisivel = true;

  // Lista
  documentos: DocumentoResumo[] = [];
  carregandoLista = false;
  erroLista = false;
  busca = '';
  apagandoId = '';
  duplicandoId = '';
  abrindoId = '';

  // Novo documento
  readonly templatesIniciais = LEGAL_TEMPLATES;
  modelosPersonalizados: ModeloPersonalizado[] = [];
  clientes: ClienteRecord[] = [];
  clienteId = '';
  modeloEscolhido: DocumentTemplateDefinition | 'branco' | null = 'branco';
  localAssinatura = '';
  referenciaProcesso = '';
  objetoContrato = '';
  contratoValor = '';
  contratoValorExtenso = '';
  criando = false;
  baixandoOriginal = false;

  // Modelos DOCX do escritório
  carregandoModelos = false;
  salvandoModelo = false;
  removendoModeloId = '';
  arquivoModelo: File | null = null;
  tituloModelo = '';
  descricaoModelo = '';

  // Editor
  idAtual = '';
  titulo = '';
  clienteNomeAtual = '';
  sujo = false;
  salvando = false;
  baixandoWord = false;
  private editorEl?: HTMLDivElement;
  private htmlPendente: string | null = null;

  @ViewChild('editor') set editor(ref: ElementRef<HTMLDivElement> | undefined) {
    this.editorEl = ref?.nativeElement;
    if (this.editorEl && this.htmlPendente !== null) {
      this.editorEl.innerHTML = this.htmlPendente;
      this.htmlPendente = null;
    }
  }

  ngOnInit(): void {
    try { this.dicaVisivel = localStorage.getItem(CHAVE_DICA) !== '1'; } catch { this.dicaVisivel = true; }
    void this.carregarLista();
    void this.carregarModelos();
    this.authService.listarClientes().subscribe({
      next: clientes => { this.clientes = clientes; },
      error: () => { /* A lista de clientes é opcional para criar documentos. */ }
    });
  }

  ngOnDestroy(): void { /* nada a liberar: o aviso de saída é tratado por HostListener */ }

  @HostListener('window:beforeunload', ['$event'])
  avisarSaida(evento: BeforeUnloadEvent): void {
    if (this.vista === 'editor' && this.sujo) { evento.preventDefault(); evento.returnValue = ''; }
  }

  @HostListener('keydown', ['$event'])
  atalhos(evento: KeyboardEvent): void {
    if (this.vista === 'editor' && (evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 's') {
      evento.preventDefault();
      void this.salvar();
    }
  }

  // ---------- Dica ----------
  fecharDica(): void {
    this.dicaVisivel = false;
    try { localStorage.setItem(CHAVE_DICA, '1'); } catch { /* sem armazenamento: a dica volta na próxima visita */ }
  }
  mostrarDica(): void { this.dicaVisivel = true; try { localStorage.removeItem(CHAVE_DICA); } catch { /* ignorar */ } }

  // ---------- Lista ----------
  get documentosFiltrados(): DocumentoResumo[] {
    const termo = this.semAcento(this.busca.trim());
    if (!termo) return this.documentos;
    return this.documentos.filter(d => this.semAcento(`${d.titulo} ${d.clienteNome} ${d.trecho}`).includes(termo));
  }
  private semAcento(texto: string): string { return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

  async carregarLista(): Promise<void> {
    this.carregandoLista = true; this.erroLista = false;
    try { this.documentos = await firstValueFrom(this.http.get<DocumentoResumo[]>(this.documentosUrl)); }
    catch { this.erroLista = true; }
    finally { this.carregandoLista = false; }
  }

  dataCurta(iso: string): string { return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }); }

  podeApagar(doc: DocumentoResumo): boolean {
    const user = this.authService.currentUser;
    return !!user && (user.role === 'ADMIN' || doc.criadoPor === user.uid);
  }

  async apagar(doc: DocumentoResumo): Promise<void> {
    if (!window.confirm(`Apagar o documento “${doc.titulo}”?\n\nEssa ação não pode ser desfeita.`)) return;
    this.apagandoId = doc.id;
    try {
      await firstValueFrom(this.http.delete<void>(`${this.documentosUrl}/${doc.id}`));
      this.documentos = this.documentos.filter(d => d.id !== doc.id);
      if (this.idAtual === doc.id) { this.idAtual = ''; }
      this.aviso('Documento apagado.');
    } catch (e: any) { this.erro(e, 'Não foi possível apagar o documento.'); }
    finally { this.apagandoId = ''; }
  }

  async duplicar(doc: DocumentoResumo): Promise<void> {
    this.duplicandoId = doc.id;
    try {
      const completo = await firstValueFrom(this.http.get<DocumentoCompleto>(`${this.documentosUrl}/${doc.id}`));
      const copia = await firstValueFrom(this.http.post<DocumentoCompleto>(this.documentosUrl, {
        titulo: `${doc.titulo} (cópia)`.slice(0, 120), html: completo.html, clienteNome: doc.clienteNome
      }));
      this.documentos = [copia, ...this.documentos];
      this.aviso('Cópia criada.');
    } catch (e: any) { this.erro(e, 'Não foi possível duplicar o documento.'); }
    finally { this.duplicandoId = ''; }
  }

  async abrir(doc: DocumentoResumo): Promise<void> {
    this.abrindoId = doc.id;
    try {
      const completo = await firstValueFrom(this.http.get<DocumentoCompleto>(`${this.documentosUrl}/${doc.id}`));
      this.entrarNoEditor(completo.id, completo.titulo, completo.clienteNome, completo.html);
    } catch (e: any) { this.erro(e, 'Não foi possível abrir o documento.'); }
    finally { this.abrindoId = ''; }
  }

  // ---------- Novo documento ----------
  abrirNovo(): void { this.vista = 'novo'; this.modeloEscolhido = 'branco'; }
  cancelarNovo(): void { this.vista = 'lista'; }
  get clienteSelecionado(): ClienteRecord | null { return this.clientes.find(c => c.id === this.clienteId) ?? null; }
  get modeloComCampos(): boolean { return this.modeloEscolhido !== 'branco' && this.modeloEscolhido !== null; }

  get modelosDoEscritorio(): DocumentTemplateDefinition[] {
    return this.modelosPersonalizados.map(m => ({
      id: m.id, title: m.titulo, description: m.descricao || 'Modelo do escritório', filePrefix: 'modelo', assetPath: '', custom: true,
      sections: []
    }));
  }

  escolherModelo(m: DocumentTemplateDefinition | 'branco'): void { this.modeloEscolhido = m; }
  ehEscolhido(m: DocumentTemplateDefinition | 'branco'): boolean {
    if (m === 'branco') return this.modeloEscolhido === 'branco';
    return this.modeloEscolhido !== 'branco' && this.modeloEscolhido?.id === m.id;
  }

  private async bufferDoModelo(m: DocumentTemplateDefinition): Promise<ArrayBuffer | undefined> {
    return m.custom ? firstValueFrom(this.http.get(`${this.modelosUrl}/${m.id}/arquivo`, { responseType: 'arraybuffer' })) : undefined;
  }

  private extras() {
    return {
      localAssinatura: this.localAssinatura || this.clienteSelecionado?.cidade || '',
      referenciaProcesso: this.referenciaProcesso, objetoContrato: this.objetoContrato,
      contratoValor: this.contratoValor, contratoValorExtenso: this.contratoValorExtenso
    };
  }

  async criarDocumento(): Promise<void> {
    const user = this.authService.currentUser;
    if (!user || !this.modeloEscolhido) return;
    this.criando = true;
    try {
      const cliente = this.clienteSelecionado;
      if (this.modeloEscolhido === 'branco') {
        this.entrarNoEditor('', 'Documento sem título', cliente?.nome ?? '', '<p><br></p>');
      } else {
        const modelo = this.modeloEscolhido;
        const html = await this.generator.gerarHtml(modelo, cliente, user, this.extras(), await this.bufferDoModelo(modelo));
        const titulo = cliente?.nome ? `${modelo.title} — ${cliente.nome}` : modelo.title;
        this.entrarNoEditor('', titulo.slice(0, 120), cliente?.nome ?? '', html);
        this.sujo = true;
      }
    } catch (e: any) { this.erro(e, 'Não foi possível criar o documento a partir do modelo.'); }
    finally { this.criando = false; }
  }

  /** Baixa o modelo original (.docx) já preenchido, mantendo o formato do arquivo do escritório. */
  async baixarOriginal(): Promise<void> {
    const user = this.authService.currentUser;
    const cliente = this.clienteSelecionado;
    if (!user || !cliente || this.modeloEscolhido === 'branco' || !this.modeloEscolhido) return;
    this.baixandoOriginal = true;
    try {
      await this.generator.download(this.modeloEscolhido, cliente, user, this.extras(), await this.bufferDoModelo(this.modeloEscolhido));
      this.aviso('Arquivo Word gerado.');
    } catch (e: any) { this.erro(e, 'Não foi possível gerar o arquivo.'); }
    finally { this.baixandoOriginal = false; }
  }

  // ---------- Editor ----------
  private entrarNoEditor(id: string, titulo: string, clienteNome: string, html: string): void {
    this.idAtual = id; this.titulo = titulo; this.clienteNomeAtual = clienteNome; this.sujo = false;
    const limpo = limparHtmlNavegador(html) || '<p><br></p>';
    this.vista = 'editor';
    if (this.editorEl) this.editorEl.innerHTML = limpo; else this.htmlPendente = limpo;
    setTimeout(() => this.editorEl?.focus(), 80);
  }

  marcarAlterado(): void { this.sujo = true; }

  comando(nome: string, valor?: string): void {
    this.editorEl?.focus();
    document.execCommand(nome, false, valor);
    this.sujo = true;
  }
  bloco(tag: 'p' | 'h1' | 'h2' | 'h3'): void { this.comando('formatBlock', tag); }
  /** Mantém o texto selecionado quando o botão da barra é clicado. */
  naoRoubarFoco(evento: MouseEvent): void { evento.preventDefault(); }

  private htmlLimpoAtual(): string { return limparHtmlNavegador(this.editorEl?.innerHTML ?? ''); }

  async salvar(): Promise<boolean> {
    const titulo = this.titulo.trim();
    if (!titulo) { this.aviso('Dê um nome ao documento antes de salvar.', true); return false; }
    this.salvando = true;
    try {
      const corpo = { titulo: titulo.slice(0, 120), html: this.htmlLimpoAtual(), clienteNome: this.clienteNomeAtual };
      const salvo = this.idAtual
        ? await firstValueFrom(this.http.put<DocumentoCompleto>(`${this.documentosUrl}/${this.idAtual}`, corpo))
        : await firstValueFrom(this.http.post<DocumentoCompleto>(this.documentosUrl, corpo));
      this.idAtual = salvo.id;
      this.sujo = false;
      this.documentos = [salvo, ...this.documentos.filter(d => d.id !== salvo.id)];
      this.aviso('Documento salvo.');
      return true;
    } catch (e: any) { this.erro(e, 'Não foi possível salvar. Seu texto continua na tela; tente novamente.'); return false; }
    finally { this.salvando = false; }
  }

  async voltarParaLista(): Promise<void> {
    if (this.sujo && !window.confirm('Há alterações que ainda não foram salvas. Sair mesmo assim?')) return;
    this.vista = 'lista'; this.sujo = false;
    void this.carregarLista();
  }

  private raizParaExportar(): HTMLElement {
    const div = document.createElement('div');
    div.innerHTML = this.htmlLimpoAtual();
    return div;
  }

  baixarWord(): void {
    this.baixandoWord = true;
    try {
      const nome = (this.titulo || 'documento').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'documento';
      saveAs(htmlParaDocxBlob(this.raizParaExportar()), `${nome}.docx`);
    } catch (e: any) { this.erro(e, 'Não foi possível gerar o arquivo Word.'); }
    finally { this.baixandoWord = false; }
  }

  imprimir(): void {
    const quadro = document.createElement('iframe');
    quadro.setAttribute('sandbox', 'allow-same-origin allow-modals');
    quadro.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    const titulo = this.titulo.replace(/[<>&]/g, '');
    quadro.srcdoc = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${titulo}</title><style>
      @page { size: A4; margin: 2.5cm 2cm 2.5cm 3cm; }
      body { font-family: "Times New Roman", serif; font-size: 12pt; line-height: 1.5; color: #000; }
      p, li { margin: 0 0 .6em; } h1 { font-size: 16pt; } h2 { font-size: 14pt; } h3 { font-size: 12pt; }
      table { border-collapse: collapse; } td, th { border: 1px solid #999; padding: 4px 8px; }
    </style></head><body>${this.htmlLimpoAtual()}</body></html>`;
    quadro.onload = () => {
      try { quadro.contentWindow?.focus(); quadro.contentWindow?.print(); } catch { this.aviso('Não foi possível abrir a impressão.', true); }
      setTimeout(() => quadro.remove(), 60000);
    };
    document.body.appendChild(quadro);
  }

  // ---------- Modelos DOCX do escritório ----------
  async carregarModelos(): Promise<void> {
    this.carregandoModelos = true;
    try { this.modelosPersonalizados = await firstValueFrom(this.http.get<ModeloPersonalizado[]>(this.modelosUrl)); }
    catch { /* a lista de modelos próprios é opcional */ }
    finally { this.carregandoModelos = false; }
  }

  selecionarArquivoModelo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const arquivo = input.files?.[0] || null;
    if (!arquivo) { this.arquivoModelo = null; return; }
    if (!/\.docx$/i.test(arquivo.name) || arquivo.size < 50 || arquivo.size > 2 * 1024 * 1024) {
      this.arquivoModelo = null; input.value = '';
      this.aviso('Escolha um arquivo Word (.docx) de até 2 MB.', true);
      return;
    }
    this.arquivoModelo = arquivo;
    if (!this.tituloModelo.trim()) this.tituloModelo = arquivo.name.replace(/\.docx$/i, '').replace(/[-_]+/g, ' ').slice(0, 100);
  }

  async incluirModelo(): Promise<void> {
    const arquivo = this.arquivoModelo; const titulo = this.tituloModelo.trim();
    if (!arquivo || titulo.length < 3) { this.aviso('Informe um nome e escolha o arquivo Word.', true); return; }
    this.salvandoModelo = true;
    try {
      const dadosBase64 = await new Promise<string>((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onload = () => resolve(String(leitor.result || '').split(',')[1] || '');
        leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
        leitor.readAsDataURL(arquivo);
      });
      const modelo = await firstValueFrom(this.http.post<ModeloPersonalizado>(this.modelosUrl, { titulo, descricao: this.descricaoModelo.trim(), dadosBase64 }));
      this.modelosPersonalizados = [modelo, ...this.modelosPersonalizados];
      this.tituloModelo = ''; this.descricaoModelo = ''; this.arquivoModelo = null;
      this.aviso('Modelo incluído para toda a equipe.');
    } catch (e: any) { this.erro(e, 'Não foi possível incluir o modelo.'); }
    finally { this.salvandoModelo = false; }
  }

  podeRemoverModelo(m: ModeloPersonalizado): boolean {
    const user = this.authService.currentUser;
    return !!user && (user.role === 'ADMIN' || m.criadoPor === user.uid);
  }

  async removerModelo(m: ModeloPersonalizado): Promise<void> {
    if (!window.confirm(`Remover o modelo “${m.titulo}” do escritório?\n\nOs documentos já criados com ele não são afetados.`)) return;
    this.removendoModeloId = m.id;
    try {
      await firstValueFrom(this.http.delete<void>(`${this.modelosUrl}/${m.id}`));
      this.modelosPersonalizados = this.modelosPersonalizados.filter(x => x.id !== m.id);
      if (this.modeloEscolhido !== 'branco' && this.modeloEscolhido?.id === m.id) this.modeloEscolhido = 'branco';
      this.aviso('Modelo removido.');
    } catch (e: any) { this.erro(e, 'Não foi possível remover o modelo.'); }
    finally { this.removendoModeloId = ''; }
  }

  private aviso(msg: string, erro = false): void {
    this.snack.open(msg, 'OK', { duration: erro ? 4200 : 2800, panelClass: [erro ? 'snack-error' : 'snack-success'] });
  }
  private erro(e: any, padrao: string): void { this.aviso(e?.error?.mensagem || e?.message || padrao, true); }
}
