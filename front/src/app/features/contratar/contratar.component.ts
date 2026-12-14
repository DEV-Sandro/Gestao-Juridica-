import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { AuthService } from '../../auth.service';
import { PlanoPublico } from '../../models/conta.model';

const apenasDigitos = (v: string) => (v || '').replace(/\D/g, '');

/** Confere o número do cartão (algoritmo de Luhn) para avisar erro de digitação na hora. */
function numeroCartaoValido(valor: string): boolean {
  const n = apenasDigitos(valor);
  if (n.length < 13 || n.length > 19) return false;
  let soma = 0;
  let dobrar = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let d = Number(n[i]);
    if (dobrar) { d *= 2; if (d > 9) d -= 9; }
    soma += d;
    dobrar = !dobrar;
  }
  return soma % 10 === 0;
}

@Component({
  selector: 'app-contratar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatButtonModule, MatIconModule],
  styleUrls: ['../../shared/auth-pagina.scss', './contratar.component.scss'],
  templateUrl: './contratar.component.html'
})
export class ContratarComponent implements OnInit {
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);

  planos: PlanoPublico[] = [];
  diasTeste = 7;
  exigeCartao = false;
  plano = 'ESCRITORIO';
  ciclo: 'MENSAL' | 'ANUAL' = 'MENSAL';

  nomeResponsavel = '';
  nomeEscritorio = '';
  email = '';
  aceite = false;
  aceiteCobranca = false;
  site = ''; // campo-isca contra robôs

  // Titular e cartão. Ficam só na memória desta tela e são apagados ao enviar.
  cpfCnpj = '';
  telefone = '';
  cep = '';
  numeroEndereco = '';
  cartaoTitular = '';
  cartaoNumero = '';
  cartaoValidade = '';
  cartaoCvv = '';

  enviando = false;
  concluido = false;
  erro = '';

  async ngOnInit(): Promise<void> {
    const pedido = this.route.snapshot.queryParamMap.get('plano')?.toUpperCase();
    try {
      const catalogo = await firstValueFrom(this.auth.obterPlanos());
      this.planos = catalogo.planos.filter((p) => p.mensal != null);
      this.diasTeste = catalogo.diasTeste;
      this.exigeCartao = catalogo.exigeCartao === true;
      if (pedido && this.planos.some((p) => p.id === pedido)) this.plano = pedido;
    } catch {
      this.planos = [];
    }
  }

  get planoAtual(): PlanoPublico | undefined {
    return this.planos.find((p) => p.id === this.plano);
  }

  get valorCobranca(): number | null {
    const p = this.planoAtual;
    if (!p) return null;
    return this.ciclo === 'ANUAL' ? p.anual : p.mensal;
  }

  /** Data da primeira cobrança (hoje + dias de teste), no fuso de São Paulo, como o servidor calcula. */
  get dataPrimeiraCobranca(): string {
    const dia = new Date(Date.now() + this.diasTeste * 24 * 60 * 60 * 1000);
    return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(dia);
  }

  /** Bandeira estimada só pelos primeiros dígitos, para o cartão de exemplo na tela. */
  get bandeira(): string {
    const n = apenasDigitos(this.cartaoNumero);
    if (/^4/.test(n)) return 'Visa';
    if (/^(5[1-5]|2[2-7])/.test(n)) return 'Mastercard';
    if (/^3[47]/.test(n)) return 'Amex';
    if (/^(636368|438935|504175|451416|636297|5067|4576|4011|506699)/.test(n)) return 'Elo';
    if (/^(606282|3841)/.test(n)) return 'Hipercard';
    return 'Cartão';
  }

  /** Número mascarado para a pré-visualização: o que já foi digitado e pontos no restante. */
  get numeroPrevia(): string {
    const d = apenasDigitos(this.cartaoNumero).padEnd(16, '•').slice(0, 16);
    return d.replace(/(.{4})/g, '$1 ').trim();
  }

  get validadePrevia(): string {
    return this.cartaoValidade || 'MM/AA';
  }

  get titularPrevia(): string {
    return (this.cartaoTitular || 'NOME NO CARTÃO').toUpperCase();
  }

  get economiaAnual(): number {
    const p = this.planoAtual;
    return p && p.mensal != null && p.anual != null ? Math.max(0, p.mensal * 12 - p.anual) : 0;
  }

  get numeroCartaoFinal(): string {
    return apenasDigitos(this.cartaoNumero).slice(-4);
  }

  // ---- Máscaras simples (não guardam nada, só ajudam a digitar)
  aoDigitarNumero(valor: string): void {
    const d = apenasDigitos(valor).slice(0, 19);
    this.cartaoNumero = d.replace(/(.{4})/g, '$1 ').trim();
  }
  aoDigitarValidade(valor: string): void {
    const d = apenasDigitos(valor).slice(0, 4);
    this.cartaoValidade = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  }
  aoDigitarCvv(valor: string): void {
    this.cartaoCvv = apenasDigitos(valor).slice(0, 4);
  }
  aoDigitarDocumento(valor: string): void {
    const d = apenasDigitos(valor).slice(0, 14);
    this.cpfCnpj = d.length <= 11
      ? d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
      : d.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
  }
  aoDigitarTelefone(valor: string): void {
    const d = apenasDigitos(valor).slice(0, 11);
    this.telefone = d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.length > 6 ? d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3') : d.length > 2 ? d.replace(/(\d{2})(\d+)/, '($1) $2') : d;
  }
  aoDigitarCep(valor: string): void {
    const d = apenasDigitos(valor).slice(0, 8);
    this.cep = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
  }

  private validarCartao(): string {
    const doc = apenasDigitos(this.cpfCnpj);
    if (![11, 14].includes(doc.length)) return 'Informe o CPF ou CNPJ do titular do cartão.';
    if (![10, 11].includes(apenasDigitos(this.telefone).length)) return 'Informe um telefone com DDD.';
    if (apenasDigitos(this.cep).length !== 8) return 'Informe o CEP do titular do cartão.';
    if (!this.numeroEndereco.trim()) return 'Informe o número do endereço do titular do cartão.';
    if (this.cartaoTitular.trim().length < 3) return 'Informe o nome impresso no cartão.';
    if (!numeroCartaoValido(this.cartaoNumero)) return 'O número do cartão parece incorreto. Confira os dígitos.';
    const [mes, ano] = this.cartaoValidade.split('/');
    const m = Number(mes);
    const a = Number(ano) + 2000;
    const hoje = new Date();
    if (!m || m < 1 || m > 12 || !ano || ano.length !== 2 || a < hoje.getFullYear() || (a === hoje.getFullYear() && m < hoje.getMonth() + 1)) {
      return 'A validade do cartão está incorreta ou vencida (use MM/AA).';
    }
    if (!/^\d{3,4}$/.test(this.cartaoCvv)) return 'Informe o código de segurança (CVV) do cartão.';
    if (!this.aceiteCobranca) return 'Confirme que está ciente da cobrança automática após o teste.';
    return '';
  }

  private apagarDadosDoCartao(): void {
    this.cartaoTitular = '';
    this.cartaoNumero = '';
    this.cartaoValidade = '';
    this.cartaoCvv = '';
  }

  async enviar(): Promise<void> {
    this.erro = '';
    if (this.nomeResponsavel.trim().length < 3 || this.nomeEscritorio.trim().length < 2) {
      this.erro = 'Informe seu nome e o nome do escritório.';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.erro = 'Informe um e-mail válido.';
      return;
    }
    if (!this.aceite) {
      this.erro = 'É preciso aceitar os Termos de Serviço e a Política de Privacidade.';
      return;
    }
    if (this.exigeCartao) {
      const problema = this.validarCartao();
      if (problema) {
        this.erro = problema;
        return;
      }
    }

    const [mes, ano] = this.cartaoValidade.split('/');
    this.enviando = true;
    try {
      await firstValueFrom(
        this.auth.contratar({
          nomeResponsavel: this.nomeResponsavel.trim(),
          nomeEscritorio: this.nomeEscritorio.trim(),
          email: this.email.trim(),
          plano: this.plano,
          aceiteTermos: true,
          site: this.site,
          ...(this.exigeCartao
            ? {
                ciclo: this.ciclo,
                aceiteCobranca: this.aceiteCobranca,
                cpfCnpj: apenasDigitos(this.cpfCnpj),
                telefone: apenasDigitos(this.telefone),
                cep: apenasDigitos(this.cep),
                numeroEndereco: this.numeroEndereco.trim(),
                cartao: {
                  titular: this.cartaoTitular.trim(),
                  numero: apenasDigitos(this.cartaoNumero),
                  mes,
                  ano,
                  cvv: this.cartaoCvv
                }
              }
            : {})
        })
      );
      this.concluido = true;
    } catch (e: any) {
      this.erro = e?.error?.mensagem || 'Não foi possível concluir agora. Tente novamente em instantes.';
    } finally {
      // O código de segurança nunca fica na tela depois do envio; em caso de sucesso, apagamos tudo.
      this.cartaoCvv = '';
      if (this.concluido) this.apagarDadosDoCartao();
      this.enviando = false;
    }
  }
}
